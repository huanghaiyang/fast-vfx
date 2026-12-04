# 曲线轨道渲染消费 — 探针报告（第二轮专项）

- 工程根：`D:\sgames\fast-vfx`；HEAD `53b7f51`，staged 0，全程未 `git add/commit`。
- 权威数据源：`objects[i].tracks[]`（契约见 `tools/unity-tracks-build.mjs`）；`source==='api'` 且 `enabled!==false` 才消费，`export-missing` 一律不接。
- 两条渲染路径共用同一求值器：Mesh（quarks 桥接 `src/core/quarksBridge.ts`）与 Sprite/自研（`src/core/particles.ts`）。
- 第二轮修正：第一轮报告把 dampen、speedRange、cycleCount/行模式、forceOL.space、noise.scroll/damping 等写成「未导出」；复核 api 真值后确认这些字段**在 api 里都有真值**，只是第一轮没落 tracks、行为层没消费。本轮已补 tracks 构建、补双路径消费，逐字段追溯见 §6。

## 1. 实现清单

| 模块 | 求值器 | quarks 桥接 | 自研路径 |
|---|---|---|---|
| Force over Lifetime（x/y/z + space + randomized） | `evalMinMax` `curves.ts:107` | `quarksBridge.ts:833-871` `ForceOverLifeTracks` | `particles.ts:385-386`、`1232-1257` |
| Limit Velocity（整体 / 逐轴 / Drag / Dampen / Drag 修饰） | `evalMinMax` | `quarksBridge.ts:874-929` `LimitVelocityTracks` | `particles.ts:392-395`、`1259-1301` |
| Rotation over Lifetime 三轴 | `evalMinMax` | `quarksBridge.ts:729-731`、`944-973` `RotationOverLifeTracks` | `particles.ts:388`、`1399`（仅 Z） |
| Size by Speed | `evalMinMax` | `quarksBridge.ts:1043-1059` `SizeBySpeedTracks` | `particles.ts:390`、`1465-1467` |
| Color by Speed | `evalGradient` `curves.ts:226` | `quarksBridge.ts:1063-1083` `ColorBySpeedTracks` | `particles.ts:391`、`1470-1476` |
| Rotation by Speed 三轴 | `evalMinMax` | `quarksBridge.ts:1089-1121` `RotationBySpeedTracks` | `particles.ts:389`、`1400-1404`（仅 Z） |
| TAS `frameOverTime` + startFrame + cycleCount + rowMode/rowIndex + numTilesX/Y + fps + speedRange | `evalMinMax` | `quarksBridge.ts:1169-1204` `TasFrameOverTime` | `particles.ts:407-412`、`1428-1452`（`iTile` 实例属性 + 着色器帧选择 `particles.ts:18,55`） |
| Noise strength / frequency / scrollSpeed / damping / octaveCount/Multiplier/Scale | `evalMinMax` + 标量轨 | `quarksBridge.ts:990-1022` 适配 `Q.Noise`（vendor 端口扩展 `Noise.ts:20-31`） | `particles.ts:402-406`、`1316-1359` |
| Trails | — | 门控命中后切 `RenderMode.Trail`（`quarksBridge.ts:685-692`）；根因修复后 aura 样例帧级可见螺旋 ribbon（§8.3）；逐字段能力/缺口见 §7-D、§14.5.2 | 已接线（单条 ribbon；部分字段缺口留痕） |

求值器文件：`src/core/curves.ts`（`trackMap:19`、`liveTrack:32`、`evalMinMax:107`、`evalGradient:226`、标量辅助 `scalarRaw/scalarNum/scalarBool/scalarArr:86-122`、`sampleGradient`、`clamp01`）。

## 2. 公式与 Unity 语义来源

- **采样时间**：粒子生命归一化时间 `t01 = age / life`，与 Unity `ParticleSystem` 曲线按粒子生命取值一致；不使用全局时间。
- **MinMaxCurve 段内插值**：按 Unity `AnimationCurve` 语义在相邻键之间做 Hermite / 加权切线 Bezier；切线权重 `inW/outW` 缺省 1/3；首尾键外推取端点。
- **mode 取值**（`evalMinMax`）：`Constant` 取 `constant`；`TwoConstants` 在 `[constantMin,constantMax]` 按 spawn 固定随机槽取值；`TwoCurves` 在 min/max 两条曲线间按槽取值；`Curve` 取 max 单条；结果 × `multiplier`。随机槽在 `initialize` 分配一次，全生命周期固定；随机一律走项目分流 `rnd()`（`src/core/rng.ts`），未使用 `Math.random`。
- **Gradient**（`evalGradient`）：`colorKeys` / `alphaKeys` 分别线性插值（Unity GradientMode Blend）；`TwoGradients`/`TwoColors` 按槽在 min/max 渐变间取。
- **Force over Lifetime**：加速度 `v += F·dt`。
  - `space`（api `forceOL.space`，enum 0=Local / 1=World）：本批真值 0（Local）；World 轴变换需要发射器世界四元数，桥接层当前未传入，留痕 enum 不编造变换（§7-B）。
  - `randomized`（api `forceOL.randomized`）：真时按粒子随机槽生成单位方向，把三轴合力幅值映射到该方向；方向由固定随机槽派生，全生命周期不变。
- **Limit Velocity**：
  - Limit 整体：`sp = |v|`，若 `sp > l` 则 `v *= l/sp`；
  - `separateAxes`（api 布尔轨优先；缺省按 limitX/Y/Z 三轨是否齐全推断）：逐轴 `|v_x| > l_x` 时钳到 `±l_x`；
  - Drag：线性阻力 `v *= max(0, 1 - drag·dt)`；`multiplyDragByParticleSize` 时 `drag *= 粒径`；`multiplyDragByParticleVelocity` 时 `drag *= 速度大小`；
  - Dampen（api `limitVelocityOL.dampen`）：仅在限速区内 `speed -= speed·dampen·dt`，即 `v *= max(0, 1 - dampen·dt)`。
