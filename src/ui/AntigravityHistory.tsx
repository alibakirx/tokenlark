import { useEffect, useMemo, useRef, useState } from 'react'
import type { QuotaReading, RangeKey } from '../contract.js'
import { formatLocalDateTime, type Lang, type Messages } from './i18n.js'
import { PALETTE } from './themes.js'

interface AntigravityHistoryProps {
  mode: 'local' | 'demo'
  range: RangeKey
  customFrom: string
  customTo: string
  history: QuotaReading[]
  totalChecks: number
  checking: boolean
  lang: Lang
  t: Messages
  onCheck: () => void
  onClearHistory: () => void
}

const SERIES_BASE = [
  { group: 'Gemini Models', window: '5h' as const, shortGroup: 'Gemini', color: PALETTE.seriesIris },
  { group: 'Gemini Models', window: 'week' as const, shortGroup: 'Gemini', color: PALETTE.seriesViolet },
  { group: 'Claude and GPT models', window: '5h' as const, shortGroup: 'Claude & GPT', color: PALETTE.seriesRose },
  { group: 'Claude and GPT models', window: 'week' as const, shortGroup: 'Claude & GPT', color: PALETTE.seriesOlive },
]

export function AntigravityHistory({
  mode,
  range,
  customFrom,
  customTo,
  history,
  totalChecks,
  checking,
  lang,
  t,
  onCheck,
  onClearHistory,
}: AntigravityHistoryProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(560)
  const [confirmClear, setConfirmClear] = useState(false)
  const [hoverTime, setHoverTime] = useState<string | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () => setWidth(Math.max(280, Math.round(el.getBoundingClientRect().width)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const seriesMeta = useMemo(
    () =>
      SERIES_BASE.map((s) => ({
        ...s,
        label: `${s.shortGroup} · ${s.window === '5h' ? t.quota.short5h : t.quota.shortWeek}`,
      })),
    [t.quota.short5h, t.quota.shortWeek],
  )

  const distinctTimes = useMemo(() => {
    return [...new Set(history.map((h) => h.capturedAt))].sort((a, b) => Date.parse(a) - Date.parse(b))
  }, [history])

  const resetLines = useMemo(() => {
    if (distinctTimes.length < 2) return []
    const minT = Date.parse(distinctTimes[0])
    const maxT = Date.parse(distinctTimes[distinctTimes.length - 1])
    const set = new Set<number>()
    for (const h of history) {
      if (!h.resetAt) continue
      const rt = Date.parse(h.resetAt)
      if (Number.isFinite(rt) && rt > minT && rt < maxT) {
        set.add(rt)
      }
    }
    return [...set].sort((a, b) => a - b)
  }, [history, distinctTimes])

  const height = 220
  const padL = 44
  const padR = 16
  const padT = 16
  const padB = 30
  const plotW = Math.max(120, width - padL - padR)
  const plotH = height - padT - padB
  const yBase = padT + plotH

  const minMs = distinctTimes.length ? Date.parse(distinctTimes[0]) : 0
  const maxMs = distinctTimes.length ? Date.parse(distinctTimes[distinctTimes.length - 1]) : 1
  const spanMs = Math.max(1, maxMs - minMs)

  const xAt = (iso: string) => padL + ((Date.parse(iso) - minMs) / spanMs) * plotW
  const xMs = (ms: number) => padL + ((ms - minMs) / spanMs) * plotW
  const yAt = (pct: number) => yBase - (Math.max(0, Math.min(100, pct)) / 100) * plotH

  const csvParams = new URLSearchParams({ mode, range })
  if (range === 'custom' && customFrom && customTo) {
    csvParams.set('from', customFrom)
    csvParams.set('to', customTo)
  }

  return (
    <section className="card history-card" aria-label={t.quota.historyTitle}>
      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2" />
            </svg>
          </span>
          <div>
            <h2>{t.quota.historyTitle}</h2>
            <p className="card-sub">{t.quota.historySubtitle}</p>
          </div>
        </div>

        <div className="card-actions">
          <a className="btn-line btn-sm" href={`/api/export/quota.csv?${csvParams.toString()}`} download>
            {t.controls.exportQuotaCsv}
          </a>
          {mode === 'local' && (
            <button type="button" className="btn-cta btn-sm" disabled={checking} onClick={onCheck}>
              {checking
                ? t.quota.checkingButton
                : totalChecks === 0
                  ? t.quota.firstCheckButton
                  : t.quota.refreshButton}
            </button>
          )}
        </div>
      </header>

      {distinctTimes.length === 0 ? (
        <div className="empty-well">
          <p>{t.quota.historyEmptyZero}</p>
        </div>
      ) : distinctTimes.length === 1 ? (
        <div className="empty-well">
          <p>{t.quota.historyEmptyOne}</p>
          <small>
            {t.quota.checkedAt}: {formatLocalDateTime(distinctTimes[0], lang)}
          </small>
        </div>
      ) : (
        <>
          <div className="timeline-legend" style={{ marginBottom: 8 }}>
            {seriesMeta.map((s) => (
              <span key={`${s.group}-${s.window}`} className="legend-pill">
                <i style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
            {resetLines.length > 0 && (
              <span className="legend-pill">
                <i className="legend-dotted" />
                {t.quota.historyResetLegend}
              </span>
            )}
          </div>

          <div className="graph-paper-wrap" ref={wrapRef} onMouseLeave={() => setHoverTime(null)}>
            <svg width={width} height={height}>
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={plotH}
                rx={8}
                fill="#FAF9FE"
                stroke={PALETTE.line}
              />

              {[0, 25, 50, 75, 100].map((tick) => {
                const ty = yAt(tick)
                return (
                  <g key={tick}>
                    <line x1={padL} x2={padL + plotW} y1={ty} y2={ty} stroke="rgba(106, 100, 138, 0.14)" />
                    <text x={padL - 8} y={ty} dy="0.33em" textAnchor="end" className="axis-label">
                      {tick}%
                    </text>
                  </g>
                )
              })}

              {resetLines.map((rt) => {
                const rx = xMs(rt)
                return (
                  <line
                    key={rt}
                    x1={rx}
                    x2={rx}
                    y1={padT}
                    y2={yBase}
                    stroke={PALETTE.seriesRose}
                    strokeWidth="1.5"
                    strokeDasharray="3 4"
                  />
                )
              })}

              {seriesMeta.map((meta) => {
                const pts = history
                  .filter((h) => h.group === meta.group && h.window === meta.window)
                  .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
                if (!pts.length) return null
                const pathD = pts
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${xAt(p.capturedAt).toFixed(1)} ${yAt(p.remaining).toFixed(1)}`)
                  .join(' ')
                return (
                  <g key={`${meta.group}-${meta.window}`}>
                    {pts.length > 1 && <path d={pathD} fill="none" stroke={meta.color} strokeWidth="2.1" />}
                    {pts.map((p) => (
                      <circle
                        key={`${p.capturedAt}-${meta.group}-${meta.window}`}
                        cx={xAt(p.capturedAt)}
                        cy={yAt(p.remaining)}
                        r={hoverTime === p.capturedAt ? 5.2 : 3.6}
                        fill={PALETTE.card}
                        stroke={meta.color}
                        strokeWidth="2"
                        onMouseEnter={() => setHoverTime(p.capturedAt)}
                      />
                    ))}
                  </g>
                )
              })}

              <text x={padL} y={height - 8} textAnchor="start" className="axis-label">
                {formatLocalDateTime(distinctTimes[0], lang)}
              </text>
              <text x={padL + plotW} y={height - 8} textAnchor="end" className="axis-label">
                {formatLocalDateTime(distinctTimes[distinctTimes.length - 1], lang)}
              </text>
            </svg>

            {hoverTime && (
              <div className="chart-tooltip" style={{ right: 14, top: 12 }}>
                <div className="tooltip-head">{formatLocalDateTime(hoverTime, lang)}</div>
                {seriesMeta.map((meta) => {
                  const found = history.find(
                    (h) => h.capturedAt === hoverTime && h.group === meta.group && h.window === meta.window,
                  )
                  if (!found) return null
                  return (
                    <div className="tooltip-row" key={`${meta.group}-${meta.window}`}>
                      <i style={{ background: meta.color }} />
                      <span>{meta.label}</span>
                      <em>{found.remaining}%</em>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      <footer className="history-footer">
        <p className="card-foot-note">{t.quota.historyAccountWarning}</p>
        {mode === 'local' && totalChecks > 0 && (
          <div className="clear-inline">
            {confirmClear ? (
              <>
                <span>{t.quota.clearQuotaConfirm}</span>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={() => {
                    setConfirmClear(false)
                    onClearHistory()
                  }}
                >
                  {t.controls.confirm}
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>
                  {t.controls.cancel}
                </button>
              </>
            ) : (
              <button type="button" className="btn-link" onClick={() => setConfirmClear(true)}>
                {t.quota.clearQuotaHistory}
              </button>
            )}
          </div>
        )}
      </footer>
    </section>
  )
}
