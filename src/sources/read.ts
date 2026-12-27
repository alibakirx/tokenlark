import {createReadStream} from 'node:fs'
import {lstat, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import type {Source,Report} from '../contract.js'

export type Event = {time:number; project:string; model:string; tokens:number}
type State = Report['sources'][number]
const valid = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n)>=0
function total(...parts: number[]) {
  return parts.every(valid) ? parts.reduce((a,b)=>a+b,0) : NaN
}
export async function read(id:Source, root:string, since:number) {
  const state:State={id,status:'missing',skipped:0}
  const events=new Map<string,Event>(), legacy=new Map<string,Map<string,Event>>()
  const modern=new Set<string>()
  let files=0, failures=0
  async function parse(file:string) {
    let session=file, project='', model='', lineNo=0
    const stream=createReadStream(file,{encoding:'utf8'})
    const lines=createInterface({input:stream,crlfDelay:Infinity})
    try {
      for await(const line of lines){
        lineNo++
        if(!line.trim()) continue
        try {
          const o=JSON.parse(line), p=o.payload??o
          let tokens:number, key:string, target=events
          if(id==='codex'){
            const kind=p.type??o.type
            if(kind==='session_meta'){
              session=p.session_id||p.id||file
              project=p.cwd||''
              continue
            }
            if(kind==='turn_context'){
              project=p.cwd||project
              model=p.model||model
              continue
            }
            if(kind!=='token_usage_record' && kind!=='token_count') continue
            const current=kind==='token_usage_record'
            const u=current?p.usage:p.info?.last_token_usage
            if(!u && !current) continue
            tokens=u.total_tokens??total(u.input_tokens,u.output_tokens)
            if(current){
              model=p.model||model
              key=p.response_id||file+':'+lineNo
            } else {
              if(!legacy.has(session)) legacy.set(session,new Map())
              target=legacy.get(session)!
              key=JSON.stringify([session,p.info.total_token_usage?.total_tokens??o.timestamp,tokens])
            }
          }else{
            if(o.type!=='assistant'||o.isApiErrorMessage||o.message?.model==='<synthetic>') continue
            const m=o.message,u=m.usage
            if(!u) continue
            project=o.cwd||''
            model=m.model||''
            key=m.id?JSON.stringify([m.id,o.requestId]):o.uuid||file+':'+lineNo
            tokens=total(u.input_tokens,u.output_tokens,u.cache_read_input_tokens??0,u.cache_creation_input_tokens??0)
          }
          const time=Date.parse(o.timestamp)
          if(!valid(tokens)||!Number.isFinite(time)) throw Error()
          if(time<since) continue
          if(id==='codex' && target===events) modern.add(session)
          if(typeof project!=='string') project=''
          const safeModel=typeof model==='string' && /^(gpt-|claude-|o[1-9]|codex)[a-zA-Z0-9._-]{0,72}$/.test(model)?model:'Unknown'
          target.set(key,{time,project,model:safeModel,tokens})
        }catch{state.skipped++}
      }
    }finally{stream.destroy()}
  }
  async function walk(path:string){
    try {
      const stat=await lstat(path)
      if(stat.isSymbolicLink()) return
      if(stat.isDirectory()){
        for(const entry of await readdir(path,{withFileTypes:true})){
          if(entry.isDirectory()||entry.isFile()&&entry.name.endsWith('.jsonl')) await walk(join(path,entry.name))
        }
      }else if(stat.isFile() && stat.mtimeMs>=since){
        await parse(path)
        files++
      }
    }catch(e){
      if(path!==root||(e as NodeJS.ErrnoException).code!=='ENOENT') failures++
    }
  }
  await walk(root)
  for(const [sid,records] of legacy) if(!modern.has(sid)) for(const [key,event] of records) events.set(key,event)
  state.status=failures&&!files?'error':failures||state.skipped?'partial':files?'ok':'missing'
  return {state,events:[...events.values()]}
}
