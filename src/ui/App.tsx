import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Report, Source } from '../contract.js';
import {
  CumulativeMultiLineChart,
  CumulativePaceChart,
  DailyUsageChart,
  SourceDonutChart,
  SparkBars,
  type DailyPoint,
} from './charts.js';
import {
  buildLocalDayWindow,
  formatLocalDateTime,
  formatLocalDayShort,
  formatLocalTimeOnly,
  formatTokens,
  formatTokensCompact,
  MESSAGES,
  type Lang,
} from './i18n.js';
import { Quota } from './Quota.js';
import { ALL_TOOLS, SOURCE_COLORS, SOURCE_LABELS, TOOL_COLORS, TOOL_LABELS, type ToolId } from './themes.js';

type PageId = 'overview' | 'projects' | 'records' | 'settings';
type ChartView = 'daily' | 'cumulative';
type SortKey = 'date' | 'source' | 'project' | 'model' | 'tokens';
type SortDir = 'asc' | 'desc';

interface UiPrefs {
  lang: Lang;
  narrow: boolean;
  animations: boolean;
  selectedTools: Record<ToolId, boolean>;
}

const PREFS_KEY = 'tokenlark_ui_prefs_v2';
const DEMO_CLEARED_KEY = 'tokenlark_demo_cleared_v1';

const ICONS = {
  overview: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  projects: 'M3.5 7.5h6l2 2.5h9v10h-17z',
  records: 'M4 6h16M4 12h16M4 18h10',
  settings:
    'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
  refresh: 'M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5',
  sidebar: 'M4 5h16v14H4zM9 5v14',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.3 15.3 20 20',
  download: 'M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  trash: 'M5 7h14M9 7V5h6v2m-8 0 1 12h8l1-12',
  alert:
    'M12 9v4m0 3.5h.01M10.3 4.6 2.8 18a1.8 1.8 0 0 0 1.6 2.7h15.2a1.8 1.8 0 0 0 1.6-2.7L13.7 4.6a1.9 1.9 0 0 0-3.4 0Z',
  codex: 'm8 9-3 3 3 3m8-6 3 3-3 3M13.5 7l-3 10',
  claude: 'M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11',
  antigravity: 'M12 4 5 20l7-3.5L19 20Z',
};

const MODEL_METER_COLORS = ['#5b4526', '#8a6d3f', '#b8965c', '#dcc18c', '#eda41f'];

function Icon({ d, size = 18, className = '' }: { d: string; size?: number; className?: string }) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} pathLength={1} />
    </svg>
  );
}

