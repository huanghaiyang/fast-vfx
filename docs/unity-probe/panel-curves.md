# R11 面板关键帧轨道表（只读对照）验收报告

日期：2026-11-26 · 工程：`D:\sgames\fast-vfx` · HEAD：`53b7f51`（0 commit，staged 0）

## 1. 背景与范围

用户反馈「还是缺少关键帧轨道，这不合理」。本轮只做**显示层**：右侧属性面板为每个带曲线的 Unity 字段加只读 k 帧轨道表，数据全部从 `particleDoc.objects[i].tracks` 读取；不改 effects、不改 converter、不改渲染/模拟代码。

- 轨道契约类型复用 `src/core/types.ts` 中数据线已落盘的 `CurveTrack` / `CurveTrackSource`（未另起并行类型）。
- 现有「Unity 轨道（只读）」分组原样保留，不重复堆叠；新表内嵌在各 Unity 属性分组内，另加一个汇总组「曲线轨道（全部）」。
- 面板全部只读：不允许改 k 帧，不回写 doc。

## 2. 分组 → track key 映射表

`TRACK_GROUPS` 配置在 `ParticleInspector.vue`，key 名与冻结契约一致。

| 面板分组 | 内嵌轨道 key |
| --- | --- |
| Size | `sizeOL`、`sizeOLAxes.x`、`sizeOLAxes.y`、`sizeOLAxes.z`、`startSize`、`startSize.x`、`startSize.y`、`startSize.z` |
| Color | `colorOL`、`startColor` |
| Rotation | `rotOL`、`rotationOL.x`、`rotationOL.y`、`rotationOL.z`、`startRotation`、`startRotation.x`、`startRotation.y`、`startRotation.z` |
| Velocity | `velocityOL.x`、`velocityOL.y`、`velocityOL.z`、`velocityOL.orbitalX`、`velocityOL.orbitalY`、`velocityOL.orbitalZ`、`velocityOL.orbitalOffsetX`、`velocityOL.orbitalOffsetY`、`velocityOL.orbitalOffsetZ`、`velocityOL.radial`、`velocityOL.speedModifier`、`forceOL.x`、`forceOL.y`、`forceOL.z`、`limitVelocityOL`、`limitVelocityOL.drag`、`limitVelocityOL.limitX`、`limitVelocityOL.limitY`、`limitVelocityOL.limitZ` |
| Emission | `rate`、`rateMultiplier`、`rateOverTime`、`rateOverDistance`、`lifetime`、`startSpeed`、`gravity`、`gravityCurve` |
| Renderer / Textures | `tas.frameOverTime`、`tas.startFrame`、`trails.widthOverTrail`、`trails.colorOverTrail`、`trails.colorOverLifetime`、`trails.lifetime` |
| Shape | 不挂轨道（按需求） |
| 汇总组「曲线轨道（全部）」 | 当前对象 `tracks` 全集，按 `module` 分组；含上表未内嵌的 `noise.*`、`colorBySpeed`、`sizeBySpeed`、`rotationBySpeed.*`、`trails.*` 等 |

> 主预设每层共 70 条轨道；内嵌分组渲染 51 条，其余 19 条（bySpeed / noise / 纯 Start 字段等）只出现在汇总组，便于核对漏字段。

### 2.1 表格形态

- **minmax 曲线轨**：表头固定 `t | v | inT | outT | inW | outW`。
  - 单轨（Curve / 单侧 min=0 max=2）：一张 kf 表。
  - TwoCurves：`min 轨` 与 `max 轨` **上下两行分组**（窄面板内并排会被 322px 宽度裁切，故改纵向堆叠），两条轨同时可见。
- **gradient 轨**：颜色段 `t | R | G | B | A`（带色块 swatch），Alpha 段单独 `t | a`；TwoGradients 同样纵向堆叠 min / max 两组。
- **constant / random**：显示 `常值 x.xxxx` 或 `随机区间 lo ~ hi`。
- 数值：`v` 等 4 位有效（`0.4514` / `2.000`），`t` 保留 3 位（`0.000` / `1.000`）；等宽字体，数字右对齐；`.table-scroll` 横向滚动，不撑破面板宽度。

### 2.2 轨道头徽标