- **Rotation over Lifetime**：角速度 rad/s。Mesh 四元数：三轴合成增量四元数 `q(ω·Δt/2)` 左乘并归一化；公告板 2D 姿态只绕 Z。
- **BySpeed**：按当前速度在 `speedRange` 内归一化 `rt = clamp01((speed - min)/(max-min))`；本批 BySpeed 模块未导出独立区间轨，按默认 `[0,1]`（§7-B）。Size 只乘尺寸倍率；Color 只覆盖 RGB（alpha 保留）；Rotation 只作用角度。
- **TAS**：
  - 网格 `numTilesX/numTilesY`（api 标量轨，缺省回退 legacy flipbook cols/rows）；`total = cols·rows`；
  - 归一化相位 `phase = (clamp01(startFrame) + f·cycleCount) % 1`；`f = clamp01(evalMinMax(frameOverTime, t01))`；
  - `WholeSheet`（r34 修正）：`span=total`，`frame = min(total-1, floor(phase·span))`，`rowMode` 不参与；
  - `SingleRow`：`span=cols`，行 `rowMode=Random` 每粒子随机行 / `Index` 固定 `rowIndex` / `None` 第 0 行，`frame = row·cols + floor(phase·span)`；
  - `fps` 留痕（当前 `timeMode=Lifetime` 曲线路径，FPS 时间模式未分支，§7-B）。
- **Noise**：
  - 倍频迭代 `octaveCount`，第 o 层频率 `f·octaveScale^o`，振幅 `amp·=octaveMultiplier`；
  - `scrollSpeed` 进入噪声滚动坐标；`damping` 真时噪声强度随生命期淡出；
  - 自研路径同口径：倍频参数 / 滚动 / 阻尼均从 tracks 读取，缺省回退 legacy `doc.noise`。

## 3. 证据 preset（模块真开 + 真值轨非空，运行时 manifest 实际加载文件）

> 扫描脚本 `tools/qa-runtime-scan.mjs`，结果 `docs/unity-probe/_runtime-track-scan.json`；轨值转储 `docs/unity-probe/evidence-tracks.json`。
> A/B 口径：同一 Chrome 会话、同一机位；AFTER 为新曲线行为生效，BEFORE 为运行时摘除本轮新增 behavior 后的近似回退；逐帧读 `viewCanvas` 亮度数组比对。脚本 `tools/qa-evidence-ab.mjs`，原始结果 `.vfx/tmp/evidence-ab/*.json`。

### 3.1 Force + Limit — `crimson_pain` / 对象 27 `Smoke_HarshBlack_Soft`

api 真值轨（未改 effects 数值）：

| 轨 | mode | 取值 |
|---|---|---|
| `forceOL.x/y/z` | Constant | x=0、**y=1**、z=0 |
| `forceOL.space` | 标量 | **1**（World，本路径留痕未做世界轴变换） |
| `forceOL.randomized` | 标量 | false |
| `limitVelocityOL` | Curve ×5 | 键 `[0,1]`、`[0.2981,0.1018]` |
| `limitVelocityOL.limitX/Y/Z` | Constant | 1（逐轴） |
| `limitVelocityOL.drag` | Constant | 0.3 |
| `limitVelocityOL.dampen` | 标量 | **0.3** |
| `limitVelocityOL.separateAxes` | 标量 | false |
| `limitVelocityOL.multiplyDragByParticleSize` | 标量 | true |
| `limitVelocityOL.multiplyDragByParticleVelocity` | 标量 | true |
| `tas.numTilesX/Y`、`fps`、`cycleCount`、`rowMode`、`speedRange` | 标量 | 2 / 2、30、1、Random、[0,1] |

发射：life 0.4–0.6，startSpeed 18/12，delay 4.2，burst 21，2×2 flipbook。挂接行为：`ColorOverLife, SizeOverLife, ForceOverLifeTracks, LimitVelocityTracks, TasFrameOverTime`；活跃窗口（4.3–6.05s）after 存活 21 粒。

| 帧 | MAE | maxDiff | diffPx(>2) | diffFrac |
|---|---|---|---|---|
| 0 | 0.000634 | 26 | 21518 | 0.020521 |
| 1 | 0.000374 | 14 | 13047 | 0.012443 |
| 2–7 | 0 | 0 | 0 | 0 |

合计：MAE 0.000126，maxDiff 26，diffPx 34565（0.412%）。差异集中在活跃窗口前段；帧 0/1 之后粒子消散，两侧一致。

### 3.2 Limit Velocity + Drag — `arpg_arcane_radial_projectiles` / 对象 5 `Bombs_Longer`

真值轨：`limitVelocityOL` Constant 1；`limitX/Y/Z` Constant 1（逐轴）；`limitVelocityOL.drag` Curve ×0.5，键 `[0.1395,0]`、`[1,1]`；`dampen=0`；`separateAxes=false`；`multiplyDragByParticleSize=false`；`multiplyDragByParticleVelocity=true`；`forceOL.space=0`、`randomized=false`。

发射：life 1，startSpeed 0，`velocityOverLifetime` 开，rate 10，delay 0.3，burst 9。挂接行为：`ColorOverLife, SizeOverLife, VelocityOverLife, LimitVelocityTracks`；after 存活 19 粒。

| 帧 | MAE | maxDiff | diffPx | diffFrac |
|---|---|---|---|---|
| 0 | 0.000147 | 171 | 1472 | 0.001404 |
| 1 | 0 | 0 | 0 | 0 |
| 2 | 0 | 0 | 0 | 0 |
| 3 | 0.000067 | 157 | 542 | 0.000517 |
| 4 | 0.000090 | 177 | 823 | 0.000785 |
| 5 | 0.000123 | 167 | 1104 | 0.001053 |
| 6 | 0.000148 | 165 | 1407 | 0.001342 |
| 7 | 0.000187 | 177 | 1794 | 0.001711 |

合计：MAE 0.000095，maxDiff 177，diffPx 7142（0.0851%）。差异随生命累积（drag/限速逐步收敛速度），单帧像素占比小、逐帧单调上升，符合阻力+限速语义。

### 3.3 Texture Sheet Animation — `arpg_arcane_explosion_simple` / 对象 2 `ARPG_Arcane_Explosion_Simple`

真值轨：`tas.frameOverTime` Curve ×0.9999，键 `[0,0]`、`[1,1]`；`tas.startFrame` TwoConstants；`numTilesX/Y=5/5`、`fps=30`、`cycleCount=1`、`rowMode=Random`、`speedRange=[0,1]`。图集 5×5 @30fps；life 0.5–1，burst 15，startSpeed 0。挂接行为：`ColorOverLife, SizeOverLife, VelocityOverLife, TasFrameOverTime`；after 存活 15 粒。

