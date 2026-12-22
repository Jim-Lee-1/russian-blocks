import { descriptors } from '@seastar/game-asset-manifest/virtual';
import { Graphics, type PosterAnimation, type PosterAnimationAction, type Sprite } from '@seastar/liko';

/**
 * 纯薄视觉对齐辅助函数（不封装、不遮蔽 @seastar/liko 原生 Sprite / PosterAnimation，不吞错）
 */

export interface ContentBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 按实测原图宽高比等比缩放 Sprite 或 PosterAnimation 到目标逻辑高度，并对齐锚点：
 * - 无透明留白裁切需求时，优先直接使用 Liko 原生 `node.fitHeight(targetHeight)` + `node.anchor.set(...)`；
 * - 当素材含透明留白且已知实测 `contentBounds`（如 query pixelMetrics / measurements.json 的 alphaBox）时，
 *   用本函数按可见主体高度缩放并自动对齐脚底 `(0.5, 1)` 或中心 `(0.5, 0.5)`，避免人物缩水、脚底悬空或旋转偏心。
 */
export function fitVisualByHeight(
  node: Sprite | PosterAnimation,
  naturalWidth: number,
  naturalHeight: number,
  targetHeight: number,
  bottomCenter = true,
  contentBounds?: ContentBounds,
): { width: number; height: number } {
  const safeW = naturalWidth > 0 ? naturalWidth : 1;
  const safeH = naturalHeight > 0 ? naturalHeight : 1;
  const hasValidBounds =
    contentBounds !== undefined &&
    Number.isFinite(contentBounds.x) &&
    Number.isFinite(contentBounds.y) &&
    Number.isFinite(contentBounds.width) &&
    Number.isFinite(contentBounds.height) &&
    contentBounds.width > 0 &&
    contentBounds.height > 0;

  if (hasValidBounds) {
    const scale = targetHeight / contentBounds.height;
    const width = safeW * scale;
    const height = safeH * scale;
    node.setSize(width, height);
    const ax = Math.max(0, Math.min(1, (contentBounds.x + contentBounds.width * 0.5) / safeW));
    const ay = bottomCenter
      ? Math.max(0, Math.min(1, (contentBounds.y + contentBounds.height) / safeH))
      : Math.max(0, Math.min(1, (contentBounds.y + contentBounds.height * 0.5) / safeH));
    node.anchor.set(ax, ay);
    return { width, height };
  }

  const width = (safeW / safeH) * targetHeight;
  node.setSize(width, targetHeight);
  if (bottomCenter) {
    node.anchor.set(0.5, 1);
  } else {
    node.anchor.set(0.5, 0.5);
  }
  return { width, height: targetHeight };
}

/**
 * 按实测原图宽高比等比装入目标盒（maxWidth × maxHeight），并将可见主体居中对齐到节点锚点。
 * 无透明留白裁切需求时优先直接使用 Liko 原生 `node.fitBox(maxWidth, maxHeight)` + `node.anchor.set(0.5, 0.5)`；
 * 仅在需要传入 `contentBounds` 扣除透明留白时使用本函数。
 */
export function fitVisualInBox(
  node: Sprite | PosterAnimation,
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight = maxWidth,
  contentBounds?: ContentBounds,
): { width: number; height: number } {
  const safeW = naturalWidth > 0 ? naturalWidth : 1;
  const safeH = naturalHeight > 0 ? naturalHeight : 1;
  const hasValidBounds =
    contentBounds !== undefined &&
    Number.isFinite(contentBounds.x) &&
    Number.isFinite(contentBounds.y) &&
    Number.isFinite(contentBounds.width) &&
    Number.isFinite(contentBounds.height) &&
    contentBounds.width > 0 &&
    contentBounds.height > 0;

  const boxW = hasValidBounds ? contentBounds.width : safeW;
  const boxH = hasValidBounds ? contentBounds.height : safeH;
  const scale = Math.min(maxWidth / boxW, maxHeight / boxH);
  const width = safeW * scale;
  const height = safeH * scale;
  node.setSize(width, height);

  if (hasValidBounds) {
    const ax = Math.max(0, Math.min(1, (contentBounds.x + contentBounds.width * 0.5) / safeW));
    const ay = Math.max(0, Math.min(1, (contentBounds.y + contentBounds.height * 0.5) / safeH));
    node.anchor.set(ax, ay);
  } else {
    node.anchor.set(0.5, 0.5);
  }
  return { width, height };
}

