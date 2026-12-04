# Unity 曲线关键帧轨道 · 全库量化审计

- 脚本：`tools/unity-curve-audit.mjs`
- 运行命令：`node tools/unity-curve-audit.mjs`（Node v22.23.2，无外部依赖；`--dry` 不落盘）
- 数据源：`public/unity-presets/unity-api/*.json` 669 个文件 / 17569 个 system；effects 快照 818 个文件 / 22547 个对象
- schema 混库：**rich** 664 文件 / 17530 system；**legacy** 5 文件 / 39 system
- 审计性质：只读。本轮未改 `src`、未改 effects 数值、未 git commit。
- trace 基线：一致 579 / 派生 100 / 无出处 33 / 差异 0（本轮未重跑 qa-trace，未引入 effects 改动）。
- 快照时间：2026-11-26T08:12:28.278Z。审计窗口内 api 目录曾被另一路探针重 dump，本报告数字为本次运行时点快照；文件再 dump 后重跑命令即可刷新。

## 规模总结

- 全库曲线/渐变字段槽位：**1104858** 条（仅统计 api 中存在的槽位）。
- 缺 k 帧（mode=1/2 且所有曲线轨空 / <2，已剔除模块关闭）：**24** 条，影响 **7** 个 preset；其中恒零退化（mult/constant=0，Unity 侧即空，非导出丢失）**10** 条，疑似探针/转换丢帧 **14** 条；按原因：curve-single-key：退化单关键帧曲线（maxTrackLen=1）: 14；degenerate-zero：恒零曲线（mult/constant=0，Unity 侧即空，非导出丢失）: 10；按 schema：rich: 24。
- TwoCurves（mode 2）计数：**704** 条（rich 轨见 minCurve/maxCurve 列）。
- 渐变被压成 2 端点（colorOL c/a、startColor、colorBySpeed、trails 渐变，已剔除模块关闭）：**32930** 条，影响 **668** 个 preset；另有模块关闭残留两端点 **4272** 条（合法，见残留表）。
- startColor/BySpeed 渐变轨缺失：**0** 条，影响 **0** 个 preset。
- api 层完全未出现的字段：**0** 个（清单③）；仅 legacy 旧 build 缺失、rich 已导出：**53** 个字段（清单③b，重 dump 即可补齐）。

## 主表：任务清单字段

| 字段 (api 路径) | 类型 | 存在(rich/leg) | mode 分布 | legacy 有keys | rich min/maxCurve | 缺口空/<2 / 渐变轨 | keys len min/中位/max | grad 两端点 | 模块关闭 | 开关未知 |
|---|---|---:|---|---:|---|---:|---|---:|---:|---:|
| Size over Lifetime · size<br>`sizeOL` | curve | 17569 (17530/39) | 1:17494 2:75 | 17569 | 74/17530 | 0 | 1/2/17 | — | 1 | 39 |
| Color over Lifetime · 色键 c<br>`colorOL.grad.c` | grad-c | 17569 (17530/39) | 1:17298 3:271 | 0 | 0/0 | 0 | — | 12905 | 0 | 39 |
| Color over Lifetime · 透明度键 a<br>`colorOL.grad.a` | grad-a | 17569 (17530/39) | 1:17298 3:271 | 0 | 0/0 | 0 | — | 2186 | 0 | 39 |
| Rotation over Lifetime · z（旧轨）<br>`rotOL` | curve | 17569 (17530/39) | 0:10503 1:765 2:31 3:6270 | 796 | 31/792 | 4 | 0/0/5 | — | 4 | 39 |
| Velocity over Lifetime · linearX<br>`velocityOL.x` | curve | 17530 (17530/0) | 0:11590 1:682 2:24 3:5234 | 706 | 24/706 | 0 | 0/0/6 | — | 0 | 0 |
| Velocity over Lifetime · linearY<br>`velocityOL.y` | curve | 17530 (17530/0) | 0:11590 1:682 2:24 3:5234 | 706 | 24/706 | 0 | 0/0/10 | — | 0 | 0 |
| Velocity over Lifetime · linearZ<br>`velocityOL.z` | curve | 17530 (17530/0) | 0:11590 1:682 2:24 3:5234 | 706 | 24/706 | 0 | 0/0/6 | — | 0 | 0 |
| Velocity over Lifetime · orbitalX<br>`velocityOL.orbitalX` | curve | 17530 (17530/0) | 0:14975 1:230 2:25 3:2300 | 255 | 25/255 | 0 | 0/0/3 | — | 0 | 0 |
| Velocity over Lifetime · orbitalY<br>`velocityOL.orbitalY` | curve | 17530 (17530/0) | 0:14975 1:230 2:25 3:2300 | 255 | 25/255 | 0 | 0/0/5 | — | 0 | 0 |
| Velocity over Lifetime · orbitalZ<br>`velocityOL.orbitalZ` | curve | 17530 (17530/0) | 0:14975 1:230 2:25 3:2300 | 255 | 25/255 | 0 | 0/0/3 | — | 0 | 0 |
| Velocity over Lifetime · orbitalOffsetX<br>`velocityOL.orbitalOffsetX` | curve | 17530 (17530/0) | 0:17497 3:33 | 0 | 0/0 | 0 | 0/0/0 | — | 0 | 0 |
| Velocity over Lifetime · orbitalOffsetY<br>`velocityOL.orbitalOffsetY` | curve | 17530 (17530/0) | 0:17497 3:33 | 0 | 0/0 | 0 | 0/0/0 | — | 0 | 0 |
| Velocity over Lifetime · orbitalOffsetZ<br>`velocityOL.orbitalOffsetZ` | curve | 17530 (17530/0) | 0:17497 3:33 | 0 | 0/0 | 0 | 0/0/0 | — | 0 | 0 |
| Velocity over Lifetime · radial<br>`velocityOL.radial` | curve | 17530 (17530/0) | 0:15360 1:178 2:33 3:1959 | 211 | 33/211 | 0 | 0/0/6 | — | 0 | 0 |
| Velocity over Lifetime · speedModifier<br>`velocityOL.speedModifier` | curve | 17530 (17530/0) | 0:10802 1:6717 3:11 | 6717 | 0/6717 | 0 | 0/0/6 | — | 0 | 0 |
| Force over Lifetime · x<br>`forceOL.x` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Force over Lifetime · y<br>`forceOL.y` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Force over Lifetime · z<br>`forceOL.z` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Emission · rateOverTime 曲线<br>`rateOverTime` | curve | 17530 (17530/0) | 0:17140 1:390 | 0 | 0/390 | 0 | — | — | 0 | 0 |
| Emission · rateOverDistance 曲线<br>`rateOverDistance` | curve | 17530 (17530/0) | 0:17523 1:2 3:5 | 0 | 0/2 | 0 | — | — | 0 | 0 |
| Emission · rate（constant 标量）<br>`rate` | scalar | 17569 (17530/39) | — | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Emission · rateOverTimeMultiplier<br>`rateMultiplier` | scalar | 17569 (17530/39) | — | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Main · startLifetime<br>`lifetime` | minmax | 17569 (17530/39) | 0:12846 1:44 3:4679 | 0 | 0/44 | 0 | — | — | 0 | 39 |
| Main · startSize<br>`size` | minmax | 17569 (17530/39) | 0:12210 1:143 2:11 3:5205 | 0 | 11/154 | 1 | — | — | 0 | 39 |
| Main · startSizeX<br>`sizeX` | minmax | 17569 (17530/39) | 0:12210 1:143 2:11 3:5205 | 0 | 11/154 | 1 | — | — | 0 | 39 |
| Main · startSizeY<br>`sizeY` | minmax | 17569 (17530/39) | 0:12210 1:143 2:11 3:5205 | 0 | 11/154 | 0 | — | — | 0 | 39 |
| Main · startSizeZ<br>`sizeZ` | minmax | 17569 (17530/39) | 0:12210 1:143 2:11 3:5205 | 0 | 11/154 | 0 | — | — | 0 | 39 |
| Main · startRotation<br>`startRotation` | minmax | 17569 (17530/39) | 0:8669 3:8900 | 0 | 0/0 | 0 | — | — | 0 | 39 |
| Main · startColor<br>`startColor` | minmax-gradient | 17569 (17530/39) | 0:16456 1:286 2:756 3:2 4:69 | 0 | 0/0 | 0 | — | 263 | 0 | 39 |
| Main · startSpeed（api 键名 speed）<br>`speed` | minmax | 17569 (17530/39) | 0:14703 1:1 3:2865 | 0 | 0/1 | 0 | — | — | 0 | 39 |
| Main · gravityModifier（constant 标量）<br>`gravity` | scalar | 17569 (17530/39) | — | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Noise 模块（对象）<br>`noise` | module-object | 17530 (17530/0) | — | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Texture Sheet Animation · frameOverTime<br>`textureSheetAnimation.frameOverTime` | curve | 17530 (17530/0) | 0:4397 1:9653 2:16 3:3464 | 0 | 16/9669 | 0 | — | — | 0 | 0 |
| Trails 模块（对象）<br>`trails` | module-object | 17530 (17530/0) | — | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Limit Velocity OL · limit<br>`limitVelocityOL.limit` | curve | 17530 (17530/0) | 0:17378 1:5 2:13 3:134 | 0 | 13/18 | 0 | — | — | 0 | 0 |
| Emission · bursts<br>`bursts` | burst | 17569 (17530/39) | empty:2064 burstCountMode0:15270 burstCountMode3:275 | 0 | 0/0 | 0 | — | — | 0 | 0 |