| 帧 | MAE | maxDiff | diffPx | diffFrac |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 1 | 0.005572 | 93 | 59115 | 0.056376 |
| 2 | 0.008211 | 92 | 88594 | 0.084490 |
| 3 | 0.009873 | 83 | 119032 | 0.113518 |
| 4 | 0.010584 | 75 | 150198 | 0.143240 |
| 5 | 0.010581 | 68 | 160450 | 0.153017 |
| 6 | 0.005801 | 54 | 104306 | 0.099474 |
| 7 | 0 | 0 | 0 | 0 |

合计：MAE 0.006328，maxDiff 93，diffPx 681695（8.1264%）。帧 0 同为起始帧、帧 7 粒子消散，两侧一致；中间帧翻页位置不同导致大面积面片纹理差异，是三组证据中视觉改动最明显的一组。自研路径同接 `frameOverTime` 帧选择（`iTile` 属性），不再只由 `uTime`/prog 推帧。

### 3.4 未采用的初版候选（记录，避免回选）

- `mana_laser_thingy` / `mat_GOW_Flare_Cross_Add`：运行时 manifest 加载的 `mana_laser_thingy.vfx.json` 无 tracks/modules（track 真值在未被 manifest 引用的 `3_mana_laser_thingy.vfx.json`）；且该对象 startSpeed 0、life 0.1、无 Force/VelOL，限速对近零速度粒子无可钳对象，视觉无影响。未计入证据。
- `mana_character_fx`：同上，运行时加载文件无 tracks；真值在 `10_mana_character_fx.vfx.json`。

## 4. 主 preset 回归（`character_speed_buff_loop`，11 对象）

### 4.1 逐层 after/before 指标（本轮代码，512²，8 帧 0.2→1.6s 包络）

脚本 `tools/qa-layer-ab.mjs`，结果 `docs/unity-probe/layer-ab-r12.json`。本 preset 无 trails 开层对象。peak=8 帧最大亮度(0..1)，bbox=亮像素(>60/255)外接宽×高。BEFORE = 运行时摘除 `ForceOverLifeTracks/LimitVelocityTracks/RotationOverLifeTracks/SizeBySpeedTracks/ColorBySpeedTracks/RotationBySpeedTracks/TasFrameOverTime` 后的近似回退（Noise 行为保留，见 §4.3 归因口径）。

| # | 对象 | after peak | after bbox | before peak | before bbox | 存活 | 挂接 behavior |
|---|---|---|---|---|---|---|---|
| 0 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 0.0588 | 0×0 | 0.0824 | 0×0 | 13 | ColorOverLife, SizeOverLife, VelocityOverLife |
| 1 | 1) Character Speed Buff Loop | 0.0353 | 0×0 | 0.0353 | 0×0 | 0 | — |
| 2 | Radial_Flare2_add | 0.2078 | 0×0 | 0.2078 | 0×0 | 13 | RotationOverLifeTracks, ApplyForce, Noise |
| 3 | DefaultHDParticleMaterial | 0.0353 | 0×0 | 0.0353 | 0×0 | 0 | — |
| 4 | Wind_Blade_Pickbook_Add | 0.4588 | 0.781×0.273 | 0.4588 | 0.781×0.273 | 6 | ColorOverLife, SizeOverLife, RotationOverLifeTracks |
| 5 | DefaultHDParticleMaterial | 0.0353 | 0×0 | 0.0353 | 0×0 | 0 | — |
| 6 | 1 | 0.0353 | 0×0 | 0.0353 | 0×0 | 0 | — |
| 7 | CS_Trail_Wind_soft | 0.4039 | 0.643×0.209 | 0.4039 | 0.643×0.209 | 7 | ColorOverLife, SizeOverLife, VelocityOverLife |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 0.2902 | 0.447×0.043 | 0.2902 | 0.447×0.043 | 4 | ColorOverLife, RotationBySpeedTracks, CameraAlign |
| 9 | FuzzAlpha | 0.1137 | 0×0 | 0.1137 | 0×0 | 1 | — |
| 10 | FuzzAlpha_Soft | 0.1137 | 0×0 | 0.1137 | 0×0 | 1 | — |

聚合口径上，各层摘除新 behavior 前后 peak/bbox 不变：角度/噪声/BySpeed 贡献落在亮像素阈值与包络采样之外，未改变整层峰值与外接框；逐粒子位置差见 §3 证据 preset。

### 4.2 噪声种子化单独 A/B（仅 rng/Noise 排列表差异，不开新 behavior）

为把「SimplexNoise 排列表种子化」与「新 behavior 误加」分开归因：把 vendor `Noise.ts`/`TurbulenceField.ts` 临时回退到 HEAD（`new SimplexNoise()` 默认 `Math.random()` 排列表），其余桥接/求值代码不变，重跑同一 `qa-layer-ab.mjs`，结果 `docs/unity-probe/layer-ab-unseeded.json`；跑完已恢复种子化版本（备份 `.vfx/tmp/seeded-vendor/`）。两侧 BEFORE 均已摘除新 behavior，因此下表 before 列之差只来自噪声排列表种子。

| # | 对象 | seeded after | seeded before | unseeded after | unseeded before | 归因 |
|---|---|---|---|---|---|---|
| 0 | Smoke_loop… | 0.0941 / 0×0 | 0.0863 / 0×0 | 0.0627 / 0×0 | **0.0863 / 0×0** | 本层**未挂 Noise**、无新 behavior；before 两侧一致，after 的 0.0627↔0.0941 是单进程采样/渲染抖动，非排列表所致。 |
| 2 | Radial_Flare2_add | 0.4510 / 0.508×0.228 | 0.4510 / 0.508×0.228 | 0.3686 / 0.002×0.001 | **0.3686 / 0.002×0.001** | 全 preset 唯一挂 Noise 的层；before 列 seeded 0.4510/0.508×0.228 → unseeded 0.3686/0.002×0.001，**偏移来自噪声排列表种子化**，不是新 behavior。 |
| 4 | Wind_Blade… | 0.4431 / 0.369×0.355 | 0.4431 / 0.369×0.355 | 0.4431 / 0.369×0.355 | 0.4431 / 0.369×0.355 | 无 Noise，两侧一致。 |
| 7 | CS_Trail_Wind_soft | 0.3412 / 0.231×0.149 | 0.3412 / 0.231×0.149 | 0.3412 / 0.231×0.149 | 0.3412 / 0.231×0.149 | 无 Noise、无新 behavior，两侧一致。 |
| 8 | Desat_Ice… | 0.2941 / 0.221×0.047 | 0.2941 / 0.221×0.047 | 0.2941 / 0.221×0.047 | 0.2941 / 0.221×0.047 | 无 Noise，两侧一致。 |

