import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AutopsyFinding,
  AutopsyRecommendation,
  HealthGrade,
  RangeKey,
  SessionDetail,
  SessionSummary,
  SessionsListResponse,
  SessionTurn,
  Source,
} from '../contract.js'
import { formatLocalDateTime, formatTokens, formatTokensCompact, type Lang, type Messages } from './i18n.js'
import { SegmentedGauge } from './SegmentedGauge.js'
import { SessionHealthModal } from './SessionHealthModal.js'
import { GRADE_COLORS, SOURCE_COLORS, SOURCE_LABELS } from './themes.js'

interface CachefyViewProps {
  mode: 'local' | 'demo'
  range: RangeKey
  privacy: boolean
  visibleSources: Source[]
  projectId: string | null
  lang: Lang
  t: Messages
  onClearProject?: () => void
}

function gradeTone(grade: HealthGrade | null): 'green' | 'blue' | 'amber' | 'red' | 'ember' {
  if (grade === 'A') return 'green'
  if (grade === 'B') return 'blue'
  if (grade === 'C') return 'amber'
  if (grade === 'D') return 'red'
  return 'ember'
}

function formatDurationCompact(sec: number, lang: Lang): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return lang === 'tr' ? `${s} sn` : `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  if (m < 60) return lang === 'tr' ? `${m} dk ${rem} sn` : `${m}m ${rem}s`
  const h = Math.floor(m / 60)
  return lang === 'tr' ? `${h} sa ${m % 60} dk` : `${h}h ${m % 60}m`
}

export function CachefyView({
  mode,
  range,
  privacy,
  visibleSources,
  projectId,
  lang,
  t,
  onClearProject,
}: CachefyViewProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | Source>('all')
  const [listData, setListData] = useState<SessionsListResponse | null>(null)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SessionDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedTurnIdx, setSelectedTurnIdx] = useState<number | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const listAbortRef = useRef<AbortController | null>(null)
  const detailAbortRef = useRef<AbortController | null>(null)
  const listReqRef = useRef(0)
  const detailReqRef = useRef(0)

  // Map global tool bar selection gracefully while allowing local override in Cachefy
  const effectiveSource: 'all' | Source = useMemo(() => {
    if (visibleSources.length === 1) return visibleSources[0]
    return sourceFilter
  }, [visibleSources, sourceFilter])

  const effectiveRange = range === 'custom' ? 'all' : range

  const fetchDetail = useCallback(
    async (sessionId: string, curMode: 'local' | 'demo', curPrivacy: boolean) => {
      detailAbortRef.current?.abort()
      const ctrl = new AbortController()
      detailAbortRef.current = ctrl
      const reqId = ++detailReqRef.current
      setDetail(null)
      setSelectedTurnIdx(null)
      setShareOpen(false)
      setDetailLoading(true)

      const qs = new URLSearchParams({
        id: sessionId,
        mode: curMode,
        privacy: curPrivacy ? '1' : '0',
      })
      try {
        const res = await fetch(`/api/session?${qs.toString()}`, {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        })
        if (ctrl.signal.aborted || reqId !== detailReqRef.current) return
        if (!res.ok) {
          setDetail(null)
          return
        }
        const json = (await res.json()) as SessionDetail
        if (ctrl.signal.aborted || reqId !== detailReqRef.current) return
        if (json.sessionId !== sessionId || json.mode !== curMode || json.privacy !== curPrivacy) return
        setDetail(json)
        // Auto-focus first cache-break turn if present, else highest-input turn
        const breakTurn = json.turns.find((tr) => tr.cacheBreak !== null)
        if (breakTurn) {
          setSelectedTurnIdx(breakTurn.turnIndex)
        } else if (json.turns.length > 0) {
          const peak = [...json.turns].sort((a, b) => b.totalTokens - a.totalTokens)[0]
          setSelectedTurnIdx(peak.turnIndex)
        } else {
          setSelectedTurnIdx(null)
        }
      } catch (err) {
        if (ctrl.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        if (reqId === detailReqRef.current) setDetail(null)
      } finally {
        if (!ctrl.signal.aborted && reqId === detailReqRef.current) setDetailLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    listAbortRef.current?.abort()
    detailAbortRef.current?.abort()
    const ctrl = new AbortController()
    listAbortRef.current = ctrl
    const reqId = ++listReqRef.current

    setListLoading(true)
    setListData(null)
    setListError(false)
    setDetail(null)
    setDetailLoading(false)
    setSelectedTurnIdx(null)
    setShareOpen(false)

    const qs = new URLSearchParams({
      mode,
      range: effectiveRange,
      source: effectiveSource,
      privacy: privacy ? '1' : '0',
    })
    if (projectId) qs.set('projectId', projectId)

    fetch(`/api/sessions?${qs.toString()}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status))
        return (await res.json()) as SessionsListResponse
      })
      .then((json) => {
        if (ctrl.signal.aborted || reqId !== listReqRef.current) return
        if (json.mode !== mode || json.privacy !== privacy || json.range !== effectiveRange) {
          throw new Error('Unexpected Cachefy response')
        }
        setListData(json)
        const nextId =
          json.sessions.find((s) => s.sessionId === selectedId)?.sessionId ??
          json.sessions[0]?.sessionId ??
          null
        setSelectedId(nextId)
        if (nextId) {
          void fetchDetail(nextId, mode, privacy)
        } else {
          setDetail(null)
        }
      })
      .catch((err) => {
        if (ctrl.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        if (reqId === listReqRef.current) {
          setListError(true)
          setListData(null)
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted && reqId === listReqRef.current) setListLoading(false)
      })

    return () => {
      ctrl.abort()
      detailAbortRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, effectiveRange, effectiveSource, privacy, projectId])

  const handleSelectSession = (s: SessionSummary) => {
    setSelectedId(s.sessionId)
    void fetchDetail(s.sessionId, mode, privacy)
  }

  const handleCopySnippet = async (rec: AutopsyRecommendation) => {
    if (!rec.copySnippet) return
    try {
      await navigator.clipboard.writeText(rec.copySnippet)
      setCopiedId(rec.id)
      setTimeout(() => setCopiedId((prev) => (prev === rec.id ? null : prev)), 2000)
    } catch {
      /* ignore clipboard refusal */
    }
  }

  const ov = listData?.overview ?? null
  const sessions = listData?.sessions ?? []

  // Gauge displays selected session health if loaded, else overall weighted health
  const activeScore = detail ? detail.healthScore : ov?.avgHealthScore ?? null
  const activeGrade: HealthGrade | null = detail ? detail.grade : ov?.overallGrade ?? null
  const gaugeTone = gradeTone(activeGrade)

  const activeTurn: SessionTurn | null = useMemo(() => {
    if (!detail || !detail.turns.length) return null
    return detail.turns.find((tr) => tr.turnIndex === selectedTurnIdx) ?? detail.turns[0]
  }, [detail, selectedTurnIdx])

  const peakTurnTokens = useMemo(() => {
    if (!detail || !detail.turns.length) return 1
    return Math.max(1, ...detail.turns.map((tr) => tr.cacheRead + tr.freshInput + tr.cacheWrite + tr.output))
  }, [detail])

  if (listLoading && !listData) {
    return (
      <section className="card loading-state" role="status">
        <h2>{t.cachefy.title}</h2>
        <p>{t.cachefy.loading}</p>
      </section>
    )
  }

  if (listError && !listData) {
    return (
      <section className="card error-state" role="alert">
        <h2>{t.states.errorTitle}</h2>
        <p>{t.cachefy.errorBody}</p>
      </section>
    )
  }

  return (
    <div className="cachefy-stack">
      {/* Honest scope note + custom range notice */}
      <div className="cachefy-meta-row">
        <span className="cachefy-scope-pill">
          <i className="dot-ember" aria-hidden="true" />
          {t.cachefy.scopeNotice}
        </span>
        <div className="cachefy-meta-actions">
          {range === 'custom' && <span className="v35-mini-chip">{t.cachefy.customRangeNote}</span>}
          {projectId && onClearProject && (
            <button type="button" className="btn-line btn-xs" onClick={onClearProject}>
              {t.controls.clearFilter}
            </button>
          )}
        </div>
      </div>

      {/* ROW 1: Admin Dashboard v35 4 / 4 / 4 Bento Recolored in Dashboard v14 Ember & Obsidian */}
      <div className="v35-bento-top">
        {/* Col 1-4: Stacked Featured Ember Card (Wasted Tokens) + White Card (Context Tax) */}
        <div className="v35-col-stack">
          <article className="card card-ember-hero" style={{ '--i': 0 } as React.CSSProperties}>
            <div className="card-sheen" aria-hidden="true" />
            <div className="v35-hero-head">
              <span>{t.cachefy.metricWasted}</span>
              <span className="v35-hero-badge">
                {ov ? t.cachefy.breaksBadge(ov.totalCacheBreaks) : t.cachefy.noBreaks}
              </span>
            </div>
            <div className="v35-hero-val">
              <strong>{formatTokensCompact(ov?.totalEstWastedTokens ?? 0, lang)}</strong>
              <small>{t.overview.tokensUnit}</small>
            </div>
            <div className="v35-hero-foot">
              <span>
                {ov?.topIssueKind ? t.cachefy.findingKindLabels[ov.topIssueKind] : t.cachefy.noBreaks}
              </span>
              <span>{ov ? `${ov.sessionCount} ${t.cachefy.sessionsCount(ov.sessionCount).replace(/^\d+\s*/, '')}` : ''}</span>
            </div>
          </article>

          <article className="card v35-kpi-card" style={{ '--i': 1 } as React.CSSProperties}>
            <div className="v35-card-head">
              <h3>{t.cachefy.metricContextTax}</h3>
              <span className="v35-soft-pill">{ov ? `${ov.turnCount} ${t.cachefy.turnsUnit}` : '—'}</span>
            </div>
            <div className="v35-kpi-row">
              <strong className="v35-big">{formatTokensCompact(ov?.avgContextTaxTokens ?? 0, lang)}</strong>
              <span className="v35-muted-sub">
                {ov ? t.cachefy.sessionsCount(ov.sessionCount) : '0'} · {formatTokensCompact(ov?.totalTokens ?? 0, lang)}
              </span>
            </div>
          </article>
        </div>

        {/* Col 5-8: Weighted Cache Hit Efficiency Card + 56px Animated Hatched Progress Bar */}
        <article className="card v35-growth-card" style={{ '--i': 2 } as React.CSSProperties}>
          <div className="v35-card-head">
            <h3>{t.cachefy.metricCacheHit}</h3>
            {visibleSources.length !== 1 && (
              <div className="mini-seg" role="tablist" aria-label={t.tools.heading}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceFilter === 'all'}
                  onClick={() => setSourceFilter('all')}
                >
                  {t.cachefy.allSources}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceFilter === 'codex'}
                  onClick={() => setSourceFilter('codex')}
                >
                  Codex
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sourceFilter === 'claude'}
                  onClick={() => setSourceFilter('claude')}
                >
                  Claude
                </button>
              </div>
            )}
          </div>

          <div className="v35-growth-num">
            <strong>
              {ov && ov.weightedCacheHitPct !== null ? `${ov.weightedCacheHitPct.toFixed(1)}%` : '—'}
            </strong>
            {ov?.overallGrade && (
              <span
                className="v35-grade-chip"
                style={{
                  color: GRADE_COLORS[ov.overallGrade].fg,
                  background: GRADE_COLORS[ov.overallGrade].bg,
                }}
              >
                {ov.overallGrade} · {Math.round(ov.avgHealthScore ?? 0)}/100
              </span>
            )}
          </div>

          {/* 56px-tall hatched Ember/Emerald animated progress bar */}
          <div className="v35-progress-track" aria-hidden="true">
            <div
              className="v35-progress-fill"
              style={{ width: `${Math.max(4, Math.min(100, ov?.weightedCacheHitPct ?? 0))}%` }}
            />
          </div>

          <div className="v35-growth-foot">
            <span className="source-mini-stat">
              <i style={{ background: SOURCE_COLORS.codex }} />
              Codex:{' '}
              <strong>
                {ov?.bySource.codex.cacheHitPct !== null && ov?.bySource.codex.cacheHitPct !== undefined
                  ? `${ov.bySource.codex.cacheHitPct.toFixed(0)}%`
                  : '—'}
              </strong>
            </span>
            <span className="source-mini-stat">
              <i style={{ background: SOURCE_COLORS.claude }} />
              Claude:{' '}
              <strong>
                {ov?.bySource.claude.cacheHitPct !== null && ov?.bySource.claude.cacheHitPct !== undefined
                  ? `${ov.bySource.claude.cacheHitPct.toFixed(0)}%`
                  : '—'}
              </strong>
            </span>
          </div>
        </article>

        {/* Col 9-12: 28-Segment Semicircular Health Arc Gauge + Share Health Card CTA */}
        <article className="card v35-volume-card" style={{ '--i': 3 } as React.CSSProperties}>
          <div className="v35-card-head">
            <h3>{t.cachefy.metricHealth}</h3>
            {detail && (
              <button type="button" className="btn-solid btn-xs" onClick={() => setShareOpen(true)}>
                {t.cachefy.shareButton}
              </button>
            )}
          </div>

          <SegmentedGauge
            valuePct={activeScore}
            heroText={activeGrade ? `${activeGrade} · ${Math.round(activeScore ?? 0)}` : '—'}
            subText={detail ? `${detail.projectName} · ${SOURCE_LABELS[detail.source]}` : t.cachefy.metricHealth}
            noteText={activeGrade ? t.cachefy.gradeCaptions[activeGrade] : t.cachefy.emptyTitle}
            noteBadge={detail ? t.cachefy.breaksBadge(detail.cacheBreakCount) : undefined}
            tone={gaugeTone}
            ariaLabel={`${t.cachefy.metricHealth}: ${activeGrade ?? 'N/A'} ${Math.round(activeScore ?? 0)}/100`}
          />
        </article>
      </div>

      {/* Empty state if no sessions match */}
      {sessions.length === 0 ? (
        <section className="card empty-well-card">
          <h2>{t.cachefy.emptyTitle}</h2>
          <p className="card-sub">{t.cachefy.emptyBody}</p>
        </section>
      ) : (
        <>
          {/* ROW 2: 5 / 7 Master-Detail Autopsy Studio (Frosted Pill List + Hatched Turn Waterfall) */}
          <div className="v35-bento-main">
            {/* Left 5 cols: Sessions Frosted Pill List (admin-dashboard-v35 .orders style) */}
            <section className="card v35-sessions-card" style={{ '--i': 4 } as React.CSSProperties}>
              <header className="v35-card-head">
                <div>
                  <h2>{t.cachefy.sessionsHeading}</h2>
                  <p className="card-sub">{t.cachefy.sessionsCount(sessions.length)}</p>
                </div>
              </header>

              <div className="v35-order-list" role="listbox" aria-label={t.cachefy.sessionsHeading}>
                {sessions.map((s, idx) => {
                  const isSel = s.sessionId === selectedId
                  const gCol = GRADE_COLORS[s.grade]
                  return (
                    <button
                      key={s.sessionId}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      className={`v35-order-row ${isSel ? 'is-selected' : ''}`}
                      style={{ '--r': idx } as React.CSSProperties}
                      onClick={() => handleSelectSession(s)}
                    >
                      <span
                        className="v35-grade-dot"
                        style={{ color: gCol.fg, background: gCol.bg }}
                      >
                        {s.grade}
                      </span>

                      <span className="v35-order-copy">
                        <strong>
                          <i className="src-dot" style={{ background: SOURCE_COLORS[s.source] }} />
                          {s.projectName}
                        </strong>
                        <small>
                          <span className="mono-inline">{s.primaryModel}</span> · {s.turnCount} {t.cachefy.turnsUnit} ·{' '}
                          {s.cacheHitPct !== null ? `${s.cacheHitPct.toFixed(0)}%` : '—'}
                        </small>
                      </span>

                      <span className={`v35-order-pill ${s.estWastedTokens > 0 ? 'is-ember' : 'is-clean'}`}>
                        {s.estWastedTokens > 0
                          ? t.cachefy.estWaste(formatTokensCompact(s.estWastedTokens, lang))
                          : `${s.healthScore}/100`}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Right 7 cols: Turn-by-Turn Context Waterfall (admin-dashboard-v35 .stats + dashboard-v14 hatched bars) */}
            <section className="card v35-waterfall-card" style={{ '--i': 5 } as React.CSSProperties}>
              <header className="v35-card-head">
                <div>
                  <h2>{t.cachefy.waterfallTitle}</h2>
                  <p className="card-sub">
                    {detail
                      ? `${SOURCE_LABELS[detail.source]} · ${detail.projectName} · ${detail.primaryModel} · ${formatDurationCompact(detail.durationSec, lang)}`
                      : t.cachefy.waterfallSub}
                  </p>
                </div>

                <div className="wf-legend">
                  <span>
                    <i className="lg-cache" />
                    {t.cachefy.legendCacheRead}
                  </span>
                  <span>
                    <i className="lg-fresh" />
                    {t.cachefy.legendFresh}
                  </span>
                  <span>
                    <i className="lg-out" />
                    {t.cachefy.legendOutput}
                  </span>
                </div>
              </header>

              {detailLoading && !detail ? (
                <div className="empty-well">{t.cachefy.loading}</div>
              ) : detail && detail.turns.length > 0 ? (
                <>
                  <div className="v35-stats-body">
                    <div className="v35-stats-lead">
                      <strong>
                        {detail.cacheHitPct !== null ? `${detail.cacheHitPct.toFixed(1)}%` : '—'}
                      </strong>
                      <p>
                        {t.cachefy.metricCacheHit} · {formatTokensCompact(detail.totalTokens, lang)}{' '}
                        {t.overview.tokensUnit}
                      </p>
                      <div className="v35-lead-pills">
                        <span
                          className="v35-grade-chip"
                          style={{
                            color: GRADE_COLORS[detail.grade].fg,
                            background: GRADE_COLORS[detail.grade].bg,
                          }}
                        >
                          {detail.grade} · {detail.healthScore}/100
                        </span>
                        {detail.cacheBreakCount > 0 && (
                          <span className="v35-break-chip">
                            ⚡ {t.cachefy.breaksBadge(detail.cacheBreakCount)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="wf-bars-scroll">
                      <div
                        className="wf-bars"
                        style={{
                          gridTemplateColumns: `repeat(${detail.turns.length}, minmax(44px, 1fr))`,
                        }}
                      >
                        {detail.turns.map((turn, i) => {
                          const total = turn.cacheRead + turn.freshInput + turn.cacheWrite + turn.output
                          const heightPct = Math.max(10, Math.round((total / peakTurnTokens) * 100))
                          const cachePct = total > 0 ? (turn.cacheRead / total) * 100 : 0
                          const freshPct = total > 0 ? ((turn.freshInput + turn.cacheWrite) / total) * 100 : 0
                          const outPct = Math.max(0, 100 - cachePct - freshPct)
                          const isSelected = activeTurn?.turnIndex === turn.turnIndex
                          const hasBreak = turn.cacheBreak !== null

                          return (
                            <button
                              key={turn.turnIndex}
                              type="button"
                              className={`wf-bar-col ${isSelected ? 'is-selected' : ''} ${hasBreak ? 'is-break' : ''}`}
                              style={{ '--i': i } as React.CSSProperties}
                              aria-pressed={isSelected}
                              onClick={() => setSelectedTurnIdx(turn.turnIndex)}
                            >
                              <span className={`wf-delta ${hasBreak ? 'is-danger' : ''}`}>
                                {hasBreak
                                  ? `⚡ -${Math.round(turn.cacheBreak!.dropPct)}%`
                                  : turn.cacheHitPct !== null
                                    ? `${Math.round(turn.cacheHitPct)}%`
                                    : '—'}
                              </span>

                              <span className="wf-bar-track">
                                <span className="wf-bar-stack" style={{ height: `${heightPct}%` }}>
                                  {outPct > 0 && <i className="wf-seg wf-seg-out" style={{ height: `${outPct}%` }} />}
                                  {freshPct > 0 && (
                                    <i className="wf-seg wf-seg-fresh" style={{ height: `${freshPct}%` }} />
                                  )}
                                  {cachePct > 0 && (
                                    <i className="wf-seg wf-seg-cache" style={{ height: `${cachePct}%` }} />
                                  )}
                                </span>
                              </span>

                              <span className="wf-bar-label">T{turn.turnIndex}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Pinned Selected Turn Inspector Strip */}
                  {activeTurn && (
                    <div className={`wf-inspector ${activeTurn.cacheBreak ? 'is-break' : ''}`}>
                      <div className="wf-insp-head">
                        <strong>
                          {t.cachefy.turnLabel(activeTurn.turnIndex)} ·{' '}
                          <span className="mono-inline">{activeTurn.model}</span>
                        </strong>
                        <span className="wf-insp-time">
                          {formatLocalDateTime(activeTurn.time, lang)}
                          {activeTurn.gapSec !== null && activeTurn.gapSec > 0
                            ? ` · ${t.cachefy.gapLabel(activeTurn.gapSec)}`
                            : ''}
                        </span>
                      </div>

                      <div className="wf-insp-grid">
                        <span>
                          <em>{t.cachefy.legendCacheRead}</em>
                          <strong style={{ color: 'var(--green)' }}>
                            {formatTokens(activeTurn.cacheRead, lang)}
                          </strong>
                        </span>
                        <span>
                          <em>{t.cachefy.legendFresh}</em>
                          <strong style={{ color: 'var(--accent)' }}>
                            {formatTokens(activeTurn.freshInput + activeTurn.cacheWrite, lang)}
                          </strong>
                        </span>
                        <span>
                          <em>{t.cachefy.legendOutput}</em>
                          <strong>{formatTokens(activeTurn.output, lang)}</strong>
                        </span>
                        <span>
                          <em>{t.tools.heading} ({activeTurn.toolCount})</em>
                          <strong className="mono-inline">{t.cachefy.toolsLabel(activeTurn.toolNames)}</strong>
                        </span>
                      </div>

                      {activeTurn.cacheBreak && (
                        <div className="wf-break-banner">
                          <strong>
                            ⚡ {t.cachefy.breakReasons[activeTurn.cacheBreak.reason]}
                          </strong>
                          <span>
                            {Math.round(activeTurn.cacheBreak.prevHitPct)}% →{' '}
                            {Math.round(activeTurn.cacheBreak.currHitPct)}% ·{' '}
                            {t.cachefy.estWaste(formatTokens(activeTurn.cacheBreak.estWastedTokens, lang))}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-well">{t.cachefy.turnDetailHint}</div>
              )}
            </section>
          </div>

          {/* ROW 3: Findings + Actionable Copyable Recommendations */}
          {detail && (
            <div className="two-col-grid">
              <section className="card" style={{ '--i': 6 } as React.CSSProperties}>
                <header className="v35-card-head">
                  <h2>{t.cachefy.findingsTitle}</h2>
                  <span className="v35-soft-pill">{detail.findings.length}</span>
                </header>

                {detail.findings.length === 0 ? (
                  <div className="empty-well empty-well-ok">{t.cachefy.findingsEmpty}</div>
                ) : (
                  <ul className="autopsy-list">
                    {detail.findings.map((f: AutopsyFinding, idx: number) => (
                      <li
                        key={f.id}
                        className={`autopsy-item sev-${f.severity}`}
                        style={{ '--r': idx } as React.CSSProperties}
                      >
                        <div className="autopsy-item-head">
                          <span className={`sev-pill sev-${f.severity}`}>
                            {t.cachefy.severityLabels[f.severity]}
                          </span>
                          <span className="kind-pill">{t.cachefy.findingKindLabels[f.kind]}</span>
                          <button
                            type="button"
                            className="turn-jump-pill"
                            onClick={() => setSelectedTurnIdx(f.turnStart)}
                          >
                            {f.turnStart === f.turnEnd ? `T${f.turnStart}` : `T${f.turnStart}–T${f.turnEnd}`}
                          </button>
                          <strong className="waste-val">
                            {t.cachefy.estWaste(formatTokensCompact(f.estWastedTokens, lang))}
                          </strong>
                        </div>
                        <strong className="autopsy-item-title">{t.cachefy.findingTitle(f.kind, f.params)}</strong>
                        <p className="autopsy-item-body">
                          {t.cachefy.findingBody(f.kind, f.params, f.turnStart, f.turnEnd)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card" style={{ '--i': 7 } as React.CSSProperties}>
                <header className="v35-card-head">
                  <h2>{t.cachefy.recommendationsTitle}</h2>
                  <span className="v35-soft-pill">{detail.recommendations.length}</span>
                </header>

                {detail.recommendations.length === 0 ? (
                  <div className="empty-well empty-well-ok">{t.cachefy.recommendationsEmpty}</div>
                ) : (
                  <ul className="autopsy-list">
                    {detail.recommendations.map((rec: AutopsyRecommendation, idx: number) => (
                      <li
                        key={rec.id}
                        className="autopsy-item rec-item"
                        style={{ '--r': idx } as React.CSSProperties}
                      >
                        <div className="autopsy-item-head">
                          <span className={`sev-pill sev-${rec.severity}`}>
                            {t.cachefy.severityLabels[rec.severity]}
                          </span>
                          <strong className="save-val">
                            {t.cachefy.estSave(formatTokensCompact(rec.estSavableTokens, lang))}
                          </strong>
                        </div>
                        <strong className="autopsy-item-title">
                          {t.cachefy.actionTitle(rec.actionCode, rec.params)}
                        </strong>
                        <p className="autopsy-item-body">
                          {t.cachefy.actionBody(rec.actionCode, rec.params)}
                        </p>
                        {rec.copySnippet && (
                          <div className="snippet-box">
                            <code>{rec.copySnippet}</code>
                            <button
                              type="button"
                              className="btn-solid btn-xs"
                              onClick={() => void handleCopySnippet(rec)}
                            >
                              {copiedId === rec.id ? t.cachefy.copiedSnippet : t.cachefy.copySnippet}
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {shareOpen && detail && (
        <SessionHealthModal metrics={detail.shareMetrics} mode={detail.mode} lang={lang} t={t} onClose={() => setShareOpen(false)} />
      )}
    </div>
  )
}