## 附表：rich schema 额外轨道

| 字段 (api 路径) | 类型 | 存在(rich/leg) | mode 分布 | legacy 有keys | rich min/maxCurve | 缺口空/<2 / 渐变轨 | keys len min/中位/max | grad 两端点 | 模块关闭 | 开关未知 |
|---|---|---:|---|---:|---|---:|---|---:|---:|---:|
| Main · gravityModifier 曲线<br>`gravityCurve` | minmax | 17530 (17530/0) | 0:17174 1:36 2:21 3:299 | 0 | 21/57 | 0 | — | — | 0 | 0 |
| Limit Velocity OL · drag<br>`limitVelocityOL.drag` | curve | 17530 (17530/0) | 0:16881 1:648 3:1 | 0 | 0/648 | 0 | — | — | 0 | 0 |
| Limit Velocity OL · limitX<br>`limitVelocityOL.limitX` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Limit Velocity OL · limitY<br>`limitVelocityOL.limitY` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Limit Velocity OL · limitZ<br>`limitVelocityOL.limitZ` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Trails · lifetime<br>`trails.lifetime` | curve | 17530 (17530/0) | 0:17454 1:31 3:45 | 0 | 0/31 | 0 | — | — | 0 | 0 |
| Trails · widthOverTrail<br>`trails.widthOverTrail` | curve | 17530 (17530/0) | 0:17411 1:100 3:19 | 0 | 0/100 | 0 | — | — | 0 | 0 |
| Trails · colorOverTrail（渐变）<br>`trails.colorOverTrail` | minmax-gradient | 17530 (17530/0) | 0:17214 1:302 2:13 3:1 | 0 | 0/0 | 0 | — | 27 | 0 | 0 |
| Trails · colorOverLifetime（渐变）<br>`trails.colorOverLifetime` | minmax-gradient | 17530 (17530/0) | 0:17424 1:106 | 0 | 0/0 | 0 | — | 19 | 0 | 0 |
| Noise · strength<br>`noise.strength` | curve | 17530 (17530/0) | 0:16542 1:658 2:2 3:328 | 0 | 2/660 | 0 | — | — | 0 | 0 |
| Noise · strengthX<br>`noise.strengthX` | curve | 17530 (17530/0) | 0:16542 1:658 2:2 3:328 | 0 | 2/660 | 0 | — | — | 0 | 0 |
| Noise · strengthY<br>`noise.strengthY` | curve | 17530 (17530/0) | 0:16542 1:658 2:2 3:328 | 0 | 2/660 | 0 | — | — | 0 | 0 |
| Noise · strengthZ<br>`noise.strengthZ` | curve | 17530 (17530/0) | 0:16542 1:658 2:2 3:328 | 0 | 2/660 | 0 | — | — | 0 | 0 |
| Noise · scrollSpeed<br>`noise.scrollSpeed` | curve | 17530 (17530/0) | 0:17495 1:35 | 0 | 0/35 | 0 | — | — | 0 | 0 |
| Noise · remap<br>`noise.remap` | curve | 17530 (17530/0) | 1:17530 | 0 | 0/17530 | 0 | — | — | 0 | 0 |
| Noise · positionAmount<br>`noise.positionAmount` | curve | 17530 (17530/0) | 0:16949 1:550 2:1 3:30 | 0 | 1/551 | 0 | — | — | 0 | 0 |
| Noise · rotationAmount<br>`noise.rotationAmount` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Noise · sizeAmount<br>`noise.sizeAmount` | curve | 17530 (17530/0) | 0:17530 | 0 | 0/0 | 0 | — | — | 0 | 0 |
| Rotation by Speed · x<br>`rotationBySpeed.x` | curve | 17530 (17530/0) | 0:17379 1:7 3:144 | 0 | 0/7 | 0 | — | — | 0 | 0 |
| Rotation by Speed · y<br>`rotationBySpeed.y` | curve | 17530 (17530/0) | 0:17379 1:7 3:144 | 0 | 0/7 | 0 | — | — | 0 | 0 |
| Rotation by Speed · z<br>`rotationBySpeed.z` | curve | 17530 (17530/0) | 0:17379 1:7 3:144 | 0 | 0/7 | 0 | — | — | 0 | 0 |
| Size by Speed · size<br>`sizeBySpeed.size` | curve | 17530 (17530/0) | 1:17530 | 0 | 0/17530 | 0 | — | — | 0 | 0 |
| Size by Speed · x<br>`sizeBySpeed.x` | curve | 17530 (17530/0) | 1:17530 | 0 | 0/17530 | 0 | — | — | 0 | 0 |
| Size by Speed · y<br>`sizeBySpeed.y` | curve | 17530 (17530/0) | 1:17530 | 0 | 0/17530 | 0 | — | — | 0 | 0 |
| Size by Speed · z<br>`sizeBySpeed.z` | curve | 17530 (17530/0) | 1:17530 | 0 | 0/17530 | 0 | — | — | 0 | 0 |
| Color by Speed · color（渐变）<br>`colorBySpeed.color` | minmax-gradient | 17530 (17530/0) | 1:17530 | 0 | 0/0 | 0 | — | 17530 | 0 | 0 |
| RotationOL · x（三轴）<br>`rotationOL.x` | curve | 17530 (17530/0) | 0:10509 1:761 2:31 3:6229 | 0 | 31/792 | 5 | — | — | 0 | 0 |
| RotationOL · y（三轴）<br>`rotationOL.y` | curve | 17530 (17530/0) | 0:10509 1:761 2:31 3:6229 | 0 | 31/792 | 0 | — | — | 0 | 0 |
| RotationOL · z（三轴）<br>`rotationOL.z` | curve | 17530 (17530/0) | 0:10482 1:761 2:31 3:6256 | 0 | 31/792 | 9 | — | — | 4 | 0 |
| SizeOL Axes · x<br>`sizeOLAxes.x` | curve | 17530 (17530/0) | 1:17456 2:74 | 0 | 74/17530 | 1 | — | — | 0 | 0 |
| SizeOL Axes · y<br>`sizeOLAxes.y` | curve | 17530 (17530/0) | 1:17456 2:74 | 0 | 74/17530 | 1 | — | — | 0 | 0 |
| SizeOL Axes · z<br>`sizeOLAxes.z` | curve | 17530 (17530/0) | 1:17456 2:74 | 0 | 74/17530 | 2 | — | — | 0 | 0 |
| Texture Sheet Animation · startFrame<br>`textureSheetAnimation.startFrame` | curve | 17530 (17530/0) | 0:12131 3:5399 | 0 | 0/0 | 0 | — | — | 0 | 0 |

