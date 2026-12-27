import {app} from './http.js'
const dev=process.argv.includes('--dev')
const vite=dev?await (await import('vite')).createServer({
  server:{middlewareMode:true,hmr:false,cors:false,fs:{strict:true}},
  appType:'spa'
}):undefined
app(vite?.middlewares).listen(4317,'127.0.0.1',()=>console.log('http://127.0.0.1:4317'))
