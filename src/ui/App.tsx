import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type {
  CachefyOverview,
  DailyGoal,
  QuotaRow,
  RangeKey,
  Report,
  ReportBucket,
  RetentionPolicy,
  SavedFilter,
  SessionsListResponse,
  Source,
  SourcePeriodComparison,
} from '../contract.js'
import { AntigravityHistory } from './AntigravityHistory.js'
import { BreakdownDonut } from './BreakdownDonut.js'
import { CachefyView } from './CachefyView.js'
import { ActivityHeatmapCard, TokenComponentsCard } from './HeatmapAndComponents.js'
import { InsightNotes, type InsightNoteAction } from './InsightNotes.js'
import {
  formatLocalDateTime,
  formatLocalTimeOnly,
  formatRelativeUntil,
  formatTokens,
  formatTokensCompact,
  MESSAGES,
  type Lang,
} from './i18n.js'
import { QuotaDial, type DialQuotaItem } from './QuotaDial.js'
import { createQuotaSessionController } from './quotaGuard.js'
import { RangePicker } from './RangePicker.js'
import { RecordExplorer, type RecordsFilterState } from './RecordExplorer.js'
import { SegmentedGauge } from './SegmentedGauge.js'
import { ShareCardModal } from './ShareCardModal.js'
import { SupportMenu } from './SupportMenu.js'
import {
  ALL_TOOLS,
  GRADE_COLORS,
  PALETTE,
  SOURCE_COLORS,
  SOURCE_LABELS,
  TOOL_COLORS,
  TOOL_LABELS,
  type ToolId,
} from './themes.js'
import { UsageTimeline } from './UsageTimeline.js'

type PageId = 'overview' | 'projects' | 'records' | 'cachefy' | 'limits' | 'settings'
type ThemeMode = 'light' | 'dark'

interface UiPrefs {
  lang: Lang
  theme: ThemeMode
  animations: boolean
  privacy: boolean
  selectedTools: Record<ToolId, boolean>
}

const PREFS_KEY = 'tokenlark_ui_prefs_v5'
const PREVIOUS_PREFS_KEY = 'tokenlark_ui_prefs_v4'
const DEMO_CLEARED_KEY = 'tokenlark_demo_cleared_v1'

const ICONS = {
  overview: 'M4 4h7v8H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 14h7v6H4z',
  projects: 'M3.5 7.5h6l2 2h9v10.5h-17z',
  records: 'M4 6h16M4 12h16M4 18h11',
  cachefy: 'M13 2L4 14h7l-1 8 10-12h-7l0-8Z',
  limits: 'M12 14l4-4M4.6 18.4A9 9 0 1 1 19.4 18.4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
  refresh: 'M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.3 15.3 20 20',
  eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  eyeOff: 'M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 2.8 2.8M6.6 6.7C4.2 8.2 2.5 12 2.5 12s3.5 6 9.5 6c1.7 0 3.3-.4 4.7-1.1M14.1 6.2c3.9.9 6.6 4.4 7.4 5.8 0 0-1.1 1.9-3 3.5',
  share: 'M12 3v12m-4-8 4-4 4 4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4',
  sun: 'M12 4v2m0 12v2M4 12h2m12 0h2m-2.3-5.7-1.4 1.4M7.7 16.3l-1.4 1.4m0-11.4 1.4 1.4m8.6 8.6 1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z',
  star: 'M12 3.5 14.6 8.8l5.9.9-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9-4.3-4.2 5.9-.9Z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  alert: 'M12 9v4m0 3.5h.01M10.3 4.6 2.8 18a1.8 1.8 0 0 0 1.6 2.7h15.2a1.8 1.8 0 0 0 1.6-2.7L13.7 4.6a1.9 1.9 0 0 0-3.4 0Z',
  codex: 'm8 9-3 3 3 3m8-6 3 3-3 3M13.5 7l-3 10',
  claude: 'M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11',
  antigravity: 'M12 4 5 20l7-3.5L19 20Z',
}

function Icon({ d, size = 17, className = '' }: { d: string; size?: number; className?: string }) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