每条轨道一行头部：`label` + mode 徽标 + `api: <api 键名>` + 来源徽标。

| source | 徽标文案 / 配色 |
| --- | --- |
| `api` | 灰底 `api` |
| `derived` | 灰底「派生」 |
| `export-missing` | 红字「导出缺失（api keys 空）」 |

## 3. 三态严格区分

| 状态 | 判定 | 表现 |
| --- | --- | --- |
| ① 模块关闭 | `enabled === false` | 整表 `.dimmed` 灰显，徽标「Unity 侧模块关闭」；**不再**显示导出缺失红字 |
| ② 导出缺失 | `source === 'export-missing'`（且未关闭） | 红色来源徽标 + 红字「导出缺失（api keys 空）」；无 k 帧 / 无渐变键时显示占位行 |
| ③ 旧数据无 tracks | 对象上完全没有 `tracks` 字段 | 灰字「旧数据无 tracks（待重生成）」，**回退显示现有旧摘要**（`sizeOL.keys` / `colorOL.grad` / `rotOL` 等），不留白 |

补充：`tracks` 数组存在但某 key 未命中时，内嵌分组不渲染该块；全集仍在汇总组列出。

## 4. 11 层统计（character_speed_buff_loop，端口 5275）

统计口径：展开全部分组后 DOM 计数；`blocks` = 内嵌轨道块数，`off` = 模块关闭灰显条数，`missing` = 导出缺失红字条数，`kf` = kf 曲线表数，`grad` = 渐变表数，`rows` = 汇总组轨道行数，`errs` = 未捕获 JS 异常 / 非 THREE. 的 console.error 数。

| 层 | 对象名 | blocks | off | missing | kf | grad | rows | errs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 51 | 16 | 0 | 6 | 2 | 70 | 0 |
| 1 | 1) Character Speed Buff Loop | 51 | 38 | 0 | 5 | 2 | 70 | 0 |
| 2 | Radial_Flare2_add | 51 | 14 | 0 | 5 | 2 | 70 | 0 |
| 3 | DefaultHDParticleMaterial | 51 | 38 | 0 | 5 | 2 | 70 | 0 |
| 4 | Wind_Blade_Pickbook_Add | 51 | 23 | 0 | 4 | 2 | 70 | 0 |
| 5 | DefaultHDParticleMaterial | 51 | 38 | 0 | 5 | 2 | 70 | 0 |
| 6 | 1 | 51 | 38 | 0 | 5 | 2 | 70 | 0 |
| 7 | CS_Trail_Wind_soft | 51 | 18 | 0 | 6 | 2 | 70 | 0 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 51 | 33 | 0 | 4 | 2 | 70 | 0 |
| 9 | FuzzAlpha | 51 | 34 | 0 | 5 | 2 | 70 | 0 |
| 10 | FuzzAlpha_Soft | 51 | 34 | 0 | 5 | 2 | 70 | 0 |

汇总组徽标：`70 条轨道 / 0 条缺失`。11 层运行时异常合计 **0**。

### 4.1 其他预设抽样

| 预设 | blocks | off | missing | kf | grad | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| `simple_flames` | 51 | 27 | 0 | 5 | 2 | 常规曲线 + 渐变 |
| `arpg_arcane_spiral_explosion` | 51 | 12 | 0 | 19 | 6 | TwoCurves 6 对（min/max 双轨堆叠） |
| `arpg_arcane_charged_slam` | 51 | 29 | 0 | 10 | 2 | TwoGradients 1 对（min/max 渐变堆叠） |
| `water_slash`（缺失态抽样） | 51 | 0 | 37 | 1 | 2 | 37 条 `export-missing` 红字 + 37 条缺失说明，0 异常 |
| 旧数据模拟（删除对象 `tracks`） | 0 | 0 | 0 | 0 | 0 | 7 条 legacy 灰字（6 内嵌分组 + 汇总组），旧摘要回退，0 异常 |

## 5. 截图清单（`docs/**/*.png`，gitignore 内，未 git add）

主预设 11 层逐层展开：

