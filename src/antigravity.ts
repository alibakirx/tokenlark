import {execFile} from 'node:child_process'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'

export function parseQuota(raw:string){
  const envelope=JSON.parse(raw)
  if(envelope.status!=='SUCCESS'||typeof envelope.response!=='string') throw Error('Unavailable')
  const rows=[]
  for(const line of envelope.response.split(/\r?\n/)){
    const [group,label,value,reset]=line.split('\t')
    const window=label==='Weekly Limit Remaining'?'week':label==='Five Hour Limit Remaining'?'5h':null
    if(!window||!group||!/^\d{1,3}%$/.test(value)||!['Gemini Models','Claude and GPT models'].includes(group)) continue
    const remaining=parseInt(value,10)
    if(remaining>100) continue
    rows.push({group,window,remaining,reset:reset&&Number.isFinite(Date.parse(reset))?new Date(reset).toISOString():null})
  }
  if(!rows.length) throw Error('No known limits')
  return rows
}
export async function queryQuota(){
  const binary=process.platform==='win32'?join(homedir(),'AppData','Local','agy','bin','agy.exe'):'agy'
  const {stdout}=await promisify(execFile)(binary,['usage','--json'],{
    cwd:homedir(),timeout:18000,maxBuffer:65536,windowsHide:true,encoding:'utf8'
  })
  return parseQuota(stdout)
}