export interface BindPosterAnimationOptions<TAction extends string> {
  /** 海报动画资产静态 URI（如 `assets://hero-motion`） */
  posterUrl: string;
  /** 动作名到动作图集静态 URI 的映射（如 `{ walk: 'assets://hero-motion/walk' }`） */
  actions: Record<TAction, string>;
  /** 初始动作名（须存在于 `actions` 中） */
  currentAction: TAction;
  /** 目标显示高度（画布逻辑像素） */
  targetHeight: number;
  /** 是否自动播放，默认 `false` */
  autoPlay?: boolean;
  /** 是否接地底部居中锚点 `(0.5, 1)`，默认 `true` */
  bottomCenter?: boolean;
  /** 可选可见内容框（同一 poster 坐标系内） */
  contentBounds?: ContentBounds;
  /** 可选同源海报待机 Sprite；传入时自动共用同一套实测宽高、缩放与锚点 */
  idleSprite?: Sprite;
}

export interface BoundPosterVisual {
  width: number;
  height: number;
  posterWidth: number;
  posterHeight: number;
}

const ASSET_URI_SCHEME = 'assets://';

function parseBareAssetId(uri: string, label: string): string {
  if (!uri.startsWith(ASSET_URI_SCHEME)) {
    throw new Error(`bindPosterAnimation: ${label} must start with "${ASSET_URI_SCHEME}", got "${uri}"`);
  }
  const rest = uri.slice(ASSET_URI_SCHEME.length);
  if (!rest || rest.includes('/')) {
    throw new Error(`bindPosterAnimation: ${label} must be a poster asset URI without action suffix, got "${uri}"`);
  }
  return rest;
}

function parseActionAssetUri(uri: string, actionKey: string): { assetId: string; actionId: string } {
  if (!uri.startsWith(ASSET_URI_SCHEME)) {
    throw new Error(`bindPosterAnimation: actions["${actionKey}"] must start with "${ASSET_URI_SCHEME}", got "${uri}"`);
  }
  const parts = uri.slice(ASSET_URI_SCHEME.length).split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`bindPosterAnimation: actions["${actionKey}"] must be an action URI, got "${uri}"`);
  }
  return { assetId: parts[0], actionId: parts[1] };
}

/**
 * @deprecated Liko ≥ 5.0.21 且 `@seastar/game-asset-manifest` ≥ 0.2.31 已原生支持：
 * 直接用 `anim.url = 'assets://hero-motion'` 或 `anim.bind({ url, include, extraActions })`、
 * `anim.fitHeight(targetH)`、`anim.anchor.set(0.5, 1)` 与 `anim.showPoster()`（无需另建 `idleSprite`）。
 * 本函数仅保留作旧代码兼容（从 descriptor 校验 poster 尺寸与动作 offset 并手动装配）。
 */
