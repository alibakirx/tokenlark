export type Source = 'codex' | 'claude'
export type ToolId = Source | 'antigravity'
export type RangeKey = '1h' | '24h' | 'today' | '7d' | '1mo' | 'all' | 'custom'
export type Granularity = '5m' | '1h' | '1d' | '7d' | '1mo'
export type RetentionPolicy = '30d' | '90d' | '365d' | 'forever' | 'off'
export type SourceStatus = 'ok' | 'missing' | 'partial' | 'error'

export interface UsageEvent {
  id: string
  time: number
  source: Source
  projectId: string
  projectName: string
  model: string
  tokens: number
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  reasoningTokens: number | null
  cacheIncludedInInput: boolean
}

export interface QuotaRow {
  group: string
  window: '5h' | 'week'
  remaining: number
  reset: string | null
  capturedAt?: string
}

export interface QuotaReading {
  capturedAt: string
  group: string
  window: '5h' | 'week'
  remaining: number
  resetAt: string | null
}

export interface CodexQuotaWindow {
  window: string
  windowMinutes: number | null
  remaining: number
  resetAt: string | null
  capturedAt: string
}

export interface SavedFilter {
  id: string
  name: string
  range: RangeKey
  source: Source | 'all'
  projectId: string | null
  model: string | null
}

export interface DailyGoal {
  enabled: boolean
  tokens: number
}

export interface ReportRow {
  date: string
  source: Source
  project: string
  projectId?: string
  model: string
  tokens: number
  events?: number
  inputTokens?: number | null
  outputTokens?: number | null
  cacheReadTokens?: number | null
  cacheWriteTokens?: number | null
}

export interface ReportBucket {
  start: string
  end: string
  tokens: number
  events: number
  bySource: Record<Source, number>
  eventsBySource: Record<Source, number>
  hasData: boolean
  hasDataBySource: Record<Source, boolean>
  prevTokens: number | null
  prevBySource: Record<Source, number> | null
  prevHasData: boolean
  prevHasDataBySource: Record<Source, boolean>
}

export interface ProjectSummary {
  projectId: string
  name: string
  defaultName: string
  alias: string
  hasCustomLabel: boolean
  tokens: number
  events: number
  bySource: Record<Source, number>
  eventsBySource: Record<Source, number>
  models: { model: string; tokens: number; events: number }[]
  spark: number[]
  sharePct: number
}

export interface ModelSummary {
  model: string
  tokens: number
  events: number
  bySource: Record<Source, number>
  eventsBySource: Record<Source, number>
  sharePct: number
}

export interface AttributionItem {
  id: string
  label: string
  currentTokens: number
  previousTokens: number
  deltaTokens: number
  deltaPct: number | null
  status: 'ok' | 'new'
  topModel?: string
}

export interface SourcePeriodComparison {
  totalTokens: number
  totalEvents: number
  deltaTokens: number
  deltaPct: number | null
  status: 'ok' | 'new' | 'insufficient' | 'hidden'
  missingBuckets: number
}

export interface PeriodComparison {
  start: string
  end: string
  totalTokens: number
  totalEvents: number
  deltaTokens: number
  deltaPct: number | null
  status: 'ok' | 'new' | 'insufficient' | 'hidden'
  missingBuckets: number
  bySource: Record<Source, SourcePeriodComparison>
}

export interface WeeklyShareDay {
  date: string
  tokens: number
  events: number
  bySource: Record<Source, number>
  eventsBySource: Record<Source, number>
  hasData: boolean
}

export interface WeeklyShareSummary {
  mode: 'local' | 'demo'
  startDate: string
  endDate: string
  totalTokens: number
  totalEvents: number
  bySource: Record<Source, number>
  eventsBySource: Record<Source, number>
  days: WeeklyShareDay[]
}

export interface TokenComponents {
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  reasoningTokens: number | null
  codexCacheReadTokens: number | null
  codexInputTokens: number | null
  claudeInputTokens: number | null
  claudeCacheReadTokens: number | null
  claudeCacheWriteTokens: number | null
  measuredEvents: number
  missingBreakdownEvents: number
}

export interface HeatmapCell {
  dayOfWeek: number // 0=Mon .. 6=Sun
  hour: number      // 0..23 local
  tokens: number
  events: number
  sampleStart: string
  sampleEnd: string
}

export interface SourceHealth {
  id: Source
  status: SourceStatus
  skipped: number
  filesRead: number
  eventCount: number
  earliestAt: string | null
  latestAt: string | null
}

export interface DataHealth {
  lastScanAt: string
  retention: RetentionPolicy
  earliestEventAt: string | null
  latestEventAt: string | null
  persistedEvents: number
  totalFilesRead: number
  totalSkippedLines: number
  missingBuckets: number
  totalBuckets: number
  sources: SourceHealth[]
  warnings: string[]
}

export interface QuotaSection {
  latestCapturedAt: string | null
  latest: (QuotaRow & { expired: boolean })[]
  history: QuotaReading[]
  totalChecks: number
}