- `cmp-csb-r11-curves-0-Smoke_loop_flipbook_thingy_Clean_alpha_s.png`
- `cmp-csb-r11-curves-1-1_Character_Speed_Buff_Loop.png`
- `cmp-csb-r11-curves-2-Radial_Flare2_add.png`
- `cmp-csb-r11-curves-3-DefaultHDParticleMaterial.png`
- `cmp-csb-r11-curves-4-Wind_Blade_Pickbook_Add.png`
- `cmp-csb-r11-curves-5-DefaultHDParticleMaterial.png`
- `cmp-csb-r11-curves-6-1.png`
- `cmp-csb-r11-curves-7-CS_Trail_Wind_soft.png`
- `cmp-csb-r11-curves-8-Desat_Ice_Shockwave_wide_add_Soft_1.png`
- `cmp-csb-r11-curves-9-FuzzAlpha.png`
- `cmp-csb-r11-curves-10-FuzzAlpha_Soft.png`
- `cmp-csb-r11-curves-full.png`（全展开总览）

其他预设：

- `cmp-r11-curves-simple_flames.png`
- `cmp-r11-curves-spiral.png`（TwoCurves 双轨）
- `cmp-r11-curves-charged_slam.png`（TwoGradients 双渐变）
- `cmp-r11-curves-missing-water_slash.png`（导出缺失红字态，补充证据）

机器可读统计：`docs/unity-probe/r11-panel-stats.json`。

## 6. 构建 / 类型 / 模拟确定性复验

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `vue-tsc --noEmit` | 通过，0 错误 |
| 生产构建 | `npm run build` | 通过（219 modules，gzip 387.24 kB） |
| Seed 确定性 | `node tools/qa-seed-frames.mjs 1234 1024` | 8 帧两独立进程：**MAE 0.00000 / maxDiff 0 / diffPx 0**（UI 不影响模拟） |

> 注：160² 小画布下存在读回噪声（maxDiff 3），与本轮改动无关；1024² 口径与历史轮次一致，结果为全 0。

## 7. 本轮改动文件

- `src/components/ParticleInspector.vue`：分组内嵌轨道块配置、legacy 灰字、汇总组「曲线轨道（全部）」（默认折叠、标题右侧 `N 条轨道 / M 条缺失`）。
- `src/components/ui/TrackBlock.vue`：新增只读展示子组件（轨道头徽标 / kf 表 / 渐变表 / 常值区间 / 三态样式），无数据流与模拟逻辑。
- `src/core/types.ts`：复用数据线既有 `CurveTrack` 契约类型；本轮未新增并行 schema。
- QA 辅助脚本（`tools/`，不动 `unity-apply-api.mjs`）：`qa-panel-r11.mjs`（11 层 + 3 预设采集统计）、`qa-r11-states.mjs`（三态 / 双轨验证）。

## 8. 约束遵守

- 未改 `public/unity-presets/effects/*`；未改 `tools/unity-apply-api.mjs`；未改渲染 / 模拟代码。
- 未引入新 UI 库；样式沿用既有 `api-line` / `row2` / `tb` / `dimmed` / 深色面板配色；表格 `overflow-x:auto` + 等宽字体 + 数字右对齐。
- 全程 0 commit：HEAD 保持 `53b7f51`，staged 0；`docs/**/*.png` 在 gitignore 内，未纳入暂存。
- 旧 effects 无 `tracks` 字段时回退旧摘要，不自行造 k 帧；临时 fixture 仅在浏览器内构造注入，未落盘 effects。

---

## 9. R11b 显示修正（第二轮，数据线全量落地后复验）

数据口径：真实 `tracks` 已全量落盘 effects（667 preset / 17,157 对象 / 1,200,990 条轨道），面板只从 `particleDoc.objects[i].tracks` 读；本轮仅改显示层，未改 effects / apply-api / 渲染模拟。

### 9.1 实测缺陷与改前 / 改后