export function bindPosterAnimation<TAction extends string>(
  anim: PosterAnimation,
  options: BindPosterAnimationOptions<TAction>,
): BoundPosterVisual {
  const posterId = parseBareAssetId(options.posterUrl, 'posterUrl');
  const posterDesc = descriptors[posterId];
  if (!posterDesc || posterDesc.type !== 'posterAnimation') {
    throw new Error(`bindPosterAnimation: missing posterAnimation descriptor for "${posterId}"`);
  }
  const posterWidth = posterDesc.meta.width;
  const posterHeight = posterDesc.meta.height;
  if (!(posterWidth > 0) || !(posterHeight > 0)) {
    throw new Error(`bindPosterAnimation: invalid poster dimensions (${posterWidth}x${posterHeight}) for "${posterId}"`);
  }

  const resolvedActions: Record<string, PosterAnimationAction> = {};
  for (const [actionKey, actionUri] of Object.entries(options.actions) as Array<[TAction, string]>) {
    const { assetId, actionId } = parseActionAssetUri(actionUri, actionKey);
    const actionDesc = descriptors[assetId];
    if (!actionDesc || actionDesc.type !== 'posterAnimation') {
      throw new Error(`bindPosterAnimation: missing posterAnimation descriptor "${assetId}" for action "${actionKey}"`);
    }
    if (assetId !== posterId) {
      if (actionDesc.url !== posterDesc.url) {
        throw new Error(
          `bindPosterAnimation: cross-asset "${assetId}" has a different source poster than "${posterId}"`,
        );
      }
      if (actionDesc.meta.width !== posterWidth || actionDesc.meta.height !== posterHeight) {
        throw new Error(
          `bindPosterAnimation: poster size mismatch between "${posterId}" (${posterWidth}x${posterHeight}) and "${assetId}" (${actionDesc.meta.width}x${actionDesc.meta.height})`,
        );
      }
      if (posterDesc.meta.facing && actionDesc.meta.facing && posterDesc.meta.facing !== actionDesc.meta.facing) {
        throw new Error(
          `bindPosterAnimation: facing conflict between "${posterId}" ("${posterDesc.meta.facing}") and "${assetId}" ("${actionDesc.meta.facing}")`,
        );
      }
    }
    const metaAction = actionDesc.meta.actions.find((item) => item.id === actionId);
    if (!metaAction) {
      throw new Error(`bindPosterAnimation: action "${actionId}" not found in descriptor "${assetId}"`);
    }
    resolvedActions[actionKey] = {
      url: actionUri,
      offset: [metaAction.offset[0], metaAction.offset[1]],
    };
  }

  if (!resolvedActions[options.currentAction]) {
    throw new Error(`bindPosterAnimation: currentAction "${options.currentAction}" is not declared in actions`);
  }

  const bottomCenter = options.bottomCenter ?? true;
  anim.poster = { url: options.posterUrl, width: posterWidth, height: posterHeight };
  anim.actions = resolvedActions;
  anim.currentAction = options.currentAction;
  anim.autoPlay = options.autoPlay ?? false;
  const fitted = fitVisualByHeight(anim, posterWidth, posterHeight, options.targetHeight, bottomCenter, options.contentBounds);

  if (options.idleSprite) {
    options.idleSprite.url = options.posterUrl;
    fitVisualByHeight(options.idleSprite, posterWidth, posterHeight, options.targetHeight, bottomCenter, options.contentBounds);
  }

  return { ...fitted, posterWidth, posterHeight };
}

/**
 * 按原图朝向与移动水平方向同步视觉镜像（保留绝对缩放值，不改逻辑碰撞根）。
 * @param baseFacing 源图默认朝向：1 表示朝右，-1 表示朝左
 */
export function syncHorizontalFacing(
  node: { scale: { x: number; y: number } },
  moveDirX: number,
  baseFacing: 1 | -1 = 1,
): void {
  if (Math.abs(moveDirX) < 1e-3) return;
  const desiredSign = moveDirX >= 0 ? baseFacing : -baseFacing;
  const absX = Math.abs(node.scale.x) || 1;
  node.scale.x = absX * desiredSign;
}

/**
 * 创建与场景光照协调的柔和接地阴影（仅作用于接地实体，悬浮物勿强贴地；请按场景明暗与地面色相传入匹配的 color 与 alpha）。
 */
export function createGroundShadow(
  diameterX: number,
  diameterY: number,
  color = 0x060a0e,
  alpha = 0.4,
): Graphics {
  const g = new Graphics();
  g.eventMode = 'none';
  const rx = Math.max(1, diameterX * 0.5);
  const ry = Math.max(1, diameterY * 0.5);
  // 双层柔和边缘，避免生硬纯黑椭圆
  g.ellipse(0, 0, rx, ry).fill({ color, alpha: alpha * 0.45 });
  g.ellipse(0, 0, rx * 0.68, ry * 0.68).fill({ color, alpha: alpha * 0.75 });
  return g;
}
