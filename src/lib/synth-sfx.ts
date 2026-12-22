import { Sound, supportsAudioParamAutomation } from '@seastar/liko';

const DEFAULT_PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0] as const;

/**
 * 可选的分层 WebAudio 瞬发音效合成器（按需选用；有生成音效或需独特音色时请直接用音频素材或自定合成）
 * - 复用引擎共享 Sound.audioContext，遵循 Sound.suppressed（宿主静音/退后台抑音）与 AudioParam 能力降级
 * - 自动绑定首次用户手势解锁音频上下文，内置同类音节流（默认 50ms）避免同帧多杀破音
 * - 生命周期：在场景协调脚本持有单实例，并在 onDestroy() 调用 dispose() 释放自身监听与在播节点（不关闭共享上下文）
 */
export class SynthSfx {
  private _noiseBuffer: AudioBuffer | null = null;
  private _muted = false;
  private _masterGain = 0.72;
  private _unlockBound = false;
  private readonly _lastPlayed = new Map<string, number>();
  private readonly _activeNodes = new Map<AudioScheduledSourceNode, AudioNode[]>();

  constructor(masterGain = 0.72) {
    this._masterGain = Math.max(0, Math.min(1, masterGain));
    this._bindGestureUnlock();
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
  }

  /** 在用户交互回调中调用可主动解锁共享 AudioContext（退后台抑音时不抢先唤醒） */
  unlock(): void {
    if (Sound.suppressed) return;
    try {
      void Sound.ensureAudioContext();
    } catch {
      // 无 Web Audio 能力时静默跳过
    }
  }