| # | 缺陷（截图 `cmp-csb-r11-curves-2-Radial_Flare2_add.png`） | 改前 | 改后 |
| --- | --- | --- | --- |
| 1 | **Start Color 常色块显示「模态: --」**。真实 `startColor`：`kind:"constant", mode:"Color"`，`constants.constant=[r,g,b,a]`、`constantMin/constantMax` 同为 RGBA 数组；旧逻辑把数组值走标量格式化，落到 `—`。 | 颜色常值无任何 RGBA 数值 / 色块，mode 位置显示 `--`。 | 识别 RGBA 数组型常量：渲染 `min → max` 颜色表（色块 swatch + R / G / B / A 四列，A 单独一列）；mode 徽标直接显示 `modeName`（Color / RandomColor / TwoColors / Gradient / TwoGradients / RandomTwoGradients）；仅当 api 真无字段时才写 `--`。Radial 层实测：min `0,0,0,0` → max `0.4013,0.5422,0.6698,1.000`。 |
| 2 | **Constant / 随机常值规则错误**。`velocityOL.radial` 真实形态 `mode:"Constant", kind:"constant", constant:5, constantMin:0, constantMax:5`，旧逻辑见到 min/max 就主显区间，写成「常值 0.000 ~ 5.000」。 | 单值常量被误当随机区间主显。 | mode=`Constant`：主显 `常值 <constant>`；仅当 `constantMin !== constantMax` 时用小字附注 `区间 <min> ~ <max>`。mode=`TwoConstants` / `RandomTwoConstants`（或 kind=`random`）才以「随机区间 min ~ max」为主。Radial 层实测：`常值 5.000` + 小字 `区间 0.000 ~ 5.000`。 |
| 3 | **新旧摘要重复堆叠**。Color 组旧「colorOL · c / a（RGB / Alpha 轨道，只读）」两行表与新「Color over Lifetime」渐变表同屏并列；Rotation 组 `rotOL（rad/s）` 摘要与「Rotation over Lifetime Z」并列；Velocity 组旧 `velRows` 摘要与新轨道块并列；顶部另有旧「Unity 轨道（只读）」Section（尺寸曲线 / 颜色键 / 透明度键 / 自转曲线）与新 Size / Color / Rotation 块重复。 | 有 tracks 时新旧两套摘要同屏。 | 有 `tracks` 的对象：旧摘要全部隐藏，只显示 tracks 表；旧摘要仅在 `tracks` 缺失（legacy 回退）时出现。被包进 `v-if="legacy"` 的旧摘要面：Size 的 `sizeOL` kf 表、Color 的 `colorOL` c/a 两表、Rotation 的 `rotOL` 摘要、Velocity 的 `velRows` 行、顶部「Unity 轨道（只读）」Section。删除对象 `tracks` 模拟 legacy 后，旧摘要与 7 条 legacy 灰字正常回退，0 异常。 |
| 4 | **标签截断**。`Velocity OL · orbitalOffsetX/Y/Z` 在窄面板内被裁成 `orbitalOffset`，三轴不可区分。 | label 不换行，后缀轴名被裁。 | `.tb-label` 允许换行 + `overflow-wrap: anywhere`，完整 label 保留；实测 `orbitalOffsetX` / `orbitalOffsetY` / `orbitalOffsetZ` 三行完整可辨。 |

### 9.2 顺手核对项

- **`inW` / `outW` 覆盖**：全量 effects 扫描 390,160 个曲线 k 帧，`inW` / `outW` 缺失 **0**（`inT` / `outT` 同样 0 缺失）；权重非 0 的帧正常显示到 4 位有效，例如 `outW 0.3333`（真实值 `0.333333`），`0` 权重显示 `0.000`。
- **TwoCurves 双轨**：`arpg_arcane_spiral_explosion` 抽样层 `Trails_ToCenter_Dark` 实测 **6 对** TwoCurves（`pairs=6` / `pairCols=12`），min 轨 / max 轨上下堆叠，两条轨 kf 表均完整可见。
- **汇总组计数**：主预设 11 层徽标均为 **`70 条轨道 / 0 条缺失`**。

### 9.3 R11b 复验统计（端口 5275，全展开 DOM 计数）

主预设 `character_speed_buff_loop`（11 层，真实 tracks）：

