import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseQuota } from '../src/antigravity.js'
import { normalizeProjectPath, sanitizeCsvCell } from '../src/core/project.js'
import { subtractOneCalendarMonth } from '../src/core/ranges.js'
import { buildReport, exportRecordsCsv, queryRecords, report } from '../src/core/report.js'
import { LocalStore } from '../src/core/store.js'
import { app } from '../src/http.js'
import { clearReadCache } from '../src/sources/read.js'
import { createQuotaSessionController } from '../src/ui/quotaGuard.js'

const now = new Date(2020, 11, 27, 12)
const timestamp = new Date(2020, 11, 27, 0).toISOString()
const yesterday = new Date(2020, 11, 26, 23, 59).toISOString()
const usage = { input_tokens: 100, output_tokens: 20, cached_input_tokens: 30, reasoning_output_tokens: 5 }
const current = { timestamp, type: 'token_usage_record', payload: { response_id: 'r', model: 'gpt-test', usage } }
const old = {
  timestamp,
  type: 'event_msg',
  payload: { type: 'token_count', info: { last_token_usage: usage, total_token_usage: { total_tokens: 4500 } } },
}
const claude = {
  timestamp,
  type: 'assistant',
  cwd: 'PRIVATE',
  requestId: 'private-id',
  message: {
    id: 'm',
    model: 'claude-test',
    content: 'SECRET',
    usage: { input_tokens: 10, output_tokens: 3, cache_creation_input_tokens: 2, cache_read_input_tokens: 8 },
  },
}

// 1. Legacy contract tests (preserved intact)
test('local files, duplicates, time windows, privacy and invalid rows', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tracker-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'c'), claude: join(base, 'a') }
  const run = (days: 1 | 7) => report(days, 'local', now, paths)
  assert.deepEqual((await run(1)).sources.map((s) => s.status), ['missing', 'missing'])
  for (const path of Object.values(paths)) await mkdir(path)
  const put = (path: string, events: unknown[]) => writeFile(path, events.map((e) => JSON.stringify(e)).join('\n'))
  await put(join(paths.codex, 'a.jsonl'), [{ type: 'session_meta', payload: { cwd: 'PRIVATE' } }, old, current, current])
  await put(join(paths.codex, 'b.jsonl'), [old, old].map((o) => ({ ...o, timestamp: yesterday })))
  await put(join(paths.claude, 'a.jsonl'), [claude, claude, { ...claude, isApiErrorMessage: true, requestId: 'other' }])
  await writeFile(join(paths.claude, 'bad.jsonl'), '{')
  const day = await run(1)
  assert.deepEqual(day.rows.map((r) => r.tokens), [120, 23])
  assert.equal(day.rows[0].project, day.rows[1].project)
  assert.deepEqual(day.sources[1], { id: 'claude', status: 'partial', skipped: 1 })
  assert.doesNotMatch(JSON.stringify(day), /PRIVATE|SECRET|private-id/)
  assert.deepEqual(await run(1), day)
  assert.deepEqual((await run(7)).rows.map((r) => r.tokens), [120, 120, 23])
})

test('demo is isolated and has a consistent today', async () => {
  const week = await report(7, 'demo', now)
  assert.deepEqual(week.rows.slice(-3), (await report(1, 'demo', now)).rows.slice(-3))
  assert.equal(week.rows.length, 42)
})

test('HTTP boundary', async (t) => {
  const server = app()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
  })
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const url = 'http://127.0.0.1:' + addr.port
  for (const query of [
    'days=2',
    'mode=bogus',
    'path=leak',
    'days=1&days=7',
    'days=7&range=24h',
    'range=nope',
    'range=custom&from=2026-05-02T00:00:00Z&to=2026-05-01T00:00:00Z',
    'range=24h&from=2026-05-01T00:00:00Z',
  ]) {
    assert.equal((await fetch(url + '/api/report?' + query)).status, 400, `Expected 400 for ${query}`)
  }
  assert.equal((await fetch(url + '/api/report', { headers: { Origin: 'https://example.org' } })).status, 403)
  for (const headers of [{ Origin: url }, { Origin: 'https://example.org', 'X-Tokenlark': 'quota' }]) {
    const response = await fetch(url + '/api/antigravity', {
      method: 'POST',
      headers: new Headers(headers as Record<string, string>),
    })
    assert.equal(response.status, 403)
  }
  assert.equal((await fetch(url + '/package.json')).status, 404)
  assert.equal((await fetch(url + '/api/report', { method: 'POST' })).status, 405)
  assert.equal((await (await fetch(url + '/api/report?mode=demo')).json()).mode, 'demo')
})