## 清单① mode=1/2 但曲线轨空 / <2（真缺口）

> 口径说明：rotOL（legacy z 轨）与 rotationOL.z（rich 三轴 z 轨）读的是 Unity 同一条自转 z 曲线，同一 system 在两行各计一次，属同源重复槽位，去重后物理通道数更少。degenerate-zero 为 mult/constant=0 的恒零空曲线，Unity 侧本就无有效轨道，不计为导出丢失；curve-empty / curve-single-key 才是需对照 Unity 工程复核的疑似丢帧。

### ① mode=1/2 但所有曲线轨为空 / <2（必须修的导出/转换缺口）

- 全球数量：**24** 条；受影响 preset：**7** 个

Top 5 代表样例：

| file | system | field | mode | keys/端点 | schema | 原因 | moduleFlag |
|---|---|---|---|---:|---|---|---|
| 2_mana_cross_damage_area.json | Flare_Glint_Dark_Default | sizeOLAxes.y | 1 | 0 | rich | curve-single-key：退化单关键帧曲线（maxTrackLen=1） | — |
| 2_mana_cross_damage_area.json | Flare_Glint_Dark_Default | sizeOLAxes.z | 1 | 0 | rich | curve-single-key：退化单关键帧曲线（maxTrackLen=1） | — |
| 4_wind_quick_beam.json | Wind_floor_in_chunk_add_Soft | size | 1 | 0 | rich | curve-single-key：退化单关键帧曲线（maxTrackLen=1） | — |
| 4_wind_quick_beam.json | Wind_floor_in_chunk_add_Soft | sizeX | 1 | 0 | rich | curve-single-key：退化单关键帧曲线（maxTrackLen=1） | — |
| arpg_paladin_sword_shock.json | HolySkybeam | sizeOLAxes.z | 1 | 0 | rich | curve-single-key：退化单关键帧曲线（maxTrackLen=1） | — |

## 清单② grad 只有 2 个端点（疑似被压扁；含 Unity 原生两端点渐变，需人工对照）

> 口径说明：2 端点既可能是导出时中间 k 帧被压扁，也可能是 Unity 渐变本就只有起止两键；本清单只给候选规模，是否真丢帧需在 Unity 工程内对照 Gradient 面板。模块关闭残留的两端点已剔除，见残留表。

### ② grad 只有 2 个端点（疑似被压扁）

- 全球数量：**32930** 条；受影响 preset：**668** 个

Top 5 代表样例：

