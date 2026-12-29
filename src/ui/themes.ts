import type { Source, ToolId } from '../contract.js'

export type { ToolId }

export const ALL_TOOLS: ToolId[] = ['codex', 'claude', 'antigravity']

/**
 * Extracted from reference Admin Dashboard v15 ("Iris Admin", Day theme):
 * https://codexrui.com/components/admin-dashboard-v15
 */
export const PALETTE = {
  page: '#F4F3FA',
  shell: '#E8E6F4',
  card: '#FEFEFF',
  soft: '#F0EEF8',
  soft2: '#E3E0F1',
  lilacSurface: '#ECE9FF',

  dock1: '#2D2474',
  dock2: '#1C1652',
  dock3: '#0E0B30',
  onDock: '#F3F0FF',
  deck1: '#30277C',
  deck2: '#1A144B',

  ink: '#16122F',
  ink2: '#403A63',
  muted: '#6A648A',
  faint: '#BDB8D6',
  line: '#DCD8EC',

  solid: '#221A5C',
  onSolid: '#F5F3FF',
  cta: '#D7F45F',
  onCta: '#1B2404',
  iris: '#5A43E6',
  accentInk: '#4630C8',
  lilac: '#BDB3FF',
  lilac2: '#D3CCFF',
  onLilac: '#160F3D',
  limeSoft: '#EEF7D2',

  // Chart series (reference --s1, --s2, --s3, --s4)
  seriesIris: '#4A36D6',
  seriesOlive: '#6F9A0E',
  seriesRose: '#E3528C',
  seriesViolet: '#7C67F2',
  seriesIndigo: '#221A5C',
  seriesSlate: '#8F89B3',

  // Semantic tones (paired with labels/icons)
  green: '#2F7D18',
  greenBg: '#E3F4D6',
  amber: '#8A6200',
  amberBg: '#FDF1D4',
  amberDot: '#E8A90E',
  red: '#C8283F',
  redBg: '#FDE6EA',
} as const

export const TOOL_COLORS: Record<ToolId, string> = {
  codex: PALETTE.seriesIris,
  claude: PALETTE.seriesRose,
  antigravity: PALETTE.seriesOlive,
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

export const DONUT_PALETTE = [
  PALETTE.seriesIris,
  PALETTE.seriesOlive,
  PALETTE.seriesRose,
  PALETTE.seriesViolet,
  PALETTE.seriesIndigo,
  PALETTE.seriesSlate,
]

export const NOTE_THEMES = ['lilac', 'lime', 'rose', 'indigo'] as const
