import { homedir } from 'node:os'
import { join } from 'node:path'
import type {
  AttributionItem,
  CodexQuotaWindow,
  HeatmapCell,
  ModelSummary,
  PeriodComparison,
  ProjectSummary,
  QuotaReading,
  QuotaRow,
  RangeKey,
  RecordEventRow,
  RecordsResponse,
  Report,
  ReportBucket,
  ReportRow,
  Source,
  SourceHealth,
  SourcePeriodComparison,
  TokenComponents,
  UsageEvent,
  WeeklyShareDay,
  WeeklyShareSummary,
} from '../contract.js'
import { read } from '../sources/read.js'
import { resolveProjectNames, sanitizeCsvCell } from './project.js'
import { formatLocalDateKey, localMidnight, resolveRange } from './ranges.js'
import { createEmptyState, LocalStore, type StoredState } from './store.js'

const IDS: Source[] = ['codex', 'claude']

export const DEFAULT_ROOTS: Record<Source, string> = {
  codex: join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions'),
  claude: join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects'),
}

export interface ReportOptions {
  mode: 'local' | 'demo'
  range?: RangeKey
  days?: 1 | 7
  from?: Date | null
  to?: Date | null
  privacy?: boolean
  now?: Date
  paths?: Record<Source, string>
  store?: LocalStore | null
  persist?: boolean
}

export interface RecordsQuery {
  mode: 'local' | 'demo'
  range: RangeKey
  from?: Date | null
  to?: Date | null
  privacy: boolean
  view: 'events' | 'summary'
  source?: Source | 'all'
  projectId?: string | null
  model?: string | null
  q?: string | null
  bucketStart?: number | null
  bucketEnd?: number | null
  dayOfWeek?: number | null
  hour?: number | null
  sort?: 'time' | 'tokens' | 'source' | 'project' | 'model'
  dir?: 'asc' | 'desc'
  page?: number
  pageSize?: 25 | 50 | 100
  now?: Date
  paths?: Record<Source, string>
  store?: LocalStore | null
}

// Deterministic synthetic data generator for Demo mode — NEVER touches local files or CLI!
function buildDemoDataset(now: Date): {
  events: UsageEvent[]
  quotaHistory: QuotaReading[]
  codexQuota: CodexQuotaWindow[] | null
} {
  const events: UsageEvent[] = []
  const nowMs = now.getTime()
  const HOUR = 3_600_000
  const DAY = 24 * HOUR

  const demoProjects = [
    { id: 'prj_demo_01', name: 'Project 01', weight: 1.55 },
    { id: 'prj_demo_02', name: 'Project 02', weight: 1.05 },
    { id: 'prj_demo_03', name: 'Project 03', weight: 0.72 },
  ]
  const codexModels = ['gpt-5-codex', 'gpt-5-mini-codex']
  const claudeModels = ['claude-sonnet-4-5', 'claude-opus-4-1']

  const hashNum = (seed: number) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }

  let seq = 0
  for (let dayOffset = 37; dayOffset >= 0; dayOffset--) {
    const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset)
    // Leave dayOffset === 5 completely missing (0 events) so Weekly Share PNG showcases missing day vs active days!
    if (dayOffset === 5) continue

    const hours =
      dayOffset === 0
        ? Array.from({ length: Math.max(1, now.getHours() + 1) }, (_, h) => h)
        : dayOffset <= 2
          ? Array.from({ length: 24 }, (_, h) => h)
          : [9, 11, 14, 16, 19, 21]

    for (const hour of hours) {
      const slotDate = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate(), hour, 15, 0, 0)
      const slotMs = slotDate.getTime()
      if (slotMs > nowMs) continue

      // Leave an authentic intra-day missing gap at 03:00-04:00 to distinguish gaps from measured 0
      if (dayOffset <= 1 && (hour === 3 || hour === 4)) continue

      for (const [pIdx, proj] of demoProjects.entries()) {
        for (const [sIdx, source] of IDS.entries()) {
          const seed = dayOffset * 1000 + hour * 37 + pIdx * 13 + sIdx * 7
          const r = hashNum(seed)
          if (dayOffset > 1 && r < 0.35) continue

          const isRecentHour = nowMs - slotMs <= HOUR
          const isSpikeHour = nowMs - slotMs >= 2 * HOUR && nowMs - slotMs <= 4 * HOUR && pIdx === 0 && source === 'codex'
          const count = isSpikeHour ? 4 : isRecentHour ? 3 : 1

          for (let k = 0; k < count; k++) {
            const minuteOffset = isRecentHour ? Math.max(2, Math.min(55, k * 14 + pIdx * 3 + sIdx * 5)) : k * 11 + pIdx * 4
            const evTime = isRecentHour
              ? Math.min(nowMs - 90_000, nowMs - (k * 16 + pIdx * 5 + sIdx * 3 + 2) * 60_000)
              : Math.min(nowMs - 60_000, slotMs + minuteOffset * 60_000)
            if (evTime > nowMs) continue

            const baseTokens = Math.round((1400 + hashNum(seed + k * 19) * 6200) * proj.weight * (isSpikeHour ? 2.8 : 1))
            const input = Math.round(baseTokens * 0.62)
            const output = Math.round(baseTokens * 0.24)
            const cacheRead = Math.round(baseTokens * (source === 'codex' ? 0.32 : 0.10))
            const cacheWrite = source === 'claude' ? Math.max(0, baseTokens - input - output - cacheRead) : null
            const reasoning = source === 'codex' ? Math.round(output * 0.35) : null
            const totalTokens = source === 'codex' ? input + output : input + output + cacheRead + (cacheWrite ?? 0)
            const model =
              source === 'codex'
                ? codexModels[(pIdx + k) % codexModels.length]
                : claudeModels[(pIdx + k) % claudeModels.length]

            events.push({
              id: `demo_${++seq}`,
              time: evTime,
              source,
              projectId: proj.id,
              projectName: proj.name,
              model,
              tokens: totalTokens,
              inputTokens: input,
              outputTokens: output,
              cacheReadTokens: cacheRead,
              cacheWriteTokens: cacheWrite,
              reasoningTokens: reasoning,
              cacheIncludedInInput: source === 'codex',
            })
          }
        }
      }
    }
  }

  const quotaHistory: QuotaReading[] = []
  const resetPast = new Date(nowMs - 4 * HOUR).toISOString()
  const resetFuture5h = new Date(nowMs + 2.5 * HOUR).toISOString()
  const resetFutureWeek = new Date(nowMs + 3.4 * DAY).toISOString()
  const checkpoints = [
    { agoH: 20, g5: 62, gw: 93, c5: 48, cw: 79, reset5: resetPast },
    { agoH: 15, g5: 38, gw: 91, c5: 22, cw: 74, reset5: resetPast },
    { agoH: 9, g5: 19, gw: 90, c5: 11, cw: 70, reset5: resetPast },
    { agoH: 3.5, g5: 94, gw: 89, c5: 82, cw: 68, reset5: resetFuture5h },
    { agoH: 1.5, g5: 81, gw: 89, c5: 61, cw: 66, reset5: resetFuture5h },
    { agoH: 0.15, g5: 72, gw: 89, c5: 46, cw: 65, reset5: resetFuture5h },
  ]
  for (const cp of checkpoints) {
    const cap = new Date(nowMs - cp.agoH * HOUR).toISOString()
    quotaHistory.push(
      { capturedAt: cap, group: 'Gemini Models', window: '5h', remaining: cp.g5, resetAt: cp.reset5 },
      { capturedAt: cap, group: 'Gemini Models', window: 'week', remaining: cp.gw, resetAt: resetFutureWeek },
      { capturedAt: cap, group: 'Claude and GPT models', window: '5h', remaining: cp.c5, resetAt: cp.reset5 },
      { capturedAt: cap, group: 'Claude and GPT models', window: 'week', remaining: cp.cw, resetAt: resetFutureWeek },
    )
  }

  return { events, quotaHistory, codexQuota: null }
}