| file | system | field | mode | keys/端点 | schema | 原因 | moduleFlag |
|---|---|---|---|---:|---|---|---|
| 10_mana_character_fx.json | 10) Mana_Character_FX | colorBySpeed.color | — | 2 | rich | — | — |
| 10_mana_character_fx.json | DefaultHDParticleMaterial | colorBySpeed.color | — | 2 | rich | — | — |
| 10_mana_character_fx.json | Smoke_Disipation_Explode_FB_Alpha_Soft | colorOL.c | — | 2 | rich | — | true |
| 10_mana_character_fx.json | Smoke_Disipation_Explode_FB_Alpha_Soft | colorBySpeed.color | — | 2 | rich | — | — |
| 10_mana_character_fx.json | DefaultHDParticleMaterial | colorBySpeed.color | — | 2 | rich | — | — |

## 清单③ api 层完全没有该字段

- 全球数量：**0** 个字段。

| field | 标签 | api 路径 | 类型 | 缺失 system 数 |
|---|---|---|---|---:|


## 清单③b 仅 legacy 旧 build 缺失（rich 探针已反射这些字段；这 5 个 legacy 文件未被本次重 dump 覆盖）

- 全球数量：**53** 个字段；legacy 共 39 个 system 未覆盖。源码反射点见 A1；若这些 prefab 确有对应模块，重跑探针 dump 即可补齐。

| field | 标签 | api 路径 | 类型 | rich 存在 |
|---|---|---|---|---:|
| velocityOL.x | Velocity over Lifetime · linearX | `velocityOL.x` | curve | 17530 |
| velocityOL.y | Velocity over Lifetime · linearY | `velocityOL.y` | curve | 17530 |
| velocityOL.z | Velocity over Lifetime · linearZ | `velocityOL.z` | curve | 17530 |
| velocityOL.orbitalX | Velocity over Lifetime · orbitalX | `velocityOL.orbitalX` | curve | 17530 |
| velocityOL.orbitalY | Velocity over Lifetime · orbitalY | `velocityOL.orbitalY` | curve | 17530 |
| velocityOL.orbitalZ | Velocity over Lifetime · orbitalZ | `velocityOL.orbitalZ` | curve | 17530 |
| velocityOL.orbitalOffsetX | Velocity over Lifetime · orbitalOffsetX | `velocityOL.orbitalOffsetX` | curve | 17530 |
| velocityOL.orbitalOffsetY | Velocity over Lifetime · orbitalOffsetY | `velocityOL.orbitalOffsetY` | curve | 17530 |
| velocityOL.orbitalOffsetZ | Velocity over Lifetime · orbitalOffsetZ | `velocityOL.orbitalOffsetZ` | curve | 17530 |
| velocityOL.radial | Velocity over Lifetime · radial | `velocityOL.radial` | curve | 17530 |
| velocityOL.speedModifier | Velocity over Lifetime · speedModifier | `velocityOL.speedModifier` | curve | 17530 |
| forceOL.x | Force over Lifetime · x | `forceOL.x` | curve | 17530 |
| forceOL.y | Force over Lifetime · y | `forceOL.y` | curve | 17530 |
| forceOL.z | Force over Lifetime · z | `forceOL.z` | curve | 17530 |
| rateOverTime | Emission · rateOverTime 曲线 | `rateOverTime` | curve | 17530 |
| rateOverDistance | Emission · rateOverDistance 曲线 | `rateOverDistance` | curve | 17530 |
| noise | Noise 模块（对象） | `noise` | module-object | 17530 |
| textureSheetAnimation.frameOverTime | Texture Sheet Animation · frameOverTime | `textureSheetAnimation.frameOverTime` | curve | 17530 |
| trails | Trails 模块（对象） | `trails` | module-object | 17530 |
| limitVelocityOL.limit | Limit Velocity OL · limit | `limitVelocityOL.limit` | curve | 17530 |
| gravityCurve | Main · gravityModifier 曲线 | `gravityCurve` | minmax | 17530 |
| limitVelocityOL.drag | Limit Velocity OL · drag | `limitVelocityOL.drag` | curve | 17530 |
| limitVelocityOL.limitX | Limit Velocity OL · limitX | `limitVelocityOL.limitX` | curve | 17530 |
| limitVelocityOL.limitY | Limit Velocity OL · limitY | `limitVelocityOL.limitY` | curve | 17530 |
| limitVelocityOL.limitZ | Limit Velocity OL · limitZ | `limitVelocityOL.limitZ` | curve | 17530 |
| trails.lifetime | Trails · lifetime | `trails.lifetime` | curve | 17530 |
| trails.widthOverTrail | Trails · widthOverTrail | `trails.widthOverTrail` | curve | 17530 |
| trails.colorOverTrail | Trails · colorOverTrail（渐变） | `trails.colorOverTrail` | minmax-gradient | 17530 |
| trails.colorOverLifetime | Trails · colorOverLifetime（渐变） | `trails.colorOverLifetime` | minmax-gradient | 17530 |
| noise.strength | Noise · strength | `noise.strength` | curve | 17530 |
| noise.strengthX | Noise · strengthX | `noise.strengthX` | curve | 17530 |
| noise.strengthY | Noise · strengthY | `noise.strengthY` | curve | 17530 |
| noise.strengthZ | Noise · strengthZ | `noise.strengthZ` | curve | 17530 |
| noise.scrollSpeed | Noise · scrollSpeed | `noise.scrollSpeed` | curve | 17530 |
| noise.remap | Noise · remap | `noise.remap` | curve | 17530 |
| noise.positionAmount | Noise · positionAmount | `noise.positionAmount` | curve | 17530 |
| noise.rotationAmount | Noise · rotationAmount | `noise.rotationAmount` | curve | 17530 |
| noise.sizeAmount | Noise · sizeAmount | `noise.sizeAmount` | curve | 17530 |
| rotationBySpeed.x | Rotation by Speed · x | `rotationBySpeed.x` | curve | 17530 |
| rotationBySpeed.y | Rotation by Speed · y | `rotationBySpeed.y` | curve | 17530 |
| rotationBySpeed.z | Rotation by Speed · z | `rotationBySpeed.z` | curve | 17530 |
| sizeBySpeed.size | Size by Speed · size | `sizeBySpeed.size` | curve | 17530 |
| sizeBySpeed.x | Size by Speed · x | `sizeBySpeed.x` | curve | 17530 |
| sizeBySpeed.y | Size by Speed · y | `sizeBySpeed.y` | curve | 17530 |
| sizeBySpeed.z | Size by Speed · z | `sizeBySpeed.z` | curve | 17530 |
| colorBySpeed.color | Color by Speed · color（渐变） | `colorBySpeed.color` | minmax-gradient | 17530 |
| rotationOL.x | RotationOL · x（三轴） | `rotationOL.x` | curve | 17530 |
| rotationOL.y | RotationOL · y（三轴） | `rotationOL.y` | curve | 17530 |
| rotationOL.z | RotationOL · z（三轴） | `rotationOL.z` | curve | 17530 |
| sizeOLAxes.x | SizeOL Axes · x | `sizeOLAxes.x` | curve | 17530 |
| sizeOLAxes.y | SizeOL Axes · y | `sizeOLAxes.y` | curve | 17530 |
| sizeOLAxes.z | SizeOL Axes · z | `sizeOLAxes.z` | curve | 17530 |
| textureSheetAnimation.startFrame | Texture Sheet Animation · startFrame | `textureSheetAnimation.startFrame` | curve | 17530 |

