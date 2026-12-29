import type {
  AutopsyFinding, AutopsyFindingKind, AutopsyRecommendation, AutopsySeverity, CacheBreakReason,
  CachefyOverview, HealthGrade, RangeKey, SessionDetail, SessionSummary, SessionsListResponse, SessionTurn, Source,
} from '../contract.js'
import { readSessions, type SessionInput, type SessionTool, type SessionTurnInput } from '../sources/sessions.js'
import { resolveProjectNames } from './project.js'
import { resolveRange } from './ranges.js'

const CONTEXT_TAX = 12_000
const LARGE_OUTPUT = 24_000
const RETRY_TOKENS = 10_000
const SEVERITY_PENALTY: Record<AutopsySeverity, number> = { low: 4, medium: 10, high: 26 }

type Mode = SessionDetail['mode']
type Finding = Omit<AutopsyFinding, 'id'>
type CachefyRange = Exclude<RangeKey, 'custom'>
interface CachefyOptions {
  mode: Mode
  privacy: boolean
  paths: Record<Source, string>
  now?: Date
}
interface ListOptions extends CachefyOptions {
  range: CachefyRange
  source: Source | 'all'
  projectId: string | null
}

function gradeFor(score: number): HealthGrade {
  if (score >= 85) return 'A'
  if (score >= 70) return 'B'
  if (score >= 50) return 'C'
  return 'D'
}

function rate(cache: number, input: number): number | null {
  return input > 0 ? cache / input * 100 : null
}

function cacheBreak(previous: SessionTurn, current: SessionTurn): SessionTurn['cacheBreak'] {
  const prev = previous.cacheHitPct
  const curr = current.cacheHitPct
  if (previous.totalInput < 4_000 || prev === null || prev < 50 || curr === null || prev - curr < 35) return null
  let reason: CacheBreakReason = 'prefix_shift'
  if ((current.gapSec ?? 0) >= 300) reason = 'idle_ttl'
  else if (previous.model !== 'Unknown' && current.model !== 'Unknown' && previous.model !== current.model) reason = 'model_switch'
  else if (current.totalInput < previous.totalInput * 0.6) reason = 'context_reset'

  // Lost reuse is bounded by both the previously cached prefix and the current input.
  const estWastedTokens = Math.max(0, Math.min(previous.cacheRead, current.totalInput) - current.cacheRead)
  return { reason, prevHitPct: prev, currHitPct: curr, dropPct: prev - curr, estWastedTokens }
}

function measureTurns(session: SessionInput): SessionTurn[] {
  const codex = session.source === 'codex'
  const turns: SessionTurn[] = []
  for (const [i, raw] of session.turns.entries()) {
    const totalInput = codex ? raw.input : raw.input + raw.cacheRead + raw.cacheWrite
    const turn: SessionTurn = {
      turnIndex: i + 1,
      time: new Date(raw.time).toISOString(),
      gapSec: i === 0 ? null : Math.max(0, (raw.time - session.turns[i - 1].lastTime) / 1000),
      model: raw.model,
      freshInput: codex ? Math.max(0, raw.input - raw.cacheRead) : raw.input,
      cacheRead: raw.cacheRead,
      cacheWrite: raw.cacheWrite,
      output: raw.output,
      reasoning: raw.reasoning,
      totalTokens: raw.totalTokens,
      totalInput,
      cacheHitPct: rate(raw.cacheRead, totalInput),
      cacheBreak: null,
      toolCount: raw.tools.length,
      toolNames: [...new Set(raw.tools.map((tool) => tool.name))].sort(),
      errorToolCount: raw.tools.filter((tool) => tool.error).length,
      largestToolOutputChars: raw.tools.reduce((max, tool) => Math.max(max, tool.outputChars), 0),
    }
    if (i > 0) turn.cacheBreak = cacheBreak(turns[i - 1], turn)
    turns.push(turn)
  }
  return turns
}

function repeatedReads(session: SessionInput, privacy: boolean): Finding[] {
  interface Reads {
    label: string
    first: number
    last: number
    count: number
    retryChars: number
  }
  const files = new Map<string, Reads>()
  for (const [i, turn] of session.turns.entries()) {
    for (const { file, hasLineRange, outputChars } of turn.tools) {
      if (!file || hasLineRange) continue
      const entry = files.get(file.key)
      if (entry) {
        entry.last = i + 1
        entry.count++
        entry.retryChars += outputChars
      } else {
        files.set(file.key, { label: file.label, first: i + 1, last: i + 1, count: 1, retryChars: 0 })
      }
    }
  }
  const findings: Finding[] = []
  for (const read of files.values()) {
    if (read.count < 3) continue
    const suffix = /\.[a-z0-9]{1,8}$/i.exec(read.label)?.[0].toLowerCase() ?? ''
    const file = privacy ? 'file-' + String(findings.length + 1).padStart(2, '0') + suffix : read.label
    findings.push({
      kind: 'repeated_file_read', severity: 'medium', turnStart: read.first, turnEnd: read.last,
      estWastedTokens: Math.ceil(read.retryChars / 4), actionCode: 'use_line_ranges',
      params: { file, readCount: read.count },
    })
  }
  return findings
}

