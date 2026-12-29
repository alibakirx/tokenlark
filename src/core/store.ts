import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type {
  DailyGoal,
  QuotaReading,
  RetentionPolicy,
  SavedFilter,
  UsageEvent,
} from '../contract.js'

export interface StoredState {
  version: 1
  retention: RetentionPolicy
  events: Record<string, UsageEvent>
  quotaHistory: QuotaReading[]
  projectLabels: Record<string, string>
  dailyGoal: DailyGoal
  savedFilters: SavedFilter[]
  favoriteProjects: string[]
  lastScanAt: string | null
}

const VALID_RETENTION: RetentionPolicy[] = ['30d', '90d', '365d', 'forever', 'off']
const DAY_MS = 24 * 60 * 60 * 1000

// Module-level per-file transaction queue so read -> mutate -> atomic write NEVER interleaves
// even across concurrent requests or multiple LocalStore instances pointing to the same file.
const fileLocks = new Map<string, Promise<void>>()

function lockKey(filePath: string): string {
  const abs = resolve(filePath)
  return process.platform === 'win32' ? abs.toLowerCase() : abs
}

function withFileLock<T>(filePath: string, task: () => Promise<T>): Promise<T> {
  const key = lockKey(filePath)
  const prev = fileLocks.get(key) ?? Promise.resolve()
  const run = prev.then(task, task)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  fileLocks.set(key, tail)
  void tail.finally(() => {
    if (fileLocks.get(key) === tail) fileLocks.delete(key)
  })
  return run
}

export function defaultDataDir(): string {
  if (process.env.TOKENLARK_DATA_DIR && process.env.TOKENLARK_DATA_DIR.trim()) {
    return process.env.TOKENLARK_DATA_DIR.trim()
  }
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    return join(base, 'Tokenlark')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'Tokenlark')
  }
  const base = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share')
  return join(base, 'Tokenlark')
}

export function createEmptyState(): StoredState {
  return {
    version: 1,
    retention: '90d',
    events: {},
    quotaHistory: [],
    projectLabels: {},
    dailyGoal: { enabled: false, tokens: 250_000 },
    savedFilters: [],
    favoriteProjects: [],
    lastScanAt: null,
  }
}

export function retentionCutoffMs(policy: RetentionPolicy, nowMs: number): number | null {
  if (policy === 'forever') return null
  if (policy === 'off') return Infinity
  const days = policy === '30d' ? 30 : policy === '90d' ? 90 : 365
  return nowMs - days * DAY_MS
}

export function pruneStateByRetention(state: StoredState, nowMs: number): StoredState {
  const cutoff = retentionCutoffMs(state.retention, nowMs)
  if (cutoff === null) return state
  if (cutoff === Infinity) {
    return { ...state, events: {}, quotaHistory: [] }
  }
  const events: Record<string, UsageEvent> = {}
  for (const [id, ev] of Object.entries(state.events)) {
    if (Number.isFinite(ev.time) && ev.time >= cutoff) {
      events[id] = ev
    }
  }
  const quotaHistory = state.quotaHistory.filter((q) => {
    const t = Date.parse(q.capturedAt)
    return Number.isFinite(t) && t >= cutoff
  })
  return { ...state, events, quotaHistory }
}

