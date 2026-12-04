# Unity 语义对照表（Unity 2022.3.62t18 → three.quarks / 自研回退路径）

本文件记录探针实测确认的 Unity 模块/字段口径，作为渲染端翻译的真值依据。
数值一律来自工程文件、prefab YAML、运行时反射或粒子实测；缺真值的条目标注「未实现 / 待补」，不造系数。

## 1. RotationOverLifetime（rotOL，生命周期自转）

> 镜像副本：canonical 为 `docs/unity-semantics-map.md` §9；本节与之同口径，如有冲突以 canonical 为准。

- 模块：`ParticleSystem.RotationOverLifetimeModule`；本预设 11 个系统 `keys` 全空（见 `post-pipeline.json` §5d / api dump）。
- 状态枚举（api dump 字段 `mode`，对应 Unity `ParticleSystemCurveMode` / YAML `minMaxState`）：

| mode | Unity 枚举 | 区间 / 曲线口径 | 渲染端处理 |
|---|---|---|---|
| 0 | Constant | 标量常量角速度（`scalar`），整寿命恒定 | 无真值曲线时不挂自转 |
| 1 | Curve | 单条生命周期曲线 `keys=[t, v, inTangent, outTangent]`；采样值 = `v × mult` | 有非空 keys 时挂 `RotationOverLife(CurveFn)` |
| 2 | TwoCurves | 每颗粒子在 `minCurve`/`maxCurve` 两条生命周期曲线之间随机：先按年龄 t 分别采样两条曲线，再在两采样值间随机 | 探针未导出次曲线，缺真值，不挂自转 |
| 3 | TwoConstants | 每颗粒子在 `[minScalar, scalar]`（min~max 常量区间）内随机一个常量角速度，整寿命保持该常量 | 探针未导出 `minScalar/maxScalar` 区间，缺真值，不挂自转 |

### 单位（rad/s）

- Unity `rotationOverLifetime.z` 角速度脚本 API 口径为 **rad/s**（Inspector 面板显示 deg/s 仅为展示换算）；prefab YAML 与脚本序列化值为弧度。
- vendor quarks `RotationOverLife` 内部弧度制（`rotation += delta × angularVelocity`），曲线值直接喂入，**不再做 deg↔rad 换算**；deg/s 不适用，不留"待标定"。
- 实测样本（`ARPG_GroundSlams_BigRockPunch.prefab` L79732，state 3 = TwoConstants）：`scalar=2.6179938`、`minScalar=-2.6179938`；2.6179938 rad = 150°，佐证序列化值是弧度。
- 区间口径：mode 3（TwoConstants）区间 = `[minScalar, scalar]`，每粒子随机一次常量；mode 2（TwoCurves）走 minCurve/maxCurve 两条曲线逐 t 插值后随机。

### 本预设结论

- 仅 Radial_Flare2_add（mode 3 TwoConstants，平直 0）/ Wind_Blade_Pickbook_Add（mode 0 Constant，scalar 0）模块 `enabled=1`；CS_Trail_Wind_soft / Smoke 虽 mode 3 但模块禁用、平直 0；其余 9 个模块禁用。11 系统 keys 全空。
- **本预设不挂任何自转，也不得补挂自转 / 自造常量角速度或旋转曲线。** bridge 当前仅在 `mode === 1` 且 keys 非空时挂 `RotationOverLife`；mode 2/3 的 min/max 区间与次曲线属未实现缺口（非单位缺口）。

## 2. 待补条目

- 材质三色带（`_LastColor/_MidColor/_WhiteColor`）在 Gamma 空间下的 `LinearToSRGB` 采样口径：见 `color-chain.md`（并行探针产出）。
- `_DetailNoise` 乘法/加法通道（DetailMultiplyChannel / DetailAdditiveChannel）与 `_DetailMask`：本库未导出通道真值，回退路径直通。
- **DetailNoise 扭曲强度（未实现，字段错挂待修）**：转换器 `tools/unity-apply-api.mjs` 当前把 `f_DistortionIntensity` 错挂到 `f_DistortionEnable`（本预设真值：#7/#8=0.1、#10=0.03、#2/#3/#4/#9=0）；bridge 侧读 `doc.mat.distort` 落 0，`UBERFX_DISTORT` 未启用。本轮不启用扭曲；待字段名修正 + UV 扰动行为补齐后再开，期间按未实现处理，不计入已实现语义。
- **Velocity over Lifetime（已接 radial/orbital/轴向/speedModifier，World 空间与 orbitalOffset 未接）**：模块位 `modules.velocityOverLifetime` 真值 #2/#9/#10=true。bridge `VelocityOverLife` 行为：spawn 时 `startGen` 分配随机区间槽（与 startSize 同生命周期，不能在 update 自启动，否则共享生成器 indexCount 被后 spawn 粒子覆盖 → 读 undefined → NaN）；每帧在出生基础速度（startSpeed）上新鲜叠加模块速度，不在残留速度上累积。组成：x/y/z 轴向曲线、radial（沿位置径向向外）、orbitalX/Y/Z（v = ω × r）、speedModifier 整体倍率。Local 空间按发射器局部轴；**World 空间未实现**（需把局部速度旋到世界轴）；**orbitalOffset 未接**。#9 CS 仍聚在原点：形状 Hemisphere radius 0.0001，轨道速度在 r≈0 时切向分量≈0，缺初始位置/径向推动，属形状/初速口径，不在本行为内。#2 现有 `ApplyForce` 是重力模块（gravity=-0.6），与 VelocityOL 独立保留。