## 附：MinMaxGradient 渐变轨缺失

### 附：渐变轨缺失（mode 1 无 grad / mode 3 无 gradientMin·Max；mode 2 TwoColors 常量不计）

- 全球数量：**0** 条；受影响 preset：**0** 个

## 合法剔除：模块关闭导致空 keys

- 全球数量：**9** 条；受影响 preset：**3** 个。

### 附：模块关闭但仍残留 keys/grad

- 全球数量：**39939** 条；受影响 preset：**664** 个（探针不按模块 enabled 抑制导出，关闭模块仍落端值/残留键）。

| file | system | field | keys/端点 | 备注 |
|---|---|---|---:|---|
| 10_mana_character_fx.json | 10) Mana_Character_FX | sizeOL | 2 | — |
| 10_mana_character_fx.json | 10) Mana_Character_FX | colorOL.c | 2 | — |
| 10_mana_character_fx.json | 10) Mana_Character_FX | colorOL.a | 2 | — |
| 10_mana_character_fx.json | 10) Mana_Character_FX | textureSheetAnimation.frameOverTime | 0 | — |
| 10_mana_character_fx.json | 10) Mana_Character_FX | noise.remap | 0 | — |

## 转换侧 / 探针侧代码审计（只读，file:line 证据）

### 三问三答

**Q1. keys 是在哪些分支下才写进 effects？是否只在模块 enabled 时写？**

落 effects 时不按模块 enabled 门控，按「字段存在 + keys 非空」门控；模块 enabled 门控发生在 bridge 消费侧。apply-api 只在 sizeOL.keys 非空时写 o.sizeOL（APPLY L273-279）；velocityOL 直拷（L270）；rotOL 不经 apply-api，由 tracks.mjs 在 keys 非空时写 overLife.rot（TRACKS L80-83）。bridge 侧 modOn() 才按 modules/moduleEnabled 开关门控（BRIDGE L648-653，挂行为见 L673/L682/L697/L728）。

**Q2. 是否存在重采样后覆盖/截断原始 keys（例如只留 17 点采样曲线 sizeCurve）？原始 k 帧是否还有地方保留？**

tracks.mjs 把 size 曲线 Hermite 重采样成 17 点写 o.sizeCurve.points（TRACKS L35 SAMPLES=17，L86-95），这是派生 LUT，不覆盖原始 keys；原始四元组 keys 保留在 o.overLife.size.keys（TRACKS L75）与 o.sizeOL.keys（APPLY L277）。旧 YAML 链路 unity-convert.mjs 另用 9 点采样（CONVERT L21 SAMPLES=9，L69-80），那条链路只留采样点、不留原始 keys。注意 bridge 尺寸曲线优先读 doc.sizeOL.keys，回退 doc.sizeCurve.points（BRIDGE L676-686），并不读 overLife.size.keys。rich schema 的 minCurve/maxCurve 未被 apply-api 读取（见 B10）。

**Q3. colorOL 的 grad.c/a 是否被当作 2 端点渐变直接消费？中间 k 帧是否有别处读取？**

apply-api 原样直拷 c/a 全量键（APPLY L395-397）；bridge gradientOf 全量读 cl.c / cl.a 进 Q.Gradient（BRIDGE L83-99），中间 k 帧有读取，但 RGB 键时间 k[3] 被丢弃、按键位 i/(n-1) 均分（BRIDGE L87-90）；alpha 用 k[1] 作时间（L96）。2 端点是 api 数据本身被压扁（清单②，条数见规模总结），不是转换层截断。rich 的 gradientMin/gradientMax 双轨未进 apply-api/effects。面板显示侧 colorLife.c 读 k[3]、a 读 k[1]（PANEL L531/L541）。

### A. 探针侧：旧 build 未重 dump + 源码残留局限

**A1 legacy 旧 build 缺整套嵌套模块（forceOL/limitVelocityOL/trails/TAS/noise 曲线/rateOverTime/rateOverDistance）** — 53 个字段仅 rich 存在；legacy 旧 build system 未覆盖（清单③b，条数见汇总）。当前源码已反射，重 dump 即可补齐

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:419-425`

```
  sb.Append(",\"forceOL\":{")
    .Append("\"enabled\":").Append(force.enabled ? "true" : "false")
    .Append(",\"space\":").Append((int)force.space)
    .Append(",\"randomized\":").Append(force.randomized ? "true" : "false")
    .Append(",\"x\":").Append(Range(force.x, ic))
    .Append(",\"y\":").Append(Range(force.y, ic))
    .Append(",\"z\":").Append(Range(force.z, ic))
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:543-544`

```
  sb.Append(",\"rateOverTime\":").Append(Range(em.rateOverTime, ic));
  sb.Append(",\"rateOverDistance\":").Append(Range(em.rateOverDistance, ic));
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:459-470`

```
  sb.Append(",\"textureSheetAnimation\":{")
    ...
    .Append(",\"frameOverTime\":").Append(Range(tas.frameOverTime, ic))
    .Append(",\"startFrame\":").Append(Range(tas.startFrame, ic))
```

**A2 源码层：Range() 始终追加 RichCurve(minCurve/maxCurve)；旧 build dump 未落这两条轨** — 本次快照 legacy 仅 5 文件 / 39 system；重 dump 后 RichCurve 缺口已基本消除，残留见清单①。下方为源码反射点证据，非当前存量计数。

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:933-935`

