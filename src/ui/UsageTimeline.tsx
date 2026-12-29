import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Granularity, ReportBucket, Source, SourcePeriodComparison } from '../contract.js'
import {
  formatBucketSpan,
  formatBucketTick,
  formatTokens,
  formatTokensCompact,
  type Lang,
  type Messages,
} from './i18n.js'
import { PALETTE, SOURCE_COLORS, SOURCE_LABELS } from './themes.js'

export type TimelineMode = 'usage' | 'cumulative' | 'tools'

interface UsageTimelineProps {
  buckets: ReportBucket[]
  granularity: Granularity
  visibleSources: Source[]
  previous: SourcePeriodComparison | null
  rangeLabel: string
  lang: Lang
  t: Messages
  onSelectBucket: (bucket: ReportBucket) => void
}

function niceUpperBound(maxValue: number): number {
  if (maxValue <= 0) return 1000
  const rawStep = maxValue / 4
  const exp = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const frac = rawStep / exp
  const niceStep =
    frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 3 ? 3 : frac <= 4 ? 4 : frac <= 5 ? 5 : 10
  return Math.round(niceStep * exp * 4)
}

function smoothSegments(points: { x: number; y: number }[]): string {
  if (!points.length) return ''
  if (points.length === 1) return `M${points[0].x} ${points[0].y}`
  let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const cur = points[i]
    const mx = (prev.x + cur.x) / 2
    d += ` C${mx.toFixed(1)} ${prev.y.toFixed(1)} ${mx.toFixed(1)} ${cur.y.toFixed(1)} ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`
  }
  return d
}

