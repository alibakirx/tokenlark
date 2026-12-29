import { useMemo, useState } from 'react'
import type { ModelSummary, ProjectSummary, Source } from '../contract.js'
import { formatTokens, formatTokensCompact, type Lang, type Messages } from './i18n.js'
import { DONUT_PALETTE, PALETTE, SOURCE_COLORS, SOURCE_LABELS } from './themes.js'

export type DonutDimension = 'tool' | 'model' | 'project'

export interface DonutSelectPayload {
  dimension: DonutDimension
  id: string
}

interface BreakdownDonutProps {
  visibleSources: Source[]
  bySource: Record<Source, number>
  models: ModelSummary[]
  projects: ProjectSummary[]
  lang: Lang
  t: Messages
  onSelect: (payload: DonutSelectPayload) => void
}

interface SliceItem {
  id: string
  label: string
  tokens: number
  color: string
  pct: number
  isOther?: boolean
}

function roundTo100(items: { tokens: number }[]): number[] {
  const total = items.reduce((s, x) => s + x.tokens, 0)
  if (total <= 0) return items.map(() => 0)
  const exact = items.map((x) => (x.tokens / total) * 100)
  const floors = exact.map((v) => Math.floor(v))
  let rem = 100 - floors.reduce((a, b) => a + b, 0)
  const order = exact
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((a, b) => b.frac - a.frac)
  for (let k = 0; k < rem && k < order.length; k++) {
    floors[order[k].i] += 1
  }
  return floors
}

