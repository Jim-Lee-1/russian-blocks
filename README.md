# 俄罗斯方块 · Russian Blocks

深色街机霓虹风格的网页版俄罗斯方块，纯前端实现，键盘与触屏双端可玩。

## 特性

- **经典七种四格块**：I / J / L / O / S / T / Z，7-bag 随机保证每袋均衡
- **完整操作手感**：SRS 踢墙旋转、DAS 0.17s / ARR 0.05s 横移、0.5s 锁延迟（最多 15 次重置，防无限滞空）
- **Hold 暂存 + Next 预览**：每块限一次暂存，交换后回到出生姿态
- **硬降 / 软降**：`Space` 硬降立即落位锁定，软降逐格计分
- **计分与升级**：单行 100 / 双行 300 / 三行 500 / 四行 800，均乘以等级；每累计 10 行升 1 级，等级上限 15，重力间隔 `max(0.08, 0.80 × 0.88^(lv-1))` 秒/格
- **程序化表现**：幽灵落点、消行白光与行塌缩、硬降残影、轻微震屏、危险线呼吸、升级脉冲，全部由代码在真实格位绘制
- **短促芯片音效**：移动 / 旋转 / 软降 / 硬降 / 锁定 / 消行 / 升级 / Hold / 结束，无 BGM，`M` 一键静音
- **暂停与重开**：`P` / `Esc` 暂停（切出标签页自动暂停），Game Over 后 `R` / `Enter` 重开

## 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 左右移动 | `←` `→` | 左右按钮（长按走 DAS/ARR） |
| 软降 | `↓` | 软降按钮 |
| 顺时针旋转 | `↑` / `X` | 旋转按钮 |
| 逆时针旋转 | `Z` / `Ctrl` | — |
| 硬降 | `Space` | 硬降按钮 |
| 暂存 Hold | `C` / `Shift` | Hold 按钮 |
| 暂停 | `P` / `Esc` | HUD 暂停键 |
| 静音 | `M` | HUD 静音键 |
| 重开 | `R` / `Enter` | 结算页按钮 |

## 技术栈

- TypeScript + Vite 6
- [Liko](https://www.npmjs.com/package/@seastar/liko) 游戏渲染/物理运行时（`@seastar/liko`）
- `@seastar/seastar-runtime` 通道与资源清单插件
- 棋盘、HUD、特效均为 Canvas / HTML / CSS 程序化绘制，无位图素材

## 本地运行

```bash
# 安装依赖（或 npm install）
pnpm install

# 开发调试
pnpm dev

# 生产构建，输出到 dist/
pnpm build
```

> 依赖包里在私有 npm registry（`@seastar` scope）。若安装时提示 404，需要在 `.npmrc` 中配置可访问该 scope 的 registry 或镜像。

## 目录结构

```
.
├── index.html              # 入口 HTML
├── src/
│   ├── main.ts             # 启动入口
│   ├── config.ts           # 全局配置
│   ├── scripts/
│   │   └── TetrisDirector.ts   # 核心玩法：棋盘、方块、消行、计分、状态机
│   ├── data/
│   │   ├── pieces.ts       # 七种方块形状与 SRS 踢墙表、7-bag
│   │   ├── balance.ts      # 重力、计分、等级数值
│   │   └── style.ts        # 七色霓虹配色与绘制参数
│   ├── lib/                # 通用能力：震屏、tween 池、合成音效、VFX、视觉实体
│   ├── ui/                 # HUD（Hud.html / HudUi.ts / base.css）
│   ├── channels/           # 通道约定与默认实现
│   └── scenes/game.json    # 场景描述
├── assets/                 # 背景图与音效清单（远程资源描述）
├── docs/
│   ├── game-spec.md        # 玩法、数值与验收标准规格书
│   └── assets-summary.md   # 素材清单与状态
└── vite.config.ts
```

## 规格与验收

玩法边界、数值与验收项见 [docs/game-spec.md](docs/game-spec.md)（AC-01 ~ AC-06）。
