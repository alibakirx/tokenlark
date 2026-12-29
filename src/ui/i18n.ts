import type { Granularity, RangeKey, RetentionPolicy, Source, SourceStatus } from '../contract.js'
import type { ToolId } from './themes.js'

export type Lang = 'en' | 'tr'

export interface Messages {
  appName: string
  tagline: string
  skipToContent: string
  nav: {
    workspaceSection: string
    analysisSection: string
    systemSection: string
    overview: string
    projects: string
    records: string
    limits: string
    settings: string
    collapseSidebar: string
    expandSidebar: string
    mainNavLabel: string
  }
  ranges: Record<RangeKey, { short: string; label: string }>
  controls: {
    refresh: string
    refreshing: string
    retry: string
    useLocal: string
    openDemo: string
    demoHint: string
    exportCsv: string
    exportQuotaCsv: string
    shareReport: string
    clearFilter: string
    showAll: string
    searchPalettePlaceholder: string
    searchShortcutHint: string
    privacyOn: string
    privacyOff: string
    privacyDisable: string
    privacyBadge: string
    rangeGroupLabel: string
    customFrom: string
    customTo: string
    applyCustom: string
    languageLabel: string
    toolsGroupLabel: string
    saveFilter: string
    filterNamePlaceholder: string
    deleteLabel: string
    cancel: string
    save: string
    confirm: string
  }
  tools: {
    heading: string
    activeCount: (active: number, total: number) => string
    atLeastOne: string
    subLabels: Record<ToolId, string>
    quotaBadge: (count: number) => string
    tokensShort: (n: string) => string
    checkQuotaShort: string
  }
  banners: {
    demoTitle: string
    demoBody: string
    privacyTitle: string
    privacyBody: string
    partialTitle: string
    partialSkipped: (count: number) => string
    goalWarn: (pct: number) => string
    goalHit: (pct: number) => string
  }
  overview: {
    title: string
    subtitle: (rangeLabel: string, tokens: string, deltaText: string) => string
    kpiTotalTokens: string
    kpiActiveProjects: string
    kpiEvents: string
    kpiTopModel: string
    kpiEventsSub: string
    kpiProjectsSub: (favCount: number) => string
    kpiNoData: string
    deltaNew: string
    deltaNoComparison: string
    deltaVsPrev: string
    deltaMissingWarn: (missing: number) => string
    notesToggleShow: string
    notesToggleHide: string
    notePeakTitle: string
    noteSpikeTitle: string
    noteDeltaTitle: string
    noteQuotaTitle: string
    noteQuotaNone: string
    noteQuotaCheckHint: string
    timelineTitle: string
    timelineTabUsage: string
    timelineTabCumulative: string
    timelineTabTools: string
    timelineCurrent: string
    timelinePrevious: string
    timelineDiff: string
    timelineGapHint: string
    timelineCumulativeNote: string
    timelineClickHint: string
    donutTitle: string
    donutSubtitle: string
    donutTabTool: string
    donutTabModel: string
    donutTabProject: string
    donutOther: string
    donutExpandOther: string
    donutCollapseOther: string
    donutEmpty: string
    topProjectsTitle: string
    allProjects: string
    spikeCardTitle: string
    spikeCardSubtitle: string
    spikeTopProject: string
    spikeTopModel: string
    spikeHiddenAll: string
    spikeNoChange: string
    heatmapTitle: string
    heatmapSubtitle: string
    heatmapLow: string
    heatmapHigh: string
    componentsTitle: string
    componentsSubtitle: string
    compInput: string
    compOutput: string
    compCacheRead: string
    compCacheWrite: string
    compReasoning: string
    compCodexCacheNote: (pct: number, tokens: string) => string
    compClaudeCacheNote: (tokens: string) => string
    compMissingNote: (count: number) => string
    compEmpty: string
    antigravityFocusTitle: string
    antigravityFocusNote: string
    tokensUnit: string
    eventsUnit: string
  }
  quota: {
    heading: string
    subLabel: string
    dialCaption: string
    dialSubCaption: string
    subtitleSample: string
    subtitleIdle: string
    subtitleOk: string
    subtitleError: string
    subtitleStale: string
    checkButton: string
    firstCheckButton: string
    checkingButton: string
    refreshButton: string
    window5h: string
    windowWeek: string
    short5h: string
    shortWeek: string
    remaining: string
    resets: string
    resetsIn: (rel: string) => string
    checkedAt: string
    expiredBadge: string
    staleBadge: string
    emptyPrompt: string
    historyTitle: string
    historySubtitle: string
    historyEmptyZero: string
    historyEmptyOne: string
    historyResetLegend: string
    historyAccountWarning: string
    clearQuotaHistory: string
    clearQuotaConfirm: string
    codexQuotaTitle: string
    codexQuotaMissing: string
    codexQuotaSubtitle: string
  }
  projects: {
    title: string
    searchPlaceholder: string
    empty: string
    selectHint: string
    totalTokens: string
    eventsCount: (n: number) => string
    modelsUsed: string
    viewRecords: string
    renameButton: string
    renamePlaceholder: string
    renameReset: string
    renamePrivacyDisabled: string
    favoriteAdd: string
    favoriteRemove: string
    favoritesOnly: string
    allProjectsTab: string
    noTokenTools: string
  }
  records: {
    title: string
    viewEvents: string
    viewSummary: string
    summaryLine: (count: number, tokens: string, view: 'events' | 'summary') => string
    colTime: string
    colDate: string
    colSource: string
    colProject: string
    colModel: string
    colInput: string
    colOutput: string
    colCache: string
    colTokens: string
    colEvents: string
    allSources: string
    allProjects: string
    allModels: string
    searchPlaceholder: string
    pageSizeLabel: string
    pageInfo: (page: number, total: number) => string
    prevPage: string
    nextPage: string
    bucketFilterChip: (from: string, to: string) => string
    heatmapFilterChip: (day: string, hour: number) => string
    savedFiltersHeading: string
    noSavedFilters: string
    noMatches: string
    unknownCell: string
    eventScopeNote: string
  }
  share: {
    title: string
    subtitle: string
    downloadPng: string
    privacyNote: string
    sampleWatermark: string
    cardTitle: string
    cardPeriod: string
    cardTotal: string
    cardTopTool: string
    cardEvents: string
    cardDailyBars: string
    close: string
  }
  settings: {
    title: string
    lookHeading: string
    languageLabel: string
    languageHint: string
    narrowLabel: string
    narrowHint: string
    animationsLabel: string
    animationsHint: string
    privacyLabel: string
    privacyHint: string
    goalHeading: string
    goalEnableLabel: string
    goalEnableHint: string
    goalTargetLabel: string
    goalProgress: (today: string, target: string, pct: number) => string
    historyHeading: string
    retentionLabel: string
    retentionHint: string
    retentionOptions: Record<RetentionPolicy, string>
    coverageEarliest: string
    coveragePersisted: string
    clearHistoryLabel: string
    clearHistoryHint: string
    clearHistoryBtn: string
    clearConfirmTitle: string
    clearConfirmBody: string
    healthHeading: string
    healthLastScan: string
    healthFiles: string
    healthSkipped: string
    healthCoverage: string
    healthRescan: string
    healthNoIssues: string
    sourceInfoHeading: string
    endpointLabel: string
    endpointHint: string
    notScannedYet: string
  }
  states: {
    loadingTitle: string
    loadingBody: string
    emptyTitle: string
    emptyLocalBody: string
    emptySelectedBody: string
    errorTitle: string
    errorNetwork: string
    errorHttp: (status: number) => string
    errorInvalid: string
  }
  statusLabels: Record<SourceStatus, string>
  sidebar: {
    liveLabel: string
    sampleLabel: string
    privacyLabel: string
    goalLabel: string
    scanLabel: string
    sourcesOk: (ok: number, total: number) => string
    notLoaded: string
  }
  weekdaysShort: string[]
}

