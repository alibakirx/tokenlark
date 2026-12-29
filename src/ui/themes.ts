import type { HealthGrade, Source, ToolId } from '../contract.js'

export type { ToolId }

export const ALL_TOOLS: ToolId[] = ['codex', 'claude', 'antigravity']

/**
 * Exact color system extracted from reference Dashboard v14 ("Vertix"):
 * https://codexrui.com/components/dashboard-v14
 * Applied across the Admin Dashboard v35 ("Salesly") horizontal-topbar 12-col bento layout:
 * https://codexrui.com/components/admin-dashboard-v35
 */
export const PALETTE = {
  // Swiss neutral architectural surfaces (Light mode)
  page: '#E9E9E9',
  shell: '#F4F4F4',
  card: '#FFFFFF',
  soft: '#F5F5F5',
  soft2: '#ECECEC',
  soft3: '#E1E1E1',

  // Obsidian solid pills & inverse surfaces
  solid: '#181818',
  onSolid: '#FFFFFF',

  // Hairlines & hatched tracks
  line: '#ECECEC',
  line2: '#E3E3E3',
  hatch: '#DEDEDE',

  // Ink hierarchy
  ink: '#141414',
  ink2: '#3B3B3B',
  muted: '#8C8C8C',
  faint: '#B9B9B9',

  // Signature Ember Orange primary accent (--accent / --accent-2 / --accent-deep)
  accent: '#EF6537',
  accent2: '#F68B5F',
  accentDeep: '#E04D1D',
  accentSoft: '#FDEDE7',

  // Chart & semantic series (distinct across light & dark)
  seriesEmber: '#EF6537',
  seriesCobalt: '#3F74F6',
  seriesEmerald: '#23A15B',
  seriesObsidian: '#1B1B1B',
  seriesViolet: '#7B4FE0',
  seriesSlate: '#8C8C8C',

  // Status tones (always paired with text/icons)
  green: '#23A15B',
  greenBg: '#E5F6EB',
  red: '#E5484D',
  redBg: '#FDE9E9',
  amber: '#C48A00',
  amberDot: '#F0B400',
  amberBg: '#FDF4D6',
  blue: '#3F74F6',
  blueBg: '#E8EFFE',
  violet: '#7B4FE0',

  // Legacy-friendly aliases so existing chart imports keep compiling cleanly
  iris: '#EF6537',
  accentInk: '#E04D1D',
  cta: '#EF6537',
  onCta: '#FFFFFF',
  deck1: '#181818',
  deck2: '#141414',
  lilac2: '#D0D0D5',
  seriesIris: '#EF6537',
  seriesOlive: '#23A15B',
  seriesRose: '#3F74F6',
  seriesVioletAlias: '#7B4FE0',
} as const

export const TOOL_COLORS: Record<ToolId, string> = {
  codex: PALETTE.accent,
  claude: PALETTE.blue,
  antigravity: PALETTE.green,
}

export const TOOL_LABELS: Record<ToolId, string> = {
  codex: 'Codex',
  claude: 'Claude',
  antigravity: 'Antigravity',
}

export const SOURCE_COLORS: Record<Source, string> = {
  codex: TOOL_COLORS.codex,
  claude: TOOL_COLORS.claude,
}

export const SOURCE_LABELS: Record<Source, string> = {
  codex: TOOL_LABELS.codex,
  claude: TOOL_LABELS.claude,
}

export const CACHEFY_COLORS = {
  cacheRead: PALETTE.green,
  freshAndWrite: PALETTE.accent,
  output: PALETTE.seriesObsidian,
  cacheBreak: PALETTE.red,
  tax: PALETTE.amberDot,
} as const

export const GRADE_COLORS: Record<HealthGrade, { fg: string; bg: string }> = {
  A: { fg: PALETTE.green, bg: PALETTE.greenBg },
  B: { fg: PALETTE.blue, bg: PALETTE.blueBg },
  C: { fg: PALETTE.amber, bg: PALETTE.amberBg },
  D: { fg: PALETTE.red, bg: PALETTE.redBg },
}

export const DONUT_PALETTE = [
  PALETTE.accent,
  PALETTE.blue,
  PALETTE.green,
  PALETTE.violet,
  PALETTE.solid,
  PALETTE.amberDot,
]

export const NOTE_THEMES = ['ember', 'emerald', 'cobalt', 'obsidian'] as const