function spinLoops(turns: SessionTurn[]): Finding[] {
  interface Run { first: number; last: number }
  const runs: Run[] = []
  const active = new Map<string, number>()
  for (let i = 0; i <= turns.length; i++) {
    const turn = turns[i]
    const signals = new Set(turn && turn.totalTokens >= RETRY_TOKENS ? turn.toolNames : [])
    if (turn && turn.errorToolCount > 0) signals.add('')

    for (const [signal, first] of active) {
      if (signals.has(signal)) continue
      if (i - first >= 3) runs.push({ first, last: i - 1 })
      active.delete(signal)
    }
    for (const signal of signals) {
      if (!active.has(signal)) active.set(signal, i)
    }
  }

  const merged: Run[] = []
  for (const run of runs.sort((a, b) => a.first - b.first || a.last - b.last)) {
    const last = merged.at(-1)
    if (last && run.first <= last.last) last.last = Math.max(last.last, run.last)
    else merged.push(run)
  }
  return merged.map(({ first, last }) => ({
    kind: 'spin_loop', severity: 'high', turnStart: first + 1, turnEnd: last + 1,
    estWastedTokens: turns.slice(first + 1, last + 1).reduce((sum, turn) => sum + turn.totalTokens, 0),
    actionCode: 'break_retry_loop', params: { consecutiveTurns: last - first + 1 },
  }))
}

