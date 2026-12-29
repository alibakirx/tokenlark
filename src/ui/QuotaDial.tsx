import { useId, useMemo, useState } from 'react'
import type { CodexQuotaWindow, QuotaRow } from '../contract.js'
import { formatLocalDateTime, formatRelativeUntil, type Lang, type Messages } from './i18n.js'
import { PALETTE } from './themes.js'

export interface DialQuotaItem extends QuotaRow {
  expired?: boolean
}

interface QuotaDialProps {
  sample: boolean
  items: DialQuotaItem[]
  capturedAt: string | null
  checking: boolean
  stale: boolean
  error: boolean
  codexQuota?: CodexQuotaWindow[] | null
  lang: Lang
  t: Messages
  onCheck: () => void
  onOpenLimits?: () => void
  compact?: boolean
}

const SLOTS: { group: string; shortGroup: string; compactGroup: string; window: '5h' | 'week' }[] = [
  { group: 'Gemini Models', shortGroup: 'Gemini', compactGroup: 'Gemini', window: '5h' },
  { group: 'Gemini Models', shortGroup: 'Gemini', compactGroup: 'Gemini', window: 'week' },
  { group: 'Claude and GPT models', shortGroup: 'Claude & GPT', compactGroup: 'Claude/GPT', window: '5h' },
  { group: 'Claude and GPT models', shortGroup: 'Claude & GPT', compactGroup: 'Claude/GPT', window: 'week' },
]

function toneColor(remaining: number | null): string {
  if (remaining === null) return PALETTE.muted
  if (remaining < 25) return PALETTE.red
  if (remaining < 60) return PALETTE.amberDot
  return PALETTE.seriesOlive
}

function dialPoint(cx: number, cy: number, r: number, valuePct: number) {
  const deg = 135 + (Math.max(0, Math.min(100, valuePct)) / 100) * 270
  const rad = (deg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad), deg }
}

