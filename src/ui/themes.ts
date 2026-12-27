import type { Source } from '../contract.js';

export type ThemeId = 'marigold' | 'emerald' | 'brick' | 'plum';

export interface ThemeSwatch {
  id: ThemeId;
  accent: string;
  onAccent: string;
}

export const THEME_SWATCHES: ThemeSwatch[] = [
  { id: 'marigold', accent: '#eda41f', onAccent: '#2b2012' },
  { id: 'emerald', accent: '#2f8a63', onAccent: '#fdf7e9' },
  { id: 'brick', accent: '#c4512d', onAccent: '#fdf7e9' },
  { id: 'plum', accent: '#8a3f6b', onAccent: '#fdf7e9' },
];

export const SOURCE_COLORS: Record<Source, string> = {
  codex: '#2f8a63',
  claude: '#c4512d',
};

export const SOURCE_LABELS: Record<Source, string> = {
  codex: 'Codex',
  claude: 'Claude',
};

export function getThemeSwatch(id: ThemeId): ThemeSwatch {
  return THEME_SWATCHES.find((t) => t.id === id) ?? THEME_SWATCHES[0];
}