export interface Report {
  mode: 'local' | 'demo'
  generatedAt: string
  days: 1 | 7
  range: RangeKey
  start: string
  end: string
  granularity: Granularity
  privacy: boolean
  sources: { id: Source; status: SourceStatus; skipped: number }[]
  rows: ReportRow[]
  buckets: ReportBucket[]
  summary: {
    totalTokens: number
    totalEvents: number
    activeProjects: number
    topModel: string | null
    topProject: { projectId: string; name: string; tokens: number } | null
    activeBuckets: number
    totalBuckets: number
    missingBuckets: number
    todayTokens: number
    bySource: Record<Source, number>
    eventsBySource: Record<Source, number>
    components: TokenComponents
  }
  previous: PeriodComparison | null
  attribution: {
    topProject: AttributionItem | null
    topModel: AttributionItem | null
    projects: AttributionItem[]
    models: AttributionItem[]
  } | null
  projects: ProjectSummary[]
  models: ModelSummary[]
  heatmap: {
    enabled: boolean
    cells: HeatmapCell[]
  }
  weeklyShare: WeeklyShareSummary
  quota: {
    antigravity: QuotaSection
    codex: CodexQuotaWindow[] | null
  }
  health: DataHealth
  userState: {
    dailyGoal: DailyGoal
    savedFilters: SavedFilter[]
    favoriteProjects: string[]
  }
}

export interface RecordEventRow {
  id: string
  time: string
  source: Source
  projectId: string
  project: string
  model: string
  tokens: number
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  reasoningTokens: number | null
  cacheIncludedInInput: boolean
}

export interface RecordsResponse {
  mode: 'local' | 'demo'
  range: RangeKey
  privacy: boolean
  view: 'events' | 'summary'
  totalItems: number
  totalTokens: number
  page: number
  pageSize: 25 | 50 | 100
  totalPages: number
  events?: RecordEventRow[]
  summary?: ReportRow[]
}

export type CacheBreakReason = 'idle_ttl' | 'model_switch' | 'context_reset' | 'prefix_shift' | 'unknown'
export type AutopsyFindingKind = 'cache_break' | 'context_tax' | 'large_tool_output' | 'repeated_file_read' | 'spin_loop'
export type AutopsySeverity = 'high' | 'medium' | 'low'
export type AutopsyActionCode = 'compact_earlier' | 'add_ignore_rule' | 'trim_mcp_tools' | 'use_line_ranges' | 'break_retry_loop'
export type HealthGrade = 'A' | 'B' | 'C' | 'D'

export interface SessionTurn {
  turnIndex: number
  time: string
  gapSec: number | null
  model: string
  freshInput: number
  cacheRead: number
  cacheWrite: number
  output: number
  reasoning: number
  totalTokens: number
  totalInput: number
  cacheHitPct: number | null
  cacheBreak: {
    reason: CacheBreakReason
    prevHitPct: number
    currHitPct: number
    dropPct: number
    estWastedTokens: number
  } | null
  toolCount: number
  toolNames: string[]
  errorToolCount: number
  largestToolOutputChars: number
}

export interface AutopsyFinding {
  id: string
  kind: AutopsyFindingKind
  severity: AutopsySeverity
  turnStart: number
  turnEnd: number
  estWastedTokens: number
  actionCode: AutopsyActionCode
  params: Record<string, string | number>
}

export interface AutopsyRecommendation {
  id: string
  actionCode: AutopsyActionCode
  severity: AutopsySeverity
  estSavableTokens: number
  copySnippet: string | null
  params: Record<string, string | number>
}

export interface SessionSummary {
  sessionId: string
  source: Source
  projectId: string
  projectName: string
  primaryModel: string
  startedAt: string
  endedAt: string
  durationSec: number
  turnCount: number
  totalTokens: number
  totalInput: number
  cacheReadTokens: number
  cacheWriteTokens: number
  freshInputTokens: number
  outputTokens: number
  cacheHitPct: number | null
  contextTaxTokens: number
  cacheBreakCount: number
  estWastedTokens: number
  healthScore: number
  grade: HealthGrade
  findingsCount: number
  topFindingKind: AutopsyFindingKind | null
}

export interface SessionDetail extends SessionSummary {
  mode: 'local' | 'demo'
  privacy: boolean
  turns: SessionTurn[]
  findings: AutopsyFinding[]
  recommendations: AutopsyRecommendation[]
  shareMetrics: Pick<SessionSummary,
    'grade' | 'healthScore' | 'cacheHitPct' | 'totalTokens' | 'estWastedTokens' | 'turnCount' |
    'cacheBreakCount' | 'source' | 'startedAt' | 'endedAt'
  > & {
    turnBars: { cacheRead: number; freshAndWrite: number; output: number; hasBreak: boolean }[]
  }
}

export interface CachefyOverview {
  sessionCount: number
  turnCount: number
  totalTokens: number
  weightedCacheHitPct: number | null
  avgHealthScore: number | null
  overallGrade: HealthGrade | null
  totalCacheBreaks: number
  totalEstWastedTokens: number
  avgContextTaxTokens: number
  topIssueKind: AutopsyFindingKind | null
  bySource: Record<Source, { sessions: number; cacheHitPct: number | null; estWastedTokens: number }>
}

export interface SessionsListResponse {
  mode: 'local' | 'demo'
  generatedAt: string
  range: RangeKey
  privacy: boolean
  overview: CachefyOverview
  sessions: SessionSummary[]
}