function buildLegacyDemoRows(days: 1 | 7, now: Date): ReportRow[] {
  const rows: ReportRow[] = []
  for (const [i, id] of IDS.entries()) {
    for (let n = days - 1; n >= 0; n--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)
      for (let j = 0; j < 3; j++) {
        rows.push({
          date: formatLocalDateKey(day.getTime()),
          source: id,
          project: 'Project 0' + (j + 1),
          projectId: 'prj_demo_0' + (j + 1),
          model: i ? 'claude-demo' : 'gpt-demo',
          tokens: 1200 + (((n + 3) * (j + 2) * (i + 5) * 547) % 19000),
        })
      }
    }
  }
  return rows
}

function roundPercentages(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0)
  if (total <= 0) return values.map(() => 0)
  const raw = values.map((v) => (v / total) * 100)
  const floors = raw.map((v) => Math.floor(v))
  let remainder = 100 - floors.reduce((a, b) => a + b, 0)
  const order = raw
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac)
  for (let i = 0; i < remainder && i < order.length; i++) {
    floors[order[i].idx] += 1
  }
  return floors
}

function computeComponents(events: UsageEvent[]): TokenComponents {
  let inputSum = 0, inputSeen = false
  let outputSum = 0, outputSeen = false
  let cacheReadSum = 0, cacheReadSeen = false
  let cacheWriteSum = 0, cacheWriteSeen = false
  let reasoningSum = 0, reasoningSeen = false

  let codexInput = 0, codexInputSeen = false
  let codexCache = 0, codexCacheSeen = false
  let claudeInput = 0, claudeInputSeen = false
  let claudeCacheRead = 0, claudeCacheReadSeen = false
  let claudeCacheWrite = 0, claudeCacheWriteSeen = false

  let measuredEvents = 0
  let missingBreakdownEvents = 0

  for (const ev of events) {
    const hasAny = ev.inputTokens !== null || ev.outputTokens !== null
    if (hasAny) measuredEvents++
    else missingBreakdownEvents++

    if (ev.inputTokens !== null) {
      inputSum += ev.inputTokens
      inputSeen = true
      if (ev.source === 'codex') { codexInput += ev.inputTokens; codexInputSeen = true }
      else { claudeInput += ev.inputTokens; claudeInputSeen = true }
    }
    if (ev.outputTokens !== null) {
      outputSum += ev.outputTokens
      outputSeen = true
    }
    if (ev.cacheReadTokens !== null) {
      cacheReadSum += ev.cacheReadTokens
      cacheReadSeen = true
      if (ev.source === 'codex') { codexCache += ev.cacheReadTokens; codexCacheSeen = true }
      else { claudeCacheRead += ev.cacheReadTokens; claudeCacheReadSeen = true }
    }
    if (ev.cacheWriteTokens !== null) {
      cacheWriteSum += ev.cacheWriteTokens
      cacheWriteSeen = true
      if (ev.source === 'claude') { claudeCacheWrite += ev.cacheWriteTokens; claudeCacheWriteSeen = true }
    }
    if (ev.reasoningTokens !== null) {
      reasoningSum += ev.reasoningTokens
      reasoningSeen = true
    }
  }

  return {
    inputTokens: inputSeen ? inputSum : null,
    outputTokens: outputSeen ? outputSum : null,
    cacheReadTokens: cacheReadSeen ? cacheReadSum : null,
    cacheWriteTokens: cacheWriteSeen ? cacheWriteSum : null,
    reasoningTokens: reasoningSeen ? reasoningSum : null,
    codexCacheReadTokens: codexCacheSeen ? codexCache : null,
    codexInputTokens: codexInputSeen ? codexInput : null,
    claudeInputTokens: claudeInputSeen ? claudeInput : null,
    claudeCacheReadTokens: claudeCacheReadSeen ? claudeCacheRead : null,
    claudeCacheWriteTokens: claudeCacheWriteSeen ? claudeCacheWrite : null,
    measuredEvents,
    missingBreakdownEvents,
  }
}

