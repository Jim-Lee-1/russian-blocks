import { Ease, Tween } from '@seastar/liko';

/**
 * 轻量对象池：用于高频弹体、特效节点或数据结构复用，避免 60fps 持续 GC。
 */
export class ObjectPool<T> {
  private readonly _free: T[] = [];
  private readonly _active = new Set<T>();

  constructor(
    private readonly _create: () => T,
    private readonly _onRelease?: (item: T) => void,
    prewarm = 0,
  ) {
    for (let i = 0; i < prewarm; i++) {
      const item = this._create();
      this._onRelease?.(item);
      this._free.push(item);
    }
  }

  get activeCount(): number {
    return this._active.size;
  }

  get activeItems(): ReadonlySet<T> {
    return this._active;
  }

  acquire(): T {
    const item = this._free.pop() ?? this._create();
    this._active.add(item);
    return item;
  }

  release(item: T): void {
    if (!this._active.delete(item)) return;
    this._onRelease?.(item);
    this._free.push(item);
  }

  releaseAll(): void {
    for (const item of this._active) {
      this._onRelease?.(item);
      this._free.push(item);
    }
    this._active.clear();
  }

  clear(onDestroy?: (item: T) => void): void {
    for (const item of this._active) onDestroy?.(item);
    for (const item of this._free) onDestroy?.(item);
    this._active.clear();
    this._free.length = 0;
  }
}

export interface ScalableVisual {
  scale: { x: number; y: number; set(x: number, y?: number): unknown };
  destroyed?: boolean;
}

/**
 * 防漂移挤压回弹：先设置峰值，再缓动回显式基准（保留水平镜像符号）。
 * 连续多次受击不会把 scale 越挤越扁或越拉越大。
 */
export function triggerSquash(
  node: ScalableVisual,
  baseScaleX: number,
  baseScaleY: number,
  scaleXMul = 1.2,
  scaleYMul = 0.82,
  durationSec = 0.12,
  label?: string,
): Tween {
  const signX = node.scale.x < 0 ? -1 : 1;
  const targetBaseX = Math.abs(baseScaleX) * signX;
  const targetBaseY = Math.abs(baseScaleY);
  if (label) Tween.clear(label);
  node.scale.set(targetBaseX * scaleXMul, targetBaseY * scaleYMul);
  const tw = Tween.to({
    target: node as unknown as Record<string, unknown>,
    props: { scale: { x: targetBaseX, y: targetBaseY } },
    duration: durationSec,
    ease: Ease.BackOut,
    label,
  });
  void tw.play();
  return tw;
}

export interface TintableVisual {
  tint: number;
  destroyed?: boolean;
}

/**
 * 定时受击着色闪烁管理器：在宿主 onUpdate(delta) 中调用 update(delta)，避免散落 setTimeout 泄漏。
 * 注意：PixiJS 的 tint 为乘法染色（0xffffff 即默认原色），因此默认采用受击偏红高亮 0xff7a7a，
 * 并自动记录节点原有 tint 在结束时恢复；若需纯白过曝闪白请使用叠加高亮层或亮度滤镜。
 */
export class HitFlashController {
  private readonly _timers = new Map<TintableVisual, { remaining: number; baseTint: number }>();

  flash(
    node: TintableVisual,
    durationSec = 0.075,
    flashTint = 0xff7a7a,
    baseTint?: number,
  ): void {
    if (node.destroyed) return;
    const existing = this._timers.get(node);
    const restoreTint = existing ? existing.baseTint : (baseTint ?? node.tint);
    node.tint = flashTint;
    this._timers.set(node, { remaining: durationSec, baseTint: restoreTint });
  }

  update(deltaSec: number): void {
    for (const [node, entry] of this._timers) {
      if (node.destroyed) {
        this._timers.delete(node);
        continue;
      }
      entry.remaining -= deltaSec;
      if (entry.remaining <= 0) {
        node.tint = entry.baseTint;
        this._timers.delete(node);
      }
    }
  }

  clear(): void {
    for (const [node, entry] of this._timers) {
      if (!node.destroyed) node.tint = entry.baseTint;
    }
    this._timers.clear();
  }
}
