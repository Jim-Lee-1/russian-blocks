import { UiScript } from '@seastar/liko';
import { KIND_COLORS } from '../data/style';
import type { PieceKind } from '../data/pieces';

/** 4×4 迷你网格中的占用格（索引 = row * 4 + col） */
const MINI_PATTERNS: Record<PieceKind, readonly number[]> = {
  I: [4, 5, 6, 7],
  J: [0, 4, 5, 6],
  L: [2, 4, 5, 6],
  O: [5, 6, 9, 10],
  S: [1, 2, 4, 5],
  T: [1, 4, 5, 6],
  Z: [0, 1, 5, 6],
};

type Phase = 'title' | 'playing' | 'paused' | 'over';

export class HudUi extends UiScript {
  private nextKind = '';
  private holdKind = '';
  private canHold = true;

  onMount(): void {
    this.buildMini('[data-mini="next"]');
    this.buildMini('[data-mini="hold"]');
    this.on('click', '[data-action]', (el, e) => {
      e.stopPropagation();
      const action = el.getAttribute('data-action');
      if (!action) return;
      this.broadcast('tetris-action', { action });
    });
  }

  onShow(): void {
    this.syncAll();
  }

  onDataChange(key: string, value: unknown): void {
    switch (key) {
      case 'phase':
        this.applyPhase(String(value) as Phase);
        break;
      case 'score':
        this.setText('[data-bind="score"]', String(value));
        this.setText('[data-bind="final-score"]', String(value));
        break;
      case 'level':
        this.setText('[data-bind="level"]', String(value));
        this.setText('[data-bind="final-level"]', String(value));
        break;
      case 'lines':
        this.setText('[data-bind="lines"]', String(value));
        this.setText('[data-bind="final-lines"]', String(value));
        break;
      case 'next':
        this.nextKind = String(value);
        this.paintMini('[data-mini="next"]', this.nextKind);
        break;
      case 'hold':
        this.holdKind = String(value);
        this.paintMini('[data-mini="hold"]', this.holdKind);
        this.refreshHoldState();
        break;
      case 'canHold':
        this.canHold = Boolean(value);
        this.refreshHoldState();
        break;
      case 'muted':
        this.applyMute(Boolean(value));
        break;
      default:
        break;
    }
  }

  private syncAll(): void {
    const store = this.stage?.data;
    if (!store) return;
    this.applyPhase(String(store.get('phase') ?? 'title') as Phase);
    this.setText('[data-bind="score"]', String(store.get('score') ?? 0));
    this.setText('[data-bind="final-score"]', String(store.get('score') ?? 0));
    this.setText('[data-bind="level"]', String(store.get('level') ?? 1));
    this.setText('[data-bind="final-level"]', String(store.get('level') ?? 1));
    this.setText('[data-bind="lines"]', String(store.get('lines') ?? 0));
    this.setText('[data-bind="final-lines"]', String(store.get('lines') ?? 0));
    this.nextKind = String(store.get('next') ?? '');
    this.holdKind = String(store.get('hold') ?? '');
    this.canHold = Boolean(store.get('canHold') ?? true);
    this.paintMini('[data-mini="next"]', this.nextKind);
    this.paintMini('[data-mini="hold"]', this.holdKind);
    this.refreshHoldState();
    this.applyMute(Boolean(store.get('muted') ?? false));
  }

  private applyPhase(phase: Phase): void {
    this.setClass('.play-hud', 'ui-hidden', phase === 'title');
    this.setClass('.title-overlay', 'ui-hidden', phase !== 'title');
    this.setClass('.pause-overlay', 'ui-hidden', phase !== 'paused');
    this.setClass('.over-overlay', 'ui-hidden', phase !== 'over');
    if (phase === 'playing') this.restartHint();
  }

  private restartHint(): void {
    const hint = this.$<HTMLElement>('.key-hint');
    if (!hint) return;
    hint.style.animation = 'none';
    void hint.offsetWidth;
    hint.style.animation = '';
  }

  private applyMute(muted: boolean): void {
    this.setClass('.mute-btn', 'is-muted', muted);
    this.setText('.mute-btn', muted ? '静音' : '开启');
  }

  private refreshHoldState(): void {
    this.setClass('[data-mini="hold"]', 'weak', !this.canHold || this.holdKind === '');
    this.setClass('.hold-card', 'is-locked', !this.canHold);
  }

  private buildMini(selector: string): void {
    const box = this.$<HTMLElement>(selector);
    if (!box || box.childElementCount > 0) return;
    const doc = this.root.ownerDocument;
    for (let index = 0; index < 16; index++) {
      const cell = doc.createElement('span');
      cell.className = 'mini-cell';
      box.appendChild(cell);
    }
  }

  private paintMini(selector: string, kind: string): void {
    const box = this.$<HTMLElement>(selector);
    if (!box) return;
    const pattern = (MINI_PATTERNS as Record<string, readonly number[] | undefined>)[kind];
    const color = (KIND_COLORS as Record<string, string | undefined>)[kind] ?? '#2de2ff';
    const cells = box.children;
    for (let index = 0; index < cells.length; index++) {
      const el = cells[index] as HTMLElement;
      el.classList.toggle('on', Boolean(pattern && pattern.indexOf(index) >= 0));
      el.style.setProperty('--c', color);
    }
  }
}
