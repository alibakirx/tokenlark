import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { appendFile, mkdir, mkdtemp, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CacheBreakReason, SessionDetail, SessionsListResponse } from '../src/contract.js'
import { listSessions, sessionDetail } from '../src/core/autopsy.js'
import { app } from '../src/http.js'
import { readSessions } from '../src/sources/sessions.js'

const anchor = new Date('2026-06-03T14:00:00.000Z')
const codexCwd = 'C:\\Users\\HiddenWindows\\Work\\Acme'
const claudeCwd = '/Users/HiddenMac/dev/Notes'
const filePath = 'C:\\Users\\HiddenWindows\\Work\\Acme\\src\\parser.ts'
const sourceText = 'PRIVATE_SOURCE_CONTENT'
const promptText = 'PRIVATE_PROMPT_CONTENT'
const commandArg = 'PRIVATE_COMMAND_ARGUMENT'
const apiKey = 'sk-proj-private-api-key-1234'
const codexId = 'raw-codex-session-private'
const claudeId = 'raw-claude-session-private'

function ts(seconds = 0, base = anchor): string {
  return new Date(base.getTime() + seconds * 1000).toISOString()
}

function codexUsage(timestamp: string, response_id: string, input: number, cached: number, options: {
  model?: string
  turn_id?: string
} = {}) {
  return {
    timestamp, type: 'token_usage_record', payload: {
      response_id, model: options.model ?? 'gpt-5-codex', turn_id: options.turn_id,
      usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: 20, reasoning_output_tokens: 5 },
    },
  }
}

function legacy(timestamp: string, input: number, cached: number) {
  return {
    timestamp, type: 'event_msg', payload: { type: 'token_count', info: {
      last_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: 8 },
      total_token_usage: { total_tokens: input + 8 },
    } },
  }
}

function meta(id: string, cwd = codexCwd) {
  return { type: 'session_meta', payload: { id, cwd } }
}

function item(timestamp: string, type: string, payload: Record<string, unknown>) {
  return { type: 'response_item', timestamp, payload: { type, ...payload } }
}

async function writeRows(file: string, rows: unknown[]) {
  await writeFile(file, rows.map((row) => typeof row === 'string' ? row : JSON.stringify(row)).join('\n') + '\n')
}

async function roots(t: TestContext) {
  const base = await mkdtemp(join(tmpdir(), 'tokenlark-autopsy-'))
  t.after(() => rm(base, { recursive: true, force: true }))
  const paths = { codex: join(base, 'codex'), claude: join(base, 'claude') }
  await Promise.all(Object.values(paths).map((path) => mkdir(path)))
  return { base, paths }
}