test('Antigravity uses remaining percentages, never CLI token counters', () => {
  const raw = JSON.stringify({
    status: 'SUCCESS',
    usage: { total_tokens: 0 },
    response:
      'Gemini Models\tFive Hour Limit Remaining\t72%\t2027-01-01T10:00:00Z\nGemini Models\tFive Hour Limit Remaining\t72%\t2027-01-01T10:00:00Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nPrivate\tWeekly Limit Remaining\t12%\t',
  })
  assert.deepEqual(parseQuota(raw), [
    { group: 'Gemini Models', window: '5h', remaining: 72, reset: '2027-01-01T10:00:00.000Z' },
    { group: 'Claude and GPT models', window: 'week', remaining: 100, reset: null },
  ])
  assert.throws(() => parseQuota('{}'))
})

// 2. Synthetic exact time-range boundary test (59m, 61m, 23h, 25h, 8d, 40d -> 100, 300, 400, 500, 600)
test('exact synthetic time boundaries: 1h=100, 24h=300, 7d=400, 1mo=500, all=600 + rescan & restart idempotency', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-ranges-'))
  const storeDir = join(base, 'store')
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await mkdir(paths.codex)
  await mkdir(paths.claude)

  const anchor = new Date(2026, 4, 20, 15, 0, 0, 0) // May 20, 2026 15:00 local
  const MIN = 60_000
  const HR = 60 * MIN
  const DAY = 24 * HR
  const offsets = [
    { id: 'r1', ms: 59 * MIN },
    { id: 'r2', ms: 61 * MIN },
    { id: 'r3', ms: 23 * HR },
    { id: 'r4', ms: 25 * HR },
    { id: 'r5', ms: 8 * DAY },
    { id: 'r6', ms: 40 * DAY },
  ]

  const lines = [
    JSON.stringify({ type: 'session_meta', payload: { session_id: 's1', cwd: 'C:\\Dev\\Client A\\Tokenlark Dashboard\\' } }),
    ...offsets.map((o) =>
      JSON.stringify({
        timestamp: new Date(anchor.getTime() - o.ms).toISOString(),
        type: 'token_usage_record',
        payload: {
          response_id: o.id,
          model: 'gpt-5-codex',
          usage: { input_tokens: 70, output_tokens: 30, total_tokens: 100 },
        },
      }),
    ),
  ]
  await writeFile(join(paths.codex, 'session.jsonl'), lines.join('\n') + '\n')

  const store = new LocalStore(storeDir)
  const check = (range: '1h' | '24h' | '7d' | '1mo' | 'all') =>
    buildReport({ mode: 'local', range, privacy: false, now: anchor, paths, store, persist: true })

  assert.equal((await check('1h')).summary.totalTokens, 100)
  assert.equal((await check('24h')).summary.totalTokens, 300)
  assert.equal((await check('7d')).summary.totalTokens, 400)
  assert.equal((await check('1mo')).summary.totalTokens, 500)
  assert.equal((await check('all')).summary.totalTokens, 600)

  // Real folder name extracted without exposing full path
  const repAll = await check('all')
  assert.equal(repAll.projects[0].name, 'Tokenlark Dashboard')
  assert.doesNotMatch(JSON.stringify(repAll), /Client A|C:\\\\Dev/)

  // Scan again + clear read cache (simulate restart) -> exact same totals, zero duplication
  clearReadCache()
  const afterRestart = await check('all')
  assert.equal(afterRestart.summary.totalTokens, 600)
  assert.equal(afterRestart.summary.totalEvents, 6)

  // Persisted history survives even if source log is later removed; retention 30d prunes copy but keeps logs readable if present
  await store.updateSettings({ retention: '30d' }, anchor.getTime())
  const stillAllWithLogs = await check('all')
  assert.equal(stillAllWithLogs.summary.totalTokens, 600)

  // Delete source log: persisted copy (30d retention) keeps the 5 events within 30d!
  await unlink(join(paths.codex, 'session.jsonl'))
  clearReadCache()
  const afterLogGone = await check('all')
  assert.equal(afterLogGone.summary.totalTokens, 500)

  // Confirmed history wipe clears Tokenlark copy cleanly
  await store.clearHistory('all')
  const afterWipe = await check('all')
  assert.equal(afterWipe.summary.totalTokens, 0)
})

