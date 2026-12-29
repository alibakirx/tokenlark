import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type RequestListener } from 'node:http'
import { extname } from 'node:path'
import { queryQuota } from './antigravity.js'
import type { RangeKey, RetentionPolicy, Source } from './contract.js'
import { listSessions, sessionDetail } from './core/autopsy.js'
import { buildReport, DEFAULT_ROOTS, exportQuotaCsv, exportRecordsCsv, queryRecords } from './core/report.js'
import { LocalStore } from './core/store.js'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

const VALID_RANGES: RangeKey[] = ['1h', '24h', 'today', '7d', '1mo', 'all', 'custom']
const VALID_RETENTION: RetentionPolicy[] = ['30d', '90d', '365d', 'forever', 'off']

async function readJsonBody(req: IncomingMessage, maxBytes = 32_768): Promise<unknown> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) throw new Error('Body too large')
    chunks.push(buf)
  }
  if (!total) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function hasDuplicateParams(q: URLSearchParams, allowed: string[]): boolean {
  for (const k of q.keys()) {
    if (!allowed.includes(k) || q.getAll(k).length !== 1) return true
  }
  return false
}

function parseDateParam(val: string | null): Date | null {
  if (!val) return null
  const ms = Date.parse(val)
  if (!Number.isFinite(ms)) return null
  return new Date(ms)
}

export interface AppOptions {
  dev?: RequestListener
  assets?: Record<string, string>
  store?: LocalStore
  paths?: Record<Source, string>
  quotaFetcher?: typeof queryQuota
}

