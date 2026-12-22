/**
 * 方向性镜头冲量与平方衰减微震（零漂移：始终相对显式基准位置输出偏移）
 * - 固定单屏舞台：可直接作用于场景根容器或世界容器（baseX=0, baseY=0）。
 * - 开启 scene.camera 跟随的大地图：请作用于内层世界容器，或将 baseX/baseY 设为
 *   scene.camera.getCurrentPosition()，避免与 scene.camera 互相覆盖 scene.position。
 */
export interface OffsetTarget {
  position: { set(x: number, y: number): unknown };
}

export class CameraImpulse {
  private _impulseX = 0;
  private _impulseY = 0;
  private _shakeAmp = 0;
  private _shakeTime = 0;
  private _shakeDuration = 0;
  private _offsetX = 0;
  private _offsetY = 0;

  get offsetX(): number {
    return this._offsetX;
  }

  get offsetY(): number {
    return this._offsetY;
  }

  /** 施加方向性冲量（如受击/落雷向特定方向轻推，单位：像素） */
  kick(dirX: number, dirY: number, distancePx: number): void {
    const len = Math.hypot(dirX, dirY);
    if (len < 1e-4 || !Number.isFinite(distancePx)) return;
    this._impulseX += (dirX / len) * distancePx;
    this._impulseY += (dirY / len) * distancePx;
  }

  /** 施加平方衰减微震（像素振幅，持续秒数） */
  shake(amplitudePx: number, durationSec: number): void {
    if (!Number.isFinite(amplitudePx) || amplitudePx <= 0 || durationSec <= 0) return;
    if (amplitudePx >= this._shakeAmp || this._shakeTime <= 0) {
      this._shakeAmp = amplitudePx;
      this._shakeDuration = durationSec;
      this._shakeTime = durationSec;
    }
  }

  /** 每帧更新并写回目标容器（始终相对 baseX/baseY，绝不累计漂移） */
  update(deltaSec: number, target?: OffsetTarget, baseX = 0, baseY = 0): void {
    const dt = Math.min(Math.max(0, deltaSec), 0.1);
    const decay = Math.exp(-18 * dt);
    this._impulseX *= decay;
    this._impulseY *= decay;
    if (Math.abs(this._impulseX) < 0.05) this._impulseX = 0;
    if (Math.abs(this._impulseY) < 0.05) this._impulseY = 0;

    let sx = 0;
    let sy = 0;
    if (this._shakeTime > 0 && this._shakeDuration > 0) {
      this._shakeTime = Math.max(0, this._shakeTime - dt);
      const t = this._shakeTime / this._shakeDuration;
      const strength = this._shakeAmp * t * t;
      sx = (Math.random() * 2 - 1) * strength;
      sy = (Math.random() * 2 - 1) * strength;
    } else {
      this._shakeAmp = 0;
    }

    this._offsetX = this._impulseX + sx;
    this._offsetY = this._impulseY + sy;
    target?.position.set(baseX + this._offsetX, baseY + this._offsetY);
  }

  /** 重开时清零偏移并归位 */
  reset(target?: OffsetTarget, baseX = 0, baseY = 0): void {
    this._impulseX = 0;
    this._impulseY = 0;
    this._shakeAmp = 0;
    this._shakeTime = 0;
    this._shakeDuration = 0;
    this._offsetX = 0;
    this._offsetY = 0;
    target?.position.set(baseX, baseY);
  }
}