function buildHeatmap(events: UsageEvent[], enabled: boolean): { enabled: boolean; cells: HeatmapCell[] } {
  if (!enabled) return { enabled: false, cells: [] }
  const map = new Map<string, HeatmapCell>()
  for (const ev of events) {
    const d = new Date(ev.time)
    const jsDay = d.getDay()
    const dayOfWeek = jsDay === 0 ? 6 : jsDay - 1
    const hour = d.getHours()
    const key = `${dayOfWeek}-${hour}`
    const hourStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0)
    const hourEnd = new Date(hourStart.getTime() + 3_600_000)
    const cur = map.get(key)
    if (!cur) {
      map.set(key, {
        dayOfWeek,
        hour,
        tokens: ev.tokens,
        events: 1,
        sampleStart: hourStart.toISOString(),
        sampleEnd: hourEnd.toISOString(),
      })
    } else {
      cur.tokens += ev.tokens
      cur.events += 1
      if (hourStart.getTime() > Date.parse(cur.sampleStart)) {
        cur.sampleStart = hourStart.toISOString()
        cur.sampleEnd = hourEnd.toISOString()
      }
    }
  }
  return { enabled: true, cells: [...map.values()] }
}

/**
 * Always computes the exact last 7 local calendar days ending today (independent of selected range)
 * with zero PII, zero project names, and clear separation of missing days vs measured zero.
 */
function buildWeeklyShareSummary(
  mode: 'local' | 'demo',
  allEvents: UsageEvent[],
  now: Date,
): WeeklyShareSummary {
  const nowMs = now.getTime()
  const startDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0)
  const startMs = startDay.getTime()

  const dayMap = new Map<string, WeeklyShareDay>()
  const orderedKeys: string[] = []
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 0, 0, 0, 0)
    const key = formatLocalDateKey(d.getTime())
    orderedKeys.push(key)
    dayMap.set(key, {
      date: key,
      tokens: 0,
      events: 0,
      bySource: { codex: 0, claude: 0 },
      eventsBySource: { codex: 0, claude: 0 },
      hasData: false,
    })
  }

  let totalTokens = 0
  let totalEvents = 0
  const bySource: Record<Source, number> = { codex: 0, claude: 0 }
  const eventsBySource: Record<Source, number> = { codex: 0, claude: 0 }

  for (const ev of allEvents) {
    if (ev.time < startMs || ev.time > nowMs) continue
    const key = formatLocalDateKey(ev.time)
    const slot = dayMap.get(key)
    if (!slot) continue
    slot.tokens += ev.tokens
    slot.events += 1
    slot.bySource[ev.source] += ev.tokens
    slot.eventsBySource[ev.source] += 1
    slot.hasData = true

    totalTokens += ev.tokens
    totalEvents += 1
    bySource[ev.source] += ev.tokens
    eventsBySource[ev.source] += 1
  }

  return {
    mode,
    startDate: orderedKeys[0],
    endDate: orderedKeys[orderedKeys.length - 1],
    totalTokens,
    totalEvents,
    bySource,
    eventsBySource,
    days: orderedKeys.map((k) => dayMap.get(k)!),
  }
}

function buildQuotaSection(history: QuotaReading[], startMs: number, endMs: number, nowMs: number) {
  const sorted = [...history].sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
  const distinctCaptures = [...new Set(sorted.map((r) => r.capturedAt))]
  const latestCapturedAt = distinctCaptures.length ? distinctCaptures[distinctCaptures.length - 1] : null

  const latestRowsMap = new Map<string, QuotaRow & { expired: boolean }>()
  if (latestCapturedAt) {
    for (const r of sorted) {
      if (r.capturedAt !== latestCapturedAt) continue
      const resetMs = r.resetAt ? Date.parse(r.resetAt) : NaN
      const expired = Number.isFinite(resetMs) && resetMs < nowMs
      latestRowsMap.set(`${r.group}|${r.window}`, {
        group: r.group,
        window: r.window,
        remaining: r.remaining,
        reset: r.resetAt,
        capturedAt: r.capturedAt,
        expired,
      })
    }
  }

  const inRange = sorted.filter((r) => {
    const t = Date.parse(r.capturedAt)
    return Number.isFinite(t) && t >= startMs && t <= endMs
  })

  return {
    latestCapturedAt,
    latest: [...latestRowsMap.values()],
    history: inRange,
    totalChecks: distinctCaptures.length,
  }
}

interface LoadedData {
  allEvents: UsageEvent[]
  sourceHealth: SourceHealth[]
  storedState: StoredState
  quotaHistory: QuotaReading[]
  codexQuota: CodexQuotaWindow[] | null
}

async function loadDataset(options: {
  mode: 'local' | 'demo'
  now: Date
  paths: Record<Source, string>
  store: LocalStore | null
  persist: boolean
}): Promise<LoadedData> {
  if (options.mode === 'demo') {
    const demo = buildDemoDataset(options.now)
    const countBySource: Record<Source, number> = { codex: 0, claude: 0 }
    let earliest: number | null = null
    let latest: number | null = null
    for (const ev of demo.events) {
      countBySource[ev.source]++
      if (earliest === null || ev.time < earliest) earliest = ev.time
      if (latest === null || ev.time > latest) latest = ev.time
    }
    const sourceHealth: SourceHealth[] = IDS.map((id) => ({
      id,
      status: 'ok',
      skipped: 0,
      filesRead: 4,
      eventCount: countBySource[id],
      earliestAt: earliest ? new Date(earliest).toISOString() : null,
      latestAt: latest ? new Date(latest).toISOString() : null,
    }))
    return {
      allEvents: demo.events,
      sourceHealth,
      storedState: createEmptyState(),
      quotaHistory: demo.quotaHistory,
      codexQuota: null,
    }
  }

  const scanResults = await Promise.all(IDS.map((id) => read(id, options.paths[id], 0, true)))
  const liveEvents = scanResults.flatMap((r) => r.events)
  const codexQuotaRaw = scanResults.find((r) => r.state.id === 'codex')?.codexQuota ?? []
  const codexQuota = codexQuotaRaw.length ? codexQuotaRaw : null

  let storedState: StoredState
  if (options.store) {
    storedState = options.persist
      ? await options.store.mergeScannedEvents(liveEvents, options.now.getTime())
      : await options.store.load()
  } else {
    storedState = createEmptyState()
  }

  const combined = new Map<string, UsageEvent>()
  for (const ev of Object.values(storedState.events)) {
    combined.set(ev.id, ev)
  }
  for (const ev of liveEvents) {
    combined.set(ev.id, ev)
  }

  return {
    allEvents: [...combined.values()],
    sourceHealth: scanResults.map((r) => r.state),
    storedState,
    quotaHistory: storedState.quotaHistory,
    codexQuota,
  }
}

