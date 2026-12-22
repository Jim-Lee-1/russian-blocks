import { Container, Ease, Graphics, Script, Sound, Text, Tween, sound } from '@seastar/liko';
import type { Scene } from '@seastar/liko';
import { CameraImpulse } from '../lib';
import { BOARD, GRAVITY, LEVEL, QUEUE_SIZE, SCORING, STACK_DANGER_ROWS, TIMING } from '../data/balance';
import { KICKS_I, KICKS_JLSTZ, PIECE_KINDS, cellsAt, createBag, spawnX, type CellOffset, type PieceKind } from '../data/pieces';
import { AUDIO, BLOCK_STYLE, KIND_COLOR_HEX, SIGNAL_STYLE, WELL_STYLE, type SfxKey } from '../data/style';

type Phase = 'title' | 'playing' | 'paused' | 'over';

interface ActivePiece {
  kind: PieceKind;
  rot: number;
  x: number;
  y: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface Trail {
  x: number;
  y: number;
  width: number;
  height: number;
  life: number;
  maxLife: number;
}

interface LockFlash {
  cells: CellOffset[];
  originX: number;
  originY: number;
  life: number;
}

const CELL = BOARD.cell;
const WELL_W = BOARD.cols * CELL;
const WELL_H = BOARD.rows * CELL;
const STAGE_W = 1920;
const STAGE_H = 1088;

function mixColor(from: number, to: number, amount: number): number {
  const r = Math.round((((from >> 16) & 0xff) * (1 - amount) + ((to >> 16) & 0xff) * amount));
  const g = Math.round((((from >> 8) & 0xff) * (1 - amount) + ((to >> 8) & 0xff) * amount));
  const b = Math.round(((from & 0xff) * (1 - amount) + (to & 0xff) * amount));
  return (r << 16) | (g << 8) | b;
}

function drawBlock(g: Graphics, x: number, y: number, size: number, color: number, alpha = 1): void {
  const pad = BLOCK_STYLE.pad;
  const inner = size - pad * 2;
  const radius = BLOCK_STYLE.radius;
  g.roundRect(x + pad - 2, y + pad - 2, inner + 4, inner + 4, radius + 2).stroke({
    color,
    width: BLOCK_STYLE.glowWidth,
    alpha: 0.14 * alpha,
  });
  g.roundRect(x + pad, y + pad, inner, inner, radius).fill({
    color: mixColor(color, 0x05070f, 0.46),
    alpha,
  });
  g.roundRect(x + pad + 2.5, y + pad + 2.5, inner - 5, inner - 5, radius - 2).fill({ color, alpha });
  g.roundRect(x + pad + 5, y + pad + 5, inner - 10, inner - 10, Math.max(2, radius - 4)).fill({
    color: mixColor(color, 0xffffff, 0.52),
    alpha: alpha * 0.5,
  });
  g.roundRect(x + pad, y + pad, inner, inner, radius).stroke({
    color: mixColor(color, 0xffffff, 0.42),
    width: BLOCK_STYLE.strokeWidth,
    alpha: alpha * 0.85,
  });
}

function drawGhostBlock(g: Graphics, x: number, y: number, size: number, color: number): void {
  const pad = BLOCK_STYLE.pad + 1;
  const inner = size - pad * 2;
  g.roundRect(x + pad, y + pad, inner, inner, BLOCK_STYLE.radius)
    .fill({ color, alpha: 0.08 })
    .stroke({ color, width: 2, alpha: BLOCK_STYLE.ghostAlpha });
}

export default class TetrisDirector extends Script<Scene> {
  static instance = Script.useInstance<TetrisDirector>();

  private ambientLayer = Script.useRef<Graphics>();
  private boardRoot = Script.useRef<Container>();
  private wellLayer = Script.useRef<Graphics>();
  private lockedLayer = Script.useRef<Graphics>();
  private ghostLayer = Script.useRef<Graphics>();
  private activeLayer = Script.useRef<Graphics>();
  private fxLayer = Script.useRef<Graphics>();
  private popupLayer = Script.useRef<Container>();

  private readonly impulse = new CameraImpulse();

  private phase: Phase = 'title';
  private board: (PieceKind | null)[][] = [];
  private queue: PieceKind[] = [];
  private cur: ActivePiece | null = null;
  private holdKind: PieceKind | null = null;

