import {join} from 'node:path'
import {homedir} from 'node:os'
import type {Report,Source} from '../contract.js'
import {read} from '../sources/read.js'

const ids:Source[]=['codex','claude']
const roots={
  codex:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions'),
  claude:join(process.env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude'),'projects')
}
function date(d:Date){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export async function report(days:Report['days'],mode:Report['mode'],now=new Date(),paths=roots):Promise<Report>{
  const result:Report={days,mode,generatedAt:now.toISOString(),sources:[],rows:[]}
  const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-days+1)
  if(mode==='demo'){
    for(const [i,id] of ids.entries()){
      result.sources.push({id,status:'ok',skipped:0})
      for(let n=days-1;n>=0;n--){
        const day=new Date(now.getFullYear(),now.getMonth(),now.getDate()-n)
        for(let j=0;j<3;j++) result.rows.push({date:date(day),source:id,project:'Project 0'+(j+1),
          model:i?'claude-demo':'gpt-demo',tokens:1200+((n+3)*(j+2)*(i+5)*547)%19000})
      }
    }
    return result
  }
  // Resolve aliases across the same full week for both views.
  const week=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6)
  const data=await Promise.all(ids.map(id=>read(id,paths[id],week.getTime())))
  const keys=[...new Set(data.flatMap(d=>d.events.map(e=>e.project)).filter(Boolean))].sort()
  const rows=new Map<string,Report['rows'][number]>()
  for(const {state,events} of data){
    result.sources.push(state)
    for(const e of events){
      if(e.time<start.getTime()||e.time>now.getTime()) continue
      const project=e.project?'Project '+String(keys.indexOf(e.project)+1).padStart(2,'0'):'Unknown'
      const row={date:date(new Date(e.time)),source:state.id,project,model:e.model}
      const key=JSON.stringify(row)
      rows.set(key,{...row,tokens:(rows.get(key)?.tokens??0)+e.tokens})
    }
  }
  result.rows=[...rows.values()].sort((a,b)=>a.date.localeCompare(b.date)||b.tokens-a.tokens)
  return result
}