async function fixtures(t: TestContext, now = anchor) {
  const { base, paths } = await roots(t)
  const current = ts(-35, now)
  const later = ts(-30, now)
  const codexFile = join(paths.codex, 'codex-main.jsonl')
  await writeRows(codexFile, [
    meta(codexId),
    '{bad json',
    'null',
    { type: 'turn_context', payload: { turn_id: 'ct1', cwd: codexCwd, model: 'gpt-5-codex' } },
    item(current, 'message', { role: 'user', content: promptText }),
    item(current, 'function_call', { name: 'shell', call_id: 'shell-id', arguments: JSON.stringify({ cmd: commandArg, apiKey }) }),
    item(current, 'custom_tool_call', { name: 'read_file', call_id: 'read-id', input: { file_path: filePath, limit: 10 } }),
    codexUsage(current, 'response-1', 100, 30, { turn_id: 'ct1' }),
    codexUsage(current, 'response-1', 100, 30, { turn_id: 'ct1' }),
    legacy(current, 10_000, 5_000),
    codexUsage(later, 'response-2', 200, 100, { turn_id: 'ct1' }),
    { type: 'turn_context', payload: { turn_id: 'ct2', model: 'gpt-5-codex' } },
    item(later, 'function_call_output', { call_id: 'shell-id', output: 'Chunk ID: c\nWall time: 1 seconds\nProcess exited with code 2\n' + commandArg }),
    item(later, 'custom_tool_call_output', { call_id: 'read-id', output: sourceText }),
    codexUsage(later, 'response-3', 0, 0, { turn_id: 'ct2' }),
    JSON.stringify({ type: 'token_usage_record', timestamp: later, payload: { usage: { output_tokens: 50 } } }),
  ])
  await writeRows(join(paths.codex, 'codex-mirror.jsonl'), [
    meta(codexId), legacy(current, 500, 200), codexUsage(current, 'response-1', 100, 30, { turn_id: 'ct1' }),
  ])
  const old = legacy(current, 80, 60)
  await writeRows(join(paths.codex, 'legacy.jsonl'), [meta('legacy-id'), old, { ...old, timestamp: later }])

  const assistant = (i: number, output = 3) => ({
    type: 'assistant', timestamp: ts(-25 + i, now), sessionId: claudeId, cwd: claudeCwd, requestId: 'raw-request-id',
    message: {
      id: 'raw-assistant-' + i, model: 'claude-sonnet-4-6',
      usage: { input_tokens: 10, output_tokens: output, cache_read_input_tokens: 8, cache_creation_input_tokens: 2 },
      content: [
        { type: 'text', text: promptText },
        { type: 'tool_use', id: 'raw-tool-' + i, name: 'Read',
          input: { file_path: i === 2 ? filePath.toLowerCase().replaceAll('\\', '/') : filePath, offset: i === 4 ? 8 : undefined } },
      ],
    },
  })
  const results = [1, 2, 3, 4].map((i) => ({
    type: 'user', sessionId: claudeId, timestamp: ts(-15, now),
    message: { content: [
      { type: 'tool_result', tool_use_id: 'raw-tool-' + i, is_error: i === 4, content: [
        { type: 'text', text: i === 2 ? sourceText.repeat(1600) : sourceText },
        { type: 'image', source: { data: apiKey } },
      ] },
    ] },
  }))
  await writeRows(join(paths.claude, 'claude.jsonl'), [
    assistant(1, 1), 'broken line', assistant(1), assistant(2), assistant(3), assistant(4), ...results,
    { ...assistant(5), isApiErrorMessage: true },
    { ...assistant(6), message: { ...assistant(6).message, model: '<synthetic>' } },
  ])
  return { base, paths, codexFile }
}