export function UsageTimeline({
  buckets,
  granularity,
  visibleSources,
  previous,
  rangeLabel,
  lang,
  t,
  onSelectBucket,
}: UsageTimelineProps) {
  const uid = useId().replace(/:/g, '')
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 640, height: 248 })
  const [mode, setMode] = useState<TimelineMode>('usage')
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      const w = Math.max(280, Math.round(rect.width))
      const h = Math.max(210, Math.min(270, Math.round(rect.height || 248)))
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Compute exact filtered series strictly respecting selected sources (including measured 0-token events!)
  const points = useMemo(() => {
    let runCur = 0
    let runPrev = 0
    return buckets.map((b, idx) => {
      const curTokens = visibleSources.reduce((s, src) => s + b.bySource[src], 0)
      const curEvents = visibleSources.reduce((s, src) => s + b.eventsBySource[src], 0)
      const hasData = visibleSources.some((src) => b.hasDataBySource[src])
      runCur += curTokens

      const hasPrevSlot = b.prevBySource !== null
      const prevTokens = hasPrevSlot ? visibleSources.reduce((s, src) => s + b.prevBySource![src], 0) : null
      const prevHasData = hasPrevSlot && visibleSources.some((src) => b.prevHasDataBySource[src])
      if (prevTokens !== null) runPrev += prevTokens

      return {
        idx,
        bucket: b,
        curTokens,
        curEvents,
        hasData,
        cumCur: runCur,
        prevTokens,
        prevHasData,
        cumPrev: prevTokens !== null ? runPrev : null,
      }
    })
  }, [buckets, visibleSources])

  const totalCurrent = points.reduce((s, p) => s + p.curTokens, 0)
  const showPrevLine =
    previous !== null &&
    previous.status !== 'hidden' &&
    points.some((p) => p.prevHasData)

  const padL = 52
  const padR = 18
  const padT = 16
  const padB = 34
  const plotW = Math.max(120, size.width - padL - padR)
  const plotH = Math.max(100, size.height - padT - padB)
  const yBase = padT + plotH

  const maxVal = useMemo(() => {
    let peak = 0
    for (const p of points) {
      if (mode === 'cumulative') {
        if (p.cumCur > peak) peak = p.cumCur
        if (showPrevLine && p.cumPrev !== null && p.cumPrev > peak) peak = p.cumPrev
      } else {
        if (p.curTokens > peak) peak = p.curTokens
        if (mode === 'usage' && showPrevLine && p.prevTokens !== null && p.prevTokens > peak) {
          peak = p.prevTokens
        }
      }
    }
    return niceUpperBound(peak)
  }, [points, mode, showPrevLine])

  const yTicks = [0, Math.round(maxVal * 0.25), Math.round(maxVal * 0.5), Math.round(maxVal * 0.75), maxVal]
  const n = Math.max(1, points.length)
  const stepX = plotW / n
  const xCenter = (i: number) => (n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW)
  const xBarCenter = (i: number) => padL + stepX * i + stepX / 2
  const xFor = (i: number) => (mode === 'tools' ? xBarCenter(i) : xCenter(i))
  const yFor = (val: number) => yBase - (val / maxVal) * plotH

  const primarySeriesColor =
    visibleSources.length === 1 ? SOURCE_COLORS[visibleSources[0]] : PALETTE.seriesIris

  const areaRuns = useMemo(() => {
    const runs: { x: number; y: number; idx: number }[][] = []
    let cur: { x: number; y: number; idx: number }[] = []
    for (const p of points) {
      if (p.hasData) {
        cur.push({ x: xCenter(p.idx), y: yFor(p.curTokens), idx: p.idx })
      } else if (cur.length) {
        runs.push(cur)
        cur = []
      }
    }
    if (cur.length) runs.push(cur)
    return runs
  }, [points, size.width, size.height, maxVal])

  const prevRuns = useMemo(() => {
    if (!showPrevLine) return []
    if (mode === 'cumulative') {
      const pts = points.map((p) => ({ x: xCenter(p.idx), y: yFor(p.cumPrev ?? 0) }))
      return pts.length ? [pts] : []
    }
    const runs: { x: number; y: number }[][] = []
    let cur: { x: number; y: number }[] = []
    for (const p of points) {
      if (p.prevHasData && p.prevTokens !== null) {
        cur.push({ x: xCenter(p.idx), y: yFor(p.prevTokens) })
      } else if (cur.length) {
        runs.push(cur)
        cur = []
      }
    }
    if (cur.length) runs.push(cur)
    return runs
  }, [points, showPrevLine, mode, size.width, size.height, maxVal])

  const cumulativeStepPath = useMemo(() => {
    if (!points.length) return ''
    const segs: string[] = []
    for (let i = 0; i < points.length; i++) {
      const x = xCenter(i)
      const y = yFor(points[i].cumCur)
      if (i === 0) segs.push(`M${x.toFixed(1)} ${yBase.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)}`)
      else {
        const prevY = yFor(points[i - 1].cumCur)
        segs.push(`L${x.toFixed(1)} ${prevY.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)}`)
      }
    }
    return segs.join(' ')
  }, [points, size.width, size.height, maxVal])

  const lastDataPoint = useMemo(() => {
    for (let i = points.length - 1; i >= 0; i--) {
      if (mode === 'cumulative' || points[i].hasData) {
        return {
          x: xCenter(i),
          y: yFor(mode === 'cumulative' ? points[i].cumCur : points[i].curTokens),
        }
      }
    }
    return null
  }, [points, mode, size.width, size.height, maxVal])

  const maxXLabels = size.width < 420 ? 4 : size.width < 600 ? 6 : 8
  const xLabelStep = Math.max(1, Math.ceil(n / maxXLabels))

  const activePoint = activeIdx !== null ? points[activeIdx] : null
  const activeX = activeIdx !== null ? xFor(activeIdx) : 0
  const tipOnLeft = activeX > size.width * 0.56

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!points.length) return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      setActiveIdx((cur) => (cur === null ? 0 : Math.min(points.length - 1, cur + 1)))
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setActiveIdx((cur) => (cur === null ? points.length - 1 : Math.max(0, cur - 1)))
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (activeIdx !== null && points[activeIdx]) {
        e.preventDefault()
        onSelectBucket(points[activeIdx].bucket)
      }
    } else if (e.key === 'Escape') {
      setActiveIdx(null)
    }
  }

  const prevHeadline =
    previous && previous.status === 'ok' && previous.deltaPct !== null
      ? `${previous.deltaTokens > 0 ? '+' : ''}${previous.deltaPct}%`
      : previous?.status === 'new'
        ? t.overview.deltaNew
        : t.overview.deltaNoComparison

  return (
    <section className="card timeline-card" aria-label={t.overview.timelineTitle}>
      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19h16M6 15l4-4 4 2 4-6" />
            </svg>
          </span>
          <div>
            <h2>{t.overview.timelineTitle}</h2>
            <p className="card-sub">{rangeLabel}</p>
          </div>
        </div>

        <div className="mini-seg" role="tablist" aria-label={t.overview.timelineTitle}>
          <button type="button" role="tab" aria-selected={mode === 'usage'} onClick={() => setMode('usage')}>
            {t.overview.timelineTabUsage}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'cumulative'}
            onClick={() => setMode('cumulative')}
          >
            {t.overview.timelineTabCumulative}
          </button>
          <button type="button" role="tab" aria-selected={mode === 'tools'} onClick={() => setMode('tools')}>
            {t.overview.timelineTabTools}
          </button>
        </div>
      </header>

      <div className="timeline-meta-row">
        <div className="timeline-kpis">
          <div>
            <span className="micro-label">{t.overview.timelineCurrent}</span>
            <strong className="serif-num">{formatTokensCompact(totalCurrent, lang)}</strong>
          </div>
          {previous && previous.status !== 'hidden' && (
            <>
              <div>
                <span className="micro-label">{t.overview.timelinePrevious}</span>
                <strong className="serif-num muted-num">
                  {previous.status === 'insufficient' ? '—' : formatTokensCompact(previous.totalTokens, lang)}
                </strong>
              </div>
              <div>
                <span className="micro-label">{t.overview.timelineDiff}</span>
                <strong className="serif-num neutral-delta">{prevHeadline}</strong>
              </div>
            </>
          )}
        </div>

        <div className="timeline-legend">
          {mode === 'tools' ? (
            visibleSources.map((src) => (
              <span key={src} className="legend-pill">
                <i style={{ background: SOURCE_COLORS[src] }} />
                {SOURCE_LABELS[src]}
              </span>
            ))
          ) : (
            <>
              <span className="legend-pill">
                <i className="legend-line" style={{ background: primarySeriesColor }} />
                {mode === 'cumulative' ? t.overview.timelineTabCumulative : t.overview.timelineCurrent}
              </span>
              {showPrevLine && (
                <span className="legend-pill">
                  <i className="legend-dashed" />
                  {t.overview.timelinePrevious}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Millimeter Graph Paper Plot Container (Iris cool paper) */}
      <div
        className="graph-paper-wrap"
        ref={wrapRef}
        tabIndex={0}
        role="application"
        aria-label={`${t.overview.timelineTitle} — ${t.overview.timelineClickHint}`}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => setActiveIdx(null)}
      >
        <svg width={size.width} height={size.height} className="timeline-svg">
          <defs>
            <pattern id={`${uid}-minor`} width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(90, 67, 230, 0.065)" strokeWidth="0.7" />
            </pattern>
            <pattern id={`${uid}-major`} width="50" height="50" patternUnits="userSpaceOnUse">
              <rect width="50" height="50" fill={`url(#${uid}-minor)`} />
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(90, 67, 230, 0.13)" strokeWidth="0.9" />
            </pattern>
            <linearGradient id={`${uid}-wash`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primarySeriesColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={primarySeriesColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <rect x={padL} y={padT} width={plotW} height={plotH} rx={8} fill="#FAF9FE" />
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            rx={8}
            fill={`url(#${uid}-major)`}
            stroke={PALETTE.line}
            strokeWidth="1"
          />

          {yTicks.map((tv) => {
            const ty = yFor(tv)
            return (
              <g key={tv}>
                <line x1={padL} x2={padL + plotW} y1={ty} y2={ty} stroke="rgba(106, 100, 138, 0.14)" strokeWidth="1" />
                <text x={padL - 8} y={ty} dy="0.34em" textAnchor="end" className="axis-label">
                  {formatTokensCompact(tv, lang)}
                </text>
              </g>
            )
          })}

          {mode !== 'tools' &&
            prevRuns.map((run, rIdx) =>
              run.length > 1 ? (
                <path
                  key={`prev-${rIdx}`}
                  d={smoothSegments(run)}
                  fill="none"
                  stroke={PALETTE.muted}
                  strokeWidth="1.6"
                  strokeDasharray="5 4"
                  opacity="0.82"
                />
              ) : (
                <circle key={`prev-dot-${rIdx}`} cx={run[0].x} cy={run[0].y} r={3} fill={PALETTE.muted} opacity="0.78" />
              ),
            )}

          {mode === 'usage' &&
            areaRuns.map((run, rIdx) => {
              if (run.length === 1) {
                return (
                  <g key={`run-${rIdx}`}>
                    <line
                      x1={run[0].x}
                      y1={yBase}
                      x2={run[0].x}
                      y2={run[0].y}
                      stroke={primarySeriesColor}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx={run[0].x} cy={run[0].y} r={4.5} fill={PALETTE.card} stroke={primarySeriesColor} strokeWidth="2.2" />
                  </g>
                )
              }
              const line = smoothSegments(run)
              const last = run[run.length - 1]
              const first = run[0]
              const area = `${line} L${last.x.toFixed(1)} ${yBase.toFixed(1)} L${first.x.toFixed(1)} ${yBase.toFixed(1)} Z`
              return (
                <g key={`run-${rIdx}`}>
                  <path d={area} fill={`url(#${uid}-wash)`} />
                  <path d={line} fill="none" stroke={primarySeriesColor} strokeWidth="2.3" strokeLinecap="round" />
                </g>
              )
            })}

          {mode === 'cumulative' && cumulativeStepPath && (
            <>
              <path
                d={`${cumulativeStepPath} L${xCenter(points.length - 1).toFixed(1)} ${yBase.toFixed(1)} Z`}
                fill={`url(#${uid}-wash)`}
              />
              <path d={cumulativeStepPath} fill="none" stroke={primarySeriesColor} strokeWidth="2.2" />
            </>
          )}

          {mode === 'tools' &&
            points.map((p) => {
              const bw = Math.max(6, Math.min(28, stepX * 0.62))
              const bx = xBarCenter(p.idx) - bw / 2
              if (!p.hasData) {
                return (
                  <rect
                    key={`gap-${p.idx}`}
                    x={bx}
                    y={yBase - 4}
                    width={bw}
                    height={4}
                    rx={2}
                    fill={PALETTE.soft2}
                  />
                )
              }
              if (p.curTokens === 0) {
                return (
                  <rect
                    key={`zero-${p.idx}`}
                    x={bx}
                    y={yBase - 3}
                    width={bw}
                    height={3}
                    rx={1.5}
                    fill={primarySeriesColor}
                  />
                )
              }
              let curY = yBase
              return (
                <g key={`bar-${p.idx}`}>
                  {visibleSources.map((src) => {
                    const val = p.bucket.bySource[src]
                    if (val <= 0) return null
                    const h = Math.max(2, (val / maxVal) * plotH)
                    const top = curY - h
                    curY = top - 1
                    return (
                      <rect
                        key={src}
                        x={bx}
                        y={top}
                        width={bw}
                        height={h}
                        rx={3}
                        fill={SOURCE_COLORS[src]}
                      />
                    )
                  })}
                </g>
              )
            })}

          {mode !== 'tools' && lastDataPoint && (
            <g>
              <circle cx={lastDataPoint.x} cy={lastDataPoint.y} r={6} fill={PALETTE.card} stroke={primarySeriesColor} strokeWidth="2.4" />
              <circle cx={lastDataPoint.x} cy={lastDataPoint.y} r={2.2} fill={primarySeriesColor} />
            </g>
          )}

          {points.map((p) => {
            const xLeft = mode === 'tools' ? padL + stepX * p.idx : Math.max(padL, xCenter(p.idx) - stepX / 2)
            const wCol = mode === 'tools' ? stepX : Math.max(8, stepX)
            const isActive = activeIdx === p.idx
            return (
              <g key={`hit-${p.idx}`}>
                {isActive && (
                  <line
                    x1={xFor(p.idx)}
                    x2={xFor(p.idx)}
                    y1={padT}
                    y2={yBase}
                    stroke={PALETTE.solid}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}
                {isActive && mode !== 'tools' && (p.hasData || mode === 'cumulative') && (
                  <circle
                    cx={xCenter(p.idx)}
                    cy={yFor(mode === 'cumulative' ? p.cumCur : p.curTokens)}
                    r={5.5}
                    fill={PALETTE.card}
                    stroke={primarySeriesColor}
                    strokeWidth="2.6"
                  />
                )}
                <rect
                  x={xLeft}
                  y={padT}
                  width={wCol}
                  height={plotH}
                  fill="transparent"
                  className="chart-hit-col"
                  onMouseEnter={() => setActiveIdx(p.idx)}
                  onClick={() => onSelectBucket(p.bucket)}
                />
              </g>
            )
          })}

          {points.map((p) => {
            const show = p.idx % xLabelStep === 0 || p.idx === points.length - 1
            if (!show) return null
            if (p.idx !== points.length - 1 && points.length - 1 - p.idx < Math.ceil(xLabelStep * 0.55)) return null
            return (
              <text
                key={`x-${p.idx}`}
                x={xFor(p.idx)}
                y={size.height - 10}
                textAnchor={p.idx === 0 ? 'start' : p.idx === points.length - 1 ? 'end' : 'middle'}
                className="axis-label"
              >
                {formatBucketTick(p.bucket.start, granularity, lang)}
              </text>
            )
          })}
        </svg>

        {activePoint && (
          <div
            className="chart-tooltip"
            style={{
              left: `${Math.max(12, Math.min(size.width - 12, activeX + (tipOnLeft ? -14 : 14)))}px`,
              top: '14px',
              transform: tipOnLeft ? 'translateX(-100%)' : 'none',
            }}
          >
            <div className="tooltip-head">
              {formatBucketSpan(activePoint.bucket.start, activePoint.bucket.end, granularity, lang)}
            </div>
            {!activePoint.hasData && mode !== 'cumulative' ? (
              <div className="tooltip-empty">{t.overview.kpiNoData}</div>
            ) : (
              <>
                {visibleSources.map((src) => (
                  <div className="tooltip-row" key={src}>
                    <i style={{ background: SOURCE_COLORS[src] }} />
                    <span>{SOURCE_LABELS[src]}</span>
                    <em>{formatTokens(activePoint.bucket.bySource[src], lang)}</em>
                  </div>
                ))}
                <div className="tooltip-row tooltip-total">
                  <span>{mode === 'cumulative' ? t.overview.timelineTabCumulative : t.records.colTokens}</span>
                  <em>
                    {formatTokens(mode === 'cumulative' ? activePoint.cumCur : activePoint.curTokens, lang)}
                  </em>
                </div>
                {showPrevLine && activePoint.prevTokens !== null && (
                  <div className="tooltip-row tooltip-muted">
                    <span>{t.overview.timelinePrevious}</span>
                    <em>
                      {formatTokens(
                        mode === 'cumulative' ? (activePoint.cumPrev ?? 0) : activePoint.prevTokens,
                        lang,
                      )}
                    </em>
                  </div>
                )}
              </>
            )}
            <div className="tooltip-cta">{t.overview.timelineClickHint}</div>
          </div>
        )}
      </div>

      <footer className="card-foot-note">
        <span>
          {mode === 'cumulative' ? t.overview.timelineCumulativeNote : t.overview.timelineGapHint}
        </span>
      </footer>
    </section>
  )
}
