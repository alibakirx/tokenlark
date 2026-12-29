import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { createInterface } from 'node:readline'

const exe = process.argv[2]?.endsWith('.exe')
const file = resolve(process.argv[2] || 'dist/tokenlark.cjs')
const packageVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const runtime = exe ? file : process.execPath
const entryArgs = exe ? [] : [file]
const env = exe ? { ...process.env, PATH: '' } : process.env
assert.equal(execFileSync(runtime, [...entryArgs, '--version'], { cwd: tmpdir(), env, encoding: 'utf8', windowsHide: true }).trim(), packageVersion)
const busy = createServer()
busy.on('error', e => { if (e.code !== 'EADDRINUSE') throw e })
busy.listen(4317,'127.0.0.1')
const child = spawn(runtime, [...entryArgs, '--no-open','--demo'], {
  cwd:tmpdir(), env, windowsHide:true, stdio:['ignore','pipe','inherit']
})
const timeout = setTimeout(()=>child.kill(),18000)
try {
  let url
  for await (const line of createInterface({input:child.stdout})) {
    if(line.startsWith('http://')) { url = new URL(line); break }
  }
  assert(url)
  assert.equal(url.hostname,'127.0.0.1')
  assert.notEqual(url.port,'4317')
  assert.equal(url.search,'?mode=demo')
  const html=await (await fetch(url)).text()
  assert(html.includes('Tokenlark'))
  const assets=[...html.matchAll(/"(\/assets\/[^"]+)"/g)]
  assert(assets.length >= 2)
  for(const [,asset] of assets) assert((await (await fetch(url.origin+asset)).text()).length>100)
  const report=await (await fetch(url.origin+'/api/report?mode=demo')).json()
  assert.equal(report.rows.length,42)
  const report24=await (await fetch(url.origin+'/api/report?mode=demo&range=24h')).json()
  assert.equal(report24.range,'24h')
  assert.ok(report24.buckets.length>=24)
  const recs=await (await fetch(url.origin+'/api/records?mode=demo&range=24h&view=events&page=1&pageSize=25')).json()
  assert.ok(recs.totalItems>0)
  const csv=await (await fetch(url.origin+'/api/export.csv?mode=demo&range=24h&view=events')).text()
  assert(csv.startsWith('timestamp_utc,source,'))
  const sessions=await (await fetch(url.origin+'/api/sessions?mode=demo&range=7d')).json()
  assert.equal(sessions.sessions.length,4)
  const detail=await (await fetch(url.origin+'/api/session?mode=demo&id=demo_sess_spike')).json()
  assert.equal(detail.grade,'D')
  assert.ok(detail.shareMetrics.turnBars.length>=4)
  console.log('OK: packaged UI, assets, v0.5 Cachefy & v0.4 demo APIs, CSV export and fallback port',url.port)
} finally {
  clearTimeout(timeout)
  busy.close()
  if(child.exitCode===null && child.signalCode===null) {const exit=once(child,'exit');child.kill();await exit}
}