function Words({ text }: { text: string }) {
  const parts = text.split(' ');
  return (
    <>
      {parts.map((w, idx) => (
        <span className="word" key={`${w}-${idx}`} aria-hidden="true">
          <span style={{ animationDelay: `${(idx * 0.04).toFixed(3)}s` }}>{w}</span>
          {idx < parts.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

function RollingNumber({ value }: { value: string }) {
  return (
    <strong className="roll" role="text" aria-label={value}>
      {value.split('').map((ch, idx) =>
        ch >= '0' && ch <= '9' ? (
          <span className="reel" key={idx} aria-hidden="true">
            <span
              className="strip"
              style={
                {
                  '--n': Number(ch),
                  '--p': idx,
                } as React.CSSProperties
              }
            >
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6</span>
              <span>7</span>
              <span>8</span>
              <span>9</span>
            </span>
          </span>
        ) : (
          <span className="mark" key={idx} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </strong>
  );
}

interface SlidingTabsProps<T extends string | number> {
  ariaLabel: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

function SlidingTabs<T extends string | number>({
  ariaLabel,
  value,
  options,
  onChange,
}: SlidingTabsProps<T>) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const indRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const ind = indRef.current;
    if (!wrap || !ind) return;
    const position = () => {
      const sel = wrap.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if (!sel) return;
      ind.style.left = `${sel.offsetLeft}px`;
      ind.style.width = `${sel.offsetWidth}px`;
    };
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [value, options]);

  return (
    <div className="tabs" role="tablist" aria-label={ariaLabel} ref={wrapRef}>
      <i className="tab-indicator" ref={indRef} aria-hidden="true" />
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function loadPrefs(): UiPrefs {
  const defaults: UiPrefs = {
    lang: 'en',
    narrow: false,
    animations: true,
    selectedTools: { codex: true, claude: true, antigravity: true },
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    const sel = parsed.selectedTools;
    const nextSel: Record<ToolId, boolean> = {
      codex: sel?.codex !== false,
      claude: sel?.claude !== false,
      antigravity: sel?.antigravity !== false,
    };
    if (!nextSel.codex && !nextSel.claude && !nextSel.antigravity) {
      nextSel.codex = true;
    }
    return {
      lang: parsed.lang === 'tr' ? 'tr' : 'en',
      narrow: Boolean(parsed.narrow),
      animations: parsed.animations !== false,
      selectedTools: nextSel,
    };
  } catch {
    return defaults;
  }
}

function resolveInitialMode(): Report['mode'] {
  const urlMode = new URLSearchParams(window.location.search).get('mode');
  if (urlMode === 'demo') return 'demo';
  if (urlMode === 'local') return 'local';
  try {
    return localStorage.getItem(DEMO_CLEARED_KEY) === '1' ? 'local' : 'demo';
  } catch {
    return 'demo';
  }
}

function isValidReport(value: unknown): value is Report {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<Report>;
  if (r.mode !== 'local' && r.mode !== 'demo') return false;
  if (r.days !== 1 && r.days !== 7) return false;
  if (typeof r.generatedAt !== 'string') return false;
  if (!Array.isArray(r.sources) || !Array.isArray(r.rows)) return false;
  return true;
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) =>
      r
        .map((cell) => {
          const s = String(cell);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(','),
    )
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function App() {
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);
  const [page, setPage] = useState<PageId>('overview');
  const [days, setDays] = useState<Report['days']>(7);
  const [chartView, setChartView] = useState<ChartView>('daily');
  const [mode, setMode] = useState<Report['mode']>(resolveInitialMode);

  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorKind, setErrorKind] = useState<'network' | 'http' | 'invalid' | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [quotaCount, setQuotaCount] = useState<number>(mode === 'demo' ? 4 : 0);

  // Interactive drill-down filters
  const [filterDay, setFilterDay] = useState<string | null>(null);
  const [filterProject, setFilterProject] = useState<string | null>(null);
  const [filterModel, setFilterModel] = useState<string | null>(null);
  const [toolHintShown, setToolHintShown] = useState(false);

  // Projects & Records view controls
  const [projectSearch, setProjectSearch] = useState('');
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [recordsSearch, setRecordsSearch] = useState('');
  const [recordsSource, setRecordsSource] = useState<Source | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Sidebar animated pill refs
  const navRef = useRef<HTMLElement | null>(null);
  const glideRef = useRef<HTMLDivElement | null>(null);
  const prevNavIdxRef = useRef<number>(0);

  // Fetch cancellation & race guard
  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef<number>(0);

  const t = MESSAGES[prefs.lang];
  const { selectedTools } = prefs;

  const visibleTokenSources: Source[] = useMemo(() => {
    const out: Source[] = [];
    if (selectedTools.codex) out.push('codex');
    if (selectedTools.claude) out.push('claude');
    return out;
  }, [selectedTools.codex, selectedTools.claude]);

  const activeToolCount = ALL_TOOLS.filter((id) => selectedTools[id]).length;

  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.lang;
    if (prefs.animations) root.removeAttribute('data-still');
    else root.setAttribute('data-still', '');
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore storage errors */
    }
  }, [prefs]);

  const fetchReport = useCallback(
    async (nextDays: Report['days'], nextMode: Report['mode'], clearExisting: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++reqIdRef.current;

      if (clearExisting) {
        setRefreshing(false);
        setReport(null);
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setErrorKind(null);
      setErrorStatus(null);

      try {
        const res = await fetch(`/api/report?days=${nextDays}&mode=${nextMode}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (reqId !== reqIdRef.current) return;
        if (!res.ok) {
          setErrorKind('http');
          setErrorStatus(res.status);
          if (clearExisting) setReport(null);
          return;
        }
        const json: unknown = await res.json();
        if (reqId !== reqIdRef.current) return;
        if (!isValidReport(json) || json.mode !== nextMode || json.days !== nextDays) {
          setErrorKind('invalid');
          if (clearExisting) setReport(null);
          return;
        }
        setReport(json);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        if (reqId !== reqIdRef.current) return;
        setErrorKind('network');
        if (clearExisting) setReport(null);
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  // Initial load on startup
  useEffect(() => {
    void fetchReport(7, mode, true);
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** One-click permanent clear of initial Demo onboarding data -> switches cleanly to local. */
  const handleClearDemo = () => {
    abortRef.current?.abort();
    try {
      localStorage.setItem(DEMO_CLEARED_KEY, '1');
    } catch {
      /* ignore */
    }
    if (window.location.search.includes('mode=demo')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setMode('local');
    setQuotaCount(0);
    setFilterDay(null);
    setFilterProject(null);
    setFilterModel(null);
    setSelectedProject(null);
    void fetchReport(days, 'local', true);
  };

  const handleDaysChange = (nextDays: Report['days']) => {
    if (nextDays === days) return;
    abortRef.current?.abort();
    setDays(nextDays);
    setFilterDay(null);
    void fetchReport(nextDays, mode, true);
  };

  const handleRefresh = () => {
    void fetchReport(days, mode, report === null);
  };

  const toggleTool = (tool: ToolId) => {
    const currentlyOn = selectedTools[tool];
    if (currentlyOn && activeToolCount <= 1) {
      setToolHintShown(true);
      setTimeout(() => setToolHintShown(false), 2400);
      return;
    }
    setToolHintShown(false);
    setFilterDay(null);
    setFilterProject(null);
    setFilterModel(null);
    setRecordsSource('all');
    setPrefs((p) => ({
      ...p,
      selectedTools: {
        ...p.selectedTools,
        [tool]: !p.selectedTools[tool],
      },
    }));
  };

  // Global keyboard shortcut Ctrl+B / Cmd+B
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setPrefs((p) => ({ ...p, narrow: !p.narrow }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Filter report rows & sources strictly by selected tools (Codex / Claude) */
  const rawSourceTotals = useMemo(() => {
    const acc: Record<Source, number> = { codex: 0, claude: 0 };
    if (report) {
      for (const row of report.rows) {
        acc[row.source] += row.tokens;
      }
    }
    return acc;
  }, [report]);

  const visibleRows = useMemo(() => {
    if (!report) return [];
    return report.rows.filter((r) => selectedTools[r.source]);
  }, [report, selectedTools]);

  const visibleSourceStates = useMemo(() => {
    if (!report) return [];
    return report.sources.filter((s) => selectedTools[s.id]);
  }, [report, selectedTools]);

  const navItems: { id: PageId; label: string; icon: string; badge?: number }[] = useMemo(
    () => [
      { id: 'overview', label: t.nav.overview, icon: ICONS.overview },
      {
        id: 'projects',
        label: t.nav.projects,
        icon: ICONS.projects,
        badge: report ? new Set(visibleRows.map((r) => r.project)).size : undefined,
      },
      {
        id: 'records',
        label: t.nav.records,
        icon: ICONS.records,
        badge: report ? visibleRows.length : undefined,
      },
      { id: 'settings', label: t.nav.settings, icon: ICONS.settings },
    ],
    [t, report, visibleRows],
  );

  // Measure and animate curved sidebar cutout pill
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeIdx = navItems.findIndex((it) => it.id === page);
    const buttons = navEl.querySelectorAll<HTMLButtonElement>('button.nav-item');
    const target = buttons[activeIdx];
    if (!target) return;

    const update = () => {
      const top = target.offsetTop;
      const bottom = Math.max(0, navEl.offsetHeight - (top + target.offsetHeight));
      const way = activeIdx >= prevNavIdxRef.current ? 'down' : 'up';
      navEl.setAttribute('data-way', way);
      navEl.style.setProperty('--top', `${top}px`);
      navEl.style.setProperty('--bottom', `${bottom}px`);
      prevNavIdxRef.current = activeIdx;
      requestAnimationFrame(() => navEl.setAttribute('data-ready', 'true'));
    };

    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [page, navItems, prefs.narrow]);

  /* Derived aggregates strictly summing row.tokens for selected sources */
  const dayKeys = useMemo(
    () => buildLocalDayWindow(report?.days ?? days, report?.generatedAt),
    [report?.days, report?.generatedAt, days],
  );

  const dailyPoints: DailyPoint[] = useMemo(() => {
    const map = new Map<string, DailyPoint>();
    for (const key of dayKeys) {
      map.set(key, {
        date: key,
        total: 0,
        bySource: { codex: 0, claude: 0 },
        hasRecords: false,
      });
    }
    for (const row of visibleRows) {
      const entry = map.get(row.date);
      if (!entry) continue;
      entry.total += row.tokens;
      entry.bySource[row.source] += row.tokens;
      entry.hasRecords = true;
    }
    return dayKeys.map((k) => map.get(k)!);
  }, [dayKeys, visibleRows]);

  const missingDays = useMemo(
    () => dailyPoints.filter((d) => !d.hasRecords).map((d) => d.date),
    [dailyPoints],
  );

  const activeDaysCount = dailyPoints.length - missingDays.length;

  const visibleSourceTotals = useMemo(() => {
    const acc: Record<Source, number> = { codex: 0, claude: 0 };
    for (const row of visibleRows) {
      acc[row.source] += row.tokens;
    }
    return acc;
  }, [visibleRows]);

  const totalVisibleTokens = visibleSourceTotals.codex + visibleSourceTotals.claude;

  const filteredOverviewRows = useMemo(() => {
    return visibleRows
      .filter((row) => {
        if (filterDay && row.date !== filterDay) return false;
        if (filterProject && row.project !== filterProject) return false;
        if (filterModel && row.model !== filterModel) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.tokens - a.tokens);
  }, [visibleRows, filterDay, filterProject, filterModel]);

  const displayedHeroTokens = useMemo(
    () => filteredOverviewRows.reduce((sum, r) => sum + r.tokens, 0),
    [filteredOverviewRows],
  );

  const peakDay = useMemo(() => {
    let best: DailyPoint | null = null;
    for (const d of dailyPoints) {
      if (!d.hasRecords) continue;
      if (!best || d.total > best.total) best = d;
    }
    return best;
  }, [dailyPoints]);

  const modelBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of visibleRows) {
      if (filterDay && row.date !== filterDay) continue;
      map.set(row.model, (map.get(row.model) ?? 0) + row.tokens);
    }
    return [...map.entries()]
      .map(([model, tokens]) => ({ model, tokens }))
      .sort((a, b) => b.tokens - a.tokens || a.model.localeCompare(b.model));
  }, [visibleRows, filterDay]);

  const projectBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { project: string; tokens: number; rowCount: number; daily: Map<string, number> }
    >();
    for (const row of visibleRows) {
      let item = map.get(row.project);
      if (!item) {
        item = { project: row.project, tokens: 0, rowCount: 0, daily: new Map() };
        map.set(row.project, item);
      }
      item.tokens += row.tokens;
      item.rowCount += 1;
      item.daily.set(row.date, (item.daily.get(row.date) ?? 0) + row.tokens);
    }
    return [...map.values()].sort((a, b) => b.tokens - a.tokens || a.project.localeCompare(b.project));
  }, [visibleRows]);

  const partialSources = useMemo(
    () => visibleSourceStates.filter((s) => s.status !== 'ok' || s.skipped > 0),
    [visibleSourceStates],
  );

  const totalSkipped = useMemo(
    () => visibleSourceStates.reduce((sum, s) => sum + s.skipped, 0),
    [visibleSourceStates],
  );

  const okSourceCount = useMemo(
    () => visibleSourceStates.filter((s) => s.status === 'ok').length,
    [visibleSourceStates],
  );

  const hasOverviewFilters = Boolean(filterDay || filterProject || filterModel);

  const clearOverviewFilters = () => {
    setFilterDay(null);
    setFilterProject(null);
    setFilterModel(null);
  };

  const errorMessage = useMemo(() => {
    if (errorKind === 'http' && errorStatus !== null) return t.states.errorHttp(errorStatus);
    if (errorKind === 'invalid') return t.states.errorInvalid;
    return t.states.errorNetwork;
  }, [errorKind, errorStatus, t]);

  /* Records view filtered & sorted */
  const recordsFiltered = useMemo(() => {
    const q = recordsSearch.trim().toLowerCase();
    const list = visibleRows.filter((r) => {
      if (recordsSource !== 'all' && r.source !== recordsSource) return false;
      if (!q) return true;
      return (
        r.project.toLowerCase().includes(q) ||
        r.model.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      if (sortKey === 'tokens') return (a.tokens - b.tokens) * dir;
      return a[sortKey].localeCompare(b[sortKey]) * dir;
    });
  }, [visibleRows, recordsSearch, recordsSource, sortKey, sortDir]);

  const recordsFilteredTokens = useMemo(
    () => recordsFiltered.reduce((sum, r) => sum + r.tokens, 0),
    [recordsFiltered],
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'tokens' || key === 'date' ? 'desc' : 'asc');
    }
  };

  const pageTitle =
    page === 'overview'
      ? t.overview.title
      : page === 'projects'
        ? t.projects.title
        : page === 'records'
          ? t.records.title
          : t.settings.title;

  /* Active project for Projects view */
  const filteredProjectList = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projectBreakdown;
    return projectBreakdown.filter((p) => p.project.toLowerCase().includes(q));
  }, [projectBreakdown, projectSearch]);

  const activeProjectEntry = useMemo(() => {
    if (!filteredProjectList.length) return null;
    return filteredProjectList.find((p) => p.project === selectedProject) ?? filteredProjectList[0];
  }, [filteredProjectList, selectedProject]);

  const activeProjectDaily: DailyPoint[] = useMemo(() => {
    if (!activeProjectEntry) return [];
    const map = new Map<string, DailyPoint>();
    for (const k of dayKeys) {
      map.set(k, { date: k, total: 0, bySource: { codex: 0, claude: 0 }, hasRecords: false });
    }
    for (const row of visibleRows) {
      if (row.project !== activeProjectEntry.project) continue;
      const entry = map.get(row.date);
      if (!entry) continue;
      entry.total += row.tokens;
      entry.bySource[row.source] += row.tokens;
      entry.hasRecords = true;
    }
    return dayKeys.map((k) => map.get(k)!);
  }, [activeProjectEntry, visibleRows, dayKeys]);

  const activeProjectRows = useMemo(() => {
    if (!activeProjectEntry) return [];
    return visibleRows
      .filter((r) => r.project === activeProjectEntry.project)
      .sort((a, b) => b.date.localeCompare(a.date) || b.tokens - a.tokens);
  }, [activeProjectEntry, visibleRows]);

  const activeProjectModels = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of activeProjectRows) {
      map.set(r.model, (map.get(r.model) ?? 0) + r.tokens);
    }
    return [...map.entries()]
      .map(([model, tokens]) => ({ model, tokens }))
      .sort((a, b) => b.tokens - a.tokens);
  }, [activeProjectRows]);

  /* Tool selector bar (Codex / Claude / Antigravity) */
  const renderToolSelector = () => {
    if (page === 'settings') return null;
    return (
      <section className="tool-bar" aria-label={t.controls.toolsGroupLabel}>
        <div className="tool-bar-head">
          <b>{t.tools.heading}</b>
          <span>{t.tools.activeCount(activeToolCount, ALL_TOOLS.length)}</span>
        </div>

        <div className="tool-pills">
          {ALL_TOOLS.map((toolId) => {
            const pressed = selectedTools[toolId];
            const availability = report?.sources.find(src => src.id === toolId)?.status;
            const subValue =
              toolId === 'antigravity'
                ? quotaCount > 0
                  ? t.tools.quotaBadge(quotaCount)
                  : t.tools.checkQuotaShort
                : report
                  ? availability === 'missing' || availability === 'error'
                    ? t.statusLabels[availability]
                    : t.tools.tokensShort(formatTokensCompact(rawSourceTotals[toolId], prefs.lang))
                  : t.tools.subLabels[toolId];

            return (
              <button
                key={toolId}
                type="button"
                className="tool-pill"
                data-tool={toolId}
                aria-pressed={pressed}
                style={{ '--tool-color': TOOL_COLORS[toolId] } as React.CSSProperties}
                onClick={() => toggleTool(toolId)}
              >
                <span className="tool-pill-dot">
                  <Icon d={ICONS[toolId]} size={14} />
                </span>
                <span className="tool-pill-copy">
                  <strong>{TOOL_LABELS[toolId]}</strong>
                  <small>{subValue}</small>
                </span>
                <span className="tool-pill-check" aria-hidden="true">
                  {pressed && <Icon d={ICONS.check} size={11} />}
                </span>
              </button>
            );
          })}
        </div>

        {toolHintShown && (
          <span className="tool-hint" role="status">
            {t.tools.atLeastOne}
          </span>
        )}
      </section>
    );
  };

  const renderOverviewView = (rep: Report) => {
    const maxModel = modelBreakdown.length ? modelBreakdown[0].tokens : 1;
    const maxProject = projectBreakdown.length ? projectBreakdown[0].tokens : 1;
    const showTokenCharts = visibleTokenSources.length > 0;

    return (
      <div className="grid">
        {showTokenCharts && (
          <>
            {/* 1. Hero Total Tokens & Daily/Cumulative Dual Chart (span 8) */}
            <section className="panel hero-card" style={{ '--in': '0s' } as React.CSSProperties}>
              <header>
                <div className="figure">
                  <RollingNumber value={formatTokens(displayedHeroTokens, prefs.lang)} />
                  <p>{t.overview.totalTokensSubtitle(rep.days, activeDaysCount, missingDays.length)}</p>
                </div>

                <div className="hero-controls">
                  <SlidingTabs
                    ariaLabel={t.controls.chartViewLabel}
                    value={chartView}
                    options={[
                      { value: 'daily', label: t.controls.dailyView },
                      { value: 'cumulative', label: t.controls.cumulativeView },
                    ]}
                    onChange={(v) => setChartView(v)}
                  />
                </div>
              </header>

              {hasOverviewFilters && (
                <div className="active-filters">
                  {filterDay && (
                    <button type="button" className="filter-chip" onClick={() => setFilterDay(null)}>
                      {t.overview.dayFilterLabel(formatLocalDayShort(filterDay, prefs.lang))} ×
                    </button>
                  )}
                  {filterProject && (
                    <button
                      type="button"
                      className="filter-chip"
                      onClick={() => setFilterProject(null)}
                    >
                      {filterProject} ×
                    </button>
                  )}
                  {filterModel && (
                    <button type="button" className="filter-chip" onClick={() => setFilterModel(null)}>
                      {filterModel} ×
                    </button>
                  )}
                  <button type="button" className="plain" onClick={clearOverviewFilters}>
                    {t.controls.clearFilter}
                  </button>
                </div>
              )}

              {chartView === 'daily' ? (
                <DailyUsageChart
                  key={`daily-${visibleTokenSources.join('-')}-${days}-${mode}`}
                  daily={dailyPoints}
                  visibleSources={visibleTokenSources}
                  activeDay={filterDay}
                  onSelectDay={(d) => setFilterDay((cur) => (cur === d ? null : d))}
                  lang={prefs.lang}
                  t={t}
                />
              ) : (
                <CumulativeMultiLineChart
                  key={`cum-${visibleTokenSources.join('-')}-${days}-${mode}`}
                  daily={dailyPoints}
                  visibleSources={visibleTokenSources}
                  lang={prefs.lang}
                  t={t}
                />
              )}

              <div className="legend">
                {visibleTokenSources.map((src) => (
                  <span key={src} className="legend-item">
                    <i className="dot-swatch" style={{ background: SOURCE_COLORS[src] }} />
                    {SOURCE_LABELS[src]}
                  </span>
                ))}
              </div>
            </section>

            {/* 2. Marigold Coverage & Cumulative Pace Card (span 4) */}
            <section className="panel accent-card" style={{ '--in': '0.05s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.coverageHeading}</h2>
              </header>
              <div className="figure">
                <RollingNumber value={t.overview.activeDaysRatio(activeDaysCount, dailyPoints.length)} />
                <p>
                  {peakDay
                    ? t.overview.peakDay(
                        formatLocalDayShort(peakDay.date, prefs.lang),
                        formatTokens(peakDay.total, prefs.lang),
                      )
                    : t.overview.noPeakDay}
                </p>
              </div>
              <CumulativePaceChart
                key={`pace-${visibleTokenSources.join('-')}-${days}-${mode}`}
                daily={dailyPoints}
                lang={prefs.lang}
                t={t}
              />
            </section>
          </>
        )}

        {/* 3. Antigravity Quota Studio Panel (shown whenever Antigravity is selected) */}
        {selectedTools.antigravity && (
          <Quota
            key={`quota-${mode}`}
            sample={mode === 'demo'}
            lang={prefs.lang}
            t={t}
            onCountChange={setQuotaCount}
          />
        )}

        {!showTokenCharts && (
          <section className="panel" style={{ gridColumn: '1 / -1', '--in': '0.12s' } as React.CSSProperties}>
            <p className="hint">{t.overview.antigravityOnlyNote}</p>
          </section>
        )}

        {showTokenCharts && (
          <>
            {/* 4. Model Breakdown + Proportional Share Meter (span 5) */}
            <section className="panel models-card" style={{ '--in': '0.12s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.modelsHeading}</h2>
              </header>
              {modelBreakdown.length ? (
                <>
                  <div className="meter" aria-hidden="true">
                    <div className="meter-bar">
                      {modelBreakdown.slice(0, 5).map((item, idx) => (
                        <i
                          key={item.model}
                          style={
                            {
                              flexGrow: Math.max(1, item.tokens),
                              background: MODEL_METER_COLORS[idx % MODEL_METER_COLORS.length],
                              '--i': idx,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                  </div>
                  <ul className="ranks">
                    {modelBreakdown.slice(0, 6).map((item, idx) => {
                      const pct = (maxModel > 0 ? (item.tokens / maxModel) * 100 : 0);
                      return (
                        <li key={item.model}>
                          <button
                            type="button"
                            aria-pressed={filterModel === item.model}
                            title={item.model}
                            onClick={() =>
                              setFilterModel((cur) => (cur === item.model ? null : item.model))
                            }
                          >
                            <span className="rank-label mono-label">{item.model}</span>
                            <em>{formatTokens(item.tokens, prefs.lang)}</em>
                            <i>
                              <b
                                style={
                                  {
                                    width: `${pct.toFixed(1)}%`,
                                    '--i': idx,
                                  } as React.CSSProperties
                                }
                              />
                            </i>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="empty">{t.overview.noModels}</p>
              )}
            </section>

            {/* 5. Source Split Donut (span 4 — ONLY selected token sources) */}
            <section className="panel donut-card" style={{ '--in': '0.16s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.sourceSplitHeading}</h2>
              </header>
              <div className="donut-body">
                <SourceDonutChart
                  key={`donut-${visibleTokenSources.join('-')}-${days}-${mode}`}
                  segments={visibleTokenSources.map((src) => ({
                    id: src,
                    label: SOURCE_LABELS[src],
                    color: SOURCE_COLORS[src],
                    tokens: visibleSourceTotals[src],
                  }))}
                  centerValue={String(visibleRows.length)}
                  centerCaption={t.overview.recordsUnit(visibleRows.length).replace(/^\d+\s*/, '')}
                  lang={prefs.lang}
                  t={t}
                />
                <ul className="split">
                  {visibleTokenSources.map((src) => {
                    const share =
                      totalVisibleTokens > 0
                        ? Math.round((visibleSourceTotals[src] / totalVisibleTokens) * 100)
                        : 0;
                    return (
                      <li key={src}>
                        <button type="button" onClick={() => setPage('records')}>
                          <i className="dot-swatch" style={{ background: SOURCE_COLORS[src] }} />
                          <span>
                            {SOURCE_LABELS[src]} ({share}%)
                          </span>
                          <em>{formatTokens(visibleSourceTotals[src], prefs.lang)}</em>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>

            {/* 6. Dark Source Status Card (span 3 — ONLY selected sources) */}
            <section className="panel health-card" style={{ '--in': '0.2s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.sourceHealthHeading}</h2>
              </header>
              <ul className="health-list">
                {visibleSourceStates.map((src) => (
                  <li className="health-row" key={src.id}>
                    <div className="health-top">
                      <span className="health-name">
                        <i className="dot-swatch" style={{ background: SOURCE_COLORS[src.id] }} />
                        {SOURCE_LABELS[src.id]}
                      </span>
                      <span className="status-badge" data-status={src.status}>
                        {t.statusLabels[src.status]}
                      </span>
                    </div>
                    <div className="health-sub">
                      <span>
                        {t.overview.skippedLabel}: {formatTokens(src.skipped, prefs.lang)}
                      </span>
                      <span>{formatTokens(visibleSourceTotals[src.id], prefs.lang)}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="health-foot">
                <span>{t.overview.lastScan}</span>
                <span>{formatLocalDateTime(rep.generatedAt, prefs.lang)}</span>
              </div>
            </section>

            {/* 7. Top Projects Card (span 4) */}
            <section className="panel projects-card" style={{ '--in': '0.24s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.topProjectsHeading}</h2>
                <button type="button" className="plain" onClick={() => setPage('projects')}>
                  {t.overview.openProjects}
                </button>
              </header>
              {projectBreakdown.length ? (
                <ul className="ranks">
                  {projectBreakdown.slice(0, 7).map((item, idx) => {
                    const pct = (maxProject > 0 ? (item.tokens / maxProject) * 100 : 0);
                    return (
                      <li key={item.project}>
                        <button
                          type="button"
                          aria-pressed={filterProject === item.project}
                          title={item.project}
                          onClick={() =>
                            setFilterProject((cur) => (cur === item.project ? null : item.project))
                          }
                        >
                          <span className="rank-label">{item.project}</span>
                          <em>{formatTokens(item.tokens, prefs.lang)}</em>
                          <i>
                            <b
                              style={
                                {
                                  width: `${pct.toFixed(1)}%`,
                                  '--i': idx,
                                } as React.CSSProperties
                              }
                            />
                          </i>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="empty">{t.overview.noProjects}</p>
              )}
            </section>

            {/* 8. Grouped Usage Table + Explicit Missing Days Notice (span 8) */}
            <section className="panel records-card" style={{ '--in': '0.28s' } as React.CSSProperties}>
              <header>
                <h2>{t.overview.recordsHeading}</h2>
                <button type="button" className="plain" onClick={() => setPage('records')}>
                  {t.overview.openRecords}
                </button>
              </header>

              {missingDays.length > 0 ? (
                <div className="missing-strip">
                  <span>{t.overview.missingDaysPrefix}</span>
                  {missingDays.map((dk) => (
                    <span className="missing-chip" key={dk}>
                      {formatLocalDayShort(dk, prefs.lang)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="hint">{t.overview.allDaysHaveRecords}</p>
              )}

              <div className="table-wrap">
                {filteredOverviewRows.length ? (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t.records.colDate}</th>
                        <th>{t.records.colSource}</th>
                        <th>{t.records.colProject}</th>
                        <th>{t.records.colModel}</th>
                        <th className="num">{t.records.colTokens}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOverviewRows.slice(0, 12).map((row, idx) => (
                        <tr key={`${row.date}-${row.source}-${row.project}-${row.model}-${idx}`}>
                          <td>{formatLocalDayShort(row.date, prefs.lang)}</td>
                          <td>
                            <span className="source-cell">
                              <i className="dot-swatch" style={{ background: SOURCE_COLORS[row.source] }} />
                              {SOURCE_LABELS[row.source]}
                            </span>
                          </td>
                          <td className="project-cell" title={row.project}>
                            {row.project}
                          </td>
                          <td className="model-cell" title={row.model}>
                            {row.model}
                          </td>
                          <td className="num">
                            <b>{formatTokens(row.tokens, prefs.lang)}</b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="empty">{t.overview.noRowsForFilter}</p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    );
  };

  const renderProjectsView = (rep: Report) => {
    if (visibleTokenSources.length === 0) {
      return (
        <section className="state-panel">
          <h2>{t.projects.title}</h2>
          <p>{t.projects.noTokenTools}</p>
        </section>
      );
    }

    const activeProjectActiveDays = activeProjectDaily.filter((d) => d.hasRecords).length;
    const maxProjModel = activeProjectModels.length ? activeProjectModels[0].tokens : 1;

    return (
      <div className="pair">
        <section className="panel" style={{ '--in': '0s' } as React.CSSProperties}>
          <div className="search-field" style={{ maxWidth: 'none' }}>
            <Icon d={ICONS.search} size={16} />
            <input
              type="search"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder={t.projects.searchPlaceholder}
              aria-label={t.projects.searchPlaceholder}
            />
          </div>

          <div className="project-list" role="listbox" aria-label={t.projects.title}>
            {filteredProjectList.length ? (
              filteredProjectList.map((entry) => {
                const isSel = activeProjectEntry?.project === entry.project;
                const sparkVals = dayKeys.map((dk) => entry.daily.get(dk) ?? 0);
                return (
                  <button
                    key={entry.project}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    onClick={() => setSelectedProject(entry.project)}
                  >
                    <span className="who">
                      <b title={entry.project}>{entry.project}</b>
                      <small>{t.projects.rowsCount(entry.rowCount)}</small>
                    </span>
                    <SparkBars values={sparkVals} />
                    <span className="amt">{formatTokens(entry.tokens, prefs.lang)}</span>
                  </button>
                );
              })
            ) : (
              <p className="empty">{t.projects.empty}</p>
            )}
          </div>
        </section>

        <section className="panel detail-panel" style={{ '--in': '0.06s' } as React.CSSProperties}>
          {activeProjectEntry ? (
            <>
              <header>
                <div>
                  <h2>{activeProjectEntry.project}</h2>
                  <p>
                    {t.projects.activeDays(activeProjectActiveDays, rep.days)} ·{' '}
                    {t.projects.rowsCount(activeProjectEntry.rowCount)}
                  </p>
                </div>
              </header>

              <div className="figure">
                <RollingNumber value={formatTokens(activeProjectEntry.tokens, prefs.lang)} />
                <p>{t.projects.totalTokens}</p>
              </div>

              <DailyUsageChart
                key={`proj-${activeProjectEntry.project}-${visibleTokenSources.join('-')}`}
                daily={activeProjectDaily}
                visibleSources={visibleTokenSources}
                activeDay={null}
                lang={prefs.lang}
                t={t}
              />

              <div className="detail-split">
                <div>
                  <h3>{t.projects.modelsUsed}</h3>
                  <ul className="ranks">
                    {activeProjectModels.map((m, idx) => (
                      <li key={m.model}>
                        <button type="button" disabled title={m.model}>
                          <span className="rank-label mono-label">{m.model}</span>
                          <em>{formatTokens(m.tokens, prefs.lang)}</em>
                          <i>
                            <b
                              style={
                                {
                                  width: `${(maxProjModel > 0 ? (m.tokens / maxProjModel) * 100 : 0)}%`,
                                  '--i': idx,
                                } as React.CSSProperties
                              }
                            />
                          </i>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3>{t.projects.recentRows}</h3>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>{t.records.colDate}</th>
                          <th>{t.records.colSource}</th>
                          <th>{t.records.colModel}</th>
                          <th className="num">{t.records.colTokens}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeProjectRows.map((row, idx) => (
                          <tr key={`${row.date}-${row.source}-${row.model}-${idx}`}>
                            <td>{formatLocalDayShort(row.date, prefs.lang)}</td>
                            <td>
                              <span className="source-cell">
                                <i className="dot-swatch" style={{ background: SOURCE_COLORS[row.source] }} />
                                {SOURCE_LABELS[row.source]}
                              </span>
                            </td>
                            <td className="model-cell" title={row.model}>
                              {row.model}
                            </td>
                            <td className="num">
                              <b>{formatTokens(row.tokens, prefs.lang)}</b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="empty">{t.projects.selectHint}</p>
          )}
        </section>
      </div>
    );
  };

  const renderRecordsView = (rep: Report) => {
    const sortArrow = (k: SortKey) => (sortKey === k ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
    const sourceFilterOptions: { value: Source | 'all'; label: string }[] = [
      { value: 'all', label: t.records.allSources },
      ...visibleTokenSources.map((src) => ({ value: src, label: SOURCE_LABELS[src] })),
    ];

    return (
      <section className="panel" style={{ '--in': '0s' } as React.CSSProperties}>
        <div className="table-bar">
          <div className="search-field">
            <Icon d={ICONS.search} size={16} />
            <input
              type="search"
              value={recordsSearch}
              onChange={(e) => setRecordsSearch(e.target.value)}
              placeholder={t.controls.searchPlaceholder}
              aria-label={t.controls.searchPlaceholder}
            />
          </div>

          {visibleTokenSources.length > 1 && (
            <SlidingTabs
              ariaLabel={t.records.colSource}
              value={recordsSource}
              options={sourceFilterOptions}
              onChange={(v) => setRecordsSource(v)}
            />
          )}

          <span className="table-summary">
            {t.records.summary(recordsFiltered.length, formatTokens(recordsFilteredTokens, prefs.lang))}
          </span>

          <button
            type="button"
            className="line"
            onClick={() => {
              const csvRows: (string | number)[][] = [
                ['date', 'source', 'project', 'model', 'tokens'],
                ...recordsFiltered.map((r) => [r.date, r.source, r.project, r.model, r.tokens]),
              ];
              downloadCsv(`tokenlark-${rep.mode}-${rep.days}d.csv`, csvRows);
            }}
          >
            <Icon d={ICONS.download} size={16} />
            {t.controls.exportCsv}
          </button>
        </div>

        {missingDays.length > 0 && visibleTokenSources.length > 0 && (
          <div className="missing-strip" style={{ marginBottom: 8 }}>
            <span>{t.overview.missingDaysPrefix}</span>
            {missingDays.map((dk) => (
              <span className="missing-chip" key={dk}>
                {formatLocalDayShort(dk, prefs.lang)}
              </span>
            ))}
          </div>
        )}

        <div className="table-wrap">
          {recordsFiltered.length ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="sort-btn"
                      data-active={sortKey === 'date'}
                      onClick={() => toggleSort('date')}
                    >
                      {t.records.colDate}
                      {sortArrow('date')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="sort-btn"
                      data-active={sortKey === 'source'}
                      onClick={() => toggleSort('source')}
                    >
                      {t.records.colSource}
                      {sortArrow('source')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="sort-btn"
                      data-active={sortKey === 'project'}
                      onClick={() => toggleSort('project')}
                    >
                      {t.records.colProject}
                      {sortArrow('project')}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="sort-btn"
                      data-active={sortKey === 'model'}
                      onClick={() => toggleSort('model')}
                    >
                      {t.records.colModel}
                      {sortArrow('model')}
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-btn"
                      data-active={sortKey === 'tokens'}
                      onClick={() => toggleSort('tokens')}
                    >
                      {t.records.colTokens}
                      {sortArrow('tokens')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {recordsFiltered.map((row, idx) => (
                  <tr key={`${row.date}-${row.source}-${row.project}-${row.model}-${idx}`}>
                    <td>{formatLocalDayShort(row.date, prefs.lang)}</td>
                    <td>
                      <span className="source-cell">
                        <i className="dot-swatch" style={{ background: SOURCE_COLORS[row.source] }} />
                        {SOURCE_LABELS[row.source]}
                      </span>
                    </td>
                    <td className="project-cell" title={row.project}>
                      {row.project}
                    </td>
                    <td className="model-cell" title={row.model}>
                      {row.model}
                    </td>
                    <td className="num">
                      <b>{formatTokens(row.tokens, prefs.lang)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">{t.overview.noRowsForFilter}</p>
          )}
        </div>
      </section>
    );
  };

  const renderSettingsView = () => (
    <div className="settings">
      <section className="panel" style={{ '--in': '0s' } as React.CSSProperties}>
        <header>
          <h2>{t.settings.lookHeading}</h2>
        </header>

        <div className="setting">
          <div>
            <b>{t.settings.languageLabel}</b>
            <span>{t.settings.languageHint}</span>
          </div>
          <SlidingTabs
            ariaLabel={t.controls.languageLabel}
            value={prefs.lang}
            options={[
              { value: 'en', label: 'English' },
              { value: 'tr', label: 'Türkçe' },
            ]}
            onChange={(val) => setPrefs((p) => ({ ...p, lang: val }))}
          />
        </div>

        <div className="setting">
          <div>
            <b>{t.settings.narrowLabel}</b>
            <span>{t.settings.narrowHint}</span>
          </div>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-checked={prefs.narrow}
            aria-label={t.settings.narrowLabel}
            onClick={() => setPrefs((p) => ({ ...p, narrow: !p.narrow }))}
          />
        </div>

        <div className="setting">
          <div>
            <b>{t.settings.animationsLabel}</b>
            <span>{t.settings.animationsHint}</span>
          </div>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-checked={prefs.animations}
            aria-label={t.settings.animationsLabel}
            onClick={() => setPrefs((p) => ({ ...p, animations: !p.animations }))}
          />
        </div>
      </section>

      <section className="panel" style={{ '--in': '0.06s' } as React.CSSProperties}>
        <header>
          <h2>{t.settings.sourceInfoHeading}</h2>
        </header>

        <div className="setting">
          <div>
            <b>{t.settings.endpointLabel}</b>
            <span>{t.settings.endpointHint}</span>
          </div>
          <code>{`/api/report?days=${days}&mode=${mode}`}</code>
        </div>

        <div className="setting">
          <div>
            <b>{t.settings.lastScanLabel}</b>
            <span>{t.settings.lastScanHint}</span>
          </div>
          <b>
            {report
              ? formatLocalDateTime(report.generatedAt, prefs.lang)
              : t.settings.notScannedYet}
          </b>
        </div>

        {report &&
          report.sources.map((src) => (
            <div className="setting" key={src.id}>
              <div>
                <b>{SOURCE_LABELS[src.id]}</b>
                <span>
                  {t.overview.skippedLabel}: {formatTokens(src.skipped, prefs.lang)}
                </span>
              </div>
              <span className="status-badge on-light" data-status={src.status}>
                {t.statusLabels[src.status]}
              </span>
            </div>
          ))}
      </section>
    </div>
  );

  const renderDataBody = () => {
    if (page === 'settings') return renderSettingsView();

    if (loading && !report) {
      return (
        <div role="status" aria-live="polite">
          <div className="state-panel" style={{ marginBottom: 14 }}>
            <h2>{t.states.loadingTitle}</h2>
            <p>{t.states.loadingBody}</p>
          </div>
          <div className="skeleton-grid" aria-hidden="true">
            <div className="skel skel-8" />
            <div className="skel skel-4" />
            <div className="skel skel-5" />
            <div className="skel skel-4" />
            <div className="skel skel-3" />
          </div>
        </div>
      );
    }

    if (errorKind && !report) {
      return (
        <section className="state-panel" role="alert">
          <h2>{t.states.errorTitle}</h2>
          <p>{errorMessage}</p>
          <div className="state-actions">
            <button type="button" className="solid" onClick={handleRefresh}>
              <Icon d={ICONS.refresh} size={16} />
              {t.controls.retry}
            </button>
          </div>
        </section>
      );
    }

    if (!report) return null;

    if (visibleRows.length === 0 && !selectedTools.antigravity) {
      return (
        <div className="grid">
          <section className="panel hero-card" style={{ '--in': '0s' } as React.CSSProperties}>
            <div className="state-panel" style={{ padding: '12px 4px', background: 'transparent' }}>
              <h2>{t.states.emptyTitle}</h2>
              <p>{report.rows.length > 0 ? t.states.emptySelectedBody : t.states.emptyLocalBody}</p>
              <div className="missing-strip">
                <span>{t.overview.missingDaysPrefix}</span>
                {dayKeys.map((dk) => (
                  <span className="missing-chip" key={dk}>
                    {formatLocalDayShort(dk, prefs.lang)}
                  </span>
                ))}
              </div>
              <div className="state-actions">
                <button type="button" className="solid" onClick={handleRefresh}>
                  <Icon d={ICONS.refresh} size={16} />
                  {t.controls.refresh}
                </button>
              </div>
            </div>
          </section>

          <section
            className="panel health-card"
            style={{ gridColumn: 'span 4', '--in': '0.06s' } as React.CSSProperties}
          >
            <header>
              <h2>{t.overview.sourceHealthHeading}</h2>
            </header>
            <ul className="health-list">
              {visibleSourceStates.map((src) => (
                <li className="health-row" key={src.id}>
                  <div className="health-top">
                    <span className="health-name">
                      <i className="dot-swatch" style={{ background: SOURCE_COLORS[src.id] }} />
                      {SOURCE_LABELS[src.id]}
                    </span>
                    <span className="status-badge" data-status={src.status}>
                      {t.statusLabels[src.status]}
                    </span>
                  </div>
                  <div className="health-sub">
                    <span>
                      {t.overview.skippedLabel}: {formatTokens(src.skipped, prefs.lang)}
                    </span>
                    <span>0 {t.overview.tokensUnit}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="health-foot">
              <span>{t.overview.lastScan}</span>
              <span>{formatLocalDateTime(report.generatedAt, prefs.lang)}</span>
            </div>
          </section>
        </div>
      );
    }

    if (page === 'projects') return renderProjectsView(report);
    if (page === 'records') return renderRecordsView(report);
    return renderOverviewView(report);
  };

  return (
    <div className="app" data-narrow={prefs.narrow ? '' : undefined}>
      <a className="skip-link" href="#main-content">
        {t.skipToContent}
      </a>

      {/* Sticky Dark Sidebar */}
      <aside className="side">
        <div className="brand">
          <button
            type="button"
            className="brand-link"
            onClick={() => setPage('overview')}
            aria-label={t.appName}
          >
            <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="16" fill="#eda41f" />
              <path
                fillRule="evenodd"
                fill="#2b2012"
                d="M8 19Q16 19 21 26V38Q11 32 8 19ZM24 14Q31 15 35 22V42L17 54L24 40ZM38 40V21A8 8 0 0 1 53 17L60 20L53 23Q51 39 38 44V40ZM45 19A2 2 0 1 0 49 19A2 2 0 1 0 45 19Z"
              />
            </svg>
            <b>{t.appName}</b>
          </button>

          <button
            type="button"
            className="round fold-button"
            onClick={() => setPrefs((p) => ({ ...p, narrow: !p.narrow }))}
            aria-label={prefs.narrow ? t.nav.expandSidebar : t.nav.collapseSidebar}
            title="Ctrl+B / ⌘B"
          >
            <Icon d={ICONS.sidebar} size={18} />
          </button>
        </div>

        <nav
          ref={navRef}
          aria-label={t.nav.mainNavLabel}
          onMouseLeave={() => glideRef.current?.removeAttribute('data-on')}
        >
          <div className="glide" ref={glideRef} />
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-item"
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => setPage(item.id)}
              onMouseEnter={(e) => {
                if (page === item.id) {
                  glideRef.current?.removeAttribute('data-on');
                  return;
                }
                if (glideRef.current) {
                  glideRef.current.style.top = `${e.currentTarget.offsetTop}px`;
                  glideRef.current.setAttribute('data-on', 'true');
                }
              }}
            >
              <Icon d={item.icon} size={20} />
              <span>{item.label}</span>
              {item.badge !== undefined && <em>{item.badge}</em>}
            </button>
          ))}
          <i className="pill" />
          <div className="over" aria-hidden="true">
            {navItems.map((item) => (
              <div key={item.id} data-open={page === item.id ? 'true' : undefined}>
                <Icon d={item.icon} size={20} />
                <span>{item.label}</span>
                {item.badge !== undefined && <em>{item.badge}</em>}
              </div>
            ))}
          </div>
        </nav>

        <button type="button" className="scan-card" onClick={handleRefresh} title={t.controls.refresh}>
          <span className="scan-card-top">
            <span className="mode-chip" data-sample={mode === 'demo'}>
              {mode === 'demo' ? t.sidebar.sampleLabel : t.sidebar.liveLabel}
            </span>
            <span className="scan-card-time">
              {report ? formatLocalTimeOnly(report.generatedAt, prefs.lang) : t.sidebar.notLoaded}
            </span>
          </span>
          <b>
            {report
              ? t.sidebar.sourcesOk(okSourceCount, visibleSourceStates.length)
              : t.sidebar.lastScanShort}
          </b>
          <small>
            {report
              ? `${t.sidebar.skippedShort(totalSkipped)} · ${days}d`
              : t.sidebar.lastScanShort}
          </small>
        </button>

        <div className="side-footer">
          <span className="side-footer-label">
            {prefs.lang === 'en' ? 'English' : 'Türkçe'}
          </span>
          <button
            type="button"
            className="lang-pill"
            aria-label={t.controls.languageLabel}
            onClick={() => setPrefs((p) => ({ ...p, lang: p.lang === 'en' ? 'tr' : 'en' }))}
          >
            {prefs.lang.toUpperCase()}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1}>
        <header className="head">
          <div className="head-title">
            <h1 key={`${page}-${prefs.lang}`} aria-label={pageTitle}>
              <Words text={pageTitle} />
            </h1>
          </div>

          <div className="tools">
            <SlidingTabs
              ariaLabel={t.controls.rangeGroupLabel}
              value={days}
              options={[
                { value: 1 as const, label: t.controls.today },
                { value: 7 as const, label: t.controls.last7Days },
              ]}
              onChange={handleDaysChange}
            />

            <button
              type="button"
              className="solid"
              onClick={handleRefresh}
              disabled={loading || refreshing}
            >
              <Icon d={ICONS.refresh} size={16} className={loading || refreshing ? 'spin' : ''} />
              <span>{loading || refreshing ? t.controls.refreshing : t.controls.refresh}</span>
            </button>
          </div>
        </header>

        {/* One-time Initial Demo Banner — disappears permanently on 1-click Clear */}
        {mode === 'demo' && (
          <div className="banner banner-demo" role="status">
            <div className="banner-copy">
              <b>
                <Icon d={ICONS.alert} size={17} />
                {t.banners.demoTitle}
              </b>
              <p>{t.banners.demoBody}</p>
            </div>
            <button type="button" className="solid" onClick={handleClearDemo}>
              <Icon d={ICONS.trash} size={15} />
              {t.controls.clearDemoData}
            </button>
          </div>
        )}

        {/* Interactive Tool Filter Bar (Codex / Claude / Antigravity) */}
        {renderToolSelector()}

        {/* Partial / Missing / Error / Skipped Notice for SELECTED sources only */}
        {report && partialSources.length > 0 && page !== 'settings' && (
          <div className="banner banner-partial" role="status">
            <div className="banner-copy">
              <b>
                <Icon d={ICONS.alert} size={17} />
                {t.banners.partialTitle}
              </b>
              <div className="banner-meta">
                {partialSources.map((src) => (
                  <span key={src.id} className="status-badge on-light" data-status={src.status}>
                    {SOURCE_LABELS[src.id]}: {t.statusLabels[src.status]}
                    {src.skipped > 0 ? ` · ${t.banners.partialSkipped(src.skipped)}` : ''}
                  </span>
                ))}
              </div>
            </div>
            <button type="button" className="line" onClick={handleRefresh}>
              {t.controls.refresh}
            </button>
          </div>
        )}

        {/* Inline Error Banner when refresh fails */}
        {errorKind && report && page !== 'settings' && (
          <div className="banner banner-error" role="alert">
            <div className="banner-copy">
              <b>
                <Icon d={ICONS.alert} size={17} />
                {t.states.errorTitle}
              </b>
              <p>{errorMessage}</p>
            </div>
            <button type="button" className="solid" onClick={handleRefresh}>
              {t.controls.retry}
            </button>
          </div>
        )}

        {renderDataBody()}
      </main>
    </div>
  );
}
