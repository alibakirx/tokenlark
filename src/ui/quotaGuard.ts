import type { QuotaRow } from '../contract.js'

export interface QuotaRequestHooks {
  fetcher: (signal: AbortSignal) => Promise<QuotaRow[]>
  onCheckingChange: (checking: boolean) => void
  onSuccess: (capturedAt: string, rows: QuotaRow[]) => void
  onRefreshLocal: () => void
  onError: (hasPriorReading: boolean) => void
  hasPriorReading: () => boolean
}

export interface QuotaSessionController {
  getMode(): 'local' | 'demo'
  switchMode(next: 'local' | 'demo'): void
  check(hooks: QuotaRequestHooks): Promise<'ok' | 'error' | 'ignored'>
  dispose(): void
}

/**
 * Pure session-scoped Antigravity quota request controller used by App.tsx.
 * Guarantees that delayed 200/503 responses from an invalidated session
 * (Local -> Demo or rapid Local -> Demo -> Local) NEVER mutate state or trigger local fetches.
 */
export function createQuotaSessionController(initialMode: 'local' | 'demo'): QuotaSessionController {
  let mode: 'local' | 'demo' = initialMode
  let sessionId = 0
  let reqSeq = 0
  let activeAbort: AbortController | null = null
  let checking = false

  return {
    getMode: () => mode,

    switchMode(next) {
      sessionId += 1
      reqSeq += 1
      mode = next
      checking = false
      activeAbort?.abort()
      activeAbort = null
    },

    async check(hooks) {
      if (mode !== 'local' || checking) return 'ignored'

      activeAbort?.abort()
      const ctrl = new AbortController()
      activeAbort = ctrl
      const myReq = ++reqSeq
      const mySession = sessionId

      const isStale = () =>
        ctrl.signal.aborted || myReq !== reqSeq || mySession !== sessionId || mode !== 'local'

      checking = true
      hooks.onCheckingChange(true)

      try {
        const rows = await hooks.fetcher(ctrl.signal)
        if (isStale()) return 'ignored'
        const cap = rows[0]?.capturedAt ?? new Date().toISOString()
        hooks.onSuccess(cap, rows)
        hooks.onRefreshLocal()
        return 'ok'
      } catch (err) {
        if (isStale() || (err instanceof Error && err.name === 'AbortError')) return 'ignored'
        hooks.onError(hooks.hasPriorReading())
        return 'error'
      } finally {
        if (!isStale()) {
          checking = false
          hooks.onCheckingChange(false)
          if (activeAbort === ctrl) activeAbort = null
        }
      }
    },

    dispose() {
      sessionId += 1
      reqSeq += 1
      checking = false
      activeAbort?.abort()
      activeAbort = null
    },
  }
}
