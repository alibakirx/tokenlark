import type { Report, Source } from '../contract.js';
import type { ToolId } from './themes.js';

export type Lang = 'en' | 'tr';
export type SourceStatus = Report['sources'][number]['status'];

export interface Messages {
  appName: string;
  skipToContent: string;
  nav: {
    overview: string;
    projects: string;
    records: string;
    settings: string;
    collapseSidebar: string;
    expandSidebar: string;
    mainNavLabel: string;
  };
  controls: {
    today: string;
    last7Days: string;
    dailyView: string;
    cumulativeView: string;
    refresh: string;
    refreshing: string;
    retry: string;
    clearDemoData: string;
    exportCsv: string;
    clearFilter: string;
    showAll: string;
    searchPlaceholder: string;
    rangeGroupLabel: string;
    chartViewLabel: string;
    languageLabel: string;
    toolsGroupLabel: string;
  };
  tools: {
    heading: string;
    activeCount: (active: number, total: number) => string;
    atLeastOne: string;
    subLabels: Record<ToolId, string>;
    quotaBadge: (count: number) => string;
    tokensShort: (n: string) => string;
    checkQuotaShort: string;
  };
  banners: {
    demoTitle: string;
    demoBody: string;
    partialTitle: string;
    partialSkipped: (count: number) => string;
  };
  quota: {
    heading: string;
    subtitleSample: string;
    subtitleIdle: string;
    subtitleOk: string;
    subtitleError: string;
    checkButton: string;
    checkingButton: string;
    refreshButton: string;
    window5h: string;
    windowWeek: string;
    remaining: string;
    resets: string;
    comparisonHeading: string;
    emptyPrompt: string;
  };
  states: {
    loadingTitle: string;
    loadingBody: string;
    emptyTitle: string;
    emptyLocalBody: string;
    emptySelectedBody: string;
    errorTitle: string;
    errorNetwork: string;
    errorHttp: (status: number) => string;
    errorInvalid: string;
  };
  overview: {
    title: string;
    totalTokensSubtitle: (days: 1 | 7, activeDays: number, missingDays: number) => string;
    dayFilterLabel: (day: string) => string;
    coverageHeading: string;
    activeDaysRatio: (active: number, total: number) => string;
    peakDay: (day: string, tokens: string) => string;
    noPeakDay: string;
    modelsHeading: string;
    sourceSplitHeading: string;
    sourceHealthHeading: string;
    topProjectsHeading: string;
    recordsHeading: string;
    openRecords: string;
    openProjects: string;
    tokensUnit: string;
    recordsUnit: (count: number) => string;
    lastScan: string;
    skippedLabel: string;
    noRecordsOnDay: string;
    missingDaysPrefix: string;
    allDaysHaveRecords: string;
    noModels: string;
    noProjects: string;
    noRowsForFilter: string;
    antigravityOnlyNote: string;
  };
  projects: {
    title: string;
    searchPlaceholder: string;
    empty: string;
    selectHint: string;
    totalTokens: string;
    rowsCount: (n: number) => string;
    activeDays: (active: number, total: number) => string;
    modelsUsed: string;
    recentRows: string;
    noTokenTools: string;
  };
  records: {
    title: string;
    summary: (rows: number, tokens: string) => string;
    colDate: string;
    colSource: string;
    colProject: string;
    colModel: string;
    colTokens: string;
    allSources: string;
  };
  settings: {
    title: string;
    lookHeading: string;
    languageLabel: string;
    languageHint: string;
    narrowLabel: string;
    narrowHint: string;
    animationsLabel: string;
    animationsHint: string;
    sourceInfoHeading: string;
    endpointLabel: string;
    endpointHint: string;
    lastScanLabel: string;
    lastScanHint: string;
    notScannedYet: string;
  };
  statusLabels: Record<SourceStatus, string>;
  sidebar: {
    lastScanShort: string;
    sourcesOk: (ok: number, total: number) => string;
    skippedShort: (count: number) => string;
    notLoaded: string;
    liveLabel: string;
    sampleLabel: string;
  };
  chart: {
    dailyAria: string;
    cumulativeAria: string;
    multiLineAria: string;
    donutAria: string;
    total: string;
    cumulative: string;
    dayTotal: string;
    noRecords: string;
  };
}

