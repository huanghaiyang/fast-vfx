# Flecks_Goopy_Alpha —— Goopy 薄轴真值探针（holy_buff_crystals_aoe）

- 探针脚本：`D:\unity-editor\projects\VFXRef\Assets\Editor\GoopyAxisProbe.cs`（Editor 探针；未改 `D:\sgames\fast-vfx\src\` 任何代码，未改 effects/unity-api 数值，未 commit）
- 原始数据：`D:\sgames\fast-vfx\docs\unity-probe\goopy-axis.json`
- 截图证据：`D:\sgames\fast-vfx\docs\unity-probe\goopy-axis-shots\`
- 工程：`D:\unity-editor\projects\VFXRef`，prefab `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`
- 探针时间：2026-11-27；batchmode 跑完工程锁已释放，无残留 `Tuanjie.exe` 批处理进程（仅余 Hub 启动器与 Licensing Client）。

## 0. 三句话结论

1. **长度轴**：Stretched Billboard 的长轴是**粒子运动（速度）方向**（View 对齐时投影到相机视图平面），不是粒子局部固定轴；`lengthScale=3` 是**长轴相对宽轴的倍率**，乘在长轴上，宽轴（垂直于拉伸方向的 crosswise 边）= 粒子 size。`velocityScale=0`、`cameraVelocityScale=0`（运行时实读，公开属性、可读写）。
2. **min/max 反序：是。** 序列化真值 `constantMin=0.08`、`constantMax=0.02`（min>max，探针标记 `inverted=true`）；Unity 运行时 `Evaluate` **不做归正交换**，直接在反序区间上插值，输出仍落在 `[0.02, 0.08]`。我方现有实现把该区间压成了**常数 0.02**（上界 0.08 整段丢失）。
3. **薄轴怎么改到 0.062**：薄轴（crosswise）世界宽 = 当前粒子 size = `startSize（完整 [0.02,0.08] 随机采样）× sizeOL 乘数`；sprite quad 为 1:1、`_MainTex` alpha 裁边两向接近各向同性，都不是薄轴来源。我方需要：(a) startSize 区间先归正为 `low=min, high=max` 完整采样，不要压成常数；(b) StretchedBillBoard 的长度倍率接到 `renderer.lengthScale=3`（当前接的是 `spin.stretch=2.5`）。

## 1. 探针口径（复刻参考批渲链路）

- 帧循环：逐系统 `Stop(true, StopEmittingAndClear)` → `Clear(true)` → `Simulate(t, withChildren:true, restart:true)`，快照后 `Play(true)`；solo 截图只关非目标渲染器，不 Stop/Clear（避免 withChildren 连带清掉目标粒子）。
- 时间基：span 5.00s，8 等间隔采样 `t = 5.00·(i+1)/8`：0.625 / 1.25 / 1.875 / 2.500 / 3.125 / 3.750 / 4.375 / 5.000。
- 机位 cam46（r0.md §4.2 参考批渲实际参数）：pos `[15.4109, 5.9866, 48.8013]` → target `[0,-3.26,0]`，fov 46，1024²，near 0.05 / far 400，背景 `(0.02,0.02,0.03)`。
- 指标口径同 `tools/qa-bbox.py` / `qa-lum.py`：背景容差 12，cover=非背景占比，bboxW/H=非背景像素外接框占画幅比例。
- 另取低龄样本 `Simulate(0.25s)` 一组，用于在 sizeOL 中段衰减前观察 startSize 落地区间。

## 2. 运行时真值表

### 2.1 Renderer（Stretch 拉伸字段，8 实例一致）

| 字段 | 运行时值 | 说明 |
|---|---|---|
| renderMode | `Stretch` | 拉伸公告板 |
| alignment | `View` | 跟随相机视图 |
| normalDirection | 1 | — |
| **velocityScale** | **0** | 速度大小附加拉伸倍率（公开属性，可读写） |
| **lengthScale** | **3** | 长轴/宽轴 倍率（公开属性，可读写） |
| **cameraVelocityScale** | **0** | 相机速度附加拉伸倍率（公开属性，可读写） |
| minParticleSize | 0 | 相机相对尺寸裁剪下限，非拉伸倍率 |
| maxParticleSize | 0.5 | 相机相对尺寸裁剪上限 |
| rotateWithStretchDirection | true | 粒子随拉伸方向旋转 |
| freeformStretching | false | — |
| allowRoll | true | — |
| flip / pivot | (0,0,0) / (0,0,0) | — |
| mesh | null | 公告板四边形，无自定义 mesh |
| renderingLayerMask | 257 | — |

> API 出处：`UnityEngine.ParticleSystemRenderer.lengthScale / velocityScale / cameraVelocityScale`（2022.3 脚本 API 文档）。lengthScale 文档原文：“How much are the particles stretched **in their direction of motion**, defined as the **length of the particle compared to its width**.”

### 2.2 startSize MinMaxCurve（Q2 核心）

| 项 | 值 |
|---|---|
| mode | TwoConstants（mode=3） |
| constant | 0.02 |
| **constantMin（序列化下界）** | **0.08** |
| **constantMax（序列化上界）** | **0.02** |
| inverted（探针判定 min>max） | **true** |
| `Evaluate(0.5, lerpFactor=0)` | 0.08 |
| `Evaluate(0.5, lerpFactor=0.5)` | 0.05 |
| `Evaluate(0.5, lerpFactor=1)` | 0.02 |
| `Evaluate(0)` / `Evaluate(1)`（单参，忽略随机槽） | 0.02 / 0.02 |

判定：Unity 内部**不归一交换** min/max；两常量反序时仍按 `constantMin → constantMax` 线性插值，输出数值区间仍是 `[0.02, 0.08]`。运行时粒子 currentSize 分布也证实上界 0.08 在位（见 2.4）。

### 2.3 其它静态模块（运行时实读）

| 模块 | 真值 |
|---|---|
| main | duration 0.8，looping false，playOnAwake true，startDelay 0，startLifetime 0.5–1.0（TwoConstants），startSpeed 0，maxParticles 1000，simulationSpace Local，scalingMode Hierarchy，cullingMode 0 |
| emission | enabled，rateOverTime 50/s，rateOverDistance 0，无 burst |
| shape | Sphere，radius 3.1，radiusThickness 0.12，angle 25，arc 360，scale (1,1,1) |
| sizeOL | enabled，separateAxes false；乘数曲线 t0=0 → t0.505=0.992 → t1=0.0233（multiplier 1） |
| velocityOL | enabled，space Local；orbitalX 0–5，orbitalY 0–2，orbitalZ −2–2，radial −9，speedModifier 曲线 1 → 0.0138 |
| 材质 | `Flecks_Goopy_Alpha`，shader `Piloto Studio/UberFXSG`，renderQueue 3000；keywords `_SURFACE_TYPE_TRANSPARENT`、`_DOUBLESIDED_ON`；`_AlphaClip=0`，阈值 0.5；SrcBlend 5 (SrcAlpha) / DstBlend 10 (OneMinusSrcAlpha)；alpha 通道取 A；`_MainTex`=Flecks_Goopy 256²，`_AlphaOverride`=null，`_DetailNoise`=Noise_SuperContrasted 128² |

### 2.4 逐帧运行时统计（8 实例合计）

| frame | t (s) | count | size min / mean / max | 速度模长 min / mean / max | 备注 |
|---|---|---|---|---|---|
| 00 | 0.625 | 236 | 0.0001 / 0.0294 / 0.0735 | 0 / 0 / 0 | 存活 |
| 01 | 1.250 | 122 | 0.0008 / 0.0254 / 0.0782 | 0 / 0 / 0 | 存活 |
| 02 | 1.875 | 0 | — | — | 已死亡（寿命 0.5–1.0 + 发射窗 0–0.8） |
| 03–07 | — | 0 | — | — | 死亡 |
| 低龄样本 | 0.250 | 88（8×11） | 0.0001 / 0.0141 / 0.0456 | 0 / 0 / 0 | sizeOL 中段前采样 |

> 速度回读口径备注：本次探针路径下 `p.velocity`（local 与 world）全部读回 0；r0.md 历史快照曾记录 speed 0.87–1.44。该回读差异不影响 Q1 轴语义结论（轴方向由 Unity 文档与 renderer 字段定案）；若后续要核验速度附加拉伸项，需另查 VelocityModule 在 CPU `Simulate` 后的速度回读口径。

### 2.5 画面指标（探针 solo 渲染）

| frame | 变体 | cover | bboxW | bboxH | peak |
|---|---|---|---|---|---|
| 00 | asIs（原材质） | 0.00019 | 0.4219 | **0.0645** | 0.365 |
| 00 | opaqueWhite（不透明白对照） | 0.00066 | 0.4238 | 0.0947 | 1.000 |
| 01 | asIs | 0.00008 | 0.3838 | 0.0254 | 0.338 |
| 01 | opaqueWhite | 0.00017 | 0.3867 | 0.0293 | 1.000 |

参考帧复核（Unity 批渲 solo cam46）：f00 bboxW 0.418 / **bboxH 0.062**，f01 bboxW 0.387 / bboxH 0.026 —— 探针 asIs f00 的 0.0645 与参考 0.062 对齐。我方 ours16 solo 实测 bboxW 0.371 / bboxH 0.035。

## 3. 三问逐条展开

### Q1. Stretched 模式长度轴 & lengthScale 作用轴

**结论**：长轴 = 粒子运动方向（速度方向，View 对齐时投影到视图平面）；不是局部固定轴。

- Unity 文档（ParticleSystemRenderer.lengthScale）：拉伸沿 “direction of motion”，lengthScale 定义为粒子**长/宽比**；宽轴保持粒子 size，长轴 = 宽轴 × lengthScale，再叠加 `velocityScale × 速度` 与 `cameraVelocityScale × 相机速度` 两项附加拉伸。
- 本层运行时实读：`lengthScale=3`、`velocityScale=0`、`cameraVelocityScale=0`，即长轴 = 宽轴 × 3，无速度/相机速度附加项。
- `rotateWithStretchDirection=true`：粒子朝向随拉伸方向；`freeformStretching=false`、`allowRoll=true`。
- 对照我方 shader（`stretched_bb_particle_vert.glsl.ts`）：crosswise 边 = `normalize(cross(mvPosition, viewVelocity)) × avgSize`；长轴 = `viewVelocity × (1 + lengthFactor/vlength) × avgSize` —— 轴方向定义与 Unity 一致（速度方向为长轴）。

### Q2. size min/max 是否反序 & 我方求值是否误处理

**结论**：反序属实；我方把反序区间当成了常数区间。

- 序列化真值：`constantMin=0.08`、`constantMax=0.02`（min>max），探针 `inverted=true`；Unity `Evaluate` 不归一交换，采样值仍覆盖 `[0.02, 0.08]`（2.2 表）。
- 我方现有实现（`src/core/quarksBridge.ts`，只读引用，未改动）：
  - `:608` `const size = Number(doc.sizeBase) || 0.3` → 0.02
  - `:754` `const sizeMin = Number(doc.size?.min ?? doc.sizeMin) || 0` → 0.08
  - `:761–763` TwoConstants 分支：`new Q.IntervalValue(Math.min(sizeMin, size), size)` → **`IntervalValue(0.02, 0.02)`**
  - 即区间下界取了 `min(0.08, 0.02)=0.02`，上界直接用 `size=0.02`；**上界 0.08 被丢弃**，每粒子随机槽恒返回 0.02。`doc.size.max=0.02` 全程未参与求值。
- 正确归正：`low = Math.min(min, max) = 0.02`，`high = Math.max(min, max) = 0.08`，区间应为 `[0.02, 0.08]`。
- 旁证：Unity 侧 f00 currentSize mean 0.0294 / max 0.0735，f01 max 0.0782，上界 0.08 量级确实出现在存活粒子上；我方常数 0.02 会把这批大粒子整体压小。

### Q3. 薄轴宽度来源 & 推导链

**结论**：薄轴（crosswise）世界宽 = 当前粒子 size；不是 sprite quad 比例，也不是 `_MainTex` alpha 裁边。

- **size 小轴**：size3D=false，宽轴世界宽 = `startSize × sizeOL 乘数`（sizeOL 曲线 0 → 0.992@0.505 → 0.0233）。这是薄轴宽度的主项。
- **Sprite quad 比例**：`Flecks_Goopy` 256² 方形，2×2 切片 tile 仍为方形（离线 PIL 统计见下），quad 两向等比，不产生薄轴。
- **`_MainTex` alpha 裁边**：整图 alpha bbox `bboxW=0.9062 / bboxH=0.9102`，各 tile bbox 宽高比 0.69–0.84 / 0.70–0.85，两向接近、各向同性收缩；不会单独把一个轴压薄。
- 参考 f00 bboxH 0.062（探针 asIs 复核 0.0645）：屏幕高度方向外接框 = 各粒子薄轴世界宽投影 + 粒子在环带上位置散布的并集；单粒子 crosswise 世界宽 ≈ size 0.02–0.08（相机距离 ~55.7、fov 46、1024²，约 21.7 px/单位）。

**推导链（Unity 期望 bboxH 0.062 → 我方字段取值）**：

1. `startSize` 随机区间归正为 `[0.02, 0.08]` 完整采样（当前压成常数 0.02，是薄轴偏小的主因之一）。
2. sizeOL 乘数曲线按生命归一化时间作用在 startSize 上，曲线真值 t0=0 / t0.505=0.992 / t1=0.0233。
3. 长轴拉伸倍率取 `renderer.lengthScale=3`；当前我方 StretchedBillBoard 分支（`quarksBridge.ts:728`）`lengthFactor ← doc.spin.stretch=2.5`，而 `renderer.lengthScale=3` 只在 Mesh 分支（`:1314`）被消费，billboard 拉伸未接到真值。`velocityScale=0`、`cameraVelocityScale=0` 无需附加速度拉伸。
4. 无需为薄轴单独补偿 sprite 比例或 texture alpha 裁边（两者各向同性）。

## 4. 排除项

- 不是机位/视锥裁剪：样本粒子 viewport x 0.33–0.34、y 0.60–0.65、z≈55.7，`inFrustum=true`；opaque 对照变体成片可见。
- 不是材质 alpha-test 裁边：本层 `_AlphaClip=0`（对比 StarDust 层开 `_ALPHATEST_ON`），无阈值片元裁剪。
- 不是 quad 非方形：贴图与 tile 均方形。

## 5. 复跑命令

```powershell
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" `
  -batchmode -quit `
  -projectPath "D:\unity-editor\projects\VFXRef" `
  -executeMethod GoopyAxisProbe.Dump `
  -probeOut "D:\sgames\fast-vfx\docs\unity-probe" `
  -logFile "D:\sgames\fast-vfx\docs\unity-probe\goopy-axis.log"
