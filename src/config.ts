import { defineGameConfig } from '@seastar/liko';
import gameScene from './scenes/game.json';
import TetrisDirector from './scripts/TetrisDirector';
import { HudUi } from './ui/HudUi';
import hudHtml from './ui/Hud.html?raw';

/** 首屏加载界面背景（供 HTML Loading 覆盖层使用，可为纯色、CSS 渐变或完整 https:// URL，严禁写 assets://） */
export const loadingBackground = '#05070f';

/** 启动后自动显示的场景 / 常驻 UI ID 列表（按叠加顺序） */
export const initialScenes: readonly string[] = ['game', 'hud'];

export const config = defineGameConfig({
  app: {
    /** 引擎唯一视口真源（须写数值字面量或本文件顶层常量，勿从 balance.ts 导入；默认横屏 1920×1088、竖屏 1088×1920，并同步 src/scenes/*.json） */
    width: 1920,
    height: 1088,
    /** PixiJS 渲染器纯色底色（须与画风匹配且为合法纯色，勿将 CSS 渐变或 url(...) 传给此处） */
    backgroundColor: '#05070f',
    scaleMode: 'contain',
    autoResize: true,
    physics: { enabled: false },
  },
  fragments: {},
  /** 键必须与 Scene JSON 的 script 字符串逐字一致，如 'scripts/GameScript.ts': GameScript */
  scripts: {
    'scripts/TetrisDirector.ts': TetrisDirector,
  },
  scenes: {
    game: { id: 'game', scene: gameScene },
    hud: { id: 'hud', html: hudHtml, script: HudUi },
  },
  popups: {},
  /** 跨脚本/UI 共享事件名建议独立放在 src/data/events.ts，避免 config ↔ 脚本/UI 循环引用 */
  events: {},
  /** 仅放扁平、可序列化的薄响应式状态（phase / score / hp / paused / muted 等），禁放实体坐标或对象池 */
  data: {
    phase: 'title' as string,
    score: 0,
    level: 1,
    lines: 0,
    next: '' as string,
    hold: '' as string,
    canHold: true,
    muted: false,
    danger: false,
  },
  dataSchema: {},
});
