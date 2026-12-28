import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {report} from '../src/core/report.js'
import {app} from '../src/http.js'

const now=new Date(2020,11,27,12)
const timestamp=new Date(2020,11,27,0).toISOString()
const yesterday=new Date(2020,11,26,23,59).toISOString()
const usage={input_tokens:100,output_tokens:20,cached_input_tokens:30,reasoning_output_tokens:5}
const current={timestamp,type:'token_usage_record',payload:{response_id:'r',model:'gpt-test',usage}}
const old={timestamp,type:'event_msg',payload:{type:'token_count',info:{last_token_usage:usage,total_token_usage:{total_tokens:4500}}}}
const claude={timestamp,type:'assistant',cwd:'PRIVATE',requestId:'private-id',message:{id:'m',model:'claude-test',content:'SECRET',usage:{input_tokens:10,output_tokens:3,cache_creation_input_tokens:2,cache_read_input_tokens:8}}}
test('local files, duplicates, time windows, privacy and invalid rows',async t=>{
  const base=await mkdtemp(join(tmpdir(),'tracker-'))
  t.after(()=>rm(base,{recursive:true,force:true}))
  const paths={codex:join(base,'c'),claude:join(base,'a')}
  const run=(days:1|7)=>report(days,'local',now,paths)
  assert.deepEqual((await run(1)).sources.map(s=>s.status),['missing','missing'])
  for(const path of Object.values(paths)) await mkdir(path)
  const put=(path:string,events:unknown[])=>writeFile(path,events.map(e=>JSON.stringify(e)).join('\n'))
  await put(join(paths.codex,'a.jsonl'),[{type:'session_meta',payload:{cwd:'PRIVATE'}},old,current,current])
  await put(join(paths.codex,'b.jsonl'),[old,old].map(o=>({...o,timestamp:yesterday})))
  await put(join(paths.claude,'a.jsonl'),[claude,claude,{...claude,isApiErrorMessage:true,requestId:'other'}])
  await writeFile(join(paths.claude,'bad.jsonl'),'{')
  const day=await run(1)
  assert.deepEqual(day.rows.map(r=>r.tokens),[120,23])
  assert.equal(day.rows[0].project,day.rows[1].project)
  assert.deepEqual(day.sources[1],{id:'claude',status:'partial',skipped:1})
  assert.doesNotMatch(JSON.stringify(day),/PRIVATE|SECRET|private-id/)
  assert.deepEqual(await run(1),day)
  assert.deepEqual((await run(7)).rows.map(r=>r.tokens),[120,120,23])
})
test('demo is isolated and has a consistent today',async()=>{
  const week=await report(7,'demo',now)
  assert.deepEqual(week.rows.slice(-3), (await report(1,'demo',now)).rows.slice(-3))
  assert.equal(week.rows.length,42)
})
test('HTTP boundary',async t=>{
  const server=app()
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close()})
  const addr=server.address()
  assert(addr && typeof addr==='object')
  const url='http://127.0.0.1:'+addr.port
  for(const query of ['days=2','mode=bogus','path=leak','days=1&days=7'])
    assert.equal((await fetch(url+'/api/report?'+query)).status,400)
  assert.equal((await fetch(url+'/api/report',{headers:{Origin:'https://example.org'}})).status,403)
  for(const headers of [{Origin:url},{Origin:'https://example.org','X-Tokenlark':'quota'}]){
    const response=await fetch(url+'/api/antigravity',{method:'POST',headers:new Headers(headers as Record<string,string>)})
    assert.equal(response.status,403)
  }
  assert.equal((await fetch(url+'/package.json')).status,404)
  assert.equal((await fetch(url+'/api/report',{method:'POST'})).status,405)
  assert.equal((await (await fetch(url+'/api/report?mode=demo')).json()).mode,'demo')
})


import {parseQuota} from '../src/antigravity.js'
test('Antigravity uses remaining percentages, never CLI token counters',()=>{
 const raw=JSON.stringify({status:'SUCCESS',usage:{total_tokens:0},response:'Gemini Models\tFive Hour Limit Remaining\t72%\t2027-01-01T10:00:00Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nPrivate\tWeekly Limit Remaining\t12%\t'})
 assert.deepEqual(parseQuota(raw),[{group:'Gemini Models',window:'5h',remaining:72,reset:'2027-01-01T10:00:00.000Z'},{group:'Claude and GPT models',window:'week',remaining:100,reset:null}])
 assert.throws(()=>parseQuota('{}'))
})
