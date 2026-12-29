import { useMemo } from 'react'

interface SegmentedGaugeProps {
  /** 0..100 fill percentage */
  valuePct: number | null
  /** Big centered headline inside the semicircular arc (e.g. "73" or "46%" or "B") */
  heroText: string
  /** Smaller caption right beneath heroText */
  subText: string
  /** Bottom pill note matching admin-dashboard-v35 Customers Volume .note */
  noteText?: string
  noteBadge?: string
  /** Semantic color mode mapped onto dashboard-v14 palette */
  tone?: 'ember' | 'green' | 'amber' | 'red' | 'blue'
  /** Accessible aria-label */
  ariaLabel: string
  segments?: number
}

const TONE_RAMP: Record<NonNullable<SegmentedGaugeProps['tone']>, [string, string]> = {
  ember: ['#E04D1D', '#F68B5F'],
  green: ['#198A4B', '#4FD29A'],
  amber: ['#C48A00', '#F5C400'],
  red: ['#C92A33', '#F2666B'],
  blue: ['#2A55D4', '#6D93FF'],
}

function lerpHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t)
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t)
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t)
  return `rgb(${r}, ${g}, ${bl})`
}

/**
 * Exact 28-segment semicircular SVG arc gauge adapted from admin-dashboard-v35 ("Customers Volume")
 * and colored strictly in dashboard-v14's Ember Orange / Semantic palette with spring-staggered segments.
 */
export function SegmentedGauge({
  valuePct,
  heroText,
  subText,
  noteText,
  noteBadge,
  tone = 'ember',
  ariaLabel,
  segments = 28,
}: SegmentedGaugeProps) {
  const clamped = valuePct === null ? 0 : Math.max(0, Math.min(100, valuePct))
  const filledCount = valuePct === null ? 0 : Math.round((clamped / 100) * segments)
  const [startHex, endHex] = TONE_RAMP[tone]

  const items = useMemo(() => {
    const cx = 160
    const cy = 152
    const r = 114
    const segLen = 30
    const segThick = 7.4
    const out: { i: number; x: number; y: number; deg: number; active: boolean; fill: string }[] = []
    for (let i = 0; i < segments; i++) {
      // Semicircle from -180 deg (left) to 0 deg (right)
      const ratio = segments > 1 ? i / (segments - 1) : 0
      const angleDeg = -180 + ratio * 180
      const rad = (angleDeg * Math.PI) / 180
      const x = cx + r * Math.cos(rad)
      const y = cy + r * Math.sin(rad)
      const active = i < filledCount
      const fill = active ? lerpHex(startHex, endHex, ratio) : 'var(--soft-2)'
      out.push({ i, x, y, deg: angleDeg + 90, active, fill })
    }
    return { out, segLen, segThick }
  }, [segments, filledCount, startHex, endHex])

  return (
    <div className="v35-gauge-wrap">
      <div className="v35-gauge-box">
        <svg className="v35-gauge-svg" viewBox="0 0 320 178" role="img" aria-label={ariaLabel}>
          {items.out.map((s) => (
            <g
              key={s.i}
              className={`v35-gseg ${s.active ? 'is-active' : ''}`}
              style={{ '--i': s.i } as React.CSSProperties}
              transform={`translate(${s.x.toFixed(2)}, ${s.y.toFixed(2)}) rotate(${s.deg.toFixed(2)})`}
            >
              <rect
                x={-items.segThick / 2}
                y={-items.segLen / 2}
                width={items.segThick}
                height={items.segLen}
                rx={items.segThick / 2}
                fill={s.fill}
              />
            </g>
          ))}
        </svg>

        <div className="v35-gauge-mid">
          <strong>{heroText}</strong>
          <span>{subText}</span>
        </div>
      </div>

      {(noteText || noteBadge) && (
        <div className="v35-gauge-note">
          {noteText && <span>{noteText}</span>}
          {noteBadge && <em className={`v35-note-chip tone-${tone}`}>{noteBadge}</em>}
        </div>
      )}
    </div>
  )
}
