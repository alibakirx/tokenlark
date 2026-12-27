import type { Report, Source } from '../contract.js';
import type { ThemeId } from './themes.js';

export type Lang = 'tr' | 'en';
export type SourceStatus = Report['sources'][number]['status'];

export interface Messages {
  appName: string;
  skipToContent: string;
  nav: {
    overview: string;
    projects: string;
    records: string;
    settings: string;
    more: string;
    collapseSidebar: string;
    expandSidebar: string;
    mainNavLabel: string;
  };
  controls: {
    today: string;
    last7Days: string;
    local: string;
    demo: string;
    refresh: string;
    refreshing: string;
    retry: string;
    switchToLocal: string;
    switchToDemo: string;
    exportCsv: string;
    clearFilter: string;
    showAll: string;
    searchPlaceholder: string;
    rangeGroupLabel: string;
    modeGroupLabel: string;
    languageLabel: string;
  };
  banners: {
    demoBadge: string;
    demoTitle: string;
    demoBody: string;
    partialTitle: string;
    partialSkipped: (count: number) => string;
  };
  states: {
    loadingTitle: string;
    loadingBody: string;
    emptyTitle: string;
    emptyLocalBody: string;
    emptyDemoBody: string;
    errorTitle: string;
    errorNetwork: string;
    errorHttp: (status: number) => string;
    errorInvalid: string;
  };
  overview: {
    title: string;
    totalTokensSubtitle: (days: 1 | 7, activeDays: number, missingDays: number) => string;
    sourceFilterLabel: (source: string) => string;
    dayFilterLabel: (day: string) => string;
    coverageHeading: string;
    activeDaysRatio: (active: number, total: number) => string;
    peakDay: (day: string, tokens: string) => string;
    noPeakDay: string;
    cumulativeCurveLabel: string;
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
  };
  projects: {
    title: string;
    searchPlaceholder: string;
    empty: string;
    selectHint: string;
    totalTokens: string;
    rowsCount: (n: number) => string;
    activeDays: (active: number, total: number) => string;
    dailyActivity: string;
    modelsUsed: string;
    recentRows: string;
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
    colourLabel: string;
    colourHint: string;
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
  themeNames: Record<ThemeId, string>;
  sidebar: {
    lastScanShort: string;
    sourcesOk: (ok: number, total: number) => string;
    skippedShort: (count: number) => string;
    notLoaded: string;
  };
  chart: {
    dailyAria: string;
    cumulativeAria: string;
    donutAria: string;
    total: string;
    cumulative: string;
    dayTotal: string;
    noRecords: string;
    dayIndex: (n: number) => string;
  };
}

export const MESSAGES: Record<Lang, Messages> = {
  tr: {
    appName: 'Tokenlark',
    skipToContent: 'Ana içeriğe geç',
    nav: {
      overview: 'Genel Bakış',
      projects: 'Projeler',
      records: 'Kayıtlar',
      settings: 'Görünüm',
      more: 'Diğer',
      collapseSidebar: 'Kenar çubuğunu daralt',
      expandSidebar: 'Kenar çubuğunu genişlet',
      mainNavLabel: 'Ana gezinme',
    },
    controls: {
      today: 'Bugün',
      last7Days: 'Son 7 Gün',
      local: 'Yerel',
      demo: 'Demo',
      refresh: 'Yenile',
      refreshing: 'Yenileniyor...',
      retry: 'Tekrar dene',
      switchToLocal: 'Yerel veriye dön',
      switchToDemo: 'Demo verisini incele',
      exportCsv: 'CSV indir',
      clearFilter: 'Filtreyi temizle',
      showAll: 'Tümünü göster',
      searchPlaceholder: 'Proje, model, kaynak veya tarih ara',
      rangeGroupLabel: 'Tarih aralığı',
      modeGroupLabel: 'Veri modu',
      languageLabel: 'Dil seçimi',
    },
    banners: {
      demoBadge: 'DEMO MODU',
      demoTitle: 'Sentetik demo verisi görüntüleniyor',
      demoBody: 'Bu ekrandaki token sayıları yalnızca örnek amaçlı üretilmiştir; yerel kullanımınızı yansıtmaz.',
      partialTitle: 'Kaynak taraması kısmi veya eksik tamamlandı',
      partialSkipped: (count) => `${count.toLocaleString('tr-TR')} kayıt atlandı`,
    },
    states: {
      loadingTitle: 'Kullanım raporu yükleniyor',
      loadingBody: 'Yerel gün kayıtları ve kaynak durumları alınıyor...',
      emptyTitle: 'Bu aralıkta kullanım kaydı bulunamadı',
      emptyLocalBody: 'Seçilen yerel takvim günleri için Codex veya Claude oturum kaydı yok.',
      emptyDemoBody: 'Demo raporu boş döndü. Yenilemeyi deneyebilirsiniz.',
      errorTitle: 'Rapor alınamadı',
      errorNetwork: 'Sunucuya bağlanılamadı. Backend servisi çalışıyor mu kontrol edip tekrar deneyin.',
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
      sourceFilterLabel: (source) => `Kaynak: ${source}`,
      dayFilterLabel: (day) => `Gün: ${day}`,
      coverageHeading: 'Günlük kapsam',
      activeDaysRatio: (active, total) => `${active}/${total}`,
      peakDay: (day, tokens) => `En yoğun gün: ${day} · ${tokens} token`,
      noPeakDay: 'Kayıt bulunan gün yok',
      cumulativeCurveLabel: 'Kümülatif token akışı',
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
    },
    projects: {
      title: 'Projeler',
      searchPlaceholder: 'Proje takma adı ara',
      empty: 'Eşleşen proje bulunamadı.',
      selectHint: 'Ayrıntıları görmek için soldan bir proje seçin.',
      totalTokens: 'seçilen aralıkta toplam token',
      rowsCount: (n) => `${n} gruplanmış satır`,
      activeDays: (active, total) => `${active}/${total} günde aktif`,
      dailyActivity: 'Günlük token dağılımı',
      modelsUsed: 'Kullanılan modeller',
      recentRows: 'Proje kayıtları',
    },
    records: {
      title: 'Kayıtlar',
      summary: (rows, tokens) => `${rows} satır · ${tokens} token`,
      colDate: 'Tarih',
      colSource: 'Kaynak',
      colProject: 'Proje',
      colModel: 'Model',
      colTokens: 'Token',
      allSources: 'Tümü',
    },
    settings: {
      title: 'Görünüm',
      lookHeading: 'Tema ve düzen',
      colourLabel: 'Renk teması',
      colourHint: 'Vurgu kartı, çubuklar ve aktif işaretler için dashboard-v66 paleti.',
      languageLabel: 'Arayüz dili',
      languageHint: 'Türkçe ve İngilizce metinler arasında anında geçiş yapın.',
      narrowLabel: 'Dar kenar çubuğu',
      narrowHint: 'Yalnızca simgeler. Ctrl+B / ⌘B ile de değiştirilir.',
      animationsLabel: 'Animasyonlar',
      animationsHint: 'Daha sakin bir ekran için hareketleri kapatın.',
      sourceInfoHeading: 'Bağlantı ve tarama bilgisi',
      endpointLabel: 'Rapor uç noktası',
      endpointHint: 'Aynı origin üzerinden okunur; harici servis veya CDN kullanılmaz.',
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
    themeNames: {
      marigold: 'Marigold',
      emerald: 'Emerald',
      brick: 'Brick',
      plum: 'Plum',
    },
    sidebar: {
      lastScanShort: 'Son tarama',
      sourcesOk: (ok, total) => `${ok}/${total} kaynak hazır`,
      skippedShort: (count) => `${count} atlanan`,
      notLoaded: 'Bekleniyor',
    },
    chart: {
      dailyAria: 'Yerel günlere göre token grafiği',
      cumulativeAria: 'Kümülatif token grafiği',
      donutAria: 'Kaynaklara göre token dağılımı',
      total: 'Toplam',
      cumulative: 'Kümülatif',
      dayTotal: 'Günlük',
      noRecords: 'Kayıt yok',
      dayIndex: (n) => `${n}. gün`,
    },
  },
  en: {
    appName: 'Tokenlark',
    skipToContent: 'Skip to main content',
    nav: {
      overview: 'Overview',
      projects: 'Projects',
      records: 'Records',
      settings: 'Appearance',
      more: 'More',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      mainNavLabel: 'Main navigation',
    },
    controls: {
      today: 'Today',
      last7Days: 'Last 7 Days',
      local: 'Local',
      demo: 'Demo',
      refresh: 'Refresh',
      refreshing: 'Refreshing...',
      retry: 'Retry',
      switchToLocal: 'Switch to Local',
      switchToDemo: 'Inspect Demo data',
      exportCsv: 'Export CSV',
      clearFilter: 'Clear filter',
      showAll: 'Show all',
      searchPlaceholder: 'Search project, model, source, or date',
      rangeGroupLabel: 'Date range',
      modeGroupLabel: 'Data mode',
      languageLabel: 'Language selector',
    },
    banners: {
      demoBadge: 'DEMO MODE',
      demoTitle: 'Showing synthetic demo data',
      demoBody: 'Token counts shown here are synthetically generated and do not reflect your local usage.',
      partialTitle: 'Source scan completed with partial or missing data',
      partialSkipped: (count) => `${count.toLocaleString('en-US')} skipped`,
    },
    states: {
      loadingTitle: 'Loading usage report',
      loadingBody: 'Fetching local calendar day records and source statuses...',
      emptyTitle: 'No usage records in this window',
      emptyLocalBody: 'No Codex or Claude session records were found for the selected local calendar days.',
      emptyDemoBody: 'The demo report returned no rows. Try refreshing.',
      errorTitle: 'Could not load report',
      errorNetwork: 'Unable to reach the local server. Check that the backend is running and try again.',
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
      sourceFilterLabel: (source) => `Source: ${source}`,
      dayFilterLabel: (day) => `Day: ${day}`,
      coverageHeading: 'Daily coverage',
      activeDaysRatio: (active, total) => `${active}/${total}`,
      peakDay: (day, tokens) => `Peak day: ${day} · ${tokens} tokens`,
      noPeakDay: 'No recorded days yet',
      cumulativeCurveLabel: 'Cumulative tokens',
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
    },
    projects: {
      title: 'Projects',
      searchPlaceholder: 'Search project alias',
      empty: 'No matching projects.',
      selectHint: 'Select a project on the left to inspect details.',
      totalTokens: 'total tokens in selected range',
      rowsCount: (n) => `${n} grouped ${n === 1 ? 'row' : 'rows'}`,
      activeDays: (active, total) => `Active on ${active}/${total} days`,
      dailyActivity: 'Daily token breakdown',
      modelsUsed: 'Models used',
      recentRows: 'Project records',
    },
    records: {
      title: 'Records',
      summary: (rows, tokens) => `${rows} ${rows === 1 ? 'row' : 'rows'} · ${tokens} tokens`,
      colDate: 'Date',
      colSource: 'Source',
      colProject: 'Project',
      colModel: 'Model',
      colTokens: 'Tokens',
      allSources: 'All',
    },
    settings: {
      title: 'Appearance',
      lookHeading: 'Theme and layout',
      colourLabel: 'Color theme',
      colourHint: 'Curated dashboard-v66 palette for accent card, bars, and highlights.',
      languageLabel: 'Interface language',
      languageHint: 'Switch immediately between Turkish and English copy.',
      narrowLabel: 'Narrow sidebar',
      narrowHint: 'Icons only. Ctrl+B / ⌘B toggles the same.',
      animationsLabel: 'Animations',
      animationsHint: 'Turn off for a calm, motion-free dashboard.',
      sourceInfoHeading: 'Endpoint and scan details',
      endpointLabel: 'Report endpoint',
      endpointHint: 'Fetched from the same origin; zero external CDNs or telemetry.',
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
    themeNames: {
      marigold: 'Marigold',
      emerald: 'Emerald',
      brick: 'Brick',
      plum: 'Plum',
    },
    sidebar: {
      lastScanShort: 'Last scan',
      sourcesOk: (ok, total) => `${ok}/${total} sources ok`,
      skippedShort: (count) => `${count} skipped`,
      notLoaded: 'Pending',
    },
    chart: {
      dailyAria: 'Tokens by local calendar day',
      cumulativeAria: 'Cumulative tokens chart',
      donutAria: 'Token share by source',
      total: 'Total',
      cumulative: 'Cumulative',
      dayTotal: 'Day',
      noRecords: 'No records',
      dayIndex: (n) => `Day ${n}`,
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

/** Parse YYYY-MM-DD strictly as a local calendar date (never UTC midnight). */
export function parseLocalDate(isoDate: string): Date {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return new Date(NaN);
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  return new Date(y, m - 1, d);
}

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Build the ordered local calendar day keys (YYYY-MM-DD) for days=1 or days=7 ending on anchor. */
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
