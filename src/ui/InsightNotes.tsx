import { useState } from 'react'
import type { Report, Source, SourcePeriodComparison } from '../contract.js'
import {
  formatBucketSpan,
  formatRelativeUntil,
  formatTokensCompact,
  type Lang,
  type Messages,
} from './i18n.js'
import { NOTE_THEMES } from './themes.js'

export interface InsightNoteAction {
  kind: 'bucket' | 'project' | 'records' | 'limits'
  bucketStart?: string
  bucketEnd?: string
  projectId?: string
}

interface InsightNotesProps {
  report: Report
  visibleSources: Source[]
  visiblePrevious: SourcePeriodComparison | null
  showAntigravity: boolean
  lang: Lang
  t: Messages
  onAction: (action: InsightNoteAction) => void
}

interface BuiltNote {
  id: string
  theme: (typeof NOTE_THEMES)[number]
  kicker: string
  headline: string
  detail: string
  action: InsightNoteAction
}

export function InsightNotes({
  report,
  visibleSources,
  visiblePrevious,
  showAntigravity,
  lang,
  t,
  onAction,
}: InsightNotesProps) {
  const [collapsedMobile, setCollapsedMobile] = useState(false)

  const notes: BuiltNote[] = []
  const hasTokens = visibleSources.length > 0

  // 1. Peak time bucket
  if (hasTokens) {
    let bestBucket = null as { start: string; end: string; tokens: number } | null
    let totalVisible = 0
    for (const b of report.buckets) {
      const tok = visibleSources.reduce((s, src) => s + b.bySource[src], 0)
      totalVisible += tok
      if (tok > 0 && (!bestBucket || tok > bestBucket.tokens)) {
        bestBucket = { start: b.start, end: b.end, tokens: tok }
      }
    }
    if (bestBucket && totalVisible > 0) {
      const share = Math.round((bestBucket.tokens / totalVisible) * 100)
      notes.push({
        id: 'peak',
        theme: 'ember',
        kicker: t.overview.notePeakTitle,
        headline: formatBucketSpan(bestBucket.start, bestBucket.end, report.granularity, lang),
        detail:
          lang === 'tr'
            ? `Aralığın %${share}’i (${formatTokensCompact(bestBucket.tokens, lang)} tok) — kayıtları aç`
            : `${share}% of range (${formatTokensCompact(bestBucket.tokens, lang)} tok) — inspect slice`,
        action: { kind: 'bucket', bucketStart: bestBucket.start, bucketEnd: bestBucket.end },
      })
    }
  }

  // 2. Biggest driver or top project
  if (
    hasTokens &&
    visibleSources.length === 2 &&
    report.attribution?.topProject &&
    report.attribution.topProject.deltaTokens > 0
  ) {
    const drv = report.attribution.topProject
    const pctStr = drv.deltaPct !== null ? ` (+${drv.deltaPct}%)` : ` (${t.overview.deltaNew})`
    notes.push({
      id: 'driver',
      theme: 'cobalt',
      kicker: t.overview.noteSpikeTitle,
      headline: drv.label,
      detail: `+${formatTokensCompact(drv.deltaTokens, lang)}${pctStr}${drv.topModel ? ` · ${drv.topModel}` : ''}`,
      action: { kind: 'project', projectId: drv.id },
    })
  } else if (hasTokens) {
    const top = [...report.projects]
      .map((p) => ({
        ...p,
        visTok: visibleSources.reduce((s, src) => s + p.bySource[src], 0),
        visEv: visibleSources.reduce((s, src) => s + p.eventsBySource[src], 0),
      }))
      .filter((p) => p.visEv > 0)
      .sort((a, b) => b.visTok - a.visTok || b.visEv - a.visEv)[0]
    if (top) {
      notes.push({
        id: 'top-project',
        theme: 'cobalt',
        kicker: t.overview.topProjectsTitle.toUpperCase(),
        headline: top.name,
        detail:
          lang === 'tr'
            ? `${formatTokensCompact(top.visTok, lang)} tok · ${top.visEv} olay`
            : `${formatTokensCompact(top.visTok, lang)} tok · ${top.visEv} events`,
        action: { kind: 'project', projectId: top.projectId },
      })
    }
  }

  // 3. Period difference (uses exact active-tool comparison!)
  if (hasTokens && visiblePrevious && report.range !== 'all') {
    let headline: string
    if (visiblePrevious.status === 'ok' && visiblePrevious.deltaPct !== null) {
      const sign = visiblePrevious.deltaTokens > 0 ? '+' : ''
      headline = `${sign}${visiblePrevious.deltaPct}% (${sign}${formatTokensCompact(visiblePrevious.deltaTokens, lang)})`
    } else if (visiblePrevious.status === 'new') {
      headline = t.overview.deltaNew
    } else {
      headline = t.overview.deltaNoComparison
    }
    const missingForSelected = report.buckets.filter(
      (b) => !visibleSources.some((src) => b.hasDataBySource[src]),
    ).length
    const gapPart =
      missingForSelected > 0 ? ` · ${t.overview.deltaMissingWarn(missingForSelected)}` : ''
    notes.push({
      id: 'delta',
      theme: 'obsidian',
      kicker: t.overview.noteDeltaTitle,
      headline,
      detail: `${t.overview.deltaVsPrev}${gapPart}`,
      action: { kind: 'records' },
    })
  }

  // 4. Closest Antigravity quota window
  if (showAntigravity) {
    const latest = report.quota.antigravity.latest
    if (latest.length > 0) {
      const lowest = [...latest].sort((a, b) => a.remaining - b.remaining)[0]
      const rel = formatRelativeUntil(lowest.reset, lang)
      const shortGroup = lowest.group.includes('Gemini') ? 'Gemini' : 'Claude & GPT'
      notes.push({
        id: 'quota',
        theme: 'emerald',
        kicker: t.overview.noteQuotaTitle,
        headline: `${shortGroup} · ${lowest.window === '5h' ? t.quota.short5h : t.quota.shortWeek} (%${lowest.remaining})`,
        detail: lowest.expired
          ? t.quota.expiredBadge
          : rel
            ? t.quota.resetsIn(rel)
            : `${lowest.remaining}% ${t.quota.remaining}`,
        action: { kind: 'limits' },
      })
    } else {
      notes.push({
        id: 'quota-idle',
        theme: 'emerald',
        kicker: t.overview.noteQuotaTitle,
        headline: t.overview.noteQuotaNone,
        detail: t.overview.noteQuotaCheckHint,
        action: { kind: 'limits' },
      })
    }
  }

  if (!notes.length) return null

  return (
    <section className="notes-wrap" aria-label="Insights">
      <button
        type="button"
        className="notes-mobile-toggle"
        aria-expanded={!collapsedMobile}
        onClick={() => setCollapsedMobile((v) => !v)}
      >
        <span>{collapsedMobile ? t.overview.notesToggleShow : t.overview.notesToggleHide}</span>
        <em>{notes.length}</em>
      </button>

      <div className="notes-grid" data-collapsed={collapsedMobile ? 'true' : undefined}>
        {notes.slice(0, 4).map((note, idx) => (
          <button
            key={note.id}
            type="button"
            className={`sticky-note note-${note.theme}`}
            style={{ '--tilt': `${idx % 2 === 0 ? -0.55 : 0.5}deg` } as React.CSSProperties}
            onClick={() => onAction(note.action)}
          >
            <i className="note-tape" aria-hidden="true" />
            <span className="note-kicker">{note.kicker}</span>
            <strong className="note-headline">{note.headline}</strong>
            <span className="note-detail">{note.detail}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
