import { createHash } from 'node:crypto'
import { constants, type Stats } from 'node:fs'
import { lstat, open, readdir, type FileHandle } from 'node:fs/promises'
import { join, posix, win32 } from 'node:path'
import { createInterface } from 'node:readline'
import type { Source } from '../contract.js'
import { normalizeProjectPath } from '../core/project.js'

export interface SessionTool {
  name: string
  file: { key: string; label: string } | null
  hasLineRange: boolean
  error: boolean
  outputChars: number
}

interface Usage {
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
  reasoning: number
  totalTokens: number
}

export interface SessionTurnInput extends Usage {
  time: number
  lastTime: number
  model: string
  tools: SessionTool[]
}

export interface SessionInput {
  sessionId: string
  source: Source
  projectId: string
  projectName: string
  turns: SessionTurnInput[]
}

type JsonObject = Record<string, unknown>
type ToolResult = Pick<SessionTool, 'error' | 'outputChars'>
interface Sample extends Usage {
  time: number
  lastTime: number
  model: string
  legacy: boolean
  line: number
}
interface DraftTurn {
  samples: Map<string, Sample>
  calls: Map<string, SessionTool>
}
interface Fragment {
  sessionId: string
  project: { projectId: string; projectName: string }
  turns: Map<string, DraftTurn>
  looseCalls: Map<string, { line: number; tool: SessionTool }>
  results: Map<string, ToolResult>
}

type FileVersion = Pick<Stats, 'size' | 'mtimeMs' | 'ctimeMs' | 'ino'>
interface FileEntry {
  version: FileVersion
  fragments: Fragment[]
}
interface RootCache {
  files: Map<string, FileEntry>
  pending?: Promise<SessionInput[]>
}
const roots = new Map<string, RootCache>()

function hash(...parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
}

