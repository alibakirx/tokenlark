import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { QuotaRow } from './contract.js'

const SUPPORTED_GROUPS = ['Gemini Models', 'Claude and GPT models']

export function parseQuota(raw: string): QuotaRow[] {
  const envelope = JSON.parse(raw)
  if (envelope.status !== 'SUCCESS' || typeof envelope.response !== 'string') {
    throw Error('Unavailable')
  }
  const bySlot = new Map<string, QuotaRow>()
  for (const line of envelope.response.split(/\r?\n/)) {
    const [group, label, value, reset] = line.split('\t')
    const window =
      label === 'Weekly Limit Remaining'
        ? 'week'
        : label === 'Five Hour Limit Remaining'
          ? '5h'
          : null
    if (!window || !group || !/^\d{1,3}%$/.test(value) || !SUPPORTED_GROUPS.includes(group)) continue
    const remaining = parseInt(value, 10)
    if (remaining > 100) continue
    bySlot.set(`${group}|${window}`, {
      group,
      window,
      remaining,
      reset: reset && Number.isFinite(Date.parse(reset)) ? new Date(reset).toISOString() : null,
    })
  }
  const rows = [...bySlot.values()]
  if (!rows.length) throw Error('No known limits')
  return rows
}

export async function queryQuota(): Promise<QuotaRow[]> {
  const binary =
    process.platform === 'win32'
      ? join(homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe')
      : 'agy'
  const { stdout } = await promisify(execFile)(binary, ['usage', '--json'], {
    cwd: homedir(),
    timeout: 18000,
    maxBuffer: 65536,
    windowsHide: true,
    encoding: 'utf8',
  })
  return parseQuota(stdout)
}