| 层 | 对象名 | tracks | blocks | off | 缺失红字 | TwoCurves 对 | kf 行 | 颜色常色块 | 旧摘要可见 | 徽标 | errs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 70 | 51 | 16 | 0 | 0 | 12 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 1 | 1) Character Speed Buff Loop | 70 | 51 | 38 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 2 | Radial_Flare2_add | 70 | 51 | 14 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 3 | DefaultHDParticleMaterial | 70 | 51 | 38 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 4 | Wind_Blade_Pickbook_Add | 70 | 51 | 23 | 0 | 0 | 8 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 5 | DefaultHDParticleMaterial | 70 | 51 | 38 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 6 | 1 | 70 | 51 | 38 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 7 | CS_Trail_Wind_soft | 70 | 51 | 18 | 0 | 0 | 12 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 70 | 51 | 33 | 0 | 0 | 11 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 9 | FuzzAlpha | 70 | 51 | 34 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |
| 10 | FuzzAlpha_Soft | 70 | 51 | 34 | 0 | 0 | 10 | 3 | 否 | 70 条轨道 / 0 条缺失 | 0 |

其他预设抽样：

| 预设 | 对象 | tracks | 缺失（数据级 / 内嵌红字） | TwoCurves 对 | 备注 | errs |
| --- | --- | --- | --- | --- | --- | --- |
| `simple_flames` | Fire_Flames_v2_add_soft | 70 | 0 / 0 | 0 | 常规曲线 + 渐变，0 缺失 | 0 |
| `arpg_arcane_spiral_explosion` | Trails_ToCenter_Dark | 70 | 0 / 0 | 6 | 12 条双轨 kf 表完整可见 | 0 |
| `arpg_arcane_charged_slam` | Fire_Spawn_small_add_soft | 70 | 0 / 0 | 0 | TwoGradients 1 对（min/max 渐变堆叠） | 0 |
| `water_slash` | Water_Slash | 70 | 56 / 37 | 0 | 37 条 `export-missing` 内嵌红字 + 37 条缺失说明保留（legacy 真缺失）；其余 19 条仅在汇总组列出 | 0 |

### 9.4 R11b 构建 / 类型 / 确定性复验

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `vue-tsc --noEmit` | 通过，exit 0 |
| 生产构建 | `npm run build` | 通过（219 modules，gzip 约 387.6 kB） |
| Seed 确定性 | `node tools/qa-seed-frames.mjs 1234 1024` | 8 帧两独立进程：**MAE 0.00000 / maxDiff 0 / diffPx 0** |

### 9.5 R11b 改动文件

- `src/components/ui/TrackBlock.vue`：RGBA 数组型颜色常值表（min→max，R/G/B/A 分列）；mode 感知的标量常值规则（Constant 主显 constant、区间小字附注；TwoConstants/Random 主显随机区间）；label 换行样式；新增 `.tb.sub` / `.color-const` 样式。
- `src/components/ParticleInspector.vue`：5 处旧摘要面包进 `v-if="legacy"`（有 tracks 时隐藏，legacy 时回退）；未改分组 key 配置与汇总组逻辑。
- QA 脚本：`tools/qa-panel-r11.mjs` 扩展统计（双轨对 / kf 行 / 颜色常色块 / 旧摘要可见性 / 徽标文案），补 `water_slash` 抽样；`tools/qa-r11-states.mjs` 三态 / 双轨复验沿用。
- `src/core/types.ts`：本轮未改（既有 `constants.constant / constantMin / constantMax` 已允许 `number | number[] | null`）。

---

## 10. R12 新分组（第三轮：Force / Limit Velocity / Texture Sheet Animation / Trails）

数据口径：主预设 `character_speed_buff_loop` 真实 `tracks` 89 条/对象（R11b 为 70，本轮数据线补全 Force / Limit / TAS / Trails 四组）。本轮仅改面板显示层；未改 effects、`apply-api`、渲染与模拟代码。

### 10.1 新增分组与 track key 契约