  /** 轻触/UI 点击 */
  playClick(volume = 0.35): void {
    if (!this._canPlay('click', 45)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._tone(ctx, 'triangle', 740, 420, 0.045, volume);
  }

  /** 蓄力/预警升频（progress: 0→1） */
  playCharge(progress = 0.5, volume = 0.25): void {
    if (!this._canPlay('charge', 90)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    const p = Math.max(0, Math.min(1, progress));
    const startHz = 170 + p * 220;
    this._tone(ctx, 'sawtooth', startHz, startHz + 90, 0.09, volume * 0.6, 900);
  }

  /** 瞬步/冲刺疾风 */
  playDash(volume = 0.45): void {
    if (!this._canPlay('dash', 60)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._filteredNoise(ctx, 0.11, 1400, 'bandpass', volume * 0.7);
    this._tone(ctx, 'sine', 620, 980, 0.08, volume * 0.35);
  }

  /** 命中/爆发重击（heavy=true 叠加低频下潜与宽噪） */
  playImpact(heavy = false, volume = 0.6): void {
    if (!this._canPlay(heavy ? 'heavy_hit' : 'hit', 50)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (heavy) {
      this._filteredNoise(ctx, 0.22, 650, 'lowpass', volume * 0.85);
      this._tone(ctx, 'triangle', 130, 38, 0.22, volume);
    } else {
      this._filteredNoise(ctx, 0.07, 1600, 'bandpass', volume * 0.5);
      this._tone(ctx, 'triangle', 220, 85, 0.07, volume * 0.7);
    }
  }

  /** 连击/多杀五声音阶升调清鸣 */
  playComboChime(
    comboIndex: number,
    scaleHz: readonly number[] = DEFAULT_PENTATONIC_HZ,
    volume = 0.45,
  ): void {
    if (!this._canPlay('combo', 50)) return;
    const ctx = this._ensureContext();
    if (!ctx || scaleHz.length === 0) return;
    const idx = Math.max(0, Math.floor(comboIndex));
    const octave = Math.floor(idx / scaleHz.length);
    const base = scaleHz[idx % scaleHz.length] ?? 523.25;
    const freq = base * Math.pow(2, Math.min(2, octave));
    this._tone(ctx, 'sine', freq, freq * 1.01, 0.18, volume);
    this._tone(ctx, 'triangle', freq * 2, freq * 2, 0.12, volume * 0.25);
  }

  /** 选择确认/奖励和弦 */
  playConfirm(volume = 0.4): void {
    if (!this._canPlay('confirm', 80)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._tone(ctx, 'triangle', 523.25, 523.25, 0.12, volume * 0.7, undefined, 0);
    this._tone(ctx, 'triangle', 659.25, 659.25, 0.14, volume * 0.7, undefined, 0.055);
    this._tone(ctx, 'sine', 783.99, 783.99, 0.2, volume * 0.75, undefined, 0.11);
  }

  /** 无效操作/失败提示 */
  playError(volume = 0.35): void {
    if (!this._canPlay('error', 80)) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._tone(ctx, 'sawtooth', 220, 150, 0.12, volume * 0.5, 600);
  }

  dispose(): void {
    this._unbindGestureUnlock();
    this._lastPlayed.clear();
    this._noiseBuffer = null;
    for (const [source, nodes] of this._activeNodes) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // 已停止则忽略
      }
      try {
        source.disconnect();
      } catch {
        // 已断开则忽略
      }
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // 已断开则忽略
        }
      }
    }
    this._activeNodes.clear();
  }

  private _canPlay(key: string, minIntervalMs: number): boolean {
    if (this.muted || Sound.suppressed) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this._lastPlayed.get(key) ?? -Infinity;
    if (now - prev < minIntervalMs) return false;
    this._lastPlayed.set(key, now);
    return true;
  }

  private _ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || Sound.suppressed) return null;
    try {
      const ctx = Sound.audioContext;
      if (ctx.state === 'suspended') {
        void Sound.ensureAudioContext();
      }
      return ctx;
    } catch {
      return null;
    }
  }

  private _track(source: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
    this._activeNodes.set(source, nodes);
    source.onended = () => {
      this._activeNodes.delete(source);
      try {
        source.disconnect();
      } catch {
        // 忽略重复断开
      }
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // 忽略重复断开
        }
      }
    };
  }

  private _tone(
    ctx: AudioContext,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    volume: number,
    lowpassHz?: number,
    delaySec = 0,
  ): void {
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;

    const peak = Math.max(0.0001, volume * this._masterGain);
    const canAutomate =
      supportsAudioParamAutomation(osc.frequency) && supportsAudioParamAutomation(gain.gain);
    if (canAutomate) {
      osc.frequency.setValueAtTime(Math.max(20, startHz), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t0 + durationSec);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.01, durationSec * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    } else {
      osc.frequency.value = Math.max(20, startHz);
      gain.gain.value = peak;
    }

    const tracked: AudioNode[] = [gain];
    if (lowpassHz && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpassHz;
      osc.connect(filter);
      filter.connect(gain);
      tracked.push(filter);
    } else {
      osc.connect(gain);
    }
    gain.connect(ctx.destination);
    this._track(osc, ...tracked);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.01);
  }

  private _filteredNoise(
    ctx: AudioContext,
    durationSec: number,
    filterHz: number,
    filterType: BiquadFilterType,
    volume: number,
  ): void {
    if (!this._noiseBuffer || this._noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
    }
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const gain = ctx.createGain();
    const peak = Math.max(0.0001, volume * this._masterGain);
    if (supportsAudioParamAutomation(gain.gain)) {
      gain.gain.setValueAtTime(peak, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    } else {
      gain.gain.value = peak;
    }

    const tracked: AudioNode[] = [gain];
    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      if (supportsAudioParamAutomation(filter.frequency)) {
        filter.frequency.setValueAtTime(filterHz, t0);
      } else {
        filter.frequency.value = filterHz;
      }
      src.connect(filter);
      filter.connect(gain);
      tracked.push(filter);
    } else {
      src.connect(gain);
    }
    gain.connect(ctx.destination);
    this._track(src, ...tracked);
    src.start(t0);
    src.stop(t0 + durationSec + 0.01);
  }

  private _onFirstGesture = (): void => {
    if (Sound.suppressed) return;
    this.unlock();
    this._unbindGestureUnlock();
  };

  private _bindGestureUnlock(): void {
    if (this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = true;
    window.addEventListener('pointerdown', this._onFirstGesture, { passive: true });
    window.addEventListener('keydown', this._onFirstGesture, { passive: true });
  }

  private _unbindGestureUnlock(): void {
    if (!this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = false;
    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
  }
}