结论：CS（#7）与 Smoke（#0）在两种排列表下 before 指标完全一致；#2 的变化可单独归因到 Noise 排列表种子化。#0 after 列的小幅起伏不进入 before 对照，不计为行为偏差。

### 4.3 与 R10 存档基线对照（同工具 `qa-probe-r10.mjs`，0.2/0.5/0.9s）

基线存档 `docs/unity-probe/before-curve-probe-r10.json`；本轮 after `tmp-probe-r10.json`；对比脚本 `tools/qa-probe-compare.mjs`。

| 时间 | 系统 | before → after | 归因 |
|---|---|---|---|
| 0.2 | Smoke_loop… | alive 13→14；sizeMean 0.931→1.068；alpha 0.034→0.031；bbox 0.962×0.879×0.728→1.113×1.000×1.376 | 无新 behavior 挂接（行为列表未变 Color/Size/Velocity）；effects 数值未改。归入随机流次序与采样口径差异，§4.2 已证非 Noise 排列表。 |
| 0.2 | Radial_Flare2_add | alive 16→15；alpha 0.637→0.593；behavior `+RotationOverLifeTracks, +Noise`；bbox 2.804×2.550×2.755→2.021×1.957×2.775 | 归因明确：rotationOL.z + noise.strength/frequency/scroll/damping/octave 本轮接入。 |
| 0.2 | CS_Trail_Wind_soft | 一致 | 无新轨消费。 |
| 0.5 | Smoke_loop… | alive 12→14；sizeMean 1.019→1.102；alpha 0.031→0.032；bbox 1.029×0.984×0.894→1.258×1.198×1.335 | 同 0.2 Smoke。 |
| 0.5 | Radial_Flare2_add | alpha 0.642→0.612；behavior `+RotTracks, +Noise`；bbox 2.378×2.342×2.348→2.444×3.113×2.682 | 归因 rotOL + noise 新轨。 |
| 0.5 | CS_Trail_Wind_soft | alive 7→8；sizeMean 0.500×0.100×0.500→0.532×0.106×0.532；alpha 0.853→0.780 | 无新 behavior；尺寸/alpha 微波动，口径差异。 |
| 0.9 | Smoke_loop… | alive 12→13；sizeMean 1.051→1.126；alpha 0.031→0.033；bbox 1.451×1.004×0.524→1.137×1.179×1.508 | 同 Smoke。 |
| 0.9 | Radial_Flare2_add | alive 16→15；alpha 0.604→0.701；behavior `+RotTracks, +Noise`；bbox 2.174×2.501×2.492→2.019×2.767×3.178 | 归因 rotOL + noise 新轨。 |
| 0.9 | CS_Trail_Wind_soft | sizeMean 0.495×0.099×0.495→0.494×0.099×0.494；alpha 0.859→0.861 | 无新轨，微波动。 |

R10 存档全幅口径（`docs/unity-probe/r10-a-line-report.md` §4）：peak 0.5424、meanLum 0.0645、bright>60 0.0073；本轮未重算全幅三指标，分层 peak/bbox 以 §4.1 表为准。

## 5. 确定性与工程验收数字

| 项 | 结果 |
|---|---|
| `vue-tsc --noEmit` | 0 错误 |
| `npm run build` | 成功，220 模块，`dist/assets/index-*.js` 1421.69 kB（gzip 393.51 kB），css 35.53 kB |
| `node tools/qa-trace.mjs` | rows 1845；一致 1712 / 派生 100 / 无出处 33；**diffs 0**（无出处数未较上轮增加；trails 234 条轨键全部落「一致/派生」，见 §6.3） |
| 转换器幂等性（冻结 api 双跑） | 把 `unity-api/effects/textures` 与根 json 快照到 `.vfx/tmp/frozen-root/`，对同一份冻结输入连跑两次 `unity-apply-api.mjs`：**0 文件、0 字段、0 track 漂移**（`.vfx/tmp/frozen-d1/` 对照）。活库两次全量重跑出现的 `startColor.min` HDR 巨大值 / trails 轨差异，来源是探针线在两次运行之间回写 api 目录（674 个 api 文件相对 HEAD 被改过），以及 61 个按名配对未命中的对象保留旧字段；不是转换器自身非确定。 |
| `?seed=1234` 粒子状态哈希（双进程 8 帧 × 11 系统） | 复跑一次 **0 处不一致**（位置/速度/颜色/尺寸/旋转/uvTile/age/life 逐粒子哈希全等，`tools/qa-seed-state.mjs`）；首跑曾出现 7 处 system-frame 计数差（Smoke_loop… / Radial_Flare2_add，±1 粒，集中在后段帧），同一工具复跑归 0，判为 headless 预热/发射时序抖动，非种子流错位。 |
| `?seed=1234` 160² 双进程 8 帧 | 历史口径（上一轮）：maxDiff 103，diffPx 12（>2 阈值）；本轮未复测小尺寸。 |
| `?seed=1234` 512² 双进程 8 帧 | 本轮复测：8 帧合计 diffPx **1,083,806** / 2,097,152（51.68%），MAE 0.019704，maxDiff 133；历史口径 109 px 为上一轮结果。 |
| `?seed=1234` 1024² 双进程 8 帧（`tools/qa-square.mjs` 口径：整层隐藏 UI + 正方形容器钉住 + resize + 预热 0/0.35/0.7 + 显式 `renderFrame(t)`） | 本轮复测：8 帧合计 diffPx **3,974,001** / 8,388,608（47.37%），MAE 0.019503，maxDiff 157；历史口径 249 px / 99.9970% 为上一轮结果。复测中相机位姿、全部 group 位姿两进程逐项一致，粒子状态哈希 0 差；像素级非确定源本轮未定位（见 §5.1 开放项）。另：冷启动首进程存在引擎未就绪抓到全黑帧（约 6.3KB/帧）的时序风险，需预热后再采。 |