```
  static string Range(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)
      => "{\"mode\":" + (int)c.mode + ",\"min\":" + F(c.constantMin, ic) + ",\"max\":" + F(c.constantMax, ic)
         + RichCurve(c, ic) + "}";
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:940-949`

```
  static string RichCurve(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)
  {
    return ",\"modeName\":\"" + c.mode + "\""
      + ",\"curveMultiplier\":" + F(c.curveMultiplier, ic)
      + ",\"constant\":" + F(c.constant, ic)
      + ",\"constantMin\":" + F(c.constantMin, ic)
      + ",\"constantMax\":" + F(c.constantMax, ic)
      + ",\"minCurve\":" + CurveJson(c.curveMin, ic)
      + ",\"maxCurve\":" + CurveJson(c.curveMax, ic);
  }
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\VFXInspect.cs:294-298` — 对照证明 API 层 curve/curveMin/curveMax 可读；legacy dump 早于 RichCurve 版本。

```
  case ParticleSystemCurveMode.Curve:
      sb.Append(", \"curve\": ").Append(CURVE(c.curve));
      break;
  case ParticleSystemCurveMode.TwoCurves:
      sb.Append(", \"curveMin\": ").Append(CURVE(c.curveMin)).Append(", \"curveMax\": ").Append(CURVE(c.curveMax));
```

**A3 ModuleCurve 旧 keys 数组只读 c.curve；mode 2 次曲线只在 RichCurve minCurve/maxCurve** — mode 2 计数见主表「TwoCurves」列（本次快照 totalTwoCurveMin 见汇总）

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:1059-1067`

```
  static string ModuleCurve(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)
  {
      var curve = c.curve;
      var keys = new List<string>();
      if (curve != null && curve.length > 0)
      {
          foreach (var k in curve.keys)
              keys.Add("[" + F(k.time, ic) + "," + F(k.value, ic) + "," + F(k.inTangent, ic) + "," + F(k.outTangent, ic) + "]");
```

**A4 startColor/colorOL TwoGradients(mode 3) 第二组渐变：legacy 无 gradientMin/Max；另 mode 1 Gradient 无 grad 轨** — 见清单「附：渐变轨缺失」（mode 2 = TwoColors 常量双色，不计缺口）

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:976-985`

```
  static string MinMaxGrad(ParticleSystem.MinMaxGradient g, System.Globalization.CultureInfo ic)
  {
      var s = "{\"mode\":" + (int)g.mode + ...
      var gr = g.gradient;
      if (gr != null) s += ",\"grad\":{\"c\":" + Keys(gr.colorKeys, ic) + ",\"a\":" + AKeys(gr.alphaKeys, ic) + "}";
      s += RichGradient(g, ic);
      return s + "}";
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:993-995`

```
    + ",\"gradient\":" + GradientJson(g.gradient, ic)
    + ",\"gradientMin\":" + GradientJson(g.gradientMin, ic)
    + ",\"gradientMax\":" + GradientJson(g.gradientMax, ic);
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\VFXInspect.cs:339-340`

```
  case ParticleSystemGradientMode.TwoGradients:
      sb.Append(", \"gradientMin\": ").Append(GRADIENT(g.gradientMin)).Append(", \"gradientMax\": ").Append(GRADIENT(g.gradientMax));
```

**A5 源码残留局限（当前版本仍未修）**

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:411` — colorOverLife 字段名误用 main.startColor，不是 ColorOverLifetime。

```
  sb.Append(",\"colorOverLife\":").Append(Grad(main.startColor, ic, true));
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:414,530-532` — rotOL 旧轨只 z；x/y 在 rotationOL 单独字段。

```
  sb.Append(",\"rotOL\":").Append(ModuleCurve(rol.z, ic));
  ...
    .Append(",\"x\":").Append(Range(rol.x, ic))
    .Append(",\"y\":").Append(Range(rol.y, ic))
    .Append(",\"z\":").Append(Range(rol.z, ic))
```

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:551-552` — burst 仅 t/count/cycles；probability、interval、burst 列表上限未单独序列化。

```
  sb.Append("{\"t\":").Append(F(bst.time, ic)).Append(",\"count\":").Append(Range(bst.count, ic))
    .Append(",\"cycles\":").Append(bst.cycleCount.ToString(ic)).Append('}');
```

**A6 模块开关块由当前探针写入；未含该块的旧 dump 审计按开关 unknown 处理，不能判为模块关闭合法剔除**

- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs:357-366`

```
  sb.Append(",\"modules\":{")
    .Append("\"emission\":").Append(em.enabled ? "true" : "false")
    .Append("\"shape\":").Append(sh.enabled ? "true" : "false")
    .Append("\"colorOverLifetime\":").Append(col.enabled ? "true" : "false")
    .Append("\"sizeOverLifetime\":").Append(sol.enabled ? "true" : "false")
    .Append("\"rotationOverLifetime\":").Append(rol.enabled ? "true" : "false")
    .Append("\"velocityOverLifetime\":").Append(vel.enabled ? "true" : "false")
    .Append("\"noise\":").Append(noise.enabled ? "true" : "false")
    .Append("\"trails\":").Append(trails.enabled ? "true" : "false")
```


### B. 转换丢弃（api 有真值，落 effects / bridge 时丢）

**B1 sizeOL keys 空数组不写 effects（按 keys 非空门控，不按模块 enabled）**

- `tools/unity-apply-api.mjs:273-279`

```
  if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {
    o.sizeOL = {
      mode: Number(s.sizeOL.mode) || 1,
      mult: Number(s.sizeOL.mult) || 1,
      keys: s.sizeOL.keys.map((k) => k.map(Number))
    }
  }
```

**B2 rotOL 不经 apply-api；tracks 仅在 keys 非空时写 overLife.rot，空则 null**

- `tools/unity-tracks.mjs:80-83` — apply-api.mjs 全文无 rotOL 写入分支（grep 仅注释命中 L265）。

```
  const rot = s.rotOL && (s.rotOL.keys || []).length
    ? { mode: s.rotOL.mode ?? 0, mult: s.rotOL.mult ?? 1, keys: s.rotOL.keys.map(norm) }
    : null
  o.overLife = { size, color, rot }
```

**B3 lifetime/speed/delay 曲线不进 emission，twoVal 只取端值**

- `tools/unity-apply-api.mjs:308-311`

```
  const twoVal = (r) => (r && r.mode >= 2 ? [r.min, r.max] : [r ? r.max : 0, r ? r.max : 0])
  const [lmin, lmax] = twoVal(s.lifetime)
  o.emission.lifetimeMin = +(+Math.min(lmin, lmax) || 0).toFixed(4)
  o.emission.lifetimeMax = +(+Math.max(lmin, lmax) || 0).toFixed(4)
```

**B4 sizeCurve 17 点重采样覆盖派生 LUT；原始 keys 保留在 overLife.size.keys / sizeOL.keys**

- `tools/unity-tracks.mjs:35,86-95`

```
  const SAMPLES = 17
  ...
  if (size && size.mode === 1) {
    const keysT = size.keys.map((k) => [k[0], k[1], k[2], k[3]])
    const pts = []
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / (SAMPLES - 1)
      pts.push({ t: Number(t.toFixed(4)), v: Number((hermite(keysT, t) * size.mult).toFixed(5)) })
    }
    o.sizeCurve = { points: pts }
  }
```

- `tools/unity-convert.mjs:21,69-80` — 旧 YAML 链路 9 点采样只留 points，不留原始 keys。

```
  const SAMPLES = 9
  ...
  function curve(src, fallback, duration = 1) {
    const pts = pointsOf(src, duration)
    if (!pts) return { points: fallback.map(([t, v]) => ({ t, v })) }
    ...
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / (SAMPLES - 1)
      out.push({ t, v: sampleAt(pts, t) })
    }
    return { points: out }
  }