function MiniSparkline({ values, color }: { values: number[]; color: string }) {
  const safe = values.length >= 2 ? values : [0, ...(values.length ? values : [0])]
  const max = Math.max(1, ...safe)
  const w = 84
  const h = 26
  const pts = safe.map((v, i) => {
    const x = (i / Math.max(1, safe.length - 1)) * (w - 4) + 2
    const y = h - 3 - (v / max) * (h - 6)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="kpi-spark" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" points={pts.join(' ')} />
    </svg>
  )
}

function loadPrefs(): UiPrefs {
  const defaults: UiPrefs = {
    lang: 'tr',
    theme: 'light',
    animations: true,
    privacy: false,
    selectedTools: { codex: true, claude: true, antigravity: true },
  }
  try {
    const raw = localStorage.getItem(PREFS_KEY) ?? localStorage.getItem(PREVIOUS_PREFS_KEY)
    if (!raw) {
      const navLang = navigator.language?.toLowerCase() ?? ''
      return { ...defaults, lang: navLang.startsWith('tr') ? 'tr' : 'en' }
    }
    const parsed = JSON.parse(raw) as Partial<UiPrefs>
    const sel = parsed.selectedTools
    const nextSel: Record<ToolId, boolean> = {
      codex: sel?.codex !== false,
      claude: sel?.claude !== false,
      antigravity: sel?.antigravity !== false,
    }
    if (!nextSel.codex && !nextSel.claude && !nextSel.antigravity) nextSel.codex = true
    return {
      lang: parsed.lang === 'tr' ? 'tr' : 'en',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      animations: parsed.animations !== false,
      privacy: Boolean(parsed.privacy),
      selectedTools: nextSel,
    }
  } catch {
    return defaults
  }
}

function resolveInitialMode(): 'local' | 'demo' {
  const urlMode = new URLSearchParams(window.location.search).get('mode')
  if (urlMode === 'demo') return 'demo'
  if (urlMode === 'local') return 'local'
  try {
    return localStorage.getItem(DEMO_CLEARED_KEY) === '1' ? 'local' : 'demo'
  } catch {
    return 'demo'
  }
}

function isValidReport(v: unknown): v is Report {
  if (!v || typeof v !== 'object') return false
  const r = v as Partial<Report>
  return (
    (r.mode === 'local' || r.mode === 'demo') &&
    typeof r.generatedAt === 'string' &&
    Array.isArray(r.sources) &&
    Array.isArray(r.buckets) &&
    Boolean(r.summary) &&
    Boolean(r.weeklyShare)
  )
}

const DEFAULT_RECORD_FILTERS: RecordsFilterState = {
  view: 'events',
  source: 'all',
  projectId: null,
  model: null,
  q: '',
  bucketStart: null,
  bucketEnd: null,
  dayOfWeek: null,
  hour: null,
  sort: 'time',
  dir: 'desc',
  page: 1,
  pageSize: 25,
}

export function App() {
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs)
  const [page, setPage] = useState<PageId>('overview')
  const [mode, setMode] = useState<'local' | 'demo'>(resolveInitialMode)
  const [range, setRange] = useState<RangeKey>('24h')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorKind, setErrorKind] = useState<'network' | 'http' | 'invalid' | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const [toolHint, setToolHint] = useState(false)

  // Live Cachefy overview pulse for Overview Row 1
  const [cachefyPulse, setCachefyPulse] = useState<CachefyOverview | null>(null)
  const [cachefyProjectId, setCachefyProjectId] = useState<string | null>(null)

  // Overview compact quota arc selector
  const [ovQuotaGroup, setOvQuotaGroup] = useState<string>('Claude and GPT models')
  const [ovQuotaWin, setOvQuotaWin] = useState<'5h' | 'week'>('5h')

  // Live Antigravity check state (strictly isolated by abort + session epoch + request ID)
  const [quotaChecking, setQuotaChecking] = useState(false)
  const [quotaStale, setQuotaStale] = useState(false)
  const [quotaError, setQuotaError] = useState(false)
  const [liveQuotaOverride, setLiveQuotaOverride] = useState<{
    capturedAt: string
    rows: DialQuotaItem[]
  } | null>(null)

  // Quick search palette (Ctrl/Cmd+K)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // Projects view state
  const [projectSearch, setProjectSearch] = useState('')
  const [projectTab, setProjectTab] = useState<'all' | 'fav'>('all')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  // Records explorer state
  const [recordFilters, setRecordFilters] = useState<RecordsFilterState>(DEFAULT_RECORD_FILTERS)

  // Share card modal & clear history confirmation
  const [shareOpen, setShareOpen] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [goalDraft, setGoalDraft] = useState<string>('250000')

  // Sliding horizontal tab pill measurement (admin-dashboard-v35 .tab-pill)
  const tabsWrapRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Partial<Record<PageId, HTMLButtonElement | null>>>({})
  const [tabPill, setTabPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  // Request cancellation & mode session epoch guards
  const abortRef = useRef<AbortController | null>(null)
  const pulseAbortRef = useRef<AbortController | null>(null)
  const reqIdRef = useRef(0)
  const modeSessionRef = useRef(0)
  const quotaCtrlRef = useRef(createQuotaSessionController(mode))

  const t = MESSAGES[prefs.lang]
  const { selectedTools } = prefs

  const visibleTokenSources: Source[] = useMemo(() => {
    const out: Source[] = []
    if (selectedTools.codex) out.push('codex')
    if (selectedTools.claude) out.push('claude')
    return out
  }, [selectedTools.codex, selectedTools.claude])

  const activeToolCount = ALL_TOOLS.filter((id) => selectedTools[id]).length

  useEffect(() => {
    const root = document.documentElement
    root.lang = prefs.lang
    root.setAttribute('data-theme', prefs.theme)
    if (prefs.animations) root.removeAttribute('data-still')
    else root.setAttribute('data-still', '')
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    } catch {
      /* ignore */
    }
  }, [prefs])

  // Measure active horizontal tab pill position whenever page/lang/window resizes
  const measureTabPill = useCallback(() => {
    const wrap = tabsWrapRef.current
    const activeBtn = tabRefs.current[page]
    if (!wrap || !activeBtn) return
    const wr = wrap.getBoundingClientRect()
    const br = activeBtn.getBoundingClientRect()
    setTabPill({ left: br.left - wr.left, width: br.width, ready: br.width > 0 })
  }, [page])

  useLayoutEffect(() => {
    measureTabPill()
  }, [measureTabPill, prefs.lang, report])

  useEffect(() => {
    window.addEventListener('resize', measureTabPill)
    return () => window.removeEventListener('resize', measureTabPill)
  }, [measureTabPill])

  const reportSelection = useRef<{
    range: RangeKey
    mode: 'local' | 'demo'
    privacy: boolean
    custom?: { from: string; to: string }
  }>({ range, mode, privacy: prefs.privacy })

  const fetchCachefyPulse = useCallback(
    async (nextRange: RangeKey, nextMode: 'local' | 'demo', nextPrivacy: boolean, session: number) => {
      pulseAbortRef.current?.abort()
      const ctrl = new AbortController()
      pulseAbortRef.current = ctrl
      const effRange = nextRange === 'custom' ? 'all' : nextRange
      const qs = new URLSearchParams({
        mode: nextMode,
        range: effRange,
        source: 'all',
        privacy: nextPrivacy ? '1' : '0',
      })
      try {
        const res = await fetch(`/api/sessions?${qs.toString()}`, {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        })
        if (ctrl.signal.aborted || session !== modeSessionRef.current || !res.ok) return
        const json = (await res.json()) as SessionsListResponse
        if (ctrl.signal.aborted || session !== modeSessionRef.current ||
          json.mode !== nextMode || json.privacy !== nextPrivacy || json.range !== effRange) return
        setCachefyPulse(json.overview)
      } catch {
        /* non-blocking pulse */
      }
    },
    [],
  )

  const fetchReport = useCallback(
    async (
      nextRange: RangeKey,
      nextMode: 'local' | 'demo',
      nextPrivacy: boolean,
      clearExisting: boolean,
      custom?: { from: string; to: string },
    ) => {
      reportSelection.current = { range: nextRange, mode: nextMode, privacy: nextPrivacy, custom }
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      const reqId = ++reqIdRef.current
      const session = modeSessionRef.current

      if (clearExisting) {
        setReport(null)
        setCachefyPulse(null)
        setLoading(true)
        setRefreshing(false)
      } else {
        setRefreshing(true)
      }
      setErrorKind(null)
      setErrorStatus(null)

      void fetchCachefyPulse(nextRange, nextMode, nextPrivacy, session)

      const qs = new URLSearchParams({
        mode: nextMode,
        range: nextRange,
        privacy: nextPrivacy ? '1' : '0',
      })
      if (nextRange === 'custom' && custom?.from && custom?.to) {
        qs.set('from', custom.from)
        qs.set('to', custom.to)
      }

      try {
        const res = await fetch(`/api/report?${qs.toString()}`, {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        })
        if (ctrl.signal.aborted || reqId !== reqIdRef.current || session !== modeSessionRef.current) return
        if (!res.ok) {
          setErrorKind('http')
          setErrorStatus(res.status)
          if (clearExisting) setReport(null)
          return
        }
        const json: unknown = await res.json()
        if (ctrl.signal.aborted || reqId !== reqIdRef.current || session !== modeSessionRef.current) return
        if (!isValidReport(json) || json.mode !== nextMode || json.range !== nextRange || json.privacy !== nextPrivacy) {
          setErrorKind('invalid')
          if (clearExisting) setReport(null)
          return
        }
        setReport(json)
        setGoalDraft(String(json.userState.dailyGoal.tokens))
        setLiveQuotaOverride(null)
      } catch (err) {
        if (ctrl.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        if (reqId !== reqIdRef.current || session !== modeSessionRef.current) return
        setErrorKind('network')
        if (clearExisting) setReport(null)
      } finally {
        if (reqId === reqIdRef.current && session === modeSessionRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [fetchCachefyPulse],
  )

  const refreshSelectedReport = (clearExisting: boolean) => {
    const selection = reportSelection.current
    void fetchReport(selection.range, selection.mode, selection.privacy, clearExisting, selection.custom)
  }

  useEffect(() => {
    void fetchReport(range, mode, prefs.privacy, true, customFrom && customTo ? { from: customFrom, to: customTo } : undefined)
    return () => {
      abortRef.current?.abort()
      pulseAbortRef.current?.abort()
      quotaCtrlRef.current.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keyboard shortcuts: Ctrl/Cmd+K (search) & Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
        searchInputRef.current?.focus()
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false)
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [searchOpen])

  const handleRangeChange = (next: RangeKey, custom?: { from: string; to: string }) => {
    if (next === 'custom' && custom) {
      setCustomFrom(custom.from)
      setCustomTo(custom.to)
    }
    setRange(next)
    setRecordFilters((f) => ({ ...f, bucketStart: null, bucketEnd: null, dayOfWeek: null, hour: null, page: 1 }))
    void fetchReport(
      next,
      mode,
      prefs.privacy,
      true,
      next === 'custom' ? (custom ?? { from: customFrom, to: customTo }) : undefined,
    )
  }

  const switchMode = (next: 'local' | 'demo') => {
    modeSessionRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    pulseAbortRef.current?.abort()
    pulseAbortRef.current = null
    quotaCtrlRef.current.switchMode(next)

    try {
      localStorage.setItem(DEMO_CLEARED_KEY, next === 'local' ? '1' : '0')
    } catch {
      /* ignore */
    }
    const url = new URL(window.location.href)
    url.searchParams.set('mode', next)
    window.history.replaceState(null, '', url)
    setMode(next)
    setQuotaChecking(false)
    setQuotaStale(false)
    setQuotaError(false)
    setLiveQuotaOverride(null)
    setCachefyPulse(null)
    setCachefyProjectId(null)
    setRecordFilters(DEFAULT_RECORD_FILTERS)
    setSelectedProjectId(null)
    setShareOpen(false)
    setPage('overview')
    window.scrollTo(0, 0)
    void fetchReport(range, next, prefs.privacy, true, customFrom && customTo ? { from: customFrom, to: customTo } : undefined)
  }

  const togglePrivacy = () => {
    const nextPrivacy = !prefs.privacy
    setPrefs((p) => ({ ...p, privacy: nextPrivacy }))
    setRenamingId(null)
    void fetchReport(range, mode, nextPrivacy, true, customFrom && customTo ? { from: customFrom, to: customTo } : undefined)
  }

  const handleRefresh = () => {
    void fetchReport(
      range,
      mode,
      prefs.privacy,
      report === null,
      customFrom && customTo ? { from: customFrom, to: customTo } : undefined,
    )
  }

  const toggleTool = (tool: ToolId) => {
    if (selectedTools[tool] && activeToolCount <= 1) {
      setToolHint(true)
      setTimeout(() => setToolHint(false), 2200)
      return
    }
    setToolHint(false)
    setPrefs((p) => ({
      ...p,
      selectedTools: { ...p.selectedTools, [tool]: !p.selectedTools[tool] },
    }))
  }

  // On-demand Antigravity quota check: strictly guarded by session-scoped controller
  const handleCheckAntigravity = async () => {
    setQuotaError(false)
    await quotaCtrlRef.current.check({
      fetcher: async (signal) => {
        const res = await fetch('/api/antigravity', {
          method: 'POST',
          headers: { 'X-Tokenlark': 'quota' },
          signal,
        })
        if (!res.ok) throw new Error('quota')
        return (await res.json()) as QuotaRow[]
      },
      onCheckingChange: setQuotaChecking,
      onSuccess: (capturedAt, rows) => {
        setLiveQuotaOverride({
          capturedAt,
          rows: rows.map((r) => ({ ...r, expired: Boolean(r.reset && Date.parse(r.reset) < Date.now()) })),
        })
        setQuotaStale(false)
      },
      onRefreshLocal: () => refreshSelectedReport(false),
      onError: (hasPrior) => {
        setQuotaError(true)
        if (hasPrior) setQuotaStale(true)
      },
      hasPriorReading: () =>
        (liveQuotaOverride?.rows.length ?? 0) > 0 || (report?.quota.antigravity.latest.length ?? 0) > 0,
    })
  }

  const postSettings = async (body: Record<string, unknown>) => {
    if (quotaCtrlRef.current.getMode() === 'demo') return
    const session = modeSessionRef.current
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tokenlark': 'control' },
      body: JSON.stringify(body),
    })
    if (res.ok && session === modeSessionRef.current && quotaCtrlRef.current.getMode() === 'local') {
      refreshSelectedReport(false)
    }
  }

  const clearHistory = async (scope: 'usage' | 'quota' | 'all') => {
    if (quotaCtrlRef.current.getMode() === 'demo') return
    const session = modeSessionRef.current
    const res = await fetch('/api/history/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tokenlark': 'control' },
      body: JSON.stringify({ scope, confirm: true }),
    })
    if (res.ok && session === modeSessionRef.current && quotaCtrlRef.current.getMode() === 'local') {
      if (scope === 'quota' || scope === 'all') setLiveQuotaOverride(null)
      setClearModalOpen(false)
      refreshSelectedReport(true)
    }
  }

  const openRecordsWith = (patch: Partial<RecordsFilterState>) => {
    setRecordFilters({
      ...DEFAULT_RECORD_FILTERS,
      source: visibleTokenSources.length === 1 ? visibleTokenSources[0] : 'all',
      ...patch,
      page: 1,
    })
    setPage('records')
    window.scrollTo({ top: 0, behavior: prefs.animations ? 'smooth' : 'auto' })
  }

  const openCachefyForProject = (projectId: string | null) => {
    setCachefyProjectId(projectId)
    setPage('cachefy')
    window.scrollTo({ top: 0, behavior: prefs.animations ? 'smooth' : 'auto' })
  }

  const handleTimelineSelectBucket = (bucket: ReportBucket) => {
    openRecordsWith({
      view: 'events',
      bucketStart: bucket.start,
      bucketEnd: bucket.end,
    })
  }

  const handleNoteAction = (act: InsightNoteAction) => {
    if (act.kind === 'bucket' && act.bucketStart && act.bucketEnd) {
      openRecordsWith({ bucketStart: act.bucketStart, bucketEnd: act.bucketEnd })
    } else if (act.kind === 'project' && act.projectId) {
      setSelectedProjectId(act.projectId)
      setPage('projects')
    } else if (act.kind === 'limits') {
      setPage('limits')
    } else {
      setPage('records')
    }
  }

  // Exact integer aggregates strictly derived from deduplicated per-source backend counters
  const visibleTokensTotal = useMemo(() => {
    if (!report) return 0
    return visibleTokenSources.reduce((s, src) => s + report.summary.bySource[src], 0)
  }, [report, visibleTokenSources])

  const visibleEventsTotal = useMemo(() => {
    if (!report) return 0
    return visibleTokenSources.reduce((s, src) => s + report.summary.eventsBySource[src], 0)
  }, [report, visibleTokenSources])

  const visiblePrevious: SourcePeriodComparison | null = useMemo(() => {
    if (!report || !report.previous || report.range === 'all' || visibleTokenSources.length === 0) return null
    if (visibleTokenSources.length === 2) {
      return {
        totalTokens: report.previous.totalTokens,
        totalEvents: report.previous.totalEvents,
        deltaTokens: report.previous.deltaTokens,
        deltaPct: report.previous.deltaPct,
        status: report.previous.status,
        missingBuckets: report.previous.missingBuckets,
      }
    }
    return report.previous.bySource[visibleTokenSources[0]]
  }, [report, visibleTokenSources])

  const visibleMissingBuckets = useMemo(() => {
    if (!report) return 0
    return report.buckets.filter((b) => !visibleTokenSources.some((src) => b.hasDataBySource[src])).length
  }, [report, visibleTokenSources])

  const visibleProjects = useMemo(() => {
    if (!report) return []
    return report.projects
      .map((p) => {
        const tokens = visibleTokenSources.reduce((s, src) => s + p.bySource[src], 0)
        const events = visibleTokenSources.reduce((s, src) => s + p.eventsBySource[src], 0)
        return { ...p, visibleTokens: tokens, visibleEvents: events }
      })
      .filter((p) => p.visibleEvents > 0)
      .sort((a, b) => b.visibleTokens - a.visibleTokens || b.visibleEvents - a.visibleEvents)
  }, [report, visibleTokenSources])

  const visibleModels = useMemo(() => {
    if (!report) return []
    return report.models
      .map((m) => ({
        ...m,
        visibleTokens: visibleTokenSources.reduce((s, src) => s + m.bySource[src], 0),
        visibleEvents: visibleTokenSources.reduce((s, src) => s + m.eventsBySource[src], 0),
      }))
      .filter((m) => m.visibleEvents > 0)
      .sort((a, b) => b.visibleTokens - a.visibleTokens || b.visibleEvents - a.visibleEvents)
  }, [report, visibleTokenSources])

  const dialItems: DialQuotaItem[] = useMemo(() => {
    if (mode === 'local' && liveQuotaOverride) return liveQuotaOverride.rows
    return report?.quota.antigravity.latest ?? []
  }, [mode, liveQuotaOverride, report])

  const dialCapturedAt =
    (mode === 'local' && liveQuotaOverride ? liveQuotaOverride.capturedAt : null) ??
    report?.quota.antigravity.latestCapturedAt ??
    null

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR')
    if (!report || !q) return { projects: [], models: [] }
    return {
      projects: report.projects.filter((p) => p.name.toLocaleLowerCase('tr-TR').includes(q)).slice(0, 5),
      models: report.models.filter((m) => m.model.toLocaleLowerCase('tr-TR').includes(q)).slice(0, 5),
    }
  }, [report, searchQuery])

  const goalInfo = useMemo(() => {
    if (!report || !report.userState.dailyGoal.enabled || report.userState.dailyGoal.tokens <= 0) return null
    const pct = Math.round((report.summary.todayTokens / report.userState.dailyGoal.tokens) * 100)
    return {
      today: report.summary.todayTokens,
      target: report.userState.dailyGoal.tokens,
      pct,
    }
  }, [report])

  const deltaSubtitleText = useMemo(() => {
    if (!report || !visiblePrevious || report.range === 'all') return ''
    if (visiblePrevious.status === 'ok' && visiblePrevious.deltaPct !== null) {
      const sign = visiblePrevious.deltaTokens > 0 ? '+' : ''
      return `${sign}${visiblePrevious.deltaPct}% ${t.overview.deltaVsPrev}`
    }
    if (visiblePrevious.status === 'new') return t.overview.deltaNew
    return t.overview.deltaNoComparison
  }, [report, visiblePrevious, t])

  const favorites = report?.userState.favoriteProjects ?? []
  const savedFilters = report?.userState.savedFilters ?? []

  const toggleFavorite = (projectId: string) => {
    const next = favorites.includes(projectId)
      ? favorites.filter((id) => id !== projectId)
      : [...favorites, projectId]
    void postSettings({ favoriteProjects: next })
  }

  const handleSaveFilter = (name: string) => {
    const newFilter: SavedFilter = {
      id: `flt_${Date.now().toString(36)}`,
      name,
      range,
      source: recordFilters.source,
      projectId: recordFilters.projectId,
      model: recordFilters.model,
    }
    void postSettings({ savedFilters: [...savedFilters, newFilter] })
  }

  const handleApplySavedFilter = (sf: SavedFilter) => {
    if (sf.range !== range && sf.range !== 'custom') {
      handleRangeChange(sf.range)
    }
    setRecordFilters((f) => ({
      ...f,
      source: sf.source,
      projectId: sf.projectId,
      model: sf.model,
      page: 1,
    }))
  }

  const handleDeleteSavedFilter = (id: string) => {
    void postSettings({ savedFilters: savedFilters.filter((f) => f.id !== id) })
  }

  const errorMessage =
    errorKind === 'http' && errorStatus !== null
      ? t.states.errorHttp(errorStatus)
      : errorKind === 'invalid'
        ? t.states.errorInvalid
        : t.states.errorNetwork

  const partialSources = report?.sources.filter((s) => selectedTools[s.id] && (s.status !== 'ok' || s.skipped > 0)) ?? []

  const navItems: { id: PageId; label: string; icon: string }[] = [
    { id: 'overview', label: t.nav.overview, icon: ICONS.overview },
    { id: 'projects', label: t.nav.projects, icon: ICONS.projects },
    { id: 'records', label: t.nav.records, icon: ICONS.records },
    { id: 'cachefy', label: t.nav.cachefy, icon: ICONS.cachefy },
    { id: 'limits', label: t.nav.limits, icon: ICONS.limits },
    { id: 'settings', label: t.nav.settings, icon: ICONS.settings },
  ]

  const activeProject = useMemo(() => {
    const list = visibleProjects.filter((p) => {
      if (projectTab === 'fav' && !favorites.includes(p.projectId)) return false
      if (projectSearch.trim() && !p.name.toLocaleLowerCase('tr-TR').includes(projectSearch.trim().toLocaleLowerCase('tr-TR'))) {
        return false
      }
      return true
    })
    const current = list.find((p) => p.projectId === selectedProjectId) ?? list[0] ?? null
    return { list, current }
  }, [visibleProjects, projectTab, favorites, projectSearch, selectedProjectId])

  const renderToolBar = () => {
    if (page === 'settings') return null
    return (
      <section className="tool-strip" aria-label={t.controls.toolsGroupLabel}>
        <div className="tool-strip-pills">
          {ALL_TOOLS.map((toolId) => {
            const active = selectedTools[toolId]
            const srcState = report?.sources.find((s) => s.id === toolId)?.status
            const sub =
              toolId === 'antigravity'
                ? dialItems.length > 0
                  ? t.tools.quotaBadge(dialItems.length)
                  : t.tools.checkQuotaShort
                : report
                  ? srcState === 'missing' || srcState === 'error'
                    ? t.statusLabels[srcState]
                    : t.tools.tokensShort(formatTokensCompact(report.summary.bySource[toolId], prefs.lang))
                  : t.tools.subLabels[toolId]

            return (
              <button
                key={toolId}
                type="button"
                className="tool-chip"
                aria-pressed={active}
                style={{ '--tool-accent': TOOL_COLORS[toolId] } as React.CSSProperties}
                onClick={() => toggleTool(toolId)}
              >
                <span className="tool-chip-badge">
                  <Icon d={ICONS[toolId]} size={13} />
                </span>
                <span className="tool-chip-text">
                  <strong>{TOOL_LABELS[toolId]}</strong>
                  <small>{sub}</small>
                </span>
              </button>
            )
          })}
        </div>
        {toolHint && (
          <span className="tool-hint-pill" role="status">
            {t.tools.atLeastOne}
          </span>
        )}
      </section>
    )
  }

  const renderOverview = (rep: Report) => {
    const showTokens = visibleTokenSources.length > 0
    const showAntigravity = selectedTools.antigravity
    const antigravityOnly = !showTokens && showAntigravity

    if (antigravityOnly) {
      return (
        <div className="overview-stack">
          <div className="banner banner-info">
            <div className="banner-copy">
              <strong>{t.overview.antigravityFocusTitle}</strong>
              <p>{t.overview.antigravityFocusNote}</p>
            </div>
          </div>

          <div className="v35-bento-main">
            <AntigravityHistory
              mode={rep.mode}
              range={rep.range}
              customFrom={customFrom}
              customTo={customTo}
              history={rep.quota.antigravity.history}
              totalChecks={rep.quota.antigravity.totalChecks}
              checking={quotaChecking}
              lang={prefs.lang}
              t={t}
              onCheck={handleCheckAntigravity}
              onClearHistory={() => clearHistory('quota')}
            />
            <QuotaDial
              sample={rep.mode === 'demo'}
              items={dialItems}
              capturedAt={dialCapturedAt}
              checking={quotaChecking}
              stale={quotaStale}
              error={quotaError}
              codexQuota={rep.quota.codex}
              lang={prefs.lang}
              t={t}
              onCheck={handleCheckAntigravity}
            />
          </div>
        </div>
      )
    }

    const prevBadge =
      visiblePrevious && rep.range !== 'all'
        ? visiblePrevious.status === 'ok' && visiblePrevious.deltaPct !== null
          ? `${visiblePrevious.deltaTokens > 0 ? '+' : ''}${visiblePrevious.deltaPct}%`
          : visiblePrevious.status === 'new'
            ? t.overview.deltaNew
            : t.overview.deltaNoComparison
        : null

    const topModel = visibleModels[0] ?? null
    const ovQuotaActive =
      dialItems.find((i) => i.group === ovQuotaGroup && i.window === ovQuotaWin) ?? dialItems[0] ?? null
    const ovQuotaPct = ovQuotaActive ? Math.max(0, Math.min(100, Math.round(ovQuotaActive.remaining))) : null
    const ovQuotaTone: 'green' | 'amber' | 'red' | 'ember' =
      ovQuotaPct === null ? 'ember' : ovQuotaPct < 25 ? 'red' : ovQuotaPct < 60 ? 'amber' : 'green'
    const ovQuotaReset = ovQuotaActive ? formatRelativeUntil(ovQuotaActive.reset, prefs.lang) : null

    // Middle bento progress: prefer Cachefy weighted cache hit if available, else top model share
    const cacheHitPct = cachefyPulse?.weightedCacheHitPct ?? null
    const progressPct =
      cacheHitPct !== null
        ? Math.round(cacheHitPct)
        : topModel && visibleTokensTotal > 0
          ? Math.round((topModel.visibleTokens / visibleTokensTotal) * 100)
          : 0

    return (
      <div className="overview-stack">
        {/* ROW 1: Admin Dashboard v35 4/4/4 Bento Recolored in Dashboard v14 Ember & Obsidian */}
        <section className="v35-bento-top" aria-label="Summary metrics">
          {/* Col 1-4: Stacked Featured Ember Orange Card (Total Tokens) + Secondary White KPI Card */}
          <div className="v35-col-stack">
            <article className="card card-ember-hero" style={{ '--i': 0 } as React.CSSProperties}>
              <div className="card-sheen" aria-hidden="true" />
              <div className="v35-hero-head">
                <span>{t.overview.kpiTotalTokens}</span>
                <span className="v35-hero-badge">{prevBadge ?? t.ranges[rep.range].short}</span>
              </div>
              <div className="v35-hero-val">
                <strong>{formatTokensCompact(visibleTokensTotal, prefs.lang)}</strong>
                <small>{t.overview.tokensUnit}</small>
              </div>
              <div className="v35-hero-foot">
                <span>
                  {visibleMissingBuckets > 0
                    ? t.overview.deltaMissingWarn(visibleMissingBuckets)
                    : `${formatTokens(visibleTokensTotal, prefs.lang)} ${t.overview.tokensUnit}`}
                </span>
                <span>{t.ranges[rep.range].label}</span>
              </div>
            </article>

            <article className="card v35-kpi-card" style={{ '--i': 1 } as React.CSSProperties}>
              <div className="v35-dual-mini">
                <div>
                  <span className="micro-label">{t.overview.kpiEvents}</span>
                  <strong className="v35-big">{formatTokens(visibleEventsTotal, prefs.lang)}</strong>
                  <span className="v35-muted-sub">{t.overview.kpiEventsSub}</span>
                </div>
                <div className="v35-dual-sep" aria-hidden="true" />
                <div>
                  <span className="micro-label">{t.overview.kpiActiveProjects}</span>
                  <strong className="v35-big">{visibleProjects.length}</strong>
                  <span className="v35-muted-sub">{t.overview.kpiProjectsSub(favorites.length)}</span>
                </div>
              </div>
            </article>
          </div>

          {/* Col 5-8: Cachefy Pulse & Top Model Card with 56px Animated Striped Progress Bar */}
          <article className="card v35-growth-card" style={{ '--i': 2 } as React.CSSProperties}>
            <div className="v35-card-head">
              <h3>{cacheHitPct !== null ? t.cachefy.metricCacheHit : t.overview.kpiTopModel}</h3>
              <button type="button" className="btn-line btn-xs" onClick={() => setPage('cachefy')}>
                <Icon d={ICONS.cachefy} size={13} />
                {t.cachefy.openCta}
              </button>
            </div>

            <div className="v35-growth-num">
              <strong>
                {cacheHitPct !== null
                  ? `${cacheHitPct.toFixed(1)}%`
                  : topModel
                    ? `${progressPct}%`
                    : '—'}
              </strong>
              {cachefyPulse?.overallGrade ? (
                <span
                  className="v35-grade-chip"
                  style={{
                    color: GRADE_COLORS[cachefyPulse.overallGrade].fg,
                    background: GRADE_COLORS[cachefyPulse.overallGrade].bg,
                  }}
                >
                  {cachefyPulse.overallGrade} · {Math.round(cachefyPulse.avgHealthScore ?? 0)}/100
                </span>
              ) : (
                <span className="v35-soft-pill">{t.ranges[rep.range].short}</span>
              )}
            </div>

            <div className="v35-progress-track" aria-hidden="true">
              <div className="v35-progress-fill" style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }} />
            </div>

            <div className="v35-growth-foot">
              <span className="mono-inline" title={topModel?.model ?? undefined}>
                {topModel ? `${t.overview.kpiTopModel}: ${topModel.model}` : t.overview.kpiNoData}
              </span>
              {cachefyPulse && cachefyPulse.totalEstWastedTokens > 0 && (
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  {t.cachefy.estWaste(formatTokensCompact(cachefyPulse.totalEstWastedTokens, prefs.lang))}
                </span>
              )}
            </div>
          </article>

          {/* Col 9-12: 28-Segment Semicircular Arc Gauge (Antigravity Remaining Quota or Cachefy Health) */}
          <article className="card v35-volume-card" style={{ '--i': 3 } as React.CSSProperties}>
            {showAntigravity ? (
              <>
                <div className="v35-card-head">
                  <h3>{t.quota.heading}</h3>
                  <div className="v35-card-head-right">
                    {rep.mode === 'local' && (
                      <button
                        type="button"
                        className="btn-line btn-xs"
                        disabled={quotaChecking}
                        onClick={handleCheckAntigravity}
                      >
                        {quotaChecking ? t.quota.checkingButton : t.quota.checkButton}
                      </button>
                    )}
                    <button type="button" className="btn-link" onClick={() => setPage('limits')}>
                      {t.nav.limits}
                    </button>
                  </div>
                </div>

                <div className="v35-gauge-toggles">
                  <div className="mini-seg" role="tablist" aria-label="Model pool">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ovQuotaGroup === 'Gemini Models'}
                      onClick={() => setOvQuotaGroup('Gemini Models')}
                    >
                      Gemini
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ovQuotaGroup === 'Claude and GPT models'}
                      onClick={() => setOvQuotaGroup('Claude and GPT models')}
                    >
                      Claude/GPT
                    </button>
                  </div>
                  <div className="mini-seg" role="tablist" aria-label="Window">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ovQuotaWin === '5h'}
                      onClick={() => setOvQuotaWin('5h')}
                    >
                      {t.quota.short5h}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={ovQuotaWin === 'week'}
                      onClick={() => setOvQuotaWin('week')}
                    >
                      {t.quota.shortWeek}
                    </button>
                  </div>
                </div>

                <SegmentedGauge
                  valuePct={ovQuotaPct}
                  heroText={ovQuotaPct !== null ? `${ovQuotaPct}%` : '—'}
                  subText={t.quota.dialCaption}
                  noteText={
                    ovQuotaActive?.expired
                      ? t.quota.expiredBadge
                      : ovQuotaReset
                        ? t.quota.resetsIn(ovQuotaReset)
                        : rep.mode === 'demo'
                          ? t.quota.subtitleSample
                          : t.quota.subtitleIdle
                  }
                  noteBadge={quotaStale ? t.quota.staleBadge : ovQuotaWin === '5h' ? t.quota.short5h : t.quota.shortWeek}
                  tone={ovQuotaTone}
                  ariaLabel={`${t.quota.heading}: ${ovQuotaPct ?? 0}%`}
                />
              </>
            ) : (
              <>
                <div className="v35-card-head">
                  <h3>{t.cachefy.metricHealth}</h3>
                  <button type="button" className="btn-link" onClick={() => setPage('cachefy')}>
                    {t.nav.cachefy}
                  </button>
                </div>
                <SegmentedGauge
                  valuePct={cachefyPulse?.avgHealthScore ?? null}
                  heroText={cachefyPulse?.overallGrade ? `${cachefyPulse.overallGrade} · ${Math.round(cachefyPulse.avgHealthScore ?? 0)}` : '—'}
                  subText={t.cachefy.metricHealth}
                  noteText={
                    cachefyPulse?.overallGrade
                      ? t.cachefy.gradeCaptions[cachefyPulse.overallGrade]
                      : t.cachefy.emptyTitle
                  }
                  tone={
                    cachefyPulse?.overallGrade === 'A'
                      ? 'green'
                      : cachefyPulse?.overallGrade === 'B'
                        ? 'blue'
                        : cachefyPulse?.overallGrade === 'C'
                          ? 'amber'
                          : 'ember'
                  }
                  ariaLabel={t.cachefy.metricHealth}
                />
              </>
            )}
          </article>
        </section>

        {/* ROW 2: Admin Dashboard v35 7 / 5 Asymmetric Split (Usage Timeline + Top Projects Frosted Pill List) */}
        <div className="v35-bento-lower">
          <UsageTimeline
            buckets={rep.buckets}
            granularity={rep.granularity}
            visibleSources={visibleTokenSources}
            previous={visiblePrevious}
            rangeLabel={t.ranges[rep.range].label}
            lang={prefs.lang}
            t={t}
            onSelectBucket={handleTimelineSelectBucket}
          />

          <section className="card v35-sessions-card" aria-label={t.overview.topProjectsTitle} style={{ '--i': 4 } as React.CSSProperties}>
            <header className="v35-card-head">
              <div>
                <h2>{t.overview.topProjectsTitle}</h2>
                <p className="card-sub">{t.ranges[rep.range].label}</p>
              </div>
              <button type="button" className="btn-link" onClick={() => setPage('projects')}>
                {t.overview.allProjects}
              </button>
            </header>

            {visibleProjects.length === 0 ? (
              <div className="empty-well">{t.overview.kpiNoData}</div>
            ) : (
              <div className="v35-order-list">
                {visibleProjects.slice(0, 5).map((p, idx) => {
                  const share = visibleTokensTotal > 0 ? Math.round((p.visibleTokens / visibleTokensTotal) * 100) : 0
                  return (
                    <button
                      key={p.projectId}
                      type="button"
                      className="v35-order-row"
                      style={{ '--r': idx } as React.CSSProperties}
                      title={`${p.name} — ${formatTokens(p.visibleTokens, prefs.lang)} ${t.overview.tokensUnit}`}
                      onClick={() => {
                        setSelectedProjectId(p.projectId)
                        setPage('projects')
                      }}
                    >
                      <span className="v35-rank-idx">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="v35-order-copy">
                        <strong>{p.name}</strong>
                        <small>
                          {t.projects.eventsCount(p.visibleEvents)} · {share}%
                        </small>
                      </span>
                      <span className={`v35-order-pill ${idx === 0 ? 'is-ember' : ''}`}>
                        {formatTokensCompact(p.visibleTokens, prefs.lang)}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Real Insight Notes */}
        <InsightNotes
          report={rep}
          visibleSources={visibleTokenSources}
          visiblePrevious={visiblePrevious}
          showAntigravity={showAntigravity}
          lang={prefs.lang}
          t={t}
          onAction={handleNoteAction}
        />

        {/* Exploration Row: Breakdown Donut + Spike Attribution */}
        <div className="two-col-grid">
          <BreakdownDonut
            visibleSources={visibleTokenSources}
            bySource={rep.summary.bySource}
            models={rep.models}
            projects={rep.projects}
            lang={prefs.lang}
            t={t}
            onSelect={({ dimension, id }) => {
              if (dimension === 'project') openRecordsWith({ projectId: id })
              else if (dimension === 'model') openRecordsWith({ model: id })
              else if (dimension === 'tool') openRecordsWith({ source: id as Source })
            }}
          />

          <section className="card spike-card" aria-label={t.overview.spikeCardTitle}>
            <header className="v35-card-head">
              <div>
                <h2>{t.overview.spikeCardTitle}</h2>
                <p className="card-sub">{t.overview.spikeCardSubtitle}</p>
              </div>
            </header>

            {rep.range === 'all' ? (
              <p className="card-foot-note">{t.overview.spikeHiddenAll}</p>
            ) : !rep.attribution || (!rep.attribution.topProject && !rep.attribution.topModel) ? (
              <p className="card-foot-note">{t.overview.spikeNoChange}</p>
            ) : (
              <div className="spike-pair">
                {rep.attribution.topProject && (
                  <button
                    type="button"
                    className="spike-box"
                    onClick={() => openRecordsWith({ projectId: rep.attribution!.topProject!.id })}
                  >
                    <span className="micro-label">{t.overview.spikeTopProject}</span>
                    <strong className="spike-name" title={rep.attribution.topProject.label}>
                      {rep.attribution.topProject.label}
                    </strong>
                    <span className="spike-delta">
                      {rep.attribution.topProject.deltaTokens > 0 ? '+' : ''}
                      {formatTokensCompact(rep.attribution.topProject.deltaTokens, prefs.lang)}
                      {rep.attribution.topProject.deltaPct !== null
                        ? ` (${rep.attribution.topProject.deltaTokens > 0 ? '+' : ''}${rep.attribution.topProject.deltaPct}%)`
                        : ` · ${t.overview.deltaNew}`}
                    </span>
                    <small>
                      {formatTokensCompact(rep.attribution.topProject.previousTokens, prefs.lang)} →{' '}
                      {formatTokensCompact(rep.attribution.topProject.currentTokens, prefs.lang)}
                    </small>
                  </button>
                )}

                {rep.attribution.topModel && (
                  <button
                    type="button"
                    className="spike-box"
                    onClick={() => openRecordsWith({ model: rep.attribution!.topModel!.id })}
                  >
                    <span className="micro-label">{t.overview.spikeTopModel}</span>
                    <strong className="spike-name mono-label" title={rep.attribution.topModel.label}>
                      {rep.attribution.topModel.label}
                    </strong>
                    <span className="spike-delta">
                      {rep.attribution.topModel.deltaTokens > 0 ? '+' : ''}
                      {formatTokensCompact(rep.attribution.topModel.deltaTokens, prefs.lang)}
                      {rep.attribution.topModel.deltaPct !== null
                        ? ` (${rep.attribution.topModel.deltaTokens > 0 ? '+' : ''}${rep.attribution.topModel.deltaPct}%)`
                        : ` · ${t.overview.deltaNew}`}
                    </span>
                    <small>
                      {formatTokensCompact(rep.attribution.topModel.previousTokens, prefs.lang)} →{' '}
                      {formatTokensCompact(rep.attribution.topModel.currentTokens, prefs.lang)}
                    </small>
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Secondary Analytics Row: Activity Heatmap + Input/Output/Cache Components */}
        <div className={rep.heatmap.enabled ? 'two-col-grid' : 'main-single'}>
          <ActivityHeatmapCard
            enabled={rep.heatmap.enabled}
            cells={rep.heatmap.cells}
            lang={prefs.lang}
            t={t}
            onSelectCell={(dayOfWeek, hour) => openRecordsWith({ dayOfWeek, hour })}
          />
          <TokenComponentsCard components={rep.summary.components} lang={prefs.lang} t={t} />
        </div>
      </div>
    )
  }

  const renderProjects = () => {
    if (visibleTokenSources.length === 0) {
      return (
        <section className="card">
          <div className="empty-well">{t.projects.noTokenTools}</div>
        </section>
      )
    }

    const cur = activeProject.current

    return (
      <div className="projects-layout">
        <section className="card projects-list-card">
          <div className="projects-list-controls">
            <input
              type="search"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder={t.projects.searchPlaceholder}
              aria-label={t.projects.searchPlaceholder}
            />
            <div className="mini-seg" role="tablist">
              <button type="button" role="tab" aria-selected={projectTab === 'all'} onClick={() => setProjectTab('all')}>
                {t.projects.allProjectsTab}
              </button>
              <button type="button" role="tab" aria-selected={projectTab === 'fav'} onClick={() => setProjectTab('fav')}>
                {t.projects.favoritesOnly} ({favorites.length})
              </button>
            </div>
          </div>

          <div className="projects-list" role="listbox" aria-label={t.projects.title}>
            {activeProject.list.length === 0 ? (
              <div className="empty-well">{t.projects.empty}</div>
            ) : (
              activeProject.list.map((p) => {
                const isSel = cur?.projectId === p.projectId
                const isFav = favorites.includes(p.projectId)
                return (
                  <button
                    key={p.projectId}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    className="project-item-btn"
                    title={p.name}
                    onClick={() => {
                      setSelectedProjectId(p.projectId)
                      setRenamingId(null)
                    }}
                  >
                    <div className="project-item-main">
                      <span className="project-item-name">
                        {isFav && <span className="fav-dot" aria-hidden="true">★</span>}
                        {p.name}
                      </span>
                      <small>{t.projects.eventsCount(p.visibleEvents)}</small>
                    </div>
                    <MiniSparkline values={p.spark} color={PALETTE.accent} />
                    <strong className="project-item-tok">{formatTokensCompact(p.visibleTokens, prefs.lang)}</strong>
                  </button>
                )
              })
            )}
          </div>
        </section>

        <section className="card project-detail-card">
          {cur ? (
            <>
              <header className="v35-card-head">
                <div>
                  <h2 className="project-detail-title">{cur.name}</h2>
                  <p className="card-sub">
                    {t.projects.eventsCount(cur.visibleEvents)} ·{' '}
                    {visibleTokensTotal > 0 ? Math.round((cur.visibleTokens / visibleTokensTotal) * 100) : 0}%
                    {!prefs.privacy && cur.hasCustomLabel ? ` · (${cur.defaultName})` : ''}
                  </p>
                </div>

                <div className="card-actions">
                  {mode === 'local' && (
                    <button
                      type="button"
                      className="btn-line btn-sm"
                      aria-pressed={favorites.includes(cur.projectId)}
                      onClick={() => toggleFavorite(cur.projectId)}
                    >
                      <Icon d={ICONS.star} size={14} />
                      {favorites.includes(cur.projectId) ? t.projects.favoriteRemove : t.projects.favoriteAdd}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-line btn-sm"
                    onClick={() => openCachefyForProject(cur.projectId)}
                  >
                    <Icon d={ICONS.cachefy} size={14} />
                    {t.nav.cachefy}
                  </button>
                  <button
                    type="button"
                    className="btn-solid btn-sm"
                    onClick={() => openRecordsWith({ projectId: cur.projectId })}
                  >
                    {t.projects.viewRecords}
                  </button>
                </div>
              </header>

              {mode === 'local' && (
                <div className="rename-strip">
                  {prefs.privacy ? (
                    <span className="card-foot-note">{t.projects.renamePrivacyDisabled}</span>
                  ) : renamingId === cur.projectId ? (
                    <form
                      className="rename-form"
                      onSubmit={(e) => {
                        e.preventDefault()
                        setRenamingId(null)
                        void postSettings({ projectLabel: { projectId: cur.projectId, label: renameDraft } })
                      }}
                    >
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        placeholder={t.projects.renamePlaceholder}
                        maxLength={80}
                        autoFocus
                      />
                      <button type="submit" className="btn-solid btn-xs">
                        {t.controls.save}
                      </button>
                      {cur.hasCustomLabel && (
                        <button
                          type="button"
                          className="btn-line btn-xs"
                          onClick={() => {
                            setRenamingId(null)
                            void postSettings({ projectLabel: { projectId: cur.projectId, label: null } })
                          }}
                        >
                          {t.projects.renameReset}
                        </button>
                      )}
                      <button type="button" className="btn-ghost btn-xs" onClick={() => setRenamingId(null)}>
                        {t.controls.cancel}
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => {
                        setRenamingId(cur.projectId)
                        setRenameDraft(cur.name)
                      }}
                    >
                      {t.projects.renameButton}
                    </button>
                  )}
                </div>
              )}

              <div className="project-hero-metric">
                <strong>{formatTokens(cur.visibleTokens, prefs.lang)}</strong>
                <span>{t.projects.totalTokens}</span>
              </div>

              <div className="source-split-pills">
                {visibleTokenSources.map((src) => (
                  <div key={src} className="split-box">
                    <span className="source-pill">
                      <i style={{ background: SOURCE_COLORS[src] }} />
                      {SOURCE_LABELS[src]}
                    </span>
                    <strong>{formatTokens(cur.bySource[src], prefs.lang)}</strong>
                  </div>
                ))}
              </div>

              <h3 className="section-subhead">{t.projects.modelsUsed}</h3>
              <ul className="model-bars">
                {cur.models.map((m) => {
                  const pct = cur.visibleTokens > 0 ? Math.round((m.tokens / cur.visibleTokens) * 100) : 0
                  return (
                    <li key={m.model}>
                      <button
                        type="button"
                        className="model-bar-btn"
                        onClick={() => openRecordsWith({ projectId: cur.projectId, model: m.model })}
                      >
                        <div className="proj-rank-top">
                          <span className="mono-label">{m.model}</span>
                          <span>
                            <strong>{formatTokens(m.tokens, prefs.lang)}</strong> ({pct}%)
                          </span>
                        </div>
                        <div className="proj-rank-track">
                          <div className="proj-rank-fill hatched-fill" style={{ width: `${Math.max(3, pct)}%` }} />
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <div className="empty-well">{t.projects.selectHint}</div>
          )}
        </section>
      </div>
    )
  }

  const renderLimits = (rep: Report) => (
    <div className="overview-stack">
      <div className="v35-bento-lower">
        <AntigravityHistory
          mode={rep.mode}
          range={rep.range}
          customFrom={customFrom}
          customTo={customTo}
          history={rep.quota.antigravity.history}
          totalChecks={rep.quota.antigravity.totalChecks}
          checking={quotaChecking}
          lang={prefs.lang}
          t={t}
          onCheck={handleCheckAntigravity}
          onClearHistory={() => clearHistory('quota')}
        />
        <QuotaDial
          sample={rep.mode === 'demo'}
          items={dialItems}
          capturedAt={dialCapturedAt}
          checking={quotaChecking}
          stale={quotaStale}
          error={quotaError}
          codexQuota={rep.quota.codex}
          lang={prefs.lang}
          t={t}
          onCheck={handleCheckAntigravity}
        />
      </div>

      <section className="quota-cards-grid" aria-label="Antigravity model pools">
        {[
          { group: 'Gemini Models', window: '5h' as const },
          { group: 'Gemini Models', window: 'week' as const },
          { group: 'Claude and GPT models', window: '5h' as const },
          { group: 'Claude and GPT models', window: 'week' as const },
        ].map((slot) => {
          const found = dialItems.find((i) => i.group === slot.group && i.window === slot.window)
          const rel = found ? formatRelativeUntil(found.reset, prefs.lang) : null
          return (
            <article className="card quota-slot-card" key={`${slot.group}-${slot.window}`}>
              <div className="quota-slot-head">
                <strong>{slot.group}</strong>
                <span className="delta-pill">
                  {slot.window === '5h' ? t.quota.window5h : t.quota.windowWeek}
                </span>
              </div>
              <div className="quota-slot-val">
                {found ? `${found.remaining}%` : '—'}
                <small>{found ? t.quota.remaining : ''}</small>
              </div>
              <div className="proj-rank-track">
                <div
                  className="proj-rank-fill"
                  style={{
                    width: `${found?.remaining ?? 0}%`,
                    background:
                      !found ? PALETTE.faint : found.remaining < 25 ? PALETTE.red : found.remaining < 60 ? PALETTE.amberDot : PALETTE.green,
                  }}
                />
              </div>
              <div className="quota-slot-meta">
                {found?.expired ? (
                  <span className="badge-warn">{t.quota.expiredBadge}</span>
                ) : rel ? (
                  <span>{t.quota.resetsIn(rel)}</span>
                ) : found?.reset ? (
                  <span>
                    {t.quota.resets}: {formatLocalDateTime(found.reset, prefs.lang)}
                  </span>
                ) : (
                  <span>{t.quota.emptyPrompt.slice(0, 48)}…</span>
                )}
              </div>
            </article>
          )
        })}
      </section>

      <section className="card" aria-label={t.quota.codexQuotaTitle}>
        <header className="v35-card-head">
          <div>
            <h2>{t.quota.codexQuotaTitle}</h2>
            <p className="card-sub">{t.quota.codexQuotaSubtitle}</p>
          </div>
        </header>
        {rep.quota.codex && rep.quota.codex.length > 0 ? (
          <div className="quota-cards-grid">
            {rep.quota.codex.map((cw) => (
              <article className="quota-slot-inner" key={cw.window}>
                <strong>Codex · {cw.window}</strong>
                <div className="quota-slot-val">
                  {cw.remaining}% <small>{t.quota.remaining}</small>
                </div>
                {cw.resetAt && (
                  <small>
                    {t.quota.resets}: {formatLocalDateTime(cw.resetAt, prefs.lang)}
                  </small>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="card-foot-note">{t.quota.codexQuotaMissing}</p>
        )}
      </section>
    </div>
  )

  const renderSettings = () => (
    <div className="settings-grid">
      <section className="card">
        <header className="v35-card-head">
          <h2>{t.settings.lookHeading}</h2>
        </header>

        <div className="setting-row">
          <div>
            <strong>{t.settings.themeLabel}</strong>
            <p>{t.settings.themeHint}</p>
          </div>
          <div className="mini-seg" role="tablist" aria-label={t.settings.themeLabel}>
            <button
              type="button"
              role="tab"
              aria-selected={prefs.theme === 'light'}
              onClick={() => setPrefs((p) => ({ ...p, theme: 'light' }))}
            >
              Light
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={prefs.theme === 'dark'}
              onClick={() => setPrefs((p) => ({ ...p, theme: 'dark' }))}
            >
              Dark
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.languageLabel}</strong>
            <p>{t.settings.languageHint}</p>
          </div>
          <div className="mini-seg" role="tablist" aria-label={t.controls.languageLabel}>
            <button
              type="button"
              role="tab"
              aria-selected={prefs.lang === 'tr'}
              onClick={() => setPrefs((p) => ({ ...p, lang: 'tr' }))}
            >
              Türkçe
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={prefs.lang === 'en'}
              onClick={() => setPrefs((p) => ({ ...p, lang: 'en' }))}
            >
              English
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.privacyLabel}</strong>
            <p>{t.settings.privacyHint}</p>
          </div>
          <button
            type="button"
            className="toggle-switch"
            role="switch"
            aria-checked={prefs.privacy}
            aria-label={t.settings.privacyLabel}
            onClick={togglePrivacy}
          />
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.animationsLabel}</strong>
            <p>{t.settings.animationsHint}</p>
          </div>
          <button
            type="button"
            className="toggle-switch"
            role="switch"
            aria-checked={prefs.animations}
            aria-label={t.settings.animationsLabel}
            onClick={() => setPrefs((p) => ({ ...p, animations: !p.animations }))}
          />
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.banners.demoTitle}</strong>
            <p>{t.controls.demoHint}</p>
          </div>
          {mode === 'local' ? (
            <button type="button" className="btn-line btn-sm" onClick={() => switchMode('demo')}>
              {t.controls.openDemo}
            </button>
          ) : (
            <button type="button" className="btn-cta btn-sm" onClick={() => switchMode('local')}>
              {t.controls.useLocal}
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <header className="v35-card-head">
          <h2>{t.settings.goalHeading}</h2>
        </header>

        <div className="setting-row">
          <div>
            <strong>{t.settings.goalEnableLabel}</strong>
            <p>{t.settings.goalEnableHint}</p>
          </div>
          <button
            type="button"
            className="toggle-switch"
            role="switch"
            disabled={mode === 'demo'}
            aria-checked={report?.userState.dailyGoal.enabled ?? false}
            aria-label={t.settings.goalEnableLabel}
            onClick={() => {
              const cur = report?.userState.dailyGoal ?? { enabled: false, tokens: 250_000 }
              const next: DailyGoal = { enabled: !cur.enabled, tokens: Math.max(1000, Number(goalDraft) || cur.tokens) }
              void postSettings({ dailyGoal: next })
            }}
          />
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.goalTargetLabel}</strong>
            {goalInfo && (
              <p>
                {t.settings.goalProgress(
                  formatTokens(goalInfo.today, prefs.lang),
                  formatTokens(goalInfo.target, prefs.lang),
                  goalInfo.pct,
                )}
              </p>
            )}
          </div>
          <div className="goal-input-group">
            <input
              type="number"
              min={1000}
              step={10000}
              disabled={mode === 'demo'}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn-solid btn-sm"
              disabled={mode === 'demo'}
              onClick={() => {
                const n = Number(goalDraft)
                if (!Number.isFinite(n) || n < 1000) return
                void postSettings({
                  dailyGoal: { enabled: report?.userState.dailyGoal.enabled ?? true, tokens: Math.round(n) },
                })
              }}
            >
              {t.controls.save}
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <header className="v35-card-head">
          <h2>{t.settings.historyHeading}</h2>
        </header>

        <div className="setting-row">
          <div>
            <strong>{t.settings.retentionLabel}</strong>
            <p>{t.settings.retentionHint}</p>
          </div>
          <select
            aria-label={t.settings.retentionLabel}
            disabled={mode === 'demo'}
            value={report?.health.retention ?? '90d'}
            onChange={(e) => void postSettings({ retention: e.target.value as RetentionPolicy })}
          >
            {(['30d', '90d', '365d', 'forever', 'off'] as RetentionPolicy[]).map((opt) => (
              <option key={opt} value={opt}>
                {t.settings.retentionOptions[opt]}
              </option>
            ))}
          </select>
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.coverageEarliest}</strong>
          </div>
          <span className="mono-label">
            {report?.health.earliestEventAt ? formatLocalDateTime(report.health.earliestEventAt, prefs.lang) : '—'}
          </span>
        </div>

        <div className="setting-row">
          <div>
            <strong>{t.settings.coveragePersisted}</strong>
          </div>
          <strong>{report ? formatTokens(report.health.persistedEvents, prefs.lang) : '0'}</strong>
        </div>

        {mode === 'local' && (
          <div className="setting-row">
            <div>
              <strong>{t.settings.clearHistoryLabel}</strong>
              <p>{t.settings.clearHistoryHint}</p>
            </div>
            <button type="button" className="btn-danger btn-sm" onClick={() => setClearModalOpen(true)}>
              {t.settings.clearHistoryBtn}
            </button>
          </div>
        )}
      </section>

      <section className="card">
        <header className="v35-card-head">
          <h2>{t.settings.healthHeading}</h2>
          <button type="button" className="btn-line btn-sm" onClick={handleRefresh}>
            {t.settings.healthRescan}
          </button>
        </header>

        <div className="setting-row">
          <strong>{t.settings.healthLastScan}</strong>
          <span>{report ? formatLocalDateTime(report.health.lastScanAt, prefs.lang) : t.settings.notScannedYet}</span>
        </div>
        <div className="setting-row">
          <strong>{t.settings.healthFiles}</strong>
          <strong>{report ? report.health.totalFilesRead : 0}</strong>
        </div>
        <div className="setting-row">
          <strong>{t.settings.healthSkipped}</strong>
          <strong>{report ? report.health.totalSkippedLines : 0}</strong>
        </div>
        <div className="setting-row">
          <strong>{t.settings.healthCoverage}</strong>
          <strong>{report ? `${report.summary.activeBuckets} / ${report.summary.totalBuckets}` : '—'}</strong>
        </div>

        {report?.health.sources.map((src) => (
          <div className="setting-row" key={src.id}>
            <div>
              <strong>{SOURCE_LABELS[src.id]}</strong>
              <p>
                {src.filesRead} files · {src.eventCount} events · {src.skipped} skipped
              </p>
            </div>
            <span className="status-chip" data-status={src.status}>
              {t.statusLabels[src.status]}
            </span>
          </div>
        ))}

        <div className="setting-row">
          <div>
            <strong>{t.settings.endpointLabel}</strong>
            <p>{t.settings.endpointHint}</p>
          </div>
          <code className="mono-code">{`/api/report?mode=${mode}&range=${range}&privacy=${prefs.privacy ? 1 : 0}`}</code>
        </div>
      </section>
    </div>
  )

  const pageHeading =
    page === 'overview'
      ? t.overview.title
      : page === 'projects'
        ? t.projects.title
        : page === 'records'
          ? t.records.title
          : page === 'cachefy'
            ? t.cachefy.title
            : page === 'limits'
              ? t.nav.limits
              : t.settings.title

  const pageSubtitle =
    page === 'cachefy'
      ? t.cachefy.subtitle
      : report
        ? t.overview.subtitle(
            t.ranges[report.range].label,
            formatTokensCompact(visibleTokensTotal, prefs.lang),
            deltaSubtitleText,
          )
        : t.states.loadingBody

  return (
    <div className="v35-stage">
      <a className="skip-link" href="#main-content">
        {t.skipToContent}
      </a>

      <div className="v35-board">
        {/* Admin Dashboard v35 Horizontal Topbar with Sliding Obsidian Tab Pill */}
        <header className="v35-topbar">
          <button type="button" className="v35-brand" onClick={() => setPage('overview')} aria-label={t.appName}>
            <span className="v35-brand-logo" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 64 64">
                <path
                  fillRule="evenodd"
                  fill="#FFFFFF"
                  d="M8 19Q16 19 21 26V38Q11 32 8 19ZM24 14Q31 15 35 22V42L17 54L24 40ZM38 40V21A8 8 0 0 1 53 17L60 20L53 23Q51 39 38 44V40ZM45 19A2 2 0 1 0 49 19A2 2 0 1 0 45 19Z"
                />
              </svg>
            </span>
            <span className="v35-brand-name">{t.appName}</span>
          </button>

          <nav className="v35-tabs" ref={tabsWrapRef} aria-label={t.nav.mainNavLabel}>
            {tabPill.ready && (
              <span
                className="v35-tab-pill"
                aria-hidden="true"
                style={{
                  transform: `translateX(${tabPill.left}px)`,
                  width: `${tabPill.width}px`,
                }}
              />
            )}
            {navItems.map((item) => (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el
                }}
                type="button"
                className={`v35-tab-btn ${page === item.id ? 'is-active' : ''}`}
                aria-current={page === item.id ? 'page' : undefined}
                onClick={() => setPage(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="v35-tools">
            <SupportMenu text={t.support} />
            <div className="topbar-search">
              <Icon d={ICONS.search} size={14} className="search-ico" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                }}
                placeholder={t.controls.searchPalettePlaceholder}
                aria-label={t.controls.searchPalettePlaceholder}
              />
              <kbd className="kbd-chip">{t.controls.searchShortcutHint}</kbd>

              {searchOpen && searchQuery.trim() && (
                <div className="search-dropdown" role="listbox">
                  {searchResults.projects.length === 0 && searchResults.models.length === 0 ? (
                    <div className="search-empty">{t.records.noMatches}</div>
                  ) : (
                    <>
                      {searchResults.projects.map((p) => (
                        <button
                          key={p.projectId}
                          type="button"
                          className="search-hit"
                          onMouseDown={() => {
                            setSearchQuery('')
                            setSearchOpen(false)
                            setSelectedProjectId(p.projectId)
                            setPage('projects')
                          }}
                        >
                          <span className="hit-kind">{t.nav.projects}</span>
                          <strong>{p.name}</strong>
                          <em>{formatTokensCompact(p.tokens, prefs.lang)}</em>
                        </button>
                      ))}
                      {searchResults.models.map((m) => (
                        <button
                          key={m.model}
                          type="button"
                          className="search-hit"
                          onMouseDown={() => {
                            setSearchQuery('')
                            setSearchOpen(false)
                            openRecordsWith({ model: m.model })
                          }}
                        >
                          <span className="hit-kind">Model</span>
                          <strong className="mono-label">{m.model}</strong>
                          <em>{formatTokensCompact(m.tokens, prefs.lang)}</em>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="v35-tool-pill">
              <button
                type="button"
                className="v35-icon-btn"
                data-active={prefs.privacy ? 'true' : undefined}
                aria-pressed={prefs.privacy}
                title={prefs.privacy ? t.controls.privacyOn : t.controls.privacyOff}
                aria-label={prefs.privacy ? t.controls.privacyOn : t.controls.privacyOff}
                onClick={togglePrivacy}
              >
                <Icon d={prefs.privacy ? ICONS.eyeOff : ICONS.eye} size={16} />
              </button>

              <button
                type="button"
                className="v35-icon-btn"
                title={prefs.theme === 'dark' ? t.controls.themeLight : t.controls.themeDark}
                aria-label={prefs.theme === 'dark' ? t.controls.themeLight : t.controls.themeDark}
                onClick={() => setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))}
              >
                <Icon d={prefs.theme === 'dark' ? ICONS.sun : ICONS.moon} size={16} />
              </button>

              <button
                type="button"
                className="v35-icon-btn v35-lang-icon"
                aria-label={t.controls.languageLabel}
                onClick={() => setPrefs((p) => ({ ...p, lang: p.lang === 'tr' ? 'en' : 'tr' }))}
              >
                {prefs.lang.toUpperCase()}
              </button>

              <button
                type="button"
                className="v35-icon-btn"
                disabled={loading || refreshing}
                title={t.controls.refresh}
                aria-label={t.controls.refresh}
                onClick={handleRefresh}
              >
                <Icon d={ICONS.refresh} size={16} className={loading || refreshing ? 'spin' : ''} />
              </button>
            </div>

            <div className="v35-mode-pill" data-mode={mode}>
              <span className="v35-mode-dot" aria-hidden="true" />
              <strong>{prefs.privacy ? t.sidebar.privacyLabel : mode === 'demo' ? t.sidebar.sampleLabel : t.sidebar.liveLabel}</strong>
              <small>{report ? formatLocalTimeOnly(report.generatedAt, prefs.lang) : '--:--'}</small>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main id="main-content" className="v35-main" tabIndex={-1}>
          {/* Page Title Row (admin-dashboard-v35 .page-title) */}
          <div className="v35-page-title">
            <div className="v35-heading-copy">
              <h1>{pageHeading}</h1>
              <p>{pageSubtitle}</p>
            </div>

            <div className="v35-title-actions">
              {page !== 'settings' && (
                <RangePicker
                  value={range}
                  customFrom={customFrom}
                  customTo={customTo}
                  onChange={handleRangeChange}
                  t={t}
                />
              )}

              <button type="button" className="btn-cta" disabled={!report} onClick={() => setShareOpen(true)}>
                <Icon d={ICONS.share} size={15} />
                {t.controls.shareReport}
              </button>
            </div>
          </div>

          {/* Demo / Privacy / Goal / Partial Status Banners */}
          {mode === 'demo' && (
            <div className="banner banner-demo" role="status">
              <div className="banner-copy">
                <strong>
                  <Icon d={ICONS.alert} size={16} />
                  {t.banners.demoTitle}
                </strong>
                <p>{t.banners.demoBody}</p>
              </div>
              <button type="button" className="btn-cta btn-sm" onClick={() => switchMode('local')}>
                <Icon d={ICONS.arrow} size={15} />
                {t.controls.useLocal}
              </button>
            </div>
          )}

          {prefs.privacy && (
            <div className="banner banner-privacy" role="status">
              <div className="banner-copy">
                <strong>
                  <Icon d={ICONS.eyeOff} size={16} />
                  {t.banners.privacyTitle}
                </strong>
                <p>{t.banners.privacyBody}</p>
              </div>
              <button type="button" className="btn-line btn-sm" onClick={togglePrivacy}>
                {t.controls.privacyDisable}
              </button>
            </div>
          )}

          {goalInfo && goalInfo.pct >= 80 && page !== 'settings' && (
            <div className="banner banner-goal" role="status">
              <div className="banner-copy">
                <strong>{goalInfo.pct >= 100 ? t.banners.goalHit(goalInfo.pct) : t.banners.goalWarn(goalInfo.pct)}</strong>
              </div>
            </div>
          )}

          {renderToolBar()}

          {report && partialSources.length > 0 && page !== 'settings' && (
            <div className="banner banner-warn" role="status">
              <div className="banner-copy">
                <strong>{t.banners.partialTitle}</strong>
                <div className="banner-chips">
                  {partialSources.map((s) => (
                    <span key={s.id} className="status-chip" data-status={s.status}>
                      {SOURCE_LABELS[s.id]}: {t.statusLabels[s.status]}
                      {s.skipped > 0 ? ` · ${t.banners.partialSkipped(s.skipped)}` : ''}
                    </span>
                  ))}
                </div>
              </div>
              <button type="button" className="btn-line btn-sm" onClick={handleRefresh}>
                {t.controls.refresh}
              </button>
            </div>
          )}

          {page === 'settings' ? (
            renderSettings()
          ) : page === 'cachefy' ? (
            <CachefyView
              key={`${mode}:${prefs.privacy}`}
              mode={mode}
              range={range}
              privacy={prefs.privacy}
              visibleSources={visibleTokenSources}
              projectId={cachefyProjectId}
              lang={prefs.lang}
              t={t}
              onClearProject={() => setCachefyProjectId(null)}
            />
          ) : errorKind && !report ? (
            <section className="card error-state" role="alert">
              <h2>{t.states.errorTitle}</h2>
              <p>{errorMessage}</p>
              <button type="button" className="btn-solid" onClick={handleRefresh}>
                {t.controls.retry}
              </button>
            </section>
          ) : loading && !report ? (
            <section className="card loading-state" role="status">
              <h2>{t.states.loadingTitle}</h2>
              <p>{t.states.loadingBody}</p>
            </section>
          ) : report ? (
            page === 'overview' ? (
              renderOverview(report)
            ) : page === 'projects' ? (
              renderProjects()
            ) : page === 'records' ? (
              <RecordExplorer
                mode={report.mode}
                range={report.range}
                customFrom={customFrom}
                customTo={customTo}
                privacy={prefs.privacy}
                visibleSources={visibleTokenSources}
                projects={report.projects}
                models={report.models}
                filters={recordFilters}
                savedFilters={savedFilters}
                lang={prefs.lang}
                t={t}
                onChangeFilters={(patch) => setRecordFilters((f) => ({ ...f, ...patch }))}
                onResetFilters={() => setRecordFilters(DEFAULT_RECORD_FILTERS)}
                onSaveFilter={handleSaveFilter}
                onApplySavedFilter={handleApplySavedFilter}
                onDeleteSavedFilter={handleDeleteSavedFilter}
              />
            ) : (
              renderLimits(report)
            )
          ) : null}
        </main>
      </div>

      {/* Responsive Mobile Bottom Bar */}
      <nav className="mobile-bottom-nav" aria-label={t.nav.mainNavLabel}>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={page === item.id ? 'page' : undefined}
            onClick={() => setPage(item.id)}
          >
            <Icon d={item.icon} size={17} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {shareOpen && report && (
        <ShareCardModal weekly={report.weeklyShare} lang={prefs.lang} t={t} onClose={() => setShareOpen(false)} />
      )}

      {clearModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t.settings.clearConfirmTitle}
          onClick={() => setClearModalOpen(false)}
        >
          <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h2>{t.settings.clearConfirmTitle}</h2>
            </header>
            <p className="card-sub" style={{ marginBottom: 18 }}>
              {t.settings.clearConfirmBody}
            </p>
            <footer className="modal-foot">
              <button type="button" className="btn-ghost" onClick={() => setClearModalOpen(false)}>
                {t.controls.cancel}
              </button>
              <button type="button" className="btn-danger" onClick={() => void clearHistory('all')}>
                {t.controls.confirm}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
