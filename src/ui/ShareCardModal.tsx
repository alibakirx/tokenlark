import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { WeeklyShareSummary } from '../contract.js'
import { formatLocalDayShort, formatTokens, formatTokensCompact, type Lang, type Messages } from './i18n.js'
import { PALETTE, SOURCE_COLORS, SOURCE_LABELS } from './themes.js'

interface ShareCardModalProps {
  weekly: WeeklyShareSummary
  lang: Lang
  t: Messages
  onClose: () => void
}

/**
 * Generates an exact 1080x1350 PNG strictly from the last 7 local calendar days (ending today),
 * independent of the currently open dashboard range. Zero project names, paths, or account data.
 */
export function renderShareCardPng(weekly: WeeklyShareSummary, lang: Lang, t: Messages): string {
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

  // 1. Swiss neutral shell canvas (#F4F4F4) with subtle Ember Orange radial warmth (dashboard-v14)
  ctx.fillStyle = PALETTE.shell
  ctx.fillRect(0, 0, W, H)

  const glow1 = ctx.createRadialGradient(140, 120, 40, 140, 120, 620)
  glow1.addColorStop(0, 'rgba(239, 101, 55, 0.16)')
  glow1.addColorStop(1, 'rgba(239, 101, 55, 0)')
  ctx.fillStyle = glow1
  ctx.fillRect(0, 0, W, H)

  const glow2 = ctx.createRadialGradient(W - 120, 260, 40, W - 120, 260, 560)
  glow2.addColorStop(0, 'rgba(63, 116, 246, 0.10)')
  glow2.addColorStop(1, 'rgba(63, 116, 246, 0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, W, H)

  // 2. Obsidian Hero Banner (#181818)
  const pad = 64
  const bannerGrad = ctx.createLinearGradient(pad, pad, W - pad, pad + 210)
  bannerGrad.addColorStop(0, '#1E1E20')
  bannerGrad.addColorStop(1, '#141414')
  roundRect(pad, pad, W - pad * 2, 200, 30)
  ctx.fillStyle = bannerGrad
  ctx.fill()

  // Tokenlark Ember Orange medallion + white bird
  const bx = pad + 44
  const by = pad + 56
  const tileGrad = ctx.createLinearGradient(bx, by, bx + 88, by + 88)
  tileGrad.addColorStop(0, PALETTE.accent2)
  tileGrad.addColorStop(0.5, PALETTE.accent)
  tileGrad.addColorStop(1, PALETTE.accentDeep)
  roundRect(bx, by, 88, 88, 24)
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
  ctx.font = '700 44px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('Tokenlark', bx + 114, by + 44)
  ctx.fillStyle = '#A1A1AA'
  ctx.font = '500 24px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(t.share.cardTitle, bx + 114, by + 80)

  // SAMPLE DATA stamp for Demo mode
  if (weekly.mode === 'demo') {
    roundRect(W - pad - 256, by + 18, 220, 50, 99)
    ctx.fillStyle = PALETTE.accent
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '700 21px "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(t.share.sampleWatermark, W - pad - 146, by + 50)
    ctx.textAlign = 'left'
  }

  // 3. Crisp Porcelain-Lavender Main Card
  const cardY = pad + 234
  const cardH = H - cardY - pad - 76
  roundRect(pad, cardY, W - pad * 2, cardH, 30)
  ctx.fillStyle = PALETTE.card
  ctx.fill()
  ctx.strokeStyle = PALETTE.line
  ctx.lineWidth = 2
  ctx.stroke()

  // Period header (exact 7 local calendar days) + Total Tokens
  const innerX = pad + 52
  const periodStr = `${formatLocalDayShort(weekly.startDate, lang)} – ${formatLocalDayShort(weekly.endDate, lang)}`
  ctx.fillStyle = PALETTE.muted
  ctx.font = '700 22px "Segoe UI", sans-serif'
  ctx.fillText(`${t.share.cardPeriod.toUpperCase()} · ${periodStr}`, innerX, cardY + 68)

  ctx.fillStyle = PALETTE.ink
  ctx.font = '700 92px Georgia, serif'
  ctx.fillText(formatTokens(weekly.totalTokens, lang), innerX, cardY + 168)

  ctx.fillStyle = PALETTE.muted
  ctx.font = '500 26px "Segoe UI", sans-serif'
  ctx.fillText(t.overview.tokensUnit, innerX, cardY + 210)

  // Top Tool + Usage Events cards from the EXACT same 7-calendar-day dataset
  const codexTok = weekly.bySource.codex
  const claudeTok = weekly.bySource.claude
  const topTool = codexTok >= claudeTok ? 'codex' : 'claude'
  const totalTok = Math.max(1, codexTok + claudeTok)
  const topShare = Math.round(((topTool === 'codex' ? codexTok : claudeTok) / totalTok) * 100)

  const statY = cardY + 252
  const statW = (W - pad * 2 - 104 - 28) / 2
  const drawStat = (x: number, label: string, val: string, accent: string) => {
    roundRect(x, statY, statW, 134, 20)
    ctx.fillStyle = PALETTE.soft
    ctx.fill()
    ctx.strokeStyle = PALETTE.line
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = PALETTE.muted
    ctx.font = '700 19px "Segoe UI", sans-serif'
    ctx.fillText(label.toUpperCase(), x + 28, statY + 42)
    ctx.fillStyle = accent
    ctx.font = '700 38px Georgia, serif'
    ctx.fillText(val, x + 28, statY + 98)
  }

  drawStat(
    innerX,
    t.share.cardTopTool,
    weekly.totalTokens > 0 ? `${SOURCE_LABELS[topTool]} (${topShare}%)` : '—',
    SOURCE_COLORS[topTool],
  )
  drawStat(innerX + statW + 28, t.share.cardEvents, formatTokens(weekly.totalEvents, lang), PALETTE.ink)

  // 4. 7-Local-Calendar-Day Stacked Bars (distinguishing missing day vs measured 0!)
  const chartY = statY + 180
  const chartW = W - pad * 2 - 104
  const chartH = 344

  ctx.fillStyle = PALETTE.muted
  ctx.font = '700 21px "Segoe UI", sans-serif'
  ctx.fillText(t.share.cardDailyBars.toUpperCase(), innerX, chartY - 16)

  // Compact tool legend aligned right above chart
  ctx.font = '600 18px "Segoe UI", sans-serif'
  const legendRight = innerX + chartW
  ctx.fillStyle = SOURCE_COLORS.claude
  ctx.beginPath(); ctx.arc(legendRight - 72, chartY - 23, 7, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = PALETTE.ink2
  ctx.fillText('Claude', legendRight - 58, chartY - 16)
  ctx.fillStyle = SOURCE_COLORS.codex
  ctx.beginPath(); ctx.arc(legendRight - 168, chartY - 23, 7, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = PALETTE.ink2
  ctx.fillText('Codex', legendRight - 154, chartY - 16)

  roundRect(innerX, chartY, chartW, chartH, 20)
  ctx.fillStyle = PALETTE.soft
  ctx.fill()
  ctx.strokeStyle = PALETTE.line2
  ctx.lineWidth = 1.5
  ctx.stroke()

  const days = weekly.days
  const peak = Math.max(1, ...days.map((d) => d.tokens))
  const slotW = (chartW - 64) / Math.max(1, days.length)
  const barW = Math.min(68, slotW * 0.56)

  for (let i = 0; i < days.length; i++) {
    const d = days[i]
    const cx = innerX + 32 + slotW * i + slotW / 2
    const maxH = chartH - 106
    const yBottom = chartY + chartH - 56

    if (!d.hasData) {
      // Missing day (no records) -> dashed empty well + "—"
      ctx.save()
      ctx.setLineDash([5, 4])
      roundRect(cx - barW / 2, yBottom - 16, barW, 16, 5)
      ctx.strokeStyle = PALETTE.faint
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.restore()
      ctx.fillStyle = PALETTE.muted
      ctx.font = '600 18px "Segoe UI", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('—', cx, yBottom - 24)
    } else if (d.tokens === 0) {
      // Measured zero (event recorded with 0 tokens) -> solid iris baseline + "0"
      roundRect(cx - barW / 2, yBottom - 5, barW, 5, 2.5)
      ctx.fillStyle = PALETTE.seriesIris
      ctx.fill()
      ctx.fillStyle = PALETTE.ink2
      ctx.font = '600 18px "Segoe UI", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('0', cx, yBottom - 14)
    } else {
      const h = Math.max(12, (d.tokens / peak) * maxH)
      const yTop = yBottom - h
      const codexH = (d.bySource.codex / d.tokens) * h
      const claudeH = h - codexH
      if (codexH > 0) {
        roundRect(cx - barW / 2, yBottom - codexH, barW, codexH, 10)
        ctx.fillStyle = SOURCE_COLORS.codex
        ctx.fill()
      }
      if (claudeH > 0) {
        roundRect(cx - barW / 2, yTop, barW, claudeH, 10)
        ctx.fillStyle = SOURCE_COLORS.claude
        ctx.fill()
      }
      ctx.fillStyle = PALETTE.ink
      ctx.font = '600 18px "Segoe UI", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(formatTokensCompact(d.tokens, lang), cx, yTop - 10)
    }

    ctx.fillStyle = PALETTE.muted
    ctx.font = '500 18px "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(formatLocalDayShort(d.date, lang), cx, chartY + chartH - 20)
  }
  ctx.textAlign = 'left'

  // 5. Footer GitHub URL & privacy guarantee
  const footY = H - pad - 18
  ctx.fillStyle = PALETTE.solid
  ctx.font = '700 24px "Segoe UI", sans-serif'
  ctx.fillText('github.com/alibakirx/tokenlark', pad + 10, footY)

  ctx.textAlign = 'right'
  ctx.fillStyle = PALETTE.muted
  ctx.font = '500 20px "Segoe UI", sans-serif'
  ctx.fillText(
    weekly.mode === 'demo' ? 'SAMPLE DATA · Last 7 local calendar days' : 'Privacy-safe summary · No project names',
    W - pad - 10,
    footY,
  )

  return canvas.toDataURL('image/png')
}

export function ShareCardModal({ weekly, lang, t, onClose }: ShareCardModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    setDataUrl(renderShareCardPng(weekly, lang, t))
  }, [weekly, lang, t])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t.share.title} onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h2>{t.share.title}</h2>
            <p className="card-sub">{t.share.subtitle}</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t.share.close}
          </button>
        </header>

        <div className="share-preview-box">
          {dataUrl && <img src={dataUrl} alt={t.share.cardTitle} className="share-preview-img" />}
        </div>

        <footer className="modal-foot">
          <span className="card-foot-note">{t.share.privacyNote}</span>
          {dataUrl && (
            <a
              className="btn-cta"
              href={dataUrl}
              download={`tokenlark-weekly-${weekly.mode}-${weekly.endDate}.png`}
            >
              {t.share.downloadPng}
            </a>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
