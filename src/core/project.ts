import { createHash } from 'node:crypto'

export interface ProjectIdentity {
  projectId: string
  baseName: string
  normalizedKey: string
}

export function normalizeProjectPath(raw: string): ProjectIdentity {
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  if (!trimmed) {
    return { projectId: 'prj_unknown', baseName: 'Unknown', normalizedKey: '' }
  }

  // Convert backslashes to forward slashes and collapse repeated slashes (preserving leading // for UNC)
  const isUnc = trimmed.startsWith('\\\\') || trimmed.startsWith('//')
  let unified = trimmed.replace(/\\/g, '/')
  if (isUnc) {
    unified = '//' + unified.slice(2).replace(/\/+/g, '/')
  } else {
    unified = unified.replace(/\/+/g, '/')
  }

  // Strip trailing slashes except bare root "/" or Windows drive root "C:/"
  while (unified.length > 1 && unified.endsWith('/') && !/^[A-Za-z]:\/$/.test(unified)) {
    unified = unified.slice(0, -1)
  }

  // Canonical key for stable hashing (normalize drive letter casing on Windows paths)
  let canonical = unified
  if (/^[a-zA-Z]:(\/|$)/.test(canonical)) {
    canonical = canonical[0].toUpperCase() + canonical.slice(1)
  }

  const hash = createHash('sha256').update(canonical, 'utf8').digest('hex').slice(0, 10)
  const projectId = `prj_${hash}`

  // Extract full folder name (basename) safely without leaking parent path
  let baseName = 'Unknown'
  if (canonical === '/') {
    baseName = 'Root'
  } else if (/^[A-Z]:\/?$/.test(canonical)) {
    baseName = `Drive ${canonical[0]}`
  } else {
    const parts = canonical.split('/').filter(Boolean)
    const last = parts[parts.length - 1] ?? ''
    const cleaned = last.replace(/[\u0000-\u001f\u007f]/g, '').trim()
    baseName = cleaned ? cleaned.slice(0, 120) : 'Unknown'
  }

  return { projectId, baseName, normalizedKey: canonical }
}

export function shortDiscriminator(projectId: string): string {
  const clean = projectId.replace(/^prj_/, '')
  return clean.slice(0, 4)
}

export interface ResolvedProjectNames {
  displayNames: Map<string, string>
  defaultNames: Map<string, string>
  aliases: Map<string, string>
  hasCustomLabel: Map<string, boolean>
}

export function resolveProjectNames(
  projects: Map<string, string>, // projectId -> raw baseName
  customLabels: Record<string, string>,
  privacy: boolean,
): ResolvedProjectNames {
  const sortedIds = [...projects.keys()].sort()
  const aliases = new Map<string, string>()
  const defaultNames = new Map<string, string>()
  const displayNames = new Map<string, string>()
  const hasCustomLabel = new Map<string, boolean>()

  let aliasCounter = 1
  for (const id of sortedIds) {
    if (id === 'prj_unknown') {
      aliases.set(id, 'Unknown')
    } else {
      aliases.set(id, `Project ${String(aliasCounter++).padStart(2, '0')}`)
    }
  }

  // Detect colliding baseNames across distinct projectIds (case-insensitive)
  const nameCounts = new Map<string, number>()
  for (const id of sortedIds) {
    if (id === 'prj_unknown') continue
    const base = projects.get(id) || 'Unknown'
    const lower = base.toLocaleLowerCase('tr-TR')
    nameCounts.set(lower, (nameCounts.get(lower) ?? 0) + 1)
  }

  for (const id of sortedIds) {
    const alias = aliases.get(id) ?? 'Unknown'
    if (privacy) {
      defaultNames.set(id, alias)
      displayNames.set(id, alias)
      hasCustomLabel.set(id, false)
      continue
    }

    const base = projects.get(id) || 'Unknown'
    const collided = id !== 'prj_unknown' && (nameCounts.get(base.toLocaleLowerCase('tr-TR')) ?? 0) > 1
    const disambiguated = collided ? `${base} (#${shortDiscriminator(id)})` : base
    defaultNames.set(id, disambiguated)

    const rawCustom = typeof customLabels[id] === 'string' ? customLabels[id].trim().slice(0, 80) : ''
    if (rawCustom) {
      displayNames.set(id, rawCustom)
      hasCustomLabel.set(id, true)
    } else {
      displayNames.set(id, disambiguated)
      hasCustomLabel.set(id, false)
    }
  }

  return { displayNames, defaultNames, aliases, hasCustomLabel }
}

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let s = String(value)
  // Neutralize spreadsheet formula injection even with leading whitespace
  if (/^\s*[=+\-@\t\r]/.test(s)) {
    s = "'" + s
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}
