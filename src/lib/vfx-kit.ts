import { type Graphics } from '@seastar/liko';

/**
 * 可选的多层程序化特效辅助函数（基于 PixiJS v8 Graphics）
 * - 适用于需要多层预警环、能量弧、冲击波与氛围微粒的作品（防 1px 素线框圆）。
 * - 非强制复用：若作品画风为水墨、纸艺、像素、手绘或解谜棋盘，请按题材自由绘制匹配特效，勿硬套本文件样式。
 */

export interface TelegraphColors {
  outerGlow: number;
  ring: number;
  core: number;
}

/**
 * 绘制多层圆形攻击预警：柔光底域 + 外沿边界环 + 随进度 0→1 收缩/充能的高亮核心。
 */
export function drawTelegraphCircle(
  g: Graphics,
  radius: number,
  progress: number,
  colors: TelegraphColors,
): void {
  if (g.destroyed) return;
  const p = Math.max(0, Math.min(1, progress));
  const pulse = p > 0.75 ? 1 + Math.sin(p * 42) * 0.04 : 1;
  const r = Math.max(4, radius * pulse);

  g.clear();
  // L1 底层柔光填充
  g.circle(0, 0, r).fill({ color: colors.outerGlow, alpha: 0.16 + p * 0.18 });
  // L2 外沿清晰边界环
  g.circle(0, 0, r).stroke({ color: colors.ring, width: 2.5, alpha: 0.65 + p * 0.35 });
  // L3 随进度扩张的内充能环 + 中心亮核
  const innerR = Math.max(2, r * p);
  g.circle(0, 0, innerR).fill({ color: colors.core, alpha: 0.14 + p * 0.28 });
  g.circle(0, 0, innerR).stroke({ color: colors.core, width: 2, alpha: 0.55 + p * 0.45 });
}

/**
 * 绘制双层锯齿能量弧/雷电光束（外宽柔光 + 内窄亮白核）。
 */
export function drawEnergyArc(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  outerColor: number,
  coreColor = 0xfff8dc,
  segments = 7,
  jitterPx = 14,
  alpha = 1,
): void {
  if (g.destroyed) return;
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const count = Math.max(2, segments);

  for (let i = 1; i < count; i++) {
    const t = i / count;
    const offset = (Math.random() * 2 - 1) * jitterPx;
    pts.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  pts.push({ x: x2, y: y2 });

  g.clear();
  // 外层宽幅柔光
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke({ color: outerColor, width: 9, alpha: alpha * 0.35, cap: 'round', join: 'round' });

  // 内层锐利主核
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.stroke({ color: coreColor, width: 3, alpha, cap: 'round', join: 'round' });
}

/**
 * 绘制扩散冲击波圆环（须在逐帧回调中以 progress: 0→1 持续驱动，随进度半径扩大、线宽收细并淡出，勿仅静态传单次值）。
 */
export function drawImpactRing(
  g: Graphics,
  maxRadius: number,
  progress: number,
  color: number,
  coreColor = 0xffffff,
): void {
  if (g.destroyed) return;
  const p = Math.max(0, Math.min(1, progress));
  const easeOut = 1 - (1 - p) * (1 - p);
  const r = Math.max(2, maxRadius * (0.2 + easeOut * 0.8));
  const fade = 1 - p;

  g.clear();
  g.circle(0, 0, r).stroke({ color, width: Math.max(1.5, 8 * fade), alpha: fade * 0.45 });
  g.circle(0, 0, r).stroke({ color: coreColor, width: Math.max(1, 3 * fade), alpha: fade * 0.9 });
}

export interface AmbientMote {
  node: { x: number; y: number; alpha: number };
  vx: number;
  vy: number;
  phase: number;
  baseAlpha: number;
}

/**
 * 轻量环境微尘更新（标题态与局内共用，低频柔光增添活态空气感）。
 */
export function updateAmbientMotes(
  motes: readonly AmbientMote[],
  deltaSec: number,
  timeSec: number,
  width: number,
  height: number,
): void {
  for (const m of motes) {
    m.node.x += m.vx * deltaSec;
    m.node.y += m.vy * deltaSec;
    if (m.node.x < -12) m.node.x = width + 12;
    else if (m.node.x > width + 12) m.node.x = -12;
    if (m.node.y < -12) m.node.y = height + 12;
    else if (m.node.y > height + 12) m.node.y = -12;
    m.node.alpha = m.baseAlpha * (0.65 + 0.35 * Math.sin(timeSec * 1.8 + m.phase));
  }
}
