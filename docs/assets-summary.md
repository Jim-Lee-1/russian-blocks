# Assets Summary

- lazyAssets: []
- 降级项: 无
- 总计 10 项，全部 `ready`（1 张背景 + 9 条音效），无 `pending` / `conflicts`

| id | 状态 | 实测 meta | 备注 / 降级替代方案 |
| :--- | :--- | :--- | :--- |
| arcade-backdrop | ready | 1920×1088, tileable: none | 主场景 `main-stage` 背景；已目检为极暗低对比墙面，不含棋盘/文字/UI，不抢方块可读性 |
| move-tick | ready | 0.259s | 左右移动 |
| rotate-click | ready | 0.364s | 旋转 |
| soft-drop-tick | ready | 0.409s | 软降 |
| hard-drop-impact | ready | 0.788s | 硬降落地 |
| piece-lock | ready | 0.528s | 方块锁定 |
| line-clear | ready | 1.200s | 消行 |
| level-up | ready | 1.107s | 升级 |
| hold-swap | ready | 0.608s | 暂存切换 |
| game-over | ready | 2.000s | 堆积到顶 |

棋盘井、方块、幽灵、粒子、危险线与震屏均为程序绘制，不占素材；BGM 按规格不生成。
