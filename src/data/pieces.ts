/** 七种四格块的形状、旋转状态与 SRS 踢墙表（纯数据，无引擎依赖）。 */

export type PieceKind = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';

export const PIECE_KINDS: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

export interface CellOffset {
  x: number;
  y: number;
}

/** 出生姿态（rotation 0）的形状矩阵，1 表示占用格。 */
const SPAWN_SHAPES: Record<PieceKind, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

/** 出生时的矩阵左上角列号（SRS 标准出生位） */
const SPAWN_X: Record<PieceKind, number> = {
  I: 3,
  J: 3,
  L: 3,
  O: 4,
  S: 3,
  T: 3,
  Z: 3,
};

function rotateCW(matrix: number[][]): number[][] {
  const size = matrix.length;
  const out: number[][] = [];
  for (let row = 0; row < size; row++) {
    const line: number[] = [];
    for (let col = 0; col < size; col++) {
      line.push(matrix[size - 1 - col][row]);
    }
    out.push(line);
  }
  return out;
}

const STATE_CACHE = new Map<string, CellOffset[]>();

/** 取某块在某旋转状态（0~3）下的占用格偏移，左上角为原点。 */
export function cellsAt(kind: PieceKind, rot: number): CellOffset[] {
  const state = ((rot % 4) + 4) % 4;
  const cacheKey = `${kind}-${state}`;
  const cached = STATE_CACHE.get(cacheKey);
  if (cached) return cached;
  let matrix = SPAWN_SHAPES[kind];
  for (let i = 0; i < state; i++) matrix = rotateCW(matrix);
  const cells: CellOffset[] = [];
  for (let row = 0; row < matrix.length; row++) {
    for (let col = 0; col < matrix[row].length; col++) {
      if (matrix[row][col] === 1) cells.push({ x: col, y: row });
    }
  }
  STATE_CACHE.set(cacheKey, cells);
  return cells;
}

/** 出生列号 */
export function spawnX(kind: PieceKind): number {
  return SPAWN_X[kind];
}

/** 说明：SRS 标准表的 y 轴向上为正，本工程棋盘 y 轴向下为正，使用时对 y 取反。 */
export const KICKS_JLSTZ: Record<string, readonly (readonly [number, number])[]> = {
  '0>1': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '1>0': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '1>2': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '2>1': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '2>3': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
  '3>2': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '3>0': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '0>3': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
};

export const KICKS_I: Record<string, readonly (readonly [number, number])[]> = {
  '0>1': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  '1>0': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '1>2': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
  '2>1': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '2>3': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '3>2': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  '3>0': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '0>3': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
};

/** 洗出一副新的 7-bag（七种各一次） */
export function createBag(random: () => number): PieceKind[] {
  const bag = [...PIECE_KINDS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}