| 分组（面板标题） | module 名 | track keys | 形态 / 标注 |
| --- | --- | --- | --- |
| **Force**（Velocity 之后） | `forceOverLifetime` | `forceOL.space`、`forceOL.randomized`、`forceOL.x`、`forceOL.y`、`forceOL.z` | `space` 常量 0=Local / 1=World（`0.000 (Local)`）；`randomized` 布尔；三轴曲线走 kf 表（`t/v/inT/outT/inW/outW`） |
| **Limit Velocity** | `limitVelocityOverLifetime` | `limitVelocityOL.dampen`、`limitVelocityOL.separateAxes`、`limitVelocityOL.limitX/Y/Z`、`limitVelocityOL.drag`、`limitVelocityOL.multiplyDragByParticleSize`、`limitVelocityOL.multiplyDragByParticleVelocity`、`limitVelocityOL`（峰值上限） | `dampen` 标注「每秒速度衰减系数」；布尔/标量常值；曲线字段给 kf 表，常值主显 `constant` |
| **Texture Sheet Animation** | `textureSheetAnimation` | `tas.frameOverTime`、`tas.cycleCount`、`tas.rowMode`、`tas.rowIndex`、`tas.numTilesX`、`tas.numTilesY`、`tas.fps`、`tas.speedRange`、`tas.startFrame` | `frameOverTime` 标注「帧索引：按生命周期进度映射到序列帧编号」；`cycleCount` 标注「循环次数」；`rowMode` 枚举 Random / Index / None（字符串常值带引号）；`speedRange` 长度 2 数组按 `[min, max]` 显示 |
| **Trails** | `trails` | `trails.lifetime`、`trails.widthOverTrail`、`trails.colorOverTrail`、`trails.colorOverLifetime` | 原始块 14 个标量/枚举字段逐行 `api: trails.<字段>`；4 条曲线/渐变轨走 kf / 渐变表 |

Trails 原始块字段（`objects[i].trails`，顺序与面板行一致）：`enabled`、`mode`、`ratio`、`ribbonCount`、`minVertexDistance`、`textureMode`、`textureScale:[x,y]`、`worldSpace`、`dieWithParticles`、`sizeAffectsWidth`、`sizeAffectsLifetime`、`inheritParticleColor`、`attachRibbonsToTransform`、`generateLightingData`。

### 10.2 复验统计（端口 5275，全展开 DOM 计数；`docs/unity-probe/r12-panel-stats.json`）

主预设 `character_speed_buff_loop`（11 层，真实 tracks）：

| 层 | 对象名 | tracks | blocks | Force | Limit | TAS | Trails 轨 | trails 原始行 | 待落地灰字 | 关闭灰显块 | 缺失红字 | 徽标 | errs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 22 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 1 | 1) Character Speed Buff Loop | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 51 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 2 | Radial_Flare2_add | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 27 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 3 | DefaultHDParticleMaterial | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 51 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 4 | Wind_Blade_Pickbook_Add | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 29 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 5 | DefaultHDParticleMaterial | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 51 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 6 | 1 | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 51 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 7 | CS_Trail_Wind_soft | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 31 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 46 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 9 | FuzzAlpha | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 47 | 0 | 89 条轨道 / 0 条缺失 | 0 |
| 10 | FuzzAlpha_Soft | 89 | 64 | 5 | 9 | 9 | 4 | 14 | 否 | 47 | 0 | 89 条轨道 / 0 条缺失 | 0 |

抽样预设：

| 预设 | 选中对象 | tracks | blocks | Force / Limit / TAS / Trails 轨 | trails 原始行 | kf 表 / 行 | 渐变表 | 颜色常色块 | 缺失红字 | errs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `simple_flames` | Fire_Flames_v2_add_soft | 89 | 64 | 5 / 9 / 9 / 4 | 14 | 5 / 11 | 5 | 3 | 0 | 0 |
| `arpg_arcane_radial_projectiles`（trails 开启） | Trail_Distorted | 89 | 64 | 5 / 9 / 9 / 4 | 14 | 7 / 17 | 7 | 1 | 0 | 0 |

### 10.3 显示规则与边界