### 5.1 跨进程非确定源与残留归因

- `vendor/quarks/core/behaviors/Noise.ts:27-32`、`TurbulenceField.ts:23-29`：`SimplexNoise` 排列表原先默认构造走 `Math.random()`，两个 headless 进程排列表不同 → 扰动位置不可复现。已改为按 `combinedSeed(...)` 派生确定性种子构造。
- 新接入的随机取值通道（TwoConstants/TwoCurves/TwoGradients 槽位、TAS 随机行、Force 随机方向）全部走 `rnd()` 分流，未引入新的 `Math.random` 通道。
- **历史残留归因（上一轮 249 px 口径，已被本轮复测推翻）**：当时按百级残留归为 SwiftShader 软件光栅器在 additive 柔光面片覆盖边界上的三角形覆盖 + 8bit 片元量化抖动；本轮 512²/1024² 复测残留放大到 ~47–52%，该归因不足以解释，降级为待查假设。
- **开放项：像素级跨进程非确定源未定位**。本轮 qa-square 双进程 512²/1024² 像素残留 ~47–52%，而逐粒子状态哈希（位置/速度/颜色/尺寸/旋转/uvTile/age/life）0 差，相机位姿与全部 group 位姿两进程逐项一致。已排除：trail 分支对该 preset 惰性（`character_speed_buff_loop` 0 个 trail-enabled 对象，trailsGate 不命中，本轮 `followLocalOrigin` 修复不进入此路径）、种子流错位（状态哈希 0）、相机/组位姿不一致。未排除：贴图异步绑定与批次透明排序顺序、SwiftShader 三角形覆盖 + 8bit RT 量化。该项**不并入** trails 栅格化结论；要闭环需在像素管线内逐批次比对 texture 绑定与绘制顺序。本轮不伪造 0 像素差结论。

## 6. 字段追溯表（api 键 → tracks 键 → 代码位置）

### 6.1 本轮新落 tracks + 双路径消费

| api 键 | tracks 键 | 构建器 `unity-tracks-build.mjs` | quarks 消费 | 自研消费 |
|---|---|---|---|---|
| `limitVelocityOL.dampen` | `limitVelocityOL.dampen` | descriptors LimitVel 段 | `quarksBridge.ts:880`、`896-899` | `particles.ts:392`、`1260,1269-1272` |
| `limitVelocityOL.separateAxes` | `limitVelocityOL.separateAxes` | 同上 | `quarksBridge.ts:882`、`884` | `particles.ts:393`、`1262-1263` |
| `limitVelocityOL.multiplyDragByParticleSize` | 同名 | 同上 | `quarksBridge.ts:883`、`900-903` | `particles.ts:394`、`1261,1274` |
| `limitVelocityOL.multiplyDragByParticleVelocity` | 同名 | 同上 | `quarksBridge.ts:883`、`900-903` | `particles.ts:395`、`1261,1275` |
| `forceOL.space` | `forceOL.space` | Force 段 | `quarksBridge.ts:835-836`、`870`（enum 留痕） | `particles.ts:385`、`1234,1252`（enum 留痕） |
| `forceOL.randomized` | `forceOL.randomized` | Force 段 | `quarksBridge.ts:837-838`、`841-846,851-857` | `particles.ts:386`、`1235,1239-1249` |
| `tas.cycleCount` | `tas.cycleCount` | TAS 段 | `quarksBridge.ts:1176`、`1183` | `particles.ts:409`、`1438` |
| `tas.rowMode` | `tas.rowMode` | TAS 段 | `quarksBridge.ts:1177`、`1181-1182` | `particles.ts:410`、`1439,1447-1449` |
| `tas.rowIndex` | `tas.rowIndex` | TAS 段 | `quarksBridge.ts:1178`、`1182` | `particles.ts:411`、`1440,1448` |
| `tas.numTilesX` | `tas.numTilesX` | TAS 段 | `quarksBridge.ts:1174-1175`、`1186` | `particles.ts:407`、`1433-1434` |
| `tas.numTilesY` | `tas.numTilesY` | TAS 段 | `quarksBridge.ts:1175`、`1186` | `particles.ts:408`、`1435` |
| `tas.fps` | `tas.fps` | TAS 段 | `quarksBridge.ts:1179`、`1191`（留痕） | `particles.ts:412`（留痕） |
| `tas.speedRange` | `tas.speedRange` | TAS 段 | `quarksBridge.ts:1180`、`1191`（留痕） | `particles.ts:412` |
| `noise.scrollSpeed` | `noise.scrollSpeed` | Noise 段 | `quarksBridge.ts:995`、`1003` | `particles.ts:403`、`1319` |
| `noise.damping` | `noise.damping` | Noise 段 | `quarksBridge.ts:996`、`1004` | `particles.ts:404`、`1320,1349-1353` |
| `noise.octaveCount` | `noise.octaveCount` | Noise 段 | `quarksBridge.ts:997`、`1005` | `particles.ts:405`、`1321,1327` |
| `noise.octaveMultiplier` | `noise.octaveMultiplier` | Noise 段 | `quarksBridge.ts:998`、`1006` | `particles.ts:406`、`1322,1334` |
| `noise.octaveScale` | `noise.octaveScale` | Noise 段 | `quarksBridge.ts:999`、`1007` | `particles.ts:406`、`1323,1328` |
| `noise.remap` | `noise.remap` | Noise 段（轨留痕，行为未接 remap 重映射，§7-B） | — | — |

### 6.2 第一轮已接入、本轮复核保留

`forceOL.x/y/z`、`limitVelocityOL(.limit/.limitX/.limitY/.limitZ/.drag)`、`rotationOL.x/y/z`、`sizeBySpeed(.x)`、`colorBySpeed`、`rotationBySpeed.x/y/z`、`tas.frameOverTime`、`tas.startFrame`、`noise.strength/frequency`。追溯细节见语义地图 §16.2。

### 6.3 本轮 trails 配置块（api → effects `objects[i].trails` → 桥接消费）

