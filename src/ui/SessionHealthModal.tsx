import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { SessionDetail } from '../contract.js'
import { formatLocalDateTime, formatTokens, formatTokensCompact, type Lang, type Messages } from './i18n.js'
import { CACHEFY_COLORS, GRADE_COLORS, PALETTE, SOURCE_LABELS } from './themes.js'

interface SessionHealthModalProps {
  metrics: SessionDetail['shareMetrics']
  mode: SessionDetail['mode']
  lang: Lang
  t: Messages
  onClose: () => void
}

/**
 * Generates a privacy-safe 1080x1350 PNG from the share metrics and the demo flag.
 * Never includes project names, file paths, prompts, or account details.
 * Styled in the exact dashboard-v14 Obsidian + Ember Orange + Swiss White palette.
 */
export function renderSessionHealthPng(m: SessionDetail['shareMetrics'], mode: SessionDetail['mode'], lang: Lang, t: Messages): string {
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }

  // 1. Swiss neutral outer shell (#E9E9E9 -> #F4F4F4) + subtle Ember radial warmth
  ctx.fillStyle = PALETTE.shell
  ctx.fillRect(0, 0, W, H)

  const emberWash = ctx.createRadialGradient(140, 120, 40, 140, 120, 620)
  emberWash.addColorStop(0, 'rgba(239, 101, 55, 0.14)')
  emberWash.addColorStop(1, 'rgba(239, 101, 55, 0)')
  ctx.fillStyle = emberWash
  ctx.fillRect(0, 0, W, H)

  // 2. Obsidian Top Hero Banner (#181818)
  const pad = 64
  roundRect(pad, pad, W - pad * 2, 194, 30)
  ctx.fillStyle = PALETTE.solid
  ctx.fill()

  // Ember Orange Tokenlark bird tile (original 64x64 proportions)
  const bx = pad + 42
  const by = pad + 53
  const tileGrad = ctx.createLinearGradient(bx, by, bx + 88, by + 88)
  tileGrad.addColorStop(0, PALETTE.accent2)
  tileGrad.addColorStop(0.5, PALETTE.accent)
  tileGrad.addColorStop(1, PALETTE.accentDeep)
  roundRect(bx, by, 88, 88, 22)
  ctx.fillStyle = tileGrad
  ctx.fill()
  ctx.save()
  ctx.translate(bx, by)
  ctx.scale(88 / 64, 88 / 64)
  const bird = new Path2D(
    'M8 19Q16 19 21 26V38Q11 32 8 19ZM24 14Q31 15 35 22V42L17 54L24 40ZM38 40V21A8 8 0 0 1 53 17L60 20L53 23Q51 39 38 44V40ZM45 19A2 2 0 1 0 49 19A2 2 0 1 0 45 19Z',
  )
  ctx.fillStyle = '#FFFFFF'
  ctx.fill(bird, 'evenodd')
  ctx.restore()

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '700 42px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('Tokenlark · Cachefy', bx + 114, by + 43)
  ctx.fillStyle = '#A1A1AA'
  ctx.font = '500 22px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(t.cachefy.shareCardTitle, bx + 114, by + 78)

  if (mode === 'demo') {
    roundRect(W - pad - 246, by + 19, 210, 48, 99)
    ctx.fillStyle = PALETTE.accent
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(t.share.sampleWatermark, W - pad - 141, by + 50)
    ctx.textAlign = 'left'
  }

  // 3. Pure White Bento Main Card (#FFFFFF)
  const cardY = pad + 224
  const cardH = H - cardY - pad - 72
  roundRect(pad, cardY, W - pad * 2, cardH, 30)
  ctx.fillStyle = PALETTE.card
  ctx.fill()
  ctx.strokeStyle = PALETTE.line2
  ctx.lineWidth = 2
  ctx.stroke()

  const innerX = pad + 50
  const innerW = W - pad * 2 - 100

  // Meta stamp row
  ctx.fillStyle = PALETTE.muted
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(
    `${SOURCE_LABELS[m.source].toUpperCase()} · ${m.turnCount} ${t.cachefy.turnsUnit.toUpperCase()} · ${formatLocalDateTime(m.startedAt, lang)}`,
    innerX,
    cardY + 58,
  )

  // Left: Segmented Semicircular Health Arc + Score
  const gCx = innerX + 210
  const gCy = cardY + 258
  const gR = 138
  const segs = 24
  const filled = Math.round((Math.max(0, Math.min(100, m.healthScore)) / 100) * segs)
  const gradeTone = GRADE_COLORS[m.grade]

  for (let i = 0; i < segs; i++) {
    const ratio = i / (segs - 1)
    const angle = (-180 + ratio * 180) * (Math.PI / 180)
    const sx = gCx + gR * Math.cos(angle)
    const sy = gCy + gR * Math.sin(angle)
    ctx.save()
    ctx.translate(sx, sy)
    ctx.rotate(angle + Math.PI / 2)
    roundRect(-5, -18, 10, 36, 5)
    ctx.fillStyle = i < filled ? gradeTone.fg : PALETTE.soft2
    ctx.fill()
    ctx.restore()
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = PALETTE.ink
  ctx.font = '800 84px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(m.grade, gCx, gCy - 18)
  ctx.fillStyle = PALETTE.muted
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(`${Math.round(m.healthScore)} / 100`, gCx, gCy + 20)
  ctx.textAlign = 'left'

  // Right: 2x2 Key Metrics next to Gauge
  const rightX = innerX + 448
  const boxW = (innerW - 448 - 20) / 2
  const drawKpi = (x: number, y: number, label: string, val: string, accent: string, hot = false) => {
    roundRect(x, y, boxW, 114, 20)
    if (hot) {
      const hg = ctx.createLinearGradient(x, y, x + boxW, y + 114)
      hg.addColorStop(0, PALETTE.accent2)
      hg.addColorStop(0.5, PALETTE.accent)
      hg.addColorStop(1, PALETTE.accentDeep)
      ctx.fillStyle = hg
    } else {
      ctx.fillStyle = PALETTE.soft
    }
    ctx.fill()
    ctx.fillStyle = hot ? 'rgba(255,255,255,0.85)' : PALETTE.muted
    ctx.font = '700 17px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(label.toUpperCase(), x + 22, y + 36)
    ctx.fillStyle = hot ? '#FFFFFF' : accent
    ctx.font = '700 38px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(val, x + 22, y + 86)
  }

  const hitLabel = m.cacheHitPct !== null ? `${m.cacheHitPct.toFixed(1)}%` : '—'
  drawKpi(rightX, cardY + 96, t.cachefy.metricCacheHit, hitLabel, CACHEFY_COLORS.cacheRead, false)
  drawKpi(
    rightX + boxW + 20,
    cardY + 96,
    t.cachefy.metricWasted,
    formatTokensCompact(m.estWastedTokens, lang),
    PALETTE.accent,
    m.estWastedTokens > 0,
  )
  drawKpi(rightX, cardY + 228, t.cachefy.metricBreaks, String(m.cacheBreakCount), m.cacheBreakCount > 0 ? PALETTE.red : PALETTE.ink)
  drawKpi(rightX + boxW + 20, cardY + 228, t.overview.kpiTotalTokens, formatTokensCompact(m.totalTokens, lang), PALETTE.ink)

  // 4. Turn-by-Turn Context Waterfall Chart
  const chartY = cardY + 412
  const chartH = 382

  ctx.fillStyle = PALETTE.ink
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(t.cachefy.waterfallTitle, innerX, chartY - 18)

  // Legend right aligned
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif'
  const legR = innerX + innerW
  const drawLeg = (rx: number, color: string, label: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(rx, chartY - 25, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PALETTE.ink2
    ctx.fillText(label, rx + 14, chartY - 18)
  }
  drawLeg(legR - 110, CACHEFY_COLORS.output, t.cachefy.legendOutput)
  drawLeg(legR - 292, CACHEFY_COLORS.freshAndWrite, t.cachefy.legendFresh)
  drawLeg(legR - 472, CACHEFY_COLORS.cacheRead, t.cachefy.legendCacheRead)

  roundRect(innerX, chartY, innerW, chartH, 22)
  ctx.fillStyle = PALETTE.soft
  ctx.fill()
  ctx.strokeStyle = PALETTE.line2
  ctx.lineWidth = 1.5
  ctx.stroke()

  const bars = m.turnBars.slice(0, 24)
  const peak = Math.max(1, ...bars.map((b) => b.cacheRead + b.freshAndWrite + b.output))
  const padIn = 34
  const slotW = (innerW - padIn * 2) / Math.max(1, bars.length)
  const barW = Math.min(72, Math.max(14, slotW * 0.6))
  const maxBarH = chartH - 112
  const yBase = chartY + chartH - 52

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    const total = b.cacheRead + b.freshAndWrite + b.output
    const cx = innerX + padIn + slotW * i + slotW / 2
    const x0 = cx - barW / 2
    const hTot = Math.max(10, (total / peak) * maxBarH)
    const hCache = total > 0 ? (b.cacheRead / total) * hTot : 0
    const hFresh = total > 0 ? (b.freshAndWrite / total) * hTot : 0
    const hOut = Math.max(0, hTot - hCache - hFresh)

    let curY = yBase
    if (hCache > 0) {
      roundRect(x0, curY - hCache, barW, hCache, 8)
      ctx.fillStyle = CACHEFY_COLORS.cacheRead
      ctx.fill()
      curY -= hCache
    }
    if (hFresh > 0) {
      ctx.save()
      roundRect(x0, curY - hFresh, barW, hFresh, 8)
      ctx.fillStyle = CACHEFY_COLORS.freshAndWrite
      ctx.fill()
      ctx.clip()
      ctx.strokeStyle = 'rgba(255,255,255,0.34)'
      ctx.lineWidth = 2.4
      for (let d = -hFresh; d < barW + hFresh; d += 10) {
        ctx.beginPath()
        ctx.moveTo(x0 + d, curY - hFresh)
        ctx.lineTo(x0 + d - hFresh, curY)
        ctx.stroke()
      }
      ctx.restore()
      curY -= hFresh
    }
    if (hOut > 0) {
      roundRect(x0, curY - hOut, barW, hOut, 6)
      ctx.fillStyle = CACHEFY_COLORS.output
      ctx.fill()
      curY -= hOut
    }

    if (b.hasBreak) {
      roundRect(cx - 28, Math.max(chartY + 14, curY - 36), 56, 26, 99)
      ctx.fillStyle = PALETTE.redBg
      ctx.fill()
      ctx.fillStyle = PALETTE.red
      ctx.font = '800 14px "Segoe UI", system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('BREAK', cx, Math.max(chartY + 32, curY - 18))
    }

    ctx.fillStyle = PALETTE.muted
    ctx.font = '600 17px "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    if (bars.length <= 14 || i % 2 === 0 || i === bars.length - 1) {
      ctx.fillText(`T${i + 1}`, cx, chartY + chartH - 20)
    }
  }
  ctx.textAlign = 'left'

  // Privacy-safe bottom stat summary line inside card
  ctx.fillStyle = PALETTE.muted
  ctx.font = '500 20px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(
    `${formatTokens(m.totalTokens, lang)} ${t.overview.tokensUnit} · ${t.cachefy.sharePrivacyStrip}`,
    innerX,
    cardY + cardH - 36,
  )

  // 5. Footer URL
  const footY = H - pad - 18
  ctx.fillStyle = PALETTE.ink
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('github.com/alibakirx/tokenlark', pad + 10, footY)

  ctx.textAlign = 'right'
  ctx.fillStyle = PALETTE.muted
  ctx.font = '500 20px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(
    mode === 'demo' ? 'SAMPLE DATA · Tokenlark Cachefy' : '100% Local · No prompts or file paths',
    W - pad - 10,
    footY,
  )

  return canvas.toDataURL('image/png')
}

export function SessionHealthModal({ metrics, mode, lang, t, onClose }: SessionHealthModalProps) {
  const dataUrl = useMemo(() => renderSessionHealthPng(metrics, mode, lang, t), [metrics, mode, lang, t])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t.cachefy.shareTitle} onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h2>{t.cachefy.shareTitle}</h2>
            <p className="card-sub">{t.cachefy.shareSubtitle}</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t.share.close}
          </button>
        </header>

        <div className="share-preview-box">
          <img src={dataUrl} alt={t.cachefy.shareCardTitle} className="share-preview-img" />
        </div>

        <footer className="modal-foot">
          <span className="card-foot-note">{t.cachefy.sharePrivacyNote}</span>
          <a
            className="btn-cta"
            href={dataUrl}
            download={`tokenlark-cachefy-${mode}-${metrics.grade}.png`}
          >
            {t.share.downloadPng}
          </a>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