// 3. Calendar month-end clamping & boundary logic
test('calendar month subtraction clamps month-end properly (non-leap and leap year)', () => {
  const mar31 = new Date(2026, 2, 31, 14, 30, 0, 0)
  const feb28 = subtractOneCalendarMonth(mar31)
  assert.equal(feb28.getFullYear(), 2026)
  assert.equal(feb28.getMonth(), 1)
  assert.equal(feb28.getDate(), 28)
  assert.equal(feb28.getHours(), 14)

  const mar31Leap = new Date(2024, 2, 31, 9, 15, 0, 0)
  const feb29 = subtractOneCalendarMonth(mar31Leap)
  assert.equal(feb29.getFullYear(), 2024)
  assert.equal(feb29.getMonth(), 1)
  assert.equal(feb29.getDate(), 29)
})

// 4. Duplicate basenames, Turkish chars, long names, corrupt trailing line, same-minute events, Privacy Mode & CSV formula safety
test('project disambiguation, Turkish chars, privacy mode, same-minute events, and CSV formula sanitization', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-proj-'))
  const storeDir = join(base, 'store')
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await mkdir(paths.codex)
  await mkdir(paths.claude)

  const anchor = new Date(2026, 5, 10, 12, 30, 0, 0)
  const sameMin1 = new Date(anchor.getTime() - 10 * 60_000).toISOString()
  const sameMin2 = new Date(anchor.getTime() - 10 * 60_000 + 15_000).toISOString()

  // Two DIFFERENT roots with SAME folder name ("api"), plus a Turkish long folder name and formula-prefixed folder name
  await writeFile(
    join(paths.codex, 'one.jsonl'),
    [
      JSON.stringify({ type: 'session_meta', payload: { session_id: 's1', cwd: 'C:\\Work\\Client1\\api\\' } }),
      JSON.stringify({
        timestamp: sameMin1,
        type: 'token_usage_record',
        payload: { response_id: 'e1', model: 'gpt-5-codex', usage: { input_tokens: 100, output_tokens: 50, cached_input_tokens: 40 } },
      }),
      JSON.stringify({
        timestamp: sameMin2,
        type: 'token_usage_record',
        payload: { response_id: 'e2', model: 'gpt-5-codex', usage: { total_tokens: 80 } }, // unknown input/output -> null, NOT 0!
      }),
      '{"broken_truncated_last_line":', // truncated half-written JSONL line
    ].join('\n'),
  )

  await writeFile(
    join(paths.codex, 'two.jsonl'),
    [
      JSON.stringify({ type: 'session_meta', payload: { session_id: 's2', cwd: '/Users/dev/personal/api' } }),
      JSON.stringify({
        timestamp: sameMin1,
        type: 'token_usage_record',
        payload: { response_id: 'e3', model: 'gpt-5-codex', usage: { input_tokens: 200, output_tokens: 50 } },
      }),
    ].join('\n'),
  )

  await writeFile(
    join(paths.claude, 'tr.jsonl'),
    [
      JSON.stringify({
        timestamp: sameMin1,
        type: 'assistant',
        cwd: 'C:\\Projeler\\=Çok Uzun Türkçe Proje Klasörü ŞĞÜÖÇİ 2026',
        requestId: 'req-1',
        message: { id: 'msg-1', model: 'claude-sonnet-4-5', usage: { input_tokens: 40, output_tokens: 10 } },
      }),
      // Final snapshot for SAME (msg-1, req-1) supersedes earlier snapshot!
      JSON.stringify({
        timestamp: sameMin1,
        type: 'assistant',
        cwd: 'C:\\Projeler\\=Çok Uzun Türkçe Proje Klasörü ŞĞÜÖÇİ 2026',
        requestId: 'req-1',
        message: { id: 'msg-1', model: 'claude-sonnet-4-5', usage: { input_tokens: 40, output_tokens: 60, cache_read_input_tokens: 20 } },
      }),
    ].join('\n'),
  )

  const store = new LocalStore(storeDir)
  const p1 = normalizeProjectPath('C:\\Work\\Client1\\api\\')
  const p2 = normalizeProjectPath('/Users/dev/personal/api')
  assert.notEqual(p1.projectId, p2.projectId)

  await store.updateSettings({
    projectLabel: { projectId: p1.projectId, label: 'Secret Customer Label' },
    savedFilters: [{ id: 'f1', name: 'Private Client Filter', range: '24h', source: 'all', projectId: p1.projectId, model: null }],
  })

  const openRep = await buildReport({ mode: 'local', range: '24h', privacy: false, now: anchor, paths, store, persist: true })
  assert.equal(openRep.projects.length, 3) // The two "api" roots were NOT merged!
  const apiProj2 = openRep.projects.find((p) => p.projectId === p2.projectId)!
  assert.match(apiProj2.name, /^api \(#[a-f0-9]{4}\)$/)
  const apiProj1 = openRep.projects.find((p) => p.projectId === p1.projectId)!
  assert.equal(apiProj1.name, 'Secret Customer Label')
  assert.equal(openRep.sources[0].skipped, 1) // Truncated line accounted for
  assert.equal(openRep.summary.bySource.claude, 120) // Final snapshot used (40+60+20), NOT double-counted!

  // Same-minute events preserved distinctly & unknown fields stay null (not 0)
  const evRes = await queryRecords({ mode: 'local', range: '24h', privacy: false, view: 'events', now: anchor, paths, store })
  assert.equal(evRes.totalItems, 4)
  const unknownBreakdownEv = evRes.events!.find((e) => e.tokens === 80)!
  assert.equal(unknownBreakdownEv.inputTokens, null)
  assert.equal(unknownBreakdownEv.outputTokens, null)

  // Privacy mode masks real names, custom labels, AND saved filter names everywhere (API + CSV)!
  const privRep = await buildReport({ mode: 'local', range: '24h', privacy: true, now: anchor, paths, store, persist: false })
  const privJson = JSON.stringify(privRep)
  assert.doesNotMatch(privJson, /Secret Customer Label|Private Client Filter|Türkçe Proje|Client1/)

  // CSV formula neutralization & full export
  const csvOpen = await exportRecordsCsv({ mode: 'local', range: '24h', privacy: false, view: 'events', now: anchor, paths, store })
  assert.match(csvOpen, /'=Çok Uzun Türkçe Proje/)
  assert.equal(sanitizeCsvCell('  =SUM(A1:A2)'), "'  =SUM(A1:A2)")
  assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc")
  assert.equal(sanitizeCsvCell('a,"b"\nc'), '"a,""b""\nc"')

  const csvPriv = await exportRecordsCsv({ mode: 'local', range: '24h', privacy: true, view: 'events', now: anchor, paths, store })
  assert.doesNotMatch(csvPriv, /Secret Customer Label|Türkçe Proje/)
})

// 5. HTTP v0.4 endpoints: Antigravity persistence, 503 failure keeps last reading (never 0%), pagination, demo isolation
test('HTTP v0.4: Antigravity history, 503 fallback, pagination, CSV export, and demo isolation', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-http-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await mkdir(paths.codex)
  await mkdir(paths.claude)
  const store = new LocalStore(join(base, 'store'))

  let shouldFailQuota = false
  let quotaCalls = 0
  const server = app({
    paths,
    store,
    quotaFetcher: async () => {
      quotaCalls++
      if (shouldFailQuota) throw new Error('CLI offline')
      return [
        { group: 'Gemini Models', window: '5h', remaining: 82, reset: '2027-01-01T12:00:00.000Z' },
        { group: 'Claude and GPT models', window: 'week', remaining: 54, reset: '2020-01-01T00:00:00.000Z' },
      ]
    },
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const url = 'http://127.0.0.1:' + addr.port

  // Demo mode NEVER invokes CLI!
  const demoRep = await (await fetch(url + '/api/report?mode=demo&range=24h')).json()
  assert.equal(demoRep.mode, 'demo')
  assert.equal(quotaCalls, 0)
  assert.ok(demoRep.quota.antigravity.latest.length === 4)

  // Local Antigravity check succeeds & persists history
  const qOk = await fetch(url + '/api/antigravity', {
    method: 'POST',
    headers: { Origin: url, 'X-Tokenlark': 'quota' },
  })
  assert.equal(qOk.status, 200)
  assert.equal(quotaCalls, 1)

  // Subsequent CLI failure returns 503 AND preserves last persisted reading (never wipes to 0%)
  shouldFailQuota = true
  const qFail = await fetch(url + '/api/antigravity', {
    method: 'POST',
    headers: { Origin: url, 'X-Tokenlark': 'quota' },
  })
  assert.equal(qFail.status, 503)

  const localAfterFail = await (await fetch(url + '/api/report?mode=local&range=24h')).json()
  assert.equal(localAfterFail.quota.antigravity.latest.length, 2)
  const expiredRow = localAfterFail.quota.antigravity.latest.find((r: any) => r.group === 'Claude and GPT models')
  assert.equal(expiredRow.remaining, 54)
  assert.equal(expiredRow.expired, true)

  // Separate Antigravity CSV export
  const qCsv = await (await fetch(url + '/api/export/quota.csv?mode=local&range=24h')).text()
  assert.match(qCsv, /captured_at_utc,group,window,remaining_pct,reset_at_utc/)
  assert.match(qCsv, /Gemini Models,5h,82/)

  // Paginated demo records + full filtered CSV covers ALL records (not just open page!)
  const page1 = await (await fetch(url + '/api/records?mode=demo&range=7d&view=events&page=1&pageSize=25')).json()
  assert.equal(page1.pageSize, 25)
  assert.equal(page1.events.length, 25)
  assert.ok(page1.totalItems > 25)

  const fullCsv = await (await fetch(url + '/api/export.csv?mode=demo&range=7d&view=events')).text()
  const csvLineCount = fullCsv.trim().split('\n').length - 1
  assert.equal(csvLineCount, page1.totalItems)

  // Settings & Clear History require CSRF headers and confirm=true
  assert.equal((await fetch(url + '/api/history/clear', { method: 'POST', headers: { Origin: url } })).status, 403)
  assert.equal(
    (
      await fetch(url + '/api/history/clear', {
        method: 'POST',
        headers: { Origin: url, 'X-Tokenlark': 'control', 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'quota', confirm: false }),
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await fetch(url + '/api/history/clear', {
        method: 'POST',
        headers: { Origin: url, 'X-Tokenlark': 'control', 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'quota', confirm: true }),
      })
    ).status,
    200,
  )
  const localAfterClear = await (await fetch(url + '/api/report?mode=local&range=24h')).json()
  assert.equal(localAfterClear.quota.antigravity.latest.length, 0)
})

// 6. Bug 1 acceptance test: exact per-tool event counts, 0-token events, per-tool previous comparison, and bucket boundary CSV dedup
test('Bug 1: exact per-tool event counts (incl. measured 0-token), per-tool comparison, and boundary CSV dedup', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-bug1-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await mkdir(paths.codex)
  await mkdir(paths.claude)

  const anchor = new Date(2026, 6, 15, 16, 0, 0, 0)
  const HR = 3_600_000
  const projPath = 'C:\\Work\\SharedProject'

  // Current 24h: 1 Codex event (100 tokens) + 10 Claude events (10 tokens each = 100 tokens)
  // Previous 24h: 1 Codex event (100 tokens), 0 Claude events
  await writeFile(
    join(paths.codex, 'c.jsonl'),
    [
      JSON.stringify({ type: 'session_meta', payload: { session_id: 'sc1', cwd: projPath } }),
      // Previous 24h Codex event (30h ago -> inside [now-48h, now-24h))
      JSON.stringify({
        timestamp: new Date(anchor.getTime() - 30 * HR).toISOString(),
        type: 'token_usage_record',
        payload: { response_id: 'prev-c1', model: 'gpt-5-codex', usage: { input_tokens: 60, output_tokens: 40, total_tokens: 100 } },
      }),
      // Current 24h Codex event placed on EXACT bucket boundary (2h ago)
      JSON.stringify({
        timestamp: new Date(anchor.getTime() - 2 * HR).toISOString(),
        type: 'token_usage_record',
        payload: { response_id: 'cur-c1', model: 'gpt-5-codex', usage: { input_tokens: 60, output_tokens: 40, total_tokens: 100 } },
      }),
    ].join('\n') + '\n',
  )

  const claudeLines = Array.from({ length: 10 }, (_, idx) =>
    JSON.stringify({
      timestamp: new Date(anchor.getTime() - (idx + 1) * 15 * 60_000).toISOString(),
      type: 'assistant',
      cwd: projPath,
      requestId: `req-${idx}`,
      message: { id: `msg-${idx}`, model: 'claude-sonnet-4-5', usage: { input_tokens: 6, output_tokens: 4 } },
    }),
  )
  await writeFile(join(paths.claude, 'a.jsonl'), claudeLines.join('\n') + '\n')

  clearReadCache()
  const rep1 = await buildReport({ mode: 'local', range: '24h', privacy: false, now: anchor, paths, store: null, persist: false })
  assert.equal(rep1.summary.totalEvents, 11)
  assert.equal(rep1.summary.eventsBySource.codex, 1)
  assert.equal(rep1.summary.eventsBySource.claude, 10)
  assert.equal(rep1.summary.bySource.codex, 100)
  assert.equal(rep1.summary.bySource.claude, 100)

  // Previous comparison per tool: Codex-only is 100 vs 100 -> 0% delta!
  assert.ok(rep1.previous)
  assert.equal(rep1.previous.bySource.codex.totalTokens, 100)
  assert.equal(rep1.previous.bySource.codex.deltaTokens, 0)
  assert.equal(rep1.previous.bySource.codex.deltaPct, 0)
  assert.equal(rep1.previous.bySource.codex.status, 'ok')
  assert.equal(rep1.previous.bySource.claude.totalTokens, 0)

  // Bucket boundary CSV check: event at exact `anchor - 2h` is on boundary between bucket 21 and bucket 22
  const bLeft = rep1.buckets[21]
  const bRight = rep1.buckets[22]
  assert.equal(bLeft.end, bRight.start)
  assert.equal(bLeft.end, new Date(anchor.getTime() - 2 * HR).toISOString())
  const csvLeft = await exportRecordsCsv({
    mode: 'local', range: '24h', privacy: false, view: 'events', source: 'codex',
    bucketStart: Date.parse(bLeft.start), bucketEnd: Date.parse(bLeft.end), now: anchor, paths, store: null,
  })
  const csvRight = await exportRecordsCsv({
    mode: 'local', range: '24h', privacy: false, view: 'events', source: 'codex',
    bucketStart: Date.parse(bRight.start), bucketEnd: Date.parse(bRight.end), now: anchor, paths, store: null,
  })
  const leftRows = csvLeft.trim().split('\n').length - 1
  const rightRows = csvRight.trim().split('\n').length - 1
  assert.equal(leftRows + rightRows, 1, 'Boundary event must appear in exactly ONE adjacent slice CSV')
  assert.equal(leftRows, 0)
  assert.equal(rightRows, 1)

  // Add a measured 0-token Codex event -> Codex events becomes 2, tokens stays 100!
  await writeFile(
    join(paths.codex, 'zero.jsonl'),
    [
      JSON.stringify({ type: 'session_meta', payload: { session_id: 'sc2', cwd: projPath } }),
      JSON.stringify({
        timestamp: new Date(anchor.getTime() - 30 * 60_000).toISOString(),
        type: 'token_usage_record',
        payload: { response_id: 'cur-c-zero', model: 'gpt-5-codex', usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } },
      }),
    ].join('\n') + '\n',
  )
  clearReadCache()
  const rep2 = await buildReport({ mode: 'local', range: '24h', privacy: false, now: anchor, paths, store: null, persist: false })
  assert.equal(rep2.summary.totalEvents, 12)
  assert.equal(rep2.summary.eventsBySource.codex, 2)
  assert.equal(rep2.summary.bySource.codex, 100)
})

// 7. Bug 2 acceptance test: concurrent read->mutate->write serialization & clear-not-reverted & error recovery
test('Bug 2: concurrent store updates preserve retention=30d, quota, events, clearHistory, and recover after write error', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-store-race-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const nowMs = new Date(2026, 6, 15, 16, 0, 0, 0).getTime()

  // Deliberate async write delay across TWO distinct LocalStore instances pointing to the same file
  const slowHook = async () => { await new Promise((r) => setTimeout(r, 15)) }
  const storeA = new LocalStore(base, { writeHook: slowHook })
  const storeB = new LocalStore(base, { writeHook: slowHook })

  const sampleEvent = {
    id: 'ev_race_1',
    time: nowMs - 60_000,
    source: 'codex' as const,
    projectId: 'prj_abc1234567',
    projectName: 'RaceApp',
    model: 'gpt-5-codex',
    tokens: 250,
    inputTokens: 200,
    outputTokens: 50,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    reasoningTokens: null,
    cacheIncludedInInput: true,
  }
  const sampleQuota = {
    capturedAt: new Date(nowMs).toISOString(),
    group: 'Gemini Models',
    window: '5h' as const,
    remaining: 77,
    resetAt: null,
  }

  // Fire retention=30d, quota append, and event merge concurrently!
  await Promise.all([
    storeA.updateSettings({ retention: '30d' }, nowMs),
    storeB.appendQuotaReadings([sampleQuota, sampleQuota], nowMs),
    storeA.mergeScannedEvents([sampleEvent, sampleEvent], nowMs),
  ])

  const reopened = await new LocalStore(base).load()
  assert.equal(reopened.retention, '30d')
  assert.equal(reopened.quotaHistory.length, 1)
  assert.equal(reopened.quotaHistory[0].remaining, 77)
  assert.equal(Object.keys(reopened.events).length, 1)
  assert.equal(reopened.events['ev_race_1'].tokens, 250)

  // Verify concurrent clearHistory('all') is NOT reverted by a stale read of pre-clear events!
  const evNew = { ...sampleEvent, id: 'ev_after_clear' }
  await Promise.all([
    storeA.clearHistory('all'),
    storeB.mergeScannedEvents([evNew], nowMs),
  ])
  const afterClearAndMerge = await new LocalStore(base).load()
  assert.equal(afterClearAndMerge.events['ev_race_1'], undefined, 'Cleared event must NOT be resurrected by stale snapshot')
  assert.equal(afterClearAndMerge.events['ev_after_clear']?.tokens, 250)

  // Verify write failure recovery: next operation after a failed write succeeds!
  let failOnce = true
  const flakyStore = new LocalStore(base, {
    writeHook: async () => {
      if (failOnce) {
        failOnce = false
        throw new Error('Simulated transient disk write error')
      }
    },
  })
  await assert.rejects(() => flakyStore.updateSettings({ retention: '365d' }, nowMs))
  await flakyStore.updateSettings({ retention: '365d' }, nowMs)
  const recovered = await new LocalStore(base).load()
  assert.equal(recovered.retention, '365d')
})