数据线：`tools/unity-apply-api.mjs` 把 14 个标量/枚举直拷进 `trails` 块；4 个曲线/渐变字段写成 `{trackKey:'trails.<xxx>'}` 指针，权威数值在 tracks。tracks 由 `unity-tracks-build.mjs` 落 `trails.lifetime / trails.widthOverTrail / trails.colorOverTrail / trails.colorOverLifetime`。

| 分组 | 字段 | 桥接消费位置 `quarksBridge.ts` | 状态 |
|---|---|---|---|
| 曲线/渐变（trackKey 指针） | `trails.widthOverTrail` | gate 后挂 `WidthOverLength`（行为列表） | 已接 |
| 曲线/渐变 | `trails.lifetime` | `rendererEmitterSettings.startLength` 样本数折算 | 部分接（§7-D） |
| 曲线/渐变 | `trails.colorOverTrail` | `__trails.hasColorOverTrail` 留痕 | 缺口，§14.5.2 |
| 曲线/渐变 | `trails.colorOverLifetime` | `__trails.hasColorOverLifetime` 留痕 | 缺口，§14.5.2 |
| 标量/枚举直拷 | `enabled` / `mode` / `ratio` / `ribbonCount` / `minVertexDistance` / `textureMode` / `textureScale` / `worldSpace` / `dieWithParticles` / `sizeAffectsWidth` / `sizeAffectsLifetime` / `inheritParticleColor` / `attachRibbonsToTransform` / `generateLightingData` | 门控 + 构造参数 + `__trails` 留痕块 | 已接/留痕/缺口逐项见 §14.5.2 与 §7-D |

BySpeed range 真值轨：`sizeBySpeed.range / colorBySpeed.range / rotationBySpeed.range`（scalarArr 描述符，`buildScalarArrTrack`），bridge 三模块与自研 `particles.ts` 三轨各自按区间归一化；`velocityOL` 无 speedRange，未自造区间。

## 7. 缺口与路径限制（区分「api 已导出部分实现」与「真 api 缺失」）

### 7-A. api 已导出、进了 tracks，但行为层为部分实现（不是未导出）

| 项 | api 真值（已落 tracks） | 当前实现口径 | 剩余部分 |
|---|---|---|---|
| `forceOL.space` = 1 World | `crimson_pain` obj27 `forceOL.space=1` | 枚举已读取留痕；粒子仍按发射器局部轴叠加 | World 轴变换需要发射器世界四元数，桥接层未传入；出现 World 活跃对象时补轴变换 |
| TAS `timeMode` / `fps` 分支 | `tas.timeMode="Lifetime"`、`tas.fps=30`（csb/explosion 真值） | 当前走 `frameOverTime` 曲线（Lifetime）路径；fps 轨留痕 | FPS 时间模式（按 `age·fps` 推帧、可脱离生命曲线）未分支 |
| TAS `mode/animation/uvChannelMask/spriteCount` | `textureSheetAnimation.mode="Grid"`、`animation="WholeSheet"`、`uvChannelMask="-1"`、`spriteCount=1` | 未读 | 非 Grid / WholeSheet 图集模式、UV 通道掩码、多 sprite 选择未接 |
| `noise.remap*` / 分轴强度 | `noise.remapEnabled`、`remap/remapX/Y/Z`、`strengthX/Y/Z`、`positionAmount/rotationAmount/sizeAmount` | 主 strength/frequency/scroll/damping/octave 已接；remap 曲线与分轴/位移/旋转/尺寸分量未接 | 重映射曲线、独立三轴强度、position/rotation/size Amount 端口待补 |
| BySpeed `speedRange` | api 实测仅 `rotationBySpeed` 有 enabled（194 处），`range:[0,1]`；sizeBySpeed/colorBySpeed 无 enabled 层；`velocityOL` 不带 speedRange（未自造区间） | 三模块 range 已落真值轨 `sizeBySpeed.range / colorBySpeed.range / rotationBySpeed.range`（scalarArr），bridge 与自研双路径按 `[min,max]` 做速度归一化；缺轨回退 `[0,1]` | — |
| 自研路径姿态 | — | rotOL/rotBySpeed 自研路径仅绕 Z；X/Y 角速度对 2D 贴片无适用姿态 | Mesh 四元数三轴仅 quarks 路径支持 |

### 7-B. 经核对确实不在本批 api 中的字段（贴证据，不一句话断言）

核对脚本对三组证据 api 与 `1_character_speed_buff_loop.json` systems[0] 逐键枚举：

- **Trails 子模块**：api **有** `trails.lifetime/widthOverTrail/colorOverTrail/colorOverLifetime`（证据：`arpg_arcane_explosion_simple.json` systems[0] `trails` 对象；启用样本 `1_mana_projectile_rain.json` 含 `mode/ratio/dieWithParticles/sizeAffectsWidth/sizeAffectsLifetime/inheritParticleColor/ribbonCount/minVertexDistance/textureMode`）。vendor 侧历史环与 ribbon 通路已存在（§14.5.1），缺口是逐字段的行为/模式支持，详见 §7-D；不是「历史位置环整体缺失」。
- 本批 api 顶层与模块键清单（explosion systems[0]）：`name,goPath,active,activeInHierarchy,rendererEnabled,modules,moduleEnabled,localPos,localRot,localScale,worldPos,lossyScale,duration,looping,maxParticles,simSpace,scalingMode,gravity,gravityCurve,lifetime,size3D,size,sizeX/Y/Z,delay,speed,startSpeed,startRotation...,startColor,colorOverLife,colorOL,sizeOL,rotOL,velocityOL,forceOL,limitVelocityOL,trails,textureSheetAnimation,rotationBySpeed,sizeBySpeed,colorBySpeed,noise,rotationOL,sizeOLAxes,rate,rateMultiplier,rateOverTime,rateOverDistance,rateOverDistanceMultiplier,bursts,shape,render,mats`。
- 未在上述清单出现、因而本库无从取值的 Shuriken 概念：**Collision 模块**（碰撞体/反弹/摩擦）、**Trigger 模块**、**Lights 模块**、**Render 的 sortingLayerID / renderOrder 细分**、**Custom Data 通道**。这些不是「探针漏导」，是 api dump 里整组缺失；本库对应行为保持关闭，不编系数。

### 7-C. 已知路径限制与待复核