function normalizeLoadedState(raw: unknown): StoredState {
  const empty = createEmptyState()
  if (!raw || typeof raw !== 'object') return empty
  const o = raw as Partial<StoredState>
  if (o.version !== 1) return empty

  const retention = VALID_RETENTION.includes(o.retention as RetentionPolicy)
    ? (o.retention as RetentionPolicy)
    : '90d'

  const events: Record<string, UsageEvent> = {}
  if (o.events && typeof o.events === 'object') {
    for (const [id, ev] of Object.entries(o.events)) {
      if (
        ev &&
        typeof ev === 'object' &&
        typeof ev.id === 'string' &&
        typeof ev.time === 'number' &&
        Number.isFinite(ev.time) &&
        (ev.source === 'codex' || ev.source === 'claude') &&
        typeof ev.tokens === 'number' &&
        Number.isSafeInteger(ev.tokens) &&
        ev.tokens >= 0
      ) {
        events[id] = {
          id: ev.id,
          time: ev.time,
          source: ev.source,
          projectId: typeof ev.projectId === 'string' ? ev.projectId : 'prj_unknown',
          projectName: typeof ev.projectName === 'string' ? ev.projectName : 'Unknown',
          model: typeof ev.model === 'string' ? ev.model : 'Unknown',
          tokens: ev.tokens,
          inputTokens: typeof ev.inputTokens === 'number' ? ev.inputTokens : null,
          outputTokens: typeof ev.outputTokens === 'number' ? ev.outputTokens : null,
          cacheReadTokens: typeof ev.cacheReadTokens === 'number' ? ev.cacheReadTokens : null,
          cacheWriteTokens: typeof ev.cacheWriteTokens === 'number' ? ev.cacheWriteTokens : null,
          reasoningTokens: typeof ev.reasoningTokens === 'number' ? ev.reasoningTokens : null,
          cacheIncludedInInput: Boolean(ev.cacheIncludedInInput),
        }
      }
    }
  }

  const quotaHistory: QuotaReading[] = []
  if (Array.isArray(o.quotaHistory)) {
    const seen = new Set<string>()
    for (const q of o.quotaHistory) {
      if (
        q &&
        typeof q === 'object' &&
        typeof q.capturedAt === 'string' &&
        Number.isFinite(Date.parse(q.capturedAt)) &&
        typeof q.group === 'string' &&
        (q.window === '5h' || q.window === 'week') &&
        typeof q.remaining === 'number' &&
        q.remaining >= 0 &&
        q.remaining <= 100
      ) {
        const key = `${q.capturedAt}|${q.group}|${q.window}`
        if (seen.has(key)) continue
        seen.add(key)
        quotaHistory.push({
          capturedAt: q.capturedAt,
          group: q.group,
          window: q.window,
          remaining: Math.round(q.remaining),
          resetAt: typeof q.resetAt === 'string' && Number.isFinite(Date.parse(q.resetAt)) ? q.resetAt : null,
        })
      }
    }
  }

  const projectLabels: Record<string, string> = {}
  if (o.projectLabels && typeof o.projectLabels === 'object') {
    for (const [k, v] of Object.entries(o.projectLabels)) {
      if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
        projectLabels[k] = v.trim().slice(0, 80)
      }
    }
  }

  const dailyGoal: DailyGoal =
    o.dailyGoal &&
    typeof o.dailyGoal === 'object' &&
    typeof o.dailyGoal.tokens === 'number' &&
    Number.isFinite(o.dailyGoal.tokens) &&
    o.dailyGoal.tokens > 0
      ? { enabled: Boolean(o.dailyGoal.enabled), tokens: Math.round(o.dailyGoal.tokens) }
      : empty.dailyGoal

  const savedFilters: SavedFilter[] = Array.isArray(o.savedFilters)
    ? o.savedFilters
        .filter(
          (f): f is SavedFilter =>
            Boolean(f) &&
            typeof f === 'object' &&
            typeof f.id === 'string' &&
            typeof f.name === 'string' &&
            f.name.trim().length > 0,
        )
        .slice(0, 20)
    : []

  const favoriteProjects: string[] = Array.isArray(o.favoriteProjects)
    ? [...new Set(o.favoriteProjects.filter((id): id is string => typeof id === 'string' && id.startsWith('prj_')))]
    : []

  return {
    version: 1,
    retention,
    events,
    quotaHistory,
    projectLabels,
    dailyGoal,
    savedFilters,
    favoriteProjects,
    lastScanAt: typeof o.lastScanAt === 'string' ? o.lastScanAt : null,
  }
}

export class LocalStore {
  readonly dir: string
  readonly file: string
  private writeHook?: (state: StoredState) => Promise<void>

  constructor(dir = defaultDataDir(), opts?: { writeHook?: (state: StoredState) => Promise<void> }) {
    this.dir = dir
    this.file = join(dir, 'history-v1.json')
    this.writeHook = opts?.writeHook
  }

  private async loadUnlocked(): Promise<StoredState> {
    try {
      const raw = await readFile(this.file, 'utf8')
      return normalizeLoadedState(JSON.parse(raw))
    } catch {
      return createEmptyState()
    }
  }

  private async writeAtomicUnlocked(state: StoredState): Promise<void> {
    if (this.writeHook) {
      await this.writeHook(state)
    }
    await mkdir(this.dir, { recursive: true })
    const tmp = join(this.dir, `history-v1.${process.pid}.${randomBytes(4).toString('hex')}.tmp`)
    const payload = JSON.stringify(state)
    await writeFile(tmp, payload, 'utf8')
    try {
      await rename(tmp, this.file)
    } catch {
      await new Promise((r) => setTimeout(r, 25))
      try {
        await rename(tmp, this.file)
      } catch (err) {
        await unlink(tmp).catch(() => {})
        throw err
      }
    }
  }

