/** Canvas 渲染与 HUD 共用的视听常量（不含玩法判定数值）。 */
import type { PieceKind } from './pieces';

/** 七种方块的霓虹主色（CSS 侧使用） */
export const KIND_COLORS: Record<PieceKind, string> = {
  I: '#2de2ff',
  J: '#3b6ef0',
  L: '#ff9632',
  O: '#ffd43b',
  S: '#38e07b',
  T: '#b05cff',
  Z: '#ff4d68',
};

/** 七种方块的霓虹主色（Canvas 侧使用，0xRRGGBB） */
export const KIND_COLOR_HEX: Record<PieceKind, number> = {
  I: 0x2de2ff,
  J: 0x3b6ef0,
  L: 0xff9632,
  O: 0xffd43b,
  S: 0x38e07b,
  T: 0xb05cff,
  Z: 0xff4d68,
};

/** 棋盘井与井内网格 */
export const WELL_STYLE = {
  frameColor: 0x2de2ff,
  frameWidth: 4,
  frameRadius: 18,
  surfaceColor: 0x070b16,
  surfaceAlpha: 0.82,
  gridColor: 0x1d3550,
  gridAlpha: 0.55,
  innerGlowAlpha: 0.16,
} as const;

/** 单个方块格内的绘制比例（相对格边长） */
export const BLOCK_STYLE = {
  pad: 3,
  radius: 8,
  highlightRatio: 0.36,
  strokeWidth: 2,
  glowWidth: 7,
  ghostAlpha: 0.34,
} as const;

/** 危险线与消行闪光 */
export const SIGNAL_STYLE = {
  dangerColor: 0xff3860,
  safeColor: 0x2de2ff,
  flashColor: 0xffffff,
  particleColors: [0xffffff, 0x9ef6ff, 0xffe38a] as readonly number[],
} as const;

export const AUDIO = {
  move: 'assets://move-tick',
  rotate: 'assets://rotate-click',
  softDrop: 'assets://soft-drop-tick',
  hardDrop: 'assets://hard-drop-impact',
  lock: 'assets://piece-lock',
  lineClear: 'assets://line-clear',
  levelUp: 'assets://level-up',
  hold: 'assets://hold-swap',
  gameOver: 'assets://game-over',
} as const;

export type SfxKey = keyof typeof AUDIO;