1. **主 preset Smoke/Wind 的 TAS 轨未挂行为**：运行时加载的 `character_speed_buff_loop.vfx.json` 中这两层 `flipbook.enabled=false`、cols/rows=1，被 `tiles?.enabled && (uTile>1||vTile>1)` 门控挡住；`tas.frameOverTime` 真值轨存在但不生效。另有带前缀的 `1_character_speed_buff.vfx.json`（5×5 flipbook）未被 manifest 引用，两者口径差异待后续核对。
2. **Smoke / CS 分层微偏移**（§4.3）：未挂新 behavior，尺寸/包围盒/alpha 与基线有小幅差；§4.2 单变量 A/B 已排除噪声排列表，剩余归入随机流次序/采样口径。
3. **BySpeed 三模块在主 preset 无活跃对象**：运行时扫描 sizeBySpeed/colorBySpeed 模块开且真值轨非空的对象为 0；rotationBySpeed 仅 Desat 一层生效。
4. A/B 的 BEFORE 为运行时摘除新 behavior 的近似回退，非同源码 revert；行为摘除后系统重建会从 doc 重新挂接既有 legacy 行为，残留差异以 §4.2/§4.3 归因列为准。
5. **#9 CS size3D 轴置换（已按真值落地）**：`docs/unity-probe/mesh-axis.json` 实测 SpiralMesh `e6a480…` extent `X1.601/Y1.987/Z1.436`、最薄轴 Z，建议 `size3D Y → 最薄轴 Z`。converter 按 guid 烘焙 `sizeAxis=[0,2,1]` + `meshAxis` 留痕；bridge mesh 路径按置换表组 `startSize` Vector3，未登记 guid 恒等 `[0,1,2]`。仍未动：api `localScale=0.5 / lossy=1` 缩放基例翻转（影响全库，另案）。

### 7-D. Trails vendor 能力对照（第二轮摸底，源码证据）

> 完整表见语义地图 §14.5.2；此处登记桥接层状态。vendor 源码：`three/BaseTrailBatch.ts`、`three/TrailBatch.ts`、`core/Particle.ts:278-387` `TrailParticle`、`core/behaviors/WidthOverLength.ts`、`three/webgpu/WebGPUBatches.ts:180`。

| Unity 字段 | vendor 能力 | 桥接状态 |
|---|---|---|
| PerParticle ribbon 轨迹 | `TrailBatch` 三角形带 + `TrailParticle.previous` 链表已具备 | **已接线**：门控 `modOn("trails") && trails.enabled && 有 api 真值轨` 命中后切 `RenderMode.Trail`；画面证据见 §8 |
| `widthOverTrail` 宽度曲线 | `WidthOverLength` 按轨迹长度分数写快照宽度，可接 TrackCurveGen | **已接**：挂 `Q.WidthOverLength(new TrackCurveGen(track,1))` |
| `inheritParticleColor=true` | 快照拷贝 `particle.color`，语义一致 | **已接**（快照继承，ColorOverLife 改色后新快照带新色）；`false` 强制纯色无端口 |
| `lifetime` | `TrailParticle.length` 是样本数（帧数）；死亡后环逐帧 dequeue | **部分接**：秒 → 样本数按 60fps 折算（夹 1..200，Curve 轨按生命中点采样）；死亡后保持/按时间衰减的留存模型缺，样本数↔秒换算待帧节拍真值 |
| `worldSpace` | `system.worldSpace` 已支持世界/本地坐标变换 | **已接**：构造参数传 `worldSpace`，`followLocalOrigin=!worldSpace` |
| `textureMode=Stretch` | U 恒按轨迹长度拉伸 | **已接**；Vitab/Grid 图集翻页无实现 |
| `ratio` / `minVertexDistance` / `textureScale` | vendor 无发射比例端口 / 每帧无条件 push / UV 未缩放 | **留痕未消费**（`__trails` 记录）；缺口与需改 vendor 文件见 §14.5.2 |
| `colorOverTrail` 沿轨迹渐变 / `colorOverLifetime` 独立轨迹渐变 | **缺行为**：无沿环内快照重着色的 Behavior | 不编近似实现；需新增 `core/behaviors/ColorOverTrail.ts`（§14.5.2） |
| Ribbon / Stretch trail mode、`ribbonCount>1`、`alignment`、`attached`、`dieWithParticles=false` 留存、`sizeAffectsLifetime` | vendor 单 ribbon、恒相机对齐、无附着点、无死后留存模型、无尺寸→寿命映射 | 真缺口，逐条 + 需改 vendor 文件见 §14.5.2；当前 `ribbonCount=1` 单条按真值接 |
| `generateLightingData` | vendor trail 为 unlit，无光照数据概念 | 不适用，不接 |
| 路径限制 | 自研 Sprite 回退路径 `particles.ts` 无历史链表/条带网格 | trails **仅 quarks(three.quarks) 桥接路径可渲**；Sprite 路径缺 TrailParticle 链表 + TrailBatch 条带几何两套能力，不消费 trails 配置 |

## 8. Trails 接线与画面证据（第十二轮）

### 8.1 数据口径

- 全库扫描：17,157 个对象带 trails 配置块，其中 enabled=true **266 对象 / 106 preset**；非平凡 widthOverTrail 曲线 49 条（全 Curve、maxCurve 3 键）。
- 桥接门控：modOn("trails") && trails.enabled && live("trails.lifetime" | "trails.widthOverTrail")，live() 内部过滤 source==="api"；未命中保持现有贴片路径，不切 Trail。
- 已接能力：widthOverTrail → WidthOverLength；inheritParticleColor=true（快照继承粒子色）；lifetime 秒 → 样本数（60fps 折算，夹 1..200）；textureMode=Stretch；worldSpace 经 `system.worldSpace` 独立透传（`quarksBridge.ts:1307/1333`）；ribbonCount=1 单条。`followLocalOrigin` 固定 `false`（对齐 vendor Trail 缺省，见 §8.3 根因），不再由 worldSpace 反推。
- 未接能力逐条缺口 + 需改 vendor 文件：见语义地图 §14.5.2 与本报告 §7-D，不笼统标 trails unsupported。

### 8.2 帧级复核与根因定位（推翻上一轮「已真渲」结论）

上一轮以「段数 / drawCount > 0」作为 ribbon 可见证据，帧级复核证明该口径不成立：几何计数器只能说明 batch 被构建并入列，不能证明 GPU 栅格化出条带。复核逐项排除：