export const MESSAGES: Record<Lang, Messages> = {
  en: {
    appName: 'Tokenlark',
    tagline: 'LOCAL USAGE DESK',
    skipToContent: 'Skip to main content',
    nav: {
      workspaceSection: 'WORKSPACE',
      analysisSection: 'EXPLORATION',
      systemSection: 'SYSTEM',
      overview: 'Overview',
      projects: 'Projects',
      records: 'Records',
      limits: 'Limits',
      settings: 'Settings',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      mainNavLabel: 'Main navigation',
    },
    ranges: {
      '1h': { short: '1h', label: 'Last 1 hour' },
      '24h': { short: '24h', label: 'Last 24 hours' },
      today: { short: 'Today', label: 'Today' },
      '7d': { short: '7d', label: 'Last 1 week' },
      '1mo': { short: '1mo', label: 'Last 1 month' },
      all: { short: 'All', label: 'All time' },
      custom: { short: 'Custom', label: 'Custom range' },
    },
    controls: {
      refresh: 'Refresh',
      refreshing: 'Scanning...',
      retry: 'Retry',
      useLocal: 'Show my usage',
      openDemo: 'Open demo',
      demoHint: 'Switch to synthetic sample data for clean screenshots.',
      exportCsv: 'Download CSV',
      exportQuotaCsv: 'Quota CSV',
      shareReport: 'Share card',
      clearFilter: 'Clear filters',
      showAll: 'Show all',
      searchPalettePlaceholder: 'Jump to a project or model...',
      searchShortcutHint: 'Ctrl+K',
      privacyOn: 'Privacy mode on (names masked)',
      privacyOff: 'Enable privacy mode',
      privacyDisable: 'Disable privacy mode',
      privacyBadge: 'PRIVATE',
      rangeGroupLabel: 'Time range',
      customFrom: 'Start',
      customTo: 'End',
      applyCustom: 'Apply',
      languageLabel: 'Language selector',
      toolsGroupLabel: 'Active tools',
      saveFilter: 'Save filter',
      filterNamePlaceholder: 'Filter name...',
      deleteLabel: 'Delete',
      cancel: 'Cancel',
      save: 'Save',
      confirm: 'Confirm',
    },
    tools: {
      heading: 'Tools',
      activeCount: (active, total) => `${active}/${total} active`,
      atLeastOne: 'Keep at least one tool active',
      subLabels: {
        codex: 'Local sessions',
        claude: 'Local projects',
        antigravity: 'Account quota',
      },
      quotaBadge: (count) => `${count} windows`,
      tokensShort: (n) => `${n} tok`,
      checkQuotaShort: 'Quota ready',
    },
    banners: {
      demoTitle: 'Demo mode',
      demoBody: 'You’re viewing synthetic sample data. Switch to your local logs at any time.',
      privacyTitle: 'Privacy mode active',
      privacyBody: 'Real project names, custom labels, search suggestions, charts, and CSV exports are masked to stable aliases.',
      partialTitle: 'Scan completed with partial or missing sources',
      partialSkipped: (count) => `${count.toLocaleString('en-US')} lines skipped`,
      goalWarn: (pct) => `Daily local token goal is at ${pct}% (separate from subscription limits).`,
      goalHit: (pct) => `Daily local token goal reached (${pct}%, separate from subscription limits).`,
    },
    overview: {
      title: 'Usage overview',
      subtitle: (rangeLabel, tokens, deltaText) => `${rangeLabel} · ${tokens} tokens${deltaText ? ` · ${deltaText}` : ''}`,
      kpiTotalTokens: 'TOTAL TOKENS',
      kpiActiveProjects: 'ACTIVE PROJECTS',
      kpiEvents: 'USAGE EVENTS',
      kpiTopModel: 'TOP MODEL',
      kpiEventsSub: 'unique usage records',
      kpiProjectsSub: (fav) => (fav > 0 ? `${fav} pinned` : 'across local roots'),
      kpiNoData: 'No usage yet',
      deltaNew: 'New',
      deltaNoComparison: 'No comparison',
      deltaVsPrev: 'vs previous period',
      deltaMissingWarn: (m) => `${m} empty slot${m === 1 ? '' : 's'}`,
      notesToggleShow: 'Show insights',
      notesToggleHide: 'Hide insights',
      notePeakTitle: 'PEAK WINDOW',
      noteSpikeTitle: 'BIGGEST DRIVER',
      noteDeltaTitle: 'PERIOD CHANGE',
      noteQuotaTitle: 'CLOSEST QUOTA',
      noteQuotaNone: 'Not checked yet',
      noteQuotaCheckHint: 'Click to check Antigravity limits',
      timelineTitle: 'Usage timeline',
      timelineTabUsage: 'Usage',
      timelineTabCumulative: 'Cumulative',
      timelineTabTools: 'Tools',
      timelineCurrent: 'CURRENT',
      timelinePrevious: 'PREVIOUS',
      timelineDiff: 'CHANGE',
      timelineGapHint: 'Gaps mark slots with no recorded events (distinct from measured 0).',
      timelineCumulativeNote: 'Accumulated from recorded events in the selected range.',
      timelineClickHint: 'Click any bar or point to inspect its exact records.',
      donutTitle: 'Breakdown',
      donutSubtitle: 'Share of tokens in selected range',
      donutTabTool: 'Tool',
      donutTabModel: 'Model',
      donutTabProject: 'Project',
      donutOther: 'Other',
      donutExpandOther: 'Show remaining',
      donutCollapseOther: 'Collapse other',
      donutEmpty: 'No tokens recorded in this range.',
      topProjectsTitle: 'Project ranking',
      allProjects: 'All projects',
      spikeCardTitle: 'What drove the change',
      spikeCardSubtitle: 'Comparing against the previous equal-length period',
      spikeTopProject: 'Leading project change',
      spikeTopModel: 'Leading model change',
      spikeHiddenAll: 'Period comparison is hidden for All time.',
      spikeNoChange: 'No comparative shift found between periods.',
      heatmapTitle: 'Activity rhythm',
      heatmapSubtitle: 'Local day × hour intensity — click a cell to inspect that hour',
      heatmapLow: 'Quiet',
      heatmapHigh: 'Busy',
      componentsTitle: 'Input / output / cache',
      componentsSubtitle: 'Measured non-overlapping token components',
      compInput: 'Input',
      compOutput: 'Output',
      compCacheRead: 'Cache read',
      compCacheWrite: 'Cache write',
      compReasoning: 'Reasoning (in output)',
      compCodexCacheNote: (pct, tokens) => `Codex cache reads (${tokens}) are already included inside input (${pct}% hit rate).`,
      compClaudeCacheNote: (tokens) => `Claude cache read/write (${tokens}) is billed alongside base input.`,
      compMissingNote: (count) => `${count} event(s) reported totals without component splits.`,
      compEmpty: 'No component breakdown available in this range.',
      antigravityFocusTitle: 'Antigravity quota focus',
      antigravityFocusNote: 'Token charts are hidden because only Antigravity is selected. Enable Codex or Claude above to view token logs alongside quota.',
      tokensUnit: 'tokens',
      eventsUnit: 'events',
    },
    quota: {
      heading: 'Remaining quota',
      subLabel: 'Account limit gauge',
      dialCaption: 'REMAINING',
      dialSubCaption: '% of window',
      subtitleSample: 'Synthetic demo percentages & timeline.',
      subtitleIdle: 'On-demand agy CLI check (may contact Google).',
      subtitleOk: 'Latest reading from your local agy CLI.',
      subtitleError: 'Check failed — showing last verified reading if available.',
      subtitleStale: 'Showing last verified reading (refresh failed).',
      checkButton: 'Check quota',
      firstCheckButton: 'Take first reading',
      checkingButton: 'Checking...',
      refreshButton: 'Refresh quota',
      window5h: '5-hour window',
      windowWeek: 'Weekly window',
      short5h: '5h',
      shortWeek: 'Weekly',
      remaining: 'left',
      resets: 'Resets',
      resetsIn: (rel) => `resets in ${rel}`,
      checkedAt: 'Checked',
      expiredBadge: 'Reset passed',
      staleBadge: 'Stale data',
      emptyPrompt: 'Take a first reading to inspect live 5-hour and weekly remaining limits for Gemini and Claude/GPT pools.',
      historyTitle: 'Antigravity quota history',
      historySubtitle: 'Recorded checks in selected time range (dotted lines mark quota resets)',
      historyEmptyZero: 'No quota readings recorded yet. Press "Take first reading" to start local history.',
      historyEmptyOne: 'One reading captured. Take one more reading later to chart history.',
      historyResetLegend: 'Quota reset',
      historyAccountWarning: 'Note: agy CLI does not expose a stable account ID. Clear quota history below if you switched accounts.',
      clearQuotaHistory: 'Clear quota history',
      clearQuotaConfirm: 'Delete only Tokenlark’s saved Antigravity quota readings?',
      codexQuotaTitle: 'Codex rate-limit windows',
      codexQuotaMissing: 'No quota data found in scanned Codex logs. Token totals are never converted into subscription percentages.',
      codexQuotaSubtitle: 'Verified limit fields read directly from local Codex session logs',
    },
    projects: {
      title: 'Projects',
      searchPlaceholder: 'Search projects...',
      empty: 'No matching projects.',
      selectHint: 'Select a project to inspect models, timeline, and records.',
      totalTokens: 'tokens in selected range',
      eventsCount: (n) => `${n} usage ${n === 1 ? 'event' : 'events'}`,
      modelsUsed: 'Models in this project',
      viewRecords: 'View filtered records',
      renameButton: 'Rename label',
      renamePlaceholder: 'Local display label...',
      renameReset: 'Reset to folder name',
      renamePrivacyDisabled: 'Disable Privacy mode to edit local display labels.',
      favoriteAdd: 'Pin project',
      favoriteRemove: 'Unpin project',
      favoritesOnly: 'Pinned',
      allProjectsTab: 'All',
      noTokenTools: 'Enable Codex or Claude in the tool bar to inspect project token breakdowns.',
    },
    records: {
      title: 'Records',
      viewEvents: 'Events',
      viewSummary: 'Summary',
      summaryLine: (count, tokens, view) =>
        `${count.toLocaleString('en-US')} ${view === 'events' ? 'events' : 'grouped rows'} · ${tokens} tokens`,
      colTime: 'Time',
      colDate: 'Date',
      colSource: 'Tool',
      colProject: 'Project',
      colModel: 'Model',
      colInput: 'Input',
      colOutput: 'Output',
      colCache: 'Cache',
      colTokens: 'Total',
      colEvents: 'Events',
      allSources: 'All tools',
      allProjects: 'All projects',
      allModels: 'All models',
      searchPlaceholder: 'Filter project, model, tool...',
      pageSizeLabel: 'Rows',
      pageInfo: (p, total) => `Page ${p} of ${total}`,
      prevPage: 'Previous',
      nextPage: 'Next',
      bucketFilterChip: (from, to) => `Slice: ${from} – ${to}`,
      heatmapFilterChip: (day, hour) => `${day} · ${String(hour).padStart(2, '0')}:00`,
      savedFiltersHeading: 'Saved filters',
      noSavedFilters: 'Save a project + tool + range combo for 1-click reuse.',
      noMatches: 'No records match the current filters.',
      unknownCell: '—',
      eventScopeNote: 'Each row represents one deduplicated usage event (not a chat message count).',
    },
    share: {
      title: 'Shareable weekly report',
      subtitle: 'Generated locally as a 1080×1350 PNG. Project names, paths, and account details stay hidden.',
      downloadPng: 'Download PNG',
      privacyNote: 'Safe to share: contains only totals, 7-day trend, and tool split.',
      sampleWatermark: 'SAMPLE DATA',
      cardTitle: 'Weekly AI Token Report',
      cardPeriod: 'Period',
      cardTotal: 'Total tokens',
      cardTopTool: 'Primary tool',
      cardEvents: 'Usage events',
      cardDailyBars: '7-day rhythm',
      close: 'Close',
    },
    settings: {
      title: 'Settings',
      lookHeading: 'Workspace preferences',
      languageLabel: 'Interface language',
      languageHint: 'Switch immediately between English and Turkish.',
      narrowLabel: 'Compact sidebar',
      narrowHint: 'Icons only. Toggle anytime with Ctrl+B / ⌘B.',
      animationsLabel: 'Motion & dial sweep',
      animationsHint: 'Turn off for instant transitions.',
      privacyLabel: 'Privacy mode',
      privacyHint: 'Mask project names, labels, tooltips, and CSVs with stable aliases.',
      goalHeading: 'Local daily token goal',
      goalEnableLabel: 'Enable daily token target',
      goalEnableHint: 'Personal budget tracker only — completely separate from subscription quotas.',
      goalTargetLabel: 'Daily target (tokens)',
      goalProgress: (today, target, pct) => `Today: ${today} / ${target} tokens (${pct}%)`,
      historyHeading: 'Local history & retention',
      retentionLabel: 'Keep Tokenlark history copy for',
      retentionHint: 'Applies only to Tokenlark’s own stored copy. Original agent logs remain untouched and readable for All time.',
      retentionOptions: {
        '30d': '30 days',
        '90d': '90 days',
        '365d': '365 days',
        forever: 'Forever',
        off: 'Do not save',
      },
      coverageEarliest: 'Earliest accessible record',
      coveragePersisted: 'Saved events in Tokenlark history',
      clearHistoryLabel: 'Clear Tokenlark history',
      clearHistoryHint: 'Deletes only Tokenlark’s local history file. Source logs in ~/.codex and ~/.claude are never modified.',
      clearHistoryBtn: 'Clear history...',
      clearConfirmTitle: 'Confirm clearing Tokenlark history',
      clearConfirmBody: 'This deletes Tokenlark’s own cached usage and quota history. Your original Codex and Claude logs remain untouched.',
      healthHeading: 'Data health & diagnostics',
      healthLastScan: 'Last successful scan',
      healthFiles: 'Files indexed',
      healthSkipped: 'Malformed lines skipped',
      healthCoverage: 'Time slots with records',
      healthRescan: 'Rescan logs',
      healthNoIssues: 'All detected local log files parsed cleanly with zero skipped lines.',
      sourceInfoHeading: 'Mode & endpoint',
      endpointLabel: 'Active report API',
      endpointHint: 'Bound to 127.0.0.1 only. Zero cloud sync, CDNs, or telemetry.',
      notScannedYet: 'Not scanned yet',
    },
    states: {
      loadingTitle: 'Scanning usage data',
      loadingBody: 'Reading local usage logs and aggregating time buckets...',
      emptyTitle: 'No usage records in this range',
      emptyLocalBody: 'No deduplicated usage events were found for the selected tools and time range.',
      emptySelectedBody: 'No usage records exist for the currently active tools.',
      errorTitle: 'Could not load report',
      errorNetwork: 'Unable to reach the local Tokenlark server. Check that it is running and retry.',
      errorHttp: (status) => `Local API returned HTTP ${status}.`,
      errorInvalid: 'Server response did not match the expected Tokenlark 0.4 contract.',
    },
    statusLabels: {
      ok: 'OK',
      missing: 'Missing',
      partial: 'Partial',
      error: 'Error',
    },
    sidebar: {
      liveLabel: 'LOCAL',
      sampleLabel: 'DEMO',
      privacyLabel: 'MASKED',
      goalLabel: 'TODAY GOAL',
      scanLabel: 'LAST SCAN',
      sourcesOk: (ok, total) => `${ok}/${total} sources ok`,
      notLoaded: 'Pending',
    },
    weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  },
  tr: {
    appName: 'Tokenlark',
    tagline: 'YEREL KULLANIM MASASI',
    skipToContent: 'Ana içeriğe geç',
    nav: {
      workspaceSection: 'ÇALIŞMA ALANI',
      analysisSection: 'İNCELEME',
      systemSection: 'SİSTEM',
      overview: 'Genel Bakış',
      projects: 'Projeler',
      records: 'Kayıtlar',
      limits: 'Limitler',
      settings: 'Ayarlar',
      collapseSidebar: 'Kenar çubuğunu daralt',
      expandSidebar: 'Kenar çubuğunu genişlet',
      mainNavLabel: 'Ana gezinme',
    },
    ranges: {
      '1h': { short: '1s', label: 'Son 1 saat' },
      '24h': { short: '24s', label: 'Son 24 saat' },
      today: { short: 'Bugün', label: 'Bugün' },
      '7d': { short: '1h', label: 'Son 1 hafta' },
      '1mo': { short: '1a', label: 'Son 1 ay' },
      all: { short: 'Tümü', label: 'Tümü' },
      custom: { short: 'Özel', label: 'Özel aralık' },
    },
    controls: {
      refresh: 'Yenile',
      refreshing: 'Taranıyor...',
      retry: 'Tekrar dene',
      useLocal: 'Kullanımımı göster',
      openDemo: 'Demoyu aç',
      demoHint: 'Ekran görüntüsü alırken kişisel veriler yerine sentetik örnekleri göster.',
      exportCsv: 'CSV indir',
      exportQuotaCsv: 'Kota CSV',
      shareReport: 'Kart paylaş',
      clearFilter: 'Filtreyi temizle',
      showAll: 'Tümünü göster',
      searchPalettePlaceholder: 'Proje veya model ara...',
      searchShortcutHint: 'Ctrl+K',
      privacyOn: 'Gizlilik modu açık (adlar maskeli)',
      privacyOff: 'Gizlilik modunu aç',
      privacyDisable: 'Gizlilik modunu kapat',
      privacyBadge: 'GİZLİ',
      rangeGroupLabel: 'Zaman aralığı',
      customFrom: 'Başlangıç',
      customTo: 'Bitiş',
      applyCustom: 'Uygula',
      languageLabel: 'Dil seçimi',
      toolsGroupLabel: 'Aktif araçlar',
      saveFilter: 'Filtreyi kaydet',
      filterNamePlaceholder: 'Filtre adı...',
      deleteLabel: 'Sil',
      cancel: 'Vazgeç',
      save: 'Kaydet',
      confirm: 'Onayla',
    },
    tools: {
      heading: 'Araçlar',
      activeCount: (active, total) => `${active}/${total} seçili`,
      atLeastOne: 'En az bir araç seçili kalmalıdır',
      subLabels: {
        codex: 'Yerel oturumlar',
        claude: 'Yerel projeler',
        antigravity: 'Hesap kotası',
      },
      quotaBadge: (count) => `${count} pencere`,
      tokensShort: (n) => `${n} tok`,
      checkQuotaShort: 'Sorguya hazır',
    },
    banners: {
      demoTitle: 'Demo modu',
      demoBody: 'Grafiklerde sentetik örnek veriler var. İstediğin zaman kendi yerel kullanımına geçebilirsin.',
      privacyTitle: 'Gizlilik modu aktif',
      privacyBody: 'Gerçek proje adları, özel etiketler, arama önerileri, grafikler ve CSV çıktıları sabit takma adlarla maskeleniyor.',
      partialTitle: 'Tarama kısmi veya eksik kaynaklarla tamamlandı',
      partialSkipped: (count) => `${count.toLocaleString('tr-TR')} satır atlandı`,
      goalWarn: (pct) => `Günlük yerel token hedefin %${pct} seviyesinde (abonelik kotasından ayrıdır).`,
      goalHit: (pct) => `Günlük yerel token hedefine ulaşıldı (%${pct}, abonelik kotasından ayrıdır).`,
    },
    overview: {
      title: 'Kullanım özeti',
      subtitle: (rangeLabel, tokens, deltaText) => `${rangeLabel} · ${tokens} token${deltaText ? ` · ${deltaText}` : ''}`,
      kpiTotalTokens: 'TOPLAM TOKEN',
      kpiActiveProjects: 'AKTİF PROJE',
      kpiEvents: 'KULLANIM OLAYI',
      kpiTopModel: 'EN ÇOK KULLANILAN MODEL',
      kpiEventsSub: 'benzersiz kullanım olayı',
      kpiProjectsSub: (fav) => (fav > 0 ? `${fav} favori` : 'yerel çalışma alanları'),
      kpiNoData: 'Henüz kayıt yok',
      deltaNew: 'Yeni',
      deltaNoComparison: 'Karşılaştırma yok',
      deltaVsPrev: 'önceki döneme göre',
      deltaMissingWarn: (m) => `${m} boş dilim`,
      notesToggleShow: 'İçgörüleri göster',
      notesToggleHide: 'İçgörüleri gizle',
      notePeakTitle: 'EN YOĞUN DİLİM',
      noteSpikeTitle: 'ARTIŞIN KAYNAĞI',
      noteDeltaTitle: 'DÖNEM FARKI',
      noteQuotaTitle: 'YAKLAŞAN KOTA',
      noteQuotaNone: 'Henüz sorgulanmadı',
      noteQuotaCheckHint: 'Antigravity limitlerini sorgulamak için aç',
      timelineTitle: 'Tüketim zaman çizgisi',
      timelineTabUsage: 'Tüketim',
      timelineTabCumulative: 'Kümülatif',
      timelineTabTools: 'Araçlar',
      timelineCurrent: 'MEVCUT',
      timelinePrevious: 'ÖNCEKİ',
      timelineDiff: 'FARK',
      timelineGapHint: 'Boşluklar kayıt olmayan zaman dilimlerini gösterir (ölçülmüş 0’dan ayrıdır).',
      timelineCumulativeNote: 'Seçili aralıktaki mevcut kayıtlara göre birikimli toplam.',
      timelineClickHint: 'Ayrıntılı kayıtları görmek için grafikteki herhangi bir dilime tıklayın.',
      donutTitle: 'Dağılım',
      donutSubtitle: 'Seçili aralıktaki token payları',
      donutTabTool: 'Araç',
      donutTabModel: 'Model',
      donutTabProject: 'Proje',
      donutOther: 'Diğer',
      donutExpandOther: 'Kalanları aç',
      donutCollapseOther: 'Diğer’i kapat',
      donutEmpty: 'Bu aralıkta token kaydı yok.',
      topProjectsTitle: 'Proje sıralaması',
      allProjects: 'Tüm projeler',
      spikeCardTitle: 'Artışın kaynağını bul',
      spikeCardSubtitle: 'Önceki eşit uzunluktaki dönemle karşılaştırma',
      spikeTopProject: 'En çok artan proje',
      spikeTopModel: 'En çok artan model',
      spikeHiddenAll: 'Tümü seçiminde dönem karşılaştırması gizlenir.',
      spikeNoChange: 'İki dönem arasında belirgin fark bulunamadı.',
      heatmapTitle: 'Gün × saat yoğunluğu',
      heatmapSubtitle: 'Yerel saatle yoğun zamanlar — ilgili saatin kayıtları için hücreye tıklayın',
      heatmapLow: 'Sakin',
      heatmapHigh: 'Yoğun',
      componentsTitle: 'Girdi / çıktı / önbellek',
      componentsSubtitle: 'Ölçülen ve çakışmayan token bileşenleri',
      compInput: 'Girdi',
      compOutput: 'Çıktı',
      compCacheRead: 'Önbellek okuma',
      compCacheWrite: 'Önbellek yazma',
      compReasoning: 'Düşünme (çıktı içinde)',
      compCodexCacheNote: (pct, tokens) => `Codex önbellek okumaları (${tokens}) girdi toplamına dahildir (%${pct} isabet oranı).`,
      compClaudeCacheNote: (tokens) => `Claude önbellek okuma/yazma (${tokens}) temel girdiye ek olarak ölçülür.`,
      compMissingNote: (count) => `${count} olayda bileşen detayı olmadan yalnızca toplam bildirildi.`,
      compEmpty: 'Bu aralıkta bileşen ayrımı yok.',
      antigravityFocusTitle: 'Antigravity kota görünümü',
      antigravityFocusNote: 'Yalnızca Antigravity seçili olduğu için token grafikleri gizlendi. Token kayıtlarını da görmek için yukarıdan Codex veya Claude seçin.',
      tokensUnit: 'token',
      eventsUnit: 'olay',
    },
    quota: {
      heading: 'Kalan kota',
      subLabel: 'Hesap limiti göstergesi',
      dialCaption: 'KALAN KOTA',
      dialSubCaption: 'pencere yüzdesi',
      subtitleSample: 'Sentetik demo yüzdeleri ve geçmişi.',
      subtitleIdle: 'İsteğe bağlı agy CLI sorgusu (Google’a bağlanabilir).',
      subtitleOk: 'Yerel agy CLI oturumunuzdan son ölçüm.',
      subtitleError: 'Sorgu başarısız — varsa son doğrulanmış ölçüm korunuyor.',
      subtitleStale: 'Son başarılı ölçüm gösteriliyor (yenileme başarısız).',
      checkButton: 'Kotayı sorgula',
      firstCheckButton: 'İlk ölçümü al',
      checkingButton: 'Sorgulanıyor...',
      refreshButton: 'Kotayı yenile',
      window5h: '5 saatlik pencere',
      windowWeek: 'Haftalık pencere',
      short5h: '5s',
      shortWeek: 'Haftalık',
      remaining: 'kaldı',
      resets: 'Yenilenme',
      resetsIn: (rel) => `${rel} sonra yenilenir`,
      checkedAt: 'Sorgu saati',
      expiredBadge: 'Yenilenme geçti',
      staleBadge: 'Eski veri',
      emptyPrompt: 'Gemini ve Claude/GPT model gruplarının 5 saatlik ve haftalık kalan limitlerini görmek için ilk ölçümü alın.',
      historyTitle: 'Antigravity kota geçmişi',
      historySubtitle: 'Seçilen aralıktaki gerçek ölçümler (noktalı çizgiler kota yenilenmesini işaretler)',
      historyEmptyZero: 'Henüz kota ölçümü yok. Yerel geçmişi başlatmak için "İlk ölçümü al" düğmesine basın.',
      historyEmptyOne: 'Tek ölçüm kaydedildi. Geçmiş grafiği için bir ölçüm daha gerekli.',
      historyResetLegend: 'Kota yenilenmesi',
      historyAccountWarning: 'Uyarı: agy CLI güvenilir hesap kimliği sağlamaz. Farklı bir hesaba geçtiyseniz geçmişi aşağıdan temizleyin.',
      clearQuotaHistory: 'Kota geçmişini temizle',
      clearQuotaConfirm: 'Yalnızca Tokenlark’ın kaydettiği Antigravity kota ölçümleri silinsin mi?',
      codexQuotaTitle: 'Codex hız limiti pencereleri',
      codexQuotaMissing: 'Taranan Codex kayıtlarında kota bilgisi yok. Token sayısından abonelik yüzdesi üretilmez.',
      codexQuotaSubtitle: 'Yerel Codex kayıtlarından doğrudan okunan doğrulanmış limit alanları',
    },
    projects: {
      title: 'Projeler',
      searchPlaceholder: 'Proje ara...',
      empty: 'Eşleşen proje bulunamadı.',
      selectHint: 'Model dağılımı, zaman çizgisi ve kayıtlar için bir proje seçin.',
      totalTokens: 'seçili aralıktaki token',
      eventsCount: (n) => `${n} kullanım olayı`,
      modelsUsed: 'Bu projedeki modeller',
      viewRecords: 'Filtreli kayıtları aç',
      renameButton: 'Görünen ad ver',
      renamePlaceholder: 'Yerel proje etiketi...',
      renameReset: 'Klasör adına dön',
      renamePrivacyDisabled: 'Yerel etiket düzenlemek için Gizlilik modunu kapatın.',
      favoriteAdd: 'Favoriye ekle',
      favoriteRemove: 'Favoriden çıkar',
      favoritesOnly: 'Favoriler',
      allProjectsTab: 'Tümü',
      noTokenTools: 'Proje bazlı token dağılımını görmek için üstten Codex veya Claude seçin.',
    },
    records: {
      title: 'Kayıtlar',
      viewEvents: 'Olaylar',
      viewSummary: 'Özet',
      summaryLine: (count, tokens, view) =>
        `${count.toLocaleString('tr-TR')} ${view === 'events' ? 'olay' : 'özet satır'} · ${tokens} token`,
      colTime: 'Saat',
      colDate: 'Tarih',
      colSource: 'Araç',
      colProject: 'Proje',
      colModel: 'Model',
      colInput: 'Girdi',
      colOutput: 'Çıktı',
      colCache: 'Önbellek',
      colTokens: 'Toplam',
      colEvents: 'Olay',
      allSources: 'Tüm araçlar',
      allProjects: 'Tüm projeler',
      allModels: 'Tüm modeller',
      searchPlaceholder: 'Proje, model, araç ara...',
      pageSizeLabel: 'Satır',
      pageInfo: (p, total) => `Sayfa ${p} / ${total}`,
      prevPage: 'Önceki',
      nextPage: 'Sonraki',
      bucketFilterChip: (from, to) => `Dilim: ${from} – ${to}`,
      heatmapFilterChip: (day, hour) => `${day} · ${String(hour).padStart(2, '0')}:00`,
      savedFiltersHeading: 'Kayıtlı filtreler',
      noSavedFilters: 'Tek tıkla geri dönmek için aktif proje + araç + aralık seçimini kaydedin.',
      noMatches: 'Seçilen filtrelerle eşleşen kayıt yok.',
      unknownCell: '—',
      eventScopeNote: 'Her satır tekilleştirilmiş bir kullanım olayını gösterir (sohbet mesajı sayısı değildir).',
    },
    share: {
      title: 'Paylaşılabilir haftalık rapor',
      subtitle: 'Yerel olarak 1080×1350 PNG üretilir. Proje adları, dosya yolları ve hesap verileri gizlidir.',
      downloadPng: 'PNG indir',
      privacyNote: 'Paylaşım güvenli: yalnızca toplamlar, 7 günlük ritim ve araç dağılımı yer alır.',
      sampleWatermark: 'SAMPLE DATA',
      cardTitle: 'Haftalık AI Token Raporu',
      cardPeriod: 'Dönem',
      cardTotal: 'Toplam token',
      cardTopTool: 'Önde gelen araç',
      cardEvents: 'Kullanım olayı',
      cardDailyBars: '7 günlük ritim',
      close: 'Kapat',
    },
    settings: {
      title: 'Ayarlar',
      lookHeading: 'Çalışma alanı tercihleri',
      languageLabel: 'Arayüz dili',
      languageHint: 'Türkçe ve İngilizce arasında anında geçiş yapın.',
      narrowLabel: 'Dar kenar çubuğu',
      narrowHint: 'Yalnızca simgeler. Ctrl+B / ⌘B ile de açılıp kapanır.',
      animationsLabel: 'Hareket ve ibre geçişi',
      animationsHint: 'Daha sakin bir görünüm için animasyonları kapatın.',
      privacyLabel: 'Gizlilik modu',
      privacyHint: 'Proje adlarını, özel etiketleri, açıklamaları ve CSV çıktılarını sabit takma adlara çevirir.',
      goalHeading: 'Yerel günlük token hedefi',
      goalEnableLabel: 'Günlük token hedefini aç',
      goalEnableHint: 'Yalnızca kişisel bütçe takibidir — hesap abonelik kotasıyla karıştırılmaz.',
      goalTargetLabel: 'Günlük hedef (token)',
      goalProgress: (today, target, pct) => `Bugün: ${today} / ${target} token (%${pct})`,
      historyHeading: 'Yerel geçmiş ve saklama',
      retentionLabel: 'Tokenlark yerel geçmişini sakla',
      retentionHint: 'Yalnızca Tokenlark’ın kendi kopyasını etkiler. Orijinal loglardaki daha eski kayıtlar Tümü için yine okunabilir.',
      retentionOptions: {
        '30d': '30 gün',
        '90d': '90 gün',
        '365d': '365 gün',
        forever: 'Süresiz',
        off: 'Kaydetme',
      },
      coverageEarliest: 'Erişilebilen en eski kayıt',
      coveragePersisted: 'Tokenlark geçmişindeki olay sayısı',
      clearHistoryLabel: 'Tokenlark geçmişini sil',
      clearHistoryHint: 'Yalnızca uygulamanın kendi yerel geçmiş dosyasını temizler. ~/.codex ve ~/.claude loglarına dokunmaz.',
      clearHistoryBtn: 'Geçmişi sil...',
      clearConfirmTitle: 'Geçmişi silmeyi onayla',
      clearConfirmBody: 'Yalnızca Tokenlark’ın kaydettiği kullanım ve kota geçmişi silinir. Orijinal Codex ve Claude dosyalarınız korunur.',
      healthHeading: 'Veri sağlığı ve tanılama',
      healthLastScan: 'Son başarılı tarama',
      healthFiles: 'Okunan dosya',
      healthSkipped: 'Atlanan bozuk satır',
      healthCoverage: 'Kayıt bulunan zaman dilimi',
      healthRescan: 'Yeniden tara',
      healthNoIssues: 'Taranan tüm yerel kayıt dosyaları sorunsuz okundu.',
      sourceInfoHeading: 'Mod ve uç nokta',
      endpointLabel: 'Aktif rapor uç noktası',
      endpointHint: 'Yalnızca 127.0.0.1 üzerinde çalışır; bulut, CDN veya telemetri içermez.',
      notScannedYet: 'Henüz taranmadı',
    },
    states: {
      loadingTitle: 'Kullanım verileri taranıyor',
      loadingBody: 'Yerel kullanım kayıtları okunuyor ve zaman dilimleri hesaplanıyor...',
      emptyTitle: 'Bu aralıkta kullanım kaydı yok',
      emptyLocalBody: 'Seçilen araçlar ve zaman aralığı için tekilleştirilmiş kullanım olayı bulunamadı.',
      emptySelectedBody: 'Seçili araçlara ait kayıt yok.',
      errorTitle: 'Rapor alınamadı',
      errorNetwork: 'Yerel Tokenlark sunucusuna ulaşılamadı. Çalıştığını kontrol edip tekrar deneyin.',
      errorHttp: (status) => `Yerel API beklenmeyen yanıt döndürdü (HTTP ${status}).`,
      errorInvalid: 'Sunucu yanıtı beklenen Tokenlark 0.4 veri sözleşmesiyle eşleşmedi.',
    },
    statusLabels: {
      ok: 'Hazır',
      missing: 'Bulunamadı',
      partial: 'Kısmi',
      error: 'Hata',
    },
    sidebar: {
      liveLabel: 'YEREL',
      sampleLabel: 'DEMO',
      privacyLabel: 'GİZLİ',
      goalLabel: 'GÜNLÜK HEDEF',
      scanLabel: 'SON TARAMA',
      sourcesOk: (ok, total) => `${ok}/${total} kaynak hazır`,
      notLoaded: 'Bekleniyor',
    },
    weekdaysShort: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
  },
}

