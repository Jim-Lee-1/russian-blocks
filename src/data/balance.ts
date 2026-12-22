/** 俄罗斯方块玩法数值：棋盘尺度、重力曲线、计分、输入节奏与危险线。 */

export const BOARD = {
  cols: 10,
  rows: 20,
  /** 单格边长（逻辑像素） */
  cell: 48,
  /** 棋盘井左上角在场景中的坐标 */
  originX: 660,
  originY: 60,
} as const;

export const GRAVITY = {
  /** Lv1 每格下落间隔（秒） */
  baseInterval: 0.8,
  /** 每升一级的间隔系数 */
  levelFactor: 0.88,
  /** 间隔下限（秒） */
  minInterval: 0.08,
  /** 软降间隔 = 重力间隔 / 该值 */
  softDivisor: 20,
  /** 软降间隔下限（秒） */
  softMinInterval: 0.02,
} as const;

export const TIMING = {
  /** 落地锁延迟（秒） */
  lockDelay: 0.5,
  /** 落地后可通过移动/旋转重置锁延迟的次数上限 */
  maxLockResets: 15,
  /** 消行动画时长（秒），期间锁住操作 */
  clearDuration: 0.18,
  /** 左右按住的首次重复延迟（秒） */
  das: 0.17,
  /** 左右按住的连续重复间隔（秒） */
  arr: 0.05,
} as const;

export const SCORING = {
  /** 一次消除 1/2/3/4 行的基础分（再乘以当前等级） */
  lineClear: [0, 100, 300, 500, 800] as readonly number[],
  /** 软降每格得分 */
  softDropPerCell: 1,
  /** 硬降每格得分 */
  hardDropPerCell: 2,
} as const;

export const LEVEL = {
  linesPerLevel: 10,
  max: 15,
} as const;

/** 堆叠顶部落入距顶该行数以内时，顶部危险线转红并脉冲 */
export const STACK_DANGER_ROWS = 4;

/** 7-bag 队列长度（含当前块之外始终保留的待出块数） */
export const QUEUE_SIZE = 7;
