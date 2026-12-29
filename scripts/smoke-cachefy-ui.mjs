import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app } from '../dist/src/http.js'
import { LocalStore } from '../dist/src/core/store.js'

// Run after npm run build. Pass the index.mjs path of an installed playwright-core if needed.
const { chromium } = await import(process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : 'playwright-core')
const work = await mkdtemp(join(tmpdir(), 'tokenlark-cachefy-ui-'))
const paths = { codex: join(work, 'codex'), claude: join(work, 'claude') }
const now = Date.now()
const timestamp = (i) => new Date(now - 20_000 + i * 1000).toISOString()
const privateProject = 'AuditPrivateProject'
const privateFile = 'audit-private-source.ts'
const filePath = '/Users/audit/development/' + privateProject + '/' + privateFile
const privateNames = new RegExp([privateProject, privateFile, '/Users/audit', 'AuditCodexProject'].join('|'))
const rows = []
for (let i = 0; i < 3; i++) {
  rows.push({
    type: 'assistant', sessionId: 'audit-claude', cwd: '/Users/audit/development/' + privateProject, timestamp: timestamp(i),
    message: {
      id: 'message-' + i, model: 'claude-audit',
      usage: { input_tokens: 120, output_tokens: 30, cache_read_input_tokens: 500, cache_creation_input_tokens: 30 },
      content: [{ type: 'tool_use', id: 'tool-' + i, name: 'Read', input: { file_path: filePath } }],
    },
  })
  rows.push({
    type: 'user', sessionId: 'audit-claude', timestamp: timestamp(i),
    message: { content: [{ type: 'tool_result', tool_use_id: 'tool-' + i, content: 'fixture source' }] },
  })
}
const codex = [
  { type: 'session_meta', payload: { id: 'audit-codex', cwd: 'C:\\Users\\audit\\AuditCodexProject' } },
  ...[0, 50].map((tokens, i) => ({
    type: 'token_usage_record', timestamp: timestamp(i + 3),
    payload: { response_id: 'response-' + i, model: 'gpt-5-audit', usage: {
      input_tokens: tokens, cached_input_tokens: 0, output_tokens: 0,
    } },
  })),
]

const pause = () => {
  let release
  const done = new Promise((resolve) => { release = resolve })
  return { release, done }
}
const savedGates = []
function gate() {
  const wait = pause()
  savedGates.push(wait)
  return wait
}