// 8. Bug 4 acceptance test: Weekly Share PNG summary is always the exact last 7 local calendar days regardless of active screen range
test('Bug 4: weeklyShare is identical from 1h and All time, groups by 7 local calendar days, distinguishes missing vs measured 0', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-weekly-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await mkdir(paths.codex)
  await mkdir(paths.claude)

  const anchor = new Date(2026, 6, 15, 16, 0, 0, 0) // Jul 15, 2026
  const makeLocal = (daysAgo: number, hr: number) =>
    new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - daysAgo, hr, 0, 0, 0).toISOString()

  await writeFile(
    join(paths.codex, 'w.jsonl'),
    [
      JSON.stringify({ type: 'session_meta', payload: { session_id: 'sw1', cwd: 'C:\\SecretClient\\PrivateRepo' } }),
      // 15 days ago (outside 7 calendar days -> included in `all`, excluded from `weeklyShare`!)
      JSON.stringify({ timestamp: makeLocal(15, 10), type: 'token_usage_record', payload: { response_id: 'w-old', model: 'gpt-5-codex', usage: { total_tokens: 900 } } }),
      // 3 days ago: measured 0 tokens!
      JSON.stringify({ timestamp: makeLocal(3, 10), type: 'token_usage_record', payload: { response_id: 'w-zero', model: 'gpt-5-codex', usage: { total_tokens: 0 } } }),
      // Today (20 min ago): 150 tokens
      JSON.stringify({ timestamp: new Date(anchor.getTime() - 20 * 60_000).toISOString(), type: 'token_usage_record', payload: { response_id: 'w-now', model: 'gpt-5-codex', usage: { total_tokens: 150 } } }),
    ].join('\n') + '\n',
  )
  await writeFile(
    join(paths.claude, 'w.jsonl'),
    [
      // 2 days ago: 250 tokens
      JSON.stringify({
        timestamp: makeLocal(2, 14),
        type: 'assistant',
        cwd: 'C:\\SecretClient\\PrivateRepo',
        requestId: 'rw-1',
        message: { id: 'mw-1', model: 'claude-sonnet-4-5', usage: { input_tokens: 200, output_tokens: 50 } },
      }),
    ].join('\n') + '\n',
  )

  clearReadCache()
  const rep1h = await buildReport({ mode: 'local', range: '1h', privacy: false, now: anchor, paths, store: null, persist: false })
  const repAll = await buildReport({ mode: 'local', range: 'all', privacy: false, now: anchor, paths, store: null, persist: false })

  assert.equal(rep1h.summary.totalTokens, 150)
  assert.equal(repAll.summary.totalTokens, 1300)

  // Both screens MUST produce bit-for-bit identical 7-local-calendar-day weeklyShare!
  assert.deepEqual(rep1h.weeklyShare, repAll.weeklyShare)
  assert.equal(rep1h.weeklyShare.days.length, 7)
  assert.equal(rep1h.weeklyShare.totalTokens, 400)
  assert.equal(rep1h.weeklyShare.totalEvents, 3) // today + 2d ago + measured-zero 3d ago
  assert.equal(rep1h.weeklyShare.bySource.codex, 150)
  assert.equal(rep1h.weeklyShare.bySource.claude, 250)

  // Check missing day vs measured 0 day distinction!
  const day6Ago = rep1h.weeklyShare.days[0] // 6 days ago: no records
  const day3Ago = rep1h.weeklyShare.days[3] // 3 days ago: measured 0
  assert.equal(day6Ago.hasData, false)
  assert.equal(day6Ago.tokens, 0)
  assert.equal(day3Ago.hasData, true)
  assert.equal(day3Ago.tokens, 0)
  assert.equal(day3Ago.events, 1)

  // Zero private project names or paths in weeklyShare!
  assert.doesNotMatch(JSON.stringify(rep1h.weeklyShare), /SecretClient|PrivateRepo/)
})

