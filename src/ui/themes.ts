import type { Source } from '../contract.js';

export type ToolId = Source | 'antigravity';

export const ALL_TOOLS: ToolId[] = ['codex', 'claude', 'antigravity'];

export const TOOL_COLORS: Record<ToolId, string> = {
  codex: '#2f8a63',
  claude: '#c4512d',
  antigravity: '#eda41f',
};

export const TOOL_LABELS: Record<ToolId, string> = {
  codex: 'Codex',
  claude: 'Claude',
  antigravity: 'Antigravity',
};

export const SOURCE_COLORS: Record<Source, string> = {
  codex: TOOL_COLORS.codex,
  claude: TOOL_COLORS.claude,
};

export const SOURCE_LABELS: Record<Source, string> = {
  codex: TOOL_LABELS.codex,
  claude: TOOL_LABELS.claude,
};