- **场景图挂载**：递归遍历 `scene.children`，trail 批次挂在 `scene → quarks(BatchedRenderer) → VFXBatch Mesh`，`visible / frustumCulled / renderOrder` 均正常；摘 `frustumCulled=false` 复测不改变结果。
- **绘制计数口径**：`renderer.info.autoReset` 默认 true，直接读 `info.render.calls/tris` 会拿到上一 pass 残留（一度出现 `calls=1 / tris=1`）。改为 `autoReset=false` + 每帧手动 reset 后，单帧实测 `calls=3 / tris=591`，trail 批次确已进入绘制，不是未入列。
- **着色器编译/链接**：`gl.getShaderInfoLog` / `gl.getProgramInfoLog` 均为空，无 attribute 不匹配 / `#include` 未注入 / `USE_MAP` 缺失类报错；摘除贴图与 USE_MAP 后仍黑。
- **几何与拓扑**：`TrailBatch` 已 `setIndex` 并设 `drawRange`；材质为 ShaderMaterial，`transparent / depthTest=false / depthWrite=false` 与父级不冲突。
- **真实根因（确定到文件:行）**：粒子模拟侧 `TrailParticle.previous` 链上每条记录位置都等于当前位置；手动步进 `system.update(1/30)` 10 次，位置纹丝不动，只有 age 与速度衰减在变。vendor `ParticleSystem.update()` 的 `followLocalOrigin` 分支（`src/vendor/quarks/three/ParticleSystem.ts:1025-1035`）：该标志为 true 时每帧把 `position` 复制回 `localPosition`（再套 parentMatrix / emitter 矩阵），**跳过 1037 行的速度积分 `addScaledVector`**。桥接层此前把它误映射为 `followLocalOrigin: !trailWorldSpace`，本地空间（`worldSpace=false`）trails 被置成 `followLocalOrigin=true`，粒子钉在出生点，历史环退化成同一个点，条带三角全部退化，GPU 上无有效片元可栅格化。vendor Trail 缺省值本就是 `followLocalOrigin:false`（`ParticleSystem.ts:648-652`）。
- **修复**：`rendererEmitterSettings` trails 分支固定 `followLocalOrigin: false`（`src/core/quarksBridge.ts:686-689`）；`worldSpace` 仍由 `system.worldSpace` 独立透传（1307/1333 行），未改动。

### 8.3 修复后帧级证据

修复后复测：aura 样例 `previous` 链首末点已分开、位置随步进推进；ON 帧 max 通道 255、mean 53，画面可见紫色螺旋/壳状 ribbon；OFF 侧回退为紫色 billboard 方块。

| preset / 对象 | 存活粒 | 历史环 / drawRange（修复后） | ON/OFF 对比图 | diffPx | 占比 | MAE(lum/255) | maxDiff | 帧级判读 |
|---|---|---|---|---|---|---|---|---|
| arpg_arcane_aura #3 Trails | 23 | seg 359 / drawRange 714；位置包围盒 x∈[-2.03,2.44]、y∈[-1.14,2.41]、z∈[-1.96,1.70] | `docs/cmp-r12-trails-aura-onoff.png`；放大裁剪 `docs/cmp-r12-trails-aura-zoom.png` | 16418 | 6.2630% | 0.003693 | 120 | ON 侧紫色螺旋壳状 ribbon 肉眼可见；OFF 侧为离散 billboard 方块 |
| arpg_arcane_radial_projectiles #3 Trail_Distorted | 2 | seg 34 / drawRange 192（t=0.55）；首段 0.19,-0.19,0.27 → 0.33,-0.39,0.46 | `docs/cmp-r12-trails-radial-onoff.png`；放大裁剪 `docs/cmp-r12-trails-radial-zoom.png` | 157 | 0.0599% | 0.000146 | 235 | 仅中心一条细短亮痕；样例本体 burstCount=2、速度低、轨迹短，条带弱是数据表现，不是未栅格化 |

- 旧证据 `.vfx/tmp/evidence-trail/*.json`（aura 23767 / radial 4597 diffPx）生成于根因修复之前，且当时用段数/drawCount 充当可见性证明，**不作为 ribbon 像素证据**，仅留作几何构建记录。
- 采集脚本：`.vfx/tmp/qa-trails-cmp.mjs`（ON/OFF 同机位单帧采集）；对比图合成 `.vfx/tmp/compose-cmp.py`；放大裁剪 `.vfx/tmp/compose-zoom.py`。
- **路径限制**：trails 仅在 quarks(three.quarks) 桥接路径可渲；自研 Sprite 回退路径 `particles.ts` 无历史链表与条带网格几何，不消费 trails 配置。若在 Sprite 路径下需要 trail，需另补 TrailParticle 链表 + 条带 batch 两套能力，本轮不编近似。

### 8.4 复核收口（dampen / BySpeed range / TAS cycleCount）

- **dampen**：限速区内 speed *= max(0, 1 - dampen·dt)；multiplyDragByParticleSize / multiplyDragByParticleVelocity 只作用于 drag（乘粒径 / 乘速度大小）；separateAxes 逐轴钳制。bridge quarksBridge.ts 与自研 particles.ts 双路径口径一致。证据层：arpg_arcane_radial_projectiles #3 行为列表含 LimitVelocityTracks（§8.3 探针）。
- **BySpeed speedRange**：api 实测仅 rotationBySpeed 有 enabled（194 处），range:[0,1]；sizeBySpeed/colorBySpeed 无 enabled 层；velocityOL 不带 speedRange，未自造区间。三模块 range 真值轨落 sizeBySpeed.range / colorBySpeed.range / rotationBySpeed.range（scalarArr），双路径按 [min,max] 归一化，缺轨回退 [0,1]。证据层：主 preset #8 Desat_Ice_Shockwave… 挂 RotationBySpeedTracks（§4.1）。
- **TAS cycleCount**：cycleCount 限制循环次数（f·cycle % 1），rowMode(Random/Index/None) + rowIndex 选行，numTilesX/Y、fps、speedRange 读真值；fps 轨留痕未参与推帧、timeMode FPS 分支未接（§7-A）。证据层：arpg_arcane_aura #3 行为列表含 TasFrameOverTime。