export function app(
  devOrOpts?: RequestListener | AppOptions,
  assetsArg?: Record<string, string>,
) {
  const opts: AppOptions =
    typeof devOrOpts === 'function' || devOrOpts === undefined
      ? { dev: devOrOpts, assets: assetsArg }
      : devOrOpts

  const dev = opts.dev
  const assets = opts.assets
  const store = opts.store ?? new LocalStore()
  const fetchQuota = opts.quotaFetcher ?? queryQuota

  let quotaInflight: ReturnType<typeof fetchQuota> | undefined
  const pendingReports = new Map<string, ReturnType<typeof buildReport>>()

  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    function fail(code: number, message?: string) {
      res.writeHead(code, message ? { 'Content-Type': 'application/json' } : undefined)
      res.end(message ? JSON.stringify({ error: message }) : undefined)
    }

    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')

    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    ) {
      return fail(403)
    }

    const { pathname, searchParams: q } = new URL(req.url || '/', 'http://' + host)

    // Protected POST endpoints
    if (pathname === '/api/antigravity') {
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-tokenlark'] !== 'quota'
      ) {
        return fail(403)
      }
      try {
        quotaInflight ??= fetchQuota().finally(() => {
          quotaInflight = undefined
        })
        const rows = await quotaInflight
        const capturedAt = new Date().toISOString()
        await store.appendQuotaReadings(
          rows.map((r) => ({
            capturedAt,
            group: r.group,
            window: r.window,
            remaining: r.remaining,
            resetAt: r.reset,
          })),
          Date.now(),
        )
        const stamped = rows.map((r) => ({ ...r, capturedAt }))
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(stamped))
      } catch {
        fail(503)
      }
      return
    }

    if (pathname === '/api/settings') {
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-tokenlark'] !== 'control'
      ) {
        return fail(403)
      }
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>
        if (!body || typeof body !== 'object') return fail(400)
        if (body.retention !== undefined && !VALID_RETENTION.includes(body.retention as RetentionPolicy)) {
          return fail(400)
        }
        const state = await store.updateSettings({
          retention: body.retention as RetentionPolicy | undefined,
          projectLabel: body.projectLabel as { projectId: string; label: string | null } | undefined,
          dailyGoal: body.dailyGoal as { enabled: boolean; tokens: number } | undefined,
          savedFilters: body.savedFilters as any,
          favoriteProjects: body.favoriteProjects as string[] | undefined,
        })
        res.setHeader('Content-Type', 'application/json')
        res.end(
          JSON.stringify({
            ok: true,
            retention: state.retention,
            dailyGoal: state.dailyGoal,
            savedFilters: state.savedFilters,
            favoriteProjects: state.favoriteProjects,
          }),
        )
      } catch {
        fail(400)
      }
      return
    }

    if (pathname === '/api/history/clear') {
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-tokenlark'] !== 'control'
      ) {
        return fail(403)
      }
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>
        const scope = body?.scope
        if (body?.confirm !== true || (scope !== 'usage' && scope !== 'quota' && scope !== 'all')) {
          return fail(400)
        }
        await store.clearHistory(scope)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: true, scope }))
      } catch {
        fail(400)
      }
      return
    }

    if (req.method !== 'GET') return fail(405)

    try {
      if (pathname === '/api/sessions' || pathname === '/api/session') {
        const list = pathname === '/api/sessions'
        const allowed = list ? ['mode', 'privacy', 'range', 'source', 'projectId'] : ['mode', 'privacy', 'id']
        if (hasDuplicateParams(q, allowed)) return fail(400)

        const mode = q.get('mode') ?? 'local'
        const privacy = q.get('privacy') ?? '1'
        if ((mode !== 'local' && mode !== 'demo') || (privacy !== '0' && privacy !== '1')) return fail(400)
        const options = { mode, privacy: privacy === '1', paths: opts.paths ?? DEFAULT_ROOTS } as const

        if (list) {
          const range = (q.get('range') ?? '7d') as RangeKey
          const source = q.get('source') ?? 'all'
          const projectId = q.get('projectId')
          if (!VALID_RANGES.includes(range) || range === 'custom' ||
            (source !== 'all' && source !== 'codex' && source !== 'claude') ||
            (projectId !== null && !/^[\w-]{1,64}$/.test(projectId))) {
            return fail(400)
          }
          const body = await listSessions({ ...options, range, source, projectId })
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
          return
        }

        const id = q.get('id')
        if (!id || !/^(?:sess_[a-f0-9]{24}|demo_sess_[a-z]+)$/.test(id)) return fail(404)
        const body = await sessionDetail(id, options)
        if (!body) return fail(404)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
        return
      }

      if (pathname === '/api/report') {
        const allowed = ['days', 'mode', 'range', 'from', 'to', 'privacy']
        if (hasDuplicateParams(q, allowed)) return fail(400)

        const mode = q.get('mode') ?? 'local'
        if (mode !== 'demo' && mode !== 'local') return fail(400)

        const daysParam = q.get('days')
        const rangeParam = q.get('range')
        const fromParam = q.get('from')
        const toParam = q.get('to')
        const privacyParam = q.get('privacy')

        // Conflicting params: cannot pass both legacy `days` and `range`/`from`/`to`
        if (daysParam !== null && (rangeParam !== null || fromParam !== null || toParam !== null)) {
          return fail(400)
        }
        if (daysParam !== null && daysParam !== '1' && daysParam !== '7') return fail(400)
        if (rangeParam !== null && !VALID_RANGES.includes(rangeParam as RangeKey)) return fail(400)
        if (privacyParam !== null && privacyParam !== '0' && privacyParam !== '1') return fail(400)

        let customFrom: Date | null = null
        let customTo: Date | null = null
        if (rangeParam === 'custom') {
          customFrom = parseDateParam(fromParam)
          customTo = parseDateParam(toParam)
          if (!customFrom || !customTo || customFrom.getTime() >= customTo.getTime()) {
            return fail(400)
          }
        } else if (fromParam !== null || toParam !== null) {
          return fail(400)
        }

        const isLegacy = rangeParam === null
        const days: 1 | 7 | undefined = isLegacy ? (daysParam === '1' ? 1 : 7) : undefined
        const range: RangeKey | undefined = rangeParam ? (rangeParam as RangeKey) : undefined
        const privacy = privacyParam !== null ? privacyParam === '1' : isLegacy

        const key = JSON.stringify([mode, days ?? null, range ?? null, fromParam, toParam, privacy])
        if (!pendingReports.has(key)) {
          pendingReports.set(
            key,
            buildReport({
              mode,
              days,
              range,
              from: customFrom,
              to: customTo,
              privacy,
              paths: opts.paths,
              store: mode === 'local' ? store : null,
              persist: mode === 'local',
            }).finally(() => pendingReports.delete(key)),
          )
        }
        const body = await pendingReports.get(key)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(body))
        return
      }

      if (pathname === '/api/records' || pathname === '/api/export.csv') {
        const allowed = [
          'mode',
          'range',
          'from',
          'to',
          'privacy',
          'view',
          'source',
          'projectId',
          'model',
          'q',
          'bucketStart',
          'bucketEnd',
          'dayOfWeek',
          'hour',
          'sort',
          'dir',
          'page',
          'pageSize',
        ]
        if (hasDuplicateParams(q, allowed)) return fail(400)

        const mode = q.get('mode') ?? 'local'
        const range = (q.get('range') ?? '24h') as RangeKey
        const view = (q.get('view') ?? 'events') as 'events' | 'summary'
        const source = (q.get('source') ?? 'all') as Source | 'all'
        const privacyParam = q.get('privacy') ?? '0'
        const sort = (q.get('sort') ?? 'time') as 'time' | 'tokens' | 'source' | 'project' | 'model'
        const dir = (q.get('dir') ?? 'desc') as 'asc' | 'desc'

        if (
          (mode !== 'local' && mode !== 'demo') ||
          !VALID_RANGES.includes(range) ||
          (view !== 'events' && view !== 'summary') ||
          (source !== 'all' && source !== 'codex' && source !== 'claude') ||
          (privacyParam !== '0' && privacyParam !== '1') ||
          !['time', 'tokens', 'source', 'project', 'model'].includes(sort) ||
          (dir !== 'asc' && dir !== 'desc')
        ) {
          return fail(400)
        }

        let customFrom: Date | null = null
        let customTo: Date | null = null
        if (range === 'custom') {
          customFrom = parseDateParam(q.get('from'))
          customTo = parseDateParam(q.get('to'))
          if (!customFrom || !customTo || customFrom.getTime() >= customTo.getTime()) return fail(400)
        } else if (q.has('from') || q.has('to')) {
          return fail(400)
        }

        const bucketStart = q.has('bucketStart') ? Date.parse(q.get('bucketStart')!) : null
        const bucketEnd = q.has('bucketEnd') ? Date.parse(q.get('bucketEnd')!) : null
        if ((bucketStart !== null && !Number.isFinite(bucketStart)) || (bucketEnd !== null && !Number.isFinite(bucketEnd))) {
          return fail(400)
        }

        const dayOfWeek = q.has('dayOfWeek') ? Number(q.get('dayOfWeek')) : null
        const hour = q.has('hour') ? Number(q.get('hour')) : null
        if (
          (dayOfWeek !== null && (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6)) ||
          (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23))
        ) {
          return fail(400)
        }

        const page = q.has('page') ? Number(q.get('page')) : 1
        const pageSizeNum = q.has('pageSize') ? Number(q.get('pageSize')) : 25
        if (!Number.isInteger(page) || page < 1 || ![25, 50, 100].includes(pageSizeNum)) {
          return fail(400)
        }

        const queryObj = {
          mode: mode as 'local' | 'demo',
          range,
          from: customFrom,
          to: customTo,
          privacy: privacyParam === '1',
          view,
          source,
          projectId: q.get('projectId'),
          model: q.get('model'),
          q: q.get('q'),
          bucketStart,
          bucketEnd,
          dayOfWeek,
          hour,
          sort,
          dir,
          page,
          pageSize: pageSizeNum as 25 | 50 | 100,
          paths: opts.paths,
          store: mode === 'local' ? store : null,
        }

        if (pathname === '/api/export.csv') {
          const csv = await exportRecordsCsv(queryObj)
          res.setHeader('Content-Type', 'text/csv; charset=utf-8')
          res.setHeader('Content-Disposition', `attachment; filename="tokenlark-${mode}-${range}-${view}.csv"`)
          res.end(csv)
          return
        }

        const data = await queryRecords(queryObj)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
        return
      }

      if (pathname === '/api/export/quota.csv') {
        const allowed = ['mode', 'range', 'from', 'to']
        if (hasDuplicateParams(q, allowed)) return fail(400)
        const mode = q.get('mode') ?? 'local'
        const range = (q.get('range') ?? '7d') as RangeKey
        if ((mode !== 'local' && mode !== 'demo') || !VALID_RANGES.includes(range)) return fail(400)
        let customFrom: Date | null = null
        let customTo: Date | null = null
        if (range === 'custom') {
          customFrom = parseDateParam(q.get('from'))
          customTo = parseDateParam(q.get('to'))
          if (!customFrom || !customTo || customFrom.getTime() >= customTo.getTime()) return fail(400)
        }
        const csv = await exportQuotaCsv({
          mode: mode as 'local' | 'demo',
          range,
          from: customFrom,
          to: customTo,
          store: mode === 'local' ? store : null,
        })
        res.setHeader('Content-Type', 'text/csv; charset=utf-8')
        res.setHeader('Content-Disposition', `attachment; filename="tokenlark-antigravity-quota-${mode}-${range}.csv"`)
        res.end(csv)
        return
      }

      if (pathname.startsWith('/api/')) return fail(404)
      if (dev) return dev(req, res)

      const file = pathname === '/' ? '/index.html' : pathname
      const mime = TYPES[extname(file)]
      if (!mime || !/^\/(index\.html|assets\/[\w.-]+)$/.test(file)) return fail(404)
      const content = assets ? assets[file] : await readFile('web' + file).catch(() => null)
      if (!content) return fail(404)
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'",
      )
      res.setHeader('Content-Type', mime)
      res.end(content)
    } catch {
      fail(500)
    }
  })
}