export const MESSAGES: Record<Lang, Messages> = {
  en: {
    appName: 'Tokenlark',
    skipToContent: 'Skip to main content',
    nav: {
      overview: 'Overview',
      projects: 'Projects',
      records: 'Records',
      settings: 'Settings',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      mainNavLabel: 'Main navigation',
    },
    controls: {
      today: 'Today',
      last7Days: 'Last 7 Days',
      dailyView: 'Daily',
      cumulativeView: 'Cumulative',
      refresh: 'Refresh',
      refreshing: 'Refreshing...',
      retry: 'Retry',
      clearDemoData: 'Clear demo data',
      exportCsv: 'Export CSV',
      clearFilter: 'Clear filter',
      showAll: 'Show all',
      searchPlaceholder: 'Search project, model, source, or date',
      rangeGroupLabel: 'Date range',
      chartViewLabel: 'Chart mode',
      languageLabel: 'Language selector',
      toolsGroupLabel: 'Visible tools',
    },
    tools: {
      heading: 'Active tools',
      activeCount: (active, total) => `${active}/${total} shown`,
      atLeastOne: 'Keep at least one tool selected',
      subLabels: {
        codex: 'Local JSONL logs',
        claude: 'Local project logs',
        antigravity: 'Live quota rings',
      },
      quotaBadge: (count) => `${count} limits`,
      tokensShort: (n) => `${n} tokens`,
      checkQuotaShort: 'Ready to check',
    },
    banners: {
      demoTitle: 'Exploring with sample demo data',
      demoBody: 'Preview all Codex, Claude, and Antigravity charts first. Clear it in one click to switch to your real local usage.',
      partialTitle: 'Source scan completed with partial or missing data',
      partialSkipped: (count) => `${count.toLocaleString('en-US')} skipped`,
    },
    quota: {
      heading: 'Antigravity · Remaining quota',
      subtitleSample: 'Sample percentages shown while previewing demo data.',
      subtitleIdle: 'Optional agy CLI check may contact Google when requested.',
      subtitleOk: 'Live remaining percentages from your local agy CLI session.',
      subtitleError: 'Unavailable. Check your agy CLI installation and login.',
      checkButton: 'Check quota',
      checkingButton: 'Checking...',
      refreshButton: 'Refresh quota',
      window5h: '5-hour window',
      windowWeek: 'Weekly window',
      remaining: 'left',
      resets: 'Resets',
      comparisonHeading: 'Window comparison',
      emptyPrompt: 'Press "Check quota" to load live 5-hour and weekly remaining gauges for Gemini, Claude, and GPT model pools.',
    },
    states: {
      loadingTitle: 'Loading usage report',
      loadingBody: 'Fetching local calendar day records and source statuses...',
      emptyTitle: 'No usage records in this window',
      emptyLocalBody: 'No session records were found for your selected local tools in this date range.',
      emptySelectedBody: 'No records exist for the currently selected token sources.',
      errorTitle: 'Could not load report',
      errorNetwork: 'Unable to reach the local server. Check that Tokenlark is running and try again.',
      errorHttp: (status) => `The API returned an unexpected response (HTTP ${status}).`,
      errorInvalid: 'The report payload did not match the expected contract.',
    },
    overview: {
      title: 'Usage Overview',
      totalTokensSubtitle: (days, activeDays, missingDays) => {
        if (days === 1) {
          return activeDays > 0 ? 'total tokens today' : 'no records today';
        }
        return missingDays > 0
          ? `last 7 local days · records on ${activeDays}/7 days, ${missingDays} missing`
          : `last 7 local days · records on all 7/7 days`;
      },
      dayFilterLabel: (day) => `Day: ${day}`,
      coverageHeading: 'Daily coverage',
      activeDaysRatio: (active, total) => `${active}/${total}`,
      peakDay: (day, tokens) => `Peak day: ${day} · ${tokens} tokens`,
      noPeakDay: 'No recorded days yet',
      modelsHeading: 'Model breakdown',
      sourceSplitHeading: 'Source split',
      sourceHealthHeading: 'Source status',
      topProjectsHeading: 'Projects',
      recordsHeading: 'Grouped records',
      openRecords: 'All records',
      openProjects: 'All projects',
      tokensUnit: 'tokens',
      recordsUnit: (count) => (count === 1 ? '1 row' : `${count} rows`),
      lastScan: 'Last scan',
      skippedLabel: 'Skipped',
      noRecordsOnDay: 'No records on this day',
      missingDaysPrefix: 'Days without records:',
      allDaysHaveRecords: 'All local days in this range have recorded usage.',
      noModels: 'No model usage recorded.',
      noProjects: 'No project usage recorded.',
      noRowsForFilter: 'No records match the active filter.',
      antigravityOnlyNote: 'Enable Codex or Claude above to view local token logs alongside Antigravity quota gauges.',
    },
    projects: {
      title: 'Projects',
      searchPlaceholder: 'Search project alias',
      empty: 'No matching projects.',
      selectHint: 'Select a project on the left to inspect details.',
      totalTokens: 'total tokens in selected range',
      rowsCount: (n) => `${n} grouped ${n === 1 ? 'row' : 'rows'}`,
      activeDays: (active, total) => `Active on ${active}/${total} days`,
      modelsUsed: 'Models used',
      recentRows: 'Project records',
      noTokenTools: 'Select Codex or Claude in the tool bar to inspect project token breakdowns.',
    },
    records: {
      title: 'Records',
      summary: (rows, tokens) => `${rows} ${rows === 1 ? 'row' : 'rows'} · ${tokens} tokens`,
      colDate: 'Date',
      colSource: 'Source',
      colProject: 'Project',
      colModel: 'Model',
      colTokens: 'Tokens',
      allSources: 'Selected',
    },
    settings: {
      title: 'Settings',
      lookHeading: 'Interface preferences',
      languageLabel: 'Interface language',
      languageHint: 'Switch immediately between English and Turkish copy.',
      narrowLabel: 'Narrow sidebar',
      narrowHint: 'Icons only. Ctrl+B / ⌘B toggles the same.',
      animationsLabel: 'Animations',
      animationsHint: 'Turn off for a calm, motion-free dashboard.',
      sourceInfoHeading: 'Endpoint and scan details',
      endpointLabel: 'Report endpoint',
      endpointHint: 'Fetched from localhost only; zero external CDNs or telemetry.',
      lastScanLabel: 'Last scan time',
      lastScanHint: 'Formatted in your local timezone.',
      notScannedYet: 'No report fetched yet',
    },
    statusLabels: {
      ok: 'OK',
      missing: 'Missing',
      partial: 'Partial',
      error: 'Error',
    },
    sidebar: {
      lastScanShort: 'Last scan',
      sourcesOk: (ok, total) => `${ok}/${total} sources ok`,
      skippedShort: (count) => `${count} skipped`,
      notLoaded: 'Pending',
      liveLabel: 'LOCAL',
      sampleLabel: 'SAMPLE',
    },
    chart: {
      dailyAria: 'Tokens by local calendar day',
      cumulativeAria: 'Cumulative tokens chart',
      multiLineAria: 'Cumulative token curves by tool',
      donutAria: 'Token share by source',
      total: 'Total',
      cumulative: 'Cumulative',
      dayTotal: 'Day',
      noRecords: 'No records',
    },
  },
  tr: {
    appName: 'Tokenlark',
    skipToContent: 'Ana içeriğe geç',
    nav: {
      overview: 'Genel Bakış',
      projects: 'Projeler',
      records: 'Kayıtlar',
      settings: 'Ayarlar',
      collapseSidebar: 'Kenar çubuğunu daralt',
      expandSidebar: 'Kenar çubuğunu genişlet',
      mainNavLabel: 'Ana gezinme',
    },
    controls: {
      today: 'Bugün',
      last7Days: 'Son 7 Gün',
      dailyView: 'Günlük',
      cumulativeView: 'Kümülatif',
      refresh: 'Yenile',
      refreshing: 'Yenileniyor...',
      retry: 'Tekrar dene',
      clearDemoData: 'Demo verilerini temizle',
      exportCsv: 'CSV indir',
      clearFilter: 'Filtreyi temizle',
      showAll: 'Tümünü göster',
      searchPlaceholder: 'Proje, model, kaynak veya tarih ara',
      rangeGroupLabel: 'Tarih aralığı',
      chartViewLabel: 'Grafik modu',
      languageLabel: 'Dil seçimi',
      toolsGroupLabel: 'Görünür araçlar',
    },
    tools: {
      heading: 'Aktif araçlar',
      activeCount: (active, total) => `${active}/${total} seçili`,
      atLeastOne: 'En az bir araç seçili kalmalıdır',
      subLabels: {
        codex: 'Yerel JSONL kayıtları',
        claude: 'Yerel proje kayıtları',
        antigravity: 'Canlı kota halkaları',
      },
      quotaBadge: (count) => `${count} limit`,
      tokensShort: (n) => `${n} token`,
      checkQuotaShort: 'Sorgulamaya hazır',
    },
    banners: {
      demoTitle: 'Örnek demo verisiyle önizleme yapıyorsunuz',
      demoBody: 'Codex, Claude ve Antigravity grafiklerini inceleyin. Tek tıkla temizleyip gerçek yerel verilerinize geçin.',
      partialTitle: 'Kaynak taraması kısmi veya eksik tamamlandı',
      partialSkipped: (count) => `${count.toLocaleString('tr-TR')} kayıt atlandı`,
    },
    quota: {
      heading: 'Antigravity · Kalan kota',
      subtitleSample: 'Demo önizlemesinde örnek kota yüzdeleri gösteriliyor.',
      subtitleIdle: 'İsteğe bağlı agy CLI sorgusu çalıştırıldığında Google’a bağlanabilir.',
      subtitleOk: 'Yerel agy CLI oturumunuzdan alınan canlı kalan kota yüzdeleri.',
      subtitleError: 'Kota alınamadı. agy CLI kurulumunu ve oturumunuzu kontrol edin.',
      checkButton: 'Kotayı sorgula',
      checkingButton: 'Sorgulanıyor...',
      refreshButton: 'Kotayı yenile',
      window5h: '5 saatlik pencere',
      windowWeek: 'Haftalık pencere',
      remaining: 'kaldı',
      resets: 'Yenilenme',
      comparisonHeading: 'Pencere karşılaştırması',
      emptyPrompt: 'Gemini, Claude ve GPT model havuzlarının canlı 5 saatlik ve haftalık kalan kota grafiklerini yüklemek için "Kotayı sorgula" düğmesine basın.',
    },
    states: {
      loadingTitle: 'Kullanım raporu yükleniyor',
      loadingBody: 'Yerel gün kayıtları ve kaynak durumları alınıyor...',
      emptyTitle: 'Bu aralıkta kullanım kaydı bulunamadı',
      emptyLocalBody: 'Seçili yerel araçlar için bu tarih aralığında oturum kaydı bulunamadı.',
      emptySelectedBody: 'Seçili token kaynaklarına ait kayıt yok.',
      errorTitle: 'Rapor alınamadı',
      errorNetwork: 'Yerel sunucuya bağlanılamadı. Tokenlark servisi çalışıyor mu kontrol edip tekrar deneyin.',
      errorHttp: (status) => `API beklenmeyen bir yanıt döndürdü (HTTP ${status}).`,
      errorInvalid: 'Sunucudan gelen rapor biçimi beklenen sözleşmeyle uyuşmuyor.',
    },
    overview: {
      title: 'Kullanım Özeti',
      totalTokensSubtitle: (days, activeDays, missingDays) => {
        if (days === 1) {
          return activeDays > 0 ? 'bugün toplam token' : 'bugün kayıt yok';
        }
        return missingDays > 0
          ? `son 7 yerel günde · ${activeDays}/7 günde kayıt var, ${missingDays} günde kayıt yok`
          : `son 7 yerel günde · 7/7 günde kayıt var`;
      },
      dayFilterLabel: (day) => `Gün: ${day}`,
      coverageHeading: 'Günlük kapsam',
      activeDaysRatio: (active, total) => `${active}/${total}`,
      peakDay: (day, tokens) => `En yoğun gün: ${day} · ${tokens} token`,
      noPeakDay: 'Kayıt bulunan gün yok',
      modelsHeading: 'Model dağılımı',
      sourceSplitHeading: 'Kaynak payı',
      sourceHealthHeading: 'Kaynak durumları',
      topProjectsHeading: 'Projeler',
      recordsHeading: 'Gruplanmış kayıtlar',
      openRecords: 'Tüm kayıtlar',
      openProjects: 'Tüm projeler',
      tokensUnit: 'token',
      recordsUnit: (count) => (count === 1 ? '1 satır' : `${count} satır`),
      lastScan: 'Son tarama',
      skippedLabel: 'Atlanan',
      noRecordsOnDay: 'Bu günde kayıt yok',
      missingDaysPrefix: 'Kayıt olmayan günler:',
      allDaysHaveRecords: 'Seçilen aralıktaki tüm yerel günlerde kayıt var.',
      noModels: 'Gösterilecek model kaydı yok.',
      noProjects: 'Gösterilecek proje kaydı yok.',
      noRowsForFilter: 'Seçilen filtreyle eşleşen kayıt yok.',
      antigravityOnlyNote: 'Antigravity kota halkalarının yanında yerel token kayıtlarını da görmek için yukarıdan Codex veya Claude seçin.',
    },
    projects: {
      title: 'Projeler',
      searchPlaceholder: 'Proje takma adı ara',
      empty: 'Eşleşen proje bulunamadı.',
      selectHint: 'Ayrıntıları görmek için soldan bir proje seçin.',
      totalTokens: 'seçilen aralıkta toplam token',
      rowsCount: (n) => `${n} gruplanmış satır`,
      activeDays: (active, total) => `${active}/${total} günde aktif`,
      modelsUsed: 'Kullanılan modeller',
      recentRows: 'Proje kayıtları',
      noTokenTools: 'Proje bazlı token dağılımını görmek için üstten Codex veya Claude seçin.',
    },
    records: {
      title: 'Kayıtlar',
      summary: (rows, tokens) => `${rows} satır · ${tokens} token`,
      colDate: 'Tarih',
      colSource: 'Kaynak',
      colProject: 'Proje',
      colModel: 'Model',
      colTokens: 'Token',
      allSources: 'Seçililer',
    },
    settings: {
      title: 'Ayarlar',
      lookHeading: 'Arayüz tercihleri',
      languageLabel: 'Arayüz dili',
      languageHint: 'İngilizce ve Türkçe metinler arasında anında geçiş yapın.',
      narrowLabel: 'Dar kenar çubuğu',
      narrowHint: 'Yalnızca simgeler. Ctrl+B / ⌘B ile de değiştirilir.',
      animationsLabel: 'Animasyonlar',
      animationsHint: 'Daha sakin bir ekran için hareketleri kapatın.',
      sourceInfoHeading: 'Bağlantı ve tarama bilgisi',
      endpointLabel: 'Rapor uç noktası',
      endpointHint: 'Yalnızca localhost üzerinden okunur; harici CDN veya telemetri yoktur.',
      lastScanLabel: 'Son tarama zamanı',
      lastScanHint: 'Yerel saat diliminize göre biçimlendirilir.',
      notScannedYet: 'Henüz veri alınmadı',
    },
    statusLabels: {
      ok: 'Tamam',
      missing: 'Bulunamadı',
      partial: 'Kısmi',
      error: 'Hata',
    },
    sidebar: {
      lastScanShort: 'Son tarama',
      sourcesOk: (ok, total) => `${ok}/${total} kaynak hazır`,
      skippedShort: (count) => `${count} atlanan`,
      notLoaded: 'Bekleniyor',
      liveLabel: 'YEREL',
      sampleLabel: 'ÖRNEK',
    },
    chart: {
      dailyAria: 'Yerel günlere göre token grafiği',
      cumulativeAria: 'Kümülatif token grafiği',
      multiLineAria: 'Araçlara göre kümülatif token eğrileri',
      donutAria: 'Kaynaklara göre token dağılımı',
      total: 'Toplam',
      cumulative: 'Kümülatif',
      dayTotal: 'Günlük',
      noRecords: 'Kayıt yok',
    },
  },
};