function object(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : undefined
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function json(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function looksLikeSecret(value: string): boolean {
  return /(?:^|[ .])(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|eyJ[A-Za-z0-9_-]{12})/i.test(value)
}

function modelName(value: unknown): string | undefined {
  const name = text(value)
  return name && /^(gpt-|claude-|o[1-9]|codex|gemini-)[\w.-]{0,72}$/i.test(name) && !looksLikeSecret(name) ? name : undefined
}

function safeLabel(value: string, fallback: string): string {
  return value.length <= 120 && /^[\p{L}\p{M}\p{N} ._()-]+$/u.test(value) && !looksLikeSecret(value)
    ? value : fallback
}

function project(value: unknown): Fragment['project'] {
  const { projectId, baseName } = normalizeProjectPath(text(value) ?? '')
  return { projectId, projectName: safeLabel(baseName, 'Unknown') }
}

function setProject(fragment: Fragment, value: unknown): void {
  if (text(value)) fragment.project = project(value)
}

function fileTarget(raw: unknown): SessionTool['file'] {
  const path = text(raw)?.trim()
  if (!path || /[\u0000-\u001f\u007f]/.test(path)) return null
  const windows = /^[A-Za-z]:|^\\\\/.test(path)
  const normalized = windows ? win32.normalize(path) : posix.normalize(path.replaceAll('\\', '/'))
  const leaf = (windows ? win32 : posix).basename(normalized)
  if (!leaf || leaf === '.' || leaf === '..') return null
  return { key: hash(windows ? normalized.toLowerCase() : normalized), label: safeLabel(leaf, 'file') }
}

function toolCall(rawName: unknown, rawArgs: unknown): SessionTool {
  const name = text(rawName)
  const safeName = name && /^[A-Za-z_][\w.-]{0,79}$/.test(name) && !looksLikeSecret(name) ? name : 'unknown_tool'
  const read = /^(?:(?:[a-z0-9_.-]+__|[a-z0-9_-]+\.)*)(?:read|read_file|read_text_file|view_file)$/i.test(safeName)
  const args = read ? object(typeof rawArgs === 'string' ? json(rawArgs) : rawArgs) : undefined
  return {
    name: safeName,
    file: fileTarget(args?.file_path ?? args?.path ?? args?.filepath ?? args?.filePath ?? args?.filename ?? args?.file),
    hasLineRange: !!args && ['offset', 'limit', 'start', 'end', 'start_line', 'end_line', 'startLine', 'endLine',
      'line_start', 'line_end', 'line_range', 'lineRange', 'lines'].some((key) => args[key] != null),
    error: false,
    outputChars: 0,
  }
}

function textBlockChars(value: unknown): number {
  if (typeof value === 'string') return value.length
  const block = object(value)
  return text(block?.text)?.length ?? 0
}

function outputChars(value: unknown): number {
  const content = object(value)?.content ?? value
  // Only textual output contributes to the character count.
  return Array.isArray(content) ? content.reduce((sum, block) => sum + textBlockChars(block), 0) : textBlockChars(content)
}

function recordResult(fragment: Fragment, key: string, value: unknown, explicitError: boolean): void {
  const fields = object(value)
  const metadata = typeof value === 'string' ? value.slice(0, 512) : ''
  const exit = metadata.match(/^(?:(?:Chunk ID|Wall time):[^\r\n]*\r?\n){0,2}(?:Process exited with code |Exit code:\s*)(-?\d+)/i)
  const exitCode = fields?.exit_code ?? fields?.exitCode
  const error = explicitError || fields?.is_error === true || fields?.isError === true || fields?.success === false ||
    (typeof exitCode === 'number' && exitCode !== 0) || (exit !== null && Number(exit[1]) !== 0)
  const previous = fragment.results.get(key)
  fragment.results.set(key, { error: error || !!previous?.error, outputChars: Math.max(outputChars(value), previous?.outputChars ?? 0) })
}

function usage(source: Source, value: unknown): Usage | undefined {
  const u = object(value)
  const input = count(u?.input_tokens)
  if (input === undefined) return undefined
  const codex = source === 'codex'
  const cacheRead = count(codex ? u?.cached_input_tokens : u?.cache_read_input_tokens) ?? 0
  const cacheWrite = codex ? 0 : count(u?.cache_creation_input_tokens) ?? 0
  const output = count(u?.output_tokens) ?? 0
  const reasoning = count(u?.reasoning_output_tokens) ?? 0
  const totalInput = codex ? input : input + cacheRead + cacheWrite
  const totalTokens = count(u?.total_tokens) ?? totalInput + output
  if (count(totalInput) === undefined || count(totalTokens) === undefined) return undefined
  return { input, cacheRead, cacheWrite, output, reasoning, totalTokens }
}

function turn(fragment: Fragment, key: string): DraftTurn {
  let draft = fragment.turns.get(key)
  if (!draft) {
    draft = { samples: new Map(), calls: new Map() }
    fragment.turns.set(key, draft)
  }
  return draft
}

async function parseFile(source: Source, fileKey: string, input: ReturnType<FileHandle['createReadStream']>): Promise<Fragment[]> {
  const fragments = new Map<string, Fragment>()
  const lines = createInterface({ input, crlfDelay: Infinity })
  let codexTurn: string | undefined
  let codexModel = 'Unknown'
  let line = 0

  function getFragment(rawId?: string): Fragment {
    const sessionId = 'sess_' + hash(source, rawId ? ['id', rawId] : ['file', fileKey])
    let fragment = fragments.get(sessionId)
    if (!fragment) {
      fragment = { sessionId, project: project(undefined), turns: new Map(), looseCalls: new Map(), results: new Map() }
      fragments.set(sessionId, fragment)
    }
    return fragment
  }

  let active: Fragment | undefined
  let codexHasId = false
  for await (const row of lines) {
    line++
    const record = object(json(row))
    if (!record) continue
    const stamp = text(record.timestamp)
    const time = stamp ? Date.parse(stamp) : NaN

    if (source === 'codex') {
      const p = object(record.payload) ?? record
      const kind = p.type ?? record.type
      if (kind === 'session_meta') {
        const id = text(p.session_id) ?? text(p.id)
        active = getFragment(id)
        codexHasId = !!id
        setProject(active, p.cwd)
        codexTurn = undefined
        codexModel = 'Unknown'
        continue
      }

      const id = text(p.session_id)
      if (id && !codexHasId) {
        const identified = getFragment(id)
        if (active && active !== identified) {
          fragments.delete(active.sessionId)
          active.sessionId = identified.sessionId
          fragments.set(active.sessionId, active)
        } else {
          active = identified
        }
        codexHasId = true
      }
      const fragment = active ??= getFragment()
      const rawTurn = text(p.turn_id) ?? text(object(record.metadata)?.turn_id)
      const explicitTurn = rawTurn ? hash('turn', rawTurn) : undefined
      if (kind === 'turn_context' || kind === 'task_started' || kind === 'turn_started') {
        setProject(fragment, p.cwd)
        codexModel = modelName(p.model) ?? codexModel
        codexTurn = explicitTurn ?? codexTurn
        continue
      }
      if (kind === 'task_complete' || kind === 'turn_completed' || kind === 'turn_aborted') {
        codexTurn = undefined
        continue
      }

      const turnKey = explicitTurn ?? codexTurn
      if (kind === 'token_usage_record' || kind === 'token_count') {
        const legacy = kind === 'token_count'
        const info = object(p.info)
        const tokens = usage(source, legacy ? info?.last_token_usage : p.usage)
        if (!tokens || !Number.isFinite(time)) continue
        const cumulative = count(object(info?.total_token_usage)?.total_tokens)
        const response = text(p.response_id)
        const key = legacy
          ? hash('legacy', cumulative ?? time, tokens.totalTokens)
          : hash('modern', response ?? [fileKey, line])
        const draft = turn(fragment, turnKey ?? key)
        codexModel = modelName(p.model) ?? codexModel
        if (!draft.samples.has(key)) draft.samples.set(key, { ...tokens, time, lastTime: time, line, model: codexModel, legacy })
        continue
      }

      if (record.type !== 'response_item') continue
      const callId = text(p.call_id)
      const key = callId ? hash('call', callId) : hash('call', fileKey, line)
      if (kind === 'custom_tool_call' || kind === 'function_call') {
        const tool = toolCall(p.name, p.arguments ?? p.input)
        tool.error = p.status === 'failed' || p.status === 'error'
        if (turnKey) turn(fragment, turnKey).calls.set(key, tool)
        else fragment.looseCalls.set(key, { line, tool })
      } else if (callId && (kind === 'custom_tool_call_output' || kind === 'function_call_output')) {
        recordResult(fragment, key, p.output, p.is_error === true || p.status === 'failed' || p.status === 'error')
      }
      continue
    }

    if (record.type !== 'assistant' && record.type !== 'user') continue
    if (record.isApiErrorMessage) continue
    const message = object(record.message)
    if (!message || message.model === '<synthetic>') continue
    const rawSession = text(record.sessionId)
    const fragment = active = rawSession ? getFragment(rawSession) : active ?? getFragment()
    setProject(fragment, record.cwd)
    const blocks: unknown[] = Array.isArray(message.content) ? message.content : []
    if (record.type === 'user') {
      for (const value of blocks) {
        const block = object(value)
        const id = text(block?.tool_use_id)
        if (block?.type === 'tool_result' && id) {
          recordResult(fragment, hash('call', id), block.content, block.is_error === true)
        }
      }
      continue
    }

    const key = hash('message', text(message.id) ?? text(record.uuid) ?? text(record.requestId) ?? [fileKey, line])
    const draft = turn(fragment, key)
    const tokens = usage(source, message.usage)
    if (tokens && Number.isFinite(time)) {
      const prior = draft.samples.get(key)
      const model = modelName(message.model) ?? prior?.model ?? 'Unknown'
      // Streamed Claude chunks can repeat cumulative usage for the same API response.
      if (!prior || tokens.output >= prior.output) {
        draft.samples.set(key, {
          ...tokens, time: Math.min(prior?.time ?? time, time), lastTime: Math.max(prior?.lastTime ?? time, time),
          line, model, legacy: false,
        })
      }
    }
    for (const [index, value] of blocks.entries()) {
      const block = object(value)
      if (block?.type !== 'tool_use') continue
      const id = text(block.id)
      draft.calls.set(id ? hash('call', id) : hash('call', key, index), toolCall(block.name, block.input))
    }
  }
  return [...fragments.values()]
}

function sameVersion(a: FileVersion, b: FileVersion): boolean {
  return a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.ino === b.ino
}

async function scan(source: Source, root: string, cache: RootCache): Promise<SessionInput[]> {
  const seen = new Map<string, FileEntry>()
  const fragments: Fragment[] = []
  async function walk(path: string): Promise<void> {
    try {
      const stat = await lstat(path)
      if (stat.isSymbolicLink()) return
      if (stat.isDirectory()) {
        const entries = await readdir(path, { withFileTypes: true })
        entries.sort((a, b) => a.name.localeCompare(b.name))
        for (const entry of entries) {
          if (entry.isDirectory() || (entry.isFile() && entry.name.endsWith('.jsonl'))) await walk(join(path, entry.name))
        }
        return
      }
      if (!stat.isFile() || !path.endsWith('.jsonl') || stat.size === 0) return

      const fileKey = hash(path)
      const cached = cache.files.get(fileKey)
      if (cached && sameVersion(stat, cached.version)) {
        seen.set(fileKey, cached)
        fragments.push(...cached.fragments)
        return
      }

      const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        if (!sameVersion(stat, await file.stat())) return
        const input = file.createReadStream({ encoding: 'utf8', autoClose: false, end: stat.size - 1 })
        const parsed = await parseFile(source, fileKey, input)
        fragments.push(...parsed)
        if (sameVersion(stat, await file.stat())) {
          const { size, mtimeMs, ctimeMs, ino } = stat
          seen.set(fileKey, { version: { size, mtimeMs, ctimeMs, ino }, fragments: parsed })
        }
      } finally {
        await file.close()
      }
    } catch {
      // Unreadable files and concurrent rotations do not prevent scanning other sessions.
    }
  }
  await walk(root)
  cache.files = seen
  return assemble(source, fragments)
}

function assemble(source: Source, fragments: Fragment[]): SessionInput[] {
  const sessions = new Map<string, Fragment[]>()
  for (const fragment of fragments) {
    const list = sessions.get(fragment.sessionId)
    if (list) list.push(fragment)
    else sessions.set(fragment.sessionId, [fragment])
  }

  const output: SessionInput[] = []
  for (const [sessionId, parts] of sessions) {
    const combined: Fragment = { sessionId, project: project(undefined), turns: new Map(), looseCalls: new Map(), results: new Map() }
    const modern = parts.some((part) => [...part.turns.values()].some((draft) => [...draft.samples.values()].some((s) => !s.legacy)))
    const sampleTurns = new Map<string, string>()
    const callTurns = new Set<string>()
    for (const part of parts) {
      if (part.project.projectId !== 'prj_unknown') combined.project = part.project
      const positions: { line: number; key: string }[] = []
      for (const [key, draft] of part.turns) {
        for (const [id, s] of draft.samples) {
          if (modern && s.legacy) continue
          const target = sampleTurns.get(id) ?? key
          sampleTurns.set(id, target)
          positions.push({ line: s.line, key: target })
          const samples = turn(combined, target).samples
          const prior = samples.get(id)
          if (!prior || (source === 'claude' && s.output > prior.output)) samples.set(id, s)
        }
        for (const [id, tool] of draft.calls) {
          if (callTurns.has(id)) continue
          callTurns.add(id)
          turn(combined, key).calls.set(id, tool)
        }
      }
      positions.sort((a, b) => a.line - b.line)
      let position = 0
      for (const [id, { line, tool }] of part.looseCalls) {
        if (!positions.length || callTurns.has(id)) continue
        while (position + 1 < positions.length && positions[position].line < line) position++
        callTurns.add(id)
        turn(combined, positions[position].key).calls.set(id, tool)
      }
      for (const [id, result] of part.results) {
        const prior = combined.results.get(id)
        combined.results.set(id, { error: result.error || !!prior?.error, outputChars: Math.max(result.outputChars, prior?.outputChars ?? 0) })
      }
    }

    const turns: SessionTurnInput[] = []
    for (const draft of combined.turns.values()) {
      const samples = [...draft.samples.values()].sort((a, b) => a.time - b.time)
      const first = samples[0]
      const last = samples.at(-1)
      if (!first || !last) continue
      const tools = [...draft.calls].map(([id, tool]) => {
        const result = combined.results.get(id)
        return { ...tool, error: tool.error || !!result?.error, outputChars: result?.outputChars ?? 0 }
      })
      turns.push({
        time: first.time,
        lastTime: samples.reduce((end, s) => Math.max(end, s.lastTime), last.time),
        model: samples.reduce((model, s) => s.model === 'Unknown' ? model : s.model, 'Unknown'),
        input: samples.reduce((sum, s) => sum + s.input, 0),
        cacheRead: samples.reduce((sum, s) => sum + s.cacheRead, 0),
        cacheWrite: samples.reduce((sum, s) => sum + s.cacheWrite, 0),
        output: samples.reduce((sum, s) => sum + s.output, 0),
        reasoning: samples.reduce((sum, s) => sum + s.reasoning, 0),
        totalTokens: samples.reduce((sum, s) => sum + s.totalTokens, 0),
        tools,
      })
    }
    turns.sort((a, b) => a.time - b.time)
    if (turns.length) output.push({ sessionId, source, ...combined.project, turns })
  }
  return output
}

export async function readSessions(source: Source, root: string): Promise<SessionInput[]> {
  const key = hash(source, root)
  let cache = roots.get(key)
  if (!cache) {
    cache = { files: new Map() }
    roots.set(key, cache)
  }
  const entry = cache
  entry.pending ??= scan(source, root, entry).finally(() => { entry.pending = undefined })
  return entry.pending
}