  private score = 0;
  private level = 1;
  private lines = 0;
  private canHold = true;
  private muted = false;
  private danger = false;

  private dropTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private dasDir = 0;
  private dasTimer = 0;
  private arrTimer = 0;

  private pendingRows: number[] = [];
  private pendingTimer = 0;
  private pendingMode: 'play' | 'demo' = 'play';

  private motes: Mote[] = [];
  private trails: Trail[] = [];
  private lockFlash: LockFlash | null = null;

  private demoTimer = 0;
  private elapsed = 0;
  private audioUnlocked = false;
  private lastSfx = new Map<SfxKey, number>();
  private readonly onVisibility = (): void => {
    if (document.hidden && this.phase === 'playing') this.setPhase('paused');
  };

  onStart(): void {
    this.phase = 'title';
    this.resetBoard();
    this.queue = [];
    this.refillQueue();
    this.drawAmbient();
    this.drawWell();
    this.lockedLayer.alpha = 0.42;
    this.activeLayer.alpha = 0;
    this.ghostLayer.alpha = 0;
    this.pushHud();
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  onDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.motes = [];
    this.trails = [];
  }

  onUpdate(delta: number): void {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    this.elapsed += dt;
    this.impulse.update(dt, this.boardRoot, BOARD.originX, BOARD.originY);
    this.updateEffects(dt);

    if (this.phase === 'title') {
      this.stepDemo(dt);
    } else if (this.phase === 'playing') {
      this.stepPlaying(dt);
    }
    this.renderFrame();
  }

  // ---------------------------------------------------------------- 输入

  onKeyDown(e: KeyboardEvent): void {
    if (e.repeat) return;
    this.unlockAudio();
    const code = e.code;

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (this.phase === 'title') this.startRound();
      else if (this.phase === 'over') this.startRound();
      return;
    }
    if (code === 'KeyR') {
      if (this.phase === 'over' || this.phase === 'paused') this.startRound();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused') this.setPhase('playing');
      return;
    }
    if (this.phase === 'title') {
      if (code === 'Space') this.startRound();
      return;
    }
    if (this.phase !== 'playing' || !this.cur || this.pendingRows.length > 0) return;

    switch (code) {
      case 'ArrowLeft':
        this.dasDir = -1;
        this.dasTimer = 0;
        this.arrTimer = 0;
        if (this.tryMove(-1, 0)) this.playSfx('move', 0.32);
        break;
      case 'ArrowRight':
        this.dasDir = 1;
        this.dasTimer = 0;
        this.arrTimer = 0;
        if (this.tryMove(1, 0)) this.playSfx('move', 0.32);
        break;
      case 'ArrowDown':
        if (this.tryMove(0, 1)) {
          this.addScore(SCORING.softDropPerCell);
          this.playSfx('softDrop', 0.26);
        }
        break;
      case 'ArrowUp':
      case 'KeyX':
        this.rotate(1);
        break;
      case 'KeyZ':
      case 'ControlLeft':
      case 'ControlRight':
        this.rotate(-1);
        break;
      case 'Space':
        this.hardDrop();
        break;
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight':
        this.holdPiece();
        break;
      default:
        break;
    }
  }

  onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowLeft' && this.dasDir === -1) this.dasDir = 0;
    if (e.code === 'ArrowRight' && this.dasDir === 1) this.dasDir = 0;
  }

  onBroadcast(type: string, params?: Record<string, unknown>): void {
    if (type !== 'tetris-action') return;
    const action = String(params?.['action'] ?? '');
    if (action === 'start' || action === 'restart') {
      this.unlockAudio();
      this.startRound();
      return;
    }
    if (action === 'resume') {
      if (this.phase === 'paused') this.setPhase('playing');
      return;
    }
    if (action === 'pause') {
      if (this.phase === 'playing') this.setPhase('paused');
      return;
    }
    if (action === 'mute') {
      this.toggleMute();
      return;
    }
    if (this.phase !== 'playing' || !this.cur || this.pendingRows.length > 0) return;
    switch (action) {
      case 'left':
        if (this.tryMove(-1, 0)) this.playSfx('move', 0.3);
        break;
      case 'right':
        if (this.tryMove(1, 0)) this.playSfx('move', 0.3);
        break;
      case 'soft':
        if (this.tryMove(0, 1)) {
          this.addScore(SCORING.softDropPerCell);
          this.playSfx('softDrop', 0.24);
        }
        break;
      case 'rotate-cw':
        this.rotate(1);
        break;
      case 'rotate-ccw':
        this.rotate(-1);
        break;
      case 'hard':
        this.hardDrop();
        break;
      case 'hold':
        this.holdPiece();
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- 回合流程

  private startRound(): void {
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.holdKind = null;
    this.canHold = true;
    this.queue = [];
    this.refillQueue();
    this.resetBoard();
    this.pendingRows = [];
    this.pendingTimer = 0;
    this.motes = [];
    this.trails = [];
    this.lockFlash = null;
    this.lockedLayer.tint = 0xffffff;
    this.lockedLayer.alpha = 1;
    this.activeLayer.alpha = 1;
    this.ghostLayer.alpha = 1;
    this.dasDir = 0;
    this.setPhase('playing');
    this.pushHud();
    this.spawnNext();
  }

  private setPhase(next: Phase): void {
    this.phase = next;
    if (next === 'over') {
      this.cur = null;
      this.activeLayer.clear();
      this.ghostLayer.clear();
      this.lockedLayer.tint = 0x6a7488;
      this.playSfx('gameOver', 0.5);
    }
    if (next === 'title') {
      this.lockedLayer.alpha = 0.42;
      this.lockedLayer.tint = 0xffffff;
    }
    this.writeData('phase', next);
  }

  private resetBoard(): void {
    this.board = [];
    for (let row = 0; row < BOARD.rows; row++) {
      this.board.push(new Array<PieceKind | null>(BOARD.cols).fill(null));
    }
    this.cur = null;
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lockedDirty = true;
    this.activeDirty = true;
  }

  private refillQueue(): void {
    while (this.queue.length < QUEUE_SIZE) {
      this.queue.push(...createBag(Math.random));
    }
  }

  private spawnNext(): void {
    this.refillQueue();
    const kind = this.queue.shift();
    if (!kind) return;
    this.cur = { kind, rot: 0, x: spawnX(kind), y: 0 };
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.activeDirty = true;
    this.writeData('next', this.queue[0] ?? '');
    if (this.collides(this.cur.kind, this.cur.rot, this.cur.x, this.cur.y)) {
      this.flushBoard();
      this.setPhase('over');
    }
  }

  // ---------------------------------------------------------------- 玩法核心

  private collides(kind: PieceKind, rot: number, x: number, y: number): boolean {
    const cells = cellsAt(kind, rot);
    for (const cell of cells) {
      const bx = x + cell.x;
      const by = y + cell.y;
      if (bx < 0 || bx >= BOARD.cols || by >= BOARD.rows) return true;
      if (by >= 0) {
        const occupied = this.board[by][bx];
        if (occupied !== null) return true;
      }
    }
    return false;
  }

  private tryMove(dx: number, dy: number): boolean {
    if (!this.cur) return false;
    const nx = this.cur.x + dx;
    const ny = this.cur.y + dy;
    if (this.collides(this.cur.kind, this.cur.rot, nx, ny)) return false;
    this.cur.x = nx;
    this.cur.y = ny;
    this.activeDirty = true;
    this.refreshLockDelay();
    return true;
  }

  private refreshLockDelay(): void {
    if (!this.cur) return;
    if (!this.collides(this.cur.kind, this.cur.rot, this.cur.x, this.cur.y + 1)) return;
    if (this.lockResets >= TIMING.maxLockResets) return;
    this.lockResets += 1;
    this.lockTimer = 0;
  }

  private rotate(dir: 1 | -1): void {
    if (!this.cur) return;
    const from = this.cur.rot;
    const to = (from + (dir === 1 ? 1 : 3)) % 4;
    if (this.cur.kind === 'O') {
      this.cur.rot = to;
      this.activeDirty = true;
      this.refreshLockDelay();
      this.playSfx('rotate', 0.4);
      return;
    }
    const table = this.cur.kind === 'I' ? KICKS_I : KICKS_JLSTZ;
    const kicks = table[`${from}>${to}`] ?? [[0, 0]];
    for (const kick of kicks) {
      const nx = this.cur.x + kick[0];
      const ny = this.cur.y - kick[1];
      if (!this.collides(this.cur.kind, to, nx, ny)) {
        this.cur.rot = to;
        this.cur.x = nx;
        this.cur.y = ny;
        this.activeDirty = true;
        this.refreshLockDelay();
        this.playSfx('rotate', 0.42);
        return;
      }
    }
  }

  private ghostY(): number {
    if (!this.cur) return 0;
    let y = this.cur.y;
    while (!this.collides(this.cur.kind, this.cur.rot, this.cur.x, y + 1)) y += 1;
    return y;
  }

  private hardDrop(): void {
    if (!this.cur) return;
    const fromY = this.cur.y;
    const targetY = this.ghostY();
    const dropped = targetY - fromY;
    this.cur.y = targetY;
    this.activeDirty = true;
    if (dropped > 0) {
      this.addScore(dropped * SCORING.hardDropPerCell);
      const cells = cellsAt(this.cur.kind, this.cur.rot);
      for (const cell of cells) {
        this.trails.push({
          x: (this.cur.x + cell.x) * CELL + CELL * 0.5,
          y: (fromY + cell.y) * CELL,
          width: CELL * 0.34,
          height: Math.max(CELL * 0.4, (targetY - fromY) * CELL),
          life: 0.18,
          maxLife: 0.18,
        });
      }
      this.impulse.shake(3, 0.16);
    }
    this.playSfx('hardDrop', 0.5);
    this.lockPiece();
  }

  private lockPiece(): void {
    if (!this.cur) return;
    const cells = cellsAt(this.cur.kind, this.cur.rot);
    for (const cell of cells) {
      const bx = this.cur.x + cell.x;
      const by = this.cur.y + cell.y;
      if (by >= 0 && by < BOARD.rows && bx >= 0 && bx < BOARD.cols) {
        this.board[by][bx] = this.cur.kind;
      }
    }
    this.lockFlash = { cells, originX: this.cur.x, originY: this.cur.y, life: 0.16 };
    this.lockedDirty = true;
    this.playSfx('lock', 0.4);
    this.canHold = true;

    const full = this.fullRows();
    if (full.length > 0) {
      this.pendingRows = full;
      this.pendingTimer = TIMING.clearDuration;
      this.pendingMode = 'play';
      this.playSfx('lineClear', 0.5, 1 + (full.length - 1) * 0.07);
    } else {
      this.spawnNext();
    }
    this.writeData('hold', this.holdKind ?? '');
    this.writeData('canHold', this.canHold);
  }

  private fullRows(): number[] {
    const rows: number[] = [];
    for (let row = 0; row < BOARD.rows; row++) {
      if (this.board[row].every((cell) => cell !== null)) rows.push(row);
    }
    return rows;
  }

  private resolvePending(): void {
    const rows = this.pendingRows;
    const mode = this.pendingMode;
    this.pendingRows = [];
    this.pendingTimer = 0;

    for (const row of rows) {
      for (let col = 0; col < BOARD.cols; col++) {
        const kind = this.board[row][col];
        if (!kind) continue;
        this.spawnMotes(col * CELL + CELL / 2, row * CELL + CELL / 2, KIND_COLOR_HEX[kind], 5);
      }
    }

    if (mode === 'play') {
      const gained = (SCORING.lineClear[rows.length] ?? 0) * this.level;
      this.addScore(gained);
      const topRow = Math.min(...rows);
      this.showPopup(`+${gained}`, WELL_W / 2, topRow * CELL + CELL / 2, '#9ef6ff', 52);
      const beforeLevel = this.level;
      this.addLines(rows.length);
      if (this.level > beforeLevel) {
        this.showPopup(`LEVEL ${this.level}`, WELL_W / 2, WELL_H * 0.32, '#ffd43b', 56);
        this.playSfx('levelUp', 0.55);
        this.impulse.shake(2.4, 0.12);
      }
    } else {
      this.playSfx('lineClear', 0.3, 1.1);
    }

    const kept = this.board.filter((_, index) => !rows.includes(index));
    while (kept.length < BOARD.rows) {
      kept.unshift(new Array<PieceKind | null>(BOARD.cols).fill(null));
    }
    this.board = kept;
    this.lockedDirty = true;

    if (this.phase === 'playing' && mode === 'play') this.spawnNext();
  }

  private holdPiece(): void {
    if (!this.cur || !this.canHold || this.pendingRows.length > 0) return;
    const current = this.cur.kind;
    if (this.holdKind === null) {
      this.holdKind = current;
      this.writeData('hold', this.holdKind);
      this.canHold = false;
      this.writeData('canHold', false);
      this.spawnNext();
    } else {
      const swap = this.holdKind;
      this.holdKind = current;
      this.writeData('hold', this.holdKind);
      this.cur = { kind: swap, rot: 0, x: spawnX(swap), y: 0 };
      this.dropTimer = 0;
      this.lockTimer = 0;
      this.lockResets = 0;
      this.activeDirty = true;
      this.canHold = false;
      this.writeData('canHold', false);
      if (this.collides(this.cur.kind, this.cur.rot, this.cur.x, this.cur.y)) {
        this.flushBoard();
        this.setPhase('over');
      }
    }
    this.playSfx('hold', 0.45);
  }

  // ---------------------------------------------------------------- 每帧推进

  private stepPlaying(dt: number): void {
    if (this.pendingRows.length > 0) {
      this.pendingTimer -= dt;
      if (this.pendingTimer <= 0) this.resolvePending();
      return;
    }
    if (!this.cur) return;

    const soft = this.hasKeyDown('ArrowDown');
    const base = this.gravityInterval();
    const interval = soft ? Math.max(GRAVITY.softMinInterval, base / GRAVITY.softDivisor) : base;
    this.dropTimer += dt;
    let guard = 0;
    while (this.dropTimer >= interval && guard < 24) {
      guard += 1;
      this.dropTimer -= interval;
      if (this.tryMove(0, 1)) {
        if (soft) this.addScore(SCORING.softDropPerCell);
      } else {
        this.dropTimer = 0;
        break;
      }
    }

    if (this.cur && this.collides(this.cur.kind, this.cur.rot, this.cur.x, this.cur.y + 1)) {
      this.lockTimer += dt;
      if (this.lockTimer >= TIMING.lockDelay) this.lockPiece();
    } else {
      this.lockTimer = 0;
    }

    if (this.dasDir !== 0) {
      this.dasTimer += dt;
      if (this.dasTimer >= TIMING.das) {
        this.arrTimer += dt;
        let repeats = 0;
        while (this.arrTimer >= TIMING.arr && repeats < 12) {
          repeats += 1;
          this.arrTimer -= TIMING.arr;
          if (!this.tryMove(this.dasDir, 0)) break;
        }
      }
    }
  }

  private gravityInterval(): number {
    const raw = GRAVITY.baseInterval * Math.pow(GRAVITY.levelFactor, this.level - 1);
    return Math.max(GRAVITY.minInterval, raw);
  }

  private stepDemo(dt: number): void {
    if (this.pendingRows.length > 0) {
      this.pendingTimer -= dt;
      if (this.pendingTimer <= 0) this.resolvePending();
      return;
    }
    this.demoTimer += dt;
    if (this.demoTimer < 0.42) return;
    this.demoTimer = 0;

    const kind = PIECE_KINDS[Math.floor(Math.random() * PIECE_KINDS.length)];
    const rot = Math.floor(Math.random() * 4);
    const cells = cellsAt(kind, rot);
    const minX = Math.min(...cells.map((cell) => cell.x));
    const maxX = Math.max(...cells.map((cell) => cell.x));
    const minY = Math.min(...cells.map((cell) => cell.y));
    if (BOARD.cols - 1 - (maxX - minX) < 1) return;
    const x = Math.max(-minX, Math.min(BOARD.cols - 1 - maxX, Math.floor(Math.random() * (BOARD.cols - (maxX - minX)))));
    let y = -minY;
    if (this.collides(kind, rot, x, y)) {
      this.resetBoard();
      this.demoTimer = 0;
      return;
    }
    while (!this.collides(kind, rot, x, y + 1)) y += 1;
    for (const cell of cells) {
      const bx = x + cell.x;
      const by = y + cell.y;
      if (by >= 0 && by < BOARD.rows && bx >= 0 && bx < BOARD.cols) this.board[by][bx] = kind;
    }
    this.lockFlash = { cells, originX: x, originY: y, life: 0.14 };
    this.lockedDirty = true;

    const full = this.fullRows();
    if (full.length > 0) {
      this.pendingRows = full;
      this.pendingTimer = 0.22;
      this.pendingMode = 'demo';
    }
  }

  // ---------------------------------------------------------------- 计分与状态

  private addScore(amount: number): void {
    if (amount === 0) return;
    this.score += amount;
    this.writeData('score', this.score);
  }

  private addLines(count: number): void {
    this.lines += count;
    this.level = Math.min(LEVEL.max, 1 + Math.floor(this.lines / LEVEL.linesPerLevel));
    this.writeData('lines', this.lines);
    this.writeData('level', this.level);
  }

  private toggleMute(): void {
    this.muted = !this.muted;
    this.writeData('muted', this.muted);
  }

  private writeData(key: string, value: unknown): void {
    this.stage?.data.set(key, value);
  }

  private pushHud(): void {
    this.writeData('phase', this.phase);
    this.writeData('score', this.score);
    this.writeData('level', this.level);
    this.writeData('lines', this.lines);
    this.writeData('next', this.queue[0] ?? '');
    this.writeData('hold', this.holdKind ?? '');
    this.writeData('muted', this.muted);
    this.writeData('canHold', this.canHold);
    this.writeData('danger', this.danger);
  }

  private playSfx(key: SfxKey, volume = 0.45, rate = 1): void {
    if (this.muted) return;
    const now = performance.now();
    const last = this.lastSfx.get(key) ?? 0;
    if (now - last < 55) return;
    this.lastSfx.set(key, now);
    sound.play(AUDIO[key], volume, rate);
  }

  private unlockAudio(): void {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    void Sound.ensureAudioContext();
  }

  // ---------------------------------------------------------------- 试玩受控起点（仅 playtest 构建）

  /** 只读快照，供试玩脚本断言当前局面 */
  playtestSnapshot(): Record<string, unknown> {
    return {
      phase: this.phase,
      score: this.score,
      level: this.level,
      lines: this.lines,
      hold: this.holdKind,
      next: this.queue[0] ?? null,
      canHold: this.canHold,
      kind: this.cur?.kind ?? null,
      x: this.cur?.x ?? -1,
      y: this.cur?.y ?? -1,
      rot: this.cur?.rot ?? -1,
      top: this.stackTopRow(),
      pending: this.pendingRows.length,
      queue: this.queue.slice(0, 7),
      gravity: this.gravityInterval(),
    };
  }

  /**
   * 受控起点：清空棋盘并在底部 4 行内留下单列缺口，让竖 I 落下后可同时消除 1~4 行。
   * 其余 4-N 行另有一处缺口，确保不会被这一手连带消除。
   */
  playtestStageClear(lines: number, gapColumn = 4, preserve = false): boolean {
    if (import.meta.env.MODE !== 'playtest') return false;
    const count = Math.min(4, Math.max(1, Math.floor(lines)));
    if (preserve) {
      this.resetBoard();
      this.pendingRows = [];
      this.pendingTimer = 0;
      this.canHold = true;
      this.queue = [];
      this.refillQueue();
    } else {
      this.resetRoundState();
    }
    const extraHole = (gapColumn + 5) % BOARD.cols;
    for (let offset = 0; offset < 4; offset++) {
      const row = BOARD.rows - 1 - offset;
      const keepGap = offset < count;
      for (let col = 0; col < BOARD.cols; col++) {
        if (col === gapColumn) continue;
        if (!keepGap && col === extraHole) continue;
        this.board[row][col] = 'J';
      }
    }
    this.setPhase('playing');
    this.cur = { kind: 'I', rot: 1, x: gapColumn - 2, y: 0 };
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.activeDirty = true;
    this.lockedDirty = true;
    this.pushHud();
    return true;
  }

  /** 受控起点：空白棋盘与当前块，用于测量重力与锁延迟 */
  playtestStageEmpty(): boolean {
    if (import.meta.env.MODE !== 'playtest') return false;
    this.resetRoundState();
    this.setPhase('playing');
    this.spawnNext();
    this.pushHud();
    return true;
  }

  /** 受控起点：堆叠填到出生区，用于验证堆顶判负 */
  playtestStageStackTop(): boolean {
    if (import.meta.env.MODE !== 'playtest') return false;
    this.resetRoundState();
    for (let row = 0; row < BOARD.rows - 2; row++) {
      for (let col = 1; col < BOARD.cols; col++) {
        this.board[row][col] = 'S';
      }
    }
    this.lockedDirty = true;
    this.setPhase('playing');
    this.spawnNext();
    this.pushHud();
    return true;
  }

  private resetRoundState(): void {
    this.resetBoard();
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.holdKind = null;
    this.canHold = true;
    this.pendingRows = [];
    this.pendingTimer = 0;
    this.motes = [];
    this.trails = [];
    this.lockFlash = null;
    this.queue = [];
    this.refillQueue();
    this.lockedLayer.tint = 0xffffff;
    this.lockedLayer.alpha = 1;
    this.activeLayer.alpha = 1;
    this.ghostLayer.alpha = 1;
    this.dasDir = 0;
  }

  // ---------------------------------------------------------------- 渲染

  private lockedDirty = true;
  private activeDirty = true;

  private drawAmbient(): void {
    const g = this.ambientLayer;
    g.clear();
    g.rect(0, 0, STAGE_W, STAGE_H).fill({ color: 0x05070f });
    for (let i = 6; i >= 1; i--) {
      g.circle(900, 560, 360 + i * 90).fill({ color: 0x0f3548, alpha: 0.035 });
    }
    for (let x = 0; x <= STAGE_W; x += 96) {
      g.moveTo(x, 0).lineTo(x, STAGE_H).stroke({ color: 0x16334a, width: 1, alpha: 0.18 });
    }
    for (let y = 0; y <= STAGE_H; y += 96) {
      g.moveTo(0, y).lineTo(STAGE_W, y).stroke({ color: 0x16334a, width: 1, alpha: 0.14 });
    }
    g.rect(0, 0, STAGE_W, 150).fill({ color: 0x01030a, alpha: 0.45 });
    g.rect(0, STAGE_H - 170, STAGE_W, 170).fill({ color: 0x01030a, alpha: 0.5 });
  }

  private drawWell(): void {
    const g = this.wellLayer;
    g.clear();
    g.roundRect(4 - 26, 4 - 26, WELL_W - 8 + 52, WELL_H - 8 + 52, 30).stroke({
      color: WELL_STYLE.frameColor,
      width: 2,
      alpha: 0.16,
    });
    g.roundRect(-6, -6, WELL_W + 12, WELL_H + 12, 22).fill({
      color: WELL_STYLE.surfaceColor,
      alpha: WELL_STYLE.surfaceAlpha,
    });
    for (let col = 1; col < BOARD.cols; col++) {
      g.moveTo(col * CELL, 0).lineTo(col * CELL, WELL_H).stroke({
        color: WELL_STYLE.gridColor,
        width: 1,
        alpha: WELL_STYLE.gridAlpha,
      });
    }
    for (let row = 1; row < BOARD.rows; row++) {
      g.moveTo(0, row * CELL).lineTo(WELL_W, row * CELL).stroke({
        color: WELL_STYLE.gridColor,
        width: 1,
        alpha: WELL_STYLE.gridAlpha,
      });
    }
    g.roundRect(-3, -3, WELL_W + 6, WELL_H + 6, WELL_STYLE.frameRadius).stroke({
      color: WELL_STYLE.frameColor,
      width: WELL_STYLE.frameWidth,
      alpha: 0.9,
    });
    g.roundRect(-12, -12, WELL_W + 24, WELL_H + 24, 24).stroke({
      color: 0xff3ea5,
      width: 2,
      alpha: 0.22,
    });
  }

  private renderFrame(): void {
    if (this.lockedDirty) {
      this.flushBoard();
      this.lockedDirty = false;
    }
    if (this.activeDirty) {
      this.renderPiece();
      this.activeDirty = false;
    }
    this.renderEffects();
  }

  private flushBoard(): void {
    const g = this.lockedLayer;
    g.clear();
    for (let row = 0; row < BOARD.rows; row++) {
      for (let col = 0; col < BOARD.cols; col++) {
        const kind = this.board[row][col];
        if (kind) drawBlock(g, col * CELL, row * CELL, CELL, KIND_COLOR_HEX[kind]);
      }
    }
  }

  private renderPiece(): void {
    const active = this.activeLayer;
    const ghost = this.ghostLayer;
    active.clear();
    ghost.clear();
    if (!this.cur || this.phase === 'over') return;
    const color = KIND_COLOR_HEX[this.cur.kind];
    const cells = cellsAt(this.cur.kind, this.cur.rot);
    const gy = this.ghostY();
    for (const cell of cells) {
      drawGhostBlock(ghost, (this.cur.x + cell.x) * CELL, (gy + cell.y) * CELL, CELL, color);
    }
    for (const cell of cells) {
      drawBlock(active, (this.cur.x + cell.x) * CELL, (this.cur.y + cell.y) * CELL, CELL, color);
    }
  }

  private renderEffects(): void {
    const g = this.fxLayer;
    g.clear();

    const topRow = this.stackTopRow();
    const isDanger = topRow >= 0 && topRow <= STACK_DANGER_ROWS;
    if (isDanger !== this.danger) {
      this.danger = isDanger;
      this.writeData('danger', this.danger);
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 6.4);
    const dangerAlpha = this.danger ? 0.55 + 0.45 * pulse : 0.2;
    const lineY = STACK_DANGER_ROWS * CELL;
    g.rect(0, 0, WELL_W, lineY).fill({
      color: this.danger ? 0xff3860 : 0x2de2ff,
      alpha: this.danger ? 0.05 : 0.02,
    });
    for (let i = 0; i < 3; i++) {
      g.rect(-8, lineY - 1 - i, WELL_W + 16, 2).stroke({
        color: this.danger ? SIGNAL_STYLE.dangerColor : SIGNAL_STYLE.safeColor,
        width: 1,
        alpha: dangerAlpha * (1 - i * 0.3),
      });
    }

    if (this.pendingRows.length > 0) {
      const progress = 1 - this.pendingTimer / (this.pendingMode === 'demo' ? 0.22 : TIMING.clearDuration);
      const alpha = Math.max(0, 0.85 * (1 - progress * 0.85));
      for (const row of this.pendingRows) {
        g.rect(0, row * CELL, WELL_W, CELL).fill({ color: SIGNAL_STYLE.flashColor, alpha });
      }
    }

    if (this.lockFlash && this.lockFlash.life > 0) {
      const alpha = (this.lockFlash.life / 0.16) * 0.32;
      for (const cell of this.lockFlash.cells) {
        g.rect(
          (this.lockFlash.originX + cell.x) * CELL + 3,
          (this.lockFlash.originY + cell.y) * CELL + 3,
          CELL - 6,
          CELL - 6,
        ).fill({ color: 0xffffff, alpha });
      }
    }

    for (const trail of this.trails) {
      const alpha = Math.max(0, (trail.life / trail.maxLife) * 0.5);
      g.roundRect(trail.x - trail.width / 2, trail.y, trail.width, trail.height, trail.width / 2).fill({
        color: 0x9ef6ff,
        alpha,
      });
    }

    for (const mote of this.motes) {
      const alpha = Math.max(0, mote.life / mote.maxLife);
      g.rect(mote.x - mote.size / 2, mote.y - mote.size / 2, mote.size, mote.size).fill({
        color: mote.color,
        alpha: alpha * 0.9,
      });
    }
  }

  private stackTopRow(): number {
    for (let row = 0; row < BOARD.rows; row++) {
      if (this.board[row].some((cell) => cell !== null)) return row;
    }
    return -1;
  }

  private updateEffects(dt: number): void {
    if (this.lockFlash) {
      this.lockFlash.life -= dt;
      if (this.lockFlash.life <= 0) this.lockFlash = null;
    }
    if (this.trails.length > 0) {
      const kept: Trail[] = [];
      for (const trail of this.trails) {
        trail.life -= dt;
        if (trail.life > 0) kept.push(trail);
      }
      this.trails = kept;
    }
    if (this.motes.length > 0) {
      const kept: Mote[] = [];
      for (const mote of this.motes) {
        mote.life -= dt;
        if (mote.life <= 0) continue;
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        mote.vy += 900 * dt;
        kept.push(mote);
      }
      this.motes = kept;
    }
  }

  private spawnMotes(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 260;
      this.motes.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 4 + Math.random() * 6,
        color: i % 3 === 0 ? SIGNAL_STYLE.particleColors[1] : color,
      });
    }
  }

  private showPopup(text: string, x: number, y: number, fill: string, fontSize: number): void {
    const label = new Text({
      text,
      style: {
        fontSize,
        fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif',
        fontWeight: 'bold',
        fill,
        stroke: { color: '#05070f', width: 6 },
      },
    });
    label.anchor.set(0.5, 0.5);
    label.position.set(x, y);
    this.popupLayer.addChild(label);
    Tween.to({
      target: label,
      props: { y: y - 84, alpha: 0 },
      duration: 0.95,
      ease: Ease.QuadOut,
      onComplete: () => {
        label.destroy();
      },
    }).play();
  }
}
