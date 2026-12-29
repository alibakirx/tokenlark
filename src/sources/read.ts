import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { CodexQuotaWindow, Source, SourceHealth, UsageEvent } from '../contract.js'
import { normalizeProjectPath } from '../core/project.js'

const valid = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0

function sumValid(...parts: number[]): number {
  return parts.every(valid) ? parts.reduce((a, b) => a + b, 0) : NaN
}

function hashKey(parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts), 'utf8').digest('hex').slice(0, 20)
}

function safeModelName(model: unknown): string {
  if (typeof model !== 'string') return 'Unknown'
  const trimmed = model.trim()
  if (/^(gpt-|claude-|o[1-9]|codex|gemini-)[a-zA-Z0-9._:/-]{0,72}$/.test(trimmed)) {
    return trimmed
  }
  return 'Unknown'
}

interface FileCacheEntry {
  size: number
  mtimeMs: number
  ctimeMs: number
  ino: number
  events: Map<string, UsageEvent>
  legacyBySession: Map<string, Map<string, UsageEvent>>
  modernSessions: Set<string>
  skipped: number
  codexQuota: CodexQuotaWindow[]
}

const globalFileCache = new Map<string, FileCacheEntry>()
let totalCacheHits = 0
let totalDiskReads = 0

export function clearReadCache(): void {
  globalFileCache.clear()
  totalCacheHits = 0
  totalDiskReads = 0
}

export function getReadCacheStats(): { hits: number; reads: number } {
  return { hits: totalCacheHits, reads: totalDiskReads }
}

function parseCodexRateLimits(p: Record<string, unknown>, timestampIso: string): CodexQuotaWindow[] {
  const rl = p.rate_limits as Record<string, unknown> | undefined
  if (!rl || typeof rl !== 'object') return []
  const out: CodexQuotaWindow[] = []
  for (const [label, entry] of Object.entries(rl)) {
    if (!entry || typeof entry !== 'object') continue
    const e = entry as Record<string, unknown>
    const used = e.used_percent
    if (typeof used !== 'number' || !Number.isFinite(used) || used < 0 || used > 100) continue
    const remaining = Math.max(0, Math.min(100, Math.round(100 - used)))
    const windowMinutes =
      typeof e.window_minutes === 'number' && Number.isFinite(e.window_minutes) && e.window_minutes > 0
        ? Math.round(e.window_minutes)
        : null
    let resetAt: string | null = null
    if (typeof e.resets_at === 'number' && Number.isFinite(e.resets_at)) {
      const ms = e.resets_at > 1e12 ? e.resets_at : e.resets_at * 1000
      if (Number.isFinite(ms)) resetAt = new Date(ms).toISOString()
    } else if (typeof e.resets_at === 'string' && Number.isFinite(Date.parse(e.resets_at))) {
      resetAt = new Date(e.resets_at).toISOString()
    }
    const windowLabel =
      windowMinutes === 300
        ? '5h'
        : windowMinutes === 10080
          ? 'week'
          : windowMinutes
            ? `${windowMinutes}m`
            : label
    out.push({
      window: windowLabel,
      windowMinutes,
      remaining,
      resetAt,
      capturedAt: timestampIso,
    })
  }
  return out
}