function assertSanitized(value: unknown) {
  const serialized = JSON.stringify(value)
  for (const denied of [sourceText, promptText, commandArg, apiKey, codexId, claudeId, 'raw-assistant-', 'raw-request-id',
    'raw-tool-', 'HiddenWindows', 'HiddenMac', 'shell-id', 'read-id']) {
    assert(!serialized.includes(denied), 'Unexpected raw data: ' + denied)
  }
  assert.doesNotMatch(serialized, /[A-Za-z]:[\\/]|\/Users\//)
}

test('Cachefy reads Codex and Claude measurements, correlates tools and discards duplicate or malformed rows', async (t) => {
  const { paths } = await fixtures(t)
  const list = await listSessions({ mode: 'local', range: 'all', now: anchor, privacy: false, source: 'all', projectId: null, paths })
  assert.equal(list.sessions.length, 3)
  assert.equal(list.overview.turnCount, 7)
  assert.equal(list.overview.bySource.codex.sessions, 2)
  assert.equal(list.overview.bySource.claude.sessions, 1)
  const codex = list.sessions.find((s) => s.source === 'codex' && s.turnCount === 2)!
  const claude = list.sessions.find((s) => s.source === 'claude')!
  const old = list.sessions.find((s) => s.source === 'codex' && s.turnCount === 1)!
  assert.equal(codex.projectName, 'Acme')
  assert.equal(claude.projectName, 'Notes')
  assert.equal(old.totalTokens, 88)
  assert.equal(old.cacheHitPct, 75)
  assert.equal(list.overview.weightedCacheHitPct, (130 + 60 + 32) / (300 + 80 + 80) * 100)

  const detail = await sessionDetail(codex.sessionId, { mode: 'local', privacy: false, paths })
  assert(detail)
  assert.deepEqual(detail.turns.map((x) => x.turnIndex), [1, 2])
  const [first, zero] = detail.turns
  assert.equal(first.freshInput, 170)
  assert.equal(first.cacheHitPct, 130 / 300 * 100)
  assert.equal(first.totalInput, 300)
  assert.equal(first.totalTokens, 340)
  assert.equal(first.reasoning, 10)
  assert.equal(first.toolCount, 2)
  assert.deepEqual(first.toolNames, ['read_file', 'shell'])
  assert.equal(first.errorToolCount, 1)
  assert.equal(zero.toolCount, 0)
  assert.equal(zero.cacheHitPct, null)

  const other = await sessionDetail(claude.sessionId, { mode: 'local', privacy: false, paths })
  assert(other)
  assert.equal(other.turnCount, 4)
  assert(other.turns.every((x) => x.freshInput === 10 && x.totalInput === 20 && x.cacheHitPct === 40 && x.totalTokens === 23))
  assert.equal(other.turns[1].largestToolOutputChars, sourceText.length * 1600)
  assert.equal(other.turns[3].errorToolCount, 1)
  const repeated = other.findings.find((f) => f.kind === 'repeated_file_read')
  assert.deepEqual(repeated?.params, { file: 'parser.ts', readCount: 3 })
  assert.equal(repeated?.turnEnd, 3)
  assert(other.findings.some((f) => f.kind === 'large_tool_output'))
  assert.deepEqual(other.shareMetrics.turnBars[0], { cacheRead: 8, freshAndWrite: 12, output: 3, hasBreak: false })
  assertSanitized([list, detail, other, await readSessions('codex', paths.codex), await readSessions('claude', paths.claude)])
})

test('Cachefy classifies a 35-point drop, idle priority, model switch and context reset', async (t) => {
  const { paths } = await roots(t)
  const cases: { reason: CacheBreakReason; gap: number; model: string; input: number; cached: number }[] = [
    { reason: 'idle_ttl', gap: 300, model: 'gpt-5-mini', input: 2_000, cached: 0 },
    { reason: 'model_switch', gap: 10, model: 'gpt-5-mini', input: 2_000, cached: 0 },
    { reason: 'context_reset', gap: 10, model: 'gpt-5-codex', input: 5_999, cached: 0 },
    { reason: 'prefix_shift', gap: 10, model: 'gpt-5-codex', input: 10_000, cached: 4_500 },
  ]
  for (const { reason, gap, model, input, cached } of cases) {
    await writeRows(join(paths.codex, reason + '.jsonl'), [
      meta(reason),
      codexUsage(ts(-gap), reason + '-1', 10_000, 8_000),
      codexUsage(ts(0), reason + '-2', input, cached, { model }),
    ])
  }
  await writeRows(join(paths.codex, 'below-threshold.jsonl'), [
    meta('no-break'), codexUsage(ts(-20), 'no-break-1', 10_000, 8_000), codexUsage(ts(0), 'no-break-2', 10_000, 4_501),
  ])
  const rows = await readSessions('codex', paths.codex)
  const details = await Promise.all(rows.map(({ sessionId }) => sessionDetail(sessionId, { mode: 'local', privacy: true, paths })))
  assert.deepEqual(details.flatMap((d) => d?.turns[1].cacheBreak?.reason ?? []).sort(), cases.map((c) => c.reason).sort())
  const atBoundary = details.find((d) => d?.turns[1].cacheBreak?.reason === 'prefix_shift')!
  assert.equal(atBoundary.turns[1].cacheBreak?.dropPct, 35)
  assert.equal(atBoundary.turns[1].cacheBreak?.estWastedTokens, 3_500)
  assert.equal(details.find((d) => d?.turns[1].gapSec === 300)?.turns[1].cacheBreak?.estWastedTokens, 2_000)
  assert.equal(details.filter((d) => d?.cacheBreakCount === 0).length, 1)
})

test('Cachefy demo exercises all detectors and grades, with deterministic masked aliases', async (t) => {
  const { paths } = await roots(t)
  const options = { mode: 'demo', privacy: true, now: anchor, paths } as const
  const list = await listSessions({ ...options, range: '1h', source: 'all', projectId: null })
  assert.deepEqual(list.sessions.map((s) => [s.sessionId, s.grade, s.projectName]), [
    ['demo_sess_spike', 'D', 'Project 01'], ['demo_sess_loop', 'C', 'Project 02'],
    ['demo_sess_tax', 'B', 'Project 01'], ['demo_sess_healthy', 'A', 'Project 03'],
  ])
  assert.equal(list.overview.totalCacheBreaks, 2)
  const details = await Promise.all(list.sessions.map((s) => sessionDetail(s.sessionId, options)))
  const [spike, loop, tax, healthy] = details
  assert(spike && loop && tax && healthy)
  assert.equal(spike.turns[2].gapSec, 360)
  assert.equal(spike.turns[2].cacheBreak?.reason, 'idle_ttl')
  assert.equal(spike.turns[2].largestToolOutputChars, 52_400)
  assert.equal(spike.shareMetrics.turnBars.filter((b) => b.hasBreak).length, 1)
  assert.deepEqual(loop.findings.map((f) => [f.kind, f.turnStart, f.turnEnd]), [
    ['repeated_file_read', 1, 4], ['spin_loop', 1, 4],
  ])
  assert.equal(loop.findings[0].params.file, 'file-01.ts')
  assert.equal(tax.contextTaxTokens, 14_000)
  assert.equal(tax.turns[1].cacheBreak?.reason, 'model_switch')
  assert.equal(healthy.cacheHitPct, 92)
  assert.equal(healthy.cacheBreakCount, 0)
  assert.equal(healthy.findingsCount, 0)
  assert(details.every((d) => d!.recommendations.length === d!.findingsCount))
  assert.deepEqual(await sessionDetail('demo_sess_spike', options), spike)
})

test('Cachefy detects a high-token repeated tool streak without tool errors', async (t) => {
  const { paths } = await roots(t)
  const events: unknown[] = [meta('streak')]
  for (let i = 1; i <= 5; i++) {
    const timestamp = ts(-30 + i)
    const name = i === 1 || i === 5 ? 'read_file' : 'shell'
    events.push(item(timestamp, 'function_call', { name, call_id: 'call-' + i }))
    events.push(codexUsage(timestamp, 'streak-' + i, 10_000, 0))
  }
  await writeRows(join(paths.codex, 'streak.jsonl'), events)
  const [session] = await readSessions('codex', paths.codex)
  const detail = await sessionDetail(session.sessionId, { mode: 'local', privacy: true, paths })
  assert(detail)
  assert(detail.turns.every((turn) => turn.errorToolCount === 0))
  assert.deepEqual(detail.findings.map((f) => [f.kind, f.turnStart, f.turnEnd]), [['spin_loop', 2, 4]])
})

test('Cachefy cache sees concurrent reads, appends and deletions', async (t) => {
  const { paths, codexFile } = await fixtures(t)
  const [initial, concurrent] = await Promise.all([readSessions('codex', paths.codex), readSessions('codex', paths.codex)])
  assert.deepEqual(initial, concurrent)
  assert.equal(initial.length, 2)
  const sessionId = initial.find((s) => s.turns.length === 2)!.sessionId
  await appendFile(codexFile, JSON.stringify(codexUsage(ts(-10), 'new-response', 50, 0, { turn_id: 'ct3' })) + '\n')
  assert.equal((await readSessions('codex', paths.codex)).find((s) => s.sessionId === sessionId)?.turns.length, 3)
  await unlink(codexFile)
  assert.equal((await readSessions('codex', paths.codex)).find((s) => s.sessionId === sessionId)?.turns.length, 1)
})

test('Cachefy skips directory links while walking the session tree', async (t) => {
  const { base, paths } = await roots(t)
  const linked = join(base, 'linked-target')
  await mkdir(linked)
  await writeRows(join(linked, 'hidden.jsonl'), [meta('linked'), codexUsage(ts(0), 'linked-response', 42, 0)])
  try {
    await symlink(linked, join(paths.codex, 'linked'), process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
    return t.skip('This environment cannot create directory links')
  }
  assert.equal((await readSessions('codex', linked)).length, 1)
  assert.deepEqual(await readSessions('codex', paths.codex), [])
})

test('Cachefy HTTP list/detail support local, demo, filters, privacy and existing request guards', async (t) => {
  const { paths } = await fixtures(t, new Date())
  const server = app({ paths })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  const address = server.address()
  assert(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const get = (route: string, headers?: Record<string, string>) => fetch(base + route, { headers })

  const demo = await get('/api/sessions?mode=demo')
  assert.equal(demo.status, 200)
  assert.equal(demo.headers.get('cache-control'), 'no-store')
  assert.equal(((await demo.json()) as SessionsListResponse).sessions.length, 4)
  const demoDetail = await get('/api/session?mode=demo&id=demo_sess_spike')
  assert.equal(demoDetail.status, 200)
  assert.equal(((await demoDetail.json()) as SessionDetail).grade, 'D')

  const local = await get('/api/sessions?mode=local&range=1h&source=claude')
  assert.equal(local.status, 200)
  const list = await local.json() as SessionsListResponse
  assert.equal(list.privacy, true)
  assert.equal(list.sessions.length, 1)
  assert.match(list.sessions[0].projectName, /^Project \d+$/)
  assert.equal(list.overview.bySource.codex.sessions, 0)
  assert.equal(list.overview.bySource.codex.cacheHitPct, null)
  const { sessionId, projectId, projectName } = list.sessions[0]
  const filter = await get('/api/sessions?range=all&projectId=' + projectId)
  assert.deepEqual(((await filter.json()) as SessionsListResponse).sessions.map((s) => s.sessionId), [sessionId])
  const empty = await get('/api/sessions?range=all&projectId=prj_missing')
  assert.equal(((await empty.json()) as SessionsListResponse).overview.overallGrade, null)

  for (const privacy of ['0', '1']) {
    const detailResponse = await get('/api/session?id=' + sessionId + '&privacy=' + privacy)
    assert.equal(detailResponse.status, 200)
    const detail = await detailResponse.json() as SessionDetail
    assert.equal(detail.projectName, privacy === '1' ? projectName : 'Notes')
    assert.equal(detail.findings.find((f) => f.kind === 'repeated_file_read')?.params.file,
      privacy === '1' ? 'file-01.ts' : 'parser.ts')
    assert(!('projectName' in detail.shareMetrics))
    assert(!('toolNames' in detail.shareMetrics.turnBars[0]))
    const listResponse = await get('/api/sessions?source=claude&privacy=' + privacy)
    assert.equal(listResponse.status, 200)
    assertSanitized([await listResponse.json(), detail])
  }

  for (const route of ['/api/session', '/api/session?id=' + encodeURIComponent(filePath),
    '/api/session?mode=local&id=demo_sess_spike', '/api/session?mode=demo&id=' + sessionId]) {
    assert.equal((await get(route)).status, 404, route)
  }
  for (const route of [
    '/api/sessions?mode=demo&mode=local', '/api/session?id=a&id=b', '/api/sessions?source=antigravity',
    '/api/sessions?range=custom', '/api/sessions?unexpected=1', '/api/session?privacy=2',
  ]) {
    assert.equal((await get(route)).status, 400, route)
  }
  assert.equal((await get('/api/sessions?mode=demo', { Origin: 'https://example.org' })).status, 403)
  assert.equal((await get('/api/session?mode=demo&id=demo_sess_spike', { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  await new Promise<void>((resolve, reject) => {
    request(base + '/api/sessions?mode=demo', { headers: { Host: 'localhost:' + address.port } }, (res) => {
      assert.equal(res.statusCode, 403)
      res.resume().on('end', resolve)
    }).on('error', reject).end()
  })
})