function computeComparison(
  curTokens: number,
  prevTokens: number,
  prevEvents: number,
  hasCoverageBeforePrev: boolean,
  missingBuckets: number,
): SourcePeriodComparison {
  const deltaTokens = curTokens - prevTokens
  if (prevTokens > 0) {
    return {
      totalTokens: prevTokens,
      totalEvents: prevEvents,
      deltaTokens,
      deltaPct: Math.round(((curTokens - prevTokens) / prevTokens) * 1000) / 10,
      status: 'ok',
      missingBuckets,
    }
  }
  if (hasCoverageBeforePrev && curTokens > 0) {
    return {
      totalTokens: 0,
      totalEvents: prevEvents,
      deltaTokens,
      deltaPct: null,
      status: 'new',
      missingBuckets,
    }
  }
  return {
    totalTokens: 0,
    totalEvents: prevEvents,
    deltaTokens,
    deltaPct: null,
    status: 'insufficient',
    missingBuckets,
  }
}

export async function buildReport(opts: ReportOptions): Promise<Report> {
  const now = opts.now ?? new Date()
  const nowMs = now.getTime()
  const isLegacyCall = opts.range === undefined && opts.days !== undefined
  const days: 1 | 7 = opts.days ?? (opts.range === '1h' || opts.range === '24h' || opts.range === 'today' ? 1 : 7)
  const range: RangeKey = opts.range ?? (days === 1 ? 'today' : '7d')
  const privacy = opts.privacy ?? isLegacyCall
  const paths = opts.paths ?? DEFAULT_ROOTS
  const store = opts.store === undefined ? (opts.mode === 'local' ? new LocalStore() : null) : opts.store
  const persist = opts.persist ?? (opts.mode === 'local' && store !== null)

  const loaded = await loadDataset({ mode: opts.mode, now, paths, store, persist })

  let earliestMs: number | null = null
  let latestMs: number | null = null
  const earliestBySource: Record<Source, number | null> = { codex: null, claude: null }
  const allProjectMap = new Map<string, string>()

  for (const ev of loaded.allEvents) {
    if (ev.time <= nowMs) {
      if (earliestMs === null || ev.time < earliestMs) earliestMs = ev.time
      if (latestMs === null || ev.time > latestMs) latestMs = ev.time
      const es = earliestBySource[ev.source]
      if (es === null || ev.time < es) earliestBySource[ev.source] = ev.time
    }
    if (!allProjectMap.has(ev.projectId) || allProjectMap.get(ev.projectId) === 'Unknown') {
      allProjectMap.set(ev.projectId, ev.projectName)
    }
  }

  const resolvedRange = resolveRange(range, now, {
    customFrom: opts.from,
    customTo: opts.to,
    earliestEventMs: earliestMs,
  })

  const legacyWindowStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime()
  const rangeStartMs = isLegacyCall ? legacyWindowStartMs : resolvedRange.startMs
  const rangeEndMs = isLegacyCall ? nowMs : resolvedRange.endMs

  const customLabels = opts.mode === 'demo' ? {} : loaded.storedState.projectLabels
  const resolvedNames = resolveProjectNames(allProjectMap, customLabels, privacy)
  const nameOf = (projectId: string) => resolvedNames.displayNames.get(projectId) ?? 'Unknown'

  const currentEvents: UsageEvent[] = []
  const previousEvents: UsageEvent[] = []
  const todayStartMs = localMidnight(now).getTime()
  let todayTokens = 0

  for (const ev of loaded.allEvents) {
    if (ev.time >= todayStartMs && ev.time <= nowMs) {
      todayTokens += ev.tokens
    }
    if (ev.time >= rangeStartMs && ev.time <= rangeEndMs) {
      currentEvents.push(ev)
    } else if (
      resolvedRange.prevStartMs !== null &&
      resolvedRange.prevEndMs !== null &&
      ev.time >= resolvedRange.prevStartMs &&
      ev.time < resolvedRange.prevEndMs
    ) {
      previousEvents.push(ev)
    }
  }

  // Bucket aggregation with exact per-source event counts & previous-period per-source totals
  const buckets: ReportBucket[] = resolvedRange.bucketEdges.map((edge, idx) => {
    const prevEdge = resolvedRange.prevBucketEdges?.[idx] ?? null
    return {
      start: new Date(edge.startMs).toISOString(),
      end: new Date(edge.endMs).toISOString(),
      tokens: 0,
      events: 0,
      bySource: { codex: 0, claude: 0 },
      eventsBySource: { codex: 0, claude: 0 },
      hasData: false,
      hasDataBySource: { codex: false, claude: false },
      prevTokens: prevEdge ? 0 : null,
      prevBySource: prevEdge ? { codex: 0, claude: 0 } : null,
      prevHasData: false,
      prevHasDataBySource: { codex: false, claude: false },
    }
  })

  const edges = resolvedRange.bucketEdges
  for (const ev of currentEvents) {
    for (let i = 0; i < edges.length; i++) {
      const isLast = i === edges.length - 1
      if (ev.time >= edges[i].startMs && (isLast ? ev.time <= edges[i].endMs : ev.time < edges[i].endMs)) {
        buckets[i].tokens += ev.tokens
        buckets[i].events += 1
        buckets[i].bySource[ev.source] += ev.tokens
        buckets[i].eventsBySource[ev.source] += 1
        buckets[i].hasData = true
        buckets[i].hasDataBySource[ev.source] = true
        break
      }
    }
  }

  if (resolvedRange.prevBucketEdges) {
    const pEdges = resolvedRange.prevBucketEdges
    for (const ev of previousEvents) {
      for (let i = 0; i < pEdges.length; i++) {
        const isLast = i === pEdges.length - 1
        if (ev.time >= pEdges[i].startMs && (isLast ? ev.time <= pEdges[i].endMs : ev.time < pEdges[i].endMs)) {
          buckets[i].prevTokens = (buckets[i].prevTokens ?? 0) + ev.tokens
          if (buckets[i].prevBySource) {
            buckets[i].prevBySource![ev.source] += ev.tokens
          }
          buckets[i].prevHasData = true
          buckets[i].prevHasDataBySource[ev.source] = true
          break
        }
      }
    }
  }

  let totalTokens = 0
  const bySource: Record<Source, number> = { codex: 0, claude: 0 }
  const eventsBySource: Record<Source, number> = { codex: 0, claude: 0 }
  const projectAgg = new Map<
    string,
    {
      projectId: string
      tokens: number
      events: number
      bySource: Record<Source, number>
      eventsBySource: Record<Source, number>
      models: Map<string, { tokens: number; events: number }>
      spark: number[]
    }
  >()
  const modelAgg = new Map<
    string,
    { tokens: number; events: number; bySource: Record<Source, number>; eventsBySource: Record<Source, number> }
  >()
  const groupedRowMap = new Map<string, ReportRow>()

  for (const ev of currentEvents) {
    totalTokens += ev.tokens
    bySource[ev.source] += ev.tokens
    eventsBySource[ev.source] += 1

    let p = projectAgg.get(ev.projectId)
    if (!p) {
      p = {
        projectId: ev.projectId,
        tokens: 0,
        events: 0,
        bySource: { codex: 0, claude: 0 },
        eventsBySource: { codex: 0, claude: 0 },
        models: new Map(),
        spark: new Array(Math.min(12, Math.max(1, buckets.length))).fill(0),
      }
      projectAgg.set(ev.projectId, p)
    }
    p.tokens += ev.tokens
    p.events += 1
    p.bySource[ev.source] += ev.tokens
    p.eventsBySource[ev.source] += 1
    const pm = p.models.get(ev.model) ?? { tokens: 0, events: 0 }
    pm.tokens += ev.tokens
    pm.events += 1
    p.models.set(ev.model, pm)

    const span = Math.max(1, rangeEndMs - rangeStartMs)
    const sparkIdx = Math.min(p.spark.length - 1, Math.max(0, Math.floor(((ev.time - rangeStartMs) / span) * p.spark.length)))
    p.spark[sparkIdx] += ev.tokens

    const m = modelAgg.get(ev.model) ?? {
      tokens: 0,
      events: 0,
      bySource: { codex: 0, claude: 0 },
      eventsBySource: { codex: 0, claude: 0 },
    }
    m.tokens += ev.tokens
    m.events += 1
    m.bySource[ev.source] += ev.tokens
    m.eventsBySource[ev.source] += 1
    modelAgg.set(ev.model, m)

    const dKey = formatLocalDateKey(ev.time)
    const pName = nameOf(ev.projectId)
    const rKey = `${dKey}|${ev.source}|${ev.projectId}|${ev.model}`
    const existing = groupedRowMap.get(rKey)
    if (!existing) {
      groupedRowMap.set(rKey, {
        date: dKey,
        source: ev.source,
        project: pName,
        projectId: ev.projectId,
        model: ev.model,
        tokens: ev.tokens,
        events: 1,
        inputTokens: ev.inputTokens,
        outputTokens: ev.outputTokens,
        cacheReadTokens: ev.cacheReadTokens,
        cacheWriteTokens: ev.cacheWriteTokens,
      })
    } else {
      existing.tokens += ev.tokens
      existing.events = (existing.events ?? 0) + 1
      if (ev.inputTokens !== null) existing.inputTokens = (existing.inputTokens ?? 0) + ev.inputTokens
      if (ev.outputTokens !== null) existing.outputTokens = (existing.outputTokens ?? 0) + ev.outputTokens
      if (ev.cacheReadTokens !== null) existing.cacheReadTokens = (existing.cacheReadTokens ?? 0) + ev.cacheReadTokens
      if (ev.cacheWriteTokens !== null) existing.cacheWriteTokens = (existing.cacheWriteTokens ?? 0) + ev.cacheWriteTokens
    }
  }

  const projectListRaw = [...projectAgg.values()].sort(
    (a, b) => b.tokens - a.tokens || b.events - a.events || nameOf(a.projectId).localeCompare(nameOf(b.projectId)),
  )
  const projShares = roundPercentages(projectListRaw.map((p) => p.tokens))
  const projects: ProjectSummary[] = projectListRaw.map((p, idx) => ({
    projectId: p.projectId,
    name: nameOf(p.projectId),
    defaultName: resolvedNames.defaultNames.get(p.projectId) ?? 'Unknown',
    alias: resolvedNames.aliases.get(p.projectId) ?? 'Unknown',
    hasCustomLabel: resolvedNames.hasCustomLabel.get(p.projectId) ?? false,
    tokens: p.tokens,
    events: p.events,
    bySource: p.bySource,
    eventsBySource: p.eventsBySource,
    models: [...p.models.entries()]
      .map(([model, v]) => ({ model, tokens: v.tokens, events: v.events }))
      .sort((a, b) => b.tokens - a.tokens || b.events - a.events),
    spark: p.spark,
    sharePct: projShares[idx] ?? 0,
  }))

  const modelListRaw = [...modelAgg.entries()].sort(
    (a, b) => b[1].tokens - a[1].tokens || b[1].events - a[1].events || a[0].localeCompare(b[0]),
  )
  const modelShares = roundPercentages(modelListRaw.map((m) => m[1].tokens))
  const models: ModelSummary[] = modelListRaw.map(([model, v], idx) => ({
    model,
    tokens: v.tokens,
    events: v.events,
    bySource: v.bySource,
    eventsBySource: v.eventsBySource,
    sharePct: modelShares[idx] ?? 0,
  }))

  // Period comparison (overall AND per-source) & Spike attribution
  let previous: PeriodComparison | null = null
  let attribution: Report['attribution'] = null

  if (resolvedRange.prevStartMs !== null && resolvedRange.prevEndMs !== null && range !== 'all') {
    const prevBySourceTokens: Record<Source, number> = { codex: 0, claude: 0 }
    const prevBySourceEvents: Record<Source, number> = { codex: 0, claude: 0 }
    for (const ev of previousEvents) {
      prevBySourceTokens[ev.source] += ev.tokens
      prevBySourceEvents[ev.source] += 1
    }
    const prevTotal = prevBySourceTokens.codex + prevBySourceTokens.claude
    const prevMissingBuckets = buckets.filter((b) => !b.prevHasData).length
    const hasCoverageBeforePrev = earliestMs !== null && earliestMs <= resolvedRange.prevStartMs

    const overallComp = computeComparison(
      totalTokens,
      prevTotal,
      previousEvents.length,
      hasCoverageBeforePrev,
      prevMissingBuckets,
    )
    const codexComp = computeComparison(
      bySource.codex,
      prevBySourceTokens.codex,
      prevBySourceEvents.codex,
      earliestBySource.codex !== null && earliestBySource.codex <= resolvedRange.prevStartMs,
      buckets.filter((b) => !b.prevHasDataBySource.codex).length,
    )
    const claudeComp = computeComparison(
      bySource.claude,
      prevBySourceTokens.claude,
      prevBySourceEvents.claude,
      earliestBySource.claude !== null && earliestBySource.claude <= resolvedRange.prevStartMs,
      buckets.filter((b) => !b.prevHasDataBySource.claude).length,
    )

    previous = {
      start: new Date(resolvedRange.prevStartMs).toISOString(),
      end: new Date(resolvedRange.prevEndMs).toISOString(),
      ...overallComp,
      bySource: {
        codex: codexComp,
        claude: claudeComp,
      },
    }

    const prevProjTokens = new Map<string, number>()
    const prevModelTokens = new Map<string, number>()
    for (const ev of previousEvents) {
      prevProjTokens.set(ev.projectId, (prevProjTokens.get(ev.projectId) ?? 0) + ev.tokens)
      prevModelTokens.set(ev.model, (prevModelTokens.get(ev.model) ?? 0) + ev.tokens)
    }

    const allProjIds = new Set([...projectAgg.keys(), ...prevProjTokens.keys()])
    const projDeltas: AttributionItem[] = [...allProjIds]
      .map((pid) => {
        const cur = projectAgg.get(pid)?.tokens ?? 0
        const prev = prevProjTokens.get(pid) ?? 0
        const delta = cur - prev
        const topModel = projects.find((x) => x.projectId === pid)?.models[0]?.model
        return {
          id: pid,
          label: nameOf(pid),
          currentTokens: cur,
          previousTokens: prev,
          deltaTokens: delta,
          deltaPct: prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null,
          status: (prev > 0 ? 'ok' : 'new') as 'ok' | 'new',
          topModel,
        }
      })
      .filter((x) => x.deltaTokens !== 0)
      .sort((a, b) => b.deltaTokens - a.deltaTokens)

    const allModelIds = new Set([...modelAgg.keys(), ...prevModelTokens.keys()])
    const modelDeltas: AttributionItem[] = [...allModelIds]
      .map((mid) => {
        const cur = modelAgg.get(mid)?.tokens ?? 0
        const prev = prevModelTokens.get(mid) ?? 0
        const delta = cur - prev
        return {
          id: mid,
          label: mid,
          currentTokens: cur,
          previousTokens: prev,
          deltaTokens: delta,
          deltaPct: prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null,
          status: (prev > 0 ? 'ok' : 'new') as 'ok' | 'new',
        }
      })
      .filter((x) => x.deltaTokens !== 0)
      .sort((a, b) => b.deltaTokens - a.deltaTokens)

    attribution = {
      topProject: projDeltas.find((d) => d.deltaTokens > 0) ?? projDeltas[0] ?? null,
      topModel: modelDeltas.find((d) => d.deltaTokens > 0) ?? modelDeltas[0] ?? null,
      projects: projDeltas.slice(0, 6),
      models: modelDeltas.slice(0, 6),
    }
  }

  const rows: ReportRow[] =
    opts.mode === 'demo' && isLegacyCall
      ? buildLegacyDemoRows(days, now)
      : [...groupedRowMap.values()].sort((a, b) => a.date.localeCompare(b.date) || b.tokens - a.tokens)

  const activeBuckets = buckets.filter((b) => b.hasData).length
  const missingBuckets = buckets.length - activeBuckets
  const totalFilesRead = loaded.sourceHealth.reduce((s, h) => s + h.filesRead, 0)
  const totalSkippedLines = loaded.sourceHealth.reduce((s, h) => s + h.skipped, 0)

  const warnings: string[] = []
  for (const src of loaded.sourceHealth) {
    if (src.status === 'missing') warnings.push(`${src.id}:missing`)
    if (src.status === 'error') warnings.push(`${src.id}:error`)
    if (src.skipped > 0) warnings.push(`${src.id}:skipped:${src.skipped}`)
  }
  if (missingBuckets > 0 && currentEvents.length > 0) {
    warnings.push(`gaps:${missingBuckets}/${buckets.length}`)
  }

  const safeSavedFilters = loaded.storedState.savedFilters.map((f, idx) => ({
    ...f,
    name: privacy ? `Filter ${String(idx + 1).padStart(2, '0')}` : f.name,
  }))

  const weeklyShare = buildWeeklyShareSummary(opts.mode, loaded.allEvents, now)

  return {
    mode: opts.mode,
    generatedAt: now.toISOString(),
    days,
    range,
    start: new Date(rangeStartMs).toISOString(),
    end: new Date(rangeEndMs).toISOString(),
    granularity: resolvedRange.granularity,
    privacy,
    sources: loaded.sourceHealth.map((h) => ({ id: h.id, status: h.status, skipped: h.skipped })),
    rows,
    buckets,
    summary: {
      totalTokens,
      totalEvents: currentEvents.length,
      activeProjects: projects.length,
      topModel: models[0]?.model ?? null,
      topProject: projects[0]
        ? { projectId: projects[0].projectId, name: projects[0].name, tokens: projects[0].tokens }
        : null,
      activeBuckets,
      totalBuckets: buckets.length,
      missingBuckets,
      todayTokens,
      bySource,
      eventsBySource,
      components: computeComponents(currentEvents),
    },
    previous,
    attribution,
    projects,
    models,
    heatmap: buildHeatmap(currentEvents, range !== '1h'),
    weeklyShare,
    quota: {
      antigravity: buildQuotaSection(loaded.quotaHistory, rangeStartMs, rangeEndMs, nowMs),
      codex: loaded.codexQuota,
    },
    health: {
      lastScanAt: now.toISOString(),
      retention: loaded.storedState.retention,
      earliestEventAt: earliestMs !== null ? new Date(earliestMs).toISOString() : null,
      latestEventAt: latestMs !== null ? new Date(latestMs).toISOString() : null,
      persistedEvents: Object.keys(loaded.storedState.events).length,
      totalFilesRead,
      totalSkippedLines,
      missingBuckets,
      totalBuckets: buckets.length,
      sources: loaded.sourceHealth,
      warnings,
    },
    userState: {
      dailyGoal: loaded.storedState.dailyGoal,
      savedFilters: safeSavedFilters,
      favoriteProjects: loaded.storedState.favoriteProjects,
    },
  }
}

