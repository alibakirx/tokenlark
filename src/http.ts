import {queryQuota} from './antigravity.js'
import {createServer, type RequestListener} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {report} from './core/report.js'
const types:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.ico':'image/x-icon'}
export function app(dev?:RequestListener, assets?:Record<string,string>){
  let quota:ReturnType<typeof queryQuota>|undefined
  const pending=new Map<string,ReturnType<typeof report>>()
  return createServer(async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    function fail(code:number){res.writeHead(code);res.end()}
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    if(req.headers.host!==host||req.headers.origin && req.headers.origin!=='http://'+host||
      req.headers['sec-fetch-site']==='cross-site') return fail(403)
    if(req.url==='/api/antigravity'){
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-tokenlark']!=='quota') return fail(403)
      try{
        quota??=queryQuota().finally(()=>{quota=undefined})
        const rows=await quota
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify(rows))
      }catch{fail(503)}
      return
    }
    if(req.method!=='GET') return fail(405)
    try{
      const {pathname,searchParams:q}=new URL(req.url||'/', 'http://'+host)
      if(pathname==='/api/report'){
        const days=q.get('days')??'7',mode=q.get('mode')??'local'
        if((days!=='1'&&days!=='7')||(mode!=='demo'&&mode!=='local')||
          [...q.keys()].some(k=>!['days','mode'].includes(k)||q.getAll(k).length!==1)) return fail(400)
        const key=days+mode
        if(!pending.has(key)) pending.set(key,report(days==='1'?1:7,mode).finally(()=>pending.delete(key)))
        const body=await pending.get(key)
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify(body))
        return
      }
      if(pathname.startsWith('/api/')) return fail(404)
      if(dev) return dev(req,res)
      const file=pathname==='/'?'/index.html':pathname
      const mime=types[extname(file)]
      if(!mime||!/^\/(index\.html|assets\/[\w.-]+)$/.test(file)) return fail(404)
      const content=assets ? assets[file] : await readFile('web'+file).catch(()=>null)
      if(!content) return fail(404)
      res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'")
      res.setHeader('Content-Type',mime)
      res.end(content)
    }catch{fail(500)}
  })
}