function analyze(session: SessionInput, projectName: string, privacy: boolean) {
  const turns = measureTurns(session)
  const first = turns[0]
  const contextTaxTokens = first.totalInput >= CONTEXT_TAX ? first.totalInput : 0
  const items: Finding[] = []
  if (contextTaxTokens) {
    items.push({
      kind: 'context_tax', severity: contextTaxTokens >= CONTEXT_TAX * 2 ? 'high' : 'medium',
      turnStart: 1, turnEnd: 1, estWastedTokens: contextTaxTokens - CONTEXT_TAX, actionCode: 'compact_earlier',
      params: { totalInput: first.totalInput, threshold: CONTEXT_TAX },
    })
  }
  for (const turn of turns) {
    const event = turn.cacheBreak
    if (event) {
      items.push({
        kind: 'cache_break', severity: event.estWastedTokens >= 8_000 && event.dropPct >= 65 ? 'high' : 'medium',
        turnStart: turn.turnIndex, turnEnd: turn.turnIndex, estWastedTokens: event.estWastedTokens,
        actionCode: 'compact_earlier', params: {
          reason: event.reason, dropPct: event.dropPct, prevHitPct: event.prevHitPct, currHitPct: event.currHitPct,
        },
      })
    }
    if (turn.largestToolOutputChars >= LARGE_OUTPUT) {
      items.push({
        kind: 'large_tool_output', severity: turn.largestToolOutputChars >= LARGE_OUTPUT * 2 ? 'high' : 'medium',
        turnStart: turn.turnIndex, turnEnd: turn.turnIndex,
        estWastedTokens: Math.ceil(turn.largestToolOutputChars / 4), actionCode: 'trim_mcp_tools',
        params: { outputChars: turn.largestToolOutputChars },
      })
    }
  }
  items.push(...repeatedReads(session, privacy), ...spinLoops(turns))
  items.sort((a, b) => a.turnStart - b.turnStart || a.turnEnd - b.turnEnd || a.kind.localeCompare(b.kind))
  const findings = items.map((f, i) => ({ id: 'finding-' + (i + 1), ...f }))
  const topFinding = [...findings].sort((a, b) =>
    SEVERITY_PENALTY[b.severity] - SEVERITY_PENALTY[a.severity] || b.estWastedTokens - a.estWastedTokens,
  )[0]

  const modelCounts = new Map<string, number>()
  for (const turn of turns) {
    if (turn.model !== 'Unknown') modelCounts.set(turn.model, (modelCounts.get(turn.model) ?? 0) + 1)
  }
  const primaryModel = [...modelCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Unknown'
  const totalInput = turns.reduce((sum, turn) => sum + turn.totalInput, 0)
  const cacheReadTokens = turns.reduce((sum, turn) => sum + turn.cacheRead, 0)
  const healthScore = Math.max(0, 100 - findings.reduce((sum, f) => sum + SEVERITY_PENALTY[f.severity], 0))
  const started = session.turns[0].time
  const ended = endOf(session)
  const summary: SessionSummary = {
    sessionId: session.sessionId, source: session.source, projectId: session.projectId, projectName, primaryModel,
    startedAt: first.time, endedAt: new Date(ended).toISOString(), durationSec: (ended - started) / 1000,
    turnCount: turns.length, totalTokens: turns.reduce((sum, turn) => sum + turn.totalTokens, 0), totalInput,
    cacheReadTokens, cacheWriteTokens: turns.reduce((sum, turn) => sum + turn.cacheWrite, 0),
    freshInputTokens: turns.reduce((sum, turn) => sum + turn.freshInput, 0),
    outputTokens: turns.reduce((sum, turn) => sum + turn.output, 0),
    cacheHitPct: rate(cacheReadTokens, totalInput), contextTaxTokens,
    cacheBreakCount: turns.filter((turn) => turn.cacheBreak !== null).length,
    // Findings are heuristic signals with independent estimates and can overlap.
    estWastedTokens: findings.reduce((sum, f) => sum + f.estWastedTokens, 0),
    healthScore, grade: gradeFor(healthScore), findingsCount: findings.length, topFindingKind: topFinding?.kind ?? null,
  }
  return { summary, turns, findings }
}

function recommendation(f: AutopsyFinding): AutopsyRecommendation {
  const snippets: Partial<Record<AutopsyFinding['actionCode'], string>> = {
    compact_earlier: '/compact',
    use_line_ranges: 'Read only the line ranges needed for the current task. Reuse earlier reads when the file has not changed.',
  }
  return {
    id: 'recommendation-' + f.id, actionCode: f.actionCode, severity: f.severity,
    estSavableTokens: f.estWastedTokens, copySnippet: snippets[f.actionCode] ?? null,
    params: { ...f.params, turnStart: f.turnStart, turnEnd: f.turnEnd },
  }
}

export function demoSessions(now: Date): SessionInput[] {
  const minute = 60_000
  const anchor = Math.floor(now.getTime() / (15 * minute)) * 15 * minute
  function session(id: string, source: Source, project: string): SessionInput {
    return { sessionId: 'demo_sess_' + id, source, projectId: 'prj_demo_' + project, projectName: 'Project ' + project, turns: [] }
  }
  function add(s: SessionInput, minutesAgo: number, input: number, cacheRead: number, output: number, options: {
    cacheWrite?: number
    model?: string
    tools?: SessionTool[]
  } = {}) {
    const time = anchor - minutesAgo * minute
    const codex = s.source === 'codex'
    const cacheWrite = options.cacheWrite ?? 0
    s.turns.push({
      time, lastTime: time, model: options.model ?? (codex ? 'gpt-5-codex' : 'claude-sonnet-4-6'),
      input, cacheRead, cacheWrite, output, totalTokens: input + output + (codex ? 0 : cacheRead + cacheWrite),
      reasoning: codex ? Math.floor(output / 4) : 0, tools: options.tools ?? [],
    })
  }

  const spike = session('spike', 'codex', '01')
  add(spike, 9, 11_000, 8_500, 550)
  add(spike, 8, 16_000, 14_800, 630)
  add(spike, 2, 17_500, 500, 840, {
    tools: [{ name: 'shell', file: null, hasLineRange: false, error: false, outputChars: 52_400 }],
  })
  add(spike, 1, 18_000, 16_100, 510)

  const loop = session('loop', 'claude', '02')
  for (let i = 0; i < 4; i++) {
    add(loop, 13 - i, 500 + i * 100, 8_200 + i * 100, 460, {
      cacheWrite: 400,
      tools: [
        { name: 'Read', file: { key: 'demo-file', label: 'format.test.ts' }, hasLineRange: false, error: false, outputChars: 3_200 },
        { name: 'Bash', file: null, hasLineRange: false, error: true, outputChars: 120 },
      ],
    })
  }

  const tax = session('tax', 'codex', '01')
  add(tax, 17, 14_000, 8_000, 380)
  add(tax, 16, 14_500, 1_500, 460, { model: 'gpt-5-mini' })
  add(tax, 15, 15_000, 12_450, 550, { model: 'gpt-5-mini' })

  const healthy = session('healthy', 'claude', '03')
  for (let i = 0; i < 5; i++) {
    add(healthy, 24 - i, 500, 9_200, 250 + i * 30, { cacheWrite: 300 })
  }
  return [spike, loop, tax, healthy]
}

function endOf(session: SessionInput): number {
  return session.turns.reduce((end, turn) => Math.max(end, turn.lastTime), session.turns[0].time)
}

async function dataset(options: CachefyOptions, now: Date) {
  const sessions = options.mode === 'demo'
    ? demoSessions(now)
    : (await Promise.all([readSessions('codex', options.paths.codex), readSessions('claude', options.paths.claude)])).flat()
  const projects = new Map(sessions.map((s) => [s.projectId, s.projectName]))
  const names = resolveProjectNames(projects, {}, options.privacy).displayNames
  return { sessions, names }
}

function overview(sessions: SessionSummary[], issues: Map<AutopsyFindingKind, number>): CachefyOverview {
  const sourceTotals = {
    codex: { sessions: 0, read: 0, input: 0, waste: 0 },
    claude: { sessions: 0, read: 0, input: 0, waste: 0 },
  }
  let turnCount = 0
  let totalTokens = 0
  let scores = 0
  let totalCacheBreaks = 0
  let contextTax = 0
  for (const session of sessions) {
    const source = sourceTotals[session.source]
    source.sessions++
    source.read += session.cacheReadTokens
    source.input += session.totalInput
    source.waste += session.estWastedTokens
    turnCount += session.turnCount
    totalTokens += session.totalTokens
    scores += session.healthScore
    totalCacheBreaks += session.cacheBreakCount
    contextTax += session.contextTaxTokens
  }
  const { codex, claude } = sourceTotals
  const sessionCount = sessions.length
  const avgHealthScore = sessionCount ? scores / sessionCount : null
  return {
    sessionCount, turnCount, totalTokens,
    weightedCacheHitPct: rate(codex.read + claude.read, codex.input + claude.input),
    avgHealthScore, overallGrade: avgHealthScore === null ? null : gradeFor(avgHealthScore), totalCacheBreaks,
    totalEstWastedTokens: codex.waste + claude.waste, avgContextTaxTokens: sessionCount ? contextTax / sessionCount : 0,
    topIssueKind: [...issues].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null,
    bySource: {
      codex: { sessions: codex.sessions, cacheHitPct: rate(codex.read, codex.input), estWastedTokens: codex.waste },
      claude: { sessions: claude.sessions, cacheHitPct: rate(claude.read, claude.input), estWastedTokens: claude.waste },
    },
  }
}

export async function listSessions(options: ListOptions): Promise<SessionsListResponse> {
  const now = options.now ?? new Date()
  const { sessions, names } = await dataset(options, now)
  const start = options.range === 'all' ? -Infinity : resolveRange(options.range, now).startMs
  const filtered = sessions.filter((s) =>
    (options.source === 'all' || s.source === options.source) &&
    (options.projectId === null || s.projectId === options.projectId) &&
    s.turns[0].time <= now.getTime() && endOf(s) >= start,
  )
  const items: SessionSummary[] = []
  const issues = new Map<AutopsyFindingKind, number>()
  for (const s of filtered) {
    const { summary, findings } = analyze(s, names.get(s.projectId) ?? 'Unknown', options.privacy)
    items.push(summary)
    for (const f of findings) issues.set(f.kind, (issues.get(f.kind) ?? 0) + 1)
  }
  items.sort((a, b) => b.endedAt.localeCompare(a.endedAt) || a.sessionId.localeCompare(b.sessionId))
  return {
    mode: options.mode, generatedAt: now.toISOString(), range: options.range, privacy: options.privacy,
    overview: overview(items, issues), sessions: items,
  }
}

export async function sessionDetail(id: string, options: CachefyOptions): Promise<SessionDetail | null> {
  const { sessions, names } = await dataset(options, options.now ?? new Date())
  const session = sessions.find((s) => s.sessionId === id)
  if (!session) return null
  const { summary, turns, findings } = analyze(session, names.get(session.projectId) ?? 'Unknown', options.privacy)
  const { grade, healthScore, cacheHitPct, totalTokens, estWastedTokens, turnCount, cacheBreakCount, source, startedAt, endedAt } = summary
  return {
    ...summary, mode: options.mode, privacy: options.privacy, turns, findings, recommendations: findings.map(recommendation),
    shareMetrics: {
      grade, healthScore, cacheHitPct, totalTokens, estWastedTokens, turnCount, cacheBreakCount, source, startedAt, endedAt,
      turnBars: turns.map((turn) => ({
        cacheRead: turn.cacheRead, freshAndWrite: turn.freshInput + turn.cacheWrite,
        output: turn.output, hasBreak: turn.cacheBreak !== null,
      })),
    },
  }
}