- **模块关闭灰显**：`modules.<module> === false` 时分组标题右侧挂「Unity 侧关闭」徽标，分组内容包 `.dimmed`；组内每条 `track.enabled === false` 的轨道块挂「Unity 侧模块关闭」徽标。主预设 Force / Limit / Trails 三组在多数层为关闭态，灰显计数见上表「关闭灰显块」列。
- **trails 原始块缺失**：`objects[i].trails` 未落地时 Trails 组显示灰字「trails 原始块待数据落地（不造假值）」，不补默认数值；本轮数据线已落盘，主预设与两个抽样均 `pending=false`、14 行真值齐全。
- **trails 字段行布局（R12b 修正）**：旧 `.row2` 固定 86px 标签列 + 标签 `nowrap`，长标签（`Min Vertex Distance`、`Size Affects Width`、`Inherit Particle Color`、`Attach Ribbons To Transform` 等）与值重叠吞字。trails 原始字段行改用 `.trail-row` flex 布局：标签 `flex: 1 1 auto` 允许换行（`overflow-wrap: anywhere`），值列 `flex: 0 0 auto` + `margin-left: 8px`、右对齐；布尔值由 `true/false` 改为中文「开 / 关」（开挂强调色、关挂暗色），避免 `Widthrue` 类吞字。`api: trails.<字段>` 仍为独立一行小字，不参与行内挤压。QA 断言：14 行中 `scrollWidth > clientWidth + 1` 的行数为 **0**（`trailOverflow=0`），11 层与两个抽样均通过。
- **只读 / 折叠 / 样式沿用**：新分组与既有分组同套 `Section`（默认折叠）、`api-line` 键名标注、`track-block` 三态样式；kf 表列 `t / v / inT / outT / inW / outW`，权重显示到 4 位有效（实测 `inW 0.3333`、`outW 0.1420`）。
- **汇总组分组**：「曲线轨道（全部）」按 `track.module` 自然归集，`forceOverLifetime / limitVelocityOverLifetime / textureSheetAnimation / trails` 各自成组；11 层徽标均为 `89 条轨道 / 0 条缺失`。
- **legacy 真缺失保留**：`source === 'export-missing'` 的轨道仍渲染红色「导出缺失（api keys 空）」说明行；`water_slash` 的 legacy 真缺失红字路径未改（R11b 口径保留）。

### 10.4 构建 / 类型 / 确定性复验

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `vue-tsc --noEmit` | 通过，exit 0 |
| 生产构建 | `npm run build` | 通过（220 modules；css 35.90 kB / js 1,427.56 kB） |
| Seed 粒子状态 | `node tools/qa-seed-state.mjs 1234` | 8 帧 × 11 系统：**system-frame diffs = 0**（数量 / 位置 / 速度 / 颜色 / 尺寸 / 旋转 / tile / 年龄哈希逐帧一致） |
| Seed 像素帧 | `node tools/qa-seed-frames.mjs 1234 1024` | 1024² 8 帧双进程：MAE 0.00000（末帧 0.00001）；残留读回噪声 ≤83 px/帧，与本轮面板改动无关；采集侧一次 GL 抖动（diffPx 52 万级）未复现 |

### 10.5 R12 改动文件

- `src/components/ParticleInspector.vue`：新增 Force / Limit Velocity / Texture Sheet Animation / Trails 四个 `Section`；`TRACK_GROUPS` 补四组 key 映射；`TRACK_NOTES` 标注映射；`dimForce / dimLimit / dimTas / dimTrails` 关闭态计算；`trailsRaw` 计算属性、`TRAIL_FIELDS` 14 行契约与 `trailFieldText` 格式化；Renderer 组不再挂 TAS / Trails 轨道（迁出避免重复）；R12b 补 `.trail-row` flex 行布局与布尔「开 / 关」样式。
- `src/components/ui/TrackBlock.vue`：新增 `extraNote` 可选 prop；`constText` 通用格式化（布尔 / 字符串带引号 / 非 RGBA 数组 / 数值 4 位）；`scalarView` 兼容布尔 / 字符串 / 长度 2 数组；`forceOL.space` 特判 Local / World 映射；非 RGBA 数组不再误入颜色常色块。
- `src/core/types.ts`：`constants.constant / constantMin / constantMax` 联合类型补 `string`；复用既有 `ParticleTrailsConfig`（14 标量/枚举字段 + 4 条 trackKey 指针），未重复声明 trails 字段。
- QA 脚本：`tools/qa-panel-r12.mjs`（11 层 + 两抽样采集块数 / 缺失 / 灰显 / 双轨 / kf 行 / 异常计数，统计落 `docs/unity-probe/r12-panel-stats.json`）。
- 约束：未改 `public/unity-presets/effects/*`、`tools/unity-apply-api.mjs`、渲染 / 模拟 / quarksBridge 代码；全程 0 commit，HEAD 保持 `53b7f51`，staged 0；`docs/**/*.png` 在 gitignore 内，未纳入暂存。