export async function report(
  days: 1 | 7,
  mode: 'local' | 'demo',
  now = new Date(),
  paths = DEFAULT_ROOTS,
): Promise<Report> {
  return buildReport({
    days,
    mode,
    now,
    paths,
    privacy: true,
    store: null,
    persist: false,
  })
}

async function resolveFilteredEvents(query: RecordsQuery): Promise<{
  events: RecordEventRow[]
  summary: ReportRow[]
  totalTokens: number
}> {
  const now = query.now ?? new Date()
  const nowMs = now.getTime()
  const paths = query.paths ?? DEFAULT_ROOTS
  const store = query.store === undefined ? (query.mode === 'local' ? new LocalStore() : null) : query.store
  const loaded = await loadDataset({ mode: query.mode, now, paths, store, persist: false })

  let earliestMs: number | null = null
  const allProjectMap = new Map<string, string>()
  for (const ev of loaded.allEvents) {
    if (ev.time <= nowMs && (earliestMs === null || ev.time < earliestMs)) earliestMs = ev.time
    if (!allProjectMap.has(ev.projectId) || allProjectMap.get(ev.projectId) === 'Unknown') {
      allProjectMap.set(ev.projectId, ev.projectName)
    }
  }

  const resolvedRange = resolveRange(query.range, now, {
    customFrom: query.from,
    customTo: query.to,
    earliestEventMs: earliestMs,
  })

  const customLabels = query.mode === 'demo' ? {} : loaded.storedState.projectLabels
  const resolvedNames = resolveProjectNames(allProjectMap, customLabels, query.privacy)
  const nameOf = (pid: string) => resolvedNames.displayNames.get(pid) ?? 'Unknown'

  const qLower = query.q?.trim().toLocaleLowerCase('tr-TR') ?? ''
  const filtered: RecordEventRow[] = []

  for (const ev of loaded.allEvents) {
    if (ev.time < resolvedRange.startMs || ev.time > resolvedRange.endMs) continue
    if (query.bucketStart != null && ev.time < query.bucketStart) continue
    if (query.bucketEnd != null) {
      // Half-open [start, end) for all non-terminal buckets so boundary events NEVER appear in 2 adjacent slices!
      const isTerminal = query.bucketEnd >= resolvedRange.endMs
      if (isTerminal ? ev.time > query.bucketEnd : ev.time >= query.bucketEnd) continue
    }
    if (query.source && query.source !== 'all' && ev.source !== query.source) continue
    if (query.projectId && ev.projectId !== query.projectId) continue
    if (query.model && ev.model !== query.model) continue

    if (query.dayOfWeek != null || query.hour != null) {
      const d = new Date(ev.time)
      const dow = d.getDay() === 0 ? 6 : d.getDay() - 1
      if (query.dayOfWeek != null && dow !== query.dayOfWeek) continue
      if (query.hour != null && d.getHours() !== query.hour) continue
    }

    const project = nameOf(ev.projectId)
    if (qLower) {
      const hay = `${project} ${ev.model} ${ev.source} ${formatLocalDateKey(ev.time)}`.toLocaleLowerCase('tr-TR')
      if (!hay.includes(qLower)) continue
    }

    filtered.push({
      id: ev.id,
      time: new Date(ev.time).toISOString(),
      source: ev.source,
      projectId: ev.projectId,
      project,
      model: ev.model,
      tokens: ev.tokens,
      inputTokens: ev.inputTokens,
      outputTokens: ev.outputTokens,
      cacheReadTokens: ev.cacheReadTokens,
      cacheWriteTokens: ev.cacheWriteTokens,
      reasoningTokens: ev.reasoningTokens,
      cacheIncludedInInput: ev.cacheIncludedInInput,
    })
  }

  const totalTokens = filtered.reduce((s, e) => s + e.tokens, 0)
  const dir = query.dir === 'asc' ? 1 : -1
  const sort = query.sort ?? 'time'

  filtered.sort((a, b) => {
    if (sort === 'tokens') return (a.tokens - b.tokens) * dir
    if (sort === 'source') return a.source.localeCompare(b.source) * dir
    if (sort === 'project') return a.project.localeCompare(b.project, 'tr') * dir
    if (sort === 'model') return a.model.localeCompare(b.model) * dir
    return (Date.parse(a.time) - Date.parse(b.time)) * dir
  })

  const summaryMap = new Map<string, ReportRow>()
  for (const ev of filtered) {
    const dKey = formatLocalDateKey(Date.parse(ev.time))
    const key = `${dKey}|${ev.source}|${ev.projectId}|${ev.model}`
    const cur = summaryMap.get(key)
    if (!cur) {
      summaryMap.set(key, {
        date: dKey,
        source: ev.source,
        projectId: ev.projectId,
        project: ev.project,
        model: ev.model,
        tokens: ev.tokens,
        events: 1,
        inputTokens: ev.inputTokens,
        outputTokens: ev.outputTokens,
        cacheReadTokens: ev.cacheReadTokens,
        cacheWriteTokens: ev.cacheWriteTokens,
      })
    } else {
      cur.tokens += ev.tokens
      cur.events = (cur.events ?? 0) + 1
      if (ev.inputTokens !== null) cur.inputTokens = (cur.inputTokens ?? 0) + ev.inputTokens
      if (ev.outputTokens !== null) cur.outputTokens = (cur.outputTokens ?? 0) + ev.outputTokens
      if (ev.cacheReadTokens !== null) cur.cacheReadTokens = (cur.cacheReadTokens ?? 0) + ev.cacheReadTokens
      if (ev.cacheWriteTokens !== null) cur.cacheWriteTokens = (cur.cacheWriteTokens ?? 0) + ev.cacheWriteTokens
    }
  }

  const summary = [...summaryMap.values()].sort((a, b) => {
    if (sort === 'tokens') return (a.tokens - b.tokens) * dir
    if (sort === 'source') return a.source.localeCompare(b.source) * dir
    if (sort === 'project') return a.project.localeCompare(b.project, 'tr') * dir
    if (sort === 'model') return a.model.localeCompare(b.model) * dir
    return a.date.localeCompare(b.date) * dir || b.tokens - a.tokens
  })

  return { events: filtered, summary, totalTokens }
}