async function parseJsonlFile(id: Source, file: string): Promise<Omit<FileCacheEntry, 'size' | 'mtimeMs' | 'ctimeMs' | 'ino'>> {
  const events = new Map<string, UsageEvent>()
  const legacyBySession = new Map<string, Map<string, UsageEvent>>()
  const modernSessions = new Set<string>()
  let codexQuota: CodexQuotaWindow[] = []
  let skipped = 0

  let session = file
  let projectRaw = ''
  let modelRaw = ''
  let lineNo = 0

  const stream = createReadStream(file, { encoding: 'utf8' })
  const lines = createInterface({ input: stream, crlfDelay: Infinity })
  try {
    for await (const line of lines) {
      lineNo++
      if (!line.trim()) continue
      try {
        const o = JSON.parse(line)
        if (!o || typeof o !== 'object') throw new Error('bad')
        const p = o.payload ?? o

        let tokens: number
        let inputTokens: number | null = null
        let outputTokens: number | null = null
        let cacheReadTokens: number | null = null
        let cacheWriteTokens: number | null = null
        let reasoningTokens: number | null = null
        let cacheIncludedInInput = false
        let dedupRawKey: unknown[]
        let target = events

        if (id === 'codex') {
          const kind = p.type ?? o.type
          if (kind === 'session_meta') {
            session = p.session_id || p.id || file
            projectRaw = typeof p.cwd === 'string' ? p.cwd : ''
            continue
          }
          if (kind === 'turn_context') {
            if (typeof p.cwd === 'string' && p.cwd) projectRaw = p.cwd
            if (typeof p.model === 'string' && p.model) modelRaw = p.model
            continue
          }
          if (kind !== 'token_usage_record' && kind !== 'token_count') continue

          if (kind === 'token_count' && o.timestamp && Number.isFinite(Date.parse(o.timestamp))) {
            const parsedLimits = parseCodexRateLimits(p, new Date(Date.parse(o.timestamp)).toISOString())
            if (parsedLimits.length) codexQuota = parsedLimits
          }

          const current = kind === 'token_usage_record'
          const u = current ? p.usage : p.info?.last_token_usage
          if (!u && !current) continue
          if (!u || typeof u !== 'object') throw new Error('missing usage')

          inputTokens = valid(u.input_tokens) ? u.input_tokens : null
          outputTokens = valid(u.output_tokens) ? u.output_tokens : null
          cacheReadTokens = valid(u.cached_input_tokens) ? u.cached_input_tokens : null
          reasoningTokens = valid(u.reasoning_output_tokens) ? u.reasoning_output_tokens : null
          cacheIncludedInInput = true

          // Authoritative total takes priority; never re-add cached or reasoning subsets
          if (valid(u.total_tokens)) {
            tokens = u.total_tokens
          } else if (inputTokens !== null && outputTokens !== null) {
            tokens = inputTokens + outputTokens
          } else {
            tokens = NaN
          }

          if (current) {
            modelRaw = p.model || modelRaw
            dedupRawKey = ['codex', 'modern', p.response_id || `${file}:${lineNo}`]
          } else {
            if (!legacyBySession.has(session)) legacyBySession.set(session, new Map())
            target = legacyBySession.get(session)!
            dedupRawKey = [
              'codex',
              'legacy',
              session,
              p.info?.total_token_usage?.total_tokens ?? o.timestamp,
              tokens,
            ]
          }
        } else {
          if (o.type !== 'assistant' || o.isApiErrorMessage || o.message?.model === '<synthetic>') continue
          const m = o.message
          const u = m?.usage
          if (!u || typeof u !== 'object') continue

          projectRaw = typeof o.cwd === 'string' ? o.cwd : ''
          modelRaw = typeof m.model === 'string' ? m.model : ''

          inputTokens = valid(u.input_tokens) ? u.input_tokens : null
          outputTokens = valid(u.output_tokens) ? u.output_tokens : null
          cacheReadTokens = valid(u.cache_read_input_tokens) ? u.cache_read_input_tokens : null
          cacheWriteTokens = valid(u.cache_creation_input_tokens) ? u.cache_creation_input_tokens : null
          cacheIncludedInInput = false

          dedupRawKey = m.id
            ? ['claude', m.id, o.requestId ?? null]
            : ['claude', o.uuid || `${file}:${lineNo}`]

          if (valid(u.total_tokens)) {
            tokens = u.total_tokens
          } else {
            tokens = sumValid(
              u.input_tokens,
              u.output_tokens,
              u.cache_read_input_tokens ?? 0,
              u.cache_creation_input_tokens ?? 0,
            )
          }
        }

        const time = Date.parse(o.timestamp)
        if (!valid(tokens) || !Number.isFinite(time)) throw new Error('invalid token or time')

        if (id === 'codex' && target === events) modernSessions.add(session)

        const proj = normalizeProjectPath(projectRaw)
        const eventId = hashKey(dedupRawKey)
        target.set(eventId, {
          id: eventId,
          time,
          source: id,
          projectId: proj.projectId,
          projectName: proj.baseName,
          model: safeModelName(modelRaw),
          tokens,
          inputTokens,
          outputTokens,
          cacheReadTokens,
          cacheWriteTokens,
          reasoningTokens,
          cacheIncludedInInput,
        })
      } catch {
        skipped++
      }
    }
  } finally {
    stream.destroy()
  }

  return { events, legacyBySession, modernSessions, skipped, codexQuota }
}