let server
let browser
let stage = 'setup'
try {
  await Promise.all(Object.values(paths).map((path) => mkdir(path)))
  await Promise.all([
    writeFile(join(paths.claude, 'audit.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n')),
    writeFile(join(paths.codex, 'audit.jsonl'), codex.map((r) => JSON.stringify(r)).join('\n')),
  ])
  server = app({ paths, store: new LocalStore(join(work, 'store')) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.setDefaultTimeout(10_000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.addInitScript(() => {
    localStorage.setItem('tokenlark_ui_prefs_v4', JSON.stringify({ lang: 'en', privacy: true, animations: false }))
    const fetch = window.fetch
    window.completedDetails = 0
    window.fetch = (input, init) => {
      // Deliver late responses even when the component aborts its own request.
      const path = new URL(String(input), location.href).pathname
      if (path.startsWith('/api/session') || path === '/api/antigravity') {
        return fetch(input, { ...init, signal: undefined }).then((response) => {
          if (path !== '/api/sessions') setTimeout(() => window.completedDetails++, 0)
          return response
        })
      }
      return fetch(input, init)
    }
    window.cardText = []
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.cardText.push(String(text))
      return fillText.call(this, text, ...rest)
    }
  })

  const routeIs = (pathname, params = {}) => (message) => {
    const url = new URL(message.url())
    return url.pathname === pathname && Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value)
  }
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const selected = () => page.locator('.v35-order-list [aria-selected="true"]')
  const list = () => page.locator('.v35-order-list')
  const navigate = (name) => button(name).click()
  const png = async () => {
    const dialog = page.getByRole('dialog')
    const preview = dialog.locator('img')
    await preview.waitFor()
    await preview.evaluate((image) => image.decode())
    assert.deepEqual(await preview.evaluate((image) => [image.naturalWidth, image.naturalHeight]), [1080, 1350])
    return preview.getAttribute('src')
  }

  await page.goto(origin + '/?mode=local')
  stage = 'preferences and tool counts'
  await button('Privacy mode on (names masked)').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), privateNames)
  await navigate('Privacy mode on (names masked)')
  const events = page.locator('.v35-kpi-card .v35-big').first()
  await events.waitFor()
  assert.equal(await events.textContent(), '5')
  const claudeToggle = page.locator('.tool-chip').filter({ hasText: 'Claude' })
  await claudeToggle.click()
  assert.equal(await events.textContent(), '2')
  await claudeToggle.click()

  // Hold the masked list long enough to check what is rendered between the click and the response.
  stage = 'privacy transition'
  const masked = gate()
  let holdMasked = true
  await page.route('**/api/sessions?**', async (route) => {
    const q = new URL(route.request().url()).searchParams
    if (holdMasked && q.get('mode') === 'local' && q.get('privacy') === '1') {
      await masked.done
    }
    await route.continue()
  })
  await navigate('Cachefy')
  await list().getByText(privateProject, { exact: true }).click()
  await page.getByText(privateFile, { exact: false }).first().waitFor()
  const listRequested = page.waitForRequest(routeIs('/api/sessions', { mode: 'local', privacy: '1' }))
  await navigate('Enable privacy mode')
  await listRequested
  assert.doesNotMatch(await page.locator('body').innerText(), privateNames)
  holdMasked = false
  masked.release()
  await list().getByText('claude-audit', { exact: true }).click()
  await page.getByText('file-01.ts', { exact: false }).first().waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), privateNames)

  await navigate('Share health card')
  stage = 'session PNG'
  await png()
  assert.doesNotMatch((await page.evaluate(() => window.cardText)).join('\n'), privateNames)
  assert.match(await page.getByRole('dialog').locator('a[download]').getAttribute('download'), /tokenlark-cachefy-local-.*\.png$/)
  await page.keyboard.press('Escape')

  const rangeResponse = page.waitForResponse(routeIs('/api/sessions', { mode: 'local', range: 'all', privacy: '1' }))
  stage = 'custom range and Overview pulse'
  await page.getByRole('tab', { name: 'Custom', exact: true }).click()
  await navigate('Apply')
  assert.equal((await rangeResponse).status(), 200)
  await page.getByText('Custom date ranges map to All time in Cachefy.').waitFor()
  await list().waitFor()

  await page.locator('.cachefy-stack').getByRole('tab', { name: 'Codex', exact: true }).click()
  await list().getByText('gpt-5-audit', { exact: true }).waitFor()
  assert.equal(await list().getByRole('option').count(), 1)
  await navigate('Overview')
  assert.equal(await page.locator('.v35-growth-num > strong').textContent(), '75.0%')

  const oldQuota = gate()
  stage = 'quota request'
  await page.route('**/api/antigravity', async (route) => {
    await oldQuota.done
    await route.fulfill({ json: [{ group: 'Claude and GPT models', window: '5h', remaining: 13, reset: null }] })
  })
  const quotaRequested = page.waitForRequest(routeIs('/api/antigravity'))
  await navigate('Check quota')
  await quotaRequested
  await navigate('Cachefy')
  await list().waitFor()

  // Delay one local detail and the first demo detail, then deliver them into a new local session.
  stage = 'late responses across mode changes'
  const oldLocal = gate()
  const oldDemo = gate()
  let delayLocal = true
  let delayDemo = true
  await page.route('**/api/session?**', async (route) => {
    const q = new URL(route.request().url()).searchParams
    if (q.get('mode') === 'local' && delayLocal) {
      delayLocal = false
      await oldLocal.done
    } else if (q.get('mode') === 'demo' && delayDemo) {
      delayDemo = false
      await oldDemo.done
    }
    await route.continue()
  })
  const localRequested = page.waitForRequest(routeIs('/api/session', { mode: 'local' }))
  await list().getByText('claude-audit', { exact: true }).click()
  await localRequested
  await navigate('Settings')
  await navigate('Open demo')
  const demoRequested = page.waitForRequest(routeIs('/api/session', { mode: 'demo' }))
  await navigate('Cachefy')
  await demoRequested
  assert.equal(await list().getByRole('option').count(), 4)
  await navigate('Show my usage')
  await navigate('Cachefy')
  await selected().getByText('gpt-5-audit', { exact: true }).waitFor()
  await page.locator('.v35-waterfall-card .card-sub').filter({ hasText: /gpt-5-audit/ }).waitFor()
  const completed = await page.evaluate(() => window.completedDetails)
  oldLocal.release()
  oldDemo.release()
  oldQuota.release()
  await page.waitForFunction((expected) => window.completedDetails >= expected, completed + 3)
  assert.match(await page.locator('.v35-waterfall-card .card-sub').innerText(), /gpt-5-audit/)
  assert.equal(await list().getByRole('option').count(), 2)
  assert.doesNotMatch(await page.locator('body').innerText(), privateNames)
  await navigate('Overview')
  await button('Check quota').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /\b13%/)

  // The weekly card must contain the same seven local days in both a short and an all-time range.
  stage = 'weekly PNG'
  await page.getByRole('tab', { name: /1 hour|^1h$/i }).click()
  await navigate('Share card')
  const hourPng = await png()
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: /All time/ }).click()
  await navigate('Share card')
  assert.equal(await png(), hourPng)
  await page.keyboard.press('Escape')

  assert.deepEqual(pageErrors, [])
  console.log('OK: browser privacy and prefs migration, late Cachefy and quota replies, custom range, tool counts and both PNG cards')
} catch (error) {
  throw new Error('Cachefy browser smoke failed at ' + stage, { cause: error })
} finally {
  for (const wait of savedGates) wait.release()
  await browser?.close()
  if (server) await new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  })
  await rm(work, { recursive: true, force: true })
}
