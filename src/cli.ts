import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { app } from './http.js'

declare const ASSETS: Record<string, string>
declare const VERSION: string
declare const NOTICES: string

const args = process.argv.slice(2)
const help = 'Usage: tokenlark [--no-open] [--demo | --local] [--help] [--version] [--licenses]'
if (args.includes('--help') || args.includes('-h')) {
  console.log(help)
} else if (args.includes('--version') || args.includes('-v')) {
  console.log(VERSION)
} else if (args.includes('--licenses')) {
  console.log(NOTICES)
} else if (args.some(a => !['--no-open','--demo','--local'].includes(a)) ||
           (args.includes('--local') && args.includes('--demo'))) {
  console.error(help)
  process.exitCode = 1
} else {
  const host = '127.0.0.1'
  const mode = args.includes('--demo') ? '?mode=demo' : args.includes('--local') ? '?mode=local' : ''
  const server = app(undefined, ASSETS)
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      server.listen(0, host)
      return
    }
    console.error('Could not start Tokenlark:', err.message)
    process.exitCode = 1
  })
  server.once('listening', () => {
    const address = server.address()
    if (!address || typeof address === 'string') return
    const url = 'http://' + host + ':' + address.port + '/' + mode
    console.log('Tokenlark ' + VERSION + '\n' + url + '\nKeep this window open. Press Ctrl+C to stop.')
    if (args.includes('--no-open')) return
    const command = process.platform === 'win32'
      ? join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe')
      : process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open'
    const child = spawn(command, [url], {stdio:'ignore', windowsHide:true})
    child.on('error', () => console.log('Open the URL above in your browser.'))
    child.unref()
  })
  server.listen(4317, host)
}
