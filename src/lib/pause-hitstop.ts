/**
 * 多源暂停引用计数与帧尾顿帧调度器（纯逻辑，零引擎耦合）
 * - 不同来源（如 pause_menu / build_choice / tutorial）独立 push/pop，互不覆盖
 * - 顿帧（hitstop）仅冻结玩法推进，不阻塞 UI 与结算动画
 */
export class PauseHitstopDirector {
  private readonly _reasons = new Set<string>();
  private _hitstopRemaining = 0;

  get paused(): boolean {
    return this._reasons.size > 0;
  }

  get inHitstop(): boolean {
    return this._hitstopRemaining > 0;
  }

  /** 注册一个暂停原因 */
  pushPause(reason: string): void {
    this._reasons.add(reason);
  }

  /** 移除指定暂停原因 */
  popPause(reason: string): void {
    this._reasons.delete(reason);
  }

  hasPause(reason: string): boolean {
    return this._reasons.has(reason);
  }

  /** 触发顿帧（秒）；多次触发取剩余时长较大值，不叠加拉长卡顿 */
  triggerHitstop(durationSec: number): void {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    if (durationSec > this._hitstopRemaining) {
      this._hitstopRemaining = durationSec;
    }
  }

  /**
   * 消费一帧原始 delta（秒），返回本帧玩法应推进的有效时间（秒）。
   * 暂停或顿帧期间返回 0；单帧 delta 默认封顶 0.1s 防止切后台巨步穿模。
   */
  step(rawDeltaSec: number, maxStepSec = 0.1): number {
    const dt = Math.min(Math.max(0, rawDeltaSec), maxStepSec);
    if (this._reasons.size > 0) return 0;
    if (this._hitstopRemaining > 0) {
      this._hitstopRemaining = Math.max(0, this._hitstopRemaining - dt);
      return 0;
    }
    return dt;
  }

  /** 重开或销毁时清空全部暂停源与顿帧 */
  reset(): void {
    this._reasons.clear();
    this._hitstopRemaining = 0;
  }
}