```

可选参数（均有默认值）：`-probePrefab <path>`、`-probeSystem <name>`（默认 Flecks_Goopy_Alpha）、`-probeFrames 8`、`-probeSpan 5.0`、`-probeRes 1024`、`-probeCam x,y,z`、`-probeTarget x,y,z`、`-probeFov 46`。

## 6. 证据路径

- 原始 JSON：`D:\sgames\fast-vfx\docs\unity-probe\goopy-axis.json`
- 截图目录：`D:\sgames\fast-vfx\docs\unity-probe\goopy-axis-shots\`（`goopy_frame_00/01.png` asIs、`_opaque.png` 对照）
- 探针日志：`D:\sgames\fast-vfx\docs\unity-probe\goopy-axis.log`
- 参考 solo 帧：`D:\sgames\fast-vfx\docs\unity-ref\holy_buff_crystals_aoe_solo_cam46\Flecks_Goopy_Alpha\Flecks_Goopy_Alpha\`
- 我方帧：`D:\sgames\fast-vfx\tmp-holy_buff_crystals_aoe-ours16\solo\Flecks_Goopy_Alpha\`
- 材质资产：`D:\unity-editor\projects\VFXRef\Assets\Piloto Studio\Materials\Holy\Flecks_Goopy_Alpha.mat`
- 贴图：`D:\unity-editor\projects\VFXRef\Assets\Piloto Studio\Textures\Flecks_Goopy.png`（256²；离线 PIL：alpha mean 0.0805，alpha>12 占比 0.1423，整图 bboxW 0.9062 / bboxH 0.9102）
- api dump：`D:\sgames\fast-vfx\public\unity-presets\unity-api\holy_buff_crystals_aoe.json`（systems[].name=Flecks_Goopy_Alpha）

## 7. 边界与遗留

- 本探针只读运行时状态 + 实例级临时材质替换，不写资产；`src/` 与 unity-api 数值本次未改动，未 commit。
- 速度回读全 0 的口径差异（见 2.4 备注）未在本轮定案；不影响轴方向与薄轴来源结论。
- 我方实例数 parity（8 实例 vs Unity CPU 计数）属另一议题，不在本轮范围。
