import { build } from 'esbuild'
import { readdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const windows = process.argv.includes('--windows')
const read = path => readFileSync(path, 'utf8')
const version = JSON.parse(read('package.json')).version
const assets = {'/index.html':read('web/index.html')}
for (const name of readdirSync('web/assets')) {
  if (!/\.(js|css)$/.test(name)) throw Error('Unexpected asset: '+name)
  assets['/assets/'+name] = read('web/assets/'+name)
}
let notices = read('LICENSE') + '\n' + ['react','react-dom','scheduler'].map(name =>
  name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n')
if (windows) {
  if(process.platform !== 'win32' || process.arch !== 'x64' || !process.env.NODE_LICENSE)
    throw Error('Build on Windows x64 with Node 26 and NODE_LICENSE pointing to its LICENSE file')
  notices += '\nNode '+process.version+'\n'+read(process.env.NODE_LICENSE)
}
const outfile = windows ? 'dist/windows.cjs' : 'dist/tokenlark.cjs'
await build({
  entryPoints:['src/cli.ts'], outfile, bundle:true, platform:'node', format:'cjs',
  target:'node20', banner:{js:windows?'':'#!/usr/bin/env node'},
  define:{ASSETS:JSON.stringify(assets),VERSION:JSON.stringify(version),NOTICES:JSON.stringify(notices)}
})
if (windows) {
  writeFileSync('dist/sea.json',JSON.stringify({main:outfile,output:'dist/Tokenlark-Windows-x64.exe',disableExperimentalSEAWarning:true}))
  execFileSync(process.execPath,['--build-sea','dist/sea.json'],{stdio:'inherit'})
} else chmodSync(outfile,0o755)
