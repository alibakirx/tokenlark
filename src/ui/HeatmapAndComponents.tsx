import type { HeatmapCell, TokenComponents } from '../contract.js'
import { formatTokens, formatTokensCompact, type Lang, type Messages } from './i18n.js'
import { PALETTE } from './themes.js'

interface HeatmapCardProps {
  enabled: boolean
  cells: HeatmapCell[]
  lang: Lang
  t: Messages
  onSelectCell: (dayOfWeek: number, hour: number) => void
}

export function ActivityHeatmapCard({ enabled, cells, lang, t, onSelectCell }: HeatmapCardProps) {
  if (!enabled) return null

  const map = new Map<string, HeatmapCell>()
  let maxTok = 0
  for (const c of cells) {
    map.set(`${c.dayOfWeek}-${c.hour}`, c)
    if (c.tokens > maxTok) maxTok = c.tokens
  }

  const levelFor = (tokens: number) => {
    if (tokens <= 0 || maxTok <= 0) return 0
    const r = tokens / maxTok
    if (r < 0.25) return 1
    if (r < 0.5) return 2
    if (r < 0.78) return 3
    return 4
  }

  return (
    <section className="card heatmap-card" aria-label={t.overview.heatmapTitle}>
      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16M15 4v16M3 10h18M3 15h18" />
            </svg>
          </span>
          <div>
            <h2>{t.overview.heatmapTitle}</h2>
            <p className="card-sub">{t.overview.heatmapSubtitle}</p>
          </div>
        </div>

        <div className="heatmap-scale" aria-hidden="true">
          <span>{t.overview.heatmapLow}</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <i key={lvl} className="hm-swatch" data-lvl={lvl} />
          ))}
          <span>{t.overview.heatmapHigh}</span>
        </div>
      </header>

      <div className="heatmap-scroll">
        <div className="heatmap-grid" role="grid" aria-label={t.overview.heatmapTitle}>
          <div className="hm-corner" />
          {Array.from({ length: 24 }, (_, hr) => (
            <div className="hm-hour-head" key={hr}>
              {hr % 3 === 0 ? String(hr).padStart(2, '0') : ''}
            </div>
          ))}

          {t.weekdaysShort.map((dayLabel, dIdx) => (
            <div className="hm-row" role="row" key={dayLabel}>
              <span className="hm-day-label">{dayLabel}</span>
              {Array.from({ length: 24 }, (_, hr) => {
                const cell = map.get(`${dIdx}-${hr}`)
                const lvl = levelFor(cell?.tokens ?? 0)
                const label = `${dayLabel} ${String(hr).padStart(2, '0')}:00 — ${
                  cell ? `${formatTokens(cell.tokens, lang)} ${t.overview.tokensUnit} (${cell.events})` : t.overview.kpiNoData
                }`
                return (
                  <button
                    key={hr}
                    type="button"
                    className="hm-cell"
                    data-lvl={lvl}
                    disabled={!cell}
                    title={label}
                    aria-label={label}
                    onClick={() => cell && onSelectCell(dIdx, hr)}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

interface TokenComponentsCardProps {
  components: TokenComponents
  lang: Lang
  t: Messages
}

export function TokenComponentsCard({ components, lang, t }: TokenComponentsCardProps) {
  const hasAny = components.inputTokens !== null || components.outputTokens !== null

  const items: { label: string; value: number; color: string }[] = []
  if (components.inputTokens !== null && components.inputTokens > 0) {
    items.push({ label: t.overview.compInput, value: components.inputTokens, color: PALETTE.seriesIris })
  }
  if (components.outputTokens !== null && components.outputTokens > 0) {
    items.push({ label: t.overview.compOutput, value: components.outputTokens, color: PALETTE.seriesOlive })
  }
  if (components.claudeCacheReadTokens !== null && components.claudeCacheReadTokens > 0) {
    items.push({ label: `${t.overview.compCacheRead} (Claude)`, value: components.claudeCacheReadTokens, color: PALETTE.seriesRose })
  }
  if (components.claudeCacheWriteTokens !== null && components.claudeCacheWriteTokens > 0) {
    items.push({ label: `${t.overview.compCacheWrite} (Claude)`, value: components.claudeCacheWriteTokens, color: PALETTE.seriesIndigo })
  }

  const totalBar = items.reduce((s, x) => s + x.value, 0)
  const codexCachePct =
    components.codexInputTokens && components.codexInputTokens > 0 && components.codexCacheReadTokens !== null
      ? Math.round((components.codexCacheReadTokens / components.codexInputTokens) * 100)
      : null

  return (
    <section className="card components-card" aria-label={t.overview.componentsTitle}>
      <header className="card-head">
        <div className="card-title-group">
          <span className="recessed-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h16M4 12h10M4 17h13" />
            </svg>
          </span>
          <div>
            <h2>{t.overview.componentsTitle}</h2>
            <p className="card-sub">{t.overview.componentsSubtitle}</p>
          </div>
        </div>
      </header>

      {!hasAny || totalBar <= 0 ? (
        <div className="empty-well">{t.overview.compEmpty}</div>
      ) : (
        <>
          <div className="comp-bar" aria-hidden="true">
            {items.map((it) => (
              <i
                key={it.label}
                style={{
                  flexGrow: Math.max(1, it.value),
                  background: it.color,
                }}
              />
            ))}
          </div>

          <ul className="comp-list">
            {items.map((it) => {
              const pct = Math.round((it.value / totalBar) * 100)
              return (
                <li key={it.label}>
                  <span className="comp-name">
                    <i className="dot-swatch" style={{ background: it.color }} />
                    {it.label}
                  </span>
                  <span className="comp-val">
                    <strong>{formatTokens(it.value, lang)}</strong>
                    <em>{pct}%</em>
                  </span>
                </li>
              )
            })}
            {components.reasoningTokens !== null && components.reasoningTokens > 0 && (
              <li className="comp-subrow">
                <span className="comp-name">
                  <i className="dot-swatch" style={{ background: PALETTE.seriesViolet }} />
                  {t.overview.compReasoning}
                </span>
                <span className="comp-val">
                  <strong>{formatTokens(components.reasoningTokens, lang)}</strong>
                </span>
              </li>
            )}
          </ul>

          <div className="comp-notes">
            {codexCachePct !== null && components.codexCacheReadTokens !== null && (
              <p>{t.overview.compCodexCacheNote(codexCachePct, formatTokensCompact(components.codexCacheReadTokens, lang))}</p>
            )}
            {(components.claudeCacheReadTokens || components.claudeCacheWriteTokens) && (
              <p>
                {t.overview.compClaudeCacheNote(
                  formatTokensCompact((components.claudeCacheReadTokens ?? 0) + (components.claudeCacheWriteTokens ?? 0), lang),
                )}
              </p>
            )}
            {components.missingBreakdownEvents > 0 && (
              <p>{t.overview.compMissingNote(components.missingBreakdownEvents)}</p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
