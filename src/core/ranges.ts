import type { Granularity, RangeKey } from '../contract.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export interface ResolvedRange {
  range: RangeKey
  startMs: number
  endMs: number
  prevStartMs: number | null
  prevEndMs: number | null
  granularity: Granularity
  bucketEdges: { startMs: number; endMs: number }[]
  prevBucketEdges: { startMs: number; endMs: number }[] | null
}

function daysInLocalMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/**
 * Subtract 1 calendar month in local time, clamping month-end to the valid last day.
 * E.g. Mar 31 -> Feb 28 (or Feb 29 in leap year).
 */
export function subtractOneCalendarMonth(anchor: Date): Date {
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const targetYear = month === 0 ? year - 1 : year
  const targetMonth = month === 0 ? 11 : month - 1
  const maxDay = daysInLocalMonth(targetYear, targetMonth)
  const clampedDay = Math.min(anchor.getDate(), maxDay)
  return new Date(
    targetYear,
    targetMonth,
    clampedDay,
    anchor.getHours(),
    anchor.getMinutes(),
    anchor.getSeconds(),
    anchor.getMilliseconds(),
  )
}

export function localMidnight(anchor: Date): Date {
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0)
}

export function buildBucketEdges(
  startMs: number,
  endMs: number,
  granularity: Granularity,
): { startMs: number; endMs: number }[] {
  if (endMs <= startMs) {
    return [{ startMs, endMs: startMs + 1 }]
  }

  const edges: { startMs: number; endMs: number }[] = []

  if (granularity === '5m') {
    const step = 5 * MINUTE
    for (let t = startMs; t < endMs; t += step) {
      edges.push({ startMs: t, endMs: Math.min(endMs, t + step) })
    }
    return edges
  }

  if (granularity === '1h') {
    const step = HOUR
    for (let t = startMs; t < endMs; t += step) {
      edges.push({ startMs: t, endMs: Math.min(endMs, t + step) })
    }
    return edges
  }

  if (granularity === '1d') {
    const step = DAY
    // For rolling windows like 7d or 1mo, step cleanly in 24h chunks from startMs (or local day boundaries for multi-day)
    let cursor = startMs
    while (cursor < endMs) {
      const next = Math.min(endMs, cursor + step)
      edges.push({ startMs: cursor, endMs: next })
      cursor = next
    }
    return edges
  }

  if (granularity === '7d') {
    const step = 7 * DAY
    for (let t = startMs; t < endMs; t += step) {
      edges.push({ startMs: t, endMs: Math.min(endMs, t + step) })
    }
    return edges
  }

  // Monthly buckets ('1mo') using local calendar month transitions
  let cur = new Date(startMs)
  while (cur.getTime() < endMs) {
    const nextMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 1, 0, 0, 0, 0)
    const nextMs = Math.min(endMs, nextMonth.getTime())
    if (nextMs <= cur.getTime()) {
      edges.push({ startMs: cur.getTime(), endMs })
      break
    }
    edges.push({ startMs: cur.getTime(), endMs: nextMs })
    cur = new Date(nextMs)
  }
  return edges
}

export function chooseAdaptiveGranularity(spanMs: number): Granularity {
  if (spanMs <= 2 * HOUR) return '5m'
  if (spanMs <= 48 * HOUR) return '1h'
  if (spanMs <= 45 * DAY) return '1d'
  if (spanMs <= 270 * DAY) return '7d'
  return '1mo'
}

export function resolveRange(
  range: RangeKey,
  now: Date,
  options?: {
    customFrom?: Date | null
    customTo?: Date | null
    earliestEventMs?: number | null
  },
): ResolvedRange {
  const endMs = now.getTime()
  let startMs: number
  let granularity: Granularity
  let hasPrev = true

  switch (range) {
    case '1h':
      startMs = endMs - HOUR
      granularity = '5m'
      break
    case '24h':
      startMs = endMs - DAY
      granularity = '1h'
      break
    case 'today': {
      startMs = localMidnight(now).getTime()
      granularity = '1h'
      break
    }
    case '7d':
      startMs = endMs - 7 * DAY
      granularity = '1d'
      break
    case '1mo':
      startMs = subtractOneCalendarMonth(now).getTime()
      granularity = '1d'
      break
    case 'all': {
      const earliest = options?.earliestEventMs
      startMs = earliest != null && Number.isFinite(earliest) && earliest < endMs ? earliest : endMs - 7 * DAY
      granularity = chooseAdaptiveGranularity(endMs - startMs)
      hasPrev = false
      break
    }
    case 'custom': {
      const fromMs = options?.customFrom?.getTime()
      const toMs = options?.customTo?.getTime()
      const safeEnd = toMs != null && Number.isFinite(toMs) ? toMs : endMs
      const safeStart = fromMs != null && Number.isFinite(fromMs) && fromMs < safeEnd ? fromMs : safeEnd - DAY
      const span = safeEnd - safeStart
      granularity = chooseAdaptiveGranularity(span)
      const bucketEdges = buildBucketEdges(safeStart, safeEnd, granularity)
      const prevEndMs = safeStart
      const prevStartMs = safeStart - span
      const prevBucketEdges = bucketEdges.map((edge) => ({
        startMs: edge.startMs - span,
        endMs: edge.endMs - span,
      }))
      return {
        range,
        startMs: safeStart,
        endMs: safeEnd,
        prevStartMs,
        prevEndMs,
        granularity,
        bucketEdges,
        prevBucketEdges,
      }
    }
  }

  const bucketEdges = buildBucketEdges(startMs, endMs, granularity)

  if (!hasPrev) {
    return {
      range,
      startMs,
      endMs,
      prevStartMs: null,
      prevEndMs: null,
      granularity,
      bucketEdges,
      prevBucketEdges: null,
    }
  }

  // Equal-length previous period aligned to relative slots
  const span = Math.max(1, endMs - startMs)
  let prevStartMs: number
  let prevEndMs: number

  if (range === 'today') {
    // Compare elapsed local hours today vs exact same elapsed duration starting at yesterday's local midnight
    const yesterdayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0).getTime()
    prevStartMs = yesterdayMidnight
    prevEndMs = Math.min(startMs, yesterdayMidnight + span)
  } else {
    prevEndMs = startMs
    prevStartMs = startMs - span
  }

  const prevOffset = startMs - prevStartMs
  const prevBucketEdges = bucketEdges.map((edge) => ({
    startMs: edge.startMs - prevOffset,
    endMs: Math.min(prevEndMs, edge.endMs - prevOffset),
  }))

  return {
    range,
    startMs,
    endMs,
    prevStartMs,
    prevEndMs,
    granularity,
    bucketEdges,
    prevBucketEdges,
  }
}

export function formatLocalDateKey(ms: number): string {
  const d = new Date(ms)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