export function getLocale(lang: Lang): string {
  return lang === 'tr' ? 'tr-TR' : 'en-US';
}

export function formatTokens(n: number, lang: Lang): string {
  return Math.round(n).toLocaleString(getLocale(lang));
}

export function formatTokensCompact(n: number, lang: Lang): string {
  if (n === 0) return '0';
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}K`;
  }
  return formatTokens(n, lang);
}

export function parseLocalDate(isoDate: string): Date {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return new Date(NaN);
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildLocalDayWindow(days: 1 | 7, generatedAt?: string): string[] {
  const parsed = generatedAt ? new Date(generatedAt) : new Date();
  const anchor = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  const out: string[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset);
    out.push(toLocalDateKey(d));
  }
  return out;
}

export function formatLocalDayShort(isoDate: string, lang: Lang): string {
  const d = parseLocalDate(isoDate);
  if (!Number.isFinite(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat(getLocale(lang), {
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatLocalWeekday(isoDate: string, lang: Lang): string {
  const d = parseLocalDate(isoDate);
  if (!Number.isFinite(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat(getLocale(lang), {
    weekday: 'short',
  }).format(d);
}

export function formatLocalDateTime(isoTimestamp: string, lang: Lang): string {
  const d = new Date(isoTimestamp);
  if (!Number.isFinite(d.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat(getLocale(lang), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function formatLocalTimeOnly(isoTimestamp: string, lang: Lang): string {
  const d = new Date(isoTimestamp);
  if (!Number.isFinite(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat(getLocale(lang), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function sourceDisplayName(source: Source): string {
  return source === 'codex' ? 'Codex' : 'Claude';
}