export function getLocale(lang: Lang): string {
  return lang === 'tr' ? 'tr-TR' : 'en-US'
}

export function formatTokens(n: number, lang: Lang): string {
  return Math.round(n).toLocaleString(getLocale(lang))
}

export function formatTokensCompact(n: number, lang: Lang): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs === 0) return '0'
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000
    return `${sign}${val >= 10 ? val.toFixed(0) : val.toFixed(1)}M`
  }
  if (abs >= 1_000) {
    const val = abs / 1_000
    return `${sign}${val >= 100 ? val.toFixed(0) : val.toFixed(1)}K`
  }
  return `${sign}${formatTokens(abs, lang)}`
}

export function formatBucketTick(iso: string, granularity: Granularity, lang: Lang): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return iso
  const loc = getLocale(lang)
  if (granularity === '5m' || granularity === '1h') {
    return new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
  }
  if (granularity === '1mo') {
    return new Intl.DateTimeFormat(loc, { month: 'short', year: '2-digit' }).format(d)
  }
  return new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(d)
}

export function formatBucketSpan(startIso: string, endIso: string, granularity: Granularity, lang: Lang): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime())) return startIso
  const loc = getLocale(lang)
  if (granularity === '5m' || granularity === '1h') {
    const day = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(s)
    const t1 = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false }).format(s)
    const t2 = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false }).format(e)
    return `${day} · ${t1}–${t2}`
  }
  const d1 = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(s)
  const d2 = new Intl.DateTimeFormat(loc, { month: 'short', day: 'numeric' }).format(new Date(e.getTime() - 1000))
  return d1 === d2 ? d1 : `${d1} – ${d2}`
}