export async function queryRecords(query: RecordsQuery): Promise<RecordsResponse> {
  const { events, summary, totalTokens } = await resolveFilteredEvents(query)
  const pageSize: 25 | 50 | 100 = query.pageSize ?? 25
  const totalItems = query.view === 'events' ? events.length : summary.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const page = Math.min(totalPages, Math.max(1, query.page ?? 1))
  const offset = (page - 1) * pageSize

  if (query.view === 'events') {
    return {
      mode: query.mode,
      range: query.range,
      privacy: query.privacy,
      view: 'events',
      totalItems,
      totalTokens,
      page,
      pageSize,
      totalPages,
      events: events.slice(offset, offset + pageSize),
    }
  }

  return {
    mode: query.mode,
    range: query.range,
    privacy: query.privacy,
    view: 'summary',
    totalItems,
    totalTokens,
    page,
    pageSize,
    totalPages,
    summary: summary.slice(offset, offset + pageSize),
  }
}

export async function exportRecordsCsv(query: RecordsQuery): Promise<string> {
  const { events, summary } = await resolveFilteredEvents(query)
  const lines: string[] = []
  if (query.view === 'events') {
    lines.push(['timestamp_utc', 'source', 'project_id', 'project', 'model', 'input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens', 'total_tokens'].join(','))
    for (const ev of events) {
      lines.push(
        [
          ev.time,
          ev.source,
          ev.projectId,
          ev.project,
          ev.model,
          ev.inputTokens ?? '',
          ev.outputTokens ?? '',
          ev.cacheReadTokens ?? '',
          ev.cacheWriteTokens ?? '',
          ev.tokens,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      )
    }
  } else {
    lines.push(['date', 'source', 'project_id', 'project', 'model', 'events', 'tokens'].join(','))
    for (const row of summary) {
      lines.push(
        [row.date, row.source, row.projectId ?? '', row.project, row.model, row.events ?? 1, row.tokens]
          .map(sanitizeCsvCell)
          .join(','),
      )
    }
  }
  return lines.join('\n')
}

export async function exportQuotaCsv(opts: {
  mode: 'local' | 'demo'
  range: RangeKey
  from?: Date | null
  to?: Date | null
  now?: Date
  store?: LocalStore | null
}): Promise<string> {
  const now = opts.now ?? new Date()
  const store = opts.store === undefined ? (opts.mode === 'local' ? new LocalStore() : null) : opts.store
  const history =
    opts.mode === 'demo'
      ? buildDemoDataset(now).quotaHistory
      : store
        ? (await store.load()).quotaHistory
        : []

  const earliest = history.length ? Date.parse(history[0].capturedAt) : null
  const resolved = resolveRange(opts.range, now, {
    customFrom: opts.from,
    customTo: opts.to,
    earliestEventMs: earliest,
  })
  const rows = history.filter((r) => {
    const t = Date.parse(r.capturedAt)
    return Number.isFinite(t) && t >= resolved.startMs && t <= resolved.endMs
  })

  const lines = ['captured_at_utc,group,window,remaining_pct,reset_at_utc']
  for (const r of rows) {
    lines.push(
      [r.capturedAt, r.group, r.window, r.remaining, r.resetAt ?? ''].map(sanitizeCsvCell).join(','),
    )
  }
  return lines.join('\n')
}