export function BreakdownDonut({
  visibleSources,
  bySource,
  models,
  projects,
  lang,
  t,
  onSelect,
}: BreakdownDonutProps) {
  const [dim, setDim] = useState<DonutDimension>('project')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [expandOther, setExpandOther] = useState(false)

  const { slices, remainingItems, total } = useMemo(() => {
    let raw: { id: string; label: string; tokens: number; color?: string }[] = []

    if (dim === 'tool') {
      raw = visibleSources
        .map((src) => ({ id: src, label: SOURCE_LABELS[src], tokens: bySource[src], color: SOURCE_COLORS[src] }))
        .filter((x) => x.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens)
    } else if (dim === 'model') {
      raw = models
        .map((m) => ({
          id: m.model,
          label: m.model,
          tokens: visibleSources.reduce((s, src) => s + m.bySource[src], 0),
        }))
        .filter((x) => x.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens)
    } else {
      raw = projects
        .map((p) => ({
          id: p.projectId,
          label: p.name,
          tokens: visibleSources.reduce((s, src) => s + p.bySource[src], 0),
        }))
        .filter((x) => x.tokens > 0)
        .sort((a, b) => b.tokens - a.tokens)
    }

    const totalVal = raw.reduce((s, x) => s + x.tokens, 0)
    const top5 = raw.slice(0, 5)
    const rest = raw.slice(5)
    const combined = [...top5]
    if (rest.length > 0) {
      combined.push({
        id: '__other__',
        label: t.overview.donutOther,
        tokens: rest.reduce((s, x) => s + x.tokens, 0),
        color: DONUT_PALETTE[5],
      })
    }

    const pcts = roundTo100(combined)
    const built: SliceItem[] = combined.map((item, idx) => ({
      id: item.id,
      label: item.label,
      tokens: item.tokens,
      color: item.color ?? DONUT_PALETTE[idx % DONUT_PALETTE.length],
      pct: pcts[idx] ?? 0,
      isOther: item.id === '__other__',
    }))

    return { slices: built, remainingItems: rest, total: totalVal }
  }, [dim, visibleSources, bySource, models, projects, t.overview.donutOther])

  const activeSlice = slices.find((s) => s.id === selectedId) ?? null
  const centerValue = activeSlice
    ? formatTokensCompact(activeSlice.tokens, lang)
    : formatTokensCompact(total, lang)
  const centerSub = activeSlice ? `${activeSlice.pct}% · ${t.overview.tokensUnit}` : t.overview.tokensUnit

  const cx = 92
  const cy = 92
  const outerR = 76
  const innerR = 52
  const nonZero = slices.filter((s) => s.tokens > 0)
  const gapDeg = nonZero.length > 1 ? 3.2 : 0

  const polar = (r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
  }

  let curAngle = -90

  const handleRowClick = (slice: SliceItem) => {
    if (slice.isOther) {
      setExpandOther((e) => !e)
      return
    }
    setSelectedId((cur) => (cur === slice.id ? null : slice.id))
    onSelect({ dimension: dim, id: slice.id })
  }

  return (
    <section className="card donut-panel" aria-label={t.overview.donutTitle}>
      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6h16l-6 7v5l-4 2v-7L4 6Z" />
            </svg>
          </span>
          <div>
            <h2>{t.overview.donutTitle}</h2>
            <p className="card-sub">{t.overview.donutSubtitle}</p>
          </div>
        </div>

        <div className="mini-seg" role="tablist" aria-label={t.overview.donutTitle}>
          <button
            type="button"
            role="tab"
            aria-selected={dim === 'tool'}
            onClick={() => { setDim('tool'); setSelectedId(null); setExpandOther(false) }}
          >
            {t.overview.donutTabTool}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dim === 'model'}
            onClick={() => { setDim('model'); setSelectedId(null); setExpandOther(false) }}
          >
            {t.overview.donutTabModel}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dim === 'project'}
            onClick={() => { setDim('project'); setSelectedId(null); setExpandOther(false) }}
          >
            {t.overview.donutTabProject}
          </button>
        </div>
      </header>

      {total <= 0 ? (
        <div className="donut-empty">{t.overview.donutEmpty}</div>
      ) : (
        <div className="donut-layout">
          <div className="donut-ring-box">
            <svg viewBox="0 0 184 184" className="donut-svg" role="img" aria-label={t.overview.donutTitle}>
              <circle cx={cx} cy={cy} r={82} fill={PALETTE.soft} stroke={PALETTE.line} strokeWidth="1" />
              <circle cx={cx} cy={cy} r={47} fill={PALETTE.card} stroke={PALETTE.line} strokeWidth="1" />

              {nonZero.length === 1 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  stroke={nonZero[0].color}
                  strokeWidth={outerR - innerR}
                  className="donut-slice"
                  onClick={() => handleRowClick(nonZero[0])}
                />
              ) : (
                slices.map((slice) => {
                  if (slice.tokens <= 0) return null
                  const span = (slice.tokens / total) * 360
                  const startA = curAngle + gapDeg / 2
                  const endA = curAngle + span - gapDeg / 2
                  curAngle += span
                  if (endA <= startA) return null

                  const isSel = selectedId === slice.id
                  const rOut = isSel ? outerR + 3 : outerR
                  const large = endA - startA > 180 ? 1 : 0
                  const p1 = polar(rOut, startA)
                  const p2 = polar(rOut, endA)
                  const p3 = polar(innerR, endA)
                  const p4 = polar(innerR, startA)
                  const d = `M${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A${rOut} ${rOut} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A${innerR} ${innerR} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`

                  return (
                    <path
                      key={slice.id}
                      d={d}
                      fill={slice.color}
                      opacity={selectedId && !isSel ? 0.42 : 1}
                      className="donut-slice"
                      onMouseEnter={() => setSelectedId(slice.id)}
                      onMouseLeave={() => setSelectedId(null)}
                      onClick={() => handleRowClick(slice)}
                    />
                  )
                })
              )}
            </svg>

            <div className="donut-center">
              <strong className="serif-num">{centerValue}</strong>
              <span>{centerSub}</span>
            </div>
          </div>

          <div className="donut-legend">
            <ul>
              {slices.map((slice) => {
                const isSel = selectedId === slice.id
                return (
                  <li key={slice.id}>
                    <button
                      type="button"
                      className="donut-legend-row"
                      data-selected={isSel ? 'true' : undefined}
                      title={`${slice.label}: ${formatTokens(slice.tokens, lang)} ${t.overview.tokensUnit}`}
                      onMouseEnter={() => setSelectedId(slice.id)}
                      onMouseLeave={() => setSelectedId(null)}
                      onClick={() => handleRowClick(slice)}
                    >
                      <i className="sphere-dot" style={{ '--dot-color': slice.color } as React.CSSProperties} />
                      <span className="donut-row-label">{slice.label}</span>
                      <span className="donut-row-right">
                        <strong>{slice.pct}%</strong>
                        <small>{formatTokensCompact(slice.tokens, lang)}</small>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>

            {expandOther && remainingItems.length > 0 && (
              <div className="donut-other-list">
                {remainingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="donut-other-item"
                    onClick={() => onSelect({ dimension: dim, id: item.id })}
                  >
                    <span>{item.label}</span>
                    <em>{formatTokensCompact(item.tokens, lang)}</em>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