export function formatLocalDateTime(iso: string, lang: Lang): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return iso
  return new Intl.DateTimeFormat(getLocale(lang), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

export function formatLocalTimeOnly(iso: string, lang: Lang): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return '--:--'
  return new Intl.DateTimeFormat(getLocale(lang), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

export function formatLocalDayShort(isoOrDate: string, lang: Lang): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)
    ? new Date(Number(isoOrDate.slice(0, 4)), Number(isoOrDate.slice(5, 7)) - 1, Number(isoOrDate.slice(8, 10)))
    : new Date(isoOrDate)
  if (!Number.isFinite(d.getTime())) return isoOrDate
  return new Intl.DateTimeFormat(getLocale(lang), { month: 'short', day: 'numeric' }).format(d)
}

export function formatRelativeUntil(resetIso: string | null, lang: Lang, nowMs = Date.now()): string | null {
  if (!resetIso) return null
  const ms = Date.parse(resetIso)
  if (!Number.isFinite(ms)) return null
  const diff = ms - nowMs
  if (diff <= 0) return null
  const totalMin = Math.round(diff / 60_000)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (lang === 'tr') {
    if (days > 0) return `${days}g ${hours}s`
    if (hours > 0) return `${hours}s ${mins}dk`
    return `${Math.max(1, mins)}dk`
  }
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${Math.max(1, mins)}m`
}

export function sourceDisplayName(source: Source): string {
  return source === 'codex' ? 'Codex' : 'Claude'
}