```

**B5 colorLife RGB 键时间 k[3] 在 bridge 被丢弃，按键位均分**

- `src/core/quarksBridge.ts:83-90`

```
  const cl = (doc as any).colorLife
  if (cl && Array.isArray(cl.c) && cl.c.length) {
    const color = cl.c
      .map((k: any[], i: number) => [
        new THREE.Vector3(Number(k[0]) || 0, Number(k[1]) || 0, Number(k[2]) || 0),
        cl.c.length === 1 ? 0 : i / (cl.c.length - 1)
```

**B6 rotOL 只接 mode===1；mode 2 次曲线 / mode 0/3 区间不挂自转行为**

- `src/core/quarksBridge.ts:693-701`

```
  const rotOL = (doc.overLife?.rot || null) as { mode?: number; mult?: number; keys?: number[][] } | null
  const rotKeys = Array.isArray(rotOL?.keys) ? rotOL.keys.filter(...) : []
  if (modOn('rotOL') && rotOL && Number(rotOL.mode) === 1 && rotKeys.length) {
    const mult = Number(rotOL.mult) || 1
    const pts = rotKeys.map((k) => ({ t: Number(k[0]) || 0, v: Number(k[1]) * mult }))
    behaviorList.push(new Q.RotationOverLife(new CurveFn(pts)))
  }
```

**B7 orbitalOffset 三通道 bridge 未接入速度合成**

- `src/core/quarksBridge.ts:708,733-735` — orbitalOffsetX/Y/Z 未取 velGen，未进入生成器列表与合成。

```
  // orbitalX/Y/Z + orbitalOffset 真值已导出，但绕轴旋转语义本轮未接，记为缺口，不编系数。
  ...
  const gOx = velGen(velOL.orbitalX)
  const gOy = velGen(velOL.orbitalY)
  const gOz = velGen(velOL.orbitalZ)
```

**B8 bursts 只取首个 burst 的常数 count；cycles/interval/probability/多 burst 不进模拟**

- `tools/unity-apply-api.mjs:318-323`

```
  const bursts = Array.isArray(s.bursts) ? s.bursts : []
  o.emission.burst = bursts.length > 0
  if (bursts.length) {
    const first = bursts.reduce((a, b) => (a.count.max >= b.count.max ? a : b))
    o.emission.burstCount = Math.round(first.count.max)
```

- `src/core/quarksBridge.ts:823-833`

```
  const bursts = emitOn && emit.burst && burstCount >= 1
    ? [{
        time: Number(emit.burstTime) || 0,
        count: new Q.ConstantValue(burstCount),
        cycle: 1,
        interval: Number(emit.burstInterval) || 0.1,
        probability: 1
      }]
    : []
```

**B9 overLife.color / overLife.size.keys 在 bridge 未被读取（仅面板留痕）**

- `src/core/quarksBridge.ts:676-686` — gradientOf 只读 doc.colorLife，不读 overLife.color；全 src/core grep 无 overLife.color 消费。

```
  const sizeOL = doc.sizeOL
  const sizeOLPts = Array.isArray(sizeOL?.keys) && sizeOL.keys.length ? ... : []
  if (modOn('sizeOL') && sizeOLPts.length) {
    behaviorList.push(new Q.SizeOverLife(new CurveFn(sizeOLPts)))
  } else if (modOn('sizeOL') && doc.sizeCurve?.points?.length) {
    behaviorList.push(new Q.SizeOverLife(new CurveFn(doc.sizeCurve.points)))
  }
```

**B10 rich minCurve/maxCurve/gradientMin/gradientMax 未进 apply-api 与 effects，双轨在转换边界被丢弃**

- `tools/unity-apply-api.mjs:273-277` — 只读 legacy keys 数组；minCurve/maxCurve（RichCurve）未拷贝。

```
  if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {
    o.sizeOL = { mode: ..., mult: ..., keys: s.sizeOL.keys.map((k) => k.map(Number)) }
  }
```

- `tools/unity-apply-api.mjs:395-397` — 只读 legacy grad.c/a；gradientMin/gradientMax 双轨未拷贝。

```
  if (s.colorOL && s.colorOL.grad && s.colorOL.grad.c && s.colorOL.grad.c.length) {
    o.colorLife = { c: s.colorOL.grad.c, a: s.colorOL.grad.a }
  }
```


### C. 渲染未消费（探针/effects 有字段，bridge 与渲染后端未挂行为）

**C1 ForceOL / LimitVelocityOL / Trails 无对应 behavior（rich api 已带数据，bridge 未挂）**

- `src/core/quarksBridge.ts:635-647` — behaviorList 中无 ForceOverLife / LimitVelocity / Trail 行为；src/core 全文 grep 无 forceOL/limitVelocityOL/trails 消费。

```
  const mod: any = doc.modules || {}
  const MOD_FIELD: Record<string, string> = {
    emission: 'emission', shape: 'shape',
    colorOL: 'colorOverLifetime', sizeOL: 'sizeOverLifetime',
    rotOL: 'rotationOverLifetime', velocityOL: 'velocityOverLifetime'
  }
```

**C2 Noise 行为只读 legacy doc.noise 自有字段，api noise 模块强度/频率曲线未接**

- `src/core/quarksBridge.ts:809-818`

```
  if (doc.noise?.enabled) {
    behaviorList.push(
      new Q.Noise(
        new Q.ConstantValue(Number(doc.noise.frequency) || 1),
        new Q.ConstantValue(Number(doc.noise.strength) || 0.5),
        new Q.ConstantValue(1),
        new Q.ConstantValue(0)
      )
    )
  }
```

**C3 贴图翻页只读 doc.render.flipbook；api textureSheetAnimation 未导入 effects**

- `src/core/quarksBridge.ts:835-841`

```
  const tiles = doc.render?.flipbook
  const uTile = tiles?.enabled ? Math.max(1, Math.round(tiles.cols || 1)) : 1
  const vTile = tiles?.enabled ? Math.max(1, Math.round(tiles.rows || 1)) : 1
  const tileRand = uTile > 1 || vTile > 1 ? new Q.IntervalValue(0, uTile * vTile - 1) : new Q.ConstantValue(0)
```

**C4 legacy particles.ts 后端只采样 sizeCurve/speedCurve/spinCurve/gradient/velOverLife LUT，api 原始 overLife 轨道不参与该后端**

- `src/core/particles.ts:740-754`

```
  const key = JSON.stringify([
    this.doc.sizeCurve, this.doc.speedCurve, this.doc.spinCurve,
    this.doc.gradient, this.doc.velOverLife
  ])
  if (key !== this.lutKey) {
    this.curveLUT = buildCurveLUT(this.doc.sizeCurve, 64)
    this.speedLUT = buildCurveLUT(this.doc.speedCurve, 64)
    this.spinLUT = buildCurveLUT(this.doc.spinCurve, 64)
    this.colorLUT = buildGradientLUT(this.doc.gradient, 64)
```


### D. 面板未显示（只读摘要，无曲线轨道编辑/对照）

**D1 overLife 区块仅 4 行文本摘要，无曲线编辑器**

- `src/components/ParticleInspector.vue:211-228`

```
  <Section v-if="p.overLife" title="Unity 轨道（只读）">
    <div class="row2"><span class="rl">尺寸曲线</span><span class="tb">{{ keysText(p.overLife.size?.keys) }}</span></div>
    <div class="row2"><span class="rl">颜色键</span><span class="tb">{{ colorText(p.overLife.color?.colorKeys) }}</span></div>
    <div class="row2"><span class="rl">透明度键</span><span class="tb">{{ alphaText(p.overLife.color?.alphaKeys) }}</span></div>
    <div class="row2"><span class="rl">自转曲线</span><span class="tb">{{ keysText(p.overLife.rot?.keys) || '区间随机 ' + rotRange(p.overLife.rot) }}</span></div>
```

**D2 sizeOL / colorOL / rotOL 为只读 k 帧表格，不可编辑**

- `src/components/ParticleInspector.vue:486-499`

```
  <div class="block-label">sizeOL 曲线（只读 · 来自 Unity）</div>
  <table v-if="sizeOLKeys.length" class="curve-table"> ... </table>
  <div v-else class="tb">常值（mult {{ sizeOL?.mult ?? 1 }}）</div>
```

- `src/components/ParticleInspector.vue:527-547`

```
  <div class="block-label">colorOL · c（RGB 轨道，只读）</div>
  <table v-if="colorLife?.c?.length" class="curve-table"> ... </table>
  <div class="block-label">colorOL · a（Alpha 轨道，只读）</div>
  <table v-if="colorLife?.a?.length" class="curve-table"> ... </table>
```

- `src/components/ParticleInspector.vue:570-583`

```
  <div class="block-label">rotOL（rad/s，只读）</div>
  <table v-if="rotOL?.keys?.length" class="curve-table"> ... </table>
  <div v-else class="tb">常值 / 区间随机（mult {{ rotOL?.mult ?? 1 }}）</div>
```

**D3 velocityOL 仅单行 curveText 摘要（"曲线 ×N"），无 k 帧表**

- `src/components/ParticleInspector.vue:611-615,915-920`

```
  <div v-for="row in velRows" :key="row.label" class="row2">
    <span class="rl">{{ row.label }}</span>
    <span class="tb">{{ row.text }}</span>
  </div>
  ...
  function curveText(ch: any): string {
    if (!ch) return '—'
    if (Array.isArray(ch.keys) && ch.keys.length) return `曲线 ×${ch.keys.length}`
    if (ch.mode === 2 || ch.mode === 3) return `随机 ${f3(ch.min)} ~ ${f3(ch.max)}`
    return `常值 ${f3(ch.max)}`
  }
```

**D4 rate 曲线面板明示 unsupported；lifetime 曲线无轨道展示**

- `src/components/ParticleInspector.vue:399-401`

```
  <div class="row2">
    <span class="rl">rate 曲线</span>
    <span class="tb">unsupported（探针未落盘 MinMaxCurve）</span>
  </div>
```

**D5 Modules 面板只列 5 个开关；noise/trails/forceOL/limitVel/TAS 开关与曲线分区未显示**

- `src/components/ParticleInspector.vue:713-738`

```
  <Section title="Modules" start-collapsed>
    ... Emission / ColorOL / SizeOL / RotOL / VelocityOL 五个 disabled checkbox
  </Section>
```


## effects 侧快照（只读计数）

| 派生字段 | effects 对象数 |
|---|---:|
| `sizeOL` | 17157 |
| `overLife` | 22432 |
| `overLife.size` | 22432 |
| `overLife.color` | 22432 |
| `overLife.rot` | 803 |
| `colorLife` | 17157 |
| `velocityOL` | 11 |
| `modules` | 11 |
| `sizeCurve` | 22547 |
| `gradient.stops` | 22547 |
| `bursts` | 6 |