// 9. Bug 3 acceptance test: delayed 200, delayed 503, rapid Local->Demo->Local isolation, and local stale-on-error preservation
test('Bug 3: delayed Antigravity 200/503 and rapid Local->Demo->Local switches never leak into Demo or new Local session', async () => {
  const syntheticPersonal = [{ group: 'Gemini Models', window: '5h' as const, remaining: 13, reset: null, capturedAt: '2026-12-29T18:00:00.000Z' }]

  // Case 1: Delayed 200 resolved AFTER switching Local -> Demo
  {
    const ctrl = createQuotaSessionController('local')
    let resolveFetch!: (rows: typeof syntheticPersonal) => void
    let abortedSignal = false
    let localRefreshes = 0
    let successWrites = 0
    let errorWrites = 0
    let checkingStates: boolean[] = []

    const pending = ctrl.check({
      fetcher: (signal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => { abortedSignal = true })
          resolveFetch = resolve
        }),
      onCheckingChange: (v) => checkingStates.push(v),
      onSuccess: () => { successWrites++ },
      onRefreshLocal: () => { localRefreshes++ },
      onError: () => { errorWrites++ },
      hasPriorReading: () => false,
    })

    ctrl.switchMode('demo')
    assert.equal(abortedSignal, true, 'Switching to Demo must abort in-flight quota fetch')
    // Even if an underlying transport still resolves with synthetic 13% after abort, it MUST be ignored!
    resolveFetch(syntheticPersonal)
    assert.equal(await pending, 'ignored')
    assert.equal(localRefreshes, 0)
    assert.equal(successWrites, 0)
    assert.equal(errorWrites, 0)
    assert.deepEqual(checkingStates, [true]) // stale finally did NOT touch demo state
  }

  // Case 2: Delayed 503 rejected AFTER switching Local -> Demo
  {
    const ctrl = createQuotaSessionController('local')
    let rejectFetch!: (err: Error) => void
    let localRefreshes = 0
    let errorWrites = 0

    const pending = ctrl.check({
      fetcher: () => new Promise((_, reject) => { rejectFetch = reject }),
      onCheckingChange: () => {},
      onSuccess: () => {},
      onRefreshLocal: () => { localRefreshes++ },
      onError: () => { errorWrites++ },
      hasPriorReading: () => true,
    })

    ctrl.switchMode('demo')
    rejectFetch(new Error('HTTP 503'))
    assert.equal(await pending, 'ignored')
    assert.equal(localRefreshes, 0)
    assert.equal(errorWrites, 0)
  }

  // Case 3: Rapid Local -> Demo -> Local while first request (13%) is still in flight
  {
    const ctrl = createQuotaSessionController('local')
    let resolveFirst!: (rows: typeof syntheticPersonal) => void
    let displayedRemaining: number | null = null
    let localRefreshes = 0

    const first = ctrl.check({
      fetcher: () => new Promise((resolve) => { resolveFirst = resolve }),
      onCheckingChange: () => {},
      onSuccess: (_cap, rows) => { displayedRemaining = rows[0].remaining },
      onRefreshLocal: () => { localRefreshes++ },
      onError: () => {},
      hasPriorReading: () => false,
    })

    ctrl.switchMode('demo')
    ctrl.switchMode('local') // Rapidly back to Local (new session!)

    // First request finally completes after returning to Local -> MUST be ignored!
    resolveFirst(syntheticPersonal)
    assert.equal(await first, 'ignored')
    assert.equal(displayedRemaining, null, 'Stale first local check must NOT overwrite the new local session')
    assert.equal(localRefreshes, 0)

    // Subsequent valid local check with failure preserves prior reading as stale
    let staleFlag = false
    const failedRefresh = await ctrl.check({
      fetcher: async () => { throw new Error('HTTP 503') },
      onCheckingChange: () => {},
      onSuccess: () => {},
      onRefreshLocal: () => {},
      onError: (hasPrior) => { staleFlag = hasPrior },
      hasPriorReading: () => true,
    })
    assert.equal(failedRefresh, 'error')
    assert.equal(staleFlag, true, 'Failed local refresh must keep prior reading marked stale')
  }
})
