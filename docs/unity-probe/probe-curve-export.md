# Unity 探针「曲线关键帧导出」修复报告

- 报告时间：2026-11-26
- 工程：`D:\unity-editor\projects\VFXRef`；编辑器：`D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`（2022.3.62t18）
- 导出产物：`D:\sgames\fast-vfx\public\unity-presets\unity-api\*.json`（收尾后 674 个 json：669 plain + 4 冲突另一侧 `__guid8` + 1 `manifest.json`，17,621 个 system）
- 旧值基线备份：`D:\sgames\fast-vfx\docs\unity-probe\backup-api-pre-curvefix\`（669 个文件，修复前快照）
- 本报告所有脚本均在 `D:\sgames\fast-vfx\tools\unity-ref\` 下，Node v22.23.2，无外部 npm 依赖。

---

## 0. 结论摘要

1. **真正写 `unity-api/*.json` 的导出器是工程内 `Assets/Editor/BatchRenderVFX.cs` 的 `VFXBatchRenderer.DumpSystems()`**；`VFXProbe.cs` 是运行时粒子探针，`MatProbe / ShapeSemanticsProbe / TexExport / ExportBuiltinTextures` 各管一块，不写曲线轨道。
2. 旧导出的曲线/渐变读取存在系统性残缺：只取 `curve`（max 轨）、关键帧只留 `time/value/inTangent/outTangent`、丢 `inWeight/outWeight/weightedMode`、丢 `preWrapMode/postWrapMode`、`TwoCurves` 丢 `curveMin` 轨、渐变只落两端点、`curveMultiplier` 未作为独立字段落盘、大量模块块（force / limitVelocity / trails / tas / bySpeed / noise / 三轴旋转 / 三轴尺寸）整段缺失。
3. 本轮在**不动旧字段原名原值**的前提下做了增量 schema 扩展：每个 `MinMaxCurve` 追加 `modeName / curveMultiplier / constant / constantMin / constantMax / minCurve / maxCurve`；每条 `AnimationCurve` 落完整 k 帧（`t,v,inT,outT,inW,outW,weightedMode` + `preWrap/postWrap/length`）；每个 `MinMaxGradient` 追加 `colorKeys / alphaKeys / mode / colorSpace` 与双轨 gradient；新增全部补齐模块块与顶层 `moduleEnabled` 汇总。
4. **旧值零漂移**：669 个重导文件与修复前备份递归比对，非 mesh 漂移 **0**；旧轨道字段（`sizeOL.keys`、`colorOL.grad.c/a`、`velocityOL.x.{mode,min,max,mult}`）在 rich 文件中全部存在且值不变。4 个 slug 冲突 prefab 与 1 个非粒子道具已在 §10 收尾：冲突两侧按 GUID 分别落地，canonical 侧旧值零漂移。
5. 曲线/渐变目标字段在 2022.3 公共 API 层**全部可达**（反射取证见 §4），**YAML 兜底使用数 = 0**；唯一「该版本无公共 API」项是既有遗留的 `ShapeModule.orbitalOffset`，沿用 `supported:false` 标记。
6. 全量重导：**665 done / 0 failed**，67 个批次（10 个 prefab/批），进度落 `docs/unity-probe/dump-progress.json`；残留 5 个 legacy 文件按 §10 收尾（4 个冲突 slug 两侧重导 + 1 个非粒子道具标记）。
7. 逐粒子快照探针（#2/#9/#10 闭环真值）已落地：编辑态 `Stop→Clear→Simulate(t,true,true)` 导出 4 系统 × 8 帧逐粒子状态与统计，独立报告 `docs/unity-probe/particle-snapshot-probe.md`；#2 实测屏幕精灵重叠对为 0，peak=1.0 来自单粒满 alpha 核心；#10 t=0.5 `particleCount=7` 与官方值对上，属早期 ramp-up，稳态 10–12。

---

## 1. 环境、路径与改动范围

| 项 | 路径 / 值 |
| --- | --- |
| Unity 工程 | `D:\unity-editor\projects\VFXRef` |
| 编辑器可执行 | `D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe` |
| 探针脚本目录 | `D:\unity-editor\projects\VFXRef\Assets\Editor\` |
| 活导出器（本轮修改） | `Assets\Editor\BatchRenderVFX.cs`（类 `VFXBatchRenderer`，入口 `DumpSystems()`） |
| 临时反射探针（证据 producer，可保留） | `Assets\Editor\ApiReflectProbe.cs` |
| 临时网格诊断探针 | `Assets\Editor\MeshDiag.cs` |
| api 产物目录 | `D:\sgames\fast-vfx\public\unity-presets\unity-api\` |
| 旧备份基线 | `D:\sgames\fast-vfx\docs\unity-probe\backup-api-pre-curvefix\` |
| 全量导出脚本 | `D:\sgames\fast-vfx\tools\unity-ref\dump-all-curves.ps1` |
| 漂移比对脚本 | `D:\sgames\fast-vfx\tools\unity-ref\compare-api-drift.mjs` |
| legacy 分类探针 | `Assets\Editor\LegacyResolveProbe.cs`（`Classify`，按 GUID 定位 + 组件计数） |
| legacy 归属核对 | `D:\sgames\fast-vfx\tools\unity-ref\check-legacy-canonical.mjs` |
| legacy 部署脚本 | `D:\sgames\fast-vfx\tools\unity-ref\deploy-legacy.mjs`（重导落地 + manifest 生成） |
| legacy 分类证据 | `D:\sgames\fast-vfx\docs\unity-probe\legacy-resolve.json` |
| 覆盖率审计脚本 | `D:\sgames\fast-vfx\tools\unity-ref\audit-api-curves.mjs`、`full-audit.mjs` |
| 逐曲线表生成 | `D:\sgames\fast-vfx\tools\unity-ref\report-curve-table.mjs` |

**本轮未改动**（硬约束核对见 §9）：`public/unity-presets/effects/*.vfx.json`、`src/`；未执行 `git add` / `git commit`；HEAD 仍为 `53b7f51`，staged 为 0。

---

## 2. 漏读点清单

> 行号：主链路 `BatchRenderVFX.cs` 行号为**编辑前**版本（依据旧备份行为与旧 api json 实测核对）；次路径 `VFXInspect.cs` 行号为当前文件直接读取。片段语义与旧代码逐字对应。

### 2.1 主链路 `BatchRenderVFX.cs`（实际写 `unity-api`）

| # | 位置（编辑前） | 旧代码片段 | 缺陷类型 |
| --- | --- | --- | --- |
| 1 | DumpSystems L365；helper `Range` L767 | `sb.Append(",\"gravity\":").Append(F(main.gravityModifier.constant, ic));`；`Range => "{\"mode\":...,\"min\":c.constantMin,\"max\":c.constantMax}"` | gravity 只取 `constant`，modifier 曲线轨未读；`Range` 只落 `mode/min/max`，不发 `curveMultiplier`、不落 min/max 曲线轨。 |
| 2 | DumpSystems L366 / L368–371 / L372 / L373 / L374 | `lifetime/size/sizeX/sizeY/sizeZ/delay/speed/startRotation` 全部走 `Range(...)` | 这些 `MinMaxCurve` 即便 `mode=Curve/TwoCurves`，旧导出也只有常量 min/max，k 帧整条丢失。 |
| 3 | DumpSystems L375；helper `MinMaxGrad` L770 | `MinMaxGrad => {"mode":..., "min":[...colorMin], "max":[...colorMax], "grad":{...}}` | 渐变双轨 `gradientMin/gradientMax` 未导出；`RandomColor/TwoColors` 等模式缺显式色轨。 |
| 4 | DumpSystems L376；helper `Grad` L780 | `Grad => {"c":Keys(gr.colorKeys), "a":AKeys(gr.alphaKeys)}` | 渐变旧轨 `c/a` 保留，但**完整 color/alpha keys 未独立落盘**；`Gradient.mode / colorSpace` 未读。 |
| 5 | DumpSystems L377；helper `ModuleGrad` L787 | `ModuleGrad => {"mode":..., "grad":Grad(...)}` | 同上；模块渐变只挂单 `gradient`，`gradientMin/gradientMax` 缺失。 |
| 6 | DumpSystems L378；helper `ModuleCurve` L805 | `var curve = c.curve; foreach (var k in curve.keys) keys.Add("[time,value,inTangent,outTangent]")` | ① 只取 `c.curve`，**`TwoCurves` 的 `c.curveMin` 轨整轨丢弃**；② k 帧丢 `inWeight/outWeight/weightedMode`；③ 无 `preWrapMode/postWrapMode`；④ 空曲线兜底用 `constantMin/constantMax` 塞两端点，与真实曲线不可区分；⑤ `curveMultiplier` 虽写入旧 `mult`，但未作为富字段落盘。 |
| 7 | DumpSystems L379 | `rotOL = ModuleCurve(ps.rotationOverLifetime.z, ic)` | 旋转生命周期**只读 z 轴**，x/y 轴与 `separateAxes` 未导出。 |
| 8 | DumpSystems L380；helper `VelCurve` L823 / `VelocityOL` L841 | `VelCurve` 同 `ModuleCurve` 的残缺；`VelocityOL` 仅 x/y/z | 速度生命周期缺 `orbitalX/Y/Z`、`orbitalOffsetX/Y/Z`、`radial`、`speedModifier` 通道；各通道同样丢权重/包裹模式/min 轨。 |
| 9 | DumpSystems L381–382 | `rate = F(em.rateOverTime.constant)`；`rateMultiplier = F(em.rateOverTimeMultiplier)` | 发射率只取常量；`rateOverTime` 曲线、`rateOverDistance` 及其 multiplier 未导出。 |
| 10 | 整段缺失 | 旧 DumpSystems 无对应 `Append` | 以下模块块**整段不存在**于旧 api：`forceOL`、`limitVelocityOL`、`trails`、`textureSheetAnimation`、`rotationBySpeed`、`sizeBySpeed`、`colorBySpeed`、`noise`；`velocityOL` 通道不全；`startSpeed` 别名、`startRotationX/Y/Z`、`gravityCurve`、`rotationOL` 三轴、`sizeOLAxes` 三轴、顶层 `moduleEnabled` 汇总均缺。 |

旧导出实测形态（修复前备份，复核一致）：

- `sizeOL = {"mode":1,"mult":1,"keys":[[0,0,0,1],[1,1,1,0]]}`：单轨、无 min/max 双轨、无 in/outWeight、无 wrapMode。
- `colorOL = {"mode":1,"grad":{"c":[[1,1,1,0],[1,1,1,1]],"a":[[1,0],[1,1]]}}`：仅两端点，中间 k 帧丢失。
- `velocityOL` 各通道 `{"mode":0,"min":0,"max":0,"mult":1,"keys":[]}`：常量无 keys 与「Curve 没读到」无法区分。
- `lifetime/size/startRotation/startColor` 仅 `{mode,min,max}`，无 keys。

### 2.2 次路径 `VFXInspect.cs`（不写 `unity-api`，同类缺陷留档）

`VFXInspect.cs` 是编辑器内另一套检查输出，不在本次 api 导出链路上；其曲线/渐变读取存在**同类残缺**，一并列出供后续清理：

| # | 位置 | 代码片段 | 缺陷 |
| --- | --- | --- | --- |
| 11 | `MM` L285–307 | `case Curve: CURVE(c.curve); case TwoCurves: CURVE(c.curveMin), CURVE(c.curveMax)` | 分模式分支未落 `constant/constantMin/constantMax` 显式值；`TwoConstants` 无曲线轨信息；`curveMultiplier` 仅在 Curve/TwoCurves 分支追加。 |
| 12 | `CURVE` L309–322 | `{"t":time,"v":value,"in":inTangent,"out":outTangent}` | k 帧丢 `inWeight/outWeight/weightedMode`；无 `preWrapMode/postWrapMode`；无 `length`。 |
| 13 | `GRAD` L324–344 | 按模式分支挂 `color/colorMin/colorMax/gradient/gradientMin/gradientMax` | 无 `modeName` 之外的 `colorSpace`；`TwoGradients` 双轨有读，但未与旧 `grad.c/a` 对齐。 |
| 14 | `GRADIENT` L346–366 | `colorKeys {t,c}`、`alphaKeys {t,a}`、`mode` | 丢 `colorSpace`；colorKey 未拆 `r/g/b/a` 独立字段。 |

> 本轮**未改动** `VFXInspect.cs`（不在 api 链路）；上述条目仅作缺陷登记。

---

## 3. 增量 schema 定义（向后兼容）

原则：**旧对象内先输出全部旧键，再追加新键**；转换器读取旧键的路径不受影响。数值沿用 `F(float)` 六位小数、Infinity/NaN 兜底 `99999` 的旧口径。

### 3.1 `MinMaxCurve` 富对象（`Range` / `ModuleCurve` / `VelCurve` 共用 `RichCurve`）

旧字段保留：
- `Range` 旧键：`mode`、`min`、`max`。
- `ModuleCurve` 旧键：`mode`、`mult`、`keys`。
- `VelCurve` 旧键：`mode`、`min`、`max`、`mult`、`keys`。

新增键（同一对象内追加）：

| 新键 | 类型 | 来源 | 说明 |
| --- | --- | --- | --- |
| `modeName` | string | `c.mode.ToString()` | `Constant / Curve / TwoConstants / TwoCurves`，消除「常量无 keys」与「Curve 没读到」的歧义。 |
| `curveMultiplier` | number | `c.curveMultiplier` | 曲线倍率，独立落盘（旧 `mult` 保留）。 |
| `constant` | number | `c.constant` | 显式常量值，`mode=Constant` 时即取值。 |
| `constantMin` | number | `c.constantMin` | 显式 min 常量。 |
| `constantMax` | number | `c.constantMax` | 显式 max 常量。 |
| `minCurve` | object \| null | `c.curveMin` | TwoCurves 的 min 轨；不可用时 `null`。 |
| `maxCurve` | object \| null | `c.curveMax`（Curve 模式即 `c.curve`） | max 轨。 |

### 3.2 `AnimationCurve` 轨道（`CurveJson`）

| 键 | 类型 | 来源 |
| --- | --- | --- |
| `length` | number | `cu.keys.Length` |
| `preWrap` | number | `(int)cu.preWrapMode` |
| `postWrap` | number | `(int)cu.postWrapMode` |
| `keys[]` | object[] | 每条关键帧：`t`=time、`v`=value、`inT`=inTangent、`outT`=outTangent、`inW`=inWeight、`outW`=outWeight、`weightedMode`=weightedMode |

`cu == null` 时整条轨道为 `null`（不再用常量值塞两端点伪装曲线）。

### 3.3 `MinMaxGradient` / `Gradient` 富对象（`RichGradient` / `GradientJson`）

旧字段保留：`MinMaxGrad` 的 `mode/min/max/grad`；`ModuleGrad` 的 `mode/grad`；`grad.c`（`[r,g,b,time]` 数组）、`grad.a`（`[alpha,time]` 数组）原样输出。

新增键：

| 新键 | 类型 | 来源 | 说明 |
| --- | --- | --- | --- |
| `modeName` | string | `g.mode.ToString()` | `Color / Gradient / TwoColors / TwoGradients / RandomColor` 等。 |
| `colorMin` | number[4] | `g.colorMin` | 显式 min 色轨。 |
| `colorMax` | number[4] | `g.colorMax` | 显式 max 色轨。 |
| `gradient` | object \| null | `g.gradient` | 主渐变完整轨道。 |
| `gradientMin` | object \| null | `g.gradientMin` | TwoGradients min 轨。 |
| `gradientMax` | object \| null | `g.gradientMax` | TwoGradients max 轨。 |
| `gradient.colorKeys[]` | object[] | `gr.colorKeys` | `{t,r,g,b,a}` 完整色键。 |
| `gradient.alphaKeys[]` | object[] | `gr.alphaKeys` | `{t,a}` 完整透明键。 |
| `gradient.mode` | string | `gr.mode.ToString()` | 渐变插值模式。 |
| `gradient.colorSpace` | string | `gr.colorSpace.ToString()` | 渐变色彩空间。 |

新旧等价性（实测 `10_mini_shock_nova_buff.json` · `FB_Lightning_yellow_add_Soft`）：旧 `grad.c` 的第 4 项 = 新 `colorKeys.t`，旧 `grad.a` 的第 2 项 = 新 `alphaKeys.t`，颜色/alpha 逐字段相等；旧 `grad.c/a` 由完整 keys 直接推导，本轮未改推导口径。

### 3.4 新增模块块与 `moduleEnabled`

每个 system 顶层新增：

- `moduleEnabled`：14 个模块的 `enabled` 汇总对象——`emission, shape, colorOverLifetime, sizeOverLifetime, rotationOverLifetime, velocityOverLifetime, forceOverLifetime, limitVelocityOverLifetime, trails, textureSheetAnimation, rotationBySpeed, sizeBySpeed, colorBySpeed, noise`。同块还保留早期部分 preset 已有的 8 键 `modules`（`emission/shape/colorOverLifetime/sizeOverLifetime/rotationOverLifetime/velocityOverLifetime/noise/trails`）；`moduleEnabled` 是其超集。旧备份中绝大多数系统本就无 `modules` 键，该块不参与零漂移比对。

新增/补齐模块块（块内首键 `enabled` 读对应 `Module.enabled`）：

| 块 | 关键字段（api 路径） |
| --- | --- |
| `forceOL` | `enabled, space, randomized, x, y, z`（三轴 `Range` 富曲线） |
| `limitVelocityOL` | `enabled, separateAxes, space, dampen, drag, limit, limitX, limitY, limitZ, multiplyDragByParticleSize, multiplyDragByParticleVelocity` |
| `trails` | `enabled, mode, ratio, lifetime, widthOverTrail, colorOverTrail, colorOverLifetime, dieWithParticles, sizeAffectsWidth, sizeAffectsLifetime, inheritParticleColor, ribbonCount, minVertexDistance, textureMode` |
| `textureSheetAnimation` | `enabled, mode, animation, timeMode, fps, numTilesX, numTilesY, rowMode, rowIndex, frameOverTime, startFrame, cycleCount, uvChannelMask, spriteCount, speedRange` |
| `rotationBySpeed` | `enabled, separateAxes, x, y, z, range` |
| `sizeBySpeed` | `enabled, separateAxes, size, x, y, z, range` |
| `colorBySpeed` | `enabled, color`（`MinMaxGradient` 富对象）`, range` |
| `noise` | `enabled, separateAxes, strength, strengthX/Y/Z, frequency, damping, octaveCount, octaveMultiplier, octaveScale, quality, scrollSpeed, remapEnabled, remap, remapX/Y/Z, positionAmount, rotationAmount, sizeAmount` |
| `rotationOL` | `enabled, separateAxes, x, y, z`（三轴富曲线；旧 `rotOL` 单 z 轨保留） |
| `sizeOLAxes` | `separateAxes, x, y, z`（三轴富曲线；旧 `sizeOL` 单轨保留） |
| 主模块补齐 | `gravityCurve`（`Range(main.gravityModifier)`，旧标量 `gravity` 保留）、`startSpeed`（`Range` 别名，旧 `speed` 保留）、`startRotationX/Y/Z`、`rateOverTime`、`rateOverDistance`、`rateOverDistanceMultiplier` |

> 口径说明：任务清单中的 `tiles` 在导出里拆成 `numTilesX / numTilesY` 两个维度键（Unity 无单一 `tiles` 公共属性）；`useRandomRow` 在 2022.3 为 obsolete 成员，未导出。

### 3.5 向后兼容：转换器依赖的旧字段保留对照

| 转换器读取的旧路径 | 状态 | 本轮处理 |
| --- | --- | --- |
| `sizeOL.{mode,mult,keys}` | 保留 | `ModuleCurve` 旧键原样输出，追加富字段。 |
| `colorOL.{mode,grad:{c,a}}` | 保留 | `ModuleGrad` 旧 `grad.c/a` 原样输出，追加完整 keys。 |
| `rotOL.{mode,mult,keys}` | 保留 | z 单轨旧键不动，另出 `rotationOL` 三轴。 |
| `velocityOL.<channel>.{mode,min,max,mult,keys}` | 保留 | `VelCurve` 旧键不动，追加富字段；通道补全。 |
| `rate`、`rateMultiplier` | 保留 | 旧标量不动，另出 `rateOverTime/rateOverDistance`。 |
| `lifetime/size/sizeX/Y/Z/delay/speed/startRotation.{mode,min,max}` | 保留 | `Range` 旧键不动，追加富曲线。 |
| `startColor.{mode,min,max,grad}` | 保留 | `MinMaxGrad` 旧键不动，追加富渐变。 |
| `gravity` 标量 | 保留 | 另出 `gravityCurve`。 |
| `shape.*`、`render.*`、`mats` | 未改 | 不在本轮曲线范围内。 |

---

## 4. 公共 API 反射取证（可达性 / 不可用项证据）

反射探针：`Assets\Editor\ApiReflectProbe.cs`，batchmode 入口 `ApiReflectProbe.Dump`，结果落 `D:\sgames\fast-vfx\docs\unity-probe\api-reflect.json`（编辑器版本字段 `2022.3.62t18`）。

探测范围：15 个粒子模块（`main, emission, shape, colorOverLifetime, sizeOverLifetime, rotationOverLifetime, velocityOverLifetime, forceOverLifetime, limitVelocityOverLifetime, trails, textureSheetAnimation, rotationBySpeed, sizeBySpeed, colorBySpeed, noise`）+ 4 个值类型（`MinMaxCurve, MinMaxGradient, AnimationCurve, Gradient`）。

取证结论：

- **`MinMaxCurve` 可读成员**：`mode, curveMultiplier, curve, curveMin, curveMax, constant, constantMin, constantMax, curveScalar`（反射 `canRead: true` 全部成立）。
- **`MinMaxGradient` 可读成员**：`mode, color, colorMin, colorMax, gradient, gradientMin, gradientMax`。
- **`AnimationCurve` 可读成员**：`keys, length, preWrapMode, postWrapMode`。
- **`Gradient` 可读成员**：`colorKeys, alphaKeys, mode, colorSpace`。
- 15 个模块的目标属性反射枚举中**无 `canRead:false` 项**。

### 4.1 该版本无公共 API 的唯一项（既有遗留，非本轮新发现）

| 字段 | 证据 | 处理 |
| --- | --- | --- |
| `ShapeModule.orbitalOffset` | 反射枚举 `ShapeModule` 全部 48 个属性，名称含 `orbit` 的属性为**空数组**；`GetProperty("orbitalOffset", Public|Instance)` 返回 `null`。轨道中心偏移在 Unity 中属于 `VelocityModule.orbitalOffsetX/Y/Z`（已在 `velocityOL.orbitalOffsetX/Y/Z` 导出），不属于 `ShapeModule`。 | 沿用既有 `supported:false` 写法：`{"supported":false,"reason":"ShapeModule 公共 API 无 orbitalOffset 属性；轨道中心偏移属于 VelocityModule.orbitalOffsetX/Y/Z","apiOrbitProperties":[]}`。 |

### 4.2 分类计数（导出成功 / YAML 兜底 / 该版本无 API）

| 分类 | 数量 | 说明 |
| --- | --- | --- |
| 公共 API 导出成功 | 全部目标曲线/渐变字段（见 §6 槽位统计） | 反射可达，直接读模块属性与值类型成员。 |
| YAML 兜底 | **0** | 本轮无任何字段需要回退序列化 YAML；未编写 YAML 解析路径。 |
| 该版本无公共 API | **1**（`ShapeModule.orbitalOffset`，既有遗留） | 反射 null 证据见 §4.1；`velocityOL.orbitalOffsetX/Y/Z` 由公共 API 正常导出。 |

> 未出现「Unity 没导出」式结论：每个目标字段要么有反射可读证据，要么明确标注为版本无 API 并附属性名/反射返回。

---

## 5. 自证与回归

### 5.1 单 preset：`1) Character Speed Buff Loop`（11 个 system）

- batchmode 单 preset 隔离导出至 `docs\unity-probe\api-test\1_character_speed_buff_loop.json`。
- 逐系统逐曲线字段 `mode / minKeys / maxKeys / mult` 表：`docs\unity-probe\speed-buff-loop-curves.md`（生成器 `report-curve-table.mjs`）。
- 表内统计：**systems=11，curveFields=539**；`Curve` 轨 `maxKeys=2` 且带完整权重/包裹模式；`Constant` 轨 `minKeys/maxKeys=-`（富对象内 `minCurve/maxCurve=null`）。
- 导出命令（单 preset 隔离）：

```powershell
& 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe' -batchmode -quit `
  -projectPath 'D:\unity-editor\projects\VFXRef' `
  -executeMethod VFXBatchRenderer.DumpSystems `
  -vfxDump 'D:\sgames\fast-vfx\docs\unity-probe\api-test' `
  -vfxOnly '1) Character Speed Buff Loop' `
  -logFile 'D:\unity-editor\dump-single.log'
```

### 5.2 三 preset 通用性回归（含 `Simple_Flames`）

| preset | systems | 备注 |
| --- | --- | --- |
| `1_character_speed_buff_loop` | 11 | 主验证 preset。 |
| `simple_flames`（`Simple_Flames`） | 4 | 任务指定必含。 |
| `arpg_arcane_aura` | 11 | 第二包素材通用性抽查。 |
| `1_lightning_nova`（隔离会话，`api-test2`） | 22 | 单 prefab 隔离导出，验证批量会话之外的轨道解析。 |

三 preset 审计（`docs\unity-probe\audit-test.json`）：

- 曲线槽位 **1638**：Constant 1134、Curve 317、TwoConstants 184、TwoCurves 3；`curveWithKeys` 320；`missingWrap=0`、`missingWeights=0`。
- 渐变槽位 **130**：Color 75、Gradient 54、TwoColors 1；`fullColorKeys=54`、`fullAlphaKeys=54`；旧 `grad` 保留 54。

旧值比对（`docs\unity-probe\drift-test.json`，旧备份 vs 测试目录）：

- 比对文件 3；旧叶子节点 **5127**；目录内漂移 **0**（`drift` 列表中 666 条均为「测试目录只放 3 个文件，其余旧文件缺文件」的目录差异，非数值漂移）；旧轨道字段硬检查缺失 **0**。

双轨 TwoCurves 样例（隔离扫描全库）：`10_simple_explotion` · `Flecks_Shiny_Alpha` · `velocityOL.orbitalX`，`minKeys=2 / maxKeys=2 / mult=1`；同系统 `orbitalY`(2/2/1)、`orbitalZ`(2/2/4)。

### 5.3 全量旧值零漂移

比对脚本：`compare-api-drift.mjs`（递归旧键；新键忽略；数值容差 1e-6；数组下标对齐）；全量审计：`full-audit.mjs` → `docs\unity-probe\full-audit.json`；明细 `docs\unity-probe\drift-full.json`。

| 指标 | 数值 |
| --- | --- |
| 旧备份文件 / 现网文件 | 669 / 669 |
| 实际比对重导文件 `comparedFiles` | **665**（4 个 slug 冲突文件保留旧备份，见 §7） |
| 旧叶子节点总数（drift-full） | 2,716,937 |
| 非 mesh 漂移 `other` | **0** |
| mesh 相关漂移条目 | 448（全部为 `render.mesh` 键层级，非曲线/渐变字段） |
| 按 `slug#systemName` 网格 guid 丢失 | **0**（`meshOld=3549` 系统 / `meshNew=4101` 系统，`lost=0`） |

448 条 `render.mesh` 漂移的定性：

- 全部落在 `render` 块，不在本轮曲线任务范围；旧备份与现网脚本之间本就存在 render 块的 schema 演进（新脚本多 `renderModeName/alignmentName/cameraVelocityScale/minParticleSize` 等附加键，属增量）。
- 按文件内网格 guid 集合比对：旧真实 guid 在同文件新导出中**均仍存在**（`realGuidLost=0`）；条目来自同名下重复系统 / 系统顺序差异导致的下标对齐误报，以及 `.asset` 后缀、子网格选择名（`PolarCord_InOut` vs `PolarCords`）等命名差异。
- 隔离单跑诊断（`docs\unity-probe\mesh-diag.json`，`MeshDiag.Run -prefab <path> -vfxOut <json>`）：asset-direct 与 instantiated 两条路径在隔离会话均能解析出 `TwistyRing_Inner / Sphere / CaracolSphere` 等网格；批量会话（10 prefab/块）中部分系统网格解析为 null、键被省略。该现象是**批量会话网格对象存活/实例化时序**问题，不是曲线读取问题；本报告不把它记为曲线漏读，留待 render 块专项处理。

### 5.4 旧轨道字段硬检查

`compare-api-drift.mjs` §75–87 对每个 system 强制检查：`sizeOL.keys` 数组存在；`colorOL.grad.c / grad.a` 数组存在；`velocityOL.x` 含 `mode/min/max/mult`。

- 665 个 rich 重导文件：缺失 **0**。
- 39 条缺失记录全部属于 4 个保留 legacy slug 文件（`water_slash / 1_melee_hit / 1_slash / 2_projectile_hit`）；这些文件在旧备份中即无 `velocityOL` 块（更早 schema），本轮按冲突处理原样保留，与备份 hash 一致（§7.2），非本轮回归。

---

## 6. 逐字段导出覆盖率（全量 665 rich 文件 + 4 legacy 保留文件）

数据源：`docs\unity-probe\full-audit.json`（`curveStat / gradStat / moduleEnabled`）。

### 6.1 曲线槽位

| 指标 | 数值 |
| --- | --- |
| 曲线槽位总数 `total` | 1,139,840 |
| `Constant` | 773,811 |
| `Curve` | 237,460 |
| `TwoConstants` | 127,476 |
| `TwoCurves`（modeName 富对象） | 703 |
| 旧 legacy 原始 mode 槽位（仅 4 个保留文件） | 390（mode 0:256 / 1:42 / 2:1 / 3:91） |
| 带 k 帧曲线 `curveWithKeys` | 238,148 |
| TwoCurves 计数（含 legacy 1 条） | 704 |
| TwoCurves min 轨有 keys | 697 |
| TwoCurves max 轨有 keys | 703 |
| 缺 wrapMode 字段 | **0** |
| 缺 in/outWeight 字段 | **0** |

空轨说明：非保留文件内扫描到 **6 条** `minCurve` 空轨（`keys.length=0`，max 轨 2 帧），集中在 3 个 poison 投射物 prefab 的 `sizeOLAxes.y/z`：

- `arpg_poison_arrow_projectile` · `Parent` · `sizeOLAxes.y` / `sizeOLAxes.z`
- `arpg_poison_liquid_projectile` · `Parent` · `sizeOLAxes.y` / `sizeOLAxes.z`
- `arpg_poison_missile_attack` · `Parent` · `sizeOLAxes.y` / `sizeOLAxes.z`

这些是源资产里 `curveMin` 即为空 `AnimationCurve`（Unity 返回 `length=0`），探针如实落 `length:0, keys:[]`，**不是漏读**；其余 1 条 min 空轨与 1 条 max 空轨位于 4 个 legacy 保留文件内（旧 schema 无 min/maxCurve 字段）。

### 6.2 渐变槽位

| 指标 | 数值 |
| --- | --- |
| 渐变槽位总数 `total` | 87,728 |
| `Color` | 51,057 |
| `Gradient` | 35,482 |
| `TwoGradients` | 274 |
| `TwoColors` | 768 |
| `RandomColor` | 69 |
| 旧 legacy 原始 mode 槽位（仅 4 个保留文件） | 78（mode 0:37 / 1:40 / 2:1） |
| 完整 `colorKeys` 轨道 | 35,825 |
| 完整 `alphaKeys` 轨道 | 35,825 |
| 旧 `grad.c/a` 保留 | 35,865 |

### 6.3 模块启用计数（`moduleEnabled` 中 `true` 的系统数）

| 模块 | 启用系统数 |
| --- | --- |
| emission | 15,939 |
| shape | 5,872 |
| colorOverLifetime | 15,148 |
| sizeOverLifetime | 12,387 |
| rotationOverLifetime | 2,851 |
| velocityOverLifetime | 6,818 |
| forceOverLifetime | 4 |
| limitVelocityOverLifetime | 701 |
| trails | 275 |
| textureSheetAnimation | 4,619 |
| rotationBySpeed | 194 |
| sizeBySpeed | 0 |
| colorBySpeed | 0 |
| noise | 1,800 |

> `sizeBySpeed / colorBySpeed` 块已随 schema 导出（17,530 个 rich 系统均带块对象，`enabled=false`），本素材库无启用实例；`forceOverLifetime` 仅 4 个系统启用。

### 6.4 新模块块覆盖（rich 17,530 系统）

`forceOL / limitVelocityOL / trails / textureSheetAnimation / rotationBySpeed / sizeBySpeed / colorBySpeed / noise / rotationOL / sizeOLAxes / velocityOL / gravityCurve / rateOverTime / rateOverDistance / startSpeed` 块在全部 17,530 个 rich 系统上存在；39 个 legacy 系统（4 个保留 slug）为旧 schema，无这些块。

---

## 7. 全量导出进度与复跑命令

### 7.1 实际进度（`docs\unity-probe\dump-progress.json`）

| 项 | 值 |
| --- | --- |
| startedAt | 2026-11-26T15:15:05 |
| finishedAt | 2026-11-26T16:01:28 |
| 计划重导 total（排除冲突 slug） | 665 |
| 批次大小 `chunkSize` | 10 |
| 批次总数 `chunks` | 67 |
| 完成 `done` | **665** |
| 跳过 `skipped` | 0 |
| 失败 `failed` | **[]（0）** |
| 保留 slug `keptSlugs` | `water_slash`、`1_melee_hit`、`1_slash`、`2_projectile_hit` |

### 7.2 4 个 slug 冲突文件的处理

全库 673 个 prefab 经 slug 去重后为 669 个文件；其中 4 个 slug 各对应两个不同包的同名 prefab（`docs\unity-probe\slug-collisions.json`），旧备份的归属无法由 API 重放判定：

| slug | 旧备份归属 prefab |
| --- | --- |
| `water_slash` | `ARPG Realistic Water FX/Water_Slash.prefab` |
| `1_melee_hit` | `ARPG Realistic Lightning Starter Kit/Simple/1) Melee Hit.prefab` |
| `1_slash` | `ARPG Realistic Lightning Starter Kit/Simple/1) slash.prefab` |
| `2_projectile_hit` | `ARPG Realistic Mana theme pack/Simple/2) Projectile Hit.prefab` |

处理：脚本将这 4 个 slug 排除出重导，跑完后从旧备份恢复；现网文件与备份 SHA 一致（`water_slash / 1_melee_hit / 1_slash / 2_projectile_hit` 均 `True`）。

### 7.3 复跑命令

全量（分批、含占用检查与进度落盘）：

```powershell
pwsh D:\sgames\fast-vfx\tools\unity-ref\dump-all-curves.ps1
# 可选参数：-ChunkSize 15  -Resume  -Only "Simple_Flames,ARPG_Arcane_Aura"  -From 0 -To 999
```

脚本行为：

1. 占用检查：枚举路径匹配 `*\Editor\Tuanjie.exe` 的进程；存在则报错退出，不启动 batchmode（hub 启动器 `Tuanjie Cowork\hub\tuanjie.exe` 不计占用）；清理残留 `Temp\UnityLockfile`。
2. 清单口径与 `DumpSystems` 一致：`Assets` 下递归 `*.prefab`，按文件名排序去重；排除 `KeepSlugs`。
3. 每批 ≤ `ChunkSize` 个 prefab，调用：

```powershell
& 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe' -batchmode -quit `
  -projectPath 'D:\unity-editor\projects\VFXRef' `
  -executeMethod VFXBatchRenderer.DumpSystems `
  -vfxDump 'D:\sgames\fast-vfx\public\unity-presets\unity-api' `
  -vfxOnly '<批次逗号分隔 prefab 名>' `
  -logFile 'D:\unity-editor\dump-chunk<N>.log'
```

4. 每批后按输出 json 是否存在登记 `done/failed`，进度写 `dump-progress.json`；结束后恢复 4 个冲突 slug。

审计复跑：

```powershell
node D:\sgames\fast-vfx\tools\unity-ref\full-audit.mjs
node D:\sgames\fast-vfx\tools\unity-ref\compare-api-drift.mjs `
  D:\sgames\fast-vfx\docs\unity-probe\backup-api-pre-curvefix `
  D:\sgames\fast-vfx\public\unity-presets\unity-api `
  --json D:\sgames\fast-vfx\docs\unity-probe\drift-full.json
```

### 7.4 进度如实声明

- 本轮**已完成全量 665 个重导**，0 失败；不存在「部分批次未跑」的欠账。
- 4 个冲突 slug 与 1 个非粒子道具已在 §10 收尾：冲突两侧按 GUID 分别落地为 plain slug 与 `<slug>__<guid8>.json`，映射登记 `unity-api/manifest.json`；canonical 侧旧值零漂移。
- render 块的批量会话网格解析问题（§5.3）未在本轮修复，仅作登记。

---

## 8. 证据指针与已知边界

### 8.1 证据文件（绝对路径）

| 证据 | 路径 |
| --- | --- |
| 反射属性清单 | `D:\sgames\fast-vfx\docs\unity-probe\api-reflect.json` |
| 网格隔离诊断 | `D:\sgames\fast-vfx\docs\unity-probe\mesh-diag.json` |
| slug 冲突清单 | `D:\sgames\fast-vfx\docs\unity-probe\slug-collisions.json` |
| 全量导出进度 | `D:\sgames\fast-vfx\docs\unity-probe\dump-progress.json` |
| 全量审计（漂移 + 覆盖率 + mesh） | `D:\sgames\fast-vfx\docs\unity-probe\full-audit.json` |
| 全量漂移明细 | `D:\sgames\fast-vfx\docs\unity-probe\drift-full.json` |
| legacy 分类证据（9 GUID） | `D:\sgames\fast-vfx\docs\unity-probe\legacy-resolve.json` |
| legacy 重导暂存（8 rich） | `D:\sgames\fast-vfx\docs\unity-probe\api-legacy\` |
| slug → 文件映射索引 | `D:\sgames\fast-vfx\public\unity-presets\unity-api\manifest.json` |
| 三 preset 审计 | `D:\sgames\fast-vfx\docs\unity-probe\audit-test.json` |
| 三 preset 漂移 | `D:\sgames\fast-vfx\docs\unity-probe\drift-test.json` |
| 单 preset 逐曲线表 | `D:\sgames\fast-vfx\docs\unity-probe\speed-buff-loop-curves.md` |
| 旧备份基线 | `D:\sgames\fast-vfx\docs\unity-probe\backup-api-pre-curvefix\` |
| 模块反射 + mesh 轴证据 | `D:\sgames\fast-vfx\docs\unity-probe\mesh-axis.json` |
| 逐粒子快照报告 | `D:\sgames\fast-vfx\docs\unity-probe\particle-snapshot-probe.md` |
| 逐粒子快照产物 | `D:\sgames\fast-vfx\docs\unity-probe\particle-snapshots\` |

### 8.2 已知边界

1. **render 块不在本轮范围**：448 条 `render.mesh` 相关条目为批量会话网格解析/命名差异，按文件 guid 集 0 丢失；隔离单跑可正常解析。留待 render 专项。
2. **legacy 5 文件已收尾**（§10）：4 个冲突 slug 两侧全部 rich 重导，1 个 chest 标记 `nonParticle:true`；旧 `velocityOL` 缺失的 39 条硬检查记录已随重导消失，`missingRequired = 0`。
3. **空轨曲线**：6 条 poison 投射物 `sizeOLAxes.y/z` 的 min 轨在源资产即为空；未用常量值伪装曲线。
4. **`tiles` 键拆分**：tas 网格维度以 `numTilesX/numTilesY` 导出，无单一 `tiles` 公共属性。
5. **`useRandomRow`**：2022.3 obsolete 成员，未导出；`rowMode/rowIndex` 已导出。

---

## 9. 硬约束核对

| 约束 | 核对结果 |
| --- | --- |
| 不改 `public/unity-presets/effects/*.vfx.json` | 本轮未写入该目录（目录内既有改动属另一任务线，非本轮产生）。 |
| 不改 `src/` | 本轮未写入 `src/`。 |
| 不 git add / commit，HEAD 保持 `53b7f51`，staged 为 0 | 已核实：HEAD `53b7f512c08b7580198512efe5340e5ede649423`；`git diff --cached` 为空；本轮新增脚本均为 untracked，未暂存。 |
| Unity 工程改动只在 `Assets/Editor/*.cs` | 改动：`BatchRenderVFX.cs`（富 schema + 补齐模块 + `-vfxGuids` 显式 GUID 模式）；新增探针 `ApiReflectProbe.cs`、`MeshDiag.cs`、`LegacyResolveProbe.cs`；未动工程其他目录。 |
| 可重复跑、不破坏现有 BatchRenderVFX 出图功能 | 渲染链路 `RenderFrames / FrameFromParticles / EnsureURP / DefaultParticleMat` 未改；DumpSystems 旧输出键全部保留；脚本支持 `-Resume` 重复跑。 |
| batchmode 前确认无编辑器进程占用 | 脚本 `dump-all-curves.ps1` 内置占用检查（路径匹配 `*\Editor\Tuanjie.exe`）；跑批期间无残留编辑器进程。 |
| 产物路径用绝对路径回报 | 本报告 §1 / §8.1 均为绝对路径。 |

---

## 10. legacy 5 文件处置

### 10.1 背景

首轮曲线导出收尾后，仍有 5 个 `unity-api` 文件只落了 transform 字段、无粒子模块块，转换侧因此产生 2,184 条 `export-missing`：

- 4 个同名 prefab slug 冲突：`water_slash`、`1_melee_hit`、`1_slash`、`2_projectile_hit`（既有冲突清单 `slug-collisions.json` 共 4 组、每组 2 个 prefab，合计 8 个）；
- 1 个道具 `sm_chest_wooden_e_withcoins`，旧 dump 为 `systems: []`。

定位一律走 **GUID**（`AssetDatabase.GUIDToAssetPath`），不按名字猜；探针 `Assets/Editor/LegacyResolveProbe.cs` 枚举 `GetComponentsInChildren<ParticleSystem>(true)` 计数、反射列出全部组件类型名（含 `VisualEffect` 识别），结果落 `docs/unity-probe/legacy-resolve.json`。

### 10.2 GUID 定位与分类证据

| live slug | GUID 前 8 | prefab 路径（工程内） | PS | Renderer | 组件类型 | 处置结论 |
| --- | --- | --- | --- | --- | --- | --- |
| `water_slash`（canonical） | `be4f9162` | `ARPG Realistic Water FX/Water_Slash.prefab` | 8 | 8 | Transform, ParticleSystem, ParticleSystemRenderer, DistortionGrabber | rich 重导 → `water_slash.json` |
| `water_slash`（另一侧） | `81dc74d3` | `ARPG Realistic Ice and Water pack/Water/Water_Slash.prefab` | 12 | 12 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `water_slash__81dc74d3.json` |
| `1_melee_hit`（canonical） | `7e7e10d7` | `ARPG Realistic Lightning Starter Kit/Simple/1) Melee Hit.prefab` | 9 | 9 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `1_melee_hit.json` |
| `1_melee_hit`（另一侧） | `6bda183d` | `ARPG Realistic Mana theme pack/Simple/1) Melee hit.prefab` | 12 | 12 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `1_melee_hit__6bda183d.json` |
| `1_slash`（canonical） | `30d2286d` | `ARPG Realistic Lightning Starter Kit/Simple/1) slash.prefab` | 9 | 9 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `1_slash.json` |
| `1_slash`（另一侧） | `411a16b0` | `ARPG Realistic Mana theme pack/Simple/1) Slash.prefab` | 12 | 12 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `1_slash__411a16b0.json` |
| `2_projectile_hit`（canonical） | `0ff52f29` | `ARPG Realistic Mana theme pack/Simple/2) Projectile Hit.prefab` | 13 | 13 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `2_projectile_hit.json` |
| `2_projectile_hit`（另一侧） | `16486c4b` | `ARPG Realistic Lightning Starter Kit/Simple/2) Projectile Hit.prefab` | 16 | 16 | Transform, ParticleSystem, ParticleSystemRenderer | rich 重导 → `2_projectile_hit__16486c4b.json` |
| `sm_chest_wooden_e_withcoins` | `4ce4b0e7` | `Assets/Piloto Studio/TreasurePack_PBR/Prefabs/SM_Chest_Wooden_E_WithCoins.prefab` | 0 | 0 | Transform, MeshFilter, MeshRenderer | **nonParticle** |

说明：

- 8 个 FX prefab 均含 `ParticleSystem` + `ParticleSystemRenderer`，**不是**路径/GUID 解析失败；旧空壳只是未走新导出器。
- chest 的 0 system 是资产本身不含粒子：PS 计数 0、Renderer 0、无 `VisualEffect`，仅静态网格组件；不属于 slug 冲突，也不是解析失败。
- canonical 归属：旧备份 systems 数（8/9/9/13）与 `be4f/7e7e/30d2/0ff5` 一一对应；`check-legacy-canonical.mjs` 复核 4 个 canonical 侧共 6,036 条旧叶子，**drift = 0**。

### 10.3 冲突落地方式与映射登记

- canonical（旧备份归属侧）写回不冲突的 plain 文件名 `<slug>.json`；另一侧落地为 `<slug>__<guid前8>.json`，json 内嵌完整 `guid` 字段。
- 映射登记在 `public/unity-presets/unity-api/manifest.json`：

```json
"entries": {
  "<slug>": {
    "canonical":   { "file": "<slug>.json", "guid": "<full guid>", "prefab": "...", "systemCount": 8, "nonParticle": false },
    "duplicates": [ { "file": "<slug>__<guid8>.json", "guid": "<full guid>", "prefab": "...", "systemCount": 12 } ]
  }
}
```

- 部署脚本：`tools/unity-ref/deploy-legacy.mjs`（支持 `--dry`）；先按 GUID 从暂存目录 `docs/unity-probe/api-legacy/` 复制，再扫描 live 目录生成 manifest。
- 本轮**无新增 slug 冲突**；4 个 `__guid8` 文件即上述另一侧，manifest 已归入对应 slug 的 `duplicates`。

### 10.4 逐文件结论

| # | live 文件 | 结论 | system 数 | GUID |
| --- | --- | --- | --- | --- |
| 1 | `water_slash.json` | 重导成功（rich，含 `moduleEnabled` / `modules` / 全部曲线字段） | 8 | `be4f91627e0463840bd5027aba973144` |
| 2 | `1_melee_hit.json` | 重导成功（rich） | 9 | `7e7e10d7363b46649a758fb193da968d` |
| 3 | `1_slash.json` | 重导成功（rich） | 9 | `30d2286d8179ea94f92f38171eecf5e6` |
| 4 | `2_projectile_hit.json` | 重导成功（rich） | 13 | `0ff52f29d38582d46bb0855b9b5e2ebc` |
| 5 | `sm_chest_wooden_e_withcoins.json` | 确为非粒子：无 PS / Renderer / VFX 组件，仅 Transform/MeshFilter/MeshRenderer | 0 | `4ce4b0e75a6979a4887db5957172bdcd` |

### 10.5 非粒子字段约定（交转换线）

chest 落盘结构：

```json
{
  "prefab": "Assets/Piloto Studio/TreasurePack_PBR/Prefabs/SM_Chest_Wooden_E_WithCoins.prefab",
  "id": "sm_chest_wooden_e_withcoins",
  "guid": "4ce4b0e75a6979a4887db5957172bdcd",
  "systems": [],
  "nonParticle": true,
  "reason": "prefab 内无 ParticleSystem / ParticleSystemRenderer / VFX VisualEffect 组件（Unity API GetComponentsInChildren 计数均为 0）；仅含 Transform/MeshFilter/MeshRenderer，为静态道具，不是粒子特效。",
  "components": ["Transform", "MeshFilter", "MeshRenderer"]
}
```

转换侧约定：

- `nonParticle: true` 且 `systems: []`：跳过粒子参数装配，**不得再报 `export-missing`**；`reason / components` 供排查留痕。
- rich 文件与全库 schema 一致，转换器按 `systems[]` 消费；查冲突另一侧先读 `manifest.json` 的 `duplicates[]`。

### 10.6 复跑校验结果

- 全库漂移（旧备份 vs live，`compare-api-drift.mjs`）：compared **669** 文件，旧叶子 **2,716,933**；drift **452** 条全部为 `render.mesh / render.meshGuid`（既有批量会话网格解析问题，见 §8.2-1），**非 mesh 漂移 0**；`missingRequired` 由 39 降为 **0**。
- 全量审计（`full-audit.mjs`，KEEP_SLUGS 已清空）：**674** 个 json（669 plain + 4 duplicates + 1 manifest），**17,621** 个 system；网格按文件 guid 集丢失 **0**。
- 曲线槽位 **1,145,365**：Constant 777,816 / Curve 238,702 / TwoConstants 128,140 / TwoCurves 707；渐变 **88,105**。
- 部署后扫描：无 `moduleEnabled` 的 legacy system **0** 个；`nonParticle` 标记 **1** 个；duplicate 文件 **4** 个。
- git：未 `git add` / `git commit`；HEAD `53b7f512c08b7580198512efe5340e5ede649423`，staged 为 0。

---

## 11. trails 字段补全与反射取证

### 11.1 反射清单（不靠名字猜）

探针 `Assets/Editor/AxisReflectProbe.cs` 反射两个模块的全部公共属性名 + 枚举真值，证据落 `docs/unity-probe/mesh-axis.json`。

**`TrailModule` 公共属性（22 项，2022.3.62t18 实测）**：

`enabled, mode, ratio, lifetime, lifetimeMultiplier, minVertexDistance, textureMode, textureScale, worldSpace, dieWithParticles, sizeAffectsWidth, sizeAffectsLifetime, inheritParticleColor, colorOverLifetime, widthOverTrail, widthOverTrailMultiplier, colorOverTrail, generateLightingData, ribbonCount, shadowBias, splitSubEmitterRibbons, attachRibbonsToTransform`。

- **不存在** `alignment`、`attached` 两个常被误猜的属性；trail 的对齐由 `textureMode` 控制，没有独立的 `alignment` 槽。
- 枚举真值：`ParticleSystemTrailMode = [PerParticle, Ribbon]`；`ParticleSystemTrailTextureMode = [Stretch, Tile, DistributePerSegment, RepeatPerSegment, Static]`。

**`VelocityOverLifetimeModule` 公共属性（24 项）**：`enabled, x, y, z, xMultiplier, yMultiplier, zMultiplier, orbitalX, orbitalY, orbitalZ, orbitalXMultiplier, orbitalYMultiplier, orbitalZMultiplier, orbitalOffsetX, orbitalOffsetY, orbitalOffsetZ, orbitalOffsetXMultiplier, orbitalOffsetYMultiplier, orbitalOffsetZMultiplier, radial, radialMultiplier, speedModifier, speedModifierMultiplier, space`。

- 反射结果 `hasSpeedRange: false`：**velocityOL 没有 `speedRange`**；随速度插值的区间只属于 `SizeBySpeed / RotationBySpeed / ColorBySpeed / TAS`，不得往 velocityOL 上挂 by-speed 范围字段。

### 11.2 导出器补全的 trails 块新键（旧键语义不动）

`BatchRenderVFX.cs` trails 块在既有 `enabled/mode/ratio/lifetime/widthOverTrail/colorOverTrail/colorOverLifetime/dieWithParticles/sizeAffectsWidth/sizeAffectsLifetime/inheritParticleColor/ribbonCount/minVertexDistance/textureMode` 之外，本轮补齐：

| 新键 | 类型 | 来源 |
| --- | --- | --- |
| `worldSpace` | bool | `trails.worldSpace` |
| `textureScale` | Vector2 | `trails.textureScale` |
| `generateLightingData` | bool | `trails.generateLightingData` |
| `attachRibbonsToTransform` | bool | `trails.attachRibbonsToTransform` |

- `lifetime` / `widthOverTrail` 走既有 `Range`（`MinMaxCurve` 富对象：双轨 `minCurve/maxCurve` + `constant` 等）；`colorOverTrail` / `colorOverLifetime` 走既有 `MinMaxGrad`（双轨 gradient + 完整 colorKeys/alphaKeys）。未改任何旧字段原名原值。

### 11.3 全库 trails 扫描（live `unity-api`，275 个 trails-on 系统）

| 指标 | 数量 | 口径 |
| --- | --- | --- |
| `trails.enabled = true` | 275 | 全库 system 扫描 |
| `widthOverTrail` 曲线/双轨模式 | 86 | `modeName ∈ {Curve, TwoCurves}` |
| `widthOverTrail` 关键帧 >2 | 47 | max/min 轨任一 `keys.length > 2` |
| `lifetime` 关键帧 >2 | 28 | 同上 |
| `colorOverTrail` colorKeys >2 | 89 | `gradient.colorKeys.length > 2` |
| `TwoCurves`（宽度双轨） | 0 | 宽度槽位无双轨实例 |

枚举取值实测：`mode` ∈ `{PerParticle, Ribbon}`；`textureMode` ∈ `{Stretch, Tile}`（后三种纹理模式本包资产未使用）；`worldSpace` ∈ `{false, true}`。

三条 `widthOverTrail` 非平凡曲线样例（maxCurve keys，`(t, v)`）：

| 文件 / 系统 | keys |
| --- | --- |
| `7_character_crit_buff.json` / `Flecks_Shiny_Additive` | `(0, 0.57), (0.13, 0.979), (1, 0.535)` |
| `arpg_arcane_aura.json` / `Trails` | `(0, 0.26), (0.338, 0.65), (1, 1)` |
| `arpg_arcane_projectile_orb_small.json` / `Dot` | `(0, 0.66), (0.178, 0.954), (1, 0.558)` |

---

## 12. Mesh 三轴探针与既有模块字段复核

### 12.1 两参考 mesh 的几何包围盒（`mesh-axis.json`）

| Mesh | GUID | 顶点 | bounds size X/Y/Z | 最薄轴 | 最薄/最厚 |
| --- | --- | --- | --- | --- | --- |
| `SpiralMesh.fbx` (`Spiral`) | `e6a4803e…0e649423` | 264 | 1.60053 / 1.98719 / 1.435748 | Z | 0.72 |
| `fbx_sphereSpiral_004.fbx` | `5d14a3a5…1300` | 296 | 0.009967 / 0.009967 / 0.004984 | Z | 0.50 |

- `SpiralMesh` 三轴近各向同性（最薄轴 Z=1.436，最厚轴 Y=1.987，比值 ≈0.72），**不存在真正的薄片几何轴**；bounds center `(0.113446, 1, -0.242213)`，原点在网格底部。观感上的「螺旋薄片」来自螺旋走线的顶点分布与 UV/贴图 alpha，不是几何被压薄。转换器做 `size3D` 轴映射时，不应把 Y 轴强行折到一个薄几何轴上。
- `fbx_sphereSpiral_004` 整体接近一个点（量级 0.01），三轴都很小，Z 略薄；映射时按近点处理。

### 12.2 既有模块字段覆盖复核（全库 live 扫描，0 缺失）

| 模块 | enabled 系统数 | 复核字段 | 缺失 |
| --- | --- | --- | --- |
| `limitVelocityOL` | 703 | `dampen` | 0 |
| `forceOL` | 4 | `space` | 0 |
| `noise` | 1,811 | `scrollSpeed, damping, octaveCount, octaveMultiplier, octaveScale, quality, remap` | 0 |

注意 noise 的八度数字段名是 **`octaveCount`**（不是 `octaves`）。

### 12.3 本轮全量漂移复核（旧备份 vs live）

`compare-api-drift.mjs` 复跑结果：compared **669** 文件，旧叶子 **2,716,933**；drift **452** 条，经分类**全部**为 `render.mesh / render.meshGuid`（§8.2-1 既有批量会话网格解析问题），**非 mesh 漂移 0**；`missingRequiredCount = 0`。逐粒子快照探针见独立报告 `docs/unity-probe/particle-snapshot-probe.md`。