function arcPath(cx: number, cy: number, r: number, startVal: number, endVal: number): string {
  const p1 = dialPoint(cx, cy, r, startVal)
  const p2 = dialPoint(cx, cy, r, endVal)
  const sweepDeg = ((endVal - startVal) / 100) * 270
  const large = sweepDeg > 180 ? 1 : 0
  return `M${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
}

export function QuotaDial({
  sample,
  items,
  capturedAt,
  checking,
  stale,
  error,
  lang,
  t,
  onCheck,
  onOpenLimits,
  compact = false,
}: QuotaDialProps) {
  const uid = useId().replace(/:/g, '')
  const [selectedGroup, setSelectedGroup] = useState<string>('Claude and GPT models')
  const [selectedWindow, setSelectedWindow] = useState<'5h' | 'week'>('5h')

  const activeItem = useMemo(() => {
    const exact = items.find((i) => i.group === selectedGroup && i.window === selectedWindow)
    if (exact) return exact
    return items[0] ?? null
  }, [items, selectedGroup, selectedWindow])

  const effectiveGroup = activeItem?.group ?? selectedGroup
  const effectiveWindow = activeItem?.window ?? selectedWindow
  const remaining = activeItem ? Math.max(0, Math.min(100, Math.round(activeItem.remaining))) : null
  const needleAngle = remaining !== null ? -135 + (remaining / 100) * 270 : -135
  const otherSlots = SLOTS.filter((s) => !(s.group === effectiveGroup && s.window === effectiveWindow))

  const cx = 120
  const cy = 120
  const ticks = useMemo(() => {
    const out: { v: number; major: boolean; mid: boolean }[] = []
    for (let v = 0; v <= 100; v += 2) {
      out.push({ v, major: v % 20 === 0, mid: v % 10 === 0 && v % 20 !== 0 })
    }
    return out
  }, [])

  const digitChars = remaining !== null ? String(remaining).padStart(3, '0').split('') : ['-', '-', '-']
  const relReset = activeItem ? formatRelativeUntil(activeItem.reset, lang) : null

  return (
    <section
      className={`card dial-card ${compact ? 'dial-compact' : ''}`}
      aria-label={t.quota.heading}
    >
      <i className="screw screw-tl" aria-hidden="true" />
      <i className="screw screw-tr" aria-hidden="true" />
      <i className="screw screw-bl" aria-hidden="true" />
      <i className="screw screw-br" aria-hidden="true" />

      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 14l4-4M4.6 18.4A9 9 0 1 1 19.4 18.4" />
              <circle cx="12" cy="14" r="1.5" />
            </svg>
          </span>
          <div>
            <h2>{t.quota.heading}</h2>
            <p className="card-sub">
              {sample
                ? t.quota.subtitleSample
                : stale
                  ? t.quota.subtitleStale
                  : error
                    ? t.quota.subtitleError
                    : activeItem
                      ? t.quota.subtitleOk
                      : t.quota.subtitleIdle}
            </p>
          </div>
        </div>

        <div className="dial-head-actions">
          {!sample && (
            <button
              type="button"
              className="btn-line btn-sm"
              disabled={checking}
              onClick={onCheck}
            >
              {checking
                ? t.quota.checkingButton
                : items.length > 0
                  ? t.quota.refreshButton
                  : t.quota.firstCheckButton}
            </button>
          )}
          {onOpenLimits && (
            <button type="button" className="btn-link" onClick={onOpenLimits}>
              {t.nav.limits}
            </button>
          )}
        </div>
      </header>

      <div className="dial-selectors">
        <div className="mini-seg" role="tablist" aria-label="Model pool">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveGroup === 'Gemini Models'}
            onClick={() => setSelectedGroup('Gemini Models')}
          >
            Gemini
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveGroup === 'Claude and GPT models'}
            onClick={() => setSelectedGroup('Claude and GPT models')}
          >
            Claude &amp; GPT
          </button>
        </div>

        <div className="mini-seg" role="tablist" aria-label="Quota window">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveWindow === '5h'}
            onClick={() => setSelectedWindow('5h')}
          >
            {t.quota.short5h}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveWindow === 'week'}
            onClick={() => setSelectedWindow('week')}
          >
            {t.quota.shortWeek}
          </button>
        </div>
      </div>

      {/* Real SVG 0-100 Analog Gauge (Cool silver-indigo bezel, iris-lime accents) */}
      <div className="dial-stage">
        <svg
          className="dial-svg"
          viewBox="0 0 240 240"
          role="img"
          aria-label={
            remaining !== null
              ? `${effectiveGroup} (${effectiveWindow === '5h' ? t.quota.window5h : t.quota.windowWeek}): ${remaining}% ${t.quota.remaining}`
              : t.quota.emptyPrompt
          }
        >
          <defs>
            <linearGradient id={`${uid}-bezel`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F5F4FC" />
              <stop offset="50%" stopColor="#D3CEE8" />
              <stop offset="100%" stopColor="#A69FC7" />
            </linearGradient>
            <linearGradient id={`${uid}-inner`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DFDBEF" />
              <stop offset="100%" stopColor="#FEFEFF" />
            </linearGradient>
            <radialGradient id={`${uid}-face`} cx="50%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#FEFEFF" />
              <stop offset="78%" stopColor="#F5F3FC" />
              <stop offset="100%" stopColor="#E7E3F6" />
            </radialGradient>
            <radialGradient id={`${uid}-hub`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ECE9FF" />
              <stop offset="55%" stopColor="#5A43E6" />
              <stop offset="100%" stopColor="#221A5C" />
            </radialGradient>
            <filter id={`${uid}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#140E3C" floodOpacity="0.18" />
            </filter>
          </defs>

          <circle cx={cx} cy={cy} r="106" fill={`url(#${uid}-bezel)`} filter={`url(#${uid}-shadow)`} />
          <circle cx={cx} cy={cy} r="98" fill={`url(#${uid}-inner)`} />
          <circle cx={cx} cy={cy} r="94" fill={`url(#${uid}-face)`} stroke={PALETTE.line} strokeWidth="1" />

          {/* Colored range track: Low (crimson) / Mid (amber) / High (olive-lime) */}
          <path d={arcPath(cx, cy, 82, 0, 25)} fill="none" stroke="rgba(200, 40, 63, 0.34)" strokeWidth="7" strokeLinecap="round" />
          <path d={arcPath(cx, cy, 82, 26, 59)} fill="none" stroke="rgba(232, 169, 14, 0.38)" strokeWidth="7" strokeLinecap="round" />
          <path d={arcPath(cx, cy, 82, 60, 100)} fill="none" stroke="rgba(111, 154, 14, 0.36)" strokeWidth="7" strokeLinecap="round" />

          {remaining !== null && remaining > 0 && (
            <path
              d={arcPath(cx, cy, 82, 0, remaining)}
              fill="none"
              stroke={toneColor(remaining)}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          )}

          {ticks.map(({ v, major, mid }) => {
            const outer = dialPoint(cx, cy, 89, v)
            const inner = dialPoint(cx, cy, major ? 76 : mid ? 80 : 83, v)
            return (
              <line
                key={v}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={major ? PALETTE.ink : PALETTE.muted}
                strokeWidth={major ? 1.8 : mid ? 1.2 : 0.75}
                strokeLinecap="round"
              />
            )
          })}

          {[0, 20, 40, 60, 80, 100].map((val) => {
            const pt = dialPoint(cx, cy, 62, val)
            return (
              <text
                key={val}
                x={pt.x}
                y={pt.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="dial-numeral"
              >
                {val}
              </text>
            )
          })}

          <text x={cx} y={cy + 36} textAnchor="middle" className="dial-caption">
            {t.quota.dialCaption}
          </text>
          <text x={cx} y={cy + 50} textAnchor="middle" className="dial-subcaption">
            {t.quota.dialSubCaption}
          </text>

          <g
            className="dial-needle-group"
            style={{ transform: `rotate(${needleAngle}deg)`, transformOrigin: `${cx}px ${cy}px` }}
          >
            <line x1={cx} y1={cy + 16} x2={cx} y2={cy - 75} stroke="rgba(22, 18, 47, 0.2)" strokeWidth="4" strokeLinecap="round" transform="translate(1.5, 2)" />
            <polygon points={`${cx - 2.6},${cy + 15} ${cx + 2.6},${cy + 15} ${cx + 1},${cy - 76} ${cx - 1},${cy - 76}`} fill={PALETTE.ink} />
            <line x1={cx} y1={cy - 18} x2={cx} y2={cy - 72} stroke={toneColor(remaining)} strokeWidth="1.3" />
          </g>

          <circle cx={cx} cy={cy} r="10.5" fill={`url(#${uid}-hub)`} stroke={PALETTE.solid} strokeWidth="1" />
          <circle cx={cx} cy={cy} r="3.4" fill={PALETTE.cta} />
        </svg>

        <div className="odometer-wrap" aria-live="polite">
          <div className="odometer-housing" role="text" aria-label={remaining !== null ? `${remaining}% ${t.quota.remaining}` : t.quota.emptyPrompt}>
            {digitChars.map((ch, idx) => (
              <span key={idx} className="odometer-drum">
                {ch}
              </span>
            ))}
            <span className="odometer-unit">%</span>
          </div>

          <div className="dial-meta-line">
            {activeItem ? (
              <>
                <span className="dial-status-text">
                  {effectiveWindow === '5h' ? t.quota.window5h : t.quota.windowWeek}
                  {relReset ? ` · ${t.quota.resetsIn(relReset)}` : activeItem.reset ? ` · ${t.quota.resets}: ${formatLocalDateTime(activeItem.reset, lang)}` : ''}
                </span>
                <div className="dial-badges">
                  {activeItem.expired && <span className="badge-warn">{t.quota.expiredBadge}</span>}
                  {stale && <span className="badge-warn">{t.quota.staleBadge}</span>}
                  {capturedAt && (
                    <span className="dial-timestamp">
                      {t.quota.checkedAt}: {formatLocalDateTime(capturedAt, lang)}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className="dial-status-text">{t.quota.emptyPrompt}</span>
            )}
          </div>
        </div>
      </div>

      <div className="dial-footer-bars" role="group" aria-label="Other Antigravity windows">
        {otherSlots.map((slot) => {
          const found = items.find((i) => i.group === slot.group && i.window === slot.window)
          const val = found ? Math.round(found.remaining) : null
          const shortWin = slot.window === '5h' ? t.quota.short5h : lang === 'tr' ? 'Hf' : 'Wk'
          const fullLabel = `${slot.shortGroup} · ${slot.window === '5h' ? t.quota.window5h : t.quota.windowWeek}`
          return (
            <button
              key={`${slot.group}-${slot.window}`}
              type="button"
              className="dial-mini-bar"
              title={fullLabel}
              aria-label={`${fullLabel}: ${val !== null ? `${val}%` : '—'}`}
              onClick={() => {
                setSelectedGroup(slot.group)
                setSelectedWindow(slot.window)
              }}
            >
              <span className="dial-mini-label">
                {slot.compactGroup} · {shortWin}
              </span>
              <strong className="dial-mini-val">{val !== null ? `${val}%` : '—'}</strong>
              <span className="dial-mini-track" aria-hidden="true">
                <i
                  style={{
                    width: `${val ?? 0}%`,
                    background: toneColor(val),
                  }}
                />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