export interface ReadResult {
  state: SourceHealth
  events: UsageEvent[]
  codexQuota: CodexQuotaWindow[]
}

export async function read(id: Source, root: string, since = 0, useCache = true): Promise<ReadResult> {
  const events = new Map<string, UsageEvent>()
  const legacyBySession = new Map<string, Map<string, UsageEvent>>()
  const modernSessions = new Set<string>()
  let latestCodexQuota: CodexQuotaWindow[] = []
  let latestQuotaTime = -1

  let filesRead = 0
  let filesUnchanged = 0
  let totalFilesSeen = 0
  let failures = 0
  let skipped = 0

  async function processFile(file: string, size: number, mtimeMs: number, ctimeMs: number, ino: number) {
    // mtime is only an optimization when caller passes a cutoff (`since > 0`)
    if (since > 0 && mtimeMs < since) return

    const cacheKey = `${id}:${file}`
    const cached = useCache ? globalFileCache.get(cacheKey) : undefined
    let parsed: Omit<FileCacheEntry, 'size' | 'mtimeMs' | 'ctimeMs' | 'ino'>

    if (cached && cached.size === size && cached.mtimeMs === mtimeMs && cached.ctimeMs === ctimeMs && cached.ino === ino) {
      parsed = cached
      filesUnchanged++
      totalCacheHits++
    } else {
      parsed = await parseJsonlFile(id, file)
      filesRead++
      totalDiskReads++
      if (useCache) {
        globalFileCache.set(cacheKey, {
          size,
          mtimeMs,
          ctimeMs,
          ino,
          ...parsed,
        })
      }
    }

    totalFilesSeen++
    skipped += parsed.skipped

    for (const sid of parsed.modernSessions) modernSessions.add(sid)
    for (const [k, ev] of parsed.events) {
      if (since > 0 && ev.time < since) continue
      events.set(k, ev)
    }
    for (const [sid, recMap] of parsed.legacyBySession) {
      let bucket = legacyBySession.get(sid)
      if (!bucket) {
        bucket = new Map()
        legacyBySession.set(sid, bucket)
      }
      for (const [k, ev] of recMap) {
        if (since > 0 && ev.time < since) continue
        bucket.set(k, ev)
      }
    }
    if (parsed.codexQuota.length) {
      const t = Date.parse(parsed.codexQuota[0].capturedAt)
      if (Number.isFinite(t) && t >= latestQuotaTime) {
        latestQuotaTime = t
        latestCodexQuota = parsed.codexQuota
      }
    }
  }

  async function walk(path: string) {
    try {
      const stat = await lstat(path)
      if (stat.isSymbolicLink()) return
      if (stat.isDirectory()) {
        for (const entry of await readdir(path, { withFileTypes: true })) {
          if (entry.isDirectory() || (entry.isFile() && entry.name.endsWith('.jsonl'))) {
            await walk(join(path, entry.name))
          }
        }
      } else if (stat.isFile()) {
        await processFile(path, stat.size, stat.mtimeMs, stat.ctimeMs, stat.ino)
      }
    } catch (e) {
      if (path !== root || (e as NodeJS.ErrnoException).code !== 'ENOENT') failures++
    }
  }

  await walk(root)

  // Merge legacy codex records only for sessions without modern token_usage_record
  for (const [sid, records] of legacyBySession) {
    if (modernSessions.has(sid)) continue
    for (const [k, ev] of records) {
      events.set(k, ev)
    }
  }

  const list = [...events.values()]
  let earliest: number | null = null
  let latest: number | null = null
  for (const ev of list) {
    if (earliest === null || ev.time < earliest) earliest = ev.time
    if (latest === null || ev.time > latest) latest = ev.time
  }

  const status: SourceHealth['status'] =
    failures && !totalFilesSeen ? 'error' : failures || skipped ? 'partial' : totalFilesSeen ? 'ok' : 'missing'

  return {
    state: {
      id,
      status,
      skipped,
      filesRead: totalFilesSeen,
      eventCount: list.length,
      earliestAt: earliest !== null ? new Date(earliest).toISOString() : null,
      latestAt: latest !== null ? new Date(latest).toISOString() : null,
    },
    events: list,
    codexQuota: latestCodexQuota,
  }
}