  private transaction<T>(fn: (current: StoredState) => { next?: StoredState; result: T; persist: boolean }): Promise<T> {
    return withFileLock(this.file, async () => {
      const current = await this.loadUnlocked()
      const { next, result, persist } = fn(current)
      if (persist && next) {
        await this.writeAtomicUnlocked(next)
      }
      return result
    })
  }

  async load(): Promise<StoredState> {
    return withFileLock(this.file, () => this.loadUnlocked())
  }

  async save(state: StoredState): Promise<void> {
    return withFileLock(this.file, () => this.writeAtomicUnlocked(state))
  }

  async mergeScannedEvents(scanned: UsageEvent[], nowMs: number): Promise<StoredState> {
    return this.transaction((current) => {
      if (current.retention === 'off') {
        const ephemeral = { ...current, lastScanAt: new Date(nowMs).toISOString() }
        return { result: ephemeral, persist: false }
      }
      const merged: Record<string, UsageEvent> = { ...current.events }
      for (const ev of scanned) {
        merged[ev.id] = ev
      }
      const next = pruneStateByRetention(
        { ...current, events: merged, lastScanAt: new Date(nowMs).toISOString() },
        nowMs,
      )
      return { next, result: next, persist: true }
    })
  }

  async appendQuotaReadings(readings: QuotaReading[], nowMs: number): Promise<StoredState> {
    return this.transaction((current) => {
      if (current.retention === 'off') {
        return { result: current, persist: false }
      }
      const seen = new Set(current.quotaHistory.map((r) => `${r.capturedAt}|${r.group}|${r.window}`))
      const nextHistory = [...current.quotaHistory]
      for (const r of readings) {
        const key = `${r.capturedAt}|${r.group}|${r.window}`
        if (seen.has(key)) continue
        seen.add(key)
        nextHistory.push(r)
      }
      nextHistory.sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
      const next = pruneStateByRetention({ ...current, quotaHistory: nextHistory }, nowMs)
      return { next, result: next, persist: true }
    })
  }

  async updateSettings(
    patch: {
      retention?: RetentionPolicy
      projectLabel?: { projectId: string; label: string | null }
      dailyGoal?: DailyGoal
      savedFilters?: SavedFilter[]
      favoriteProjects?: string[]
    },
    nowMs = Date.now(),
  ): Promise<StoredState> {
    return this.transaction((current) => {
      let state = current
      if (patch.retention && VALID_RETENTION.includes(patch.retention)) {
        state = { ...state, retention: patch.retention }
      }
      if (patch.projectLabel && typeof patch.projectLabel.projectId === 'string') {
        const nextLabels = { ...state.projectLabels }
        const trimmed =
          typeof patch.projectLabel.label === 'string' ? patch.projectLabel.label.trim().slice(0, 80) : ''
        if (trimmed) nextLabels[patch.projectLabel.projectId] = trimmed
        else delete nextLabels[patch.projectLabel.projectId]
        state = { ...state, projectLabels: nextLabels }
      }
      if (patch.dailyGoal && typeof patch.dailyGoal.tokens === 'number' && patch.dailyGoal.tokens > 0) {
        state = {
          ...state,
          dailyGoal: { enabled: Boolean(patch.dailyGoal.enabled), tokens: Math.round(patch.dailyGoal.tokens) },
        }
      }
      if (Array.isArray(patch.savedFilters)) {
        state = {
          ...state,
          savedFilters: patch.savedFilters
            .filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string' && f.name.trim())
            .slice(0, 20),
        }
      }
      if (Array.isArray(patch.favoriteProjects)) {
        state = {
          ...state,
          favoriteProjects: [...new Set(patch.favoriteProjects.filter((id) => typeof id === 'string'))],
        }
      }
      const next = pruneStateByRetention(state, nowMs)
      return { next, result: next, persist: true }
    })
  }

  async clearHistory(scope: 'usage' | 'quota' | 'all'): Promise<StoredState> {
    return this.transaction((current) => {
      const next: StoredState = {
        ...current,
        events: scope === 'usage' || scope === 'all' ? {} : current.events,
        quotaHistory: scope === 'quota' || scope === 'all' ? [] : current.quotaHistory,
      }
      return { next, result: next, persist: true }
    })
  }
}
