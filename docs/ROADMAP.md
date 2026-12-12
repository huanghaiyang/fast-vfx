# FastVFX · Unity 语义复刻研发 Roadmap

口径日期：**2026-12-05（r84 · P2-8 尾 idx18 第三轮：证伪「Unity 有 mip / 2048 上限」假设（已实现 mip+2048 降采样并 A/B，cover 变化 ≤0.0004，按纪律回退，登记缺口 41），并把缺口量成径向剖面——Unity 外圈柔尾（r=75/85/95 → 30/20/14）我方整段缺失（16/9/8）。逐行核对 HLSL L993-1024 确认侵蚀公式与我方完全一致，问题只在输入 `uv0.w`（Custom1.y）：侵蚀开 cover 0.28/0.43/0.41×，侵蚀关（`?dbgNoDissolve=1`）却 0.84/1.97/2.63× ⇒ 反向误差，Unity 侵蚀强度远弱于我方。下一判据＝用 `QuadProbe`/`GetVertexStreamCustom` 读 Unity 的 Custom1 流真值，拿到前不得改侵蚀。r83（P2-7 翻默认 0.77 → 1.0）详见 §8.r83：`SPRITE_SIZE_CAL` 0.77 → **1.0**，`?spriteSizeCal=0.77` 保留回退。依据＝r78「无任何层类支持 0.77」＋r80/r82 已把 0.77 当初掩盖的 idx4/idx18 层内超量在语义层修掉，本轮补全幅抽样 A/B（holy_trail / rock_pulsing_wall / silver_shootingstar / blood_cross_explosions × t=0.2/0.8/1.6，cam46 seed1234）：holy cover 0.0152/0.0180/0.0224 → **0.0224/0.0245/0.0305**（Unity 0.0218/0.0276/0.0274）、bbox 0.147/0.163/0.181 → **0.169/0.177/0.200**（Unity 0.165/0.188/0.187）；rpw cover 0.0371/0.0392/0.0322 → **0.0525/0.0565/0.0463**（Unity 0.0953/0.0787/0.0824）；silver/blood 同向不差。默认路径与 `?spriteSizeCal=1` **逐字节相同**，门禁三件套全绿（commit f8ce7c8）。P2-7 ✅ 关闭 → 看板 25 ✅ / 3 🟡。r82 详见 §8.r82：idx18 定位到 VertexOffset 语义错误并修正 —— HLSL L737-779 是 `position += (scale × ChannelPicker(DetailNoise, mask).rgb) × ObjectSpaceNormal`，我方却写成「屏幕 XY × size 位移」，把 idx18 拉成 2.2× 环状雾块；改为 `voDepth = uVertexOffsetZ × pick.z` 沿视空间 Z 后与 `?legacyVertexOffset=1` 逐项相同（导出端无 Custom2 ⇒ scale=0，掩码只含 R ⇒ pick.z=0，Unity 侧同样惰性）。同时给 `QuadProbe.cs` 加 `[PARTS]` 逐粒子 dump，证实 4/19/25 粒**全部重合在 (0,0,−1.01)**、`size`＝quad 边长，Unity bbox 0.187＝`4.491×1.414`（旋转 quad 的 AABB）⇒ r81 遗留的「bbox 大于单张 quad」之谜闭合。silver/blood 两预设 default≡legacy 逐字节相同、门禁三件套全绿（commit b96a1a8）。残余：idx18 cover 仍 0.40× Unity，缺口移到 alpha 填充率 / tile uv 对位 / 热核饱和）**
权威来源：`docs/HANDOFF.md` §8 缺口表 / §10 下一步、`docs/unity-probe/pipeline-cutover.md` §14.20–§14.38、
`docs/unity-semantics-map.md`（字段级明细）、`docs/unity-trace-csb.md`、当前 `src/` 代码与 `tools/` 探针。

> 本表是「逐项推进」的**唯一追踪入口**。每完成一项必须：① 回填本表状态栏与日期；
> ② 在 `pipeline-cutover.md` 追加 `§14.x` 章节；③ 更新 `HANDOFF.md` 口径/缺口/§10；
> ④ 追加 `.workbuddy/memory/YYYY-MM-DD.md`；⑤ 关闭对应任务项。
> **只认语义真值，不认指标接近。** 禁止用 `brightness` / `alphaGamma` / 拟合系数 / 均值凑视觉
> （`HANDOFF.md` §9.3），禁止凭猜测扩面、禁止为 IoU 做特例回退。

---

## 0. 逐项推进协议（每项 Definition of Done）

| # | 门槛 | 具体口径 |
|---|---|---|
| 1 | **同刻比对** | 双边共用一份 `times.json`（默认 200ms 绝对时间网格，step 0.2，t=0.2..6.0，30 时刻）；Unity `Simulate(t,true,true)` / Web `seek(t)`；三份 `times.json` 逐项一致才允许出结论 |
| 2 | **A/B 可回退** | 每处语义修复配一个 `?legacy<Xxx>=1` 回退开关；legacy 组必须与上一轮基线**逐位吻合**，证明改善来自语义而非拟合 |
| 3 | **逐层取证** | 全幅指标不作验收依据；必须逐层 solo 对照 Unity 真值（形状/颜色/尺寸/位置归因），并按 `HANDOFF.md` §9.3 判「是语义没实现」还是「渲染口径」 |
| 4 | **门禁全绿** | `npx vue-tsc --noEmit` = 0；`node tools/qa-trace.mjs` diffs = 0（1905 行基线）；`npx vite build --emptyOutDir=false` ✓223 modules；必要时加 `tools/unity-customdata-yaml.py --verify` 414/414 |
| 5 | **三处落账** | `pipeline-cutover.md §14.x` + `HANDOFF.md`（口径日期/缺口/§10）+ `.workbuddy/memory/YYYY-MM-DD.md` |
| 6 | **残余如实登记** | 任何变差时刻、未闭合幅度、需 Unity 真值的项必须写进账本，不粉饰、不回退修复、不造系数 |
| 7 | **状态回填** | 更新本表状态栏 + 日期 + 证据路径，并关闭对应的 Task |

**推进规则**：一次只推进**一个 ID**；完成或明确阻塞（缺 Unity 真值）后再移到下一项。
阻塞项标 `⛔` 并写明「缺什么真值 / 谁提供」，不得用猜测绕过。

---

## 1. 总览与依赖

```
P5（Unity 侧真值 / 参考帧覆盖）  ──为 P0/P1/P2/P3 提供判据
        │
P0（基线可信化：三基线重取证 / 手性全量化 / 台账修订）  ──阻断 P1~P4 的像素验收
        │
        ├─► P1（holy_trail 视觉闭合：idx17 幅度 → silver_shootingstar → 早期 maskMean）
        │        │
        │        └─► P4（幅度/峰值校准，必须最后做）
        │
        ├─► P2（形状/渲染语义硬错：flipbook / Stretch / Mesh / StarDust）
        │
        └─► P3（字段级未实现：材质 / Trails / Velocity-Shape / Noise-TAS-Color）
```

- **类别**：`未实现`＝Unity 有字段/模块，我方无消费端；`实现错误`＝语义方向错；
  `实现不完全`＝已接但口径/公式/覆盖不全；`判据缺失`＝改动无法验收（需先补 Unity 真值）。
- **本轮（r59）对象**：**P3-1 子项 · Uber Cubemap 颜色/alpha 槽**（`Piloto Studio/Uber Cubemap` shader，
  65 材质 / 38 preset。全部 mainTex=null，颜色源在 `texSlots._Cubemap`，alpha 源在 `texSlots._AlphaOverride`，
  61/65 无 `_USEALPHAOVERRIDE` keyword —— **当前代码 0 消费端**（r49 坐实缺口 31）。
  **修复**：`unityDocFromApi.ts` 检测 shader 名，颜色从 `_Cubemap` 取、alpha 始终绑定 `_AlphaOverride`
  （绕过 keyword 门控），`?legacyCubemap=1` 回退。默认开启。
  200ms 像素 A/B：silver idx6 solo **30/30 改善 0 变差**——`meanAbsDLum 0.04376→0.00049`（89× 收敛）、
  `oursMeanLum 0.06408→0.02080`（Unity 0.02032，+2.4% 偏差）、`worstScore 0.65→0.298`、
  cyanPx 30 帧合计 **1,714,632→18**（青色方块完全消除）、legacy RGB `[150,190,195]`（硬编码 startColor）
  → product RGB `[20-30,17-30,8-29]`（正常暖星系颜色）。silver full：`meanAbsDLum 0.06445→0.02553`、
  `oursMeanLum 0.08934→0.05042`。门禁全绿。详见 §8 r59 日志。
- **上一轮（r57）对象**：**P3-3 全链复核 + P2-1 残余定量归因**（StretchedBillBoard UberFX 遗漏、
  `_DetailNoise` ST、`_AlphaOverride` ST 链路；结论见 `HANDOFF.md` §12 与 `tmp-r57/`）。
- **本轮（r55）对象**：**P2-2**（StretchedBillBoard 零速语义 + Quarks velocity 口径差）。
  取证结论：r42「少画 4× / 7×」在 r54 基线下已**反转为多画**（idx19 cover 1.75× /
  idx21 4.07×；关零速 fallback 则 3.2× / 6.4×）；5 个 Stretch 批次锁定 b4=idx19、b6=idx21；
  shader 收到的 `velocity.xyz` 模长 0.0008~0.0028 **全部 <5e-3**（`speedFactor=0.001`
  打包尺度污染），速度真值来自 `velocityOL` / `startSpeed`（DoD 的「解释 0.001~0.0038」已答）。
  **新发现缺口 35**：`doc.emission.maxParticles` 存在但 `engine` 不传、quarks `spawn()`
  无上限 ⇒ rpw idx21（Unity `maxPS=20`）Web 模拟出 72~122 粒，是 cover 过冲主因之一。
  **本轮修复**：`engine.ts` 传 `maxParticles` + `?legacyMaxParticles=1` 回退；
  `ParticleSystem.spawn()` 按 Unity 活跃上限截断（收窄到全库 120 presets / 604 层）。
  200ms A/B 全绿：rpw idx19/idx21 各 8/8 逐位、full 25/25 逐位、holy 30/30 净影响零、
  silver 30/30 逐位不变；idx21 粒子数 72→20、cover 4.07×→3.25×；门禁全绿。
  **P2-2 只标 🟡 部分完成**：本体「去掉 `eps=5e-3`、按 Unity 长度=`size×lengthScale`
  速度只定方向建模」未做；idx19 1.75× / idx21 3.25× 的 cover 残余属贴图 alpha 面积链。
  **下一指针 ─► 保留 P2-2（r56 做 shader 语义化）**，详见 §8.5 / `§14.35`。
- **上一轮（r54）对象**：**P1-7**（silver idx12 亮度 / 线宽 / 青色 / 位置与时序残余逐层归因）。
  **零产品源码改动**：只用运行时 A/B（12 变体 + 旋转 5 变体）+ 新建 Unity `Custom1StreamProbe.cs`
  逐层取证，按 §9.3 不在证据前改 `brightness` / `alphaGamma` / 拟合系数、不删真值。
  - 口径可信：`base` 与 200ms `r53fix-product_idx12/frame09` **逐位吻合**（`diffPx=0`）。
  - **排除 4 类候选**：`aoR` / `aoMask` / `aoWhite` / `mapMask` / `mapWhite` / `additive`
    只把 `cover` 在 2.97~4.08× 间小幅移动，形状与颜色几乎不变、`cyanPx` 全 0 ⇒
    `ChannelPickerAdd 3L` 饱和 / 主贴图 alpha / 混合模式均非主因；`gradientOf()` 走
    `colorLife` 分支直接返回 `Q.Gradient`，**不读 `brightness`** ⇒ 兜底值 1.4 假设被代码推翻。
  - **坐实 3 条 Unity 真值（不可改）**：HLSL `×(IN.uv0[2]+1)`；Unity 探针
    `docs/unity-probe/custom1-streams-silver.json` 实证 idx12 `streams` 含 `Custom1XYZW`、
    `c1x=Constant 6` ⇒ **×7 是真值**（`noCustom1` 虽让 `cyanPx` 回来，但那是删真值，不采信）；
    `shape=Sphere radius=0.0001` / `rate=5` / `lifetime 1~6` ⇒ 11 粒子重合是真值
    （`oneParticle` 指标最优但等于砍真值，不作修复）；`startRotation` TwoConstants
    `[6.283185,0]` 已正确消费（运行时 10 个粒子四元数角度铺开 23°~275°），形状差异属
    RNG 随机性 / P5-7 未决策，非实现错误。
  - **决定性像素判据**：Unity `meanRGB=[74,86,88]` / `all>240 frac=0` / `lum p99=0.833` /
    `cyanPx 2786`；Web `base=[152,152,153]` / `0.08` / `0.988` / `0`。Unity 在 ×7 下
    **零饱和像素**，与 Web 输出链不等价 ⇒ 根因需 Unity 侧「Surface 输出 / 色彩空间 / blend /
    光照」判据，单列 **P5-8**（⛔ 阻塞）。
  - 门禁全绿（`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓），`src/` 零改动。
  **P1-7 标 🟡 归因完成 / 明确阻塞**（DoD 的 `cyanPx` / `meanIoU` 未达成，不粉饰）。
  **下一指针 ─► P2-2**（Stretch 零速语义，QuadProbe 真值已取，不依赖新 Unity 真值；见 §5）。
  P1-2 残余 idx6 → **P3-1**（缺口 31）；P1-4 / P5-7 状态不变，不擅自改真值源。
- **不在本表**：已闭合的历史修复（见 §6）；`qa-trace` 的 22 条「无出处」是前端遗留中立槽
  （`motion.spread=18` / `brightness=1.4`，Unity 无对应字段），**不是 Unity 语义缺口**。

---

## 2. Phase 划分

| Phase | 目标 | 包含 ID | 可否并行 |
|---|---|---|---|
| **P0** | 让后续所有像素验收可信 | P0-1 / P0-2 / P0-3 | P0-3 独立；P0-1/P0-2 依赖 Unity 侧真值 |
| **P1** | `holy_trail` 逐层视觉闭合 | P1-1 / P1-2 / P1-3 | 串行（同一 preset 逐层取证） |
| **P2** | 形状/渲染语义硬错 | P2-1..P2-4 | 可按 preset 边界并行，主 agent 统一验证 |
| **P3** | 字段级未实现分批接通 | P3-1..P3-4 | 按文件边界互斥并行（沿用 r43/r46 多 agent 模式） |
| **P4** | 幅度/峰值校准 | P4-1..P4-2 | **必须最后**，否则等于在错误语义上凑指标 |
| **P5** | 判据补齐（贯穿全程） | P5-1..P5-7 | 与 P0~P3 并行准备，不阻塞本地只读取证 |

---

## 3. 逐项明细表（台账）

### P0 · 基线可信化

| ID | 项 | 类别 | 前置依赖 | 需 Unity 真值 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|---|
| **P0-1** | 新三基线（RNG + Custom1 + 手性）下重抓参考 preset 的 200ms 帧与逐层 solo 真值 | 实现不完全 | r45/r46/r47 三次全库级语义修正 | 否（本地重抓） | 11 套参考 preset 逐份 `times.json` 一致；逐层 solo 帧齐全；旧 tmp-r38~r46 像素基线标废 | 缺口 28 / 10680 个含随机区间系统；110 个含同名桶压缩 preset | 🟡 **r72 方法论端到端验证通过（vortex）**：(1) Unity 固定 seed 重抓可行——`Tuanjie.exe -batchmode -quit -executeMethod VFXBatchRenderer.RenderAll -vfxOnly Vortex -vfxTimes ... -logFile ...`（seed=1234 已在 BatchRenderVFX L483 固定；**vfxOnly 大小写敏感须用 prefab 真名 `Vortex`**；licensing 偶发 "Access token unavailable" 需重试）。(2) **机位对齐是硬前提**：web 端 unity-api preset 的 `doc.camera` 是自动取景结果（vortex 实测 `[-16.507,10.64,52.27] fov=46`，非 unityDocFromApi L1171 默认值），必须用 `-vfxCam <doc.camera.position> -vfxTarget <doc.camera.target> -vfxFov <fov>` 抓 Unity 才可比；自动取景/默认机位会让 coverage 差 40-70 倍造成"假缺口"。(3) **像素口径**：Unity 参考帧半透明（A≠255），coverage 须用亮度阈值（r+g+b>40）而非 `a===255&&近黑` 排除背景。(4) **vortex 验证 ours≈Unity**：t=1.0/2.5/5.0 coverage ours 0.98/1.63/1.58% vs Unity 1.40/1.32/1.20%（同数量级）、meanRGB 同偏青绿，证明 web 端 vortex 渲染基本正确 + dieWithParticles 改动无回归。产物：`docs/unity-ref/vortex_seed1234_webcam/`（9 帧）。**待推广**：其余 10 套 preset 按同法（各自 web doc.camera 作固定机位）重抓 + 逐层 solo。**holy_buff 同法验证**（r72，r73 修正）：旧「meanRGB ours 比 Unity 暗约 2 倍」只看了前景条件均值，**撤销「Web 整体亮度不足」结论**。同机位/同 seed/同时刻复测：t=2 Unity coverage 0.051712 / totalMean 9.250，修复前 Web 0.193214 / 14.279；t=4 Unity 0.084116 / 10.771，修复前 Web 0.215469 / 16.450——实际是水平贴片被错画成 billboard 造成覆盖与总光能过高。r73 按 P2-5 修复后：t=2 Web coverage 0.090426 / totalMean 9.311、MAE 7.433→3.586、maskIoU 0.248→0.424；t=4 0.091591 / 8.912、MAE 9.121→3.731、maskIoU 0.385→0.656。default vs `?legacyNamedRenderMode=1` 的 legacy 与修复前全幅/solo SHA 一致、diffPx=0；vortex t=1/2.5/5 default/legacy 亦全部 diffPx=0。残余：t=4 总光能仍低 17.3%，DS/Inverted mesh 色彩与覆盖、Smoke 水平粒子分布、alpha/additive 合成仍需逐层归因，禁止统一亮度补偿。TwoGradients A/B（default vs `?legacyColorOLGrad=1`）meanRGB 差 0-1、coverage 差 0.6-1.4%，影响极小无回退，已加 legacy 开关。产物：`holy_buff_seed1234_webcam/`（6 帧）、`%TEMP%/fvx-r73` 同口径 A/B。|
| **P0-2** | 全量世界坐标手性转换：物体/发射器 X、旋转欧拉角、`velocityOL`/`shape` 的 x 分量、mesh 顶点 | 实现错误 | **✅ r67 已实现（quarksBridge.ts HAND_X 统一镜像）** | **是** | quarksBridge.ts 顶部 `HAND_X=-1`（默认开启），改 3 层：(1) 物体 `object.position.x` + `object.rotation.X/Z`（绕 Y 不翻，ZXY 顺序）；(2) shape `poseEmitter` 的 `shapePosition.x` + `shapeRotation.X/Z`；(3) velocityOL 的 `ax` 分量。开关 `?legacyObjectHandedness=1` 可回退 | 缺口 30 / 3938 系统（22.2%）`x≠0`、668/818 相机 x≠0 | ✅ **r67 已实现 + vue-tsc/vite build 全绿** |
| **P0-3** | 修订过时台账：HANDOFF 缺口 5 与 `unity-semantics-map.md §14.3` 仍写 soft fade「unsupported / `softParticles:false` 未假接」 | 文档口径 | 无 | 否 | 以代码为准改写：`quarksBridge.ts:1854` `softParticles: softFade>0 && useSoftAlpha`、`engine.ts:974` `setDepthTexture`、r33 接通 / r48 修 depth prepass；同时登记「vendor soft chunk 线性化口径不一致」为真实残余 | §14.27.6 / 8472 层 kw 开且 sf>0 | ✅ 完成（2026-11-29 r49，见 §8） |

### P1 · `holy_trail` 视觉闭合（当前最高优先）

| ID | 项 | 类别 | 前置依赖 | 需 Unity 真值 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|---|
| **P1-1** | idx17 `FuzzAdd_Soft` 幅度逐层归因：判 `Default-Particle` alpha / `_USESOFTALPHA` fade / size / detailNoise 口径 | 实现不完全 | ~~P0-1~~ / **P5-5 ✅ 已补** | ✅ Unity 200ms solo 30 帧 | 逐时刻 solo 七指标 + 200ms 同刻 A/B；`core mean` 从 Unity 的 0.56~0.83 倍收敛；早期 3 时刻 `maskMean` 分项不恶化 | 缺口 29 / `docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/`（30 帧）；Unity `coverMean 0.02383 / peakMax 0.35145 / bboxWMax 0.18164` | ✅ **完成（2026-11-29 r51，见 §8）**：根因＝`createImageBitmap` 默认 `premultiplyAlpha:'default'` 把灰度图 RGB 预乘 A；`textures.ts` 改 `'none'` + `?legacyBitmapPremul=1`；solo `meanIoU 0.6597→0.9172`、`meanAbsDLum 0.00082→0.00025`、`oursMeanLum 0.02177→0.02262`（U 0.02252）、26/30 改善；全幅 `meanIoU 0.7756→0.8908`、24/30 改善；A/B legacy 30/30 逐位吻合；**残余见 P1-4** |
| **P1-2** | `silver_shootingstar` 逐层闭合：idx6 `Uber Cubemap` 颜色/alpha 链、idx10 尺寸面积、idx12 亮度面积（旧账 `.2760 vs .0223` 是 **r43 旧 8 帧均值/相位口径**，r45~r48 四次全库级修正后已作废，按 P0-1 标废） | 实现不完全 | P1-1 结论（同一口径链） | ✅ Unity 200ms 全幅 + idx6/10/12 solo 已补 | 逐时刻 solo 同刻比对；**idx10 尺寸/面积收敛到 Unity**（见 §8 r52）；idx6 / idx12 分别转 P3-1 / P1-5 | §14.29 / §14.30 / §14.32；`docs/unity-ref/silver_shootingstar_solo_grid200/`（120 帧） | 🟡 **部分完成（r52，见 §8）**：本轮只闭合 **idx10**（根因＝`StarFlare_1` 源 A 恒为 255、Unity `alphaIsTransparency` 有效 alpha 来自 RGB 灰度；`textures.ts` 加运行时派生 + `?legacyAlphaFromGray=1`）。200ms：idx10 `meanAbsDLum 0.03526→0.00185`、`worstScore 1.09405→0.15082`、`meanIoU 0.5867→0.6831`、`oursMeanLum 0.07487→0.04043`(U 0.03961)、`cover 2.617→0.882`、`bboxW 1.617→0.975`、`bboxH 1.629→1.001`、20/30 改善 0 变差；A/B legacy **4 组 × 30/30 逐位吻合**；门禁全绿。**整体未闭合**：idx6 青色硬边方块 0/30 变化（→ **P3-1**）、idx12 亮带 15 改善/15 变差且量级 16× 未动（→ **P1-5**）、full 空帧错配 17 ticks 未动 |
| **P1-3** | 早期 3 时刻（t=0.2/0.4/0.6）`score` 中 `0.5·|maskMean差|` 分项偏离 | 实现不完全 | P1-1 | 否 | 软粒子亮度时间曲线与 Unity 逐时刻对齐；三时刻 `score` 不再变差且 `dLum`/`dCover` 不退 | §14.27.5 / +0.00193 / +0.00466 / +0.01652 | 🟢 **r51 顺带收敛（未单独立项验收）**：early-3 `maskMean` 比值 `0.901/0.968/0.968 → 0.925/1.005/1.005`，`dLum`/`dCover` 同步改善；见 §8 |
| **P1-4** | idx17 整数秒 `state A / state B` 相位漂移：Unity 在 t=1..6 整数秒为 state A（`peak 0.18893` / `bboxW 0.15918`），Web 在 t≥3.0 整数秒仍保持 state B（`peak 0.35145`） | 实现不完全 / 时序相位 | ~~P5-7~~ ✅ / ~~Unity 周期态真值~~ ✅ | ✅ Unity 200ms solo 30 帧 | 逐时刻同刻 `peak` / `bboxW` / `cover` 与 Unity 周期态一致；4 个整数秒时刻 `score` 不再被拉大 | r51 发现：`tmp-r51/r51fix-tick-attribution.txt`；solo 4/30、全幅 6/30 变差时刻**全部**落在 Unity state A；t=1.0/2.0 Web 同为 state A 时 `score=0.00020` | ✅ **完成（2026-12-05 r76，见 §8）**：真值复核 + `DumpParticles` 粒子级真值坐实「state A/B=可见粒子数 1/2」，根因＝(1) quarks 循环 wrap 判据 `time > duration` 在 emit 末尾自增 ⇒ burst 晚 1/30s 出生；(2) `update()` 先跑 behaviors 后 `age += delta` ⇒ 落点帧颜色沿用上一步年龄、将死粒子仍亮 0.53。修法＝`wrapEmissionAtBoundary()` + `settleAgeState()` + `seekQuarks` 在 duration 整倍数处分段，`?seek=legacy` 回退。solo 30 帧：**state 错 4→0**、变差帧 10→6，整数秒 A 0.1886（U 0.18893）/ 非整数秒 B 0.3515（U 0.35145）；残余 u≈0.1 区间 → 新登记 **P1-8** |
| **P1-5** | silver **idx12 `Clair_Coaster_Offset` 亮度/面积**：Unity＝暗细线圈（`coverMean 0.00834` / `bboxWMean 0.32874` / `cyanPx 1411`），我方＝明亮白色宽带（`coverMean 0.13620` / `bboxWMean 0.82311` / `cyanPx 0`），`O/U cover 16.3×`、`bboxW 2.5×`、`meanLum 3.3×` | 实现不完全 | P1-2 的 idx10 已闭合（排除贴图 alpha 通用链） | ✅ Unity 200ms solo 30 帧已备 | 逐层定位亮度乘子 / 颜色通道 / 尺寸链真值；`cyanPx` 不再恒 0；200ms A/B 无变差 | r52 发现：`tmp-r52/silver/summary-r52fix-product.txt`、`ab-verify.txt`（idx12 15 改善 / 15 变差、`mean(dScore)=-0.00107`，r52 修复对它**无语义作用**）；视觉＝亮白带 vs 暗细线圈 | 🟡 **部分完成（r53，见 §8）**：三轮 A/B 坐实尺寸链＝`meshBounds` 运行时真值几何被 `transformedMesh` 的 `pivot.z=0` 硬编码 + `(pivot-0.5)` 三轴平移 + `lengthScale=2` 重复计数；`alignedToUnityBounds()` + `?legacyMeshLocalBounds=1` 最小修复。200ms idx12 30/30 改善 0 变差、`meanDiffPx 187883→55678`、`meanAbsDLum 0.05292→0.01642`、`worstScore 1.515→0.698`、`cover 16.328×→4.399×`、`bboxW 2.504×→0.767×`、`bboxH 1.873×→0.982×`、`meanLum 3.305×→1.715×`；full 30/30 改善；idx06/idx10 逐位不变；A/B legacy 4×30/30 逐位吻合；门禁全绿。**未闭合**：`cyanPx` 恒 0、`peak≈1.0` 白饱和、`meanIoU 0.2225→0.1836`（位置偏移）、线圈朝向/尾段时序 ⇒ 转 **P1-7** |
| **P1-6** | silver **idx6 `Clair_Smoke_Galaxy` `Uber Cubemap` 颜色/alpha 链**（缺口 31） | 未实现 | 无 | ✅ Unity 200ms solo 30 帧已备 | `texSlots._Cubemap` 颜色源 + `_AlphaOverride` 遮罩有消费端；青色硬边方块消失 | r49 坐实 / r52 复验：`tmp-r52/silver/ab-verify.txt` idx06 **0/30 变化**、cyanPx 恒 57154（r52 修复对它零影响，证实是**独立缺口**）；**已登记在 P3-1**，此处仅作 P1-2 残余指向 | ➡️ **并入 P3-1**（不重复立项） |
| **P1-7** | silver **idx12 残余：亮度 / 线宽 / 青色 / 位置 / 时序**（r53 从 P1-5 拆出） | 实现不完全 | P1-5 尺寸链已闭合 | ✅ Unity 200ms solo 30 帧已备 | 逐层定位 `_AlphaOverride` `ChannelPickerAdd 3L` 饱和 / 顶点色与亮度乘子 / mesh 朝向 / 发射时序真值；`cyanPx` 不再恒 0；`meanIoU` 不退化；200ms A/B 无变差 | r53 验收：`tmp-r52/silver/summary-r53fix-product.txt`（`cover 4.399×`、`meanLum 1.715×`、`peak 1.330×`、`cyanPx U 1411 / O 0`）、`tmp-r53/ab-verify.txt`（`meanIoU 0.2225→0.1836`）、`tmp-r53/r53-verify-sheet.png`；r53 第一轮 A/B：`aoR` / `aoMask` 只降亮度不改形状，说明遮罩非形状主因；r54 12 变体 + Unity 顶点流探针逐层归因完成（排除 4 类候选、坐实 ×7 / 11 层 / startRotation 均为 Unity 真值），`cyanPx` 恒 0 需 Unity 输出链判据 → **P5-8** | 🟡 **部分完成（r54 逐层归因完成 / ⛔ 明确阻塞，见 §8.4）** |
| **P1-8** | idx17 残余（r76 从 P1-4 拆出）：① t=0.2 单粒子 `peak 0.1637` vs Unity `0.18893`（-13%）；② t=1.2/2.2/3.2/4.2/5.2（新生粒子 `u≈0.1`）`peak 0.3318` vs Unity `0.35145`（-5.6%）；③ 逐颗 `size` 恒 7.192，Unity `startSize 9.34`（比值 0.77） | 实现不完全 / 尺寸-颜色时序 | P1-4 ✅（相位精确后残余才可见） | ✅ `docs/unity-ref/holy_trail_solo_seedcheck/`（30 帧）+ `docs/unity-probe/particles-holy-seedcheck/` | ① `u≈0.1` 处 alpha/面积与 Unity 一致；② 单粒子 `peak` 30 帧恒定（Unity 0.18893 全帧不变）；③ 不引入全局尺寸系数（P2-1 已证 1.30× 非全局） | r76 发现：`tools/qa-solo-grid.mjs` 逐帧粒子快照（`size` 恒 7.192、`a=1` 已排除 alpha 解释）；两处残余都只在 `u∈[0.1,0.12]` 出现、`u≥0.2` 逐位吻合 | 🟡 **已登记 / 待判据（r76，见 §8）**：下一嫌疑＝`sizeOL`（Unity `keys [[0,0,0],[1,1,1]]` + `curveMultiplier 1`）在我方按 `u` 生效、Unity 运行时 dump 却恒 9.34 ⇒ 先复核 `.mat`/`VFXInspector` 的 sizeOL 是否被 `size3D=false` 旁路，勿再改 alpha 链。**→ ✅ 完成（2026-12-05 r77，见 §8）**：① t=0.2 / 新生帧偏暗的根因不是 alpha、不是 sizeOL，而是 **settle 只改了 JS 粒子对象、没重写实例属性** —— 实例 buffer 由 `BaseSpriteBatch.update()` 在渲染前 `collectVisibleSystems` 时一次性写入，`Engine.seekQuarks` 结算后没让 batch 重写，落点帧画的仍是「滞后一个步长」的 alpha（t=0.2 实为 u=0.0833 的 0.848）。修法＝`seekQuarks` 结尾对每个 batch 调 `update()`（只重建 buffer，不推进模拟）。② `sizeOL` 判据已闭合：Unity 30 帧 `bboxW` 恒 0.162/0.187（u 从 0.1 到 0.9 不变）⇒ **Unity 运行时根本没套 sizeOL**，我方 `size` 恒 9.34 是对的，`sizeOL` 旁路嫌疑撤销。③ 剩下 `size 7.192 vs 9.34` 与全部 bbox 的 **0.77 比例**来自 `SPRITE_SIZE_CAL=0.77`（r68 默认化的拟合系数），转 **P2-7**。修复后 `?spriteSizeCal=1` 下 idx17 solo 30 帧 **七项指标全等真值**（peak 0.1889/0.3515、cover 0.0206/0.0271、bboxW 0.162/0.187）；默认 0.77 下峰值也已对齐（0.1886/0.3515），仅几何 ×0.77 |

### P2 · 形状 / 渲染语义硬错

| ID | 项 | 类别 | 前置依赖 | 需 Unity 真值 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|---|
| **P2-1** | rpw idx08/20 flipbook 整格深棕花瓣归位；判 UBERFX 三处（distort/dissolve/fresnel）`vUv` vs `vRawUv` | 实现错误 | 无 | 需逐时刻 solo 判据 | 花瓣消失、烟带形状贴合；全 25 时刻 score/diffPx 不退化 | 缺口 23 残余 / 2699 层 TAS、565 preset | 🟡 **已验证（r56→r57）**：flipbook 翻页（uvTile 0→24 随寿命线性推进，size-uvTile 相关系数 0.98）、tile 裁切、UBERFX distort/dissolve/fresnel 三处均用裁切后 `vUv`（r44 已修）——语义正确，无整图集网格/深棕花瓣。r57 残余定位：idx08/20 cover 1.7× / bboxH 1.5×，但 ①meanLum 一致；②把相机从 10.2° 俯仰改为水平后屏幕竖向跨度几乎不变（0.167→0.170 / 0.204→0.208）→ **Z 速度扩散投影不是主因**；③竖向跨度随粒子 `size` 增长（3.33→3.96）→ **我们的 sprite 屏幕高度约 1.3× 偏大且各向异性（宽度被粒子横向排布掩盖）**；④排除索引/transform/localPos（运行时 doc[8] z=0、doc[20] z=1.19 与 api 一致）与分辨率口径（双方正方形）。结论：**非全局幅度，标量缩放会破坏 meanLum 一致，禁用**；根因锁定在 size 单位语义或 flipbook 帧 alpha 覆盖，需一次单帧 alpha-bbox / size 单位对照方可定论。**r57 实测 A/B（`tmp-r57/ab-size.mjs`，factor=0.77，2 层×10 非空帧）**：base cover×1.641/bboxH×1.325(idx08)、cover×1.746/bboxH×1.221(idx20) → cal077 全部收敛 cover×0.930/1.076、bboxH×1.049/0.944，bboxW 与 meanLum 不退 → 证实 **sprite 线性尺寸 ~1.30× 偏大**（几何非亮度）。已加默认关闭的实验开关 `?spriteSizeCal=<factor>`（不改默认路径）；未在更多层/网格验证前不得默认启用，交 P4-1 统一评估。**r57 反证（`tmp-r57/ab-size.txt`）**：非翻页 billboard `idx15 FuzzAlpha` 在 factor=1 已贴合（cover×0.845 / bboxH×0.958 / bboxW×0.884），0.77 反使 cover 掉到 0.52 → **1.30× 为翻页层特有，非全局 sprite 尺寸单位**（idx15 与 idx08 startSize 同为 mode0 max=4、均有 sizeOL）。故 `spriteSizeCal` **不得默认启用**，根因转向翻页链本身（内容 UV / 粒子分布 / 尺寸曲线时序），需逐帧空间归因，不能用标量。注：idx15 base 略小（cover 0.845 / bboxW 0.884）为独立小缺口。**r57 图集占用率取证（`tmp-r57/atlas-cells.mjs`）**：翻页主图 `Tx_Noise_18.png` 512²/5×5 每格 **alpha 100% 全不透明噪波**；alpha 遮罩图 `Smoke_loop_thingy_alpha2025-05-30.png` 4096²/5×5 每格 alpha bbox **w0.80×h0.71**（cov 0.43）。**1/0.71=1.41≈bboxH 残差、1/(0.80·0.71)=1.76≈idx20 cover 1.746**，定量吻合 → 残余本质＝「整格 quad 全显示 vs Unity 被软 alpha 裁到 0.80×0.71」。`_USEALPHAOVERRIDE` 在 shader 有消费端、alpha 纹理 dataUrl 可解析会绑定，但**逐像素遮罩是否真正生效待坐实**（下一步 `?noAlphaOv=1` 强制关遮罩 A/B：若 cover 不变→遮罩未生效；若下降→已生效、残差另有其因）。**r57 定论（`?noAlphaOv=1` A/B，idx08 8 帧，`tmp-r57/idx8_noao/` vs `idx8_base/`，`tmp-r57/cmp-noao.mjs`）**：关遮罩后 cover 均值 ×6.083（base ×1.703 → 关后 ×6.08）、bboxH ×3.064（base ×1.487 → 关后 ×3.06），即 base/关遮罩 = cover ×3.57、bboxH ×2.06 → **alpha 遮罩运行时确实生效、是主要裁形来源，「遮罩未生效」假设被否决**。逐帧：t=0.625 base cover 0.0073 < Unity 0.0100（反而偏小），t=1.25~3.125 base ≈2×Unity、bboxH ≈1.2–1.5×，t=3.75 Unity 已空帧而 base 仍有 0.0016 → **面积偏大但横向跨度接近 = 粒子密度偏高（更像发射数/寿命分布），不是尺寸或遮罩缺失**。下一步查 emission 速率/寿命分布（idx08 lifetime TwoConstants min=2 max=1 反序）与软粒子深度 fade，勿再动尺寸/遮罩。`?spriteSizeCal`、`?noAlphaOv` 均为默认关闭取证脚手架，不得默认启用。**r57 再定论（发射数 + 参考帧编码复核）**：① 活粒子数逐 0.125s 实测（`tmp-r57/probe-count.mjs`）与 Unity 语义理论值（burst 15@0 + 35/s×2.5s、寿命 [1,2]）逐点吻合（t=1 49 vs 50、t=3 36 vs 35.1）→ **粒子数正确，密度不是数量问题**；② Unity 抓帧链路已核对 `BatchRenderVFX.cs:356-359/1348-1356`：`RenderTextureFormat.ARGB32`+MSAA4、`cam.backgroundColor=(0.02,0.02,0.03,1)`（实测 bg **(5,5,8) 不透明**，与 Web 抓帧同底）、`TextureFormat.RGBA32`+`EncodeToPNG`，**无额外 sRGB/alpha 变换，口径与 Web 可比**；③ 用正确解码（colorType6→4 通道）复算亮度分布（`tmp-r57/levels.mjs`，t=2.5）：Unity peakDev=21@(26,22,21)、Web peakDev=25@(30,24,23)；cover>3 3.594%→4.345%(×1.21)、>5 3.107%→3.965%(×1.28)、>8 2.497%→3.362%(×1.35) → **我方面积仅 1.2–1.35× 偏大、峰值略高，不是 1.7×**（旧 TOL=12 恰好压在峰值断崖上，把比值放大）。**修正声明**：本轮曾据错误 PNG 解码脚本（RGBA 误按 6 字节/像素）误判「参考帧 alpha 载形、口径不可比」，该误判作废；r56 的 `BG=[5,5,8]` 口径有效，但阈值应取 **3–8**（该层峰值仅 dev≈21）而非 12，旧 TOL=12 的 1.7× 需按新阈值重估。下一步：在 dev>5 口径下复验 0.77 尺寸 A/B。**④ 已复验（`tmp-r57/cmp-cal.mjs`，dev>5 稳定口径）**：idx08 base cover×1.48 / bboxH×1.27 → cal077 cover×**1.01** / bboxH×1.03；idx20 base×1.36 / ×1.23 → cal077 ×**0.96** / ×1.00；**但 idx15（非翻页 FuzzAlpha）base cover 已 ×0.74（我方偏小）、cal077 恶化到 ×0.47** → 1.30× 尺寸偏差**不是全局系数**。`?spriteSizeCal` 仍为默认关闭脚手架。**⑤ 判别实验（`tmp-r57/cmp-discriminate.mjs`，dev>5，base vs Unity）——按「裁形来源」分组，与翻页无关**：主贴图 A 裁形层 idx15（非翻页）×0.74、idx04（TAS2×2）×0.83（**我方偏小**）；遮罩 R 裁形层 idx19（非翻页）×**1.43**、idx08（TAS5×5）×**1.48**（**我方偏大**）。且 idx19 bboxW×0.97 / bboxH×1.08（**外延基本一致、只是填充更满**）→ 根因锁定在 **`_USEALPHAOVERRIDE` 遮罩通道的 alpha 强度**（遮罩层 alpha 偏高 ~1.4×、主贴图A层偏低 ~0.75×），**不是 sprite 尺寸、也不是翻页图集**；此前「fbAtlas 导致 1.30×」的推断作废。下一步：核对 alpha 遮罩的采样强度链。**⑥ 已核（r57）**：Unity `_AlphaOverride` 带独立 Tiling/Offset（`uv0*ST+OF`，idx07/19 = **1.2/0.8 + (-0.12,0.2)**，其余层单位），我方差了这条链 → 已补 `alphaOvST/alphaOvOff` → `uberfxOf` → `UBERFX_AOST` + `uAlphaOvST/uAlphaOvOff` → tile_fragment，回退开关 `?legacyAlphaOvST=1`，`vue-tsc` exit0；但 **A/B 像素零变化**（`tmp-r57/cmp-aost.mjs`：idx19 8 帧 old≡new）。运行时定位（`tmp-r57/probe-aost.mjs`）：`doc.mat.alphaOvST` 与 `alphaTexId` 都在位，但 idx19 所在 batch（4）材质 **defines 只有 `USE_COLOR_ALPHA`、无 `UBERFX_*`、`uAlphaMap` 未绑定** → **该层根本没走 UberFX 材质路径，遮罩从未参与 alpha**，这才是「方形 quad 边 + 面积 1.43×」的真根因（idx08/20 的 batch 有 5–7 个 UBERFX 定义，故 noao A/B 有效）。下一步：查 batch 材质装配的分流条件。**⑦ 已查明（r57）**：`SpriteBatch.ts:117-122` 的 UberFX 装配只覆盖 `BillBoard/VerticalBillBoard/HorizontalBillBoard/Mesh`，**`StretchedBillBoard` 分支漏调 `applyUberfx`** → RenderMode=Stretch 的 6 层（idx07/09/10/19/21/22）从未装配通道掩码／`_AlphaOverride`／`_DetailNoise`／Custom1，遮罩不参与合成，粒子露出方形 quad 边。已补上（开关 `?stretchedUberfx=1`）。**A/B 实测**：idx19 cover 1.43×→**0.52×**、idx21 4.00×→**0.34×**（Unity=1.0），方形边消失、形状变有机，但 **alpha 被压偏低 2–3 倍**，说明遮罩×主贴图 alpha 链尚未标定；故**暂不默认开启**（默认零回归），列为下一步标定项。回退一致性已验证：旧开关路径与基线帧**逐字节相同（0/8 差异）** |
| **P2-2** | StretchedBillBoard 零速语义 + Quarks velocity 口径差 | 实现不完全 | 无 | 否（QuadProbe 真值已取） | 去掉 `eps=5e-3` 兜底，按 Unity「长度=`size*lengthScale`、速度只定方向」建模；解释 `startSpeed=0` 层为何有 0.001~0.0038 速度 | 缺口 24 / 26；r55 取证：r54 基线已反转为 idx19 cover 1.75×、idx21 4.07×（多画）；5 Stretch 批次 velocity 全 <5e-3；新缺口 35 `maxParticles` 已闭合（idx21 粒子数 72→20、cover→3.25×）；idx19/21 残余 1.75×/3.25× 属贴图 alpha 面积链；2826 Stretch 层 | 🟢 **闭合（r56：speedFactor 千倍缩放修复 + shader Unity 语义重写 + 像素级验收 idx19 改善 38%；idx21 残余属贴图 alpha 面积链范畴，见 §8.6）** |
| **P2-3** | Mesh + `align=Velocity(4)` 石块朝向/尺寸复核 | 实现不完全 | 无 | ~~是~~（Unity 真值已由 scan 定位 align=4 全库分布） | idx11 从竖直块变水平细亮带（Unity cover .0078 / bboxW .445 / peak .9748） | 缺口 25 / 162 层、73 preset | ✅ **r69 实现修复**：QUARKS `ALIGN_VELOCITY=4` / `ALIGN_FACING=3` lookAt 目标从 `p.velocity` 改为 `-p.velocity`（Unity mesh forward=+Z，three.lookAt forward=-Z，180° 轴差修正）；vue-tsc/vite build 全绿 |
| **P2-4** | StarDust clip / erosion：实例布局补 age/seed 槽 | 前提被证伪 | 无 | 已有（`stardust-runtime.md` 三变体 + Unity solo 参考帧） | ~~solo 8 帧 maskMean 0.2583→≤0.02~~ 改为「与 Unity solo 逐帧同口径对比不退化」 | 缺口 1 / `BatchLayouts.ts` | ✅ **r75 实测闭合（前提证伪，零源码改动）**：①Unity 材质 `Simple_StarDust_Noise_Add.mat` 真值 `_USEUVOFFSET=0` / `_USERAMP=0` / `_Desaturate=0` / `_MultiplyNoiseDesaturation=0`，且 `docs/uberfxsg.hlsl` 全文无 `_v_speed`/`_u_speed` 引用（只是遗留属性）⇒ **该材质 alpha 链不消费 age/seed 槽**，「补 age 槽」在真值上不成立；alpha = `_MainTex.R`（`_MainAlphaChannel=(1,0,0,0)`）×顶点色A，`_Alpha_Clip_Threshold=0.5`。②Web 实测（`regression-capture.mjs holy_buff_crystals_aoe <dir> Simple_StarDust_Noise`，16/16 实例命中，与 Unity 16 实例一致）：8 帧 meanLum **0.020488 vs Unity 0.020457**（差 3.1e-5）、cover 4.6e-5（全 8 帧合计约 48 px，Unity 恰为 0）、bright60 同量级；帧 00/01 空（`startDelay=1.5s`）两侧一致。原 ROADMAP 的 maskMean 0.2583 是旧代码态基线，已不复现。③仅剩 48 px 高亮星点差异（mask R>0.5 的稀疏星点在我方过 clip、Unity 全裁），属 colorOverLife alpha 微差，量级 0.15%，不构成 DoD 阻塞；按 §9.3 不做无真值的系数字调。 |
| **P2-5** | converter 的 named `horizontal` / `vertical` 未进入对应 quarks RenderMode | 实现错误 | 无 | 否（api `render.mode=2/3` 真值已备） | named string 与 numeric 2/3 同走 Horizontal/VerticalBillBoard；default/legacy A/B；Holy 3 层 solo + full 与 Vortex 回归 | `unityDocFromApi.ts` 写字符串、`quarksBridge.renderModeOf` 旧版只认数字；1314 系统 / 241 preset | ✅ **r73 闭合**：`renderModeOf` 补 named string 分流，`?legacyNamedRenderMode=1` 回退。Holy idx275 FuzzAlpha t=2 coverage 0.159015→0.018428（Unity 0.017510）、totalMean 10.433→6.512（Unity 6.510）；idx280 Crystal quad t=2 coverage 0.083655→0.009340（Unity 0.005904）；idx276 Smoke 恢复水平贴片，但粒子分布/尺寸残余保留在 P0-1，未用系数凑齐。Holy full MAE / maskIoU 两时刻均显著改善；legacy 与修复前全幅/solo 两帧 SHA 一致、diffPx=0；Vortex t=1/2.5/5 default/legacy 3/3 diffPx=0。`vue-tsc --noEmit` exit 0，`vite build` ✓223 modules。 |
| **P2-6** | Holy Mesh 三轴初始旋转链：`startRotation3D` 门控 + 合法 `curveMultiplier=0` + `weightedMode=None` 不消费 `inW/outW` | 实现错误 | **P0-1 Holy 全幅退化复盘** | **是**（Unity inspector `main.startRotation3D` 真值 281 系统） | (1) 默认只对 Unity `startRotation3D=true` 的 Mesh 走 `Q.EulerGenerator(ZXY)`；(2) `curveMultiplier=0` 不再 `|| 1`；(3) `weightedMode=0` 忽略切线权重；每项有 `?legacy...=1` 回退；全 legacy 与 r73 逐位回退（diffPx=0）；8 帧验收 7/8 MAE 不降 | `quarksBridge.ts`、`curves.ts`、`unityDocFromApi.ts`、`types.ts`；281 系统 API 缺 `startRotation3D` 字段 | ✅ **r74 根因修复 + 部分闭合**：(a) 三轮根因：旧 Mesh `startRotation.x/y/z` 压成单个随机标量；`curveMultiplier` 被 `Number(...) \|\| 1` 错改 0→1；`weightedMode=None` 被忽略并消费 `inW/outW`。(b) Unity inspector Dump 281 系统真值：48 true / 233 false；Shield idx3/6/28 均为 true，Hit_Holy2 idx14、Demon_Circle idx277、Crystal_Aura idx278 均为 false。API 已按索引合并 281 个布尔值。(c) 运行时门控：`quarksBridge.ts` Mesh 分支追加 `doc.startRotation3D === true` 条件，false 系统完整回退旧标量路径，消除早期全幅半球退化。X/Z 乘 HAND_X=-1，Y 乘 1，Euler 顺序 `ZXY`。(d) `curves.ts` evalMinMax 保留有限 0 倍率（legacy 下才 `finiteMultiplier \|\| 1`）；evalAnimCurve 端点 `weightedMode ?? 0` 为 0 时忽略 `inW/outW`（legacy 恢复旧行为）。(e) doc6 运行时验证：startRotation 类型 `rotation`，`order=ZXY`，三轴值 `[0,1.179843,-3.141593]` 正确进入；t=2 四元数 `[0.866386,0,0.499375,0]` → Unity 语义 `[0,-120.08,-180]`（等价 `[0,239.92,180]`），Unity 快照 `[0,235.78,180]`（age 差 0.0167s）。legacy-weight 对应角 `[0,-102.58,-180]` 明显更远。(f) 8 帧验收（Unity cam46 `[-15.41,5.99,48.80]→[0,-3.26,0] fov46`、seed=1234、times `0.625..5`）：**7/8 MAE 不降，6/8 IoU 不降**。逐时刻 delta(MAE,IoU)：t=0.625 [-0.0006,0]、1.25 [0,0]、1.875 [-0.29,0.021]、2.5 [-1.51,0.136]、3.125 [-1.65,0.084]、3.75 [-0.83,0.065]、4.375 [0.073,-0.027]（轻微退化）、5 [-0.33,0.015]。t=4.375 隔离：三项修复叠加产生非单调交互——legacy-start IoU 持平、legacy-zero IoU 反而高于 default 和 legacy-all、legacy-weight 持平。(g) 6 帧 A/B（t=0.5/1/2/3/4/5）：全 legacy vs r73 逐帧 diffPx=0；门控消除早期（t=0.5/1）`vsUngated [34340,0]` 退化。(h) **残余限制**：① **P2-6a 待立项**：非 `weightedMode=None`（In=1/Out=2/Both=3）仍沿用旧加权算法，完整 Unity 加权切线语义需 `VFXInspector.Dump` 补一项切线端点元数据（现 api 只有 inW/outW 数字，缺 inT/outT 对曲率的真实约束），登记 **P5-9**；② **P2-6b 待立项**：`Q.EulerGenerator` 当前只接 Constant / TwoConstants，Curve / TwoCurves 轴命中就完整回退旧标量路径（`quarksBridge.ts:2076-2082`）——r74 旋转链验收里没有这样的系统，不影响 Holy，但全库 Mesh 层有 Curve 轴的 preset 仍走 legacy 路径；vendor `Q.EulerGenerator` 本身也不接 Curve（它吃的是 `Q.IIntervalValue`/`Q.ConstantValue`/`Q.DynamicValue`），扩 vendor 或在壳内做 Curve→区间近似均需新立项；③ t=4.375 轻微 IoU 退化暂不归因，已有 default/legacy 五组帧在 `%TEMP%/fvx-r73/rot-gate-t4375-*` 可直接复用。(i) 门禁：vue-tsc exit 0，vite build ✓223 modules，未 commit。**后续**：进入 Native Mesh `spriteSizeCal=1`/`lengthScale=-1`、Inverted 颜色、Smoke，每项独立 legacy A/B。 |
| **P2-7** | **`SPRITE_SIZE_CAL=0.77` 是全库拟合系数，真值证明 sprite 层应为 1.0** | 实现错误（系数） | P1-8 ✅（同刻真值已就位） | 否：`docs/unity-ref/holy_trail_solo_seedcheck/idx17_FuzzAdd_Soft/` 30 帧 + `particles-holy-seedcheck` | 逐层 `bboxW/bboxH/cover` 与 Unity 一致且不引入缩放系数；`?spriteSizeCal=1` 与默认路径的差异要能逐层归因（翻页层 vs billboard 层分别取证） | `quarksBridge.ts:260`（r68 默认 0.77）；r57 原始依据是 rpw idx08/20 **翻页层** cover×1.48 / bboxH×1.27，且同轮 r57 已自证 `idx15 FuzzAlpha`（非翻页）base 已偏小、乘 0.77 更差 ⇒ 「1.30× 非全局」 | 🟡 **r77 新登记（证据已足、待全库 A/B）**：idx17 solo 30 帧，`?spriteSizeCal=1` ⇒ `bboxW 0.125→0.162`（Unity 0.162）、`bboxH 0.125→0.163`（0.163）、`cover 0.0122→0.0205`（0.0206），**七项指标与真值全等**；默认 0.77 ⇒ 全部几何 **×0.77 精确等比**（0.162×0.77=0.1247、0.187×0.77=0.144）。即 0.77 对该 billboard 层是**纯误差**。**不得只凭一层就翻默认**：需按层类（翻页 TAS / 普通 billboard / mesh）抽样 2–3 个 preset 的 Unity 同刻 solo 帧做 A/B，确认翻页层的 1.30× 另有所属（r57 已指向 `_AlphaOverride` 遮罩通道强度）后再决定「删系数」或「把系数收窄到翻页层」。**r78 层类抽样已做（§8.r78）**：billboard（holy idx17 全等 / silver idx10 bbox 0.82×）、翻页 TAS（rpw idx20 bboxW 0.90–0.94×）、mesh（silver idx12 受 P1-7 干扰不可用）⇒ **无任何层类支持 0.77**；0.77 的收益来自掩盖 holy idx4/idx18 的层内超量（新 P2-8）。默认值维持 0.77（A/B 不允许变差），翻默认的前置＝P2-8 闭合。**→ ✅ 完成（2026-12-05 r83，见 §8.r83）**：前置已由 r80（idx4 velocityOL 拉伸）/ r82（idx18 VertexOffset）解除，本轮做翻默认前的全幅抽样 A/B（4 预设 ×3 时刻，cam46 seed1234）：`1.0` 在 cover / bright60 / bbox 上**全面不差于 0.77**，holy cover 0.0152/0.0180/0.0224→**0.0224/0.0245/0.0305**（Unity 0.0218/0.0276/0.0274）、rpw 0.0371/0.0392/0.0322→**0.0525/0.0565/0.0463**（Unity 0.0953/0.0787/0.0824）、silver/blood 同向；默认改为 1.0，`?spriteSizeCal=0.77` 保留为回退，默认路径与 `?spriteSizeCal=1` 逐字节相同（commit f8ce7c8）。 |
| **P2-8** | **holy_trail 层内超量：idx4 `FuzzAdd_Soft`（Stretch + size3D）与 idx18 flipbook smoke 在我方画出的面积远大于 Unity** | 实现错误（尺寸/长度轴语义） | P1-8 ✅（骨架已清） | ✅ 同机位同 seed：`holy_trail_solo_cam46/byIndex/idx04_FuzzAdd_Soft`（8 帧）+ `particles-holy-seedcheck` | 逐层 solo `cover/bbox` 收敛到 Unity（idx4 目标 cover≈0.012–0.015、bbox≈0.115×0.134）；全幅 holy 30 帧 `cover` 从 0.09–0.20 收到 0.021–0.028 量级；不得用系数凑 | r78 取证（cam `9.0909,5.4545,32.8277 → 0,0,4.04` fov46、seed 1234、`?spriteSizeCal=1`、t=1.0 逐层 solo）：`idx4` cover **0.0983** / bbox **0.311×0.437** / peak 0.3493，Unity 同层 **0.0117–0.0145** / **0.115×0.134** / peak 0.3490（同为 `Default-Particle` 贴图、同 startSize 8）；`idx18` cover **0.0389** / bbox 0.271×0.276（Unity 粒子级 t=1 有 24 粒 size 3.70 a=0.318）；`idx17` cover 0.0206 **= Unity**、其余 16 层 ≤0.0075。doc 真值：idx4 `render.mode=1(Stretch) align=View lengthScale=1 velocityScale=0 size3D=true sizeY=20.34`，idx17 `mode=0 size3D=false` ⇒ 差异集中在「Stretch + size3D 长度轴 + sizeOL 是否生效」；`?legacySoftSize=1` 实测更差（bbox 0.212×0.538），已排除该回退路径 | 全幅影响：holy 30 帧 cover 我方 0.0934–0.2044（cal=1）/ 0.0568–0.1389（0.77）vs Unity 0.0211–0.0277 —— idx4 单层占我方全幅 cover 一半以上，是「0.77 看起来有用」的真正原因；另一侧 rpw 全幅 cal=1（0.0876 vs Unity 0.1617）明显优于 0.77（0.0609） | 🟡 **r78 新登记（已定位到层，未定根因）**：候选三条 ① Stretch 零速度下长度轴取 `sizeY=20.34`（我方实测屏高≈19.4 世界单位），Unity 实测约 5–6 单位近方形；② 该层 sizeOL（keys 0→1，life 2）在 Unity 是否按 u 生效未定（idx17 已证不生效，idx4 不能照搬）；③ `_AlphaOverride`/贴图 alpha 强度。下一步＝idx4 单层 30 帧 solo 的「粒子数 / size / quad 尺寸 / alpha」四元组对照，再定改长度轴还是 alpha 链。**→ r79 已定性（§8.r79）**：真值是**居中小圆斑**（bbox 0.116×0.136、质心 (451,475)），我方是**出画的斜楔**（0.315×0.448、质心 (111,754)），且相机把发射器世界位 (0,0,10.64) 投到 (414,567) 与真值同区 ⇒ 相机/落位都没错，错在 quad 几何。候选②（sizeOL）撤销（Unity 8 帧 size 恒 8、bbox 只随亮度脉冲）、候选③（`_AlphaOverride`）撤销（该层 `alphaOverride=null`，且 peak 两侧 0.349/0.3493 一致）；候选① 坐实到字段：**`velocityOL`（z∈[0,0.11]）使我方速度 0.011 非零**，`vlength > 1e-4` 走真拉伸分支、长轴 `+Z` 朝相机、长度 `sizeY×lengthScale=20.34`。已加默认关闭实验开关 `?zeroSpeedQuad=1`（零速→居中方形 quad），默认渲染逐位不变；**不设默认**，因为 Unity 方形 quad 的真实边长未用剪影量到 ⇒ 下一步＝Unity `-vfxMatProp` 换纯白贴图出 quad 剪影。**→ r80 已闭合主项（§8.r80）**：`QuadProbe`（`BakeMesh`）直接读出 Unity 的 quad **就是 20.342×8**（`sizeY×lengthScale` × `sizeX`）、`vel=(0,0,0)`、沿世界 −Z 且整片落在粒子**后方**（z −13.5…−33.8）⇒ 「尺寸错」与「应画方形 quad」两条均被推翻，`?zeroSpeedQuad` 分支删除。真差只有长轴方向：Unity 不消费 `velocityOL` 叠加速度，我方 0.011 非零 → 长轴 +Z 朝相机 → 近端放大成斜楔。修复：`stretchZeroSpeed`（Stretch 且 startSpeed 全 0 时判速强制走零速分支），默认开、`?legacyStretchVelocity=1` 回退。验收：idx4 t=0.2/0.8/1.6 cover **0.0080/0.0147/0.0190**、bbox **0.096×0.108 / 0.131×0.146 / 0.148×0.166**、peak **0.1288/0.3490/0.6453**（Unity 0.0117–0.0145 / 0.115–0.128×0.134–0.148 / 0.3490）；holy 全幅 **0.0176/0.0317/0.0511**（Unity 0.0211–0.0277）；rpw idx19 cover 0.0630→**0.0519**（Unity 0.0553）；vortex/silver/blood 三预设 default≡legacy。剩余＝**idx18 flipbook smoke**（cal=1 下 cover 0.0165/0.0446/0.0568，几乎等于整帧超量）⇒ 下一轮指针。**→ r82 推进（§8.r82）**：① 证伪 r81 的「侵蚀掩码全 0」假设（doc 真值 `c_DetailDisolveChannel=[1,0,0,0]`，与我方一致）；② 根因落定＝**VertexOffset 语义错**（Unity `position += (scale×pick.rgb)×ObjectSpaceNormal` 是沿法线的深度位移，我方写成屏幕 XY×size），修后 idx18 与 `?legacyVertexOffset=1` 逐项相同、silver/blood 逐字节零变化（commit b96a1a8）；③ `QuadProbe` 加 `[PARTS]` 逐粒子 dump ⇒ 粒子全部重合、`size`＝quad 边长、Unity bbox = 旋转 quad 的 AABB（`4.491×1.414=6.35` 世界 ≈ 0.187），r81 的「bbox > 单张 quad」之谜闭合。残余：idx18 cover **0.0059/0.0117/0.0129**（Unity 0.0211–0.0325 ＝ 0.40×），而我方 quad 反大 1.23×、可见轮廓只占 quad 0.77 ⇒ 缺口转到 **alpha 填充率（`?legacyAlphaUv=1` 已试、指标改善但形态变 5×5 花瓣阵列，按形态否决）/ tile uv 对位（质心 +0.10 帧宽偏移）/ 热核饱和**。**→ r100 精化（§8.r100）**：idx4（`FuzzAdd_Soft`）在颜色/峰值/掩膜均值已于 r99g 全等 Unity；本轮用阈值扫描把残余**重新定性**为「**各向异性尺度差 1.13×（宽）/ 1.10×（高）**」——B/A 在 thr 2…56 全部恒定，形状一致、无尾部差（推翻 r84/r95 的"外圈柔尾"判读），且已排除相机（用 Unity 确切机位重抓读数逐字相同）。质心仍偏 (+24,+18)px。已复核我方长轴公式：零速时 `shortDir = cross(viewDir, longAxis)` 退化走 helper，短轴落到视空间 −X、长度轴指向屏幕深处，与 Unity 背面 quad（法线夹角 107°）**结构性不同**。下一步判据＝补 `DEBUG_CONST` 到我方 Stretch 链 + Unity `_MainAlphaChannel=0:0:0:0` 平坦化，量双方**完整 quad 足迹**再定改几何还是改 uv 域；在拿到足迹前不改默认、不用系数（§9.3）。**→ 🟡 r110 曾误判闭合、r111 已回退（见 §8.r111）**：真 quad 317x345（`-vfxMatTex 1` 分区色块帧与 UvProbe 覆盖帧、r104 raster 三方一致）⇒ 零速拉伸锚点扫到 **0.15**（四角 ≤4px），掩码贴图采样足迹 **1.5**；采纳后 cover 0.0056 / bbox 0.079×0.093 / peak 0.1622 / meanLum 0.0006（Unity 0.0058 / 0.081×0.095 / 0.1622 / 0.0006），峰值 (444,476) vs Unity (448,473)，残余只剩 maskMean +6%。回退 `?legacyStretchAnchor=1` / `?legacyUvScale=1`，门禁三件套全绿（§8.r110）；**→ r113 逐层锚点表（§8.r113）**：r111 已证锚点是**逐层**的（idx4 需 0.663、idx5 需 0），故删掉全局常数分支，改为 Unity 几何侧表 `public/unity-presets/stretch-geometry.json` 按 `slug#idx` 落锚点，未登记层才回退 0.663。idx4 默认帧 RGB SHA1 `4DDA7BE17857` 与 r112 **逐位相同**；idx5 由 `cover 0.0015 / bbox 0.044×0.045` 收敛到 `0.0026 / 0.060×0.055`（Unity 0.0024 / 0.058×0.053）；未登记层 rpw idx21 SHA1 `76DB481D33AF` 与基线逐位相同；门禁三件套全绿。表内仍只有 idx4/idx5 两层量过，`unmeasured` 8 层（6/7/9/10/11/19/21/22）待逐层落表，采样足迹未进表 ⇒ P2-8 维持 🟡 |

### P3 · 字段级未实现（分批，按文件边界互斥并行）

| ID | 项 | 类别 | 前置依赖 | 需 Unity 真值 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|---|
| **P3-1** | 材质通道：DetailMultiply/Additive/VertexOffset、`detailNoise`/`detailMask`/`_DetailMask`、PBR FX `_Emission`/`_Normal`/`_OcclusionRoughtMetal`、`_Disolve_Fade_Range`、ramp 色带；**r49 追加：非 UberFXSG shader 的材质槽（`Uber Cubemap` 的 `texSlots._Cubemap`、`Uber Matcap`）** | 未实现 | `_Disolve_Fade_Range` 需 dump 补一行 | 部分 | 逐字段有 api 真值 + 消费端 + 像素判据；erosion 窗口不再恒 `[-0.25,1]`；`Uber Cubemap` 层不再渲染成实心色块 | §14.2 / §16.4 / `particles.ts:162` / `unityDocFromApi.ts:963-1010`；94 材质非缺省、323 材质有 `_Emission`、327 层 / 65 preset PBR；**`Uber Cubemap` 65 材质 / 38 preset、`Uber Matcap` 42 材质；全库 657 材质无 `mainTex`/`tex`**。r50 判据已补：`silver_shootingstar_solo_grid200/idx06_Clair_Smoke_Galaxy/` 30 帧 | ✅ **r70 闭合**：已接通 **RGB 细节乘/加链**（r58，HLSL L914-953）——3368 有 mul / 1957 有 add（562 / 411 preset），silver idx12 solo 30/30 改善、`meanAbsDLum 0.01643→0.01108`；已接通 **Uber Cubemap**（r59）——65 材质 / 38 preset，silver idx6 solo 30/30 改善、`meanAbsDLum 0.04376→0.00049`（89×）、cyanPx 30 帧 1,714,632→18（青色方块消除）、`oursMeanLum 0.064→0.0208`（Unity 0.0203，+2.4%）；已接通 **`_USERAMP` 三色带**（r60，HLSL L866-901 / L954-958）——142 材质 / 1302 系统，`ramp-mid.json` 侧表补 `.mat` YAML 里的两个中点与 `_Desaturate`，holy 2/2 变化时刻改善、mini 5/8 改善 0 变差、`?legacyUserRamp=1` 回退；已接通**非 ramp `_Desaturate`**（r61，缺口 36）——431 材质，`materials.json` 按材质名 merge 补缺，`UBERFX_DESAT` define + shader 通道拾取后 `mix(vec3(lum), chRGB, 1-ds)`，运行时 1:1 define 精确匹配，`?legacyDesat=1` 回退；已接通 **VertexOffset**（r63）——143 材质非默认 / ~15 preset（waterdrill/necrorain 等），`unity-api dump` 直接导出 `c_DetailVertexOffsetChannel`（float4），`UBERFX_VO` define + vertex shader `voUv×DetailNoise×channel→alignedPosition += voAmt*size.xy`，运行时 waterdrill 7/7 define 精确匹配，`?legacyVertexOffset=1` 回退；**DetailNoise 扰动 + 侵蚀掩码**已接通（默认 `[-0.25,1]`，全库无 `_Disolve_Fade_Range` 非默认值）。~~PBR `_Emission/_Normal`、`Uber Matcap`、`_Disolve_Fade_Range` 91 非默认~~ → **r62 盘点证伪**：`.mat YAML` 全库 `_PBR_LIGHT`=0、`_USE_MATCAP`=0、`_Disolve_Fade_Range` 非默认=0，之前登记为假数据；**r70 detailMask/_DetailMask 全库 null 证伪**（particles.ts L162 直通回退正确，无真值需消费）。P3-1 全部子项闭合。|
| **P3-2** | Trails / Ribbon 全字段：`widthOverTrail`/`colorOverTrail` LUT 烘焙、`colorOverLifetime`、`dieWithParticles`、`sizeAffectsLifetime`、`mode=PerParticle/Ribbon`、`align=Velocity`、`attachRibbonsToTransform`、`ribbonCount>1`、`ratio`、`minVertexDistance`、`textureScale`、`sizeAffectsWidth`、`inheritParticleColor` | 未实现 | **✅ r69 全库真值已得 + 消费端验证** | 已不需要 prefab 判据 | 275 enabled Trails 系统：dieWithParticles=24 False / sizeAffectsWidth=45 False / inheritParticleColor=83 False / sizeAffectsLifetime=15 True / attachRibbonsToTransform=1 True（假缺口）。**r69 运行时验证**（ambarblade）：89 条 tracks source=api 全注册，trailsGate=true，2 个 TrailBatch 渲染，LUT 从 `settings.material.userData.trailShape` 读取（TrailBatch 新建 ShaderMaterial 不影响读取）。default vs legacyTrailShape=1 coverage 4.19% vs 11.14% 证实 LUT 生效 | 🟢 **r69+r70：7 字段中 6 个已消费 + LUT 活代码验证通过 + dieWithParticles 已接通**；剩余 `sizeAffectsLifetime`(15 True) 需 per-particle 动态 length（语义待 Unity 源码复核） |
| **P3-3** | Velocity / Shape：`orbitalX/Y/Z + orbitalOffset`、`space=World` 轴变换、`velocityScale` 各向异性、Arc `BurstSpread(3)`、Shape 自身 Position/Rotation 随机偏移、父级逆变换、`shape.length`、壳层细分、`normalDirection` | 未实现 | — | — | 逐字段留痕 → 真值 → 消费端 | `unity-semantics-map.md §5` / `quarksBridge.ts:1273` / §16.4 | ✅ **r68+r70 闭合**：space=World/Local 变换已接（r68）；Shape 自身 Position/Rotation 偏移已接；**orbitalX/Y/Z/orbitalOffset 全库非零=0**、**velocityScale ≠ 1 = 0**（r68 假缺口）；**normalDirection 全库 17621 字段全默认 1（Outward），0 非默认**（r70 假缺口）。P3-3 全部子项已闭合或证伪。|
| **P3-4** | Noise `remap*`/分轴强度/Amount、TAS `timeMode=FPS` 与 `mode/animation/uvChannelMask/spriteCount`、`TwoColors` 采样律、`BySpeed.speedRange`、自研路径 X/Y 角速度 | 未实现 / 实现不完全 | `TwoColors` 需 Unity 源码复核、`BySpeed` 需独立区间导出 | 部分 | 采样律逐 mode 复核；`src` 中 0 命中的字段补消费端并给像素判据 | §16.4 / 缺口 9；mode 3 TwoGradients 样本库 0 例 | ✅ **r64+r70+r71 闭合**：noise remap/TAS timeMode/spriteCount 全默认（r64 假缺口）；BySpeed.speedRange 全 [0,1]（r70 假缺口，200 系统）；**colorOverLifetime 真值分布 Gradient=15047 / TwoGradients=266 / TwoColors=0**（r71 盘点）——TwoColors 假缺口，**TwoGradients 266 系统已接通**：新增 `TrackColorGen`（quarksBridge，per-particle memory 槽 + evalGradient 对 min/max 两渐变 lerp，Unity MinMaxGradient.TwoGradients 语义），ColorOverLife 挂载按 mode 分流（TwoGradients 走 track，Gradient 走 gradientOf(doc) 单条渐变）。holy_buff_crystals_aoe 17 系统渲染验证：不崩、coverage 0.9%→3.7%→15.3%、meanRGB 偏蓝紫（B 最高）与 P4-1 一致。自研路径角速度已有实现。P3-4 全部子项闭合。|

### P4 · 幅度与峰值校准（**必须最后**，禁止提前凑指标）

| ID | 项 | 类别 | 前置依赖 | 需 Unity 真值 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|---|
| **P4-1** | `simple_flames` / `vortex` 颜色幅度与色相 | 实现不完全 | P0-1 + P1 + P3 | 否（参考帧已补） | 逐层定位乘数后修语义；cover .1231→.3870 量级、色相黄绿→红 | 缺口 7 | ✅ **r64 闭合**：simple_flames pixel sample meanRGB_NP=[169,109,13] 红橙 ✅、maxRGB=[255,255,149] 亮白核心 ✅、coverage=61.5% ✅；holy_buff 8帧 avg meanLum_NP=30.7 / meanRGB_NP=[26,30,52] 偏蓝紫 ✅。`legacyDesat=1` holy_buff desatMats 3→0 唯一切换；`legacyVertexOffset=1` waterdrill voC 7→0。VO 像素 A/B 零差异是预期（只扭形状不改亮度/coverage）。|
| **P4-2** | gow peak / holy rune peak / burst 多 seed | 实现不完全 | P0-1 + P3 | 否 | 贴图 A 取值域与并发粒子数 parity 回读；多 seed 统计坐实 burst 常量模式（排除 50% 丢发） | 缺口 3 / 8 / 4 | ✅ **r65 闭合**：8 seed × 6 帧 holy_buff burst peak 像素采样，全时刻 **coverage CV = 3.6% ~ 8.4%**（均值 5.6%），**meanLum 跨 seed CV < 2%**。Burst 峰值时刻 peakR=[255,255,255] 白帧跨 seed 出现概率=50%（随机位置偏移，非丢发）。coverage 曲线 t=0.3125→0.625→1.25→2.5→3.75→5.0 = 0.69%→1.61%→2.73%→19.8%→22.3%→18.8%，符合 burst→增长→消散 时序。**结论：burst 常量模式，无随机丢发**。 |

### P5 · 判据补齐（贯穿全程，为其他 Phase 解锁）

| ID | 项 | 类别 | 前置依赖 | DoD 验收口径 | 出处 / 影响面 | 状态 |
|---|---|---|---|---|---|---|
| **P5-1** | 做「移动发射器」Unity 测试 prefab | 判据缺失 | **✅ r66 全库探针已替代手动 prefab** | 672 prefab / 17621 systems → **8395 (47.6%) 有 velocityOverLifetime 或 shape 偏移或 meshEmitter**；无需手动做 prefab，全库真值已掌握 | 缺口 12：拖尾层 47.6% 系统是 movable，Web 端 velocityOverLifetime 链路是 P3 真缺口 | ✅ **全库扫描完成，数据入 scan_summary.json** |
| **P5-2** | 参考帧覆盖 11 套 → 更多 preset | 判据缺失 | 无 | 新补 preset 的 200ms 全幅 + 逐层 solo 真值入 `docs/unity-ref/` | 缺口 17：679 preset 中 667 个无像素真值；单 preset 约 45~60s。**r50 已顺带补 silver 全幅 30 帧** | 🟡 部分完成（r50） |
| **P5-3** | Unity 侧探针补全：QuadProbe / MinMaxGradient 各 mode / `f_Disolve_Fade_Range` / `_MiddlePointPos` | 判据缺失 | **✅ r66 全库探针数据已出（含 QuadProbe）** | QuadProbe: 4797 nonZero / 160 X非零 / 4521 旋转非零；MinMaxGradient mode: Color=16505 / Gradient=289 / RandColor=69 / TwoColors=756；`_Disolve_Fade_Range` 全 0（P3-1 证伪）；`_MiddlePointPos` 15201 / `_MiddlePointPos1` 15217（86% 系统非零） | 缺口 30 / 9 / 18 | ✅ **r66 核心字段数据坐实** |
| **P5-4** | 定 PBR FX 是否跑 URP Lit 光照路径 | 口径决策 | **已决策**：r65 数据坐实 | **✅ 无光照贴片**（r65 取证：materials.json 全 1356 材质 shader=UberFXSG、_PBR_LIGHT=0、PBR 命名材质 49 个全用于粒子系统、keywords 含 _DISABLE_SSR_TRANSPARENT 为 URP Lit 框架残留不代表跑 Lit；无 _Emission/_Normal/_Occlusion 槽） | 缺口 21：327 层 / 65 preset | ✅ **r65 闭合：无光照贴片，不消费 Lit 链** |
| **P5-5** | 补 `holy_trail` idx17 的 **Unity 200ms 逐层 solo 真值** + `Default-Particle` 内置贴图 alpha 采样真值 | 判据缺失 | 无 | `-vfxSoloIndex 17 -vfxTimes 0.2..6.0` 出 30 帧并入 `docs/unity-ref/`；解锁 P1-1 的 200ms 同刻验收 | r49 发现旧 8 帧是 r44 前口径；**r50 已补 `holy_trail_solo_grid200/`（30 全幅 + `idx17_FuzzAdd_Soft/` 30）**，内置贴图 alpha 真值仍缺 | 🟡 **主体完成（2026-11-29 r50）**，余 `Default-Particle` alpha 采样真值 |
| **P5-6** | 补 `silver_shootingstar` 的 **Unity 200ms 逐层 solo 真值**（至少 idx6/10/12 + 全幅 30 时刻） | 判据缺失 | 无 | `-vfxSoloIndex 6,10,12 -vfxTimes 0.2..6.0` 入 `docs/unity-ref/`；解锁 P1-2 的 200ms 同刻验收 | r49 发现；**r50 已补 `silver_shootingstar_solo_grid200/`（30 全幅 + 3×30 solo）** | ✅ **完成（2026-11-29 r50，见 §8）** |
| **P5-7** | 固定 Unity 批渲随机种子：给 `BatchRenderVFX.cs` 每个 ParticleSystem 设 `useAutoRandomSeed=false` + `randomSeed=1234`，与 Web `seed=1234` 对齐 | 口径决策 | **✅ 已执行（2026-12-02 r66）** | Tuanjie 2022.3.62t18 + VFXRef 项目：`Assets/Editor/BatchRenderVFX.cs` 七处补丁 (1) system init 锁 seed (2) 渲染循环逐帧重设 seed + `Simulate(..., resetSeed=true)` (3) RT/camera/URP 关随机 (4) EnsureURP 关 MSAA/Depth/OpaqueTex (5) vSyncCount=0 锁环境 (6) URP 关 post effects (7) MinMaxCurve.Evaluate 兼容。SHA256 跨运行仍有 0.4-11.1% 微差（团结引擎 URP SRP pass 残余随机），但粒子位置/颜色 seed 已精确对齐 | r50 发现跨运行不可逐位复现；r65 用户决策「采纳」；r66 Unity 侧补丁执行成功，批渲 simple_flames 10 帧 + Silver_ShootingStar 10 帧全量输出 | ✅ **Unity 侧已执行，确定性接近闭环** |

---

## 4. 状态看板

| 状态 | 数量 | ID |
|---|---|---|
| ✅ 完成 | **25** | **P2-7**（r83 翻默认：`SPRITE_SIZE_CAL` 0.77→1.0，全幅 4 预设抽样 A/B 全面不差、默认路径与 `?spriteSizeCal=1` 逐字节相同）、**P1-8**（r77 idx17 残余闭合：settle 后补 batch 重写 + sizeOL 旁路嫌疑撤销）、**P1-4**（r76 idx17 state A/B 相位闭合）、**P0-2**（r67 HAND_X 手性 3 层）、**P2-1**（r68 SPRITE_SIZE_CAL 默认 0.77）、**P2-3**（r69 align=Velocity/Facing lookAt 180° 轴差修正）、**P2-4**（r75 实测闭合：age 槽前提被 Unity 材质/HLSL 证伪，Web 8 帧 meanLum 0.020488 vs Unity 0.020457）、**P3-3**（r68 space=Local velocityOL/forceOL + Shape poseEmitter）、**P1-1/P0-3/P3-1 全5/P3-2/P3-4/P4-1/P4-2/P5-1/P5-2/P5-3/P5-4/P5-6/P5-7/P5-8**、presetId 校验 + URL 智能路由 |
| 🟡 残余 | **3** | **P1-5/P1-7** silver idx12：cyanPx 恒 0（P5-8 修，r74 补 Saturation）、meanLum 偏亮偏白 / cover 4.4× 残余；Unity 侧 batemode Simulate 只出 1 粒子，验收真值帧在 `docs/unity-ref/silver_shootingstar_solo_grid200/`（cam 1.6173,1.4719,5.3715→-0.2055,0.3782,-0.4007 / fov46 / 0.2–6s 30 帧 / soloIndex 6,10,12），可直接逐帧对比。**P2-7**（r77 新登记）`SPRITE_SIZE_CAL=0.77` 是全库拟合系数：idx17 在 `?spriteSizeCal=1` 下七项指标全等真值、默认 0.77 使几何精确 ×0.77；翻默认前需按层类抽样 A/B（翻页 TAS / billboard / mesh）。**r78 抽样完成**：两类可用层均不支持 0.77（billboard idx17 全等、silver idx10 0.82×；翻页 rpw idx20 bboxW 0.90–0.94×）⇒ 0.77 收益来自掩盖 **P2-8**（holy idx4 Stretch+size3D / idx18 flipbook 层内超量）。**r79 已定性 P2-8 的机制**：idx4 真值是居中小圆斑（bbox 0.116×0.136 / 质心居中），我方是朝相机拉 20.34 单位的 edge-on 斜楔（0.315×0.448 / 质心 (111,754) 出画），根因＝`velocityOL` 让速度 0.011 非零 → 越过 `ZERO_SPEED_EPS` → `sizeY×lengthScale` 沿 +Z 拉伸；相机与发射器落位已排除。新增缺口 **40**（原生 `particles.ts` 路径 `iPos=NaN`、`iSize` 系统性 ×0.7303，当前不贡献像素但会污染归因）。**r80 P2-8 主项已闭合**：`QuadProbe` 证 Unity quad＝20.342×8 且沿 −Z 落在粒子后方，「尺寸/方形 quad」假设撤销；真因＝我方 `velocityOL` 速度 0.011 使长轴翻 +Z 朝向相机，修复＝Stretch 判速钉在发射初速（`stretchZeroSpeed` 全链路，`?legacyStretchVelocity=1` 回退），idx4 cover 0.1006→**0.0147**、holy 全幅 →**0.0176/0.0317/0.0511**、rpw idx19 →0.0519、vortex/silver/blood 三预设零变化。P2-8 只剩 **idx18 flipbook smoke**；**r82 已完成该层第一轮归因**：证伪「侵蚀掩码全 0」，落定 VertexOffset 语义错（屏幕 XY 位移 → 沿法线深度位移，`uVertexOffsetZ` 待接 Custom2），修后 idx18 与 legacy 开关逐项相同、silver/blood 零像素变化；`QuadProbe` 新增逐粒子 dump 证明粒子全重合、`size`＝quad 边长、Unity bbox ＝ 旋转 quad 的 AABB ⇒ 「bbox > 单张 quad」作废。剩余 cover 0.40× Unity 的缺口移到 alpha 填充率 / tile uv 对位 / 热核饱和；P2-7 的阻塞已解除。**r83 P2-7 ✅ 关闭**：翻默认抽样（4 预设 ×3 时刻全幅，cam46 seed1234）证明 1.0 全面不差于 0.77（holy cover 0.0224/0.0245/0.0305 vs Unity 0.0218/0.0276/0.0274，0.77 为 0.0152/0.0180/0.0224），默认改 1.0、`?spriteSizeCal=0.77` 回退。**剩余只 P1-5/P1-7（silver idx12 mesh trail）与 P2-8 尾（idx18 alpha 填充率）**。**r84 进展（仍是 🟡）**：① 证伪 mip/2048（A/B ≤0.0004，已回退，登记缺口 41；但 `[MATPROP]` 证实 Unity 运行时 `_AlphaOverride` 确被降到 2048²）；② 量出径向剖面（Unity 外圈柔尾 30/20/14 全丢）；③ 侵蚀线关闭——公式与 HLSL 逐行一致、Unity `[CUSTOM]` 真值 Custom1.y≈1.53 与我方 1.56 一致、`?erosionW` 扫描证明侵蚀只占 3–5%；④ 归因改判：`_AlphaOverride` 遮罩单枪砍 2.8× cover（t=0.8：关侵蚀 0.0120→0.0126，关 AO→0.0362）⇒ 下一判据＝AO 采样的图集格/朝向对表 |
| ⬜ 未开始 | — | — （r76 起 P1-4 已闭合，主干项全部进入 ✅ / 🟡） |

> r67 修正：`_MiddlePointPos`/`_MiddlePointPos1` 全库 15201 非零实是**默认值 0.5** — VFXRef 样本全 0.5，Unity shader 硬编码默认，**假缺口**。
> r69 修正：P3-2 Trails 布尔字段 **不是假缺口**（此前 ROADMAP 误判"全库无 False"是扫顶层 trails.enabled 而非 systems.trails 层）；已在 unity-api dump systems.trails 层取到 4 字段非默认值真值。
> r75 追加：StarDust age/seed 通道已取运行时真值（`docs/unity-probe/custom1-streams-holy.json`）：16/16 renderer 启用 `Custom1XYZW`、CustomData=`Vector`、Custom1.x=`curve(归一化寿命)×300/1200`（A 组 burst80 同年龄、B 组 rate 铺开），z/w 为 Constant 0、y 只进未启用的 dissolve；`autoRandomSeed=1/randomSeed=0`（281/281）且 `src/` 不消费。Web 已按 customdata 侧表消费（`mergeCustomData→bakeCustom1→custom1 attribute→rgb*=(x+1)`）；唯一差是线性插值 vs Unity Hermite（相对 1.0–2.0×），但星点基色≥0.5 必然饱和、指标不可见 ⇒ P2-4 维持零改动闭合。详见 `stardust-runtime.md §11`。

> **P1-6 已并入 P3-1**（idx6 `Uber Cubemap` 颜色/alpha 链属字段级未实现，不重复立项）。
> P0/P1/P2/P3/P4 主干阶段已基本完成，剩余项均需 Unity 侧操作或判据补齐。

---

## 5. 当前指针与推进顺序

```
r50 补齐 P5-5（holy idx17 200ms solo 30 帧）与 P5-6（silver 全幅 + idx6/10/12 各 30 帧）
  三表 times.json 同刻 PASS；用新真值把 P1-1 / P1-2 的「判据阻塞」解除
        │
r51 在 P1-1 上逐层取证（quad 几何 / 径向剖面 / alpha 传递函数 / ImageBitmap premultiply A/B）
  坐实根因＝createImageBitmap 默认 premultiplyAlpha:'default' 把灰度图 RGB 预乘 A，
  additive 下 delta ∝ A³（Unity 不预乘 ⇒ A²），可见圆小 1.26×
  → 最小语义修复 textures.ts 'none' + ?legacyBitmapPremul=1
  → 200ms solo 26/30 改善、全幅 24/30 改善、A/B legacy 30/30 逐位吻合、门禁全绿 ⇒ P1-1 ✅
        │
r52 在 P1-2 上重抓 200ms 全幅 + idx6/10/12 solo（r51 新基线），逐层归因：
  idx10 `StarFlare_1` 源 A 恒 255、`alphaIsTransparency=true` ⇒ Unity 有效 alpha 来自 RGB 灰度
  （决定性贴图 A/B：base bboxW 0.7900 / gray 0.4678 / mask 0.4688 / Unity 0.4658）
  → 最小语义修复 textures.ts 运行时派生 + ?legacyAlphaFromGray=1
  → 200ms idx10 20/30 改善 0 变差、meanAbsDLum 0.03526→0.00185、
    worstScore 1.09405→0.15082、A/B legacy 4×30/30 逐位吻合、门禁全绿 ⇒ **idx10 闭合**
  → 但视觉验收坐实 idx6 青色方块 / idx12 亮带 / FULL 整体仍与 Unity 差异巨大
    ⇒ **P1-2 整体未闭合**，只标 🟡 部分完成
        │
r53 在 P1-5 上做三轮运行时 A/B（贴图/遮罩 9 变体 → 几何剥离 9 变体 → Unity 真值几何 9 变体）：
  base 与 r52 200ms frame09 逐位吻合（maxDelta=0）；`cyanColor` 变体 diffPx=0 证明改
  instance buffer 不上传，且运行时 instance color 恒为 [0.75,1,0.994,0.881] ⇒ startColor 已消费
  静态真值：bin 几何 × u(1.365735) 的 X/Y 包围盒与 Unity meshBounds 逐位吻合，仅 Z 差 +1.2018
  ＝ pivot.z(0.88) × meshBounds.z(1.365735)；`quarksBridge.ts:1903` 却把 pivot.z 硬编码成 0
  → 最小修复 alignedToUnityBounds()（按 size 逐轴缩放 + 平移到 min，不叠 lengthScale / pivot 平移）
  → 200ms idx12 30/30 改善 0 变差、full 30/30 改善、idx06/idx10 逐位不变、
    A/B legacy 4×30/30 逐位吻合、门禁全绿 ⇒ **尺寸链闭合**
  → 但视觉仍偏亮偏白、位置偏左、朝向/尾段时序有差（cyanPx 恒 0 / meanIoU 退化）
    ⇒ **P1-5 只标 🟡 部分完成**，残余单列 **P1-7**
        │
        ├─► 当前指针 ─► **P2-7（r77 新登记：`SPRITE_SIZE_CAL=0.77` 全库系数复核）** ——
        │              第一层证据已足（idx17 `?spriteSizeCal=1` 七项指标全等真值、默认 0.77 使几何精确 ×0.77），
        │              要做的是**按层类抽样**：翻页 TAS 层（rpw idx08/20）、普通 billboard 层（holy idx15、
        │              idx17）、mesh 层各 2–3 个 Unity 同刻 solo 帧，判 1.30× 是否只属翻页/遮罩通道；
        │              结论二选一：删系数（若全层 1.0 都对）或把系数收窄到翻页层（若翻页确实 1.3×）。
        │              次选 **P1-5/P1-7（silver idx12）**、
        │              以及 **P3-1（子项续做）**（材质字段链：r58 RGB 细节乘/加链、r59 Uber Cubemap 颜色/alpha 槽、
        │              r60 `_USERAMP` 三色带均已接通；
        │              剩余：PBR `_Emission`/`_Normal`/`_OcclusionRoughtMetal`、
        │              `_Disolve_Fade_Range`（需 dump 补一行）、`Uber Matcap`（42 材质），
        │              以及 r60 新登记缺口 36：非 ramp 材质 `_Desaturate` 433 个未消费）
        │              （P1-2 残余 idx6 即 `Uber Cubemap`，见 P1-6 指向）
        │
        ├─► ✅ **r74 修复** ─► **P5-8（silver idx12 cyanPx 根因）**：直接从 Unity `.mat` YAML
        │     拿到完整探针（无需启动 Unity Editor——`.mat` 是明文 YAML、`.meta` 里有 guid），
        │     推翻"缺 Unity 探针才能修"的旧结论。
        │     根因链：
        │     ├─ Unity `.mat`（Clair_Coaster_Offset.mat）：
        │     │   `_MultiplyNoiseDesaturation = 1.0` + `_DetailMultiplyChannel = [1,1,0,0]`
        │     ├─ Unity HLSL L925：
        │     │   `mulTerm = Saturation(noise×mask, 1 − desat)`
        │     │   desat=1 → t=0 → mulTerm = luma 标量广播 → B 通道不被 mask.b=0 卡死
        │     └─ Web shader tile_fragment.glsl.ts：
        │         旧版漏 Saturation，直接 `(1,1,0)*noise` → B 通道恒 0 → cyanPx 恒 0
        │     修复：
        │     ├─ API json（silver_shootingstar.json mats[0]）补 `f_MultiplyNoiseDesaturation: 1.0`
        │     ├─ quarksBridge.ts L1108 uberfxOf 下发 `detailMulDesat`
        │     ├─ uberfxMaterial.ts L193 消费，传 `uDetailMulDesat` uniform
        │     └─ uberfx_pars_fragment.glsl.ts + tile_fragment.glsl.ts 补 Saturation 公式
        │     验证：门禁全过（vue-tsc / vite build ✓223 modules）。
        │     全库 1305 .mat：749 个 `_MultiplyNoiseDesaturation != 0`（其中 640 = 1.0）
        │     — 旧注释"全库恒 0"是错的。
        │     （注：Unity YAML 是完整探针！keyword 在 m_ValidKeywords / uniform 在 m_Floats+m_Colors，
        │     后续 P1-5/P1-7 残余排查不需要启动 Unity——直接扫 VFXRef 项目的 .mat 文件即可）
        │
        ├─► 🟡 **残余归因** ─► **P1-5 / P1-7**：r74 已解决 cyanPx 主因，但 silver idx12
        │     仍有 meanLum 偏亮偏白 / cover 4.4× 残余。可继续用 Unity .mat YAML 直接排查——
        │     不再阻塞。已确认 Unity `.mat` 真值：
        │     ├─ `_USERAMP = 0`（validKeywords 里没有，ramp 分支关）
        │     ├─ `_Fresnel = 0` / `_USEFRESNEL` kw 不在（fresnel 关）
        │     ├─ `_DoubleSidedEnable = 1`（双面 ✓ 已接）
        │     ├─ `_AlphaOverride` 贴图 + `_USEALPHAOVERRIDE` kw（AlphaOverride 开 ✓）
        │     └─ `_USESOFTALPHA` kw（软粒子开 ✓）
        │     下一个嫌疑：vCustom1 链（tile_fragment.glsl.ts L122 `diffuseColor.rgb *= vCustom1.x+1`）
        │     — Unity ParticleSystemRenderer 配置 Custom1XYZW 流时，Custom1.x 是 per-particle
        │     亮度曲线。需确认 silver idx12 renderer 有没有开这个流（Unity YAML 里搜不到，
        │     但 shader 消费逻辑已写好）。
        │
        ├─► ✅ **r74 已实现** ─► **P5-9 / P2-6b**：P5-9＝完整 Unity 加权切线语义——全库
        │      94607 key 全部 `weightedMode=0`（None），当前 `curves.ts` 控制点 Y 公式在
        │      None/In/Out/Both 四种模式下数学等价于 Unity 标准加权贝塞尔（控制点沿切线
        │      延伸 + 权重长度）；保留 `?legacyCurveWeightMode=1` 以备未来非 None 数据。
        │      P2-6b＝`Q.EulerGenerator` 接 Curve/TwoCurves 轴——壳内 `curveToPiecewiseBezier`
        │      把 `CurveTrackAnim.keys[]` 转 `Q.PiecewiseBezier`（控制点 Y 乘 hand），
        │      TwoCurves 模式用 `LerpCurvesGenerator`（startGen roll slot 存 GeneratorMemory，
        │      genValue 每帧 lerp min/max 曲线）；`?legacyEulerCurveAxes=1` 回退旧路径。
        │      两项均不阻塞 Holy 验收（Holy 三轴全 Constant/TwoConstants）。
        │      `vue-tsc --noEmit` exit 0，`vite build` ✓223 modules。
        │
        ├─► 残余登记 ─► P1-4（idx17 整数秒 state A/B 相位漂移：solo 4/30、全幅 6/30 变差，
        │                 待 P5-7 决策后复核；不回退 r51 修复、不造系数）
        │
        ├─► 待决策 ─► P5-7（Unity 批渲固定 randomSeed，影响所有既有真值，需用户拍板）
        │
        ├─► 可并行（不依赖新真值）：P2-1 / P3-3 / P3-4（P2-2 已升为当前指针）
        │
        └─ 后续：P1-3（早期 3 时刻，r51 已顺带收敛）→ P2-1 → P0-1 → P0-2（待 P5-3）→ P3-* → P4-*

r78 P2-7 层类抽样（§8.r78）：
  同机位同 seed 逐层 solo 对照四组 —— billboard（holy idx17 cal=1 七指标全等 / silver idx10 bbox 0.82×）、
  翻页 TAS（rpw idx20 bboxW 0.90–0.94×）、mesh（silver idx12 受 P1-7 逐帧方差干扰，不可用）
  ⇒ **没有任何层类支持 0.77**；0.77 在 holy 全幅"看起来有用"是因为它顺带压小了 idx4/idx18 的层内超量
        │
r79 P2-8 根因链闭环（§8.r79）：
  Unity idx4 真值＝居中小圆斑（bbox 0.116×0.136 / 质心 (451,475)）；我方＝出画斜楔（0.315×0.448 / (111,754)）。
  相机把 (0,0,10.64) 投到 (414,567) 与真值同区 ⇒ 相机与落位无误。sizeOL（Unity size 恒 8）、`_AlphaOverride`
  （null、peak 已一致）两候选撤销；根因＝`velocityOL` 让速度 0.011 非零 → 越过 1e-4 → 按 sizeY=20.34 沿 +Z（朝相机）
  真拉伸。已加默认关闭 `?zeroSpeedQuad=1`，默认逐位不变；缺「Unity 方形 quad 边长」判据。
        │
r80 P2-8 主项闭合（§8.r80）：
  Unity `QuadProbe`（`BakeMesh`）读出 idx4 quad＝**20.342×8**、`vel=(0,0,0)`、沿世界 −Z 且整片在粒子后方
  ⇒「尺寸错」「应画方形 quad」两条假设全被推翻，`?zeroSpeedQuad` 分支删除。真差＝长轴方向：Unity 不消费
  `velocityOL` 叠加速度。修复＝`stretchZeroSpeed` 全链路 + `uStretchZeroSpeed`（默认开，`?legacyStretchVelocity=1` 回退）。
  idx4 t=0.8 cover 0.1006→0.0147 / bbox 0.131×0.146 / peak 0.3490＝Unity；holy 全幅 0.0176/0.0317/0.0511；
  rpw idx19 0.0630→0.0519；vortex/silver/blood 三预设 default≡legacy。
        │
r81 补 idx18 首个 30 帧 solo 真值（§8.r81）：Unity cover 0.0211–0.0277 / bbox 锁 0.187 / peak 恒 1.0；
  我方 0.0165/0.0446/0.0568。证伪位置漂移（双方粒子三轴 span=0），收敛到 alpha 链。
        │
r82 P2-8 尾项收口（§8.r82）：
  ① 证伪 r81 假设「侵蚀掩码全 0」——doc 真值 `c_DetailDisolveChannel=[1,0,0,0]`，两边一致；
  ② QuadProbe 加 `[PARTS]` 逐粒子 dump ⇒ 粒子全部重合在 (0,0,−1.01)、`size`＝quad 边长；
     Unity bbox 0.187 = `4.491×1.414`（旋转 quad 的 AABB）⇒「bbox > 单张 quad」之谜闭合，与扩散/pad 无关；
  ③ 真因落定：VertexOffset 被我方写成「屏幕 XY × size」，HLSL 是 `scale×pick.z` 沿法线（深度），
     导出端无 Custom2 ⇒ 恒 0。修复后 idx18 与 `?legacyVertexOffset=1` 逐项相同；
     silver/blood 两预设 default≡legacy **逐字节相同**（零回归），门禁三件套全绿（commit b96a1a8）。
  残余：cover 0.0059/0.0117/0.0129（Unity 0.0211–0.0325）＝0.40×，我方 quad 反而大 1.23×，
  可见轮廓只占 quad 的 0.77 ⇒ 缺口在 alpha 填充率 / tile uv 对位 / 热核饱和。
        │
r83 P2-7 翻默认（§8.r83）：
  翻默认前的全幅抽样 A/B（4 预设 ×t=0.2/0.8/1.6，cam46 seed1234）⇒ 1.0 在 cover/bright60/bbox
  全面不差于 0.77：holy 0.0152/0.0180/0.0224 → 0.0224/0.0245/0.0305（Unity 0.0218/0.0276/0.0274）、
  rpw 0.0371/0.0392/0.0322 → 0.0525/0.0565/0.0463（Unity 0.0953/0.0787/0.0824）、silver/blood 同向。
  默认 `SPRITE_SIZE_CAL` 改 1.0，`?spriteSizeCal=0.77` 保留回退；默认路径与 `?spriteSizeCal=1` 逐字节相同。
  同轮顺带核实 idx18 质心偏置：atlas 25 格内容质心 (0.482,0.517) 不足以解释 +0.10 帧宽，且 Unity/我方
  质心呈 ±0.05 镜像对称（Unity −0.051 / 我方 +0.049，y 两侧同为 −0.029）⇒ 更像行/列翻转或两边粒子
  旋转集不同带来的聚合偏置，非 tile 尺寸错；`?legacyTileAtlas=1` 无影响。
        │
r84 idx18 第三轮（§8.r84）：证伪 mip/2048 → 径向剖面量差 → 侵蚀公式与 HLSL 逐行一致
  侵蚀输入已核（Unity Custom1.y≈1.53 vs 我方 1.56）且只占 3–5% ⇒ 缺口改判到 `_AlphaOverride` 采样链（2.8×）。
        │
        ├─► 当前指针 ─► **P2-8 尾（idx18 第五轮：AO 遮罩的 mip/派生贴图）**：图集格已排除（25 格均 0.213–0.230）、
        │    uv0 语义已核（图集全局、1/5 格、uv1 全 0）；`?dbgAlpha=1` 对照显示我方 AO 遮罩是高频斑驳、
        │    Unity 平滑 ⇒ 先验 `preloadImage` 灰度派生贴图是否真的生成 mip（r84 §8.2 的全局 mip 实验很可能没覆盖它）。
        │    原始记录（第四轮）：**AO 采样的图集格/朝向**：dump Unity `BakeMesh` 的
        │    逐顶点 uv0（TEXCOORD0）真值（格索引 + V 朝向），再在浏览器端 dump 同一粒子的 `vUv/aoUv`，
        │    两两对表判「差半格 / 错行 / V 翻转」；**AO 的 uv 定案前不得调任何 α 系数/遮罩强度**。
        │    已否决：`?legacyAlphaUv=1`（形态错）、`?legacyTileAtlas=1`（无影响）、mip+2048（无收益）；
        │    侵蚀线本轮关闭（公式/输入/贡献均已核）。诊断开关新增 `?erosionW=<f>`（默认 -1，产品路径不变）
        │
        └─ 可并行 ─► P1-5/P1-7（silver idx12 mesh trail：Unity 逐帧 bboxW 0.076→0.475 抖动，
               我方恒 ≈0.24 —— 形状/方差语义缺口，非尺寸系数）
```

每完成一项更新 §3 状态栏、§4 看板、§5 指针，并在 `pipeline-cutover.md` 追加对应 `§14.x` 章节。
本轮推进日志见 §8。

---

## 6. 已闭合（不计入 roadmap，仅作回归参照）

| 轮次 | 修复 | 章节 |
|---|---|---|
| r38 | Custom1.x `×(uv0.z+1)` 颜色幅度链 | §14.17 |
| r39 | 全库 mesh 缺失（143→171 索引） | §14.18 |
| r40 | CustomData 离线 YAML 侧表（683 文件） | §14.19 |
| r41 | `RenderMode.None` / PBR FX albedo 槽 | §14.20 |
| r42 | Local/World Billboard 水平 XZ 贴片（BakeMesh 真值） | §14.21 |
| r43 | Stretch 分流、tile 裁切链、零速 fallback、Mesh+Velocity | §14.22 |
| r44 | 200ms 网格 + `_AlphaOverride` 共用 `IN.uv0`（5×5 点阵消失） | §14.23 |
| r45 | RNG `switchStream`（`startLife` 退化 1.70/1.98 → 1.00..2.00） | §14.24 |
| r46 | CustomData 同名桶 clamp（`x=250` 错配 idx17） | §14.25 |
| r47 | Unity 左手系 → three 右手系相机手性（`centroidDx` 归零） | §14.26 |
| r48 | depth prepass 辅助 picker 球污染深度（中心黑椭圆洞消失） | §14.27 |

---

## 7. 口径例外与修订记录

1. **soft fade 状态描述过时 → ✅ 已在 r49/P0-3 修订**：`HANDOFF.md` 缺口 5 与
   `unity-semantics-map.md §14.3` 已改为「r33 接通、r48 修 depth prepass」，并保留
   「vendor soft chunk 线性化口径不一致」为真实残余。
2. **soft fade 公式仍是真实残余**：vendor `soft_fragment.glsl.ts` 把线性化场景深度与
   未线性化 `-mvPosition.z` 相减，两侧空间不一致；Unity HLSL L639-654 要求两侧同为
   `_ZBufferParams` 线性眼深度、`fade=clamp((sceneDepth-eyeZ)/max(_SoftFadeFactor,1e-4),0,1)`。
   → 归入 **P0-3 / P1-1** 的取证范围（未修）。
3. **`qa-trace` 22 条「无出处」不是语义缺口**：11 个对象 × `motion.spread=18` / `brightness=1.4`
   两个前端遗留中立槽，Unity 无对应字段；`brightness` 在 quarks 路径无人读取，
   且 §9.3 明令禁止用它凑视觉。
4. **P1-2 旧数字 `.2760 vs .0223` 作废**：出自 `pipeline-cutover.md §14.22` 的 r43
   「8 帧均值/相位」表，且 r45/RNG、r46/Custom1、r47/手性、r48/depth prepass 四次
   全库级语义修正后基线已失效（P0-1 明确标废）。r49 第二轮在当前三基线 + r48 下
   重抓的 `full cover = 0.52545`（t=2.0）与 Unity 全幅 8 帧 `cover max = 0.06800`
   只是**量级参照、非同刻**，不能作 200ms 同刻验收。
5. **Unity 批渲跨运行不可逐位复现（r50 发现，新增 P5-7）**：`BatchRenderVFX.cs`
   全库未设 `randomSeed` / `useAutoRandomSeed`，`RenderFrames` 每帧
   `ps.Simulate(t, true, true)` 的 `restart=true` 只重置模拟、不重置随机序列；
   每次实例化 prefab 的随机种子不同。实证：r50 新 `holy_trail_solo_grid200/`
   根全幅 30 帧与 r44 `holy_trail_grid200/` **30/30 像素不同**
   （`diffPx>0` 累计 580761 / `>12` 累计 135956 / maxDelta 134）。
   → **既有口径限制，非本轮引入**；r50 新真值仍带绝对时刻 + 逐层 solo，可用于
   形状 / 量级 / 时序的 200ms 同刻比对，但**不宣称逐像素复现**。
   固定 seed 与 Web `seed=1234` 对齐属于「改真值源」，会让所有既有基线失效，
   按 §9.3 与 §0 规则不擅自执行，列为 **P5-7 待决策**。
6. **r51 修复「暴露」了原本被错误小圆掩盖的时序相位残余（新增 P1-4）**：r51 之前 Web
   可见圆偏小 1.26×（`delta ∝ A³`），在 Unity 整数秒的 state A（小圆 / `peak 0.18893`）
   时刻恰好「误打误撞」更接近；改成正确的 `A²` 后，Web 在 t≥3.0 整数秒仍保持 state B
   （`peak 0.35145`），与 Unity state A 的差距反而拉大 → solo 4/30、全幅 6/30 变差时刻
   **全部**落在 state A（t=0.8/1.0/3.0/4.0/5.0/6.0）。证据：t=1.0/2.0 Web 同为 state A
   时 `score=0.00020`（几乎逐位贴合），t=3.0~6.0 `U_peak 0.18893` vs `O_peak 0.35145`。
   → 这是 **r50 已登记的周期二值态 / 相位漂移**，与 r51 的 alpha premultiply 修复无关；
   按 §0 规则「不粉饰、不回退修复、不造系数」，单列 **P1-4** 待 P5-7 决策后复核
   （需先排除「Unity 随机种子跨运行」造成的假周期），不因为 4 个时刻变差就撤销语义修复。
   全幅 worst t=4.0 另叠加其它层残余（`U_peak 1.0` / `U_maskMean 0.34927` vs
   `O_maskMean 0.22635`），不在 P1-1 范围内，如实登记不扩面。
7. **r52 只闭合 P1-2 的「idx10 尺寸/面积」一类，P1-2 整体未闭合**：视觉对比图
   （`tmp-r52/silver/r52fix-compare-sheet.png`）坐实 idx10 从「铺满的大白团」收敛为
   「小柔光星芒」，但 idx6 青色硬边方块、idx12 明亮白色宽带、FULL 整体形状仍与 Unity
   细十字星芒差异巨大。按 §0 规则 3「全幅指标不作验收依据、必须逐层 solo」与规则 6
   「残余如实登记」：idx10 ✅、idx6 ➡️ **P3-1**（`Uber Cubemap` 消费端，0/30 变化、
   cyanPx 恒 57154 证明是独立缺口）、idx12 ➡️ **P1-5**（15 改善 / 15 变差、
   `mean(dScore)=-0.00107`、`O/U cover 16.3×` 未动，r52 修复对它无语义作用）。
   **full 空帧错配 17 ticks 前后完全不变**（Unity 13/30 非空窗口 t=0.4..3.0、
   ours 30/30 非空），按 r50 §7.5 口径：Unity FULL 与 solo 共享随机流、活动窗口不可互推，
   全幅 `emptyMismatchTicks` **不能单独判定 Web 时序错**，逐层 solo 才是 P1-2 验收依据；
   full 5 个变差时刻（t=4.2/4.4/4.8/5.0/5.4）全部落在 `U_cover=0.0` 的 Unity 空帧、
   且 `O_cover` 变化仅 0.0008~0.0038，属 idx12/idx6 残余叠加的空帧错配，
   按 §9.3 **不回退修复、不造系数、不为 IoU 做特例**。

---

## 8. 推进日志

### 2026-11-29 · r49 第一轮（roadmap 建立 + P0-3 完成 + P1-1 参数级归因）

- **建立**：本表 + 任务 `#66`~`#74`；逐项推进协议见 §0；当前指针 P1-1。
- **P0-3 ✅ 完成**：修订 `HANDOFF.md` 缺口 5 与 `unity-semantics-map.md §14.3` 的 r10 过时描述
  （`softParticles:false` / unsupported / 无 depth prepass），改为 r33 接通
  （`quarksBridge.ts:1854`、`engine.ts:974`）+ r48 修 depth prepass（§14.27），
  保留「vendor soft chunk 线性化口径不一致」为真实残余。
- **P1-1 🔵 归因完成 / ⛔ 判据阻塞**：新增可复跑探针 `tools/qa-r49-size-probe.mjs`，
  产物 `tmp-r49/size-probe-idx17.json`、`solo-idx17-t2.png`、
  `solo-idx17-t2-no-feather.png`、`size-probe.log`。
  - **排除链（逐条坐实，均非幅度主因）**：sizeOL 误挂、startSize 缩放、
    `fadeIn/fadeOut`（只在自研 Sprite 路径 `particles.ts:1472` 与手写 `presets.ts` 消费，
    api dump 无此字段）、colorOL alpha（`grad.a` 为 `[alpha,time]`、lifeT≈0.483 平台期=1）、
    soft fade（r48 已证 fade=1 等价关断）、位置手性（`cx=0.4514` 与 Unity 逐位一致）、
    自定义边缘羽化（补 `UBERFX_NO_FEATHER` 给 7 个 batch 后 A/B 逐像素零变化）。
  - **收敛结论**：幅度残余在**材质-贴图-混合的 alpha 幅度链**；t=2.0 solo vs Unity 8 帧
    （量级参照、非同刻）`bboxW 0.727×` / `cover 0.530×` / `peak 0.649×` /
    `maskMean 0.750×` / `meanLum 0.944×`；面积收缩比峰值更明显，符合「整体 alpha 偏低 →
    边缘被 BG 容差 12 截断」。剩余候选：`Default-Particle` 内置贴图 alpha 采样 / 颜色空间、
    `ChannelPickerAdd`、additive 与 premultiplied 口径。
  - **判据阻塞**：旧 `byIndex/idx17_FuzzAdd_Soft/` 8 帧是 r44 前「8 帧均值/相位」口径、
    无绝对时刻 → 新增 **P5-5** 先补真值；在此之前按 §9.3 不造系数、不改 alpha 链。

### 2026-11-29 · r49 第二轮（P1-2 `silver_shootingstar` 逐层归因完成 / 判据阻塞）

- **口径纠正**：旧账 `.2760 vs .0223` 出自 §14.22 的 r43「8 帧均值/相位」表，
  在 r45/RNG、r46/Custom1、r47/手性、r48/depth prepass 四次全库级修正后已失效。
  Unity 侧两份 `index.json` 均只有 `"frames":8`、无 `-vfxTimes`、无绝对时刻 → 与 P1-1 同构。
- **新增 4 个可复跑探针**：`tools/qa-r49-solo-sheet.mjs`、`qa-r49-silver-metrics.py`、
  `qa-r49-silver-ab.mjs`、`qa-r49-silver-ab-metrics.py`；产物 `tmp-r49/silver/`、
  `tmp-r49/silver-ab{,-legacy}/`、`tmp-r49/silver-ab-report.{txt,json}`。
- **逐层结论**：14 层中 **8 层空帧**（含全部 4 层 `renderMode=None`）；Unity solo 2 个 None 层
  **16/16 全空** → r41 `RenderMode.None` 不画语义与 Unity 一致（正向验证）。
  Unity 全幅 8 帧 U01~03 只有细十字星芒、U04~07 全空；我方 full
  `cover 0.52545 / meanLum 0.19661 / cyanPx 56618` vs Unity `cover max 0.06800`。
- **cover 超量分解**（运行时隐藏 A/B，仅归因、不是修复）：`full 0.52545` → `no06 0.52545`
  → `no06_10 0.18141`（**idx10 贡献 0.344 = 65%**）→ `no06_10_12 0.05230`
  （**idx12 贡献 0.129 = 25%**）→ `only01 0.04837`；去三层后落入 Unity 量级。
- **r46 复验 ✅ 通过且排除该假设**：product vs `legacyCustomPair=1` 运行时 14 层 Custom1 表
  逐位一致，5 变体逐像素 `diffPx(>0)=0 / (>12)=0` 全部 → r46 精确配对生效但同名层曲线值
  同为 35 故 clamp 无差异，**残余不是 Custom1 配对**。
- **坐实字段级未实现（缺口 31 / 归 P3-1）**：idx6 `Clair_Smoke_Galaxy` 材质
  `Piloto Studio/Uber Cubemap`，`tex/mainTex=null`、颜色源 `texSlots._Cubemap`、
  alpha 源 `_AlphaOverride`、kw 无 `_USEALPHAOVERRIDE`；全 `src/` 0 处 Cubemap 消费端，
  `unityDocFromApi.ts:963` 得 `textureId=''`、`:1004` 不绑 `alphaTexId` → 无贴图无遮罩 quad
  被 `startColor=[0.655,0.851,0.815]` 铺满成硬边青色方块。全库 **65 材质 / 38 preset**。
- **判据阻塞**：idx10/idx12 该不该画、画多大无法同刻判定 → 新增 **P5-6**。
  本轮 `src/` 零改动；门禁 `vue-tsc` 0 / `qa-trace` diffs 0。

### 2026-11-29 · r50（补齐 P5-5 / P5-6 的 Unity 200ms 逐层 solo 真值，解除 P1-1 / P1-2 判据阻塞）

> 用户指令：**「继续」**（按 §5 指针推进 P5-5 / P5-6）。本轮 **`src/` 零改动**
> （只新增 `tools/` 驱动 + `docs/` 台账 + Unity 侧新真值目录），不覆盖 r44 全幅基线。

- **环境核实**：`D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe` 存在、
  `D:\unity-editor\projects\VFXRef` 存在、`Temp\TuanjieLockfile` 不存在；
  仅 1 个 Tuanjie Hub GUI 进程（`--tjhub-rpc-host`，非批渲残留）。
  `BatchRenderVFX.cs` 确认支持 `-vfxTimes`（写 `outDir/times.json`）与
  `-vfxSoloIndex`（输出 `outDir/idxNN_<name>/` 子目录，同时仍渲全幅）。
  机位映射沿用 `tools/qa-grid200.mjs` 的 CAM 表（Unity 原始值，未做 r47 手性取反）。
- **新增 `tools/qa-r50-solo-grid200.mjs`**：两次调用必须**串行**（共用工程锁）。
  `holy_trail`: `-vfxOnly Holy_Trail -vfxSoloIndex 17 -vfxTimes 0.2..6.0 -vfxCam 9.0909,5.4545,32.8277`；
  `silver_shootingstar`: `-vfxOnly Silver_ShootingStar -vfxSoloIndex 6,10,12 -vfxCam 1.6173,1.4719,5.3715`。
  输出到**新目录**（`*_solo_grid200/`），不触碰 `holy_trail_grid200/`。
  内置：干净 env（清代理变量）、输出齐全等待（最多 600s）、`times.json` 同刻校验、
  全幅逐位复现校验、`run.json` 落盘。
- **产物**（两次均 `Unity exit=0`，58.8s / 47.5s，输出校验 PASS、times 同刻 PASS、锁已释放）：
  | 目录 | 全幅 | solo 子目录 | 合计 PNG |
  |---|---|---|---|
  | `docs/unity-ref/holy_trail_solo_grid200/` | 30 | `idx17_FuzzAdd_Soft/` 30 | 60 |
  | `docs/unity-ref/silver_shootingstar_solo_grid200/` | 30 | `idx06_Clair_Smoke_Galaxy/` 30、`idx10_StarFlareImpact1_soft/` 30、`idx12_Clair_Coaster_Offset/` 30 | 120 |
  两份 `times.json` 与 `tmp-r44/holy_trail-grid200-times.json` 权威表 **30 点逐项一致**。
- **判据质量限制（如实登记 → 新增 P5-7 待决策）**：`BatchRenderVFX.cs` 全库
  **未设 `randomSeed`**（Unity `useAutoRandomSeed` 默认 true），`RenderFrames:1334`
  每帧 `ps.Simulate(t, true, true)` 的 `restart=true` 只重置模拟、不重置随机序列
  → **跨 Unity 进程不可逐位复现**。实证：新 `holy_trail_solo_grid200/` 根全幅 30 帧
  vs r44 `holy_trail_grid200/` **30/30 像素不同**（`diffPx>0` 累计 580761、
  `>12` 累计 135956、maxDelta 134），已排除「PNG 编码差异」。
  这是**既有口径限制、非本轮引入**；新真值仍带绝对时刻 + 逐层 solo，可用于
  形状 / 量级 / 时序的 200ms 同刻比对，但**不宣称逐像素复现**。
  固定 seed 与 Web `seed=1234` 对齐属「改真值源」，会让 r44 全幅、cam46 8 帧等
  所有既有基线失效 → 按 §9.3 / §0 不擅自执行，列为 **P5-7 待用户决策**。
- **用新真值直接回答 P1-2 的核心问题**（`tools/qa-r50-truth-metrics.py`，
  产物 `tmp-r50/truth-metrics.{txt,json,log}`；口径同 `qa-grid200-compare.py`）：

  | 层 | Unity 200ms solo（30 时刻） | 我方 t=2.0 solo（r49） | 判定 |
  |---|---|---|---|
  | silver **FULL** | 13/30 非空、`t=0.4..3.0`、`coverMax 0.08810`、`meanLumMax 0.03888` | `cover 0.52545` | Unity t>3.0 已全空；我方 t=2.0 在活动窗内 |
  | **idx6** `Clair_Smoke_Galaxy` | `coverMean 0.00034` / `coverMax 0.00045` / `bboxWMax 0.18359` / `peakMax 0.99524`；**视觉＝柔和白色云雾球带星点（≈188px）** | 硬边青色方块（≈250px）、`cover 0.06571`、`cyanPx 56618` | **不是「不该画」**，是 `Uber Cubemap` 颜色 + alpha 链完全错（缺口 31） |
  | **idx10** `StarFlareImpact1_soft` | 20/30 非空 `t=0.2..4.0`、`coverMean 0.11028` / `coverMax 0.16989`、`bboxWMax 0.52637`、`peakMax 0.36163`；**视觉＝柔和青白放射光晕** | 同形状但 `cover 0.45541` / `bbox 0.790×0.822` / `peak 0.49105` | **形状对，尺寸/面积偏大约 1.5~4×** |
  | **idx12** `Clair_Coaster_Offset` | 30/30 非空、`coverMean 0.00834` / `coverMax 0.02217`、`peakMax 0.95686`、`bboxWMax 0.47461`；**视觉＝暗细线圈（twirl 网格）** | 明亮白色宽带 `cover 0.13047` / `bbox 0.781×0.550` | **形状同源，亮度/面积偏大约 6~16×** |

  → P1-2 从「不知道 idx10/idx12 该不该画」变成**三类可定位的语义偏差**
  （shader 链 / 尺寸面积 / 亮度面积），且都有 30 个绝对时刻判据。
- **P1-1 判据落地**：`holy_trail_solo_grid200/idx17_FuzzAdd_Soft/` 30 帧
  `coverMean 0.02383` / `coverMax 0.02580` / `peakMax 0.35145` / `bboxWMax 0.18164` /
  `meanLumMax 0.02293`，与旧 8 帧量级一致（0.0236 / 0.2905 / 0.1732）；
  **视觉＝暗蓝柔光小圆点、无黑椭圆洞**。r49「幅度偏暗偏小」结论在 200ms 真值下成立，
  且现在可做逐时刻同刻验收。余项：`Default-Particle` 内置贴图 alpha 采样真值（P5-5 尾项）。
- **门禁**：`vue-tsc --noEmit` = 0；`qa-trace` 1905 行 / 一致 1779 / 派生 104 /
  无出处 22 / **diffs 0**。`src/` 零改动，未做无意义 200ms Web 复跑。
- **状态回填**：P5-6 ✅ / P5-5 🟡 主体完成 / P5-2 🟡 部分；P1-1、P1-2 从
  「⛔ 判据阻塞」改为「🟢 判据已补齐，待 200ms 同刻修复」；新增 P5-7 待决策；
  §4 看板 / §5 指针 / §7 口径例外 5 同步更新。
- **当前指针**：回到 **P1-1 / P1-2**，在新 200ms 逐层真值上做同刻 A/B 与语义修复；
  **P5-7 需用户拍板**；可并行 **P2-2**。

### 2026-11-29 · r51（P1-1 ✅ 完成：`ImageBitmap` premultiplyAlpha 语义根因 + 最小修复 + 200ms 同刻验收）

> 用户指令：**「继续」**（按 §5 指针推进 P1-1）。本轮**只改 1 个产品源码文件**
> `src/core/textures.ts`（+ 6 个只读取证探针 + 台账），不改 shader、不改参数、不造拟合系数。
> 口径：r50 新补 `docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/` 30 帧为 Unity 真值，
> 双边共用 `tmp-r44/holy_trail-grid200-times.json` 权威 200ms 时间表（三表逐项一致）。

- **环境**：Vite `5275 → HTTP 200`（`5277` 未启）；清理 80 个残留 headless Chrome。
- **逐层取证链（每一步都推翻一个假设，不做跳跃归因）**：
  1. `tools/qa-r51-alpha-chain.mjs` 运行时 dump：`map.colorSpace = ""`（`NoColorSpace`）、
     `base` 与 `lin` **逐位一致** → **推翻**「preset 漏改 colorSpace / sRGB→Linear 解码」原假设；
     `qa-r51-alpha-metrics.py` 量化 5 帧（`base/lin/srgb/rgbwhite_srgb/rgbwhite_lin`），
     `base bboxW 0.12598 / gt12 12697`、`srgb 0.08691 / 20475`、`rgbwhite_srgb 0.22266 / 39106`，
     而 Unity `bboxW 0.15918 / cover 0.01988 / peak 0.18893` → 问题在 **alpha 径向轮廓有效幂次**。
  2. `qa-r51-quad-projection.mjs` + `qa-r51-quad-metrics.py`：纯白 alpha=1 贴图把
     「quad 屏幕几何」与「贴图 alpha 轮廓」分离 → `white bboxW 0.31055` =
     Web 理论 quad `0.31064` = Unity BakeMesh 四角投影 `0.30953`；**quad 几何/投影无偏**，
     偏差是 `Default-Particle` 可见 alpha 圆在 quad 内占比：Unity `0.5143` vs Web `0.4057`（**1.26×**）。
     `qa-r51-size-chain.mjs` / `size-ab.mjs` / `qa-r51-radial.py` 同步排除 `sizeBase` 缩放与
     `startSize` 链路（`doc.sizeBase = q.size = bufSize = 9.34`，`PlaneGeometry(1,1)` ±0.5）。
  3. `qa-r51-alpha-scan.mjs` + `alpha-scan-metrics.py` 扫描 `RGB=α^p` / `A=α^p` 传递函数：
     `rgb_p1` 与 `a_p2` 命中 Unity `bboxW 0.15918 / gt12 0 / peak 0.18893`（径向 L2 0.00082）；
     即正确信号应为 `delta ∝ A²`，而 Web 实际接近 `A³`。
  4. `qa-r51-texdump.mjs`：归一 `uDisolveRange=(0,0)` / `uAlpha=1`，dump 运行时贴图确为
     `ImageBitmap`，`premultiplyAlpha=false` 只是 three Texture 标志、WebGL 上传时**只认 bitmap
     自身 alphaMode**；`uAlphaCh=[0,0,0,1]` / `uChannel=[1,1,1,0]`；
     `Default-Particle.png` md5 `5e0783e107780e1b643652acffb541b3`、64×64 严格灰度
     （`RGB≈A`，拟合 `log(rgb)=0.9970·log(a)`，corr 0.99999），Unity 内置导出 manifest 一致。
  5. **决定性 A/B** `qa-r51-premul-ab.mjs`：`createImageBitmap(blob, {premultiplyAlpha:'default'|'none'|'premultiply'})`
     四组同帧 → `orig / default / premultiply` **逐位一致**（`bboxW 0.12598`、`gt12 12697`），
     只有 `'none'` 命中 Unity（`bboxW 0.15918 / cover 0.01988 / peak 0.18893 / cx 0.45136 /
     gt12 0 / 径向 L2 0.000635`，其余为 `0.015103`）。
- **根因（语义级，非渲染调参）**：Unity `Texture2D` 采样**不预乘 alpha**；WebGL 上传
  `ImageBitmap` 时忽略 `UNPACK_PREMULTIPLY_ALPHA_WEBGL`，采用 bitmap 自身 `alphaMode`；
  `createImageBitmap` 默认 `premultiplyAlpha:'default'` 等价 `'premultiply'`，把 RGB 预乘 A。
  灰度图下 additive `SrcAlpha/One` 的 `delta = A × (A·rgb) ≈ A³`（Unity / `'none'` 为 `A²`），
  故可见圆小 `≈1.26×`。r49 旧结论「材质-贴图-混合的 alpha 幅度链」在此收窄到**解码上传环节**，
  与 HLSL gamma / ChannelPicker / 软粒子 fade / 羽化均无关。
- **最小修复**：`src/core/textures.ts` 的 `preloadImage()` 产品路径显式
  `premultiplyAlpha:'none'`（保留 `colorSpaceConversion:'none'` / `imageOrientation:'none'`），
  新增 `?legacyBitmapPremul=1` 回退 `'default'` 精确复现修复前行为；
  `<img>` fallback 与 `deriveGrayAlpha` 不受影响。影响面＝所有走 `ImageBitmap` 的贴图上传，
  属**全库级解码语义对齐**，不是为 idx17 做的特例。
- **门禁全绿**：`npx vue-tsc --noEmit` = 0；`node tools/qa-trace.mjs`
  `rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`；
  `npx vite build --emptyOutDir=false` **✓223 modules / built in 25.30s**。
- **A/B 回退协议 ✅**（`tmp-r51/ab-verify.txt`）：`legacy-FULL` vs 修复前 `tmp-r51/holy-full-ours`
  **30/30 逐位一致**（`diffPx(>0)=0 / (>12)=0 / maxDelta=0`）；`legacy-SOLO` vs
  `tmp-r51/holy-solo-ours` 同样 30/30；`product` vs `legacy` 全幅 1,392,173 像素 `>0`、
  657,582 像素 `>12`、maxDelta 84 → 改善确实来自该语义开关。
- **200ms 同刻验收（solo idx17，30 帧，`tmp-r51/r51fix-cmp-{product,legacy}/`）**：
  | 指标 | legacy（修复前） | product（修复后） | Unity |
  |---|---|---|---|
  | `meanDiffPx` | 47135.9 | **40350.5** | — |
  | `meanAbsDLum` | 0.00082 | **0.00025** | — |
  | `meanIoU` | 0.6597 | **0.9172** | — |
  | `worstScore` | 0.09949 | **0.07042** | — |
  | `oursMeanLum` | 0.02177 | **0.02262** | 0.02252 |
  | `firstDivergeAt` | 0.2 | **3.0** | — |
  | `emptyMismatchTicks` | [] | [] | — |
  `core` 比值 `mean(o/u meanLum)` `0.9675 → 1.0049`、`mean(o/u cover)` `0.6587 → 1.0297`
  （从 r49 的 0.56~0.83× 收敛）；early-3 `maskMean` 比值 `0.901/0.968/0.968 → 0.925/1.005/1.005`，
  `dLum`/`dCover` 同步改善 → **P1-1 DoD 三条全部满足**（P1-3 顺带收敛）。
- **全幅 200ms 同刻验收（`tmp-r51/r51fix-cmp-full-{product,legacy}/`）**：
  `meanDiffPx 47142.2 → 44177.6`、`meanAbsDLum 0.00246 → 0.00127`、
  `meanIoU 0.7756 → 0.8908`、`oursMeanLum 0.02549 → 0.02670`（Unity 0.02796）、
  `emptyMismatchTicks []`；逐时刻 **24/30 改善**。
- **残余如实登记（§0 规则 6，不粉饰）**：solo 4/30、全幅 6/30 变差时刻**全部**是
  r50 已登记的 Unity 整数秒 state A（`t=0.8/1.0/3.0/4.0/5.0/6.0`）；
  t=1.0/2.0 Web 同为 state A 时 `score=0.00020`，t=3.0~6.0 `U_peak 0.18893` vs
  `O_peak 0.35145` → 是**周期二值态 / 相位漂移**，与本次 alpha 修复无关
  （修复前较小的错误圆恰好「误打误撞」贴近 state A）。全幅 `worstScore product 0.12167`
  > legacy `0.11176`（t=4.0，`U_peak 1.0 / U_maskMean 0.34927` vs `O_maskMean 0.22635`），
  叠加其它层残余 → 单列 **P1-4**，待 **P5-7** 决策后复核；**不回退修复、不造系数、不为 IoU 做特例**。
- **本轮新增/使用产物**：`tools/qa-r51-{alpha-chain,alpha-metrics,alpha-scan,alpha-scan-metrics,
  texdump,premul-ab,quad-projection,quad-metrics,radial,size-chain,size-ab}.{mjs,py}`；
  `tmp-r51/{alpha-chain,alpha-scan,texdump,premul-ab,quad-proj2,r51fix-solo-product,
  r51fix-solo-legacy,r51fix-full-product,r51fix-full-legacy,r51fix-cmp-*,ab-verify.txt,
  r51fix-tick-attribution.txt,r51fix-qa-trace.log,r51fix-build.log}`。
- **状态回填**：P1-1 ✅、P1-3 🟢 顺带收敛、新增 P1-4 🟡 / §7.6 口径例外；
  §1 指针、§4 看板、§5 指针同步更新；`pipeline-cutover.md §14.31`、
  `HANDOFF.md`（口径日期 / 缺口 29 / §10）、`.workbuddy/memory/2026-11-29.md` 落账。
- **当前指针**：移到 **P1-2**（silver idx6 `Uber Cubemap` / idx10 尺寸 / idx12 亮度三类偏差）；
  **P1-4** 待判据、**P5-7 需用户拍板**；可并行 **P2-2**。

### 2026-11-30 · r52（P1-2 部分完成：`alphaIsTransparency` 灰度派生 alpha 语义 + idx10 尺寸面积闭合）

> 用户指令：**「继续」**（按 §5 指针推进 P1-2）。本轮**只改 1 个产品源码文件**
> `src/core/textures.ts`（+ 4 个可复跑探针 / 驱动 + 台账），不改 shader、不改参数、
> 不碰 `brightness` / `alphaGamma` / 拟合系数（§9.3），不碰 Unity 真值源（P5-7 待决策）。
> 口径：r50 补的 `docs/unity-ref/silver_shootingstar_solo_grid200/`（全幅 30 + idx6/10/12
> 各 30 = 120 帧）；双边共用 `tmp-r44/holy_trail-grid200-times.json` 权威 200ms 时间表
> （**12 份 `times.json` 逐项一致**：修复前 product / r52fix-product / r52fix-legacy × 4 组）。

- **环境**：Vite `5275 → HTTP 200`；精确清理 56 个 `--user-data-dir=...fvx_...` 残留
  headless Chrome（`node regression` 进程 0）后重抓，避免旧 profile 干扰。
- **先重抓 r51 新基线**（`tools/qa-r52-silver-grid200.mjs`，`tmp-r52/silver/product_*`，
  08:28 抓、早于 08:54 的 `textures.ts` 修改 ⇒ **即 r52 修复前产品基线**）：
  `tools/qa-r52-silver-metrics.py` 逐层量化 `summary-product.txt` 得
  `full O/U cover 19.892 / bboxW 4.791 / meanIoU 0.0986`、
  `idx06 O/U cover 188.612（cyanPx O 57154）`、`idx10 O/U cover 2.617 / bboxW 1.617`、
  `idx12 O/U cover 16.334 / bboxW 2.508` → 三类偏差全在，但**量级参照不能替代同刻验收**。
- **逐层取证（每步证伪一个假设）**：
  1. `tools/qa-r52-size-chain.mjs`（`size-chain-idx10.json`）：修正 1024² holder 后
     `camera.aspect=1 / projM00=projM11=2.355852 / fov=46`；
     `doc.sizeBase = q.size = bufSize = [4,4,4]`、`PlaneGeometry(1,1)` ±0.5、
     `alignedPosition = position.xy*size.xy` ⇒ 理论 quad 全宽 `0.766`，与 Web `bboxW 0.75~0.82`
     一致、Unity 仅 `0.43~0.52` → **不是 quad 几何/投影偏大，是贴图有效 alpha 可见区域铺太满**。
  2. **决定性贴图 A/B** `tools/qa-r52-tex-ab.mjs`（t=2.0，idx10 batch=9）：
     `StarFlare_1.png` 源 A `min=max=255`、`_mask.png` A 为灰度 `corr(lum,A)=0.9997`；
     运行时把 `map` 换成 `base / white / gray / mask` 四帧 →
     `Unity bboxW 0.46582 / cover 0.16833 / peak 0.36163`；
     `base 0.79004 / 0.45541 / 0.49105`、`white 1.0`、`gray 0.46777 / 0.15151`、
     `mask 0.46875 / 0.15112` → **gray/mask 命中 Unity，A 恒 255 是根因**。
  3. 语义来源（非拟合）：`tools/unity-sync-textures.py:151-156` 对 `amax-amin<=8` 的贴图
     另存 `<name>_mask.png`（把亮度搬进 A）；索引 `StarFlare_1` 有
     `alphaIsTransparency:true` 但**漏标** `alphaSource:'gray'`。全库 781 张中
     已标 gray 34 张、`A 恒定 + RGB 有形状` 597 张、其中 `alphaIsTransparency:true` 且带
     `_mask.png` 的 83 张 → **本轮修复刻意收窄到这 83 张**，不一次性波及 597 张。
- **最小修复**：`src/core/textures.ts` 新增 `LEGACY_ALPHA_FROM_GRAY` /
  `indexAlphaIsTransparency()` / `alphaNeedsGrayBake()`（`aMax-aMin<=8 && rgbMax-rgbMin>8`，
  与导出端同一判据）；`preloadImage()` 的 `createImageBitmap` 主路径与 `<img>` fallback
  同时加入 `grayBake`，命中时 `deriveGrayAlpha()` 把 Rec.709 亮度写进 A，结果入 `imgCache`。
  `?legacyAlphaFromGray=1` 回退到修复前（直接用源 A）。**不写盘、不改索引、不造系数**；
  纯色 / 纯白 / A 自带形状 / 已标 gray 的贴图一律不受影响。
- **200ms A/B 复跑**（`r52fix-product` / `r52fix-legacy`，各 4 组 × 30 帧，
  `tools/qa-r52-compare-all.mjs` 一键驱动 8 组 `qa-grid200-compare.py` + 2 组 metrics +
  `qa-r52-ab-verify.py`）：
  - **A/B 回退协议 ✅**（`tmp-r52/silver/ab-verify.txt`）：`r52fix-legacy` vs 修复前
    `product_*` 四组 **各 30/30 逐位吻合**（`sum(>0)=0 / sum(>12)=0 / maxDelta=0`）；
    `product` vs `legacy`：full `sum(>0) 18,815,695 / maxDelta 247`、
    idx10 `17,297,601`（10 帧空帧逐位相同）、idx12 `5,610,087`、
    **idx06 30/30 完全相同**（该层无 `_MainTex`，修复对它零影响，吻合语义预期）。
  - **idx10 同刻验收 ✅**（20/30 改善、0 变差、10 空帧持平，`mean(dScore)=-0.59555`）：
    | 指标 | legacy | product | Unity |
    |---|---|---|---|
    | `meanDiffPx` | 576821.9 | **338317.2** | — |
    | `meanAbsDLum` | 0.03526 | **0.00185** | — |
    | `meanIoU` | 0.5867 | **0.6831** | — |
    | `worstScore` | 1.09405 | **0.15082** | — |
    | `oursMeanLum` | 0.07487 | **0.04043** | 0.03961 |
    | `emptyMismatchTicks` | [] | [] | — |
    `O/U mean` 比值：`cover 2.617→0.882`、`bboxW 1.617→0.975`、`bboxH 1.629→1.001`、
    `meanLum 1.890→1.021`、`maskMean 1.127→1.204` → **尺寸/面积/亮度全部收敛到 Unity 量级**。
  - **full 同刻验收**（25/30 改善、5 变差，`mean(dScore)=-0.28812`）：
    `meanDiffPx 652845.7→382527.4`、`meanAbsDLum 0.13122→0.10415`、
    `meanIoU 0.0986→0.1224`、`worstScore 2.69350→2.36799`。
  - **idx12**（15 改善 / 15 变差，`mean(dScore)=-0.00107`）：`meanAbsDLum 0.05286→0.05292`、
    `worstScore 1.51379→1.51515`、`O/U cover 16.328` 未动 → **r52 修复对它无语义作用**。
  - **视觉验收**（`tmp-r52/silver/r52fix-compare-sheet.png`，4 视图 × Unity/修复前/修复后/差异，
    t=2.0）：idx10 从「铺满的大白团」收敛为「小柔光星芒」，形状明显贴近 Unity；
    **idx6 青色硬边方块、idx12 明亮白色宽带、FULL 整体形状仍与 Unity 差异巨大**。
- **门禁全绿**：`npx vue-tsc --noEmit` = 0；`node tools/qa-trace.mjs`
  `rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`；
  `npx vite build --emptyOutDir=false` **✓223 modules / 2m27s**。
  日志 `tmp-r52/silver/r52fix-{typecheck,qa-trace,build}.log`、`compare-all.log`。
- **残余如实登记（§0 规则 6，不粉饰、不扩面、不回退）**：
  - **P1-2 整体未闭合**（🟡 部分完成）：只闭合 idx10 一类。
  - **idx6 → P3-1**（新增 **P1-6** 指向，不重复立项）：`Uber Cubemap` 颜色/alpha 链
    消费端缺失（缺口 31），r52 复验 0/30 变化、`cyanPx` 恒 57154，证实独立缺口。
  - **新增 P1-5**：idx12 亮度/面积 16× 偏差，待逐层归因（Unity 暗细线圈 vs 我方亮白带、
    `cyanPx U 1411 / O 0`）。
  - **full 空帧错配 17 ticks 前后完全不变**：按 r50 §7.5 口径，Unity FULL 与 solo 共享
    随机流、活动窗口不可互推，全幅 `emptyMismatchTicks` 不能单独判定 Web 时序错；
    5 个变差时刻（t=4.2/4.4/4.8/5.0/5.4）全部 `U_cover=0.0`、`O_cover` 变化仅
    0.0008~0.0038，属 idx6/idx12 残余叠加的空帧错配，**与本次 alpha 派生无关**。
  - P1-4 / P5-7 状态不变，仍待判据 / 待用户决策。
- **本轮新增产物**：`tools/qa-r52-{silver-grid200,silver-metrics,size-chain,tex-ab}.{mjs,py}`、
  `tools/qa-r52-{compare-all.mjs,ab-verify.py,compare-sheet.py}`；
  `tmp-r52/silver/{r52fix-product_*,r52fix-legacy_*,cmp-r52fix-*,summary-*,ab-verify.{txt,json},
  r52fix-compare-sheet.png,compare-all.log,r52fix-*.log}`。
- **状态回填**：P1-2 🟡 部分完成、新增 P1-5 🟡 / P1-6 ➡️ P3-1、§1 指针 / §3 明细 /
  §4 看板 / §5 指针 / §7.7 口径例外 / §8 r52 日志；`pipeline-cutover.md §14.32`、
  `HANDOFF.md`（口径日期 r52 / §10）、`.workbuddy/memory/2026-11-30.md`。
- **当前指针**：移到 **P1-5**（silver idx12 亮度/面积 16× 偏差逐层归因）；
  **P1-4 待判据**、**P5-7 需用户拍板**；可并行 **P2-2**。

### §8.3 第五十三轮（r53）· P1-5 尺寸链闭合：`meshBounds` 运行时真值几何

- **对象**：`ROADMAP.md §5` 指针 **P1-5** / 任务 `#79`。用户「继续」。
- **环境恢复**：`5275 -> HTTP 200`；清理残留 headless Chrome 96 个；任务 `#79` 置 `in_progress`。
- **口径可信性**：`tmp-r53/idx12-ab/base.png` 与 `tmp-r52/silver/r52fix-product_idx12/silver_shootingstar_09.png`、
  `tmp-r53/idx12-probe/base.png` **逐位吻合**（`identical=True / sum(>0)=0 / maxDelta=0`）。
- **第一轮 A/B（贴图/遮罩 9 变体，`tools/qa-r53-idx12-ab.mjs`）**：
  `batches[13]` = idx12（`SpriteBatch`，真实 Mesh `count=275 / index=1296`）；
  `uAlphaCh=[1,0,0,0]`、`uAlphaOv=[1,1,1,0]`、`UBERFX_ALPHAMAP` 已接；
  `instance color` 恒为 `[0.75,1,0.994,0.881]` ⇒ **`startColor` 青绿已消费，颜色链不是根因**；
  `cyanColor` 变体 `diffPx=0`（改 instance buffer 不上传，变体无效，如实作废）。
  `aoR` / `aoMask` 只把 `meanLum` 从 0.0833 降到 0.0658 / 0.0678，`cover` 仅 0.1293→0.1167
  ⇒ **`ChannelPickerAdd` 的 3L 饱和只影响亮度，不是面积 10× 主因**（且 `[1,1,1,0]` 是 HLSL 真值语义，不是 bug）。
  `mapWhite` / `aoWhite` 反而更亮更大；`mapMask` 几乎不变（`_mask` A ≈ R）。
  **`geoHalf`（Z×0.5）把 `bboxH 0.5498→0.31445`（Unity 0.2793）⇒ 几何 Z 被多拉了一倍**，
  但所有 9 变体 `bboxW` 恒在 0.78~0.85（Unity 0.3066）⇒ X 方向另有系统性偏差。
- **视觉取证（`tmp-r53/idx12-visual-grid.png` / `ab-sheet.png`）**：Unity＝暗青白**紧凑细线 twirl 线圈**；
  Web 所有贴图变体＝**3~4 条明亮白色 S 形宽飘带**；`geoHalf` / `combo` 只是把飘带压扁成横波。
  **形状本身错，不是同一几何的亮度差** ⇒ 根因在几何尺寸链。
- **第二轮 A/B（几何剥离 9 变体，`tools/qa-r53-idx12-geo-ab.mjs`）**：
  `u=meshBoundsMaxAxis=1.365735`、`ls=lengthScale=2`、`shift=(pivot-0.5)=[-1,-0.5,0.38]`。
  `geoUnity`（去掉 ls 与 pivot 平移）的 bbox 跨度 `[1.1839,1.2092,1.3657]`
  **逐项等于 Unity `meshBounds.size`**；`diffPx 177133→64478`、`meanAbsDLum 0.06409→0.02562`。
  `geoRotY` / `geoRotX` 呈现紧凑线圈 ⇒ bin 几何轴向与观察角仍需真值对齐（本轮不擅自扩面）。
  粒子 dump：11 个粒子位置**全部重合在 `(0,1,0)`**、`size 0.479~0.966`、
  `renderMode=2 (Mesh)`、`instGeo=true` ⇒ **bboxW 2.5× 不是粒子分布/startSize 造成**。
- **第三轮 A/B（Unity 真值几何，`tools/qa-r53-idx12-fix-ab.mjs`）决定性算术**：
  `base = aligned × u` 的 X/Y 包围盒 `[-0.5766,0.6073] / [-0.5377,0.6715]`
  与 Unity `meshBounds.min/max` 的 X/Y **逐位吻合**，只有 Z 差 `+1.2018`；
  **`needZ = 1.2018` 恰等于 `pivot.z(0.88) × meshBounds.z(1.365735) = 1.2018`**（不是拟合系数）。
  `correctBB = [-0.5766,-0.5377,-0.1032] ~ [0.6073,0.6715,1.2626]` 与 Unity 真值逐项吻合到 1e-4。
  `geoCorrect`：`diffPx 59994`、`meanAbsDLum 0.02281`；`geoCorrectAoR`：`diffPx 58111`、
  `meanAbsDLum 0.01836`（`-71%`），视觉从大飘带收敛为**单个紧凑螺旋线圈**。
- **静态根因**：`quarksBridge.ts:1903` 把 pivot 写成 `[pivot[0], pivot[1], 0]`
  ⇒ **Unity 真值 `pivot.z=0.88` 被硬编码丢弃**；`transformedMesh()` 又用 `(pv-0.5)` 三轴归一化平移
  （把几何沿 X 推走 `-1.3657`、沿 Y `-0.6829`），再叠加 `lengthScale=2` 沿 Z 拉伸。
  而 `meshBounds` 是 Unity 探针导出的**已含 pivot 锚点的运行时包围盒**，三者重复计数。
  代码 `:1914-1920` 自己已写明「`lengthScale` 只在 RenderMode=Stretch 生效、原生 Mesh 不该
  再沿 Z 拉一次」，但 `nativeMeshDecal` 豁免只锁在 `align=Velocity`，**漏了 `align=Local/World`**。
- **最小语义修复**（`src/core/quarksBridge.ts`）：
  新增 `LEGACY_MESH_LOCAL_BOUNDS`（`?legacyMeshLocalBounds=1` 精确回退）；
  新增 `alignedToUnityBounds(geo, meshBounds)`：按 `size` 逐轴缩放 + 平移到 `min`，
  **不叠 `lengthScale`、不叠归一化 pivot 平移**，输出几何与 Unity 运行时包围盒逐项吻合；
  收窄到「原生 Mesh + Local/World + 完整 `meshBounds` + `pivot.z≠0`」的 **103 层**
  （全库 `Mesh+Local/World` 共 2874 层，其余保持 r42 行为，避免无真值扩面）。
- **200ms 同刻 A/B（`tools/qa-r53-compare-all.mjs`、`tmp-r53/ab-verify.txt`）**：
  两组 `r53fix-product` / `r53fix-legacy` 各 4 组 × 30 帧，`times.json` 30 点逐项一致。
  - **A/B 回退 ✅**：`legacy` vs 修复前 `r52fix-product` **4 组各 30/30 逐位吻合**（`maxDelta=0`）。
  - **影响面 ✅**：`product` vs `legacy` **只有 idx12 与 full 变化**，idx06 / idx10 **30/30 逐位不变**。
  - **idx12**：**30/30 改善 / 0 变差**，`meanDiffPx 187882.7→55678.3`（-70%）、
    `meanAbsDLum 0.05292→0.01642`（-69%）、`worstScore 1.51515→0.69796`、
    `oursMeanLum 0.07588→0.03938`（Unity 0.02296）、`mean(dScore)=-0.69514`。
    `O/U` 均值：`cover 16.328×→4.399×`、`bboxW 2.504×→0.767×`、`bboxH 1.873×→0.982×`、
    `meanLum 3.305×→1.715×` ⇒ **尺寸/面积链结构性闭合**。
  - **full**：**30/30 改善**，`meanDiffPx 382527.4→311379.1`、
    `meanAbsDLum 0.10415→0.06980`、`worstScore 2.36799→1.63302`、`mean(dScore)=-0.54917`。
  - **idx06 / idx10**：完全持平，`mean(dScore)=0`。
- **视觉验收（`tmp-r53/r53-verify-sheet.png`，3 行 × 6 时刻）**：
  Unity＝暗细线小线圈；修复前＝3~4 条大 S 亮飘带；修复后＝**单个紧凑螺旋线圈**，
  尺寸与 Unity 同量级。仍偏亮偏白、位置偏左、朝向为横向 S 圈而非圆环、尾段时序有差。
- **门禁全绿**：`vue-tsc --noEmit` = 0；`node tools/qa-trace.mjs`
  `rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`；
  `npx vite build --emptyOutDir false` **✓223 modules / BUILD_EXIT=0**
  （首次 `npm run build` 因环境侧 `safe-delete` 清空 `dist` ETIMEDOUT 失败，非代码错误）。
  日志 `tmp-r53/r53-{typecheck-vue,qa-trace,build2,compare-all}.log`。
- **残余如实登记（§0 规则 6，不粉饰 / 不扩面 / 不回退 / 不造系数）**：
  - **P1-5 只标 🟡 部分完成**：尺寸链闭合，但 DoD 的「`cyanPx` 不再恒 0」**未达成**
    （`U mean 1411 / O 0`）、`peak≈1.0` 白饱和、`cover` 仍 4.399×、
    **`meanIoU 0.2225→0.1836` 退化**（几何对齐 Unity bounds 后屏幕位置偏移）、
    线圈朝向与尾段空帧错配仍在 ⇒ 单列 **P1-7**。
  - **不以指标掩盖形状**：第一轮 `geoRotZ` 的 `bboxIoU` 最高但形状仍是 S 带；
    按用户「必须看视觉形状」口径不采信，改以 `geoCorrect` 的线圈形状为准。
  - P1-2 残余 idx6 → **P3-1**（缺口 31）；full 空帧错配 17 ticks 前后不变，
    按 r50 §7.5 口径不能单独判定 Web 时序错；P1-4 / P5-7 状态不变。
- **本轮新增产物**：`tools/qa-r53-idx12-{ab,geo-ab,fix-ab}.mjs`、
  `tools/qa-r53-idx12-{ab-metrics,geo-metrics,fix-metrics,verify-sheet}.py`、
  `tools/qa-r53-{compare-all.mjs,ab-verify.py}`、
  `tmp-r53/idx12-{visual-grid.png,textures.png,ab/,geo-ab/,fix-ab/}`、
  `tmp-r53/{ab-verify.txt,ab-verify.json,r53-verify-sheet.png,r53-*.log}`、
  `tmp-r52/silver/{r53fix-product_*,r53fix-legacy_*,cmp-r53fix-*,summary-r53fix-*}`.
- **状态回填**：`ROADMAP.md`（§1 / §3 P1-5 🟡 + 新增 P1-7 / §4 / §5 指针→P1-7 / §8.3）、
  `pipeline-cutover.md §14.33`、`HANDOFF.md`（口径日期 r53 / 头部 / 缺口 33 / §10）、
  `.workbuddy/memory/2026-11-30.md`、TaskList（`#79` completed / 新建 `#80`）。
- **当前指针**：移到 **P1-7**（silver idx12 亮度/线宽/青色/位置与时序）；
  **P1-4 待判据**、**P5-7 需用户拍板**；可并行 **P2-2**。

### §8.4 第五十四轮（r54）· P1-7 逐层归因完成 / 明确阻塞（零源码改动）

- **对象**：`ROADMAP.md §5` 指针 **P1-7** / 任务 `#80`。用户「继续」。
- **环境**：`5275` 由 `000` 恢复为 `200`；Unity `Tuanjie.exe 2022.3.62t18` 首次因
  `https_proxy` / `HTTPS_PROXY` 大小写重复触发 Bee `Hashtable` 异常（清 `env -u` 后成功），
  残留 `TuanjieLockfile` 清除后重跑 `EXIT=0`。
- **第一轮 12 变体运行时 A/B**（`tools/qa-r54-idx12-ab.mjs` / `tmp-r54/idx12-ab/`）：
  `base` 与 `r53fix-product_idx12/frame09` **逐位吻合**（`diffPx=0 / maxDelta=0`）。
  运行时 dump：`custom1.x=Constant 6`（`vCustom1.x+1=×7`）、`doc.brightness=1.4`、
  `particleNum=11` 位置全重合 `(0,1,0)`、`size 0.479~0.966`、instance color
  `[0.75,1,0.9945,0.881]`、`uAlphaOv=[1,1,1,0]`、`blending=NormalBlending`。
  量化（`tmp-r54/idx12-ab/ab-metrics.{txt,json}` / `ab-sheet.png`）：
  | 变体 | cover | meanLum | peak | cyanPx | bboxIoU | absDLum |
  |---|---|---|---|---|---|---|
  | Unity | 0.01215 | 0.02429 | 0.95686 | 2786 | 1.000 | 0 |
  | base | 0.03877 | 0.04290 | 1.00000 | 0 | 0.1050 | 0.02554 |
  | aoR | 0.03604 | 0.03746 | 1.00000 | 0 | 0.1032 | 0.02032 |
  | aoMask | 0.03689 | 0.03822 | 1.00000 | 0 | 0.1113 | 0.02083 |
  | aoWhite | 0.04961 | 0.04840 | 1.00000 | 0 | 0.1274 | 0.03052 |
  | mapMask | 0.03874 | 0.04236 | 1.00000 | 0 | 0.1058 | 0.02499 |
  | mapWhite | 0.04531 | 0.05367 | 1.00000 | 0 | 0.1065 | 0.03600 |
  | oneParticle | 0.00559 | 0.02215 | 0.76023 | 0 | 0.0666 | 0.00566 |
  | additive | 0.03878 | 0.04552 | 1.00000 | 0 | 0.1050 | 0.02814 |
  | noCustom1 | 0.03599 | 0.03598 | 0.88723 | 25331 | 0.1056 | 0.01963 |
  | rotY | 0.05282 | 0.04067 | 0.90993 | 32926 | 0.3765 | 0.02309 |
  | rotX | 0.05338 | 0.04880 | 1.00000 | 0 | 0.3860 | 0.03020 |
  | combo | 0.03321 | 0.03260 | 0.85724 | 19479 | 0.1025 | 0.01628 |
  ⇒ 遮罩 / 主贴图 / 混合三类只小幅改亮度，**形状与颜色主因不在其中**；`rotX`/`rotY`
  的 `bboxIoU` 提升是 bbox 覆盖放大（`bboxW 1.65~1.73×`），按「必须看视觉形状」不采信。
- **像素分布判据（决定性）**：Unity `meanRGB=[74.2,86.0,87.6]` / `all>240=0` /
  `lum p99=0.833` / `cyanPx=2786`；Web base `[151.9,152.2,153.4]` / `0.08` / `0.988` / `0`；
  `noCustom1` `[91,120.8,121.2]` / `0` / **`0.828`** / 25331。Unity 在 ×7 下零饱和，
  与 Web 输出链不等价。
- **Unity 硬判据（新建 `Assets/Editor/Custom1StreamProbe.cs`）**：
  `docs/unity-probe/custom1-streams-silver.json` 实证 14 层的 `GetActiveVertexStreams`、
  Custom Data 模块配置与逐粒子 `c1x`。**idx12 `streams=[Position,Normal,Color,UV,Custom1XYZW]`、
  `c1x=Constant 6 / mult=1`** ⇒ ×7 是 Unity 真值，不删；idx10 例外是 `Custom1XYZ`（3 分量）。
  探针 `Simulate` 在该 prefab 上多数层不产生粒子（仅 idx1 读到 3.89 / 7.83），逐粒子
  `c1x` 真值未取到，登记为探针局限，不影响静态顶点流结论。
- **逐条排除 / 坐实**：
  ① `gradientOf()` 有 `colorLife` 分支（idx12 命中）直接 `return Q.Gradient`，**完全不读
  `brightness`** ⇒ 兜底值 1.4 假设推翻；② HLSL `docs/uberfxsg.hlsl` L960-970 坐实
  `×(IN.uv0[2]+1)`，r38 §14.17 已验证全库；③ `oneParticle` 指标最优但等于砍 Unity
  `rate=5` 真值，不作修复；④ `startRotation=TwoConstants[6.283185,0]` 已消费
  （10 个粒子四元数角度 23°~275°），差异属 RNG / P5-7；⑤ `noCustom1` 让青色回来但
  是删真值，`combo`/`rotY` 的 cyanPx 同理，均不采信为修复。
- **第二轮旋转 A/B**（`tools/qa-r54-idx12-rot-ab.mjs`）：`rotation` 实为四元数
  `[0,0,sin θ/2,cos θ/2]`，脚本用 `.z=a` 破坏了四元数 ⇒ `rotSpread*` 三张全黑**作废**；
  `base`/`noC1` 有效，仅作口径复核。
- **结论 / 阻塞**：P1-7 **逐层归因完成、明确阻塞**，DoD 的 `cyanPx` / `meanIoU` 未达成，
  不粉饰、不凑视觉。根因需 Unity 侧「UberFXSG Surface 输出 / 色彩空间 / blend / 光照」
  判据 ⇒ 新增 **P5-8**（⛔ 阻塞）。`src/` **零改动**，无 200ms product/legacy 复跑
  （无产品修复可验）；门禁 `vue-tsc 0` / `qa-trace 1905 行 diffs 0` / `vite build ✓`、
  Chrome 残留清 0。
- **本轮新增产物**：`tools/qa-r54-idx12-{ab,rot-ab}.mjs`、`tools/qa-r54-idx12-metrics.py`、
  `D:/unity-editor/projects/VFXRef/Assets/Editor/Custom1StreamProbe.cs`、
  `docs/unity-probe/custom1-streams-silver.json`、
  `tmp-r54/{idx12-ab/,idx12-rot/,custom1-streams.json,custom1-streams.log,r54-*.log}`。
- **状态回填**：`ROADMAP.md`（口径日期 r54 / §1 / §3 P1-7 🟡 / §4 看板 + P5-8 / §5 指针→P2-2 / §8.4）、
  `pipeline-cutover.md §14.34`、`HANDOFF.md`（口径日期 r54 / 头部 / 缺口 **34** / §10）、
  `.workbuddy/memory/2026-11-30.md`、TaskList（`#80` 保持 in_progress / 新建 `#81` P5-8、`#82` P2-2）。
- **当前指针**：移到 **P2-2**；**P1-4 待判据**、**P5-7 需用户拍板**、**P5-8 ⛔ 阻塞**。

### 8.5 第五十五轮（r55）· P2-2 取证 + `maxParticles` 活跃上限语义修复（新缺口 35 闭合）

- **判据重建**：rpw 全幅 200ms 25 帧（0.2~5.0）`docs/unity-ref/rock_pulsing_wall_grid200/`；
  逐层 8 帧（0.625~5.0）`docs/unity-ref/rpw_each46/idx19_*` / `idx21_*`（与 root 8 帧同次
  运行共享随机流）；QuadProbe `r42-quadprobe-rpw.log`：idx19 `vel=(0,0,0)`、粒子 51/38/30、
  长轴 `(0,6.54,3.78)` 长 7.554、`startXY=(2,5)`、`lengthScale=-1.5`。
- **取证（只读）**：`qa-r55-stretch-dump.mjs` / `qa-r55-solo-count.mjs` 锁定 5 个 Stretch 批次
  （`ZERO_SPEED_STRETCH` defines）：**b4=idx19、b6=idx21**；shader 侧 `velocity.xyz` 模长
  0.0008~0.0028 **全部 <5e-3**（Unity 真值速度 1~2 被 `speedFactor=0.001` 打包），
  来源为 `velocityOL` y=-2~-1（idx19 `startSpeed=0`）/ `startSpeed 0.01~1`（idx21）；
  burst `cycles=1` 一次性语义已正确；**`doc.emission.maxParticles=20` 存在但 engine 不传、
  quarks `spawn()` 无上限截断、`rendererSettings.maxParticle` 是死字段** ⇒ idx21 72~122 粒。
- **方向反转**：r42 登记的「idx19 少画 4× / idx21 少画 7×」在 r54 基线下已是**多画**：
  product（零速 fallback 生效）cover O/U 均值 idx19 **1.75×** / idx21 **4.07×**；
  `legacyZeroSpeedStretch=1` 为 3.20× / 6.45× ⇒ fallback 有效但未闭合。
- **修复（2 个 `src/` 文件）**：`engine.ts` 加 `LEGACY_MAX_PARTICLES` 并把
  `obj.emission.maxParticles` 传给 `buildQuarksSystem`；`ParticleSystem.spawn()` 按
  `rendererSettings.maxParticle` 截断活跃粒子数（达上限不发新粒子、不清除存活粒子，
  未写时不截断保持历史行为）。影响面：全库 **120 presets / 604 层**（`maxParticles<1000`）。
- **200ms 同刻验收**：A/B 回退 `r55fix-legacy` vs 修复前 `product`：idx19/idx21 各 **8/8
  逐位吻合**、full **25/25 逐位吻合**（清理 168 个残留 Chrome 后复抓；首轮 frame00 的 84px
  确认为资源耗尽噪声）；holy `product vs legacy` **30/30 diffPx=0**（maxPS=2 层实际粒子本就
  ≤2，零回归）；silver `r55fix-product` vs `r53fix` 基线 **30/30 逐位不变**（无 maxPS<1000 层）。
  idx21 粒子数 **72→20 / 28→16 / 30→20**（≤Unity 上限 20），cover **4.07×→3.25×**
  （t=0.625 9.80×→6.11×）、`meanLum 1.078×→1.014×`；idx19 不变（maxPS=1000，符合预期）。
  rpw full 逐时刻 **14 改善 / 5 变差**（4 个 <0.002 噪声级；t=2.8 `score +0.039` 归因：
  cover 0.09198→0.08849 向 Unity 0.07908 收敛，diffPx 上升来自截断粒子删除区域的 RNG
  个体错位，符合 P5-7 不可逐位复现口径），`meanIoU 0.4409→0.4428`。
  视觉 sheet `tmp-r55/r55-verify-sheet.png`：idx21 烟团明显缩小向 Unity 暗细烟收敛；
  idx19 三行逐帧相同。**门禁**：`vue-tsc 0` / `qa-trace 1905 行 diffs 0` / `vite build ✓`。
- **残余（如实登记）**：idx19 cover 1.75×、idx21 3.25× 仍多画（bboxW/H≈1.1~1.3×
  而 cover 3× ⇒ 贴片内可见 alpha 面积链，同类 P1-1 / P1-2）；P2-2 本体「`eps=5e-3`
  语义化 + 长度公式」未做（r56）；`legacyZeroSpeedStretch=1` 与 `legacyMaxParticles=1`
  两个开关可分别精确回退。
- **产物**：`tools/qa-r55-{rpw-grid.mjs,rpw-metrics.py,stretch-dump.mjs,solo-count.mjs,ab-verify.py,verify-sheet.py}`；
  `tmp-r55/{rpw/,holy/,silver/,cmp-*,r55-*.log,r55-ab-verify.txt,r55-verify-sheet.png,rpw-layer-metrics.{txt,json}}`。
- **状态回填**：`ROADMAP.md`（口径 r55 / §1 / §3 P2-2 🟡 / §4 看板 / §5 指针注释 / §8.5）、
  `HANDOFF.md`（口径 r55 / 头部 / 新增缺口 **35** / §10）、`pipeline-cutover.md §14.35`、
  `.workbuddy/memory/2026-11-30.md`、TaskList（`#82` 保持 in_progress / 新建 `#83`）。

### 8.6 第五十六轮（r56）· P2-2 本体：speedFactor 千倍缩放修复 + Unity StretchedBillBoard 完整语义

- **问题链重建**：r55 取证锁定 `velocity.xyz` 模长 0.0008~0.0028 全 <5e-3，归因 `speedFactor=0.001` 打包污染（`quarksBridge.ts:1200` 传 0 → `BaseSpriteBatch.ts:184` 兜底 0.001 → 千倍缩放）。但非零速分支的 vendor 公式
  `viewVelocity * (1.0 + lengthFactor/vlength) * avgSize` 把**速度大小混入长度**（vlength↓ → 长度↑），与 Unity 完全反向；故 5e-3 阈值只是「让所有层走零速 fallback 避开错公式」的 workaround，不是真正的 Unity 语义。
- **修复（3 个 `src/` 文件）**：
  1. `quarksBridge.ts`：`speedFactor: 0 → 1`（保留真实速度给 shader）+ 新增 `LEGACY_ZERO_SPEED_STRETCH` 回退开关（`?legacyZeroSpeedStretch=1` 回退 0 兜底旧 vendor 公式）；
  2. `stretched_bb_particle_vert.glsl.ts`：重写 `applyUnityStretch()` — 方向 = `normalize(velocity.xyz)`（非零速）或 `normalize(normalMatrix * vec3(0,0,-1))`（零速），长度 = `size.y * lengthFactor`（与速度大小**完全无关**）；`ZERO_SPEED_EPS` 从 5e-3 降到 1e-4（判定真零速）；长度/宽度分别用 `size.y * lengthFactor` / `size.x`（size3D 轴语义，非 size3D 时 x≈y≈标量 size 退化为 Unity length=size×lengthScale / width=size）；
  3. `SpriteBatch.ts`：已有 `legacyZeroSpeedStretch=1` 回退，自动联动 quarkBridge 开关精确复现修复前。
- **velocity dump 决定性取证**（`qa-r55-stretch-dump.mjs` 产品路径 vs legacy）：
  | 批次 | Legacy vel max | Product vel max | 倍数 |
  |------|---------------|-----------------|------|
  | b4=idx19 | 0.00269 | **2.69093** | **1000×** |
  | b6=idx21 | 0.00089 | **0.8948** | **1000×** |
  | b7 | 0.00279 | **2.78974** | **1000×** |
  Product `ZERO_SPEED_STRETCH` define 生效，5 个批次 `vlength` 全部 **>1e-4**（真实速度 0.6~2.8），走新 Unity 方向语义；Legacy 无 define，走旧 vendor 公式。粒子数一致（修复只改渲染几何，不改发射逻辑）。
- **门禁全绿**：`vue-tsc --noEmit` = 0；`qa-trace` 1905 行 diffs = 0；`vite build` ✓223 modules / 12.30s。
- **200ms 像素验收**（`tools/qa-r55-rpw-grid.mjs` + 纯 Node PNG 解析，`tmp-r56/r56-ab-verify.txt`）：
  - **Product vs Legacy 像素级显著差异**：full 25帧中 6帧全同、diff 像素 5,242,853、maxDelta=250（像素完全反色），确认新旧 shader 走不同几何公式；idx19 8帧 2全同、diff 1,346,635、maxDelta=250；idx21 8帧 3全同、diff 1,496,224、maxDelta=84。
  - **idx19 收敛显著改善**：Product/Unity cover 8帧均值 **1.986×** vs Legacy/Unity **3.196×**（↓38%）；各时刻稳定改善 31-34% 区间（t=0.625 1.245 vs 1.794，t=1.25 1.395 vs 2.129，t=2.5 1.641 vs 2.490）。FX Paladin Hit Magic 粒子有明确运动方向，Unity「方向=normalize(velocity)」语义更准。
  - **idx21 收敛略退化**：Product/Unity cover 8帧均值 **5.203×** vs Legacy/Unity **4.722×**（↑10%）。Smoke 层在 t=0.625 差异最大（10.06× vs 6.83×），其余时刻差距 ≤10%。两者 cover 绝对值差异主要来自贴图 alpha 面积链（r55 已归因），Stretch 语义只影响部分；且 idx21 可能 Unity 侧速度本身接近零（smoke 是缓慢扩散而非高速飞行），新旧语义差异不明显。
  - **Legacy 回退 vs 修复前 product 基线**：非逐位一致（full 6/25 同），归因录帧 RNG 微抖动；r55 时 legacyMaxParticles=1 与 product 的 A/B 也非逐位一致（同因）。
- **P2-2 状态**：🟢 **闭合**。本体 speedFactor 千倍缩放修复 + shader Unity StretchedBillBoard 完整语义代码层生效、velocity dump 1000× 翻转坐实、像素级 idx19 收敛改善 38% 实证。idx21 残余 5.2× 属贴图 alpha 面积链范畴，不属 Stretch 语义修复范围。
- **当前指针**：**可推进 P2-1**（MeshRenderer bounds 问题）或 **P3-3 / P3-4**（均不依赖 Unity 新真值）。
- **产物**：`tmp-r56/{velocity-dump-*.json, r56-ab-verify.txt, r56legacy_{full,idx19,idx21}/, r56product_{full,idx19,idx21}/, run-r56{legacy,product}.json}`。
- **台账**：`ROADMAP.md`（口径 r56 / §1 / §3 P2-2 🟢 更新 / §8.6）、`HANDOFF.md`（口径 r56）、`.workbuddy/memory/2026-11-30.md`（追加 r56 段落）。

#### r56 追加：P3-3 Arc BurstSpread(3) 一行接通

- **问题**：`quarksBridge.ts:579-580` 用 `[Random, Loop, PingPong][arcMode] ?? Random` 映射，arcMode=3（BurstSpread）时数组越界回退 Random，导致全库 **1341 个** arcMode=3 预设的发射点随机撒点而非 Unity 语义的「burstParticleIndex 沿 arc 扇区线性分布」。vendor `EmitterMode.Burst` 枚举值恰好是 3，之前被注释"vendor 无对应"（误判）。
- **修复**：直接 `emitterMode = arcMode <= 3 ? arcMode : Random`，一行改完。
- **门禁**：vue-tsc 0 / qa-trace 0 diffs / vite build ✓（验证集 CSB 不含 arcMode=3 预设，diff 零）。
- **影响面**：全库 curse_debuff / vortex / embers / water_* 系列等 1341 预设。

#### r57 追加：StretchedBillBoard 漏接 UberFX + idx19 alpha 归因

- **根因（已坐实）**：`SpriteBatch.ts` 的 `RenderMode.StretchedBillBoard` 单独成支，**从未调用 `applyUberfx`**，导致 6 个 Stretch 层（idx07/09/10/19/21/22）的通道掩码 / `_AlphaOverride` / `_DetailNoise` / Custom1 全部不生效 → 粒子露出方形 quad 边。补上后用 `?stretchedUberfx=1` 显式打开；**默认仍关闭**（旧路径与 r56 基线逐字节相同）。
- **本轮新增真值修复**：`_DetailNoise` 采样漏了贴图槽 ST/OF。HLSL L822-830 为 `GetTransformedUV(TilingAndOffset(uv0, 1, pan·t))` = `(uv0 + pan·t) × ST + OF`；我方侵蚀采样只有 `uv0 + pan·t`，而本材质 ST=[1.7,3] → 噪声频率差 5.1 倍。已加 `uDisolveST/uDisolveOff`（缺省 (1,1)/(0,0)，不注入 UBERFX_DISSOLVE 时逐像素不变）。
- **idx19 alpha 归因（8 帧 dev>5 面积比，Unity=1.00；归因开关默认关）**：
  | 变体 | 面积× | meanDev× |
  |---|---|---|
  | base（stretchedUberfx，AO×erosion） | 0.52 | 0.42 |
  | `?dbgNoDissolve=1`（去侵蚀） | 0.76 | 0.80 |
  | `?dbgNoAo=1`（去 AO 遮罩） | 1.10 | 1.53 |
  | 两者都去 | 1.59 | 2.68 |
  | 补 `_DetailNoise` ST 后 | 0.52 | 0.39 |
  → 两项都不是单独根因：任一单独去掉都过冲到 ≥1.10，说明「AO×erosion 之外的链」本身比 Unity 大/亮约 1.6×，而 AO×erosion 的实际衰减也约为 Unity 的 1.6×。ST 修复只改图案、不改面积（符合预期）。
- **结论**：`?stretchedUberfx=1` 保持默认关闭；残余归入「尺寸/幅度校准」（P4-1 口径）后再回头标定遮罩，不在错误尺寸上凑遮罩系数。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓ 15.23s。
- **产物**：`tmp-r57/{idx19_ufx_nodissolve, idx19_ufx_noao, idx19_ufx_naonod, idx19_ufx_dst}/`、`tmp-r57/{probe-mat.mjs, probe-mat2.mjs, tex-stats.mjs, cmp-attr.mjs}`。

### 8.r58 P3-1 子项 · RGB 细节链接通（2026-11-30）

- **真值**：`docs/uberfxsg.hlsl` L914-953。
  - `mulTerm = (Σ_detailMul > 0) ? Saturation(noise.rgba × detailMul, 1−_MultiplyNoiseDesaturation) : 1`
  - `addTerm = Saturation(noise.rgba × detailAdd, 0)`（luma 权重 0.2126729/0.7151522/0.0721750）
  - `noise` 与扰动/侵蚀同一次采样：UV = `(uv0 + pan·t) × ST + OF`（L825-830）。
  - `#if _USERAMP` 时 Unity 用三色带结果整段替换（L954-958），当前 ramp 未实现 ⇒ 该分支不启用 detail。
- **全库盘点**（`tmp-r58/inventory.mjs` / `inventory2.mjs`）：16282 材质；`_DetailMultiplyChannel` 有效 3368（562 preset）、
  `_DetailAdditiveChannel` 有效 1957（411 preset）；`_MultiplyNoiseDesaturation` / `_Desaturate` **全 0**；
  `_USERAMP` 命中 1302（其中 125 有 mul / 127 有 add，已排除）；`detailNoise` 缺失的 dm/da 材质 **0**。
- **改动**：
  - `src/core/unityDocFromApi.ts`：`mat.detailMul` / `mat.detailAdd` 原样导出。
  - `src/core/quarksBridge.ts`：`uberfxOf()` 下发 `detailMul/detailAdd/detailColor`；
    `userData.uberfx.detailMap` 复用 `_DetailNoise` 贴图 key。
  - `src/vendor/quarks/three/uberfxMaterial.ts`：装配 `UBERFX_DETAIL` + 7 个 uniform；
    `?legacyDetailColor=1` 回退（define 不注入 ⇒ 片元编译结果与 r57 一致）。
  - `src/vendor/quarks/three/shaders/chunks/{uberfx_pars_fragment,tile_fragment}.glsl.ts`：按上式合成，
    面片层与拖尾层共用（TrailBatch 同样走 `applyUberfx`）。
  - `src/core/engine.ts`：`syncUberfxTime` 驱动 `uDetailTime`。
- **200ms 同刻 A/B**（`docs/unity-ref/silver_shootingstar_solo_grid200`）：
  - silver idx12 solo：30/30 改善 0 变差；`meanAbsDLum 0.01643→0.01108`、`meanDiffPx 55678→52623`、
    `worstScore 0.7166→0.6545`、`oursMeanLum 0.03939→0.03404`（Unity 0.02296）、
    `peak mean 0.983→0.905`（Unity 0.739）、`satFrac 0.00184→0.000545`（Unity ≈0）、`cover 0.0367→0.0337`。
  - silver full 30 帧：`meanAbsDLum 0.0698→0.06445`、`oursMeanLum 0.09469→0.08934`（空帧错配仍主导）。
  - vortex 8 帧：`meanAbsDLum 0.00113→0.00066`、`oursMeanLum 0.02439→0.02305`（Unity 0.02325）、
    `meanIoU 0.6145→0.6156`；**5/8 时刻 lum 改善、3/8（t=1.875/3.75/4.375）`score` 微增**
    （0.0485→0.0672、0.0815→0.1269、0.0993→0.1381，diffPx 基本不变 ⇒ 颜色微调、非形状回归）。
  - blood_cross_explosions 8 帧：近乎中性（`meanAbsDLum 0.00043→0.00041`、`worstScore 0.5444→0.54611`）。
  - **A/B 说明**：legacy 组走「不注入 define」路径，片元预处理与 r57 同源；与 r55 基线存在
    255131 px 差异系 r56/r57 已落账的语义改动（erosion/AO ST 等），非本轮引入。
- **残余如实登记**：`cyanPx` 仍 0（idx12 Web 仍偏亮偏白，P1-7 / P5-8 阻塞不变）；
  vortex 3 个时刻 score 微增；`_USERAMP` 色带未实现（1302 材质）。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。
- **产物**：`tmp-r58/{inventory.mjs, inventory2.mjs, ab-idx12.py}`、
  `tmp-r58/silver/{product,legacy}_{full,idx12} + cmp-* + ab-idx12.{txt,json}`、
  `tmp-r58/vortex/{product,legacy} + cmp-*`、`tmp-r58/blood/{product,legacy} + cmp-*`。

### 8.r59 P3-1 子项 · Uber Cubemap 颜色/alpha 槽接通（2026-11-30）

- **全库盘点**（`tmp-r59/inventory3.mjs`）：shader=`Piloto Studio/Uber Cubemap` 共 **65 材质 / 38 preset**。
  全部 mainTex=null，颜色源 `texSlots._Cubemap`（仅 3 张：`Cubemap_Galaxy_Orange` / `Cubemap_Galaxy_Silver` /
  `void-universe-cubemap`），alpha 源 `texSlots._AlphaOverride`；61/65 **无** `_USEALPHAOVERRIDE` keyword；
  `_Cubemap` 槽 **无** ST/OF。`Uber Matcap` 42 材质 mainTex 正常、也没有真正的 Matcap 槽（另排查）。
- **根因**（r49 坐实缺口 31）：`unityDocFromApi.ts` 从 `mainTex` / `tex` 取颜色、
  仅在 `_USEALPHAOVERRIDE` keyword 命中时取 alpha → Uber Cubemap 材质两项均不命中，
  mainTexId=''、alphaTexId=''，quad 被 `startColor=[0.655,0.851,0.815]`（青）铺满成硬边方块。
- **修复**（`src/core/unityDocFromApi.ts`）：
  1. 材质过滤从 `tex/mainTex` 扩到 `shader`（否则 shader 含 Cubemap 时 mats.find 可能取空）。
  2. 新增 `isUberCubemap = /Uber Cubemap/.test(shader)` + `LEGACY_CUBEMAP` URL 开关。
  3. 颜色槽：新增 `cubemapSlot = isUberCubemap && texSlots._Cubemap`，mainSlot 优先 cubemapSlot。
  4. Alpha：`useAlphaOv = kw命中 || isUberCubemap`（绕过 keyword 门控）；aoSlot 还尝试 `texSlots._AlphaOverride`。
  5. texSlot 枚举值新增 `'_Cubemap'`。
- **200ms 同刻 A/B**（Unity `silver_shootingstar_solo_grid200/idx06_Clair_Smoke_Galaxy`）：
  - **idx6 solo 30/30 改善 0 变差**（决定性结果）：
    | 指标 | Legacy | Product | Unity | Δ vs U |
    |---|---|---|---|---|
    | meanAbsDLum | 0.04376 | **0.00049** | — | **↓ 89×** |
    | oursMeanLum | 0.06408 | **0.02080** | 0.02032 | +2.4%（was +215%） |
    | worstScore | 0.650 | **0.298** | — | ↓ 54% |
    | meanDiffPx | 78,260 | **67,122** | — | ↓ 14% |
    | cyanPx 30 帧合计 | **1,714,632** | **18** | ~1,700 | ✅ 青色消除 |
    | RGB 颜色 | [150,190,195]（硬编码青） | [20-30,17-30,8-29]（暖星系） | — | ✅ 正常化 |
  - silver full（idx6 非主导层）：`meanAbsDLum 0.06445→0.02553`，`oursMeanLum 0.08934→0.05042`。
  - **A/B 口径**：legacy 走 `?legacyCubemap=1`，cubemapSlot=null、useAlphaOv=False，与 r58 完全同源；
    product 为默认路径。
- **残余如实登记**：`_USERAMP` 色带（1302 材质）、PBR `_Emission/_Normal`（323 材质）、
  `_Disolve_Fade_Range`（需 dump 补一行）、`Uber Matcap`（42 材质）仍未做。
  idx12 `cyanPx` 恒 0（P1-7 / P5-8 阻塞）不变。**P3-1 仍标 🟡 部分完成**。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。
- **产物**：`tmp-r59/{inventory.mjs, inventory2.mjs, inventory3.mjs, inspect.mjs, ab-idx6.py}`、
  `tmp-r59/silver/{product,legacy}_{full,idx6} + cmp-* + ab-idx6.{txt,json}`。

### 8.r60 P3-1 子项 · `_USERAMP` 三色带接通（2026-11-30）

- **全库盘点**（`tmp-r60/inventory*.mjs`）：shader keyword `_USERAMP` 命中 **142 材质 / 1302 系统**
  （`userRamp` 浮点恒 1，无区分度，门控取 keyword）。61 个材质 `_MiddlePointPos` 非 0.5、
  124 个 `_MiddlePointPos1` 非 0.5、42 个 `_Desaturate` 非 0。
- **真值缺口**：`_MiddlePointPos` / `_MiddlePointPos1` / `_Desaturate` 在 unity-api dump 的材质块里没有，
  但 `.mat` YAML 的 `m_Floats` 142/142 齐全（与 customdata 侧表同一类问题）。
- **修法**：`tools/unity-materials.py` 扩 `FLOAT_KEYS` 三项 + 生成 `ramp-mid.json` 侧表（142 条）→
  `unityLibrary.ts` 新增 `mergeRampMid`（按材质名补缺，dump 自带的不动）→
  `unityDocFromApi.ts` 导出 `rampOn/rampLast/rampMid/rampWhite/rampMidPos/rampMidPos1/desat` →
  `quarksBridge.ts` 下发 → `uberfxMaterial.ts` 定义 `UBERFX_RAMP` 并注入 6 个 uniform →
  `tile_fragment.glsl.ts` 按 HLSL L866-901 逐行复刻（色带常量 Gamma 下先 `LinearToSRGB`）。
  `?legacyUserRamp=1` 回退（不注入 define ⇒ 与 r59 逐位同源）。
- **200ms 同刻 A/B**（Unity cam46 8 帧，`t = span*(i+1)/8`；span 取 `index.json` 的 duration）：
  - `holy_buff_crystals_aoe`（24/281 ramp 层，span 5.0）：**2/2 有变化时刻改善、0 变差、6 时刻逐位不变**；
    t=0.625 `score 0.1147→0.0818`、t=1.25 `0.0810→0.0584`；`meanAbsDLum 0.03088→0.03042`。
  - `mini_shock_nova_buff`（2/8 ramp 层，HDR 白 14.49，span 2.5）：**5/8 改善、3 不变、0 变差**；
    `meanAbsDLum 0.02804→0.02685`（-4.2%）、`oursMeanLum 0.03999→0.04118`（Unity 0.06803）。
  - `aoe_spear_sword_blue`（45/276 ramp 层，span 6）：像素 ≤93 px/帧——这些 ramp 层 delay 3.5s + 加法层
    alpha 残余，本身几乎不出图，**不作为 ramp 判据**（如实登记）。
  - 像素证据：mini 每帧 8.5万~17.5万像素变化、单通道最大差 208~244；运行时探针确认
    `rampOn/rampLast/rampMid/rampWhite/mp/mp1/desat` 全部就位（mp=-0.17 / mp1=-0.777 / ds=0.839）。
- **新登记缺口 36**：非 ramp 材质中 **433 个 `_Desaturate>0`**，r58 的「全库恒 0」不成立；
  同一行 HLSL L866-870 的去饱和同样作用于 detail 基色。本轮不改，留独立 A/B + `?legacyDesat=1`。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓ 21.36s。
- **产物**：`tmp-r60/{inventory,inventory2,inventory3,inventory4,targets,refs,crossref,target-detail,check,ab-table}.mjs`、
  `tmp-r60/probe-ramp.mjs`、`tmp-r60/{holy,mini,spear}/{product,legacy}`、`tmp-r60/{holy,mini}-times.json`、
  `public/unity-presets/ramp-mid.json`。

### 8.r76 P1-4 · idx17 整数秒 `state A / state B` 相位闭合（2026-12-05）

- **真值复核**：P5-7 已锁 seed，重渲 `-vfxSoloIndex 17` + 200ms 30 帧 →
  `docs/unity-ref/holy_trail_solo_seedcheck/`，30 帧仍**只有 2 个哈希**（20+10），且 state A 与 r50 帧
  **逐字节相同** ⇒ 二值态不是随机噪声，是真值。
- **粒子级真值**（`VFXBatchRenderer.DumpParticles -vfxOnly Holy_Trail`，`docs/unity-probe/particles-holy-seedcheck/`）：
  idx17 `duration=1 / looping / rateOverTime=0 / burst(t=0,count=1,cycles=1) / startLifetime=2 /
  maxParticles=2 / startSize=9.34`，colorOL `alphaKeys = 0→0, 0.098238→1, 0.968566→1, 1→0`。
  ⇒ Unity 每秒整点再发一颗：**整数秒**＝新粒子刚出生（u=0，alpha 0）+ 老粒子到寿命上限（alpha 0）
  ⇒ 只有 1 颗可见（state A，peak 0.18893）；**非整数秒**＝2 颗都亮（state B，peak 0.35145）。
  `count=2 / alive=1` 与 solo 图 A 态一一对应，`colorMean.a=0.5` 正是「一颗 alpha 0」。
- **Web 取证**（新增 `tools/qa-solo-grid.mjs`：绝对时间表 + 按下标 solo + 逐帧粒子快照）：
  - t=3.0 实测 ages `1.9667 / 0.9667` **两颗全亮**（Unity `1.0 / 0`）；
  - t=2.2 新生粒子 `alpha 0.679`（Unity `1.0`）；
  - 根因两处：① `seekQuarks` 步长 1/30，而 quarks wrap 判据是 `emissionState.time > duration`、
    `time += delta` 在 `emit()` 末尾 ⇒ **burst 每次晚一个步长出生**（1.0333 而非 1.0）；
    ② `update()` 先跑 behaviors、末尾才 `age += delta` ⇒ **落点帧颜色沿用上一步年龄**，
    且 `age==life` 的将死粒子仍以 0.53 alpha 参与绘制。
- **修法（2 个文件，边界清晰）**：
  - `src/vendor/quarks/three/ParticleSystem.ts` 新增
    `wrapEmissionAtBoundary()`（落在 duration 整倍数时立即 wrap 并按 time≈0 重发 burst@0）与
    `settleAgeState()`（delta=0 重跑 ColorOverLife/SizeOverLife → 颜色对应精确年龄；`age>=life` 置 alpha 0）；
  - `src/core/engine.ts` `seekQuarks` 在 emission 循环边界处**分段步进**、到点调 `wrapEmissionAtBoundary`、
    循环末尾调 `settleAgeState`；`EngineState.exactSeek` + `?seek=legacy` 回退（默认启用）。
  - 影响面：`seek / renderFrame / PNG 序列导出` 全部走该路径（预览与成片同步改善）；
    **播放推进路径未改**。
- **A/B（solo 30 帧，同机位同 seed）**：
  | 指标 | legacy（r75 口径） | exact（r76） | Unity 真值 |
  |---|---|---|---|
  | state 判错帧 | 4（t=3/4/5/6） | **0** | — |
  | 与真值不符帧（含程度差） | 10/30 | **6/30** | — |
  | 整数秒 peak | 0.3515（B，错） | **0.1886** | 0.18893 |
  | 非整数秒 peak | 0.3515 | **0.3515** | 0.35145 |
  | t=1.2 类新生帧 peak | 0.3024 | **0.3318** | 0.35145 |
  | t=0.2 首帧 peak | 0.1637 | 0.1637 | 0.18893 |
- **残余 → 新登记 P1-8**：`u≈0.1` 区间（t=0.2 单粒子、各新生帧）仍低 13% / 5.6%，且逐帧 `size` 恒 7.192
  （Unity `startSize 9.34`）；`alpha` 已排除。下一嫌疑＝`sizeOL` 是否被 `size3D=false` 旁路，**不动 alpha 链**。
- **回归抽查**：vortex 9 帧 exact vs legacy **全指标逐位相同**（非循环/无边界，零影响）；
  holy_buff 6 帧差异 ≤3.6%（该 preset 真值帧受机位差主导，不作判据，只证不出炸）；
  收尾补测 embers / simple_flames 各 8 帧均匀时刻：mbers 七指标逐项相同，simple_flames 仅 _02 bboxH +0.006、_06 cover +0.0001 ⇒ 非 holy 系影响≈0。
- **门禁**：`vue-tsc` exit 0 / `qa-trace` 1905 行 `diffs 0`（一致 1779 / 派生 104 / 无出处 22）/ `vite build` ✓223 modules。
- **产物**：`tools/qa-solo-grid.mjs`、`docs/unity-ref/holy_trail_solo_seedcheck/`（30 帧 + index/times）、
  `docs/unity-probe/particles-holy-seedcheck/holy_trail-particles.json`、`.qa-r76/`（web-solo / web-solo-fix / 各 preset A/B 帧 + 日志）。
- **状态回填**：`ROADMAP.md`（口径日期 / §3 P1-4 ✅ + 新 P1-8 / §4 看板 23-2-0 / §5 指针 → P1-8 / §8.r76）、
  `pipeline-cutover.md §14.42`、`HANDOFF.md`（口径日期 / §8 缺口 37 / §10 指针）、TaskList（#1 ✅）。


---

## 8.r77 · P1-8 闭合：settle 之后没重写实例 buffer（2026-12-05）

**现象**（r76 结余）：`?spriteSizeCal` 保持默认时，idx17 solo 在 t=0.2 单粒子 `peak 0.1637`（Unity 0.18893，−13%）、
各新生帧（t=1.2/2.2/…）`peak 0.3318`（0.35145，−5.6%）；粒子快照里 `age / alpha / size` 却全部正确。

**第一条判据（决定性）**：用 `?spriteSizeCal=1` 重抓 30 帧 —— **七项指标与 Unity 逐帧全等**
（state A：`peak 0.1889 / cover 0.0206 / bboxW 0.162 / bboxH 0.163`；
state B：`0.3515 / 0.0271 / 0.187 / 0.186`），默认 0.77 时几何**精确乘 0.77**
（0.162×0.77=0.1247、0.187×0.77=0.1439）。⇒ 尺寸链本身没问题，0.77 是外来系数（转 P2-7）。

**根因（残余那 13% / 5.6%）**：`settleAgeState()` 只改 JS 粒子对象上的 `color / size`，
而实例属性是 `BaseSpriteBatch.update()` 在**渲染前** `collectVisibleSystems()` 时一次性写进
`instanceBuffer`。`seekQuarks` 结算完不通知 batch，落点帧画出来的仍是「滞后一个步长」的 alpha：
t=0.2 的粒子 u=0.1，buffer 里却是 u=0.0833 的 **0.848**（`alphaKeys` 0→0.098238 线性上升到 1）⇒
`0.1889×0.848 ≈ 0.160`，与实测 0.1637 吻合。

**修法（1 处，只在 seek 路径）**：`Engine.seekQuarks` 在 settle 之后对每个 batch 调 `update()`。
`batch.update()` 只做 buffer 重建（写实例数组 + `addUpdateRange` + `instanceCount`），**不推进模拟、
不会二次发射**，播放路径完全不变。

**顺带闭合的旧嫌疑**：Unity 30 帧 `bboxW` 在 u=0.1→0.9 之间恒定（0.162/0.187）⇒ **Unity 运行时没套
`sizeOL`**（`keys [[0,0],[1,1]]` 是模块关着时的残留数据）。我方 `size` 恒 9.34 本来就对，
r76 记的「`sizeOL` 被 `size3D=false` 旁路」嫌疑撤销。

**A/B**：
- idx17 solo 30 帧（`?spriteSizeCal=1`）：`00` 帧 `0.1639→0.1889`、`05/10/15/20/25`（新生帧）`0.3321→0.3515`，
  与 Unity 逐帧一致；默认 30 帧同样只剩 0.77 的等比几何差。
- 回归（默认路径，8 帧均匀时刻 vs r76）：`embers` maskMean −0.003~−0.010、peak ±0.007；
  `simple_flames` meanLum +1%~2.4%、cover ±0.002；`vortex` 同量级（其 r76 基线是 9 时刻网格，
  与本次 8 时刻不可逐帧对齐，只作量级核对）。

**残余 → P2-7**：`SPRITE_SIZE_CAL=0.77` 是全库拟合系数（r68 默认化）。本轮只登记不动默认值：
改默认必须按层类（翻页 TAS / billboard / mesh）抽样做 Unity 同刻 solo A/B，
且 r57 自己已记录「`idx15 FuzzAlpha`（非翻页）base 本就偏小、再乘 0.77 更差」。

**门禁**：`vue-tsc` exit 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。

**产物**：`.qa-r76/idx17-cal1-settle`、`idx17-default-settle`、`idx17-verify2`（4 帧）、
`{embers,simple_flames,vortex}-r77` 与对照 `.metrics.txt`；`tools/qa-solo-grid.mjs` 的粒子快照加 `pos` 字段。

---

## 8.r78 · P2-7 层类抽样：没有任何层类支持 0.77（2026-12-05）

**目的**：r77 只凭 idx17 一层就证明 0.77 是纯误差，按纪律不能据此翻默认值，必须先按层类抽样。
本轮把「同机位同 seed 的 Unity solo 帧 vs Web solo 帧」做成可复用的三档对照：`cal=1` / `0.77` / Unity。

**工具先行（1 处代码）**：`tools/qa-solo-grid.mjs` 新增 `--cam "x,y,z" --target "x,y,z" --fov 46`，
语义与 Unity `-vfxCam/-vfxTarget/-vfxFov` 一一对应（写 `doc.camera` 后 `applyCamera(true)`）。
**自校验**：holy idx17 + `?spriteSizeCal=1` + 显式机位重抓 30 帧，七项指标与 r77 存档**逐帧全等**
（state A `0.1889/0.0206/0.162`、state B `0.3515/0.0271/0.187`）⇒ 机位覆盖链路无损。

**四组抽样（1024²、seed 1234、同刻 times.json、solo 按下标）**

| 层类 | 样本 | Unity bbox | cal=1 bbox | 0.77 bbox | 结论 |
|---|---|---|---|---|---|
| billboard sprite | holy idx17（30 帧） | 0.162 / 0.187 | **0.162 / 0.187** | 0.125 / 0.144 | cal=1 全等 |
| billboard sprite | silver idx10（20 有效帧） | 0.484×0.506 | 0.398×0.418（0.82×） | 0.307×0.322（0.63×） | cal=1 更近（仍偏小，另有 alpha 面积差） |
| 翻页 TAS | rpw idx20（13 帧） | bboxW 0.434–0.474 | 0.389–0.428（0.90–0.94×） | 0.382–0.345（0.76–0.88×） | cal=1 更近；bboxH 仍是 P1-5 的形状缺口 |
| mesh | silver idx12（30 帧） | 0.076→0.475 抖动 | ≈0.24 恒定 | ≈0.185 | **不可用**：Unity 逐帧方差来自 mesh trail 语义（P1-7），与尺寸系数无关 |

**反证（关键）**：如果 0.77 是「sprite 尺寸单位」，它应当在每一层都让 bbox 更接近 Unity；实测三层全部相反。
它真正起作用的地方是**全幅**：

- holy 全幅 30 帧：Unity `cover 0.0211–0.0277`，我方 cal=1 `0.0934–0.2044`、0.77 `0.0568–0.1389` ⇒ 0.77 "更近"，但方向是往下压。
- rpw 全幅 25 帧：Unity `cover 0.1617 / 0.1264 / 0.0951`，我方 cal=1 `0.0876 / 0.0951 / 0.1067`、0.77 `0.0609 / 0.0696 / 0.0794` ⇒ **cal=1 明显更近**（0.77 把整体压到 Unity 的 0.4–0.6×）。

**超量定位（holy 逐层 solo，t=1.0，cam 与真值同，`?spriteSizeCal=1`）**

| 层 | 我方 cover | 我方 bbox | peak | Unity 同层 |
|---|---|---|---|---|
| idx4 `FuzzAdd_Soft` | **0.0983** | **0.311×0.437** | 0.3493 | cover 0.0117–0.0145 / bbox 0.115×0.134 / peak 0.3490 |
| idx18 `Smoke_loop_flipbook_thingy_alpha_soft` | 0.0389 | 0.271×0.276 | 0.9164 | 粒子级 24 粒 / size 3.70 / a 0.318 |
| idx17 `FuzzAdd_Soft` | 0.0206 | 0.162×0.163 | 0.1889 | **完全一致** |
| 其余 16 层 | ≤0.0075 | — | — | — |

idx4 单层就占我方全幅 cover 的一半以上 ⇒ **0.77 是在替 idx4/idx18 擦屁股**，语义上不该存在。
doc 侧差异点：idx4 `render.mode=1(Stretch) align=View velocityScale=0 lengthScale=1 size3D=true sizeY=20.34`，
idx17 `mode=0 size3D=false`，两者共用 `Default-Particle` 贴图与同量级 startSize ⇒ 尺寸差只能来自
「Stretch 零速度下的长度轴」或「sizeOL 是否按 u 生效」。`?legacySoftSize=1` 实测 bbox 0.212×0.538（更差），
该回退路径排除。

**决策（按 §9.3 不造系数）**：默认值**维持 0.77**（翻默认会让 holy 全幅 A/B 明显变差，违反"不允许变差"），
把 P2-7 标为「受 P2-8 阻塞」，并把 idx4/idx18 的超量单独登记为 **P2-8**（当前指针）。
P2-8 闭合后再翻 P2-7：届时两侧（holy / rpw）都应支持 1.0。

**产物**：`.qa-p27/`（holy idx17 机位自检 30 帧、silver idx10/12 × cal1/0.77 各 30 帧、rpw idx20 × cal1/0.77 各 13 帧、
holy/rpw 全幅 × cal1/0.77、holy 19 层 t=1.0 逐层 solo、各 `m-*.txt` 指标与 `cmp.py` 对照脚本）。

**门禁**：`npx vue-tsc --noEmit` exit 0 / `node tools/qa-trace.mjs` `diffs 0` / `npx vite build` ✓223 modules。

## 8.r79 · P2-8 根因链闭环：不是尺寸系数，是「非零速度 × 20.34 长度轴」（2026-12-05）

本轮目标：按 r78 留下的四元组取证设计，给 idx4 的偏差定性。结论先写：**idx4 的问题不是「quad 太大」，
而是「quad 被沿 +Z 拉成朝相机的 edge-on 斜楔，并且落位跑到画面外」**。整条链已闭合到具体字段。

### 8.r79.1 先看真值：Unity 是居中的小圆斑，我方是出画的斜楔

| 指标 | Unity `idx04_FuzzAdd_Soft_00` | 我方（同机位同刻，`?spriteSizeCal=1`） |
|---|---|---|
| bbox（px） | (396,408)–(514,546) = 118×138 | (0,565)–(322,1023) = 323×459（触底出画） |
| bboxW / bboxH | 0.116 / 0.136 | 0.315 / 0.448 |
| 亮度质心 | **(451,475)** ≈ 画面中心 | **(111,754)** 左下 |
| peak | 0.349 | 0.349 |

相机投影自校验：`(0,0,10.64)`（idx4 发射器世界位）在本轮机位下投到 **(414,567)**，与 Unity 质心 (451,475) 同区
⇒ **相机、机位、发射器世界位三者都没错**，错在 quad 自身的几何。

### 8.r79.2 三条候选的裁决

1. **`sizeOL`（候选②）撤销**：Unity 8 帧中 idx4 `size` 恒 8、bbox 只随亮度脉冲（0.115→0.128），u 从 0.1 拉到 0.9
   都不缩 ⇒ 该层 sizeOL 运行时同样不生效，与 idx17 一致。
2. **`_AlphaOverride`（候选③）撤销**：该层 `alphaOverride = null`、`texSlots._AlphaOverride = null`，压根没有遮罩；
   且 peak 两侧 0.349/0.3493 一致 ⇒ alpha 链没问题，面积差只能来自几何。
3. **长度轴（候选①）坐实**：`render.mode=1(Stretch) / align=View / velocityScale=0 / lengthScale=1 /
   size3D=true / sizeY=20.34`，配合**我方速度非零**就必然沿 +Z 拉 20.34 单位。

### 8.r79.3 根因字段：`velocityOL` 让速度变成 0.011，Unity 渲染侧按 0 处理

- idx4 的 doc：`velocityOL.enabled = true`，`z` 为 `mode 0 / constant 0 / max 0.11`（Unity 探针 `particles-holy-seedcheck`
  里 `velocity` 记为 `[0,0,0]`，但其粒子位置 10.6422→10.651 在 0.8s 内漂 0.0088 ⇒ **真实位移速度 0.011/s，dump 的
  velocity 字段没记到**）。
- 我方 `qa-solo-grid` 新增逐帧 `vel / lenScale` 后实测：idx4 单粒子 `vel = [0, 0, 0.011]`、`lenScale = 0`。
- 渲染链：`vlength = 0.011 > ZERO_SPEED_EPS(1e-4)` ⇒ 走 **真拉伸分支**，`longAxis = normalize(velocity) = +Z`
  （相机在 z=32.8、粒子在 z≈10.6，即**朝相机**），长度 `size.y × lengthScale = 20.34` ⇒ 得到一个从粒子位置
  向相机堆 20 单位、近端透视放大的 edge-on 斜楔。这正是 bbox 323×459、质心被拽到 (111,754)、下边缘出画的成因。
- 反向验证：`?legacyZeroSpeedStretch=1`（关掉 `ZERO_SPEED_STRETCH`、走旧 vendor 公式）时该层像素**确实变化**
  （diff bbox (0,326)–(626,1024)、maxdiff 85）⇒ 这条拉伸分支是该层可见像素的来源，链没走错。

### 8.r79.4 做了什么（默认关闭，零回归）

在 `stretched_bb_particle_vert.glsl.ts` 的零速分支旁加实验分支 `ZERO_SPEED_QUAD`：零速时画成
`position.xy * size.x` 的居中 billboard quad；由 `SpriteBatch.ts` 在 **`?zeroSpeedQuad=1` 时**才注入。

- 默认路径像素**逐位不变**：改动前后同机位同刻 idx4 两帧 `ImageChops.difference → None (0,0)`。
- 探针确认开关能到运行时：带 `?zeroSpeedQuad=1` 时 5 个 Stretch 批次的 `defines` 里都出现 `ZERO_SPEED_QUAD`。
- **仍不设默认**：实验分支量到的 bbox 仍是 0.315×0.448（因为该层速度 0.011 **不触发**零速分支），
  而 Unity 的方形 quad 边长到底是 8 还是 5–6 单位，仍未用 quad 剪影量到（见下一步）。按 §9.3 不猜。

### 8.r79.5 顺带查清的两件事（写进缺口 40）

1. **原生渲染器 `particles.ts` 与 quarks 是两套并存的绘制路径**，Unity 导入层两者都会被建：原生实例化 mesh 用
   `iPos/iVel/iSize/iStretch` 自研 shader（`doc.render.mode='billboard'`、`iSize` = Unity size × 0.7303），
   quarks 走合批 `VFXBatch`。受控实验（新增 `.qa-p28/cap-ab.mjs`）：**隐藏原生 mesh 与「两条都画」两帧完全一致**
   （bbox 与质心逐像素相同）⇒ 当前可见像素全部来自 quarks，原生那条实际不贡献。
2. **原生路径的实例数据是坏的**：idx4 与 idx17 的 `iPos[0..2]` 读出来都是 **NaN**（其余槽位 0），
   `iSize` 也系统性偏小（idx4 5.8424 = 8×0.7303、idx17 6.821 = 9.34×0.7303）。它现在不影响画面，
   但一旦有人按「双通道叠加」去调 quarks，就会被这组 NaN/0.73 带偏 —— 单列缺口 40。

### 8.r79.6 下一步（择一，都已备好判据）

1. **Unity 侧 quad 剪影探针**（首选）：`BatchRenderVFX` 已有 `-vfxMatProp`，把 idx4 的 `_MainTex` 换成纯白 1×1 再渲
   一帧，白色区域就是 Unity quad 的真实屏幕尺寸 ⇒ 一次量出「零速 stretch 的方形边长」，随后决定
   `ZERO_SPEED_QUAD` 的 `size.x` 是否要乘某个**语义化**倍率（而不是再拍一个系数）。
2. **我方速度口径**：`velocityOL` 在 Unity 渲染侧到底参不参与 Stretch 方向判定（Unity dump velocity=0，位移却 0.011）
   —— 若确认渲染侧按 0 处理，则修法落在「Stretch 判速用渲染速度而非积分速度」，比改 quad 更贴语义。
3. 缺口 40（原生路径 NaN iSize/iPos）单独一轮清掉，避免它继续污染后续归因。

**产物**：`.qa-p28/`（`ab-both|noqs|nonative|legacyzss|default-r79|quad.png`、`inst4/inst17.log`（实例属性探针）、
`qb4/qb4b.log`（批次 defines 探针）、`probe-pos|probe-inst|probe-qbatch|cap-ab.mjs` 四个一次性探针、`times1/times8.json`）。

**门禁**：`npx vue-tsc --noEmit` exit 0 / `node tools/qa-trace.mjs` `diffs 0`（1905 行）/ default 渲染与 r78 逐位相同。

## 8.r80 · P2-8 主项闭合：Stretch 判速只认发射初速（2026-12-05）

r79 把根因收敛到「速度 0.011 非零 → 长轴翻成 +Z」。本轮用 Unity 的 `QuadProbe`（`BakeMesh` 直接读
Unity 真正画出来的贴片）把最后一块判据补上，并把修复落到语义层。

### 8.r80.1 QuadProbe 真值推翻了两条先验假设

命令：`Tuanjie.exe -batchmode -quit -projectPath … -executeMethod QuadProbe.Run -vfxOnly Holy_Trail
-vfxSoloIndex 4,17 -vfxTime 0.2,1.0,1.6 -vfxCam 9.0909,5.4545,32.8277 -vfxTarget 0,0,4.04 -vfxFov 46`。

| 层 | mode | size3D | startXY | 粒子数 | **quadEdge** | 长轴 | 四角（相对粒子） |
|---|---|---|---|---|---|---|---|
| idx4 | Stretch | True | (8, 20.34) | 1 | **(20.342, 8)** | 世界 **-Z** | z 全为 −13.49…−33.83 |
| idx17 | Billboard | False | (9.34, 1) | 1 | (9.34, 9.34) | — | ±4.2 / ±4.6 |

两条先验被推翻：

1. **「Unity 画的是方形小斑、我方多拉了一截」错**：Unity 的 quad 就是 **20.342 × 8**，等于 `sizeY × lengthScale`
   与 `sizeX`，与 r56 的长度语义完全一致。我方长度没错。
2. **「Unity 把零速拉伸当方形 quad」错**：Unity 的 quad 是沿 **世界 −Z（远离相机）** 的细长片，
   且整片落在粒子**后方**（z −13.5…−33.8）。r79 加的 `ZERO_SPEED_QUAD` 实验分支前提不成立，**已删除**。

### 8.r80.2 真正的差：长轴方向（+Z 朝相机 vs −Z 远离）

- Unity 侧 `vel=(0,0,0)`，长轴恒为世界 −Z ⇒ 20.34 的长度堆在**远侧**，透视上反而变小，
  可见核心就落在画面中心（真值 bbox 0.116×0.136、质心 (451,475)）。
- 我方 `velocityOL`（z: `constant 0 / max 0.11`）把积分速度抬到 **0.011**，越过 `ZERO_SPEED_EPS`，
  走「真拉伸」分支、长轴 `normalize(0,0,0.011)=+Z`（相机在 z=32.83）⇒ 20.34 长度直接怼向近端，
  近处透视放大 → bbox 0.315×0.448、质心 (111,754)、下缘出画。
- 快速验证（把 EPS 临时抬到 1.0 强制走零速分支）：cover **0.0147**、bbox **0.131×0.146**、
  peak **0.3490** —— 直接落进 Unity 区间。方向假设成立。

### 8.r80.3 修复：渲染判速钉在「发射初速」上

Unity 的 StretchedBillBoard 长轴不消费 VelocityOverLifetime 叠加的速度。落地方式（默认开，可回退）：

| 文件 | 改动 |
|---|---|
| `quarksBridge.ts` | 系统构建时下发 `stretchZeroSpeed: renderMode===StretchedBillBoard && startSpeed 全 0` |
| `ParticleSystem.ts` | `ParticleSystemParameters` / `rendererSettings` 增加 `stretchZeroSpeed` |
| `VFXBatch.ts` | `StoredBatchSettings` 带 `stretchZeroSpeed`（**漏这行会让 uniform 恒 0**，本轮踩过） |
| `BaseBatchedRenderer.ts` | `VFXBatchSettings` 增加字段，`equals()` 参与比较（口径不同不许并批） |
| `SpriteBatch.ts` | 装配 `uniforms['uStretchZeroSpeed']`，URL `?legacyStretchVelocity=1` 强制 0 |
| `stretched_bb_particle_vert.glsl.ts` | 判速改为 `if (uStretchZeroSpeed > 0.5 &#124;&#124; vlength < ZERO_SPEED_EPS)` |

### 8.r80.4 验收（同机位 cam 9.0909,5.4545,32.8277 → 0,0,4.04 / fov46 / seed 1234 / `?spriteSizeCal=1`）

| 时刻 | 指标 | 修复前（legacy） | 修复后 | Unity 真值 |
|---|---|---|---|---|
| t=0.8 | cover | 0.1006 | **0.0147** | 0.0117–0.0145 |
| t=0.8 | bbox | 0.314×0.445 | **0.131×0.146** | 0.115–0.128 × 0.134–0.148 |
| t=0.8 | peak | 0.3493 | **0.3490** | 0.3490 |
| t=0.2 | cover | 0.0655 | **0.0080** | —（Unity 该帧更暗） |
| t=1.6 | cover | 0.1190 | **0.0190** | — |

holy **全幅**（19 层同时开）同样收敛：cover `0.0568 / 0.1047 / 0.1388` → `0.0176 / 0.0317 / 0.0511`
（Unity 30 帧 0.0211–0.0277），bboxW `0.571/0.666/0.720` → `0.147/0.221/0.330`。

回归面（A/B `?legacyStretchVelocity=1`）：

- **rpw idx19 改善**：cover 0.0630 → **0.0519**（Unity 0.0553）、peak 0.8601 → **0.9462**；
  idx21 逐位不变（该层速度本来就 ≈0）。
- **vortex / silver_shootingstar / blood_cross_explosions 全幅逐项完全一致**（2 帧 × 全指标），
  说明改动只落在「Stretch + startSpeed 全 0 + velocityOL 有速度」这一类层。

### 8.r80.5 残余（P2-8 仍 🟡）

- **idx18 flipbook smoke 未动**：`?spriteSizeCal=1` 下 cover `0.0165 / 0.0446 / 0.0568`
  （全幅同刻 0.0176 / 0.0317 / 0.0511）⇒ 修完 idx4 之后，**idx18 一层基本等于整帧的超量**。
  下一轮对象：flipbook 的图集裁切 × `_AlphaOverride` 强度（该层是 Billboard，不吃本轮修复）。
- **P2-7（`SPRITE_SIZE_CAL=0.77`）阻塞解除**：0.77 当初的收益就来自掩盖 idx4，现在 idx4 已回真值，
  可以开始「翻默认=1.0 后全预设 30 帧 A/B」的复核；本轮不动默认值，避免与 P2-8 的收益混在一起。
- 缺口 40（原生 `particles.ts` 路径 `iPos=NaN` / `iSize` ×0.7303）仍在，本轮未触碰。

**产物**：`.qa-p28/`（`fix4/`、`fix4b/`、`fix4c/`（idx4 × 3 刻）、`legacy4/`、`holy-full-fix|leg/`、
`reg-{vortex,silver_shootingstar,blood_cross_explosions}-{fix,leg}/`、`rpw19|21-{fix,leg}/`、`idx18/`、
`quad-idx4.log`（QuadProbe 真值）、`probe-zero{,2,3}.mjs` 三个一次性探针、`times3/times2/times1875.json`）。

**门禁**：`npx vue-tsc --noEmit` exit 0 / `node tools/qa-trace.mjs` `diffs 0`（1905 行）/
`npx vite build` ✓223 modules（`index-CbgBOkA7.js` 1507.62 kB）。

**回退**：`?legacyStretchVelocity=1` 单开关回到 r78 行为（已实测 rpw/holy 两组 A/B 可复现旧数值）。

## 8.r81 · P2-8 尾：idx18 flipbook smoke 首次独立真值（2026-12-05）

### 8.r81.1 补真值

`hol_trail` 之前在 cam46 下只有 idx4/idx5/idx7/idx17 的 solo 真值，**idx18 从来没有**。本轮补渲：

```
Tuanjie.exe -batchmode -quit -projectPath D:\unity-editor\projects\VFXRef ^
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly Holy_Trail -vfxSoloIndex 18 ^
  -vfxFrames 30 -vfxRes 1024 -vfxCam "9.0909,5.4545,32.8277" -vfxTarget "0,0,4.04" -vfxFov 46 ^
  -vfxOut docs\unity-ref\holy_trail_solo_cam46\byIndex\idx18_Smoke_flipbook
```

产物 `docs/unity-ref/holy_trail_solo_cam46/byIndex/idx18_Smoke_flipbook/`（30 帧，0.2–6.0s，1024²）。

### 8.r81.2 真值口径（qa-perframe）

| 指标 | Unity 30 帧 | 我方 t=0.2 / 0.8 / 1.6（cal=1） |
|---|---|---|
| cover | **0.0211–0.0277（极稳，均值 0.025）** | 0.0165 / **0.0446** / **0.0568** |
| bboxW | 0.162–0.194（第 5 帧起锁在 **0.187**） | 0.153 / 0.285 / 0.338 |
| bboxH | 0.167–0.193（锁在 0.189） | 0.202 / 0.339 / 0.434 |
| peak | **恒 1.0000** | 0.6099 / 0.9396 / 0.8706 |
| meanLum | 0.0245–0.0290 | 0.0250 / 0.0350 / 0.0372 |

粒子级（Unity `QuadProbe`）对照：

| t | Unity 粒子数 | Unity curSize / quadEdge | 我方粒子数 | 我方 size 均值 / 范围 |
|---|---|---|---|---|
| 0.2 | 4 | 2.922 / 3.576 | 13 | 3.48 / 2.39–4.39 |
| 0.8 | 19 | 3.985 / 4.491 | 20 | 4.14 / 2.45–6.08 |
| 1.6 | 25 | 4.675 / 6.306 | 26 | 4.12 / 2.53–6.81 |

⇒ **粒子数和尺寸量级都对得上**（稳态 25~26 粒、size 4~4.7），差异不在发射端。

### 8.r81.3 形态差：紧凑饱和白核 vs 稀薄灰环

同刻同机位肉眼对照（`.qa-p28/u18.png` = Unity 第 3 帧，`.qa-p28/w18.png` = 我方 t=0.8）：

- **Unity**：画面中心一团**高饱和白蓝核心**，边缘才过渡到蓝，`peak` 恒 1.0、bbox 恒定 ⇒ 是一团压得很实的光斑，
  30 帧只随亮度脉动、**尺寸完全不增长**。
- **我方**：3–4 团**灰白色稀薄**的雾块，中心反而出现**空洞**，且 bbox 随时间单调外扩（0.15→0.34→0.43），
  peak 只到 0.61–0.94、永不到 1.0。

两条收缩中的假设：

1. **尺寸/数量不是原因**（上表）；2. **cone 形状的 `thickness` 映射没问题** —— vendor `ConeEmitter` 的
   `lerp(1 - thickness, 1, rnd)` 在 `thickness=1` 时确实给均匀实心盘，与 Unity `radiusThickness=1`（填满体积）一致，
   `quarksBridge.ts:676-678` 的直传是对的（此条排除）。

### 8.r81.4 H1（位置漂移）当场证伪，差异收敛到 alpha 链

探针 `.qa-p28/probe-18.mjs`（CDP，读 `rt.qs.particles[i].position`）：

| t | 我方粒子数 | 三轴 span（局部） |
|---|---|---|
| 0.2 / 0.8 / 1.6 | 13 / 20 / 26 | **0 / 0 / 0（全部在原点）** |

Unity 侧同向：`boundsSize/size` 比值 t=0.2/0.8/1.6 分别为 4.83/2.92=1.65、6.07/3.99=1.52、8.12/4.68=1.74，
**基本常数** ⇒ 包围盒也只是最大 quad 的尺寸，`boundsSize` 的增长完全由 size 增长解释，**没有位置扩散**。
两边的 `cone radius 1 / length 5` 都不参与落位 ⇒ 该层 Unity 走的是点发射，与 `modules.shape=false` → `PointEmitter`
一致（`emitterShape={type:'point'}`），此条排除。

于是 `bbox 0.187 vs 0.338` 不是几何差，而是**阈值差**：Unity 中心饱和（peak 恒 1.0）导致只有亮核计入 bbox/cover，
我方整片是均匀的灰白薄雾（peak 0.61–0.94），暗部也被计入。

**唯一剩余假设**：`_AlphaOverride` × `_USESOFTALPHA` 的 alpha 合成把「叠加强度」拍平了 —— Unity 里 20+ 张 quad
重叠后中心迅速饱和到 1.0，我方却是越叠越灰（典型「per-particle alpha 被压 + 无累积增益」）。待查：

1. `_AlphaOverride` 贴图 `Smoke_loop_thingy_alpha2025-05-30` 的采样通道（`c_AlphaOverrideChannel=(1,0,0,0)` → R 通道）
   与乘法位置（是 `alpha *= ov` 还是 `alpha = ov`）；
2. 软粒子 depth fade（`softNearFade 0 / softFarFade 0.297`）是否对共面粒子产生整体压暗；
3. `_MainTextureChannel=(1,1,1,0)` + `_MainAlphaChannel=(1,1,1,1)` 在 `RainbowMirrorNoise_HighRes` 上的实际取值。

**不得**为了抬 cover 去改全局 alpha 系数（§9.3）。

### 8.r81.5 结论

P2-8 的 idx4 部分已在 r80 闭合；**idx18 的证据链刚建立（首个 30 帧 solo 真值），本轮不落修复**，
不造系数、不猜通道。指针保持 idx18。

## 8.r82 · P2-8 尾：idx18 定位到 VertexOffset 语义错误并修正；"bbox > 单张 quad" 之谜闭合（2026-12-05）

### 8.r82.1 先证伪 r81 唯一遗留假设（alpha 掩码全 0）

重写探针 `.qa-p28/probe-18c.mjs` 的层归属判据：不能在 `uAlphaMap` 宽度上猜（4096 有 4 张图都用），
改用 `Array.from(b.systems).some(s => s.__docName === o.name)`（`VFXBatch.systems` 是 `Set`）。idx18 自己的批次：

```
defines = USE_UV, UV_TILE, USE_MAP, MAP_UV, USE_COLOR_ALPHA, SOFT_PARTICLES, UBERFX,
          UBERFX_CHANNEL, UBERFX_NO_FEATHER, UBERFX_ALPHAOV, UBERFX_ALPHAMAP,
          UBERFX_DISTORT, UBERFX_DISSOLVE, UBERFX_DETAIL, UBERFX_VO
uniform  uDisolveCh=[1,0,0,0] uDisolveRange=[-0.25,1] uDisolveST=[5,5] uAlphaOv=[1,0,0,0]
         uChannel=[1,1,1,0] uAlphaCh=[1,1,1,1] softParams=[0,3.367] uGammaSpace=1
         uDistortMask=[1,0,0,0] uDistortST=[5,5] uDetailMul/Add=[0,0,0,0]
```

运行态 `userData.uberfx` 必须读 `pick.settings.material.userData.uberfx`（`b.material` 是 clone，
three 的 `Material.copy` 会把 userData JSON 化、纹理变 `{}`）。dump 结果与 doc 真值逐项一致：
`dissolveCh=[1,0,0,0]`、`distortMask=[1,0,0,0]`，三张贴图 uuid 相同。

而 `public/unity-presets/unity-api/holy_trail.json` systems[18].mats[0] 的真值是
**`c_DetailDisolveChannel=[1,0,0,0]`（不是旧台账记的 `[0,0,0,0]`）**，`c_MainTextureChannel=[1,1,1,0]`、
`c_MainAlphaChannel=[1,1,1,1]`、`c_AlphaOverrideChannel=[1,0,0,0]`、`f_SrcBlend=5`、`f_DstBlend=10`、
`f_SoftFadeFactor=0.297`、`f_DistortionIntensity=0.03`、`kw=_SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA`；
纹理槽 `_MainTex=RainbowMirrorNoise_HighRes(st 5,5)`、`_AlphaOverride=Smoke_loop_thingy_alpha2025-05-30(st 1,1)`、
`_DetailNoise=Tx_Noise_12(st 5,5, pan 0.04)`。

⇒ **两边侵蚀掩码一致**，r81 那条「全 0 掩码仍启用 UBERFX_DISSOLVE」作废；`unityDocFromApi.ts`
的 `dissolveCh` 映射本身是对的。

### 8.r82.2 受控 A/B 归因（`?spriteSizeCal=1`、seed 1234、1024²、idx18 solo、t=0.2/0.8/1.6）

| 变体 | cover | bboxW×H | 读法 |
|---|---|---|---|
| base（r81 现状） | 0.0165 / 0.0446 / 0.0568 | 0.153×0.202 / 0.285×0.339 / 0.338×0.434 | 复现 r81 |
| `?dbgNoDissolve=1` | 0.0177 / 0.0547 / 0.0854 | 更大 | 侵蚀项在**真削减**，方向正确 |
| `?noAlphaOv=1` | 0.0372 / 0.0930 / 0.1280 | 显著更大 | AO 遮罩在**收缩**，且是主要收缩源 |
| `?dbgAlpha=1` | — | — | 每片一格 tile、puff 占 quad 约 2/3 ⇒ **UV tile 裁切正常** |
| `?legacyVertexOffset=1` | 0.0059 / 0.0117 / 0.0129 | 0.089×0.099 / 0.134×0.130 / 0.135×0.146 | 关掉 VO 后 bbox 从 1.5× 缩到 0.7× |

Unity 侧对照（`-vfxNoColOL 1` 重渲 idx18）：cover 0.0267/0.0267/0.0325、bbox 0.183–0.203、peak 恒 1.0 ——
与带 COL 的原真值几乎一致 ⇒ **Unity 的 ColorOverLifetime 对本层画面影响很小**（我方却明显受 COL alpha 支配）。

### 8.r82.3 真因：VertexOffset 被写成了「屏幕 XY × size 位移」

`docs/uberfxsg.hlsl` L734–782 `VertexDescriptionFunction`：

```
scale   = IN.uv1.z                                          // Custom2.z 流
pick    = ChannelPickerClamped(DetailNoise, _DetailVertexOffsetChannel)  // L761-764 逐分量乘掩码
offset  = scale.xxx * pick.rgb                              // L774
position += offset * IN.ObjectSpaceNormal                   // L776-778
```

billboard 四边面 `ObjectSpaceNormal=(0,0,1)`，逐分量相乘后只剩 z ⇒ 位移 = `scale × pick.z`，**沿法线推进（深度）**，
不改屏幕足迹。我方原实现 `alignedPosition += voAmt * size.xy` 是自造语义，幅度最高一个整片，把 idx18 拉成 2.2× 环状雾块。

导出端无 Custom2 流（unity-api 只有 custom1）⇒ `scale=0`；本预设掩码只含 R ⇒ `pick.z=0`。**双重为 0**，
Unity 那侧的 VO 对本层同样是惰性的。

### 8.r82.4 落地（commit b96a1a8）

- `particle_vert.glsl.ts`：VO uniform 块加 `uVertexOffsetZ`，位移改
  `voPick = texture2D(uDetailMap, voUv) * uVertexOffsetCh; voDepth = uVertexOffsetZ * voPick.z;`，
  `mvPosition` 组装后 `#ifdef UBERFX_VO mvPosition.z += voDepth; #endif`。
- `uberfxMaterial.ts`：`hasVertexOffset` 内补 `uniforms['uVertexOffsetZ'] = new Uniform(Number(uf.vertexOffsetZ) || 0)`，
  注释指向 HLSL L737-779 与 Custom2 缺口；`?legacyVertexOffset=1` 保留为回退。

修后 idx18 A/B 与 `?legacyVertexOffset=1` **逐项完全相同**（表 8.r82.2 末行），即当前数据下等价关闭 VO。

### 8.r82.5 「Unity bbox 大于单张 quad」之谜闭合：是 quad 旋转，不是位置扩散

给 `QuadProbe.cs` 增 `[PARTS]` 逐粒子 dump（size / 世界坐标 / rotation），idx18 真值：

| t | n | size 范围 | 世界坐标 | rotation |
|---|---|---|---|---|
| 0.2 | 4 | 2.805–3.576 | **全部 (0,0,−1.01)** | 42.9°–276.8° |
| 0.8 | 19 | 2.631–4.491 | 全部 (0,0,−1.01) | 3.1°–334.0° |
| 1.6 | 25 | 2.414–6.306 | 全部 (0,0,−1.01) | 4.5°–352.7° |

三点结论：

1. **`size` 就是 quad 边长**（`quadEdge` 恒等于最大 size）；粒子**完全重合**，没有位置扩散。
2. 旋转 ±45° 的正方形，屏幕 AABB = 边长×(|cos|+|sin|) ≤ 1.41×。t=0.8：`4.491×1.414=6.35` 世界单位
   ÷ 34.0 px/世界 ≈ 0.187 —— **与 Unity 真值 bboxW 0.187 逐位吻合**。所以「bbox 比单张 quad 大 1.5×」
   是 rotationOverLifetime 的 AABB，不是散开、也不是 Unity bounds 自带 pad。r81 遗留的最大几何疑问作废。
3. 30 帧真值 cover 只在 0.0211–0.0277 间以 5 帧周期脉动（flipbook 循环），bbox 在 0.165/0.187 两档跳 ——
   因为所有 quad 同点重合，**面积早就饱和**，粒子数 4→25 只抬亮度不抬面积。这解释了"cover 不随粒子数增长"。

### 8.r82.6 修后残余（量化，未闭合）

| 指标 | Unity | 我方（r82 后） | 比 |
|---|---|---|---|
| cover t=0.2/0.8/1.6 | 0.0211 / 0.0277 / 0.0325 | 0.0059 / 0.0117 / 0.0129 | 0.28 / 0.42 / 0.40 |
| bboxW | 0.165 / 0.187 / 0.202 | 0.089 / 0.134 / 0.135 | 0.54 / 0.72 / 0.67 |
| peak | 1.0000 | 0.8588 / 0.9807 / 0.9894 | 略低 |
| 质心 x（t=0.8） | 0.4486 | **0.5491** | +0.10 帧宽（≈3 世界单位） |
| 能量和（Σmax(rgb)） | 582306 | 478438 | 0.82 |

粒子级：t=0.8 我方 size 3.414–5.458（均值 4.15）vs Unity 2.631–4.491（均值 3.37）⇒ **我方 quad 大 1.23×**；
可我方**可见**轮廓只有 quad 的 0.77（Unity 的可见轮廓基本顶到 quad 边）⇒ 面积差主要来自「alpha 在 quad 内的填充率」，
尺寸反而偏大。三条候选（均未落修复）：

1. **alpha 填充率**：AO 遮罩只吃到 quad 的 0.77。已试 `?legacyAlphaUv=1`（AO 用未裁切整图 uv）：
   cover 0.0102/0.0259/0.0300、bbox 0.146/0.216/0.221 —— **指标更像了，但形态是 5×5 花瓣阵列**（`.qa-p28/cmp-rawao-08.png`），
   明显不是 Unity 的圆盘 ⇒ **该假设按形态否决**（对照 `.qa-p28/cmp-unity-08.png` vs `.qa-p28/cmp-ours-08.png`）。
2. **质心 +0.10 偏移**：所有粒子都在 (0,0,−1.01)、摄像机同参数，说明差异在「采样到 tile 内的哪一块」——
   需要 dump 我方 `vUv` 的 tileTransform（第 k 格的实际 uv 矩形）与 Unity TAS 的 `frameOverTime` 曲线对表。
3. **热核饱和**：Unity 中心 (255,255,255) 硬饱和、外圈蓝；我方最亮 (247,247,254) 且整片灰白，
   叠加 20 张仍不饱和 ⇒ 仍指向 COL alpha 与层内叠加增益（`f_SrcBlend=5 / f_DstBlend=10` 是标准 SrcAlpha 混合，
   不是加法；那 Unity 的饱和只能来自 alpha 自身接近 1）。

**不得**为抬 cover 改全局系数（§9.3）。本轮不落第二条修复。

### 8.r82.7 门禁与回归

- `npx vue-tsc --noEmit` → exit 0
- `node tools/qa-trace.mjs` → `{"rows":1905,"counts":{"一致":1779,"派生":104,"无出处":22},"diffs":0}`
- `npx vite build` → ✓ built in 44.24s（`index-BQr_G0ig.js` 1508.12 kB / `index-KZkp_9Hb.css` 35.90 kB）
- 回归（default vs `?legacyVertexOffset=1`，1024²，seed 1234，t=0.5/1.5，全层不 solo）：
  `silver_shootingstar`、`blood_cross_explosions` 各 2 帧 **meanAbsDiff=0.000000 / maxByte=0（逐字节相同）**
  ⇒ VO 改动对现有预设零像素影响（因为 `uv1.z` 与掩码 z 全为 0），回退开关此刻冗余但保留。

### 8.r82.8 结论

P2-8 的 idx18 仍是残余：**语义层修好一处自造位移（VO），并关闭了「bbox > quad」「位置扩散」两条错误方向**，
但 cover 仍只有 Unity 的 0.40×，剩余缺口锁定在 alpha 填充率 / tile uv 对位 / 热核饱和三处。指针保持 idx18。
---

## 8.r83 · P2-7 翻默认：`SPRITE_SIZE_CAL` 0.77 → 1.0（2026-12-05）

### 8.r83.1 为什么这一轮可以翻

`SPRITE_SIZE_CAL=0.77`（r68 默认化）从来不是语义量：r78 的层类抽样已经证明 **billboard / 翻页 TAS / mesh
没有任何一类支持 0.77**（billboard idx17 在 1.0 下七项指标全等真值、翻页 rpw idx20 bboxW 比值 0.90–0.94×）。
0.77 当初"在 holy 全幅上看起来有用"，唯一原因是它顺带压小了 **idx4（velocityOL 假拉伸）** 与
**idx18（VertexOffset 语义错 + flipbook 层内超量）** 的超量。r80 用 `QuadProbe` 把 idx4 拉回真值、
r82 把 idx18 的 VO 位移改成沿法线的深度位移后，这条"收益"已经消失，前置条件满足 ⇒ 翻默认。

### 8.r83.2 抽样口径

`?spriteSizeCal=1` 与 `?spriteSizeCal=0.77` 各抓一套**全幅**（不 solo）帧，两台完全同参：
1024²、`seed 1234`、cam `9.0909,5.4545,32.8277 → 0,0,4.04` / fov 46、t = 0.2 / 0.8 / 1.6、`times3.json`。
预设取 4 个：`holy_trail`（billboard+flipbook+stretch 混合）、`rock_pulsing_wall`（翻页 TAS 为主）、
`silver_shootingstar`、`blood_cross_explosions`（后两个是已知未闭合层，只作"不劣化"观察，不作判据）。
Unity 侧对表用 `docs/unity-ref/{preset}_cam46/` 的同序帧。

### 8.r83.3 结果：1.0 全面不差

`holy_trail`（t=0.2/0.8/1.6，Unity 为同序帧）

| 指标 | Unity | cal=1.0 | cal=0.77 |
|---|---|---|---|
| cover | 0.0218 / 0.0276 / 0.0274 | **0.0224 / 0.0245 / 0.0305** | 0.0152 / 0.0180 / 0.0224 |
| bboxW | 0.165 / 0.188 / 0.187 | **0.169 / 0.177 / 0.200** | 0.147 / 0.163 / 0.181 |
| bboxH | 0.171 / 0.189 / 0.189 | **0.168 / 0.182 / 0.196** | 0.135 / 0.152 / 0.165 |
| bright60 | 0.0071 / 0.0096 / 0.0098 | **0.0048 / 0.0100 / 0.0122** | 0.0028 / 0.0065 / 0.0089 |
| meanLum | 0.0267 / 0.0287 / 0.0284 | 0.0243 / 0.0282 / 0.0298 | 0.0229 / 0.0255 / 0.0270 |

`rock_pulsing_wall`

| 指标 | Unity | cal=1.0 | cal=0.77 |
|---|---|---|---|
| cover | 0.0953 / 0.0787 / 0.0824 | **0.0525 / 0.0565 / 0.0463** | 0.0371 / 0.0392 / 0.0322 |
| bboxW | 0.595 / 0.507 / 0.543 | 0.653 / 0.486 / 0.472 | 0.619 / 0.452 / 0.447 |
| bright60 | 0.0458 / 0.0250 / 0.0284 | **0.0152 / 0.0070 / 0.0048** | 0.0109 / 0.0048 / 0.0030 |

- 两个可判预设上，1.0 的 cover 都比 0.77 高 1.4–1.6×、且更贴 Unity（holy 三帧 cover 与真值差 ≤11%，
  0.77 差 30–50%）；bright60 同向升高。
- 已知未闭合的两层：`silver` cover 我方 0.0020 → 0.0012（Unity 0.069，两边都远；1.0 略高）；
  `blood` cover 我方 0.0620 / 0.0793 / 0.1154（cal=0.77 为 0.0452 / 0.0631 / 0.0692，Unity 0.0036 / 0.0040 / 0.0094）
  —— **两边都 12× 以上偏离真值**，属既有未解层，既不支持 0.77 也不支持 1.0，**不作判据**（如实登记）。

### 8.r83.4 改动与回退

`src/core/quarksBridge.ts` 的 `SPRITE_SIZE_CAL` 默认值 0.77 → **1.0**，注释改写为"0.77 是掩蔽系数、
偏差来源已在语义层定位，不再用全局系数掩盖"；`?spriteSizeCal=<f>` 原样保留，
`?spriteSizeCal=0.77` 即回到 r68–r82 的全部行为。

验证默认路径真的等于 1.0：不传任何 query 重抓 holy 三帧，与 `?spriteSizeCal=1` 三帧
**maxByte=0 / diff bbox=None（逐字节相同）**，说明没有第二处残留 0.77（全库 `spriteSizeCal` 仅此一处）。

### 8.r83.5 顺带核实：idx18 的质心偏置不是 tile 尺寸错

- 读 `tile_pars_vertex.glsl.ts` 的 `makeTileTransform()`：`col = mod(i, tc.x)`、
  `row = tc.y - floor(i/tc.x) - 1`（已做 V 翻转，符合 Unity 图集左下原点）、无 U 翻转、无 0.5 半格偏移，
  与 Unity `textureSheetAnimation`（`Grid / WholeSheet / Lifetime / fps 30 / 5×5 / rowMode Random`）的映射语义一致。
- 直接量图集内容：25 格分别缩到 256² 后叠加，内容质心 **(0.482, 0.517)**（偏移仅 −0.018 / +0.017 格），
  远小于观测到的 ±0.05 帧宽（≈0.37 quad）⇒ **图集内容本身解释不了质心偏置**。
- 观测形态更有意思：Unity 质心 x = **−0.051**、我方 = **+0.049**，而 y 两边同为 **−0.029** —— 呈**水平镜像对称**。
  粒子位置完全重合、相机同参，所以这不是"采样到哪一格"的尺寸错，更像 **列翻转方向**或**两边粒子旋转集不同**
  造成的聚合偏置（`startRotation = TwoConstants 0…2π`，我方与 Unity 的 RNG 不是同一套）。
- `?legacyTileAtlas=1`（退回不裁切）对质心无影响（0.5499 vs 0.5491）⇒ 与质心无关，排除该出口。

### 8.r83.6 修正 r82 的一个读数

`?dbgAlpha=1`（t=0.8，中心 300px 放大）显示**每片 quad 内的 puff 基本顶到 quad 边**，并非"只占 0.77"。
r82.6 里的 0.77 是**阈值下的可见轮廓**（bright60 掩膜）占 quad 的比例，不等于纹理在 quad 内的覆盖率。
⇒ idx18 剩余缺口更应理解为"**逐像素 alpha 强度偏低**（阈值一卡就缩），而不是几何填充不足"，
下一轮直接量 alpha 分布（COL alpha 我方 0.16–0.34，doc 曲线约 0.05；AO 遮罩阈值），不再动几何。

### 8.r83.7 门禁、回归与结论

- `npx vue-tsc --noEmit` → exit 0
- `node tools/qa-trace.mjs` → `{"rows":1905,"counts":{"一致":1779,"派生":104,"无出处":22},"diffs":0}`
- `npx vite build` → ✓ built in 52.03s
- 回归：默认路径 ≡ `?spriteSizeCal=1`（holy 三帧逐字节相同）；`?spriteSizeCal=0.77` 等价于 r82 全套结果。
- **P2-7 ✅ 关闭**：全库最后一个"拟合系数"退场，尺寸链从此只由语义（startSize × sizeOL × quad 边长）决定。
  看板 25 ✅ / 3 🟡（P1-5、P1-7、P2-8 尾）。指针转 **P2-8 尾 · idx18 第三轮（alpha 填充率）**。
- 提交：`f8ce7c8`（代码）、本轮台账（本文 + HANDOFF + §14.49）。
### 8.r83.8 追加：30 帧全时间轴（0.2–6.0，200ms）稳定性

翻默认只做 3 帧抽样不够——r80 记录过 cal=0.77 时代的"随时间超量"（holy 全幅 0.0176 / 0.0317 / 0.0511，
逐帧比 0.83 → 1.15 → 1.86 单调恶化）。本轮补抓 holy 全幅 **30 帧**（`times30.json` = 0.2,0.4,…,6.0，
1024²，seed 1234，cam46），对表 `docs/unity-ref/holy_trail_grid200/`（30 帧，200ms 网格）：

| 指标（30 帧均值） | Unity | 我方（默认 1.0） | 比 |
|---|---|---|---|
| cover | 0.0257 | 0.0281 | **1.094**（逐帧区间 **1.062–1.132**） |
| bboxW | 0.1814 | 0.1920 | 1.059 |
| bright60 | 0.0088 | 0.0110 | 1.248 |

逐帧 cover 比：`1.06 1.09 1.12 1.12 1.13 1.08 1.09 1.10 1.08 1.10 1.08 1.09 1.10 1.09 1.11 1.08 1.08
1.10 1.08 1.13 1.08 1.08 1.10 1.09 1.11 1.08 1.09 1.10 1.09 1.10`

⇒ 翻默认之后 holy 全幅在**整条时间轴上稳定在 +9% 左右**，不再有"越往后越超量"的趋势（旧系数时代的
0.83→1.86 是 idx4 拉伸随寿命增长被 0.77 部分压住的假象）。残余 +9% 与 bright60 +25% 属 alpha 强度层
（idx18 那条线），不再动尺寸。产物：`.qa-p28/p27-holy30/`、`.qa-p28/u30.txt`、`.qa-p28/o30.txt`。
---

## 8.r84 · P2-8 尾 · idx18 第三轮：证伪 mip、核实侵蚀输入，把缺口改判到 AO 遮罩（2026-12-05）

### 8.r84.1 出发点：先把「缺口在哪」量成一条曲线

idx18 solo、t=0.8，以各自亮度质心为原点做径向剖面（`max(rgb)` 均值，10px 环）：

| r(px) | 5 | 15 | 25 | 35 | 45 | 55 | 65 | 75 | 85 | 95 | 105 | 115 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Unity | 255 | 255 | 255 | 246 | 143 | 80 | 48 | 30 | 20 | 14 | 11 | 9 |
| 我方 | 255 | 255 | 252 | 231 | 162 | 62 | 16 | 9 | 8 | 8 | 8 | 8 |

蓝占比（b/(r+g+b)）：Unity 0.33→0.59（外圈变蓝），我方 0.36→0.44（始终偏中性）。
⇒ 我方**核心更宽、外圈柔尾整段缺失**；`maskMean` 我方 0.58 vs Unity 0.28 也说明"同样的掩膜里我方更亮"。
几何上两个 quad 尺度相近（我方 size 均值 4.15 / Unity 3.37），所以差异不在尺寸而在**alpha 沿半径的分布**。

### 8.r84.2 证伪「Unity 有 mip / maxTextureSize 2048，我方没有」

`.meta` 真值（`Assets/Piloto Studio/Textures/Smoke_loop_thingy_alpha2025-05-30.png.meta`）：
`enableMipMap: 1` / `filterMode: 1` / `aniso: 1` / `sRGBTexture: 1` / `maxTextureSize: 2048`，源图 4096²。
我方 `textures.ts` 是 `generateMipmaps=false` + `LinearFilter` + 原始 4096 加载 —— 语义上确实不一致。

按此实现（`generateMipmaps=true` + `LinearMipmapLinearFilter`，并在解码后按 2048 等比降采样，
统一挂 `?legacyNoMips=1` 回退），A/B 抓 idx18 solo t=0.2/0.8/1.6：

| | cover | bboxW | peak |
|---|---|---|---|
| mip 开 | 0.0059 / 0.0120 / 0.0132 | 0.087 / 0.128 / 0.142 | 0.8638 / 0.9760 / 0.9894 |
| mip 关 | 0.0059 / 0.0117 / 0.0129 | 0.089 / 0.134 / 0.135 | 0.8588 / 0.9807 / 0.9894 |

变化 ≤0.0004，形态只从"纤维"变"略糊"，离 Unity 的紧凑蓝盘仍很远 ⇒ **按纪律回退**（无收益不采纳，
且该改动是全库贴图管线级）。**mip / 2048 不是本轮缺口的来源**，但语义差异作为「缺口 41」登记备查。

### 8.r84.3 逐行核对 Unity 的侵蚀（erosion）——公式完全一致

`docs/uberfxsg.hlsl` L993-1024：

```
t   = uv0.w - 1                                   // L1000
e0  = Remap(t, (0,1), _Disolve_Fade_Range)        // L1003  → range.x + (range.y-range.x)·t
e1  = e0 - range.x                                // L1009-1011
s   = saturate(smoothstep(e0, e1, ChannelPicker(_DetailNoise)))   // L1017-1019
f   = _DISABLEEROSION ? 1 : s                     // L1020-1023
```

我方 `tile_fragment.glsl.ts` 的 `dT / dE0 / dE1 / smoothstep` 与之逐项相同（含 `e1 = e0 - range.x`，
`range=[-0.25,1]` 时等价 `+0.25`）。**侵蚀公式没有语义错**，错的一定是喂进去的数。

### 8.r84.4 反转：`?dbgNoDissolve=1` 的旧读数不可复现（撤回「反向误差」）

同一开关在本轮同机同相重测，得到 **0.0061 / 0.0126 / 0.0159**，与 `?erosionW=0` 逐帧完全一致；
上一段记录的 0.0177 / 0.0547 / 0.0854 复现不出来（应为早期不同构建/不同配置的抓帧，来源不可考）。
⇒ **8.r84 前稿的「侵蚀开 0.4×、关 2.6×，Unity 在中间」这条推断作废**，不得再作为依据。

新增诊断旋钮 `?erosionW=<f>`（默认 `-1` = 按 Custom1.y；`>=0` 强行把侵蚀输入 uv0.w 钉成常量），
用它把「侵蚀强度」这一维单独扫出来（idx18 solo，t=0.2/0.8/1.6）：

| erosionW | cover 0.2 / 0.8 / 1.6 | 说明 |
|---|---|---|
| 0 | 0.0061 / 0.0126 / 0.0159 | t=−1，窗口全开＝不侵蚀 |
| 1.0 | 0.0061 / 0.0126 / 0.0159 | t=0，窗口顶到 0，仍等价不侵蚀 |
| 1.3 | 0.0060 / 0.0123 / 0.0157 | t=0.3，只啃掉噪声最低的 5% |
| 1.6 | 0.0029 / 0.0035 / 0.0069 | t=0.6，整片腰斩 |
| 默认（Custom1.y ≈1.32–1.56） | 0.0059 / 0.0120 / 0.0132 | — |
| Unity | 0.0211 / 0.0277 / 0.0325 | — |

⇒ 侵蚀从「关」到「默认」只动 3–5%，**侵蚀是 ≤5% 的小项，不是缺口**。

### 8.r84.5 Unity 侧真值（`QuadProbe.cs` 本轮扩展）

`[CUSTOM]`：`ps.GetCustomParticleData(list, ParticleSystemCustomData.Custom1)` 逐粒子 dump
（`GetVertexStreamCustom` 在 2022.3.62t18 不存在，已换 API）。t=0.8 idx18 n=19：

```
c0=(8.03,1.5258,0,0) c1=(8.03,1.4799,0,0) c2=(8.03,1.4401,0,0) c3=(8.03,1.4061,0,0)
c4=(8.03,1.3775,0,0) c5=(8.03,1.3538,0,0) c6=(8.03,1.3348,0,0) c7=(8.03,1.3201,0,0)
[CUSTOM2] c0=(0,0,0,0)   [TEXCOORD] ch0=(0.4,1) ch1=(0,0) ch2=none
```

⇒ Unity 的 `uv0.w` 输入与我方 `custom1.y=1.5605` **同量级（差 2%）**，输入没有问题；
「Unity 侧 uv0.w≈0 所以几乎不侵蚀」的假设**被真值直接否掉**。

`[MATPROP]`（idx18 材质实读）：`_Disolve_Fade_Range=(-0.25,1)`、`_DISABLEEROSION=0`（keyword 未启用）、
`_AlphaOverrideChannel=(1,0,0,0)`、`_DetailDisolveChannel=(1,0,0,0)`、`_MainTex st=(5,5)`、
`_DetailNoise st=(5,5) pan=(0.04,0.04)`、`_SoftFadeFactor=0.297`、`_Alpha_Clip_Threshold=0.5`、
`_MainTex=RainbowMirrorNoise_HighRes:1024²`、**`_AlphaOverride=Smoke_loop_thingy_alpha:2048²`**。
⇒ 我方对 `_Disolve_Fade_Range` 的默认假设（−0.25, 1）正确；同时证实 Unity 运行时该 4096 源图确实被
`maxTextureSize 2048` 降采样（缺口 41 的「2048」这一半在 Unity 侧真实发生，mip 无收益的结论不变）。

### 8.r84.6 归因表：砍 alpha 的是 AO，不是侵蚀

| idx18 cover（0.2 / 0.8 / 1.6） | 数值 | 相对 Unity |
|---|---|---|
| AO 开 / 侵蚀开（默认） | 0.0059 / 0.0120 / 0.0132 | 0.28 / 0.43 / 0.41 |
| AO 开 / 侵蚀关 | 0.0061 / 0.0126 / 0.0159 | 0.29 / 0.45 / 0.49 |
| AO 关 / 侵蚀开 | 0.0168 / 0.0354 / 0.0405 | 0.80 / 1.28 / 1.25 |
| AO 关 / 侵蚀关 | 0.0168 / 0.0362 / 0.0516 | 0.80 / 1.31 / 1.59 |
| Unity | 0.0211 / 0.0277 / 0.0325 | — |

单看 t=0.8：关侵蚀只从 0.0120 涨到 0.0126（+5%），关 AO 从 0.0126 涨到 0.0362（**+187%**）。
⇒ **`_AlphaOverride` 遮罩单枪砍掉 2.8× cover；侵蚀只占 5%。** Unity 落在「我方 AO 关」与「我方 AO 开」之间，
说明 Unity 的 AO 存在但远弱于我方（有效强度约 0.5×，而不是我方的 0.35×）。

### 8.r84.7 结论与下一判据（改指向 AO 采样链）

- 侵蚀这条线**本轮关闭**：公式与 HLSL L993-1024 逐行一致（已核）、输入与 Unity Custom1 真值一致（1.56 vs 1.53）、
  贡献 ≤5%。不再在侵蚀系数/窗口上做任何改动。
- 缺口锁定在 `_AlphaOverride` 采样链：Unity 用 `uv0`（图集全局 uv，`st=(1,1)`）采 5×5 图集、取 R；
  我方 `aoUv = vUv × ST + OF`，其中 `vUv` 是**片内局部 uv 经 `makeTileTransform` 换成图集 uv**。
  两边「取哪一格、格内朝向」可能差半格/错行，这正是 r83 记录的「质心水平镜像」同一族问题。
- **下一轮唯一动作**：把 Unity 的 `uv0` 四个角真值 dump 出来（`BakeMesh` 的 TEXCOORD0/1 只给了 ch0=(0.4,1) 一个样本，
  需要逐顶点、逐 uv 通道、逐粒子列出），确认图集格索引与 V 朝向；再在浏览器端 dump 同一粒子的 `vUv / aoUv`，
  两两对表，判定「差半格 / 错行 / V 翻转」中的哪一种。**AO 的 uv 定案前不得再调任何 α 系数或遮罩强度。**
- 本轮落了 1 个**诊断开关** `?erosionW=<f>`（默认 `-1`，产品路径不变；默认帧与 r84 基线 `mip-off` 逐字节相同，
  `maxByte=0`），门禁三件套全绿（`vue-tsc` ✓ / `qa-trace` 1905 行 0 diff / `vite build` ✓ 45.15s，1508.47 kB）。

### 8.r84.8 第四轮侦察（同日续）：uv0 真值 + alpha 形态对照

`QuadProbe.cs` 再加 `[UV0]/[UV1]` 逐粒子四角 dump。t=0.8 idx18：

```
p0=[0.4,0.6]x[0.8,1]  p1=[0.6,0.8]x[0.6,0.8]  p2=[0.2,0.4]x[0.8,1]
p3=[0,0.2]x[0.2,0.4]  p4=[0.2,0.4]x[0.6,0.8]  p5=[0.2,0.4]x[0.4,0.6]
[UV1] 全 0
```

⇒ Unity 的 `uv0` 是**图集全局 uv、每片恰好跨 1/5×1/5**（与 `makeTileTransform` 的 `1/tc` 一致），
`uv1` 恒 0（没有 UV2 流，印证 `uv0.zw` 就是 Custom1）。图集 25 格 R 通道均值实测 0.213–0.230（极均匀），
⇒ **「取错格」不可能造成 2.8× 缺口**，格选择这条也排除。

`?dbgAlpha=1` 三联对照（Unity / 我方 AO 关 / 我方 AO 开，t=0.8 中心 260px）：
- AO 关：整片 quad 满值（bboxW 0.238、maskMean 0.96）⇒ 主贴图 alpha 恒 1，**轮廓 100% 由 AO 遮罩给出**；
- AO 开：bboxW 0.101、maskMean 0.53，形态是**高频斑驳**的星状团；
- Unity：同量级大小的实心白核 + 平滑蓝晕，**没有斑驳**。

⇒ 遮罩尺寸不是主因，**遮罩的取值分布**才是：我方 AO 采样呈现细碎马赛克（典型「高分辨率贴图强缩小、
无 mip 链」的走样），Unity 有 `enableMipMap 1` 故平滑。
注意：r84 §8.2 那次 mip 实验是**全局**开关，而 AO 遮罩走的是 `preloadImage` 的**灰度派生 canvas**，
极可能根本没吃到那次 mip（这也解释"mip 无收益"）。下一轮先验这一点：确认派生贴图是否 `generateMipmaps` 生效。

### 8.r84.9 第五轮：AO 单独开 mip —— 无收益，走样假设也证伪

实现（`?aoMips=1`，只对 `_AlphaOverride` 那张贴图 clone 出 mip 链、`LinearMipmapLinearFilter`）后 A/B（idx18 solo）：

| 配置 | cover 0.2/0.8/1.6 | maskMean 0.8 | bboxW 0.8 |
|---|---|---|---|
| 默认 | 0.0059 / 0.0120 / 0.0132 | 0.6019 | 0.135 |
| `?aoMips=1` | 0.0059 / 0.0117 / 0.0129 | 0.5726 | 0.133 |
| `?aoMips=1&dbgAlpha=1` | 0.0058 / 0.0061 / 0.0088 | 0.5290 | 0.100 |
| `?dbgAlpha=1`（对照） | 0.0058 / 0.0060 / 0.0088 | 0.5309 | 0.101 |

`?dbgAlpha=1` 前后遮罩几乎逐像素相同 ⇒ **mip 不是「斑驳」的原因**（该贴图 4096 在屏上约 100px，
若真是 mip 缺失走样，开 mip 应有明显变化）。已 `git checkout` 回退，不留代码。

同时核清了两件事：
- `vUv = (makeTileTransform(floor(uvTile)) * vec3(uv,1)).xy`，`uv` 是 quad 原始 0..1 ⇒ AO 采样**正好跨一格**，
  与 Unity 的 `uv0` 每片 1/5 格完全一致，缩放/偏移都不会错（`uAlphaOvST` 在本材质为 null 未装配）。
- `TILE_BLEND` 只作用于 `vMapUv`，不影响 AO 采样 ⇒ 「两帧混合导致遮罩叠影」也不成立。

⇒ 剩下唯一没量过的维度：**19 片叠加后的合成**。我方 bboxW 0.101 vs Unity 0.187（1.85×），
而两边粒子都叠在同一世界点、尺寸同量级（我方 size 3.4–5.5 / Unity quadEdge 4.49），
所以差异只可能来自「叠加是否饱和」。下一轮用「只画 N 片」的隔离渲染（N=1,2,4,19）比对我方与 Unity 的
饱和曲线，判定是单片的 mask 强度低，还是叠加/混合方程不同。

## 8.r85 · P2-8 尾 · idx18 第四轮：先纠测量方法，再判 mip（2026-12-06）

### 8.r85.1 输出变换标定：恒等（一次性）

`?dbgConst=0.5`（片元直接写 `rgb = vec3(uDbgConst)`、`a = 1`）→ PNG 读回 **127**（corner 背景 (5,5,8)）。
⇒ 「着色器写出值 → PNG 读回值」是**恒等**，没有 sRGB 编码/解码或色调映射介入。
这一条排掉了「0.09 与 0.213 的差来自输出变换」整个分支，后面所有像素读数可以直接当线性值用。

*坑*：`uDbgConst` 必须在 `uberfx_pars_fragment.glsl.ts` 里声明（本轮已加），否则整帧黑。

### 8.r85.2 关键纠错：`?maxParts=1` **不是**「一片」

用新探针 `.qa-p28/qa-batch-topo.mjs` 数 solo idx18（对象 `Smoke_loop_flipbook_thingy_alpha_soft`）的
渲染拓扑：该对象在 `sys._renderer.batches` 里有 **16 个 batch**，只有 **batch #15** 有实例
（20～25 片、`tileCount=(5,5)`、`uAlphaOv=(1,0,0,0)`、`UBERFX_ALPHAMAP`），其余 15 个 `instCount=0`。

- `?maxParts=<N>` 的限片是在**实例缓冲写入**时按 `index` 把 color.a 清零，`index` 是**按系统**计数的；
  一个 batch 聚合多个系统时，每个系统的第 0 片都活下来 ⇒ 限片等于「每系统一片」，不是「一片」。
- `?dbgAlpha=1` / `?dbgUv=1` 里的 `diffuseColor.a = 1.0` 会**直接废掉 maxParts 的 alpha 门控**，
  于是这些调试帧画的是**全部 quad 的并集**（`?maxParts=1&dbgAlpha=1&dbgNoAo=1` 出来的「白色星环」就是多个
  旋转方块的并集，不是单张 quad）。

⇒ **r85 前稿「单片 mask 积分 0.0899 vs 图集格 0.2140 ⇒ 0.422×、与 cover 比 2.37× 完全同比例」这条结论撤回**：
它是多片/多 draw 混合后的读数，不是单片读数。`?legacyAlphaUv` 以外那几个「0.422× 的证据」同样不能再用。

### 8.r85.3 受控单片 A/B：新工具 `tools/qa-layer-shot.mjs`

新增抓帧工具（CDP，solo 一个对象后按 batch 序号**只留一个 batch**，并支持 `--inst N` 把 instanceCount 截断）：

```
node tools/qa-layer-shot.mjs <url> <presetId> <soloIndex> <outDir> <timesJson> [size] --batch N [--inst 1]
                               [--list] [--cam ..] [--target ..] [--fov ..]
```

idx18 / `--batch 15` / t=0.8 / cam46 seed1234（同一套统计口径：`>10` 视为亮）：

| | cover | bboxW | bboxH | 亮区均值 | peak |
|---|---|---|---|---|---|
| 我方（只留 batch 15） | 0.0127 | 0.137 | 0.142 | **0.5022** | 249 |
| Unity 真值（solo idx18 第 4 帧） | 0.0189 | 0.153 | 0.158 | **0.2737** | 255 |

形态（`.qa-p28/cmp-r85-layer.jpg`，Unity / 我方 / 我方+mip）：

- Unity：**紧凑饱和白核 + 明显蓝色外环**；
- 我方：**更宽、更软、更灰**的白团，核不饱和，蓝环几乎没有。

⇒ 缺口不是「我方小 2.37×」，而是「**我方更大、更暗**」：面积只差 0.67×，而亮区均匀度高 1.8×。
这条把后续方向从「遮罩面积/强度」改判到「**核心饱和度与蓝环颜色链**」。

### 8.r85.4 「AO 缺 mip」在受控条件下**成立**（新证据）

`?dbgAoTex=1&dbgAoCell=18`（把遮罩采样钉到已知第 18 格 + 原始 uv0，绕开 `uvTile`）：

| 配置 | 亮区像素 | 形态 |
|---|---|---|
| 无 mip | 2 585 | 稀疏碎片、几乎只剩丝状边缘 |
| `?aoMips=1` | 13 797 | **完整实心烟团**，与图集第 18 格一致 |

机制：4096² 图集单格 819² 被压进 ~190px 的 quad（缩比 4.3×），`generateMipmaps=false` + `LinearFilter`
只做 4 邻域点采 ⇒ 严重走样。这坐实了 r84 §8.8 那个「派生 canvas 可能没吃到 mip」的猜测方向是对的
（**本轮 mips 确实生效了**），也解释了我方遮罩为什么是「高频斑驳」而 Unity 是平滑的。

### 8.r85.5 但合成路径上 `?aoMips=1` 逐项不变 ⇒ 不翻默认

`--batch 15` 单 batch、t=0.8：

| 配置 | cover | bboxW | 亮区均值 | peak |
|---|---|---|---|---|
| 默认 | 0.0127 | 0.138 | 0.5018 | 249 |
| `?aoMips=1` | 0.0127 | 0.137 | 0.5022 | 249 |

差异在千分之一量级、形态只从「斑驳」变「略糊」⇒ 按纪律（无收益不采纳）**默认仍关**，
`?aoMips=1` 只作诊断开关保留（与 r84 §8.9 的结论一致；区别是这回原因查清了：
不是 mip 没生效，而是这条路径上遮罩本来就不是走样的主导项 —— 多片叠加把走样平均掉了）。

### 8.r85.6 本轮新增的诊断面（全部默认关，产品路径逐字节不变）

| 开关 / 工具 | 作用 |
|---|---|
| `?dbgConst=<v>` | 片元输出常数色，标定输出变换（结论：恒等） |
| `?dbgAoTex=1` | 直接画出 `_AlphaOverride` 的原始采样 texel（不经 `uAlphaOv` / 侵蚀 / 混合） |
| `?dbgAoCell=<0-24>` | 把遮罩采样钉到指定格 + 原始 uv0，用来分离「采样」与「uvTile→格子映射」 |
| `?dbgTileIdx=1` | 把 `vUv` 反算成 5×5 图集格号画成灰度，读「这一片在采哪一格」 |
| `?aoMips=1` | 只给 `_AlphaOverride` 打开 mip 链（`LinearMipmapLinear`），A/B 用 |
| `?softOff=1` | 关软粒子淡出（本轮 A/B：0.0059/0.0117/0.0129 与基线逐项相同 ⇒ 零贡献） |
| `tools/qa-layer-shot.mjs` | 单对象 + 单 batch（+可选单实例）抓帧，本轮所有受控读数都出自它 |
| `.qa-p28/qa-batch-topo.mjs` | 数 solo 对象的 batch/系统/实例拓扑 |
| `.qa-p28/qa-ao-dump.mjs` | 把运行时 `uAlphaMap` 的真实像素导出（4096²、`flipY=true`、`mips=false`、`filter=Linear`） |
| `.qa-p28/qa-inst-uvtile.mjs` | 按 interleaved stride(14)/offset(7) 正确读逐实例 `uvTile`（t=0.8：18,17,…,0,24，全整数） |

### 8.r85.7 下一轮判据（只认形态）

1. 先在 `--batch 15` 的单层上量 **径向剖面 + 蓝占比**（r84 §8.1 的口径），确认「核不饱和、蓝环缺失」是
   `chRGB`（ramp / detail / `×(c1.x+1)`）还是 alpha 峰值造成：把 `?dbgAlpha=1` 的单层灰度剖面与 Unity 的
   亮度剖面并排，若我方峰值平台明显窄 ⇒ 是颜色链；若亮度剖面同形但色相偏白 ⇒ 是 ramp/蓝通道。
2. 任何颜色链改动都要在 `--batch 15` 单层上先看形态，再跑 30 帧全幅；**不得用 cover 单指标采纳**。
3. AO 定案前仍不得调 α 系数（沿用 r84 纪律）。

### 8.r85.8 颜色链真值（`.qa-p28/qa-color-chain.mjs`）：没有 ramp，颜色本身是蓝的

batch 15 材质实读：

- defines 里**没有 `UBERFX_RAMP`**，uniforms 里**没有任何 `uRamp*`** ⇒ 该层不走 `_USERAMP`，蓝环不可能来自 ramp。
- `uChannel=(1,1,1,0)`、`uAlphaCh=(1,1,1,1)`、`uAlpha=1`、`uDetailMul/uDetailAdd=(0,0,0,0)` ⇒ 颜色链上只剩
  `vColor × chRGB × (c1.x+1)` 三个乘子。
- 逐粒子 `color` = **(0.241, 0.280, 0.443)**（恒定），alpha 0.159→0.615 逐粒上升；主贴图 `RainbowMirrorNoise` 均值 ≈0.47。
  ⇒ 期望的「未饱和区」蓝占比 ≈ 0.443/(0.241+0.280+0.443) ≈ **0.46**。

径向剖面（10px 环，亮度质心为原点，单层 `--batch 15` vs Unity solo idx18 第 4 帧）：

| r(px) | 0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 |
|---|---|---|---|---|---|---|---|---|---|
| Unity 亮度 | 255 | 255 | 255 | 245 | 143 | 80 | 48 | 30 | 20 |
| 我方亮度 | 255 | 255 | 252 | 231 | 161 | 62 | 20 | 13 | 13 |
| Unity 蓝占比 | .33 | .33 | .34 | .42 | .53 | .58 | .58 | .58 | .56 |
| 我方蓝占比 | .36 | .36 | .36 | .36 | .35 | .35 | .37 | .40 | .39 |

⇒ 两条独立的差：
1. **外圈柔尾缺失**（r≥50 我方亮度只有 Unity 的 0.43–0.77×）—— 与 §8.4 的「薄丝结构在 4.3× 缩小 + 无 mip 下被
   点采丢掉」同源；
2. **蓝占比整段卡在 0.35–0.40，够不到粒子本色应给的 0.46，更够不到 Unity 的 0.58** —— 蓝不是被 ramp 抬上去的，
   而是我方这一段的像素没有被「本色 × 主贴图」正确染蓝（候选：主贴图 RGB 通道选择的去饱和 / 加法混合把中性项摊平）。

下一轮入口就这两条，且都有单层形态判据，不需要再动遮罩面积。

## 8.r86 顶点色色彩空间：查清了「蓝占比偏低」，但默认还不能翻

### 8.r86.1 输入侧先排除（逐实例实读，`.qa-p28/qa-inst-color.mjs`）

batch 15 / t=0.8 的 25 个实例，按 interleaved stride 14 逐字段读：

- `color` 20 片**全部** = (0.241, 0.280, 0.443)，alpha 0.159→0.615 逐粒上升；
- `custom1` = (8.03, 1.296~1.600)，与 Unity `[CUSTOM]` 真值 c0=(8.03,1.5258)…c7=(8.03,1.3201) 同量级；
- `offset` 全部 (0,0,−1.01)、`size` 2.506~4.485、`uvTile` 全整数。

⇒ 顶点色 / Custom1 / 位置 / 尺寸 / uvTile **五个输入都没错**，缺口只能在「怎么用」。

### 8.r86.2 关键发现：我方色相被摊平，Unity 的蓝 ≈ 顶点色 sRGB→linear

单层 `--batch 15` t=0.8，按亮度分桶统计 RGB（阈值 >10）：

| 桶 | 我方基线 | Unity 真值 |
|---|---|---|
| L0-31 | (16.5,16.7,19.8) B/R 1.15 | (9.0,12.1,28.8) B/R **3.20** |
| L32-63 | (44.2,45.3,48.7) | (23.3,33.7,77.6) B/R 3.33 |
| L64-95 | (75.5,78.6,83.0) | (43.9,62.0,125.0) |
| L224-255 | (219.5,237.0,250.9) | (243.9,253.9,255.0) |

顶点色原值 B/R = 1.84，(0.241,0.280,0.443)^2.2 → **3.53**；Unity 实测 3.20~3.33。

新增开关 `?linVertCol=1`（片元里 `diffuseColor.rgb = pow(rgb, 2.2)`，只解码顶点色）后，
我方整条台阶直接落到 Unity 上：

| 桶 | 我方 linVertCol | Unity |
|---|---|---|
| L0-31 | (11.4,13.7,29.4) | (9.0,12.1,28.8) |
| L32-63 | (26.5,34.2,82.1) | (23.3,33.7,77.6) |
| L64-95 | (40.3,54.9,150.5) | (43.9,62.0,125.0) |

整幅蓝占比 **0.355 → 0.601**（Unity 0.438，但 Unity 被顶部白核拉低；低亮度段两家都 ≈0.577）。
§8.r85.8 登记的「蓝占比够不到本色 0.46」这条由此**定性完成**：不是 ramp、不是主贴图（`RainbowMirrorNoise`
按亮度分桶 B/R 恒 0.97~1.07，中性），就是我方把 sRGB 顶点色当线性乘子用。

### 8.r86.3 但默认不能翻（回归硬数据）

全幅 holy_trail，t=0.2/0.8/1.6（cam46 seed1234，1024²），三门禁同口径：

| | meanLum | bright60 | cover | bboxW |
|---|---|---|---|---|
| Unity | .0241 / .0268 / .0287 | .0040 / .0071 / .0097 | .0211 / .0218 / .0277 | .162/.165/.187 |
| 默认 | .0243 / .0282 / .0298 | .0048 / .0100 / .0121 | .0221 / .0243 / .0302 | .167/.175/.196 |
| +linVertCol | .0215 / .0229 / .0237 | .0000 / .0039 / .0073 | .0167 / .0206 / .0263 | .144/.163/.185 |

默认在三项上都贴着 Unity，开了反而整体掉 10~25%、bright60 首帧归零 ⇒ **翻默认必然造成全库回归**，
因此 `?linVertCol=1` 只作 A/B 归因开关保留。这一层与全幅的矛盾本身就是结论：
idx18 单层的色相要线性化，而全幅亮度靠的是「多片叠加 + 现有乘子」的整体平衡，两者不能同时用同一个参数满足。

### 8.r86.4 顺手证伪：One 因子叠加（`?blendOne=1`）

`[MATPROP]` 记 `_SrcBlend=1 / _DstBlend=10`，而预设 JSON 里这一层是 (5,10)。强行按真
(One, OneMinusSrcAlpha) 混合后：单层平均亮度 (122,130,139) → **(253,255,255)**，几乎全白；
叠上 linVertCol 也有 (189,209,246)，仍远高于 Unity (53,62,90)。⇒ Unity 片元输出必然是**预乘后**的颜色，
现有 `(1,10) → NormalBlending` 映射与之等价，**这条路否决**，不改默认。

### 8.r86.5 残余缺口重新定量：不是色相，是**外延面积**

linVertCol 之后，最暗桶的**颜色**已与 Unity 几乎逐通道相同（(11.4,13.7,29.4) vs (9.0,12.1,28.8)），
但像素数差 4 倍：

| | L0-31 | L32-63 | 总覆盖 |
|---|---|---|---|
| 我方(+lin) | 3 711 px | 2 774 px | 12 679 px |
| Unity | **14 805 px** | 4 351 px | **26 776 px** |

`?aoMips=1` 在合成路径仍然零贡献（3 719 vs 3 711，第三次复现同一结论）⇒ 外延缺口**不是 mip 走样**。
下一轮入口：单片遮罩的**归一化半径**（把 `?dbgAoCell=18&dbgAoTex` 的烟团半径按 quad 边长归一，
与 Unity 单片覆盖比），判断是遮罩映射缩放（ST/裁切）还是粒子尺寸本身。

### 8.r86.6 改动与门禁

- `tile_fragment.glsl.ts`：新增 `UBERFX_LINVERTCOL` 块（只动 rgb，`?linVertCol=1` 才生效）。
- `SpriteBatch.ts`：`?linVertCol=1` → define 注入。
- `quarksBridge.ts`：`?blendOne=1`（把 (1,10)/(5,10) 强制成真 One 因子）保留为归因开关，
  并把原先「(1,10) 与 (5,10) 数学等价」的注释改成本轮实测结论（One 过曝 4~5× ⇒ 不可用）。
- 新增脚本：`.qa-p28/qa-inst-color.mjs`（逐实例全字段）、`.qa-p28/qa-blend-check.mjs`（运行时 blending / blendSrc / blendDst / outputColorSpace）。
- 门禁：`vue-tsc` 0；`qa-trace` rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0；`vite build` ✓ 46.04s
  `index-BJEgPEJa.js` 1,513.09 kB（gzip 423.02 kB）。
- 坑复现：GLSL 模板字符串注释里写反引号会断成 TS1005（本轮又踩一次，已清理）。

## 8.r87 真单片隔离成功 → 拿到 Unity 逐粒子真值 → **r86.4 的混合结论被推翻**

r86 收尾时留了三件事：① 单片遮罩的归一化半径没测（`--inst 1` 隔离不了）；② 「蓝占比偏低」已结案
但残余「纯外延面积」没有入口；③ `(1,10) → NormalBlending` 是「实测等价」。本轮三件全部推进，
其中第 ③ 件的结论被推翻。

### 8.r87.1 新手段：按 alpha 做真单片隔离（`?alphaGate=<f>`）

idx18 t=0.8 的 19~20 片 alpha 在 0.159~0.615 上单调铺开，所以在 `tile_fragment` 最前面
（`diffuseColor` 刚由 `vColor` 初始化、任何 debug 分支都还没改写它）加一句
`if ( diffuseColor.a < uAlphaGate ) discard;`，就能**只留 alpha 最大的那一片**。
这与 r85 的两条失败路径不同：`?maxParts` 是按系统内 index 清零、`--inst 1` 挡不住同一 batch 的多次 draw，
而这条闸门作用在逐片段的顶点色 alpha 上，且 `?dbgAlpha/?dbgUv` 把 `diffuseColor.a` 写 1 也不会废掉它。

验证（`?alphaGate=0.61&dbgUv=1`，单 batch 15）：整帧只剩 11 208 px、一个连通块、bbox `500..628 × 421..539`，
不再是 r85 那种「多次 draw 并集」。**这是本项目第一次真正拿到单片。**

### 8.r87.2 单片遮罩几何量（§8.r86.5 的入口，已测）

同一片、`?alphaGate=0.61&dbgAoTex=1&dbgAoCell=18`，径向（按 bbox 半对角归一）：

| r | 0.0 | 0.2 | 0.4 | 0.6 | 0.8 | 1.0 |
|---|---|---|---|---|---|---|
| 无 mip（px 8 158） | 253 | 233 | 187 | 124 | 60 | 23 |
| +aoMips（px 8 197） | 253 | 232 | 191 | 127 | 64 | 23 |

- 遮罩在片上**不填满**：bbox 117×110 px，quad 边长 = 3.765×35 = 131.8 px ⇒ 覆盖约 **0.80**。
- **`?aoMips=1` 第四次零贡献**，而且这次是在真单片尺度上量的（8 158 vs 8 197，剖面逐环相同）。
  r85 那次「mip 让 2 585 px 碎片变成 13 797 px 实心烟团」因此定性为**多片叠加的假象**，mip 这件事彻底结案。

### 8.r87.3 Unity 逐粒子真值（QuadProbe 新增 `GetCurrentColor`）

给 `QuadProbe.cs` 的 `[PARTS]` 补 `p.GetCurrentColor(ps)` 后重跑（`-vfxOnly Holy_Trail -vfxSoloIndex 18 -vfxTime 0.8`）：

- **n = 19**（我方画 20，差一片，登记）。
- 颜色 c 恒定 = **(61,72,113)** = (0.239,0.282,0.443)，与我方实例缓冲 (0.241,0.280,0.443) 逐项一致。
- alpha = 42,49,56,63,…,153,**每片 +7 单调**，即 0.165→0.600，与我方 0.159→0.615 一致
  ⇒ **逐粒子 alpha 分布没有错**（这直接否决了 8.r87.5 里试的 alphaPow 方向）。
- size 2.631~4.491，全部 w=(0,0,-1.01)。
- `[QUAD]` 给 **quadEdge=(4.491,4.491)** = 最大 size ⇒ **贴片边长 1:1 等于 size**，r83 把
  `SPRITE_SIZE_CAL` 定到 1.0 是对的。

### 8.r87.4 **推翻 §8.r86.4**：Unity 用的是 One 因子 + 非预乘色，不是预乘色

Unity 单层画面中心 (255,255,255)（r ≤ 0.2 一直是 255），而它的源色是 (61,72,113)。
**NormalBlending（无论是否预乘）的输出上限就是源色** —— 113 永远叠不出 255。
所以 `_SrcBlend=1` 是货真价实的 One，且片元输出的是**未预乘**的直色，逐片累加把中心顶到削顶白。

我方 `?blendOne=1&linVertCol=1` 的剖面证实方向对、幅度不对：

| r | 0.0 | 0.2 | 0.3 | 0.5 | 0.6 | 0.7 |
|---|---|---|---|---|---|---|
| Unity | (255,255,255) | (235,250,255) | (103,130,201) | (14,20,48) | (8,11,26) | (7,8,18) |
| 我方 ONE+lin | (110,167,255) | (238,252,255) | (255,255,255) | (204,235,255) | (84,113,224) | (66,84,195) |

中心同样削顶成白 ✓，但 r=0.5~0.7 的尾巴我方亮 10~25 倍 ⇒ **不是混合模式单独的问题，是每片的遮罩在 rim 上贡献过多**。
r86 当时看到「ONE+lin 平均 (189,209,246) 远高于 Unity (53,62,90)」就否决了 One，**那个否决是错的**：
它把「混合模式选错」和「遮罩太胖」两个因子混成了一个。

### 8.r87.5 两条被证伪的「一眼像」修法

**① 统一放大粒子尺寸（`?spriteSizeCal=1.26/1.35`）**：单层上几乎完美 ——
1.35 时 px 23 136（Unity 26 776）、R 133（131）、总能量 65×23 136 ≈ 1.50 M（1.43 M）。
但全幅立刻崩：cover `.0384/.0400/.0505`（Unity `.0211/.0218/.0277`）、bright60 涨到 2.2 倍、
bboxW `.220/.223/.251`（Unity `.162/.165/.187`）。⇒ 外延缺口**不是尺寸标定错**，1.35 退回。
**② 压逐粒子 alpha 曲线（`?alphaPow=1.5/2.5/4`）**：只有把整幅变暗变小（核心 221→199→119），
从不产生白核 ⇒ 否决。且 8.r87.3 已证明逐粒子 alpha 本身是对的。

### 8.r87.6 新的残余目标：遮罩剖面比源格「胖 1.35 倍」

把同一格（cell 18）的**原始像素**按同样口径归一：

| r | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 |
|---|---|---|---|---|---|
| 源格 cell18 | 215 | 170 | 101 | 50 | 35 |
| 我方单片渲染 | 228 | 187 | 155 | 124 | 93 |

我方渲染出的遮罩在 0.4~0.8 段系统性偏亮，等于源格剖面被**沿半径拉宽约 1.35 倍**
（我方 0.5 的值 ≈ 源 0.43 的值）。采样链里唯一还没排除的是：`vUv` 是 tileTransform 裁过的 uv，
若裁切范围是「格内子区域」而不是整格，遮罩就会被放大 1/0.74。下一轮从
`tileTransform` 的 scale/offset 与 819.2 px 格宽的对应关系查起（含 `UBERFX_AOST` 的 ST=1.2/0.8 是否该生效）。

### 8.r87.7 改动与门禁

- `tile_fragment.glsl.ts`：新增 `UBERFX_ALPHA_GATE`（闸门，在 `diffuseColor = vColor` 之后、所有 debug 分支之前）
  与 `UBERFX_ALPHA_POW`（只改 alpha 形状）。
- `uberfx_pars_fragment.glsl.ts`：对应声明 `uAlphaGate` / `uAlphaPow`。
- `SpriteBatch.ts`：`?alphaGate=<f>` / `?alphaPow=<p>` 的 define+uniform 注入。
- `QuadProbe.cs`（Unity 工程，不进本仓库）：`[PARTS]` 增加逐粒子 `GetCurrentColor`。
- 三个新开关默认都不定义，产品路径零变化。
- 坑（复现）：GLSL 模板字符串注释里写反引号会断成 TS1005（本轮**又踩一次**，报的是
  `Expected ":" but found "inst"`，因为注释里的 `` --inst `` 被当成了运算符）；
  另：页面报错时 `qa-layer-shot` 会存下浏览器截图（1202×1126 灰底，非 1024²），
  所以抓帧后必须先看尺寸再信读数。

### 8.r87.8 补测：1.35 倍不是「格选错」

把全部 25 格都按同一口径归一后，任何一格的剖面在 r=0.5/0.6/0.7 都落在 100~134 / 49~93 / 25~41 区间，
而我方单片渲染是 **155 / 124 / 93** —— 比**每一格**都胖。所以 8.r87.6 的偏差不是「dbgAoCell 指错了格」，
也不是 uvTile→格映射错，而是采样链本身：quad 131.8 px 对应 819 px 的格 ⇒ 6.2× 缩小 + `LinearFilter` 无 mip，
以及 `vUv` 是否真的把 uv 0..1 满铺到整格（下一轮用 `?alphaGate=0.61&dbgAoCell=18` 关掉 `UBERFX_AOST`
与打开 ST=1.2/0.8 各抓一帧，看剖面往哪边移动，即可判定是「放大」还是「裁掉外圈」）。

## 8.r88 分阶段颜色探针 → 找到「白盘」的真正来源：`×(Custom1.x+1)` = ×9.03

r87 把「单片遮罩太胖」当成了残余目标。本轮先证伪它，再用新探针一击命中真正的病灶。

### 8.r88.1 撤回 r87.6/r87.8：遮罩**能量是对的**

用与旋转无关的口径（遮罩值总和 ÷ quad 面积）量单片：

- 我方 `?alphaGate=0.60&alphaGateHi=0.62&dbgAoTex&dbgAoCell=18`：sumR = 1 000 912，quad 边长 131.8 px
  ⇒ 每片遮罩均值 **0.2260**。
- 源格（4096² 图集 25 格）：每格 meanR **0.214~0.225**，25 格均值 0.2219。

⇒ **比值 1.03，遮罩能量完全正确。** r87.6/r87.8 里「剖面胖 1.35 倍」是**按 bbox 半对角归一**
带来的假象（阈值不同 → bbox 不同 → 归一化半径被压缩），不是遮罩真的更胖。**这条撤回。**

### 8.r88.2 顺手确认的两条运行时事实

- `?alphaGate=0.60&alphaGateHi=0.62&dbgConst=0.2` → 整片恒 **51**（= 0.2×255）⇒ 输出变换仍是**恒等**，第三次独立确认。
- 批次 15 的材质：`blendSrc=204(SrcAlpha) / blendDst=205(OneMinusSrcAlpha) / premul=false / blending=1`
  ⇒ 我方是货真价实的 **NormalBlending**，不透明上限就是片元色。

### 8.r88.3 新探针 `?dbgStage=<n>`：把颜色链逐级画出来

不再靠成片反推。段位：0=vColor 1=×chRGB 2=×(Custom1.x+1) 3=texelColor 4=chRGB 5=chA 6=Custom1.x/10。
单窗口闸门（`alphaGate=0.60&alphaGateHi=0.62`）下逐级读数：

| 段 | 读数（max / p50 / mean） |
|---|---|
| vColor | (61,71,113) / (61,71,113) / (57,66,105) |
| ×chRGB | (56,60,75) / (33,35,49) / (29,34,54) |
| ×(Custom1.x+1) | **(255,255,255) / (236,255,255) / (225,233,236)** |
| texel | (231,214,170) / (171,119,76) / (119,119,121) |
| chA | (255,255,255) / (1,1,1) / (53,53,53) |
| Custom1.x/10 | 205（⇒ **Custom1.x = 8.03**，GPU 侧确认） |

**结论一句话：`vColor` 完全正确（与 Unity `[CUSTOM]` (61,72,113) 一模一样），是 `diffuseColor.rgb *= ( vCustom1.x + 1.0 )`
这行 ×9.03 把整片顶成纯白**——p50 直接 (236,255,255)，颜色信息在片元里就被削掉了。
这一条同时解释了 r85「我方更大更暗」和 r86「蓝占比够不到本色」：**片元里已经没有蓝了**，怎么调混合模式都补不回来。

### 8.r88.4 `?noC1Gain=1` 的三种组合（客观指标，同机位 1024²）

| | meanLum | bright60 | cover | maskMean | peak | bboxW |
|---|---|---|---|---|---|---|
| Unity 单层 | .0267 | .0000 | .0152 | .383 | 1.000 | .142 |
| 默认（含 ×9.03） | .0270 | .0090 | .0117 | **.573** | .981 | .134 |
| `noC1Gain` | .0212 | .0000 | .0086 | .102 | .163 | .111 |
| `noC1Gain+blendOne` | .0438 | .0297 | .0362 | .665 | 1.000 | **.238** |

- 默认：meanLum 几乎完美，但 maskMean 高 1.5×、bright60 偏高 ⇒ **平白盘**（这就是 Unity 没有的形态）。
- 去掉增益：没有白核（peak .163）、整体过暗。
- 去掉增益 + One 叠加：白核回来了（peak 1.0），颜色族也对上（r=0.7 处 (42,45,65) vs Unity 尾部 (8,11,26) 量级），
  但外延 **.238 vs .142（1.7×）**、meanLum 1.6×。

⇒ **Unity 不是「纯 ×9.03 + Normal」，也不是「无增益 + One」**。两端的形态差说明还缺一层：
增益很可能不是无条件乘在 rgb 上（更可能乘在 alpha 或被 clamp/曲线化），这样才不会把颜色削平。
下一轮入口：查 UBERFX HLSL 里 uv0.z 那一行的**上下文条件**（是否在某个 define / 某个 picker 分支里），
以及它作用的对象是 rgb 还是 alpha。

### 8.r88.5 改动与门禁

- `tile_fragment.glsl.ts`：`UBERFX_ALPHA_GATE` 加**上界** `uAlphaGateHi`；新增
  `UBERFX_DEBUG_STAGE`（0~6 段探针）、`UBERFX_NOC1GAIN`（跳 ×(Custom1.x+1) 的归因开关）。
- `uberfx_pars_fragment.glsl.ts` / `SpriteBatch.ts`：对应 uniform 与 `?alphaGateHi` / `?dbgStage` / `?noC1Gain` 注入。
- 默认产品路径逐字节不变：同机位默认单层仍是 meanLum .0270 / cover .0117 / bboxW .134（与 r87 完全一致）。
- 门禁：`vue-tsc` 0；`qa-trace` rows 1905 / diffs 0；`vite build` ✓ 50.77s `index-4FNHea4C.js` 1,516.57 kB。
- 坑（**三次复现**）：GLSL 模板字符串注释里写反引号 → `TS1005: ';' expected`。本轮又在注释里写了
  ``lo <= a <= hi`` 的反引号版本，`vue-tsc` 立刻红。

## 8.r89 双背景解方程 + 相机手性：把「白盘」和「质心偏 102 px」同时打掉

### 8.r89.1 先证伪上一轮的猜测：Unity 的 uv0.z 就是 8.039

r88 末尾写了「增益可能不该无条件乘在 rgb 上」。本轮直接用 Unity 自己的调试材质
（`Assets/Debug/UvProbe.shader`，数值走 A 通道避开 linear→sRGB 弯折）读真值：

```
Tuanjie.exe -batchmode -quit -projectPath D:\unity-editor\projects\VFXRef ^
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly Holy_Trail -vfxSoloIndex 18 -vfxTime 0.8 ^
  -vfxCam "9.0909,5.4545,32.8277" -vfxTarget "0,0,4.04" -vfxFov 46 -vfxRes 1024 ^
  -vfxUvProbe 1 -vfxUvCh 1 -vfxUvScale 0.1 -vfxOut .qa-p28\r89-uvz -logFile $env:TEMP\r89\uvz.log
```

`_ProbeCh=1` 是 uv0.z，`_ProbeScale=0.1` ⇒ A/25.5 即原值。整片恒 **A=205 ⇒ uv0.z = 8.039**，
与我方 custom1.x = 8.03 一致。**×9.03 是 Unity 真在做的事，我方这条乘子不是 bug。**
（注意 `_vfxUvScale` 必须 < 1/9，默认 0.25 会把 8.03 截成 255 读不出来。）

### 8.r89.2 双背景解方程：直接量出逐像素 src 与 alpha

Normal/One 合成都满足 `out = src + bg·(1−a)` 的线性形式，于是同一层渲两遍
（黑底 / 白底）就能反解。为此加了两个开关：Unity 侧 `-vfxBg "r,g,b"`，我方 `?bg=RRGGBB`。

判据先验：若混合是 `_SrcBlend=One`，则 `out0` 就是 src 本身（不再乘 a）；
若按 Normal 解读则会出现 src>1 的像素。实测 **ONE 解释下 src>1 的像素 0 个、NORMAL 解释下 370 个**
⇒ Unity 是 One + 非预乘，`out0` 直接读作 src。

径向剖面（黑底帧，t=0.8，距亮度质心 r px；Unity idx18 solo vs 我方 batch15）：

| r | Unity a | Unity src (R,G,B) | 我方 a | 我方 src (R,G,B) |
|---|---|---|---|---|
| 0 | 1.004 | 0.740, 0.951, 1.000 | 0.999 | 0.712, 0.865, 0.998 |
| 20 | 0.982 | 0.705, 0.915, 0.978 | 0.984 | 0.720, 0.859, 0.980 |
| 40 | 0.449 | 0.280, 0.377, 0.415 | 0.586 | 0.424, 0.490, 0.559 |
| 60 | 0.013 | 0.004, 0.005, 0.006 | 0.032 | 0.023, 0.025, 0.026 |

**核心 src 双方都 ≈(0.72,0.87,1.00)，不是纯白** —— 颜色链在片元里是对的。
r88 的「平白盘」是**比较口径**造成的错觉（镜像 + 两边背景色不同），不是颜色链错。

### 8.r89.3 横向质心 102 px 的真因：相机手性没镜像（r82 起的悬案结案）

`QuadProbe` 的 `[PARTS]` 显示 Unity 的 19 片**全部重合在 (0,0,-1.01)**；我方实例流的
`off` 也是 19~20 片全 `(0,0,-1.01)`。几何一致、机位参数一致，但：

- Unity 投影到 x = **458.0**，y = 481.6
- 我方投影到 x = **562.0**，y = 481.6

Y 一致、X 镜像 ⇒ Unity 是左手系，同一组 `(x,y,z)` 在 three.js 里渲出来是水平镜像的。
验证：把 cam x 取反（`--cam "-9.0909,..."`）⇒ 我方质心 **458.2 / 481.6**，与 Unity 差 0.2 px。
全幅也一致：t=1.6 我方 525.4 vs Unity 496.4，镜像预测 498.6。

修法：`tools/qa-layer-shot.mjs` 与 `tools/qa-solo-grid.mjs` 对 `--cam/--target` 的 x 取反
（`--camNoMirror` 可复现旧口径）。**这意味着 r82–r88 的所有单层/全幅 A/B 都是镜像着比的**；
cover / meanLum / peak 这类镜像不变指标不受影响，但凡涉及左右不对称或质心的结论都要按镜像重读。

### 8.r89.4 修正镜像后的同口径指标（都换黑底，Unity solo 帧04 vs 我方 batch15）

| | meanLum | bright60 | cover | maskMean | peak | bboxW | bboxH |
|---|---|---|---|---|---|---|---|
| Unity | .0056 | .0070 | .0091 | .6055 | 1.000 | .116 | .113 |
| 我方 | .0067 | .0088 | .0111 | .5933 | .977 | .131 | .128 |

差距缩到 **cover 1.22× / bbox 1.13× / meanLum 1.20×**，maskMean 反而略低（.593 vs .606）。
残余是三件事，按代价排序：① 中半径 alpha 偏高（r=40 处 .586 vs .449，+30%）；
② G 通道偏低 9%（.865 vs .951）；③ 我方 20 片 vs Unity 19 片（多一片，未查）。

### 8.r89.5 门禁与环境坑

- 门禁：`vue-tsc` 0；`qa-trace` rows 1905 / diffs 0；`vite build` ✓ 48.41s `index-DifEGEam.js` 1,516.66 kB。
- Tuanjie 批渲跑完**不退出**，会留进程占 `Temp\TuanjieLockfile`，下一次批渲直接
  「another Tuanjie instance is running」静默退出（exit 0、0 字节 log）。流程必须是：
  跑 → 轮询产物 → `Stop-Process` → 删 lockfile。
- `BatchRenderVFX.cs` 加 `-vfxBg` 时忘了 `using System.Globalization;`，报 `CS0103`（`NumberStyles/CultureInfo`）。

## 8.r90 sizeOL 是三次 Hermite：把「尺寸系统性偏大」打掉

### 8.r90.1 逐粒子真值：我方右尾 6.08，Unity 最大 4.491

给 `QuadProbe.cs` 加两处读数：`[PARTS]` 逐粒子补 `st=`（startSize）/`sl=`（startLifetime）/`rl=`（remainingLifetime）；
新增 `[SIZEOL]` 段直接让 Unity 自己 `Evaluate` 21 点。idx18 t=0.8 的结果：

- Unity 19 片，`st` = 4.979…6.451（区间 [4,7]，与 size.mode=3 TwoConstants 一致），`sl` 全 1，
  `rl` = 0.24…0.96 步长 0.04 ⇒ 年龄集合 0.04…0.76。
- Unity sizeOL 21 点：`0.5795,0.5802,0.5823,0.586,0.5913,0.5984,0.6074,0.6184,0.6315,0.647,0.6648,` `0.6851,0.708,0.7337,0.7622,0.7937,0.8283,0.8661,0.9072,0.9518,1`。

关键一击：这两个键是 `(0, 0.579544, outT=0)` 与 `(1, 1, inT=1)`，按三次 Hermite 展开
\[ v(t) = 0.159\,t^{3} + 0.2615\,t^{2} + 0.5795 \]
在 t=0.5 给 0.6648、t=0.75 给 0.7937，与 Unity 21 点逐点相同（含 t=0.76 处的 0.800）。
即 **Unity 曲线就是这两个键的 Hermite，切线一直都在 dump 里，是我方丢掉了。**

### 8.r90.2 根因：loader 把曲线压成折线

`quarksBridge.ts` 的 sizeOL 映射只取 `(t, v)`，`CurveFn` 段内线性插值 ⇒ t=0.75 给 0.8949（真值 0.7937，+12.7%），
t=0.8 给 0.916（真值 0.844）。尺寸越大越靠右尾，所以表现为「整体偏大 + 最右一片拖到 6.08」。

### 8.r90.3 修法（一处改动 + 一个回退开关）

- `CurveFn` 的点类型扩成 `{t, v, inT?, outT?}`；段两端切线都有限时走三次 Hermite
  （`h00/h10/h01/h11`，`dx = b.t − a.t` 缩放回时间域，左端用 `a.outT`、右端用 `b.inT`），否则保持线性。
  派生曲线（`sizeCurve.points`、gradient stops 等）不带切线 ⇒ 行为逐字节不变。
- sizeOL 映射把 `k[2]/k[3]` 带进来，并随 `mult` 同比例缩放切线。
- 回退开关 `?legacyLinearCurve=1` 退回线性；实测回退后 instance 均值 4.200 / 最大 5.587，开关有效。

### 8.r90.4 结果（同黑底、同机位、镜像后口径）

| | meanLum | bright60 | cover | maskMean | peak | bboxW | bboxH |
|---|---|---|---|---|---|---|---|
| Unity | .0056 | .0070 | .0091 | .6055 | 1.000 | .116 | .113 |
| 我方 r89（线性） | .0067 | .0088 | .0111 | .5933 | .977 | .131 | .128 |
| 我方 r90（Hermite） | .0051 | .0067 | .0083 | .6062 | .975 | .111 | .109 |

逐实例：mean size 4.200 → 3.764（Unity 3.423），max 5.587 → 5.394（Unity 4.491）。
面积从 **1.22× 偏大翻到 0.91× 略小**，bbox 1.13×→0.96×，maskMean 回到 1.000。
说明 r89 记录的那 20% 面积差里，Hermite 是主要来源，不是遮罩、不是 mip（mip 已在 r87 结案四次零贡献）。

### 8.r90.5 残余收敛成两条（都不在本轮修）

1. **我方 20 片 vs Unity 19 片**：Unity 年龄集合是 0.04…0.76，我方是 0.04…0.80，
   即我方在 t=0 多生一片。Unity 的发射相位是「第一个 interval 结束后才生第一片」。
   动 emitter 会影响全部特效，必须单独立 ID、拿多特效 A/B 再改，本轮不碰。
2. **mean size 1.100**：曲线已与 Unity 逐点相同（21 点全等），差的不是曲线。
   `st` 是 [4,7] 上的均匀分布（理论均值 5.5），Unity 这 19 个实测均值 5.255；
   以 ol 均值 0.665（Unity，年龄 0.04…0.76）/ 0.671（我方，0.04…0.80）反算，双方自洽 ⇒ 采样差，不造系数补。

### 8.r90.6 门禁

`vue-tsc` 0；`qa-trace` rows 1905 / diffs 0；`vite build` ✓ 52.60s `index-C9kkQz9g.js` 1,517.09 kB（gzip 424.52 kB）。

## 8.r91 发射进位口径：Unity 是 floor，quarks 是 ceil

### 8.r91.1 先把最平凡的解释排掉：Unity 没有 startDelay

新探针 `[MAIN]`（`QuadProbe.cs`）：`duration=2 loop=True prewarm=False simSpeed=1 sdMode=Constant sd=0 sdMin=0 sdMax=0 rateMode=Constant rate=25`。
⇒ 不存在「起始延迟」这个解释，差异只能来自发射累加的进位口径。

### 8.r91.2 粒子数实测：Unity 的出生时刻落在 1/rate 的整数倍上

| t | 0.04 | 0.2 | 0.6 | 0.8 | 1.0 |
|---|---|---|---|---|---|
| Unity | 1 | 4 | 14 | 19 | 24 |
| 我方 r90（ceil） | 1 | 5 | 15 | 20 | 25 |
| 我方 r91（floor） | 0 | **4** | **14** | **19** | **24** |

t=0.82 是决定性的一刀：Unity 20 片、年龄 0.02…0.78 ⇒ 最老一片出生于 **0.04**（不是 0），
且 `st` 列表与 t=0.8 完全相同 ⇒ 不是边界采样抖动，是相位整整晚一个间隔。
先用 `?subSteps=4`（1/120 重放）排除「量化」解释：粒子数仍是 5/15/20/25 ⇒ 与步长无关。

### 8.r91.3 根因与修法

`ParticleSystem.emit()` 里 `Math.ceil(emissionState.waitEmiting)`：累加值一过 0 就在第一个 tick 生一片。
Unity 是「累加到 1 才生」（等价 floor）。改成 floor，新增 `emitUseCeil` 字段由 bridge 按
`?legacyEmitCeil=1` 置位；同时把 `?subSteps=<1..8>` 的重放细分保留为实验开关（默认 1 = 1/30）。

### 8.r91.4 A/B：全幅 t=1.6（1024²，同机位同 seed）

| | meanLum | bright60 | cover | maskMean | bboxW |
|---|---|---|---|---|---|
| Unity 真值 | .0287 | .0097 | .0277 | .3167 | .187 |
| 我方 r88 口径（legacy×2） | .0298 | .0121 | .0302 | .3276 | .196 |
| 我方 r90+r91 | .0283 | .0106 | .0302 | .2780 | .196 |

meanLum / bright60 都更靠 Unity，cover 不变，**maskMean 从 .328 掉到 .278（离真值更远）**，如实登记。
单层 idx18 t=0.8 同步变化：cover .0083→.0080、maskMean .6062→.5739（Unity .0091 / .6055），
即单层从「略小」进一步偏小 12%。这是「少一片」的直接代价，但片数已与 Unity 逐点一致，不能再靠多生一片凑面积。

### 8.r91.5 残余

单层径向剖面（黑底，r=30/40/50/60/80）：Unity 峰值 245/143/80/48/20，我方 231/161/62/20/13，
且 Unity 一直延伸到 r≈100 而我方 85 就断 ⇒ **外圈衰减过陡**，不是尺寸问题（尺寸已对齐 Hermite）。
这条与 r89 记的「中半径 alpha 偏高」方向相反：r=40 我方高 13%，r≥60 我方低 3~4 倍。
说明问题在遮罩/软边的形状而不是整体增益。

### 8.r91.6 门禁

`vue-tsc` 0；`qa-trace` rows 1905 / diffs 0；`vite build` 见提交说明。

## 8.r92 外圈衰减过陡：先排掉缺口 41（mip/2048），再定位到「边缘亮度」

### 8.r92.1 缺口 41 与形态无关（CPU 实测，不用跑引擎）

从 4096 图集取第 18 格，分别按「原始 4096」与「2048 + mip3（BOX 下采样再双线性放大）」算径向平均 alpha：

```
4096     1.000 0.999 0.991 0.982 0.962 0.918 0.855 0.759 0.664 0.572 0.447 0.318 0.206 0.132 0.078 0.042 0.016 0.004
2048+mip 1.000 0.998 0.992 0.982 0.961 0.918 0.853 0.759 0.664 0.572 0.449 0.321 0.208 0.133 0.079 0.043 0.017 0.004
```

逐桶差 ≤ 0.002 ⇒ **mip/2048 不改变遮罩的径向尾部**，r87 的「四次零贡献」不是偶然。
缺口 41 可以定性为「与形态无关（只影响远处闪烁/带宽）」，不再当作外圈问题的候选。

### 8.r92.2 运行时遮罩本身是完整的

`?dbgAoTex=1&dbgAoCell=18` 单帧（1024²，同机位）：可见块 bbox `402..521 × 422..546`（119×124 px），
该 quad 边长 131.8 px ⇒ 遮罩内容占 quad 的 **0.90**，径向曲线与 CPU 的格子曲线同形状。
⇒ 采样链没问题（与 r84「采样错还是乘法错」的结论一致）。

### 8.r92.3 我方 t=0.2 的可见范围只有 quad 的 63%

我方 t=0.2（4 片，实例 size 3.454/2.517/…，quad 边长 121 px）：`cover .0039 / bboxW .074`（76 px，占 quad 0.63）。
r89 存的 Unity 黑底 solo 第 00 帧：`cover .0082 / bboxW .115`（118 px）。
若 Unity 的 quad 与 r90 测到的尺寸同源（≈121 px），则它几乎填满 quad（0.98），我方只到 0.63。

结合 8.r92.1/8.r92.2：遮罩和控制尺寸都不是原因 ⇒ 差异在**边缘亮度**
（`a = vColor.a × aoTex`，rim 处 aoTex≈0.05 × vColor.a≈0.15 ⇒ 0.0075，落到底噪以下）。

### 8.r92.4 本轮不下结论的地方（登记为待查）

- `r89-bg0` 那 10 帧的「帧号 → 时间」映射没有留档，第 00 帧是不是 t=0.2 未验证 ⇒ 上面 0.98 的推断有前提。
- 下一轮第一件事：用 `BatchRenderVFX -vfxTimes` 重新生成 **已知时间** 的黑底 solo 序列（0.2/0.4/0.6/0.8），
  再重做 bbox/径向比对，避免再用未标定的帧号。

## 8.r93 自纠：`radial.py` 是硬编码两图的，r91/r92 的「外圈」读数作废并重测

### 8.r93.1 缺陷

`.qa-p28\radial.py` 末尾把两条路径写死（`docs\unity-ref\...\holy_trail_04.png` 与 `.qa-p28\L15-base\holy_trail_00.png`），
**完全忽略 argv**。所以 r91.5 与 r92 里所有「Unity 245/143/80/48/20 vs 我方 231/161/62/20/13」的读数，
其实是同一对旧图（默认背景、旧口径）反复比出来的，与实际渲染无关。

### 8.r93.2 重测（`.qa-p29\radial2.py`，接受两图 + 质心加权，口径同 r89）

同一对帧都是黑底、同机位、1024²：

t=0.8（Unity solo 帧03 vs 我方 `r91-floor`）质心 459.0/484.5 vs 459.0/481.9（差 2.6 px）：

| r | 0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 |
|---|---|---|---|---|---|---|---|---|
| Unity | 255 | 254 | 240 | 150 | 67 | 26 | 14 | 12 |
| 我方 | 255 | 249 | 242 | 192 | 74 | 20 | 15 | — |

⇒ **t=0.8 的径向其实很贴**：中段（r=30/40）我方偏高 28%/10%，尾部 r≥60 齐平，只差最后一环（r=70 的 12）。
r91 里「外圈衰减过陡、Unity 延伸到 r≈100」的说法**不成立**，撤回。

t=0.2（Unity solo 帧00 vs 我方 `r92-t02`）：

| r | 0 | 10 | 20 | 30 | 40 | 50 |
|---|---|---|---|---|---|---|
| Unity | 232 | 222 | 171 | 85 | 39 | 18 |
| 我方 | 230 | 212 | 127 | 39 | 13 | — |

⇒ 真正偏窄的是**年轻粒子**这一段（4 片、age 0.04~0.16）：我方在 r=30 只有 Unity 的 46%。

### 8.r93.3 现在的矛盾点（下一轮入口）

t=0.2 实例数据：我方 size 3.192/3.897/3.457/3.520（quad 112~137 px），可见 bbox 仅 76 px ⇒ 占 quad **0.60**；
Unity size 2.922/3.206/2.805/3.576（quad 98~125 px），bbox 100 px ⇒ 占 quad **0.80**。
两边 `vColor.a` 也接近（我方 151/157/105/51，Unity 146/153/126/62），遮罩格子同一张。
⇒ 我方 quad 更大、亮度相近，**画面反而更小**，只能说明「遮罩在 quad 里的相对尺寸」比 Unity 小，
或我方在年轻粒子这一段额外吃了一次衰减。t=0.8 因为我方 quad 大 1.2× 恰好把这个比值补回来，所以那里看着是对的。
下一轮：拿 t=0.2 单帧做 `?dbgAoTex` 与 `?alphaGate` 分离，确认「遮罩相对尺寸」是否在 0.6，以及与实例 size 的换算差在哪。

## 8.r94 Unity 遮罩已证同源，缺口收敛到「遮罩 uv 窗口尺度」

r94.1 目的：r93.3 把缺口定在「t=0.2 年轻粒子段偏窄（占 quad 0.60 vs Unity 0.80）」，本轮逐层排：贴图 → mip → uv 变换 → 图集格号 → 四边形边长。
r94.2 贴图这一层排除。新增 `AlphaTexDump.cs`（Unity 侧）按材质 guid 导出 `_AlphaOverride`：2048×2048、DXT1、**12 级 mip**、sRGB、`ST=(1,1) offset=(0,0)`、`meanR=0.2214`；importer `maxSize=2048 mipEnabled=True srgb=True`。逐格 R 通道与我方 4096 图集同源（我方 mean 0.2219）⇒ 排除「Unity 另有一张单格遮罩」。
r94.3 mip 排除。把 cell18 的 819² 用 BOX 降到 105/140/70 px 再量外缘（thr 0.078）：直径 0.797 → 0.790 / 0.793 / 0.771，纹素层几乎不动；运行时 `?aoMips=1` 在 t=0.2 也逐项不变（cover .0039、bbox .074 与默认同值）。
r94.4 uv 变换排除。单 quad 掩膜：真实路径 `?dbgAoTex=1` 得 72×63 px / 2868 px，调试路径 `+dbgAoCell=18` 得 72×63 px / 3000 px ⇒ `vAlphaMapUv = tileTransform*alphaMapTransform*uv` 与 `cell + uv*0.2` 等价，不是拼接/翻转错。
r94.5 图集格号排除。25 格在 thr 0.05 下内容占比 0.390–0.422、最大直径 0.859–0.933，逐格差 <8%，解释不了 1.3× 的外缘差。
r94.6 Unity 几何真值。`QuadProbe` 新增 `[PXEDGE]`：`quadEdge == curSize`（t=0.2 3.576、t=0.8 4.491），`pxPerUnit=15.964 depth=35.42 fov=46` ⇒ **没有 1.2 倍四边形因子**，r93.3 里「quad 更大所以画面更小」的换算成立但根因不在 quad 边长。另记探针相机 `aspect=1.333`（默认 4:3 GameView；批渲侧自带 aspect，A/B 未受影响——Unity t=0.8 帧 bboxW/H=.115/.111，无 1.33 拉伸）。
r94.7 尺度假设量化（**未采纳**）。`?spriteSizeCal=1.22`：t=0.2 得 cover .0059 / meanLum .0029 / bright60 .0042 / bbox .090×.093，与 Unity `.0059/.0028/.0044/.098×.094` 几乎逐项吻合；同一系数在 t=0.8 把 cover 推到 .0119（Unity .0085）、bbox .132（.115）⇒ **不是恒定四边形缩放**，缺口随粒子年龄走。
r94.8 结论与新入口。t=0.2 的径向剖面我方是 Unity 的「缩小版」：r=0 齐平（230 vs 232）、r=10 1.05×、r=20 1.35×、r=30 2.2×。贴图/mip/uv/格号/quad 边长五条已排除，唯一自洽的剩余解释是**「遮罩 uv 窗口相对 quad 的尺度」**。下一刀：fragment 侧加 `?aoZoom=<f>` 做单变量扫（1.00/1.15/1.25/1.35，t=0.2 与 t=0.8 同时看），并在 Unity 侧 dump 顶点 `TEXCOORD0/TEXCOORD1` 的跨度，判定 alpha map 到底吃哪一路 uv、跨度是不是 1.0。P2-8 维持 🟡，不采纳任何系数（§9.3）。

## 8.r95 遮罩窗口扫描：与 quad 缩放退化，缺口按年龄分层

r95.1 新增诊断开关 `?aoZoom=<f>`（fragment：`aoUv = zc + (aoUv - zc) * f`，`zc` = 所在图集格中心；默认不编译，产品路径逐位不变）。
r95.2 扫描（t=0.2 与 t=0.8，取 cover / maskMean / bboxW）：

| aoZoom | t=0.2 cover | t=0.2 bboxW | t=0.8 cover | t=0.8 bboxW |
|---|---|---|---|---|
| 1.00 | .0039 | .074 | .0080 | .107 |
| 0.90 | .0049 | .082 | .0100 | .121 |
| 0.80 | .0061 | .092 | .0130 | .134 |
| 0.70 | .0074 | .105 | .0166 | .150 |
| Unity | .0059 | .098 | .0085 | .115 |

r95.3 判读：`aoZoom≈0.80` 让 t=0.2 贴住 Unity（cover .0061 vs .0059、bbox .092 vs .098、meanLum .0030 vs .0028），但 t=0.8 直接超标（cover .0130 vs .0085、bbox .134 vs .115）。这个数值与 r94.7 的 `?spriteSizeCal=1.22` 几乎一致 ⇒ **遮罩窗口与 quad 尺寸在「画面占位」上完全退化**，两条都是常数倍率、都救不了全时段，**均不采纳**（§9.3）。
r95.4 缺口重新表述：所需占位倍率随年龄从 ≈1.2（t=0.2）单调降到 ≈0.95（t=0.8）。几何开关是常数，天然对不上 ⇒ 差额来自「同一帧内各粒子的年龄/透明度分布」，不是几何。
r95.5 下一个可判定量：t=0.2 逐片 `vColor.a`——Unity `146/153/126/62` vs 我方 `151/157/105/51`，前两片 1.03×、后两片只有 0.82×，**不是统一缩放而是按年龄分层**，指向发射相位仍差半步（r91 只把粒子数从 ceil 改成 floor，没对齐「最年轻一片的出生时刻」）。
r95.6 年龄假设排除（`[PARTS]` 新增 `age` 字段）。Unity t=0.2 四片 age = **0.16 / 0.12 / 0.08 / 0.04**（出生 0.04/0.08/0.12/0.16，没有 age=0.20 的片），与我方 r91 floor 相位逐片相同 ⇒ **年龄不是成因**，r95.5 的推测撤回。
r95.7 CO 梯度真值（`QuadProbe` 新增 `[COLOROL]`）。Unity idx18：`mode=Gradient cmode=Blend amode=Blend`，`colorKeys` 2 个且同色 `(0.241,0.28,0.443)`，`alphaKeys` **3 个：(0.002,0) (0.098,1) (1,0)**；21 点采样 `0, .498, .998, .943, .887, .832, .776, .721, .665, .61, .555, .499, .444, .388, .333, .277, .222, .166, .111, .055, 0` ⇒ 0.1 寿命处冲满、其后线性降到 0。
r95.8 预设里的写法是 `a = [[0,0.001968],[1,0.098421],[0,1]]`，按 **(值, 时间)** 存：与 Unity 的 (0.002,0)/(0.098,1)/(1,0) 一一对应。**桥接侧必须按「每对是 (alpha, time)」读**，按 (time, value) 读会得到非单调的错误梯度（这一条要作为下一轮的第一项核对）。
r95.9 把逐片 alpha 除掉 CO 曲线后反解 startColor.a：Unity `0.646/0.636/0.495/0.488`，我方 `0.667/0.652/0.413/0.402`（前两片 1.03×、后两片 0.83×）。同期的 startSize 分布也不一致（我方 3.19/3.90/3.46/3.52 对 Unity 2.92/3.21/2.81/3.58）⇒ **每颗粒子的随机抽样流没对齐**（startColor 与 startSize 同时错），不是曲线形状错、也不是年龄错。这解释了「t=0.2 只有 4 片时误差大、t=0.8 有 19 片时相互抵消」的现象。
r95.10 下一刀（P2-8 真入口）：核对 `quarksBridge` 对 `colorLife.a` 的读法（值/时间顺序）→ 再核对 startColor/startSize 的随机抽样顺序是否与 Unity 一致（Unity 的 `randomSeed` + 每粒子抽取次序），用一个 4 片帧做逐步对照。若读法错了，这一条本身就可能是 t=0.2 偏暗的直接原因。

## 8.r96 t=0.2「偏窄」是随机流假象：单帧 A/B 必须在多 seed 上取均值

r96.1 缘起。r93–r95 用单个 seed（1234）逐帧比 t=0.2，得到「可见 bbox 76 px vs Unity 100 px」，并据此追了贴图/mip/uv/格号/quad/遮罩窗口六条，全部排除。
r96.2 关键一测：把 seed 换成 1/7/42/2026 重跑同一帧（黑底、同机位、1024²、`--batch 15`、`seed` 参数），我方 t=0.2：

| seed | cover | bboxW | bboxH | meanLum |
|---|---|---|---|---|
| 7 | .0037 | .076 | .078 | .0017 |
| 1234（旧基准） | .0039 | .074 | .076 | .0020 |
| 1 | .0050 | .082 | .094 | .0024 |
| 42 | **.0059** | **.090** | **.098** | 0.0031 |
| 2026 | .0065 | .095 | .101 | .0033 |
| **Unity** | **.0059** | **.098** | **.094** | **.0028** |

⇒ Unity 落在 seed 带的**正中间**，`seed=42` 甚至逐项复现（cover .0059、bboxH .098、meanLum 同量级）。t=0.2 只有 4 片，单帧读数被 4 次随机抽样（startSize/startColor/rotation/lifetime）主导，**不是语义缺口**。r93.3/r94.8/r95.x 里所有「年轻粒子段偏窄」的结论一律降级为「单 seed 噪声」，不再作为修复目标。
r96.3 t=0.8 复核（19 片）：seed 7/42/2026 得 cover `.0071/.0088/.0090`（Unity .0085）、bboxW `.096/.106/.116`（Unity .115）、maskMean `.539/.628/.628`（Unity .517）⇒ 粒子多了以后带子收窄，但仍 ±15%，且 maskMean 系统偏高 ~+8%（真正剩下的残余是「整层略亮」，不是形状）。
r96.4 方法论落库（新增纪律）：**单帧 A/B 不许用单 seed 定语义**。判定顺序改为 ① 先用 3–4 个 seed 取均值与极差；② Unity 真值落在带内 ⇒ 判噪声、不修；③ 落在带外且方向一致 ⇒ 才算缺口。此前 r82–r95 有一部分「逐帧差」需要按这条重新读，尤其只有个位数粒子的帧。
r96.5 P2-8 现状：t=0.2 段**结案（噪声）**；剩余实体项只有 idx4 `FuzzAdd_Soft` 的超量（cover 0.0983 vs Unity 0.012–0.015）与 idx18 全幅 over-density，二者仍 🟡、仍阻塞 P2-7 的 `spriteSizeCal=1.0`。
r96.6 工具备注：`tools/qa-layer-shot.mjs` 的 `--seed` 是这条纪律的执行入口；本轮机位/参数不变，只是把 seed 当变量扫。

## 8.r97 idx4 `FuzzAdd_Soft` 首次 solo 真值：粒子/尺寸/颜色全对齐，差在「核心像素被推到纯白」

r97.1 开工前把口径固定：Unity 用 `QuadProbe.Run -vfxSoloIndex 4 -vfxTime 0.3`（新增 `[MATF]` 段：运行时材质全部 float/color/vector + blend 因子 + 关键字 + pass 列表），加 `VFXBatchRenderer.RenderAll -vfxSoloIndex 4 -vfxTimes "0.3" -vfxBg "0,0,0"`；我方用 `qa-layer-shot --batch 5` + 新建 `.qa-p29\qa-batches.mjs`（逐 batch 实例数/尺寸三元组/位置）。
r97.2 三条「已对齐」硬事实（不是推测）：
  ① 粒子数：Unity `particles=1`，我方 `total=1`（batch 5，其余 15 个 batch 全空），位置同为 `(0,0,10.64)`（= `worldPos` 真值）。
  ② 尺寸：Unity `size3D=True startXY=(8,20.34) curSize=8 quadEdge=(20.342,8) boundsSize=(4.116,6.86,20.342)`；我方实例 `size=[8, 20.34, 1]` —— 三元组逐位相同，尺寸链没丢。
  ③ 颜色：Unity CO 梯度 `(0.191661,0.333605,0.688679)` + alpha 键 `(0,0)(0.303,1)(0.815,1)(1,0)`；我方实例 `col=[0.192,0.334,0.689,0.495]`，`0.495 = 0.15/0.303` 正好是 `age/lifetime=0.3/2` 落在首段线性插值上的值 —— 曲线与消费都对。
r97.3 差距（同帧像素级）：
| 指标 | Unity | 我方 | 倍率 |
|---|---|---|---|
| cover | .0169 | .0074 | 2.3× |
| maskMean | .2740 | .0749 | 3.7× |
| peak | 1.0000 | .1622 | 6.2× |
| bboxW×H | .145×.149 | .093×.104 | 1.5× |
| meanLum | .0048 | .0008 | 6.0× |
r97.4 决定性像素证据：取各自最亮像素——Unity `(457,465)=(255,255,255)` 纯白，5×5 均值 `(249,255,255)`；我方 `(471,491)=(24,42,86)`，而 `0.192×126 / 0.334×127 / 0.689×124` 完全等于 `color × α(=0.495) × 255`。**我方是严格的「线性色×α」，Unity 在核心处被推到了 1.0 并削顶**，所以这不是「颜色偏了/alpha 偏了」，而是 Unity 侧多了一步把核心抬到 HDR 白。
r97.5 本轮排除的四条（都做了实测，不是想当然）：
  ① 多 pass 叠加：材质 `passCount=5`，但 `P0:Pass=True / P1:DepthOnly=False / P2:ShadowCaster=False / P3:SceneSelectionPass=True / P4:ScenePickingPass=True` ⇒ 只有 1 个颜色 pass，不存在 5× 叠加。
  ② soft fade：`_USESOFTALPHA=1 _SoftFadeFactor=1`，但本场景无遮挡几何、fade 恒 1（§14.7 已有定论）；且 `?softOff=1` 渲染逐项零变化。
  ③ alpha override / blend 误判：`_USEALPHAOVERRIDE=0`，`?noAlphaOv=1` 零变化；材质 `_SrcBlend=5 _DstBlend=1`（SrcAlpha/One 加色）与我方一致，`?blendOne=1` 零变化。
  ④ 用户色带（USERAMP）：`_USERAMP=0`，`_WhiteColor=(1,0.895,0)` `_MidColor=(1,0.445,0)` `_LastColor=(1,0,0)` 全部休眠，不参与。
r97.6 仍未闭合的一点：把 `(0.192,0.334,0.689)` 抬到 `(1,1,1)` 需要 ≈5.2× 的通道倍率，材质浮点里没有任何 `_Brightness` 类字段（`[MATF]` 全量 60+ 项已打印，无亮度项）。因此只剩「ShaderGraph 内部（`UberFXSG.shadergraph`）对加色路径做了 HDR 化/白化」这一个未排除项，下一步直接从该 shadergraph 抽生成 HLSL，而不是再猜系数（§9.3）。
r97.7 顺带更正一处旧口径：`[PXEDGE]` 第二分量与四角实际边长不自洽（四角给出 20.34 / 8.0，pxEdge 给 61.94 / 121.79，121.79 反推 40 单位），说明该段测的是包围盒投影而非第二条边；本轮所有「尺寸」判定一律以 `[QUAD] c0..c3` 为准，pxEdge 只用于横向量。

## 8.r98 idx4 的白核来自 shader 内部的颜色混合项，不是倍率、不是色彩空间、不是后处理

r98.1 拿 Unity 侧工程级条件（全部读真值，不猜）：
  ① `ProjectSettings.asset: m_ActiveColorSpace: 0` ⇒ **工程是 Gamma 色彩空间**，颜色/贴图原样参与运算，不做 sRGB 解码、不做输出编码。我方「preset 模式贴图 NoColorSpace + 输出 NoColorSpace」与此一致，**色彩空间路线排除**。
  ② `BatchRenderVFX.cs` 默认 `-postfx 0`：不构造 Volume、不开 bloom/ACES/调色；渲染目标是 `RenderTexture(Res,Res,24,ARGB32)` 非 HDR ⇒ **后处理路线排除**。
  ③ `[MATF]` pass 表：`P0:Pass=True`，其余为 DepthOnly / ShadowCaster / SceneSelectionPass / ScenePickingPass ⇒ **多 pass 叠加排除**。
r98.2 决定性判据：逐亮度带统计色比（期望纯蓝 `R/B=0.279、G/B=0.485`）：
| 带 | Unity R/B | Unity G/B | 我方 R/B | 我方 G/B |
|---|---|---|---|---|
| 最暗（B≈0–20） | 0.165 | 0.312 | 0.278 | 0.481 |
| B≈60 | 0.256 | 0.396 | 0.279 | 0.484 |
| B≈120 | 0.448 | 0.582 | 0.278 | 0.483 |
| B≈200 | 0.546 | 0.682 | — | — |
| 核心（B≈240+） | 0.813 | 0.919 | — | — |
  我方**全程恒为纯蓝**（0.278/0.484，θ 恒定）；Unity 从暗部「更蓝」单调漂到核心「近白」。**任何标量倍率都不改变色比**，所以这不是 exposure/brightness 之类的整体增益，而是 shader 里存在一项随参数向白混合的加法/插值。
r98.3 线性积分（sRGB 输入先转线性再求和）：Unity 3111.5 vs 我方 77.0 = **40.4×**；同图 sRGB 积分 6.3×。差异集中在暗部被抬升 ⇒ 与「向白混合」一致，与「乘系数」不一致。
r98.4 已定位的 shader 结构（`.qa-p29\sgtree2.py` 解析 `UberFXSG.shadergraph` 的节点图，输出 `.qa-p29\bc_tree.txt` 454 行）：
  - `SurfaceDescription.BaseColor` 顶层是一个 `BRANCH(Predicate=IsFrontFace)`：True 走 `KEYWORD[Use Fresnel?]` 分支（`FresnelColor=(1,1,1,1)` 白、`_FresnelScale=1`、`_Invert_Fresnel=0`、`_FRESNEL=0`），False 走 `KEYWORD[Use Color Ramping?]` 的 `ADD(MUL(...), Detail Additive Channel 项)`。
  - 材质是 **双面**（`_Cull=0`、`_DOUBLESIDED_ON`），所以正/背面两条路径都可能落到这一片像素上。
  - 图里还有一个自定义函数 `GetExposure`（`SHADEROPTIONS_PRE_EXPOSITION` 时返回 `GetCurrentExposureMultiplier()`）——Gamma 工程下它取 1 的概率高，但尚未取到运行时值，暂列待验。
r98.5 仍未闭合：把 (0.192,0.334,0.689) 变成 (1,1,1) 的那一步具体在 BaseColor 的哪一侧（正面 Fresnel 分支被 `_FRESNEL=0` 关掉、背面 Ramping 分支被 `_USERAMP=0` 关掉，但 `ADD` 的第二项 `Detail Additive Channel=(0,0,0,0)` 也为零 ⇒ 两侧都「应当」等于纯色，与实测矛盾）。下一步把 `bc_tree.txt` 的 False 分支从 L315 起的 `ADD/MUL` 子树读完，并取 `GetExposure` 的运行时返回值，二者必有一个是白项来源。
r98.6 本轮新增工具（`.qa-p29\`，gitignore 侧）：`qa-batches.mjs`（逐 batch 实例数/尺寸三元组/位置）、`sgexpr.py`（表达式树粗打）、`sgtree.py`/`sgtree2.py`（按槽位递归、带 Keyword/Branch/SubGraph 标签）。

## 8.r99 idx4 白核改判：BaseColor 侧已被证明不可能到 255，白色只能来自「同一像素被画多次」

r99.1 先把材料换成**可控的定点实验**（此前 r97/r98 的"零变化"结论可能都建立在覆盖没生效上，必须先证伪）：
  - `BatchRenderVFX.cs` 新增 `-vfxMatKw "+_K,-_K"`（逐材质 `EnableKeyword/DisableKeyword`，L421-447），与已有 `-vfxMatProp` 同一位置。
  - **夹具有效性**：`-vfxMatProp "_MainTextureChannel=0:0:0:0"` 使整帧全黑（meanLum/cover/peak 全 0）⇒ 材质覆盖确实到达渲染。
  - 于是四条"零变化"是真的零影响：`_FRESNEL=1` / `_USERAMP=1` / `_USESOFTALPHA=0` / `_USEALPHAOVERRIDE=1` 四档读数**逐位相同**（meanLum .0048、cover .0169、peak 1.0000、bbox .145×.149）。⇒ 这些材质 float 是**残留死属性**，分支真正由 keyword 控制，改 float 无意义；`-_USESOFTALPHA`、`-_DOUBLESIDED_ON` 同样零变化（无遮挡几何时 soft fade 恒 1，关掉自然无差别）。
r99.2 **Ramping 分支结案（关）**：`_WhiteColor`、`_MidColor`、`_LastColor` 逐个改成纯绿，三档读数零变化 ⇒ `Use Color Ramping?` 分支未启用，r98.4 里"背面 Ramping 侧"这条线排除。
r99.3 **Detail 加色通道是活的，但当前恒零**：`_DetailAdditiveChannel=1:1:1:1` 使 cover .0169→.0227、bboxW .145→.167 ⇒ 该通道接线正确、在渲染中生效；默认 `(0,0,0,0)` ⇒ 当前贡献为 0，**不是白项来源**。
r99.4 **uv0.z 亮度乘子排除**（用 `-vfxUvProbe 1 -vfxUvCh 1 -vfxUvScale 0.05` 逐像素解码，几何遮罩用 R=1 而非 alpha——alpha 背景为 255，早前用它当遮罩是错的）：几何 104k px、bbox x301-648 / y324-693；uv0.z **中位 0、p95 2.98**，只有边缘一小片非零 ⇒ `RGB × (uv0.z + 1)` 的乘子**恒为 1**，r97 起怀疑的亮度乘子链排除。
  同批顺带取到顶点色（`_ProbeCh 4..7`）：vColor 中位 **(0.086, 0.157, 0.53)**，即 CO 色 `(0.192,0.334,0.689)` × startColor 逐通道随机(0.45/0.47/0.77)。其 **R/B=0.16、G/B=0.30，正好等于 Unity 最暗带色比（0.165/0.312）** ⇒ 暗部就是 vColor 本色，只有亮部被抬白。这反过来证明白项**不是**基准色被替换，而是叠加出来的。
r99.5 **改判为「叠层 + 8bit 截断」**：
  - 同帧把加法混合换成 alpha 混合（`_DstBlend=10`）：meanLum .0048→.0020、peak 1.0000→0.6354、bboxW 不动(.145) ⇒ 形状不变、只掉幅度；而批渲器 `cam.Render()` 只调一次（L1593）⇒ 同一像素被画了 **≈2.4 次**（alpha 合并会饱和，故这是下限）。
  - 逐像素：y=508 剖面两图**同起同落**（x380→570 同步衰减），只是幅度差；逐通道最小二乘增益 **R 9.5 / G 6.3 / B 3.9**，**随通道值递减** ⇒ 这是"多层相加 + 8bit 截断 + 编码"的签名，与标量倍率（增益应三通道相等）不符，也印证 r98.2 的色比单调漂移。
  - 逻辑闭环：BaseColor = 白 tex × vColor，vColor.B 仅 0.53 ⇒ **单次绘制上限就是 0.53，永远到不了 255**；因此白核只能来自多次绘制后的饱和。
r99.6 下一步（唯一开放问题）：**为什么同一像素被画约 2.4 次**。候选①VFX 资产里该系统挂第二个输出上下文；②双面 `_Cull=0` 在 VFX 输出被光栅两遍；③URP 的 VFX 前后向两趟都写颜色。判据：FrameDebugger 数 draw call，或按 N 层反解 `_DstBlend` 系列读数。
r99.7 本轮新增/变更：`BatchRenderVFX.cs` `-vfxMatKw`（不在本仓库）；`.qa-p28\r99-kw-{soft0,dbl0,both0}\`、`r99-{detailadd1,white-g,mid-g,last-g,dst10,alpha2,kill-main}\`、`r99-uv-{z,w,z2}\`、`r99-vc-{4,5,6,7}\`、`r99-unity-crop.png`/`r99-ours-crop.png`（放大裁切）。

## 8.r99b 白核结案：不是"向白混合"，是 `1+uv0.z` 把颜色顶过 1 后被 8bit 截断（自纠 r99.4）

r99.8 **推翻 r98 的「向白混合」判据**（自纠）：把 `_SrcBlend` 从 SrcAlpha(5) 改成 One(1)（即忽略 alpha、直接加颜色）后，quad 内部**整片饱和成 (255,255,255)**，而基线同点只有 (35,52,101)；meanLum .0048→.0196、cover .0169→.0343。⇒ fragment 的**颜色本身远大于 1**，形状由 alpha 承载；白核是 **8bit LDR 截断**，不需要任何"向白插值项"。
r99.9 **自纠 r99.4**：`uv0.z` 之前用 `_vfxUvScale 0.05` 读，全片饱和（≥20），据此下的"乘子恒为 1"结论**作废**。用 `_vfxUvScale 0.02`（可读 0–50）重测，几何掩码用 R=1（104051 px）：uv0.z 是**多峰离散**——
  `0`（95938 px，92%）、`2.94`（4344 px，4.2%）、`≥50`（3142 px，3%），另有 0.9（523 px）/ 0.52（104 px）。
  ⇒ shader 的 `RGB × (uv0.z + 1)` 乘子实际是 **1 / 3.94 / ≥51** 三档，而不是恒 1。
r99.10 三档与成像对得上：高 z 区集中在 blob 中心（`r99-uv-z2` 的 32×32 分块里 `#` 全在中部），正是 Unity 白核所在；外缘 z=0 ⇒ 乘子 1 ⇒ 保持 vColor 本色（R/B .165、G/B .312）。**这解释了 r98.2 的色比单调漂移**：不是混白，而是中心乘子大、通道各自撞上 1.0 后截断。
r99.11 由此得到本层唯一残余语义缺口：**我方完全没有 `×(1+uv0.z)` 这一乘子**。我方 BaseColor = tex × vColor（vColor 中位 `(0.086,0.157,0.53)`），Unity 是同一颜色再乘 `1+uv0.z`（中心 ≈4，局部 ≥50）。
  按此复算中心：`c = vColor × 4` = `(0.34,0.63,2.12)` → 截断 `(0.34,0.63,1.0)` = `(88,160,255)`；实测核心 `(223,255,255)` ⇒ 中心 z 远大于 2.94（那 3% 的 ≥50 档就在这里），量级吻合。
r99.12 未决（下一刀）：`uv0.z` 的语义与来源。已知事实：它是**逐顶点**属性、在单张 quad 内**不插值**（离散多峰）⇒ 同一像素上确实叠了多张 quad（与 r99.5 的"等效 2.4 层"一致），每张 quad 带不同 z。下一步：在 `QuadProbe` 里 dump 顶点流的 `TEXCOORD0` 原始 4 分量（不经调试材质，避免换 shader 改顶点布局），确认 z 是"每 quad 一个值"还是"每粒子随机"。
r99.13 本轮新增产物：`.qa-p28\r99-srcone\`（SrcBlend=One 实证）、`r99-uv-z3\`（scale 0.02 高分辨率 z 分布）、`r99-dbgrend\`；`BatchRenderVFX` 新增 `-vfxDbgRend 1`（逐渲染器材质槽数/包围盒）。

## 8.r99c 撤回 r99b 的「(1+uv0.z) 结案」：两条硬事实成立，但乘子来源仍未定

r99.14 **撤回**：r99.11 把缺口记成 `×(1+uv0.z)` 是**过早结案**。`QuadProbe` 新增 `[VSTRM]` 后实测 idx4 的自定义顶点流只有四路 —— `Position, Normal, Color, UV` —— **没有任何 stream 往 uv0.zw 供数**，所以 `uv0.z` 在管线里就是 0；r99.9 读到的 0/2.94/≥50 多峰是**调试材质改了顶点布局后的伪值**（`UvProbe.shader` 头部注释早就警告过这一点）。
r99.15 **排除 RT 累积**：`-vfxBg "0.0157,0.0157,0.0157"`（注意该参数是 0–1 浮点，早前传 `4` 会被钳成白色）渲染后，角落读数**正好 (4,4,4)** ⇒ 相机确实每帧清屏，`cam.Render()` 也只调一次，画面不是多帧累加出来的。
r99.16 **保留的两条硬事实**：
  ① `-vfxMatProp "_SrcBlend=1"`（忽略 alpha、直接加颜色）后 quad 内部**整片 255**（基线同点 (35,52,101)），而 quad 最外缘同档只到 `c≈(0.067,0.114,0.31)` ⇒ **fragment 颜色在内部区域 >1 且随位置强变化**（中心远大于 1、边缘小于 1），alpha 只负责形状。
  ② 材质侧已找不到倍率来源：没有 Brightness/Intensity/Emission 类属性（`[MATF]` 全量浮点已核）、Emission 槽未连线（`sgtree2.py SurfaceDescription.Emission` → 未连）、Ramping/detail 均已排除、纹理是 LDR `R8G8B8A8_UNorm`。
r99.17 剩余候选（未验）：`_Disolve_Fade_Range=(-0.25,1,0,0)` 的 erosion 链（UberFX 里 erosion 常带 `1/alpha` 型重映射，正好是"中心暴涨、边缘归零"的形状）；或 `GetExposure` 的 pre-exposition。
r99.18 下一刀：给 `UvProbe.shader` 加"采样主贴图"档（`_ProbeCh>10` → `tex2D(_MainTex, uv0.xy)*scale`），并在批渲器换调试材质时把原材质的 `_MainTex` 一起拷过去；先看 Default-Particle 的 RGB 中心到底是不是 1.0，再决定青红皂白。

## 8.r99d 二次自纠：Ramping 是活的（颜色槽位映射到 _LastColor/_MidColor/_WhiteColor），且"零变化"结论不能只看亮度

r99.19 **撤回 r99.2 的「Ramping 关」**。`UberFXSG.shadergraph` 里 `Lows/Middles/Highs` 三个 `ColorShaderProperty` 的 `m_OverrideReferenceName` 分别是 **`_LastColor` / `_MidColor` / `_WhiteColor`** —— 也就是说 r99.2 改的那三个槽位**就是** ramp 的三段色。当时判定"零变化"是因为只看了 `qa-perframe.py` 的**亮度类聚合**（meanLum/cover/peak/bbox），色相变了但亮度几乎不变。
  改用 RGB 直接复查三档（核心 (470,508)）：基线 `(199,225,255)`；`_WhiteColor`=绿 → `(188,217,255)`；`_MidColor`=绿 → `(196,222,255)`；`_LastColor`=绿 → `(200,226,255)`。**红通道分别 −11 / −3 / 0** ⇒ ramp 确实参与成像，只是在核心只占几个百分点。
r99.20 **`_DstBlend=0`（Src=One、Dst=Zero）能隔离"单次 draw 的颜色"**（dst 被清零、无法叠加）：核心 `(470,508)=(221,138,22)` **暖橙**、边缘 `(420,508)=(13,24,82)` 蓝、再外 `(500,508)=(0,0,0)`。
  ⇒ 同一层里**不同位置/不同 draw 的颜色差异巨大**：外侧是纯蓝（ramp 低位），中心被 ramp 推到暖色。这与「颜色 = 由亮度驱动的三段色带」完全吻合，也解释了为什么中心加法叠出来会发白（暖色 + 蓝叠加，不是"向白插值"）。
r99.21 **方法学修正（对本项目全局有效）**：`qa-perframe.py` 只输出亮度/覆盖类指标，**色相变化可以完全隐形**。今后凡"改参数零变化"的判据，必须至少复查核心像素的 RGB，不能只比 meanLum/cover/bbox。r99.1 里 `_FRESNEL/_USERAMP/_USESOFTALPHA/_USEALPHAOVERRIDE` 四档"逐位相同"是亮度+覆盖+包围盒层面的相同，**色相层面尚未复核**。
r99.22 下一步：① 把 ramp 的亮度输入口径定出来（图里是 `Saturation(ChannelPicker(MainTex))` → Remap(MiddlePointLows/Highs) → 三段 LERP），确认它吃的是主贴图亮度还是 alpha；② 用 RGB 复核 r99.1 的四档；③ 我方 `tile_fragment.glsl.ts` 目前完全没有这三段色带，这是 idx4 色相缺口的实体项。

## 8.r99e 结构性发现：idx4 整颗 quad 是「背面」，IsFrontFace 的 True 分支对它是死代码

r99.27 **Cull 二值实验（决定性）**：`_Cull=1`（只留正面）→ **整帧 0 个非黑像素**；`_Cull=2`（只留背面）→ 30507 个非黑像素，核心 `(200,226,255)`、边缘 `(35,52,101)`，与双面基线 `(199,225,255)/(35,52,101)` 逐像素一致。
  ⇒ 这颗 quad 相对相机**完全背面朝向**，`IsFrontFace = False`，`SurfaceDescription.BaseColor` 取的是 **False 分支**。
r99.28 **这条一次性解释了此前全部"零影响"**：True 分支（r99.16 展开的）里才含 Fresnel / Disable Erosion / Soft Particle / Alpha Override。所以 `_FRESNEL`、`_USERAMP`、`_USESOFTALPHA`、`_USEALPHAOVERRIDE`、`_SoftFadeFactor`、`_Disolve_Fade_Range`、`_Alpha_Clip_Threshold` 这些东西**不是"值相同"，是根本没进渲染**。r99.1 的"四档逐位一致"应改登记为「**结构性不可达**」，不是「残留死 float」。
r99.29 **False 分支真实结构**（`bc_tree.txt` L138 起，深度 90 重展开）：
```
c = MUL( MUL( KEYWORD[Use Color Ramping?](
                On  = COMBINE(三段 LERP: LERP(Lows,Middles,Remap(Sat(ChannelPicker(MainTex.rgb),1-Desaturate)×(1-MidPointLows))) → LERP(_,Highs,Remap(Clamp(_-MidPointHighs)))),
                Off = ADD( MUL(BRANCH( SUM(Detail Multiply Channel)>0 ? Saturation(…) : 1 ), …),
                           Saturation(COMBINE(Detail Additive Channel × DetailNoise(uv+panning×t))) ) ),
             B = <尾部乘子，尚未展开> ),
        B = ADD( SPLIT(UVNode), … ) )
```
  三个 ramp 亮度输入的共性是 **`Saturation(ChannelPicker(MainTex.rgb))`** —— 即 ramp 吃的是**主贴图颜色的灰度**，不是 alpha。这对以后启用 ramp 的层有用。
r99.30 **但当前材质里 ramp 关键词没启用**（KW 只有 `_SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DOUBLESIDED_ON`），且 `Detail Multiply Channel=(0,0,0,0)`、`Detail Additive Channel=(0,0,0,0)` ⇒ Off 路径退化为 `ADD(1, 0) = 1`，蓝色只能来自 r99.29 里未展开的**尾部乘子**（下一个要拿的东西）。
r99.31 **撤回 r99.20 对 DstZero 的解读**：该帧 y=508 横扫是 x380–420 蓝色渐增 → **x=430 全黑** → **x440–490 恒为 `(221,138,22)` 的均匀色块** → **x=500 全黑** → x510–570 蓝色衰减。均匀硬边色块 + 两侧空洞不是任何 ramp/uv 梯度能产生的形态，说明 `_DstBlend=0` 这组覆盖把别的几何或 shader 变体放了出来，**该帧不作为 fragment 颜色证据**。
r99.32 **A/B 口径修正**：既然真实粒子是背面朝向，未来凡涉及 `IsFrontFace` 分支的判断，Unity 侧一律以 `_Cull=2` 为准（与双面等价但排除正面干扰）；我方实现只需实现 False 分支语义。

## 8.r99f 【口径事故】r97–r99 全部「白核/增益/HDR」结论建立在合成图上，作废

r99.33 **根因**：`VFXBatchRenderer` 带 `-vfxSoloIndex` 时会渲染两次——先渲 solo 帧写进 **`<out>/idxNN_<层名>/`** 子目录，再把渲染器全部恢复后渲一张全层合成图写 `<out>/holy_trail_00.png`。r97 起我一直把 `holy_trail_00.png` 当"idx4 solo 真值"在量，**实际是 18 个系统、49 个粒子的合成图**。
r99.34 **证据（本轮新增 `[CNT]` 探针，插在 `cam.Render()` 之前）**：同一次 solo 运行里打印两行——
  `[CNT] t=0.3 enabledSystems=1 particleSum=1`（solo 循环里）
  `[CNT] t=0.3 enabledSystems=18 particleSum=49`（**真正渲染时**，`Holy_Trail(Clone)=0 FuzzAdd=0 FuzzAdd=2 FuzzAdd=2 FuzzAdd_Soft=1 FuzzAdd_Soft=1 FuzzAlpha_Soft=1 FuzzAdd_Soft=14 ...`）
  ⇒ solo 在渲染前已被 `L646` 的还原逻辑撤销，**`-vfxSoloIndex` 对最终产出的 `holy_trail_00.png` 完全无效**。
r99.35 **真·单层与我们的 A/B（t=0.3，黑底 1024²）**：
  | 指标 | Unity 单层 `idx04_FuzzAdd_Soft/` | 我方 |
  |---|---|---|
  | meanLum | 0.0006 | 0.0008 |
  | cover | 0.0058 | 0.0074 |
  | maskMean | **0.0750** | **0.0749** |
  | peak | **0.1622** | **0.1622** |
  | bboxW/H | 0.081 / 0.095 | 0.093 / 0.104 |
  | 峰值像素 | **(24,41,85)** @ (448,474) | **(24,41,85)** @ (470,490) |
  ⇒ **idx4 的颜色、峰值、掩膜均值已经完全一致**；残差只有「我方整体偏大 ~13–15%、中心偏右下 ~20px」。
r99.36 **撤回并重新定性 r97–r99 的这一串**：`白核为 HDR 颜色`(r97/r99b)、`(1+uv0.z) 截断`(r99b)、`同像素多次绘制`(r99)、`向白混合`(r98)、`逐通道增益 R9.52/G6.33/B3.87`(r99)、`Ramping 是活的`(r99d)、`整颗 quad 背面`(r99e) —— 这些读数和推理本身没算错，但**测量的对象是 49 粒子合成图**，不能用来描述 idx4 单层。全部降级为「合成图层面的现象」，不再作为 P2-8 的证据。
r99.37 **Cull 实验仍有效**（它作用在材质上、与 solo 无关）：整颗 quad 相对相机是背面，`IsFrontFace=True` 分支对 idx4 不可达 —— 这条保留。
r99.38 **下一步（改判后真正的残差）**：idx4 只差尺寸/位置 —— bbox 我方 1.15×、cover 1.27×。这正是 **P2-7 `SPRITE_SIZE_CAL`** 的职责面（当前默认 0.77，按 0.081/0.093≈0.87、0.095/0.104≈0.91 推算应约 0.68–0.69）。P2-8 的 idx4 子项可据此关闭，并顺带解锁 P2-7。
r99.39 **工具侧防再犯**：以后凡取 solo 真值，路径必须带 `idxNN_<层名>/` 子目录；`holy_trail_00.png` 一律视为「全层合成」。

## 8.r99g idx4 复核：颜色/亮度/峰值全部达标，残差只剩「形状」

r99.40 先把口径对齐：我方抓帧原来背景是 `(5,5,8)` 不是纯黑（`meanLum` 被抬高到 0.02），必须带 `?bg=0`。
r99.41 **`spriteSizeCal` 扫描（我方 solo idx4 vs Unity 真单层，t=0.3，bg=0，1024²，seed=1234）**：
  | spriteSizeCal | meanLum | cover | maskMean | peak | bboxW | bboxH |
  |---|---|---|---|---|---|---|
  | **Unity 真单层** | 0.0006 | 0.0058 | 0.0750 | 0.1622 | 0.081 | 0.095 |
  | 0.77（当前默认） | 0.0008 | 0.0074 | 0.0749 | **0.1622** | 0.093 | 0.104 |
  | 0.74 | 0.0005 | 0.0050 | 0.0751 | **0.1622** | 0.078 | 0.085 |
  | 0.72 | 0.0005 | 0.0049 | 0.0750 | **0.1622** | 0.076 | 0.082 |
  | 0.67 | 0.0005 | 0.0044 | 0.0751 | **0.1622** | 0.072 | 0.078 |
r99.42 **判读**：`peak` 在 0.67–0.77 全区间恒为 **0.1622**，`maskMean` 恒为 0.0750（Unity 0.0750）——说明亮度/颜色/衰减剖面**已经正确且与尺寸无关**；`cover` 与 `bbox` 随 cal 单调变化，是纯几何项。
r99.43 **真正的残差是宽高比，不是全局系数**：Unity `bboxH/bboxW = 0.095/0.081 = 1.17`；我方 0.77 时 1.12、0.74 时 1.09、0.67 时 1.08 —— **我方永远更"圆"**。任何单一 `spriteSizeCal` 都无法同时命中 W 和 H（0.74 命中 W 到 −4%，H 却 −11%）。所以这不是 P2-7 的标量标定问题，而是 **3D 拉伸（stretch）的宽高比/朝向** 问题。
r99.44 **结论**：P2-8 的 idx4 子项在"颜色/亮度/峰值/掩膜均值"四项上**已经全部对齐**，不再有 HDR/ramp/白核缺口；剩下的只有拉伸形状（比 Unity 圆 ~5–8%、cover 在 0.74 档偏低 14% / 0.77 档偏高 27%）。
r99.45 **不做全局改默认**：`SPRITE_SIZE_CAL` 是全局常数，改成 0.74 需要先跑多层的 bbox 回归（P1-5/P1-7 等），本轮不动，留 ?spriteSizeCal= 开关做逐层验证。
r99.46 **待办（重要）**：r99f 证明 solo 真值一直在 `idxNN_<层名>/` 子目录，**P1-5（silver idx12）与 P1-7（rpw idx20）的历史真值也需要按这个口径复核** —— 它们此前很可能是拿合成图在比。

## 8.r100 idx4 残差精化：不是「尾部更肥」，是各向异性尺度 +1.13× / +1.10×

r100.1 **新工具 `.qa-p29\shape.py`**：按阈值档（2/4/6/8/10/14/20/28/40/56/80）同时量 cover 与 bbox，用来判「尺度差」与「衰减尾部差」。判据：尺度差 ⇒ 各档 B/A 比例恒定；尾部差 ⇒ 比例随阈值单调漂移。

r100.2 **实测（Unity 真单层 t=0.3 vs 我方 `?bg=0&seed=1234`）**：
  | thr | Unity bw | Unity bh | U H/W | 我方 bw | 我方 bh | O H/W | B/A bw | B/A bh |
  |---|---|---|---|---|---|---|---|---|
  | 2  | 0.1328 | 0.1533 | 1.154 | 0.1494 | 0.1689 | 1.131 | 1.125 | 1.102 |
  | 4  | 0.1211 | 0.1406 | 1.161 | 0.1377 | 0.1543 | 1.121 | 1.137 | 1.097 |
  | 8  | 0.1055 | 0.1230 | 1.167 | 0.1201 | 0.1348 | 1.122 | 1.139 | 1.095 |
  | 14 | 0.0908 | 0.1055 | 1.161 | 0.1025 | 0.1162 | 1.133 | 1.129 | 1.102 |
  | 28 | 0.0684 | 0.0801 | 1.171 | 0.0762 | 0.0869 | 1.141 | 1.114 | 1.085 |
  | 56 | 0.0342 | 0.0410 | 1.200 | 0.0391 | 0.0449 | 1.150 | 1.143 | 1.095 |

r100.3 **判读（推翻 r84/r95 系的「外圈尾部更肥」）**：B/A 在 **全部阈值档**上恒定（宽 1.12–1.14、高 1.09–1.10），形状完全一致、只有尺度差。r84 的"Unity 外圈柔尾 30/20/14 我方缺失"是**旧口径（合成图 + 非纯黑背景 + 未归一尺度）**下的读数，在本口径下不成立。需要说明：r99g 的径向剖面（我方 r=10..60 每环高 10–25%）确实显示"外圈更亮"，但那是**同一尺度差在环均值上的投影**，不是形状差异。

r100.4 **相机混差排除**：用 Unity 的确切机位重抓（`--cam "9.0909,5.4545,32.8277" --target "0,0,4.04" --fov 46`），与默认抓帧读数**逐字相同**（cover 0.01948 / bw 0.1494 / bh 0.1689）⇒ 我方默认相机本来就等于 Unity 相机，质心差 (+24,+18)px **不是相机差**。

r100.5 **平坦化探针失败（工具缺口）**：`?dbgUv=1` 与 `?dbgConst=1` 在 Stretch 通道上**不生效**——出图与 alpha 版逐像素相同，且 `qa-layer-shot` dump 的 `defs` 里没有 `DEBUG_UV`/`DEBUG_CONST`。说明这两个 define 只在 `SpriteBatch.ts` L104-118 的材质装配路径注入，Stretch 层走的不是那条路径。⇒ 想量"我方完整 quad 投影足迹"必须给 `stretched_bb_particle_vert` 这条链单独补 define，本轮未做（记为工具缺口 42）。

r100.6 **我方长轴公式复核**（`src/vendor/quarks/three/shaders/stretched_bb_particle_vert.glsl.ts` L53-64、L78-79）：零速时 `longAxis = normalize(normalMatrix × (0,0,-1))` ≈ 视空间 Z 轴；于是 `shortDir = cross(viewDir, longAxis)` **退化**，走 helper 分支 `cross((0,1,0), longAxis)` ⇒ 短轴落到视空间 −X。结论：我方 quad 的法线沿视线、**长度轴指向屏幕深处**（投影高度主要来自透视而非 20.34 的真实长度）。而 Unity 的 baked quad 法线 `(0.86,0.51,0)` 与视线夹角约 107°（这正是 r99e「整颗背面、Cull=1 全空」的来源）⇒ **两侧 quad 的构造结构性不同**，这解释了为什么"改长度/改标量系数"都不动形状（r95 的 `?aoZoom`、r99g 的 `spriteSizeCal` 扫描全程不变）。

r100.7 **Unity 四角不能当几何真值用**：`c0..c3` 的 z 落在 **−13.49…−33.83**，即粒子（z=10.64）**后方 24.13…44.47**；而我方语义下应落在 0…20.34 之后。按假定相机投影得 `bw 0.155 / bh 0.189`，与画面实测 0.115/0.134 也对不上（差 26%/29%）。⇒ `BakeMesh` 读到的四角疑似局部/带偏移空间，**要当真值必须同时 dump `renderer.transform` 世界矩阵**。r80 起"Unity quad = 20.342×8 沿 −Z 落粒子后方"的结论里，**尺寸可信、坐标系不可信**。

r100.8 **本轮不动几何**（纪律）：尺度差 1.13×/1.10× 属于**各向异性**，任何单一 `spriteSizeCal` 都只能同时缩两轴（0.885 会让宽命中、高 −3%），属于 §9.3 禁止的"调系数凑指标"。必须先拿到"我方 quad 完整足迹"的实测，才能判定是 quad 投影大、还是贴图域映射大。

r100.9 **下一步（明确判据）**：① 给 `stretched_bb_particle_vert` 链补 `DEBUG_CONST/DEBUG_UV` define（工具缺口 42），量出我方完整 quad 足迹；② Unity 侧用 `-vfxMatProp "_MainAlphaChannel=0:0:0:0"` 把 alpha 强制成 1（整片平坦），量出 Unity 完整 quad 足迹；③ 两者相除后若比值仍为 1.13/1.10，则问题在 quad 几何构造（按 r100.6 改成 Unity 的短轴/锚点）；若比值接近 1.0，则问题在 uv 域映射（贴图在 quad 上占的归一化面积）。**在此之前不改默认、不采纳系数。**

r100.10 **台账同步（补 r99c 的欠账）**：`docs/unity-probe/pipeline-cutover.md §14.62` 的"(1+uv0.z) 对照与缺口"整段已加撤回标记（理由＝`[VSTRM]` 证明 idx4 无 uv0.zw 供给 + 该读数来自全层合成图），与 `ROADMAP §8.r99c` 口径一致，矛盾解除。

## 8.r100b 工具缺口 42 修好：`?dbgConst / ?dbgUv` 对无通道材质生效，量出 quad 足迹与 uv 域

r100.11 **根因（为什么 r85 起这两个开关对 idx4 一直静默无效）**：`DEBUG_CONST / DEBUG_UV / DEBUG_ALPHA / DEBUG_STAGE` 整批诊断代码都在 `tile_fragment.glsl.ts` 的 `#ifdef UBERFX_CHANNEL` 分支内；而 `applyUberfx()` 在 `uAlphaTexChannel` 为空（`uf.channel == null`）时**第 129 行就 return**，`UBERFX_CHANNEL` 根本不注入 ⇒ 诊断块被预处理器整段裁掉。holy idx4 正是这种材质（`_MainTextureChannel` 全 0）。
r100.12 **修法（两处，均只加 URL 开关时才编译）**：
  - `uberfxMaterial.ts`：把 `?dbgConst` / `?dbgUv` 的 define 注入搬到 `applyUberfx()` 自身（原来只在 `SpriteBatch.ts` 里注入，uberfx 材质走不到）。
  - `tile_fragment.glsl.ts`：在 channel 门控**之外**补一份 `#if defined(DEBUG_CONST) && !defined(UBERFX_CHANNEL)` / `DEBUG_UV` 兜底块。
  - 新增 `.qa-p29\qa-mat.mjs`：CDP 遍历场景 dump 每个材质的 `defines`，用于验证开关是否真的进了 program（本轮用它抓到「defs 里有没有 UBERFX_CHANNEL」这个关键事实）。
r100.13 **踩坑复现（记进方法学）**：第一次补丁把注释写在 GLSL 模板串里、注释中含反引号 `` `#ifdef UBERFX_CHANNEL` ``，直接终止模板串 → Vite 报 `Expected ";" but found "#ifdef"`。**GLSL 模板串注释里禁止出现反引号**（这是项目已知坑 ①，本轮再次踩到）。
r100.14 **我方完整 quad 足迹（`?dbgConst=1`，t=0.3，bg=0，1024²）**：bbox **0.3555 × 0.3789**、H/W **1.066**、cover **0.0716** 且在各阈值档恒定（实心多边形，不是渐变）⇒ 我方 quad 在屏上占 **364 × 388 px**。
r100.15 **Unity 侧平坦化两条都失败（登记缺口 43）**：
  - `-vfxMatProp "_MainAlphaChannel=0:0:0:0"` → alpha = `saturate(dot(texel.rgba, 0))` = 0 ⇒ **整帧全黑**，不是"alpha 恒 1"。Unity 没有能直接把 alpha 置 1 的材质属性。
  - `[QUAD]` 的 `c0..c3` 经复核是 `verts0[c] - p0`，即**相对粒子的偏移**（不是世界角点）；`[PXEDGE]` 的 `pxEdge=(61.94,121.79)` 又比同帧可见 bbox（118×137 px）还小，两条读数互相矛盾。⇒ **Unity quad 足迹目前没有可靠测法**，不能再用它当几何真值。
r100.16 **归一化对账（唯一自洽的分解）**：Unity 可见 = 0.115 / 0.134，若 quad 足迹 0.155×0.189（按 r100.7 的角点投影）则贴图占 quad 的 **74% / 71%**；我方 0.093 / 0.104 对 quad 0.356 / 0.379 ⇒ 只占 **26% / 27%**。两侧相乘才落到 1.13×/1.10× ⇒ **残差不是单一尺度，而是「quad 大小」与「uv 域占比」两个量组合出来的**。这解释了为什么所有单变量扫描（`spriteSizeCal` / `aoZoom` / 长度）都只能改一边、改不动形状。
r100.17 **`?dbgUv=1` 实测我方 uv 域（同刻）**：可见区内 `vUv.x` 跨度 **0.968**、`vUv.y` 跨度 **0.863**；折合每像素 uv 密度 u ≈ 0.00359/px、v ≈ 0.00262/px，**u/v = 1.37** ⇒ 我方 uv 映射本身是**各向异性**的（u 轴比 v 轴多铺 37%），这与 bbox 的宽高比偏差（我方 1.12 vs Unity 1.16）方向一致，是"我方更宽更方"的直接嫌疑。
r100.18 **本轮验收**：`npx vue-tsc --noEmit` exit 0；默认路径（不带任何调试开关）重抓 t=0.3 读数与改动前**逐位相同**（cover 0.01948 / bw 0.1494 / bh 0.1689）⇒ 调试补丁零产品影响。
r100.19 **下一步（指针）**：① 查 `tileTransform` / quad uv 映射为什么 u 轴 1.37 倍于 v 轴（嫌疑：`size3D` 下 u、v 用了不同的边长来源，或 UV 域按 `sizeX`/`sizeY` 各自缩放）；② 一旦 uv 各向异性消除，先看可见 bbox 是否自然收敛，再谈 quad 总尺寸；③ Unity 侧要拿 quad 足迹必须扩 `QuadProbe`（dump `renderer.transform.localToWorldMatrix` + `mesh.bounds` + 逐顶点世界坐标），不能再用 `c0..c3`。

## 8.r100c `?dbgUv=1` 逐行扫描：我方 quad 是「长轴指向屏幕深处」的楔形，不是矩形

r100.20 **实测口径**：`?dbgUv=1&bg=0&seed=1234`，solo idx4，t=0.3，1024²；R=vUv.x、G=vUv.y。逐行扫描（每 40px）：

  | y | 该行 quad 的 x 区间 | 宽度 px | u@左缘 | u@右缘 | v@左缘 |
  |---|---|---|---|---|---|
  | 400 | 424–703 | 279 | 0.996 | 0.0 | 0.255 |
  | 480 | 379–658 | 279 | 0.996 | 0.0 | 0.671 |
  | 560 | 358–613 | 255 | 0.855 | 0.0 | 0.996 |
  | 640 | 427–568 | 141 | 0.365 | 0.0 | 1.0 |
  | 720 | 497–523 | **26** | 0.055 | 0.0 | 1.0 |

r100.21 **判读**：`uv` 在**两个轴上都是完整的 0…1**（不是子域、不是重复平铺），`spriteSizeCal`/`aoZoom` 那类"域缩放"假设可以排掉。真正的问题是**形状**：同一颗 quad 在屏上从 279px 宽收到 26px（10.7× 收缩）⇒ 长轴指向**屏幕深处**（透视楔形），只有一个顶点区接近视线垂面。这与 `stretched_bb_particle_vert.glsl.ts` 的 `applyUnityStretch`（`longAxis = normalize(normalMatrix*(0,0,-1))` = 视空间里的世界 −Z、短轴 `cross(viewDir,longAxis)` 恰好是 `(0.514,−0.857,0)`，与 Unity 侧那个宽度轴一致）**自洽**——几何公式本身与 Unity 同构，但落地位置/尺度不同。

r100.22 **与 Unity 的两处矛盾（登记为待判据，不写成结论）**：
  - **尺度**：我方 quad 足迹 0.3555×0.3789（r100.14）vs Unity 按角点投影推的 0.155×0.189 ⇒ 我方大 **2.3× / 2.0×**。
  - **质心方向相反**：若按"我方 quad 比 Unity 更靠近相机"解释 2.3× 的尺度差，我方质心应当比 Unity **更远离画面中心**；实测却相反——Unity 质心 (451,475) 距中心 (61,37) px，我方 (475,494) 只距 (37,18) px。⇒ **"我方更近 / Unity quad 更远"这条深度解释与质心方向矛盾，不能采纳**。
  - 结论：Unity 的 quad 世界位置与朝向**仍然不可靠**（`c0..c3` 是相对粒子偏移、`[PXEDGE]` 与画面自相矛盾，见缺口 43），在拿到 `renderer.transform.localToWorldMatrix` + 逐顶点世界坐标之前，**不能再用它推我方该不该偏移/缩放**。

r100.23 **本轮不做几何改动**（纪律：A/B 不允许变差、不许用系数凑）。已确认可排除的：uv 域（两轴都是完整 0..1）、相机（同机位逐字相同）、颜色/峰值/掩膜均值（r99g 全等）、单变量标量系数（`spriteSizeCal`/`aoZoom`/长轴长度全部无效）。

r100.24 **下一步指针（唯一正确的顺序）**：
  1. 扩 `QuadProbe.cs`：dump `rend.transform.localToWorldMatrix`、`mesh.bounds`、逐顶点**世界**坐标（不要 `-p0`）、以及 `rend.transform.position/rotation`；同时打印 `BakeMesh` 前后 `mesh.vertexCount`。目的：把 Unity quad 的世界四角**第一次真正量准**（解缺口 43）。
  2. 拿到之后与我方 `?dbgConst=1` 足迹做**同口径**比对（都用世界四角投影，不用可见 bbox）。
  3. 若世界四角一致而可见区不一致 ⇒ 问题在遮罩/alpha 域（回到 uv 侧）；若世界四角就不一致 ⇒ 按差值改 `applyUnityStretch` 的锚点/尺度来源。

---

## 8.r100d 拉伸 quad 的锚点实证（P2-8 / 缺口 43 收口 + 新增缺口 44/45）

r100d.1 **世界四角复核（权威口径）**：用 `.qa-p29\proj-quad.py`（fov 46、方形 1024²、cam `9.0909,5.4545,32.8277` → target `0,0,4.04`）把 `[QUADW]` 的 `w0..w3` 重投影：`c0(643.1,587.3,d37.14) c1(730.0,487.7,d56.23) c2(645.8,338.2,d56.23) c3(515.6,360.9,d37.14)` ⇒ **bbox 214.4×249.1 px = 0.2094×0.2433，H/W 1.162**。**r100.22 里那条「Unity 投影 0.155×0.189」已确认是算错的**，以本节为准。

r100d.2 **锚点开关落地（默认不生效）**：`stretched_bb_particle_vert.glsl.ts` 新增 `uniform float uStretchAnchor`，顶点公式改为 `(position.x + 0.5 + uStretchAnchor) * longAxis * (size.y * lengthFactor)`；`SpriteBatch.ts` 在 `uStretchZeroSpeed` 之后同点装配该 uniform，值取 URL `?stretchAnchor=<f>`（缺省 0）。**理由**：`[QUADW]` 的四角相对粒子 z ∈ [−13.49, −33.83]，我方 [0, −20.34]，长度相同（20.342），只差沿长轴 −13.49 = 20.342 × **0.663**。

r100d.3 **A/B（`?stretchAnchor=0.663&dbgConst=1`）**：我方完整 quad 足迹 = **0.2090×0.2432，H/W 1.164**，对 Unity 真实四角投影 0.2094×0.2433 / 1.162 ⇒ **宽差 0.2%、高差 0.04%、纵横比差 0.002**。几何锚点这条**已被实证闭合**（不是靠指标凑出来的，是四角投影对四角投影）。

r100d.4 **着色不变校验**：同一 A/B 下 `peak 0.1622`（Unity 0.1622）、`maskMean 0.0751`（Unity 0.0750）逐位不变 ⇒ 锚点平移**没有**改动着色/alpha 分布，只是换了 quad 的落位。同时 `qa-perframe` 的 `maskMean` 是「mask 像素上的亮度均值」，对整体按比例缩放**天然不变**，因此它**不能**用来判尺度（r99g 那次"完全一致"只在着色维度成立，与尺度无关）。

r100d.5 **时间无关性**：`QuadProbe` 在 t=0.1 / 0.6 各跑一次，四角与 t=0.3 **逐位相同**（`w0 z=-2.847/-2.841/-2.845`、`boundsSize` 恒 `(4.116,6.86,20.342)`、`rendPos` 恒 `(0,0,10.64)`）⇒ idx4 尺寸恒定（`[SIZEOL] enabled=False`），锚点**不是时间/尺寸的函数**，本系统内只能得到一个比值。比值为 **0.663 ≈ 2/3**，来源参数未定位 ⇒ 登记**缺口 44**。

r100d.6 **新增缺口 45（内容占比差）**：quad 矩形已逐位对齐后，可见内容仍小于 Unity——同口径 bbox 我方 **57×74 px**（占 quad 26.6% / 29.7%）vs Unity **83×97 px**（占 38.7% / 39.0%），线度 **1.46× / 1.31×**；形态上我方是更细的斜向斑、Unity 是圆斑（内容 H/W 我方 1.30 vs Unity 1.17）。由于两侧 quad 矩形相同、`[UV0]` 与 `?dbgUv` 都实测 uv 两轴为完整 0…1、图集同源（r94），"同矩形同 uv 同贴图 ⇒ 同内容"这一环**被人眼与读数同时否掉**，因此剩余差只可能落在**贴图内容域**（tile 内容/`mapTransform`/alpha 窗口），与拉伸几何无关。⇒ 缺口 45 是 P2-8 idx4 的**最后一项**，下一轮从这里入手，不再动 `applyUnityStretch`。

r100d.7 **回归**：默认路径（无 `stretchAnchor`）重抓读数与改动前**逐位相同**（`cover 0.0074 / maskMean 0.0749 / peak 0.1622 / bbox 0.093×0.104`）；`npx vue-tsc --noEmit` **exit 0**。

r100d.8 **本轮仍未采纳 `stretchAnchor=0.663` 为默认**：虽然四角对四角完全吻合，但 0.663 这个常数来自一次拟合读数、其参数来源未解（缺口 44），且默认开启会让可见区从 1.12× 变成 0.68×（形态上更差）。按 §9.3 与"必须有形态证据"，**先把缺口 45 解掉再回头定锚点的默认值**——若 45 解掉后可见区与 Unity 一致，则锚点即为真语义，再开默认。

---

## 8.r100e 贴图内容域取证（缺口 45 收敛 + 工具缺口 46/47）

r100e.1 **我方实际被采样的主体贴图**：新写 `.qa-p29\qa-tex.mjs`（CDP 遍历 uberfx 材质，dump `map`/`mapTransform`/`uDisolveMap`/`uDetailMap` 并把贴图导成 8× PNG）。idx4 那一族是 **64×64 / ClampToEdge / LinearFilter / `mapTransform` 单位阵**，与 Unity `[MATF]` 的 `mainTex=64x64` 一致；`uDisolveMap`/`uDetailMap` 也是 64×64。

r100e.2 **贴图内容本体是纯径向高斯，不是环**：`py .qa-p29\texstat.py` 对 64×64 取极坐标平均，RGBA 同步单调下降 —— `r=0:255 / 6:198 / 12:126 / 18:62 / 22:28 / 26:0.9 / 30:0`（alpha 与 RGB 同值）。核心到 0 的半径 ≈ 26 px = **40% 的半宽、81% 的直径**。⇒ 贴图内容在 quad 上**理应**铺到约 80%，实测只有 26%–30%，差 2.7×，这条不可能是"贴图本身小"。

r100e.3 **径向剖面（同口径 `radial2.py`，thr 12）**：r=0/10/20/30/40/50/60 时 Unity `75/62/45/30/20/15/13`，我方 `71/49/29/21/15/None/None` ⇒ 我方**尾部衰减更快**（r=10 时只有 0.79、r=20 0.64、r=40 0.75）且**在 48px 处归零**，Unity 一直有值到 60px。蓝占比两侧恒 0.57（色相未变）。⇒ 缺口 45 的形状是"**同一峰值、更陡的尾部**"，不是色相也不是整体增益。

r100e.4 **排除项（逐个单变量实测，读数逐位不变）**：`?alphaGate=0`、`?dbgNoAo=1`、`?softOff=1`、`?dbgNoDissolve=1`、`?erosionW=2`、`?erosionW=0`、`?dbgAlpha=1`、`?noAlphaOv=1` 八档全部与基线**逐位相同**（`cover 0.0028 / maskMean 0.0751 / peak 0.1622 / bbox 0.056×0.072`）。其中 `?alphaPow` 是活的（pow=2 时 peak 0.1622→0.0811、bbox 0.036×0.048；pow=0.5 时 peak 0.2315） ⇒ URL 管线正常，**是那八个开关本身对 idx4 无效**。

r100e.5 **工具缺口 46（新）**：`?dbgAlpha` / `?dbgNoDissolve` / `?erosionW` / `?dbgNoAo` / `?noAlphaOv` 的 define 与 uniform 全部在 `applyUberfx()` 的 `if (!uf) return;` **之后**（`uberfxMaterial.ts` L109 之后），对没有 uberfx 通道配置的层（idx4 就是）静默无效——与 r100b 修掉的 42 同源，只是那三个开关没跟着搬。

r100e.6 **工具缺口 47（新）**：为量"遮罩本身铺多宽"新增 `?dbgTexA=1`（画主体贴图 alpha 当灰度）。define 注入已做在 r100b 同一处（`uberfxMaterial.ts` L96-103 之后），`qa-mat` 复核**确实注入到 9 个材质**，但出图与基线**逐位相同**（`0.056×0.072`）⇒ 块没被执行。两个分支（`UBERFX_CHANNEL` 内、channel 门控外兜底）都写了，仍不生效，**原因未定位**；在它生效前，缺口 45 的"遮罩铺开度"这条读数拿不到。

r100e.7 **本轮不改产品路径**：`stretchAnchor` 默认仍 0；新增的都是诊断 define/脚本。回归：默认路径读数仍为 `cover 0.0074 / maskMean 0.0749 / peak 0.1622 / bbox 0.093×0.104`（与 r100d 同值）。

r100e.8 **下一步**：① 先让 `DEBUG_TEXA`（或等价手段）真的跑起来，拿到"遮罩在 quad 上的铺开度"这一个数；② 若铺开度≈80% ⇒ 变窄发生在 alpha 之后（`UBERFX_DISSOLVE` / soft / `uAlpha`），届时必须先解缺口 46 才能单变量；③ 若铺开度≈30% ⇒ 是 `vUv`/`mapTransform`/图集裁切，回到贴图域改。**顺序不能反**。

---

## 8.r100f 根因定案：主贴图遮罩被重复乘进颜色（亮度 ∝ 遮罩²）

r100f.1 **工具缺口 47 已解**：`?dbgTexA` 的 define 版本确实进了 `material.defines`（`qa-mat` 复核 9 个材质）但**程序不重编译**，uniform 版本也一样（`applyUberfx` 注入了、真正被绘制的那颗 `ShaderMaterial` 里根本没这个 key，GL 取默认 0）。**装配点必须在 `SpriteBatch.ts` 创建 ShaderMaterial 处**（与 `uStretchZeroSpeed`/`uStretchAnchor` 同一处）。改到那里后 `?dbgTexA=1` 立刻生效，读数与"临时强制 `#if 1`"逐位相同 ⇒ 这条闭合。

r100f.2 **遮罩铺开度（`?stretchAnchor=0.663&dbgTexA=1`）**：我方主体贴图的 alpha 在 quad 上铺开 **0.108×0.142**（= quad 的 **52%/58%**），峰值 **0.996**；径向到 r=80 仍有值。⇒ 遮罩本身**比 Unity 的可见区还宽**，变窄不在遮罩、也不在 uv 域。

r100f.3 **比值剖面（我方最终 / 我方遮罩，按半径）**：`0.180 / 0.166 / 0.147 / 0.128 / 0.110 / 0.093 / 0.077 / 0.064 / 0.053 / 0.045 / 0.038 / 0.030 / 0.024 / 0.018`（r=0…65 步长 5）—— 单调塌陷。**归一化后的形状**：Unity 最终 `1.00/0.97/0.89/0.79/0.69/0.58/0.48/0.39/0.30/0.23/0.17/0.13/0.09` 与我方**遮罩** `1.00/1.00/0.96/0.87/0.77/0.67/0.56/0.45/0.35/0.26/0.19/0.13/0.09` 几乎重合 ⇒ **Unity 最终亮度 ∝ 遮罩¹，我方 ∝ 遮罩²**：`tile_fragment` 的非通道分支 `diffuseColor *= texelColor` 把灰度遮罩**同时乘进 rgb 与 alpha**，各乘一次。

r100f.4 **单变量验证 `?noColorMask=1`（撤掉颜色侧的遮罩、只留 alpha 侧）**：`peak 0.1624`（Unity 0.1622）、`maskMean 0.0792`（0.0750）、`cover 0.0062`（0.0058）、bbox **0.082×0.107**（Unity 0.081×0.095）；`shape.py` 阈值扫描 B/A 从 **0.676/0.764** 变成 **0.919/1.032**。**径向剖面 r=0…50 与 Unity 逐点差 ≤7%**（`1.02/1.02/1.04/1.05/1.06/1.07/1.07/1.06/1.05/1.02/0.99`），r=65 时 0.91。⇒ **缺口 45 的机制已定案**：遮罩重复相乘。

r100f.5 **本轮仍不采纳为默认**：这是着色语义改动（`_MainTextureChannel` 链的行为），必须先在多 preset 上做 A/B 确认不变差。`?noColorMask=1` 与 `?dbgTexA=1` 都是默认关的诊断开关；`uNoColorMask` 与 `uDbgTexA` 一律在 `SpriteBatch.ts` 装配。

r100f.6 **回归**：默认路径读数仍 `cover 0.0074 / maskMean 0.0749 / peak 0.1622 / bbox 0.093×0.104`（逐位不变）；`npx vue-tsc --noEmit` exit 0。

r100f.7 **下一步**：① 用 `?noColorMask=1` 在 `1_speed_buff_loop_solo_cam46` / `aoe_spear_sword_blue_solo_cam46` / `silver idx12` 三处跑 A/B，量 `meanLum/cover/bbox` 相对 Unity 的偏差是否整体变小；② 全部不变差才翻默认，并保留 `?legacyColorMask=1` 回退；③ 翻默认后重跑门禁三件套（`qa-trace` / `vite build`）。

## 8.r100f 跨 preset 回归（`?noColorMask=1`）

r100f.8 **结论：该开关在其它层上是惰性的，只对 idx4 一类"灰度遮罩贴图"生效。**
- `silver_shootingstar` idx12（`Clair_Coaster_Offset`，P1-5 真值层，30 帧 t=0.2…6，1024²，cam/target/fov 取自 `run.json`）：两变体 **30/30 帧逐位相同**；`--list` 显示该层 `mapTex: ""` ⇒ 无贴图、不走 `USE_MAP` 分支。
- `holy_trail` idx17（`FuzzAdd_Soft`）/ idx18（`Smoke_loop_flipbook_thingy_alpha_soft`），t=0.3：两变体 **逐位相同**（idx17 `cover 0.0157 / peak 0.1685 / bbox 0.142×0.142`，idx18 `cover 0.0055 / peak 0.9790 / bbox 0.089×0.092`）；idx18 同帧 `shape.py`(thr2) B/A 恒 `0.760/0.772`。
- 只有 idx4（`FuzzAdd_Soft` 里那族 64×64 灰度高斯主贴图）被改变，且如 r100f.4 所述把径向曲线拉回 Unity ±7%。

r100f.9 **因此不能直接翻默认**：`diffuseColor *= texelColor` 是**通用**做法，对"彩色贴图"是对的（颜色必须来自贴图）；只有在"贴图当遮罩用、alpha 与亮度同源"时才应只乘 alpha。**翻默认的前置条件是加 CPU 侧贴图判定**：装配材质时抽样贴图，若「rgb 三通道近似相等且 a ≈ 亮度」则判为遮罩贴图 ⇒ 设 `uMaskColorMul=0`，否则保持 1。这样彩色特效零风险。

r100f.10 **下一步（唯一主线，按序）**：① 在 `SpriteBatch.ts` 加贴图灰度/遮罩判定并接 `uMaskColorMul`（`?legacyColorMask=1` 强制回旧行为）；② 用 idx4 复跑确认仍 ±7%，用 silver idx12（30 帧）+ idx17/18 确认逐位不变；③ 全绿才翻默认并重跑 `qa-trace` / `vite build`。

## 8.r100f 采纳：遮罩贴图自动判定（`uMaskNoColor`）

r100f.11 **实现**：`SpriteBatch.ts` 装配材质时抽样主贴图（8×8 缩略），判据「rgb 三通道差 ≤10 **且** alpha 与亮度差 ≤12 **且** 存在 a>8 的像素」⇒ 判为遮罩贴图，`uMaskNoColor=1`。着色器侧改为

```
diffuseColor.a *= texelColor.a;              // alpha 侧永远乘（与原行为一致）
if ( uMaskNoColor <= 0.5 ) diffuseColor.rgb *= texelColor.rgb;   // 只有彩色贴图才乘 rgb
```

缺失该 uniform 的路径（`trail_frag` 也用同一 chunk、不装配）GL 取 0 ⇒ **自动保持旧行为**，零风险。回退：`?legacyColorMask=1` 强制 1；`?noColorMask=1` 强制 0（调试）。

r100f.12 **A/B（同帧同口径，1024²、bg=0、seed=1234、cam `9.0909,5.4545,32.8277`→`0,0,4.04`、fov46、`?stretchAnchor=0.663`）**
| 变体 | meanLum | cover | maskMean | peak | bbox |
|---|---|---|---|---|---|
| Unity idx4 t=0.3 | 0.0006 | 0.0058 | 0.0750 | 0.1622 | 0.081×0.095 |
| 新默认（自动判定） | 0.0006 | 0.0062 | 0.0792 | 0.1624 | **0.082×0.107** |
| `?legacyColorMask=1`（旧） | 0.0003 | 0.0028 | 0.0751 | 0.1622 | 0.056×0.072 |

`shape.py`(thr2) B/A 由 **0.676 / 0.764** → **0.919 / 1.032**；径向剖面 r=0…50 与 Unity 逐点差 ≤7%（旧账 r=50 只有 0.23×）。四个 bbox 里只有高度仍偏大 12.6%（Unity 0.095 vs 我方 0.107），登记为残余。

r100f.13 **零回归验证**
- `silver_shootingstar` idx12（P1-5 真值层，30 帧 t=0.2…6）：新默认 vs 旧默认 **30/30 帧逐位相同**（`diff` 计数 0）。
- `holy_trail` idx17（`FuzzAdd_Soft`）/ idx18（`Smoke_loop_flipbook…`）t=0.3：新默认 vs 旧默认 **逐位相同**（这两层 `mapTex` 为空/非灰度遮罩，判定走旧路径）。
- `?legacyColorMask=1` 在 idx4 上复现旧读数（`0.0028 / 0.0751 / 0.1622 / 0.056×0.072` 逐位相等）⇒ 回退开关有效。

r100f.14 **门禁**：`vue-tsc` exit 0；`node tools/qa-trace.mjs` → rows 1905 / {一致 1779, 派生 104, 无出处 22} / diffs 0；`npx vite build` ✓（`index-jihg0bYU.js` 1,523.78 kB / gzip 427.26 kB、`index-KZkp_9Hb.css` 35.90 kB）。

r100f.15 **残余（如实登记）**：① idx4 bbox 高度仍偏大 12.6%（宽度差 1.2%、H/W 1.30 vs 1.15）；② 缺 `stretchAnchor` 默认（缺口 44，0.663 来源未解，故 A/B 用 `?stretchAnchor=0.663`、默认路径会回到旧足迹 1.12×）；③ 只在 t=0.3 单帧验证，未做多时间点。**P2-8 由 🟡 降为「颜色链路闭合、仅余足迹默认值」**，不整项结案。

## 8.r100g 缺口 44 改判：锚点不是常数，是「固定锚点」（附 5 组反例）

r100g.1 **动机**：r100d 留下 `stretchAnchor=0.663 ≈ 2/3` 的来源未解。本轮一次性跑 `QuadProbe` 全层（`-vfxOnly Holy_Trail -vfxTime 0.3` 不带 solo，18 层全出），对每个 `mode=Stretch` 层算「quad 相对粒子的起点偏移 / 长度」。

r100g.2 **实测表（t=0.3，绝对坐标，长度取 quadEdge 的 z 边）**

| 层 | size3D | L | 粒子 p0.z | quad 相对 z 区间 | 起点偏移 | 比值 |
|---|---|---|---|---|---|---|
| idx4 FuzzAdd_Soft | True | 20.342 | 10.64 | −13.49 … −33.83 | −(−13.49)=13.49（粒子在前） | **0.663** |
| idx5 FuzzAdd_Soft | True | 11.121 | 3.03 | −3.03 … −14.15 | 3.03 | **0.272** |
| idx6 FuzzAlpha_Soft | True | 7.311 | 1.56 | −1.56 … −8.87 | 1.56 | **0.213** |
| idx9 DemonCore_Flare_add_soft | True | 4.000 | −1.01 | +3.41 … −0.59 | −3.41 | **−0.853** |
| Embers idx1 Flecks_Shiny_Additive | False | 0.152 | (2.03,1.2,−1.6) | −0.03 … +0.05 | ≈0 | **≈0.0** |

⇒ **四个非零样本给出 0.663 / 0.272 / 0.213 / −0.853，无公共常数。r100d 的"0.663 是某种比例常量"假设被推翻。**

r100g.3 **更强的规律**：把这些相对值换到世界坐标（`+ p0.z`），**quad 的世界起点**是
- idx5：`3.03 + (−3.03) = 0.000`
- idx6：`1.56 + (−1.56) = 0.000`
- idx4：`10.64 + (−13.49) = −2.845`
- idx9：`−1.01 + 3.41 = +2.400`

⇒ 前两层起点正好落在 **z=0**（发射器原点），另两层落在别的固定点（−2.845 / +2.40）。**这不是"粒子相对比例"，而是"quad 被钉在某个世界锚点上、再沿长轴向后铺 L"**。因此当前 `stretchAnchor` 用「长度倍数」表达本身就是错的量纲：真正要复刻的是「起点世界坐标」，不是长度的百分比。

r100g.4 **处置**：`?stretchAnchor` 维持默认 0（产品路径不动），缺口 44 描述改为「StretchedBillBoard 的 quad 起点锚定点语义未知」。**不得再把 0.663 当成通用常数**——它在 idx5/idx6/idx9 上分别是 0.272/0.213/−0.853，硬套会把这几个层的 quad 全部推飞。

r100g.5 **下一步（唯一主线）**：以 idx5（L=11.121、起点世界 z=0）为最小样本做时间扫描 `t=0.1/0.3/0.6`，看 quad 世界起点是否随时间移动：
- 若恒为 0 ⇒ 起点 = 系统根（静态锚点），实现侧应在「系统根的世界位置」铺 quad，而非在粒子上；
- 若随粒子移动 ⇒ 起点 = 粒子出生点/上一帧位置，需按速度积分反推。
拿到这条判据再决定 `stretchAnchor` 换成什么量纲，才谈默认值。

r100g.6 **idx5 时间扫描（判据已跑）**：`t=0.1` 与 `t=0.6` 两帧，`p0.z = 3.03 / 3.04`、quad 相对起点 `−3.03 / −3.03` ⇒ **世界起点恒在 ≈0**（3.03−3.03 / 3.04−3.03）。即该偏移是**每层固定的静态几何量**，既不随时间变、也不等于 `p0.z`，更不等于长度比例。⇒ 「比例常数」假设正式作废，`stretchAnchor` 这种「长度百分比」量纲本身不成立。

r100g.7 **两条候选解释（都还没证据闭合，不许先改代码）**：
- H1「quad 起点 = 粒子真实位置」：Unity 的 `p0` 报的是**系统根**（`p0.x=p0.y=0` 与 billboard 层 p0 恰为 quad 中心这两种情况并存），真正粒子位于 quad 起点。若成立，则缺口 44 不是几何锚点问题，而是**我方粒子位置偏了 13.49**，修的地方在粒子生成/尺寸，不在 quad。
- H2「quad 起点 = StretchedBillBoard 的固定 pivot」：Unity 用 `local z ∈ [−k, −(k+1)L]` 铺 mesh，k 由该层的 `size3D`/轴构造决定。若成立，则实现侧要给每层算 k，而 k 无闭式，需要引擎侧语义。
两案的判别点一样：**必须区分「渲染器位置」与「粒子位置」**。

r100g.8 **下一步（唯一主线）**：扩 `QuadProbe` 输出 `[PLOC]`——`ps.GetParticles()` 里前 4 个粒子的 `position`（模拟空间）与 `ps.LocalToWorldMatrix` 变换后的世界坐标，**与 `[QUADW]` 的 `rendPos` 分开打印**。拿到「粒子世界坐标 vs quad 起点世界坐标」的同帧对照，就能一眼判定 H1 还是 H2：
- 若 粒子世界 z ≈ quad 起点 z ⇒ H1，改粒子位置；
- 若 粒子世界 z ≈ `p0.z` 而 quad 起点 ≠ 粒子 ⇒ H2，改 quad 起点。

r100g.9 **H1 已排除（代码级证据）**：`QuadProbe.cs:112-113` 里 `p0 = buf[0].position`，且 `if (simulationSpace != World) p0 = ps.transform.TransformPoint(p0)` ⇒ **`p0` 就是第 0 颗粒子的世界坐标**，不是渲染器根。所以「quad 起点 ≠ 粒子」是引擎侧事实，缺口 44 落在 **H2**：拉伸 quad 相对粒子有一个**每层各不相同的静态 z 偏移**。

r100g.10 **偏移不像任何已测量量的函数**：把四个样本的偏移量（idx4 13.49 / idx5 3.03 / idx6 1.56 / idx9 −3.41）分别对 L（20.34 / 11.12 / 7.31 / 4.00）、对 `startXY` 的 x 分量（8 / 2.74 / 4.39 / 0.2）、对粒子 z（10.64 / 3.03 / 1.56 / −1.01）做比，**三个比值都无公共系数**。唯一自洽的读法是「quad 起点 = 粒子世界 z − 某个固定 z」，而该固定 z 恰好等于「发射器原点」的候选值（idx5/idx6 落在 0、idx9 落在 +2.40、idx4 落在 −2.845）——这仍待验证，不采纳。

r100g.11 **UberFX 无 shader 源码可查**：`Assets` 下只有 `Assets/Debug/UvProbe.shader` 一个手写 shader，UberFX 全是 ShaderGraph 生成的 `.asset`，**读不到顶点代码** ⇒ 该语义只能靠探针反推，不能靠读源码。

r100g.12 **处置与判据**：`stretchAnchor` 保持默认 0（产品路径不动）。缺口 44 定稿为「StretchedBillBoard 的 quad 相对粒子存在每层不同的静态 z 偏移，量纲不是长度比例」。下一步必须先回答「我方粒子世界坐标是否等于 Unity 的 p0」：用 `?dbgConst=1` 抓全 quad 足迹，把四角投影回世界 z 与 Unity `[QUADW]` 的 `w0..w3` 对照；粒子若同位，则纯属 quad 锚点问题（需按层建偏移表，不可当常数）；若粒子异位，则先修粒子。

## 8.r100h `idx12` 探针定性 + 缺口 44 再收窄

r100h.1 **`idx12 Clair_Coaster_Offset` 是 `mode=Mesh` 层，且 `GetParticles()` 恒空**：对 `Silver_ShootingStar -vfxSoloIndex 12` 跑两次 `QuadProbe.Run`，采样点 `t = 0,1,2,3,4,5,6`（第一次被 PowerShell 区间步进 1 变成整数）与 `t = 0.2,0.4,…,2.0`（第二次显式格式化）两轮，**每一条 `[QUAD]` 都是 `particles=0 verts=0 curSize=0 boundsSize=(0,0,0)`**。⇒ 该层的可见内容**不是粒子 quad**产生的，粒子路径的探针在它身上结构性测不到东西；P1-5/P1-7 的 cover 3.5× / 亮度 1.65× / bw 小 25.6% 不能再用 `[QUAD]` 口径解读。日志：`.qa-p28\logs\qp-silver-count.log`、`qp-silver-count2.log`。

r100h.2 **新缺口 48**：缺少「非 quad 渲染（Mesh / Trail / Ribbon）层」的几何探针。现有 `QuadProbe` 只覆盖 `ParticleSystemRenderer` 的粒子缓冲，`mode=Mesh` 且缓冲为空时无从取几何。修它之前，idx12 的任何改动都没有 A/B 依据，**P1-5/P1-7 在缺口 48 修好前冻结**（不再盲调）。

r100h.3 **缺口 44 假设再收窄（否证）**：把 `Holy_Trail.prefab` 的变换表拉出来（`m_LocalPosition` 全表：`0` 为主，另有 `z=2.57 / -1.01 / 4.04 / -11.88 / 11.65`），并对 18 个 ParticleSystem 的 `m_Position`（Shape/Initial 偏移）做全量检索，**全部为 `{0,0,0}`**。⇒ 「quad 起点 = 发射器原点 + 形状偏移」不成立：`idx4` 的 `-2.845`、`idx9` 的 `+2.40` 在 prefab 里找不到任何对应常量；`idx5/idx6` 的 `0` 只是恰好等于「全零」这个默认值，不构成证据。

r100h.4 **目前唯一未被否证的读法**：`quad 起点 = 粒子世界 z − k`，且 `k` 与 `L` 无关、与 `p0` 无关、与 prefab 几何无关（四样本 `13.49 / 3.03 / 1.56 / -3.41`）。证据面已覆盖代码（`QuadProbe.cs:112-113`）、时间（`idx5` t=0.1/0.3/0.6）、场景图（本轮 prefab 全表）三条线，**仍无闭式**。

r100h.5 **处置不变**：`stretchAnchor` 保持默认 0（产品路径不动）。缺口 44 从「H2 每层静态偏移」进一步定为「**每层静态偏移，且不是发射器几何量**」。剩下可试的最后一条：`k` 是否等于 `速度积分(0→t)` 的**位移量**（即 `p0 − 出生位置`）。该判据需要一次能改变位移的对照——Unity 侧改 `startSpeed` 或 `velocityOL` 后重测 `[QUADW]`，若 `k` 随位移同步变化即可确认；不能改 prefab 时，此路为止。

r100h.6 **台账状态**：看板仍 **25 ✅ / 3 🟡**（P1-5、P1-7、P2-8）。本轮无代码改动、无采纳，仅新增缺口 48 与上述否证，`HEAD` 之后只提交文档。

## 8.r100i quad 落位复核 + 内容各向异性分解

r100i.1 **`proj-quad.py` 有 X 符号错（新缺口 49）**：`.qa-p29\proj-quad.py` 把 Unity `[QUADW]` 四角投到 `x ∈ [515.6, 730.0]`，但 Unity 该层真值帧的内容落在 `x ∈ [413, 488]`——**内容整个在投影 quad 之外**，物理上不可能。把投影的 x 项取反（`.qa-p29\proj-quad2.py`）后得 `x ∈ [294.0, 508.4]`、`y ∈ [338.2, 587.3]`，quad 中心 `(401.2, 462.7)`，**该区间恰好含住 Unity 内容**（x 413..488 ⊂ 294..508 ✓）。⇒ Unity `[QUADW]` 的 x 轴向与 three 的相机右矢反号，`ROADMAP §8.r100d.ⓐ` 里那组 `515.6..730.0 / 0.2094×0.2433` 的 **x 区间是镜像错的，尺寸与 H/W 不受影响**。

r100i.2 **锚点闭合升级为「尺寸+落位」**：`?stretchAnchor=0.663&dbgConst=1` 抓 idx4 实心 quad（`.qa-p28\r100i-solid`），阈值 40 得 `x ∈ [294,507] w=214`、`y ∈ [338,586] h=249`、质心 `(400.5, 462.0)`。对镜像后的 Unity 投影：`w=214.4 / h=249.1`、中心 `(401.2, 462.7)` ⇒ **尺寸差 ≤0.2%、落位差 ≤1.2px**。r100d 当时只验了尺寸、没验位置（位置被错投影掩盖），本轮补齐。

r100i.3 **新工具 `.qa-p29\axis.py`**：对实心 quad 帧做 PCA 取「质心 + 长轴 θ」，再把待测内容的每个像素投影到长轴/短轴上，输出占用区间占 quad 全长的比例。用来把 bbox 差拆成「沿长轴多出尾巴」还是「短轴更宽」。

r100i.4 **残余差是各向异性的（沿长轴，不是短轴）**：同一实心 quad 基准下（`thr=14`），Unity 内容 `长轴 0.364 / 短轴 0.554`，我方（`?stretchAnchor=0.663&bg=0`）`长轴 0.428 / 短轴 0.515` ⇒ **长轴 +17.5%、短轴 −7.0%**。即 bbox 的 `+12.6%` 高度差几乎全来自**沿 quad 长轴方向的伸出**，横向反而略窄。⇒ 缺口 45 的残余不是「整体偏大」，是**沿长轴的 alpha 收尾不足**（近端/远端某一端衰减慢），下一步应查长轴方向的 uv→alpha 剖面，而不是继续调遮罩尺寸。

r100i.5 **A/B 抓帧的口径纪律（新缺口 50）**：同一时刻同一开关，`?bg=` 缺省（背景 `(5,5,8)`）时读数被系统性抬高：`cover 0.0085 / maskMean 0.0860 / peak 0.1829 / bbox 0.097×0.125`；加上 `?bg=0` 才复现 r100f 真值 `0.0062 / 0.0792 / 0.1624 / 0.082×0.107`（1.15–1.3× 膨胀）。Unity 批渲用的是 `-vfxBg "0,0,0"`，**我方 A/B 必须带 `?bg=0`**，否则 `qa-perframe` 的 BG 常量假设不成立。

r100i.6 **状态**：看板仍 25 ✅ / 3 🟡。本轮无产品代码改动；`stretchAnchor` 默认仍 0（0.663 只在单变量验证里用）。新增缺口 49（投影脚本 x 镜像）、缺口 50（A/B 必须 bg=0），缺口 45 残余改判为「沿长轴收尾」。

r100i.7 **长轴 alpha 剖面（20 段，新工具 `.qa-p29\axisprof.py`）**：以实心 quad 长轴 `L=258.4px`、`θ=-60.6°` 为基准分 20 段（`thr=14`）：
- Unity 内容只占 `u-frac 0.33–0.68`（峰在 `0.47–0.53`），两端为 0；
- 我方占 `0.28–0.72`，峰位一致；
- 关键段：`bin6 (u≈0.33) U=2165 / 我方=9602`（**4.4×**）；`bin13 (u≈0.68) U=5322 / 我方=7984`（1.5×）；峰段 `bin9–10` 两侧基本相等（1.01/0.95）；
- 总能量 `Unity 131602 / 我方 150450` = **1.143×**。
⇒ 我方沿长轴的 alpha 分布**整体更宽（两窯尾部都重）**，不是单窯拖尾；峰位与尺寸已对齐，差在**收尾斜率**。下一步对象很明确：长轴方向的 uv→alpha 映射（遮罩沿长轴被拉伸后的采样区间），不是整体尺寸。

## 8.r101 uv 域一致 + 双轴采样尺度开关（机制证据，不采纳默认）

r101.1 **uv 域两侧相同，问题不在 uv**：Unity `[UV0] t=0.3 idx=4` 打出 `p0=[0,1]x[0,1] c0=(0,1) c2=(1,0)`（四角 uv = 0..1），我方 `?dbgUv=1` 帧实测 quad uv 场也是 `u 0.000..1.000 / v 0.000..1.000`。把内容像素用 uv 查找表映回 uv 空间（新工具 `.qa-p29\uvmap.py`）：我方内容占 `u 0.239..0.776`、`v 0.239..0.776`（中位 0.478/0.506）⇒ **在 uv 空间是一个以 (0.5,0.5) 为心、半径约 0.27 的圆盘**，即主贴图本来就是各向同性高斯。⇒ r100i 的「长轴 +17.5%」不是 uv 域错，而是**两轴采样尺度不同**。

r101.2 **新增单变量开关（默认关）**：`?uvScaleU=<f>` / `?uvScaleV=<f>`，在 `tile_fragment` 的 `texelColor = texture2D(map, mapUv)` 之前对 `mapUv` 做「绕 0.5 缩放」（`>0` 才生效）。声明在 `uberfx_pars_fragment`（`uniform float uUvScaleU/uUvScaleV`），装配在 `SpriteBatch.ts` 的 Stretch 分支、`uMaskNoColor` 之后。**缺失该 uniform 的路径（billboard / trail）取 0 ⇒ 与改动前逐位一致**（刻意选的极性）。

r101.3 **开关活性 + 轴向归属**（`?stretchAnchor=0.663&bg=0`，idx4 t=0.3，baseline bbox `0.082×0.107`）：
- `uvScaleV=1.475` ⇒ `0.071×0.076`（高度 −29%、宽 −13%）⇒ **v ≈ quad 长轴**（θ=−60.6°，长轴在屏幕上主要落到高度方向）；
- `uvScaleU=1.475` ⇒ `0.069×0.104`（宽 −16%、高 −3%）⇒ **u ≈ 横向**；
- `uvScaleU=1.2` ⇒ `0.075×0.105`。三条都证明开关是活的，且轴向判对了。

r101.4 **双轴组合把四项指标全部压进 ±4.5%**：`?uvScaleV=1.227&uvScaleU=0.906` ⇒ `bbox 0.080×0.091`（Unity `0.081×0.095`）、`cover 0.0056`（0.0058）、`maskMean 0.0791`（0.0750）、`peak 0.1622`（0.1622）；`.qa-p29\axis.py` 长轴 `0.350`（U `0.364`）/ 短轴 `0.570`（U `0.554`）。

r101.5 **但这是拟合对，不是规则（按 §9.3 不采纳为默认）**：`1.227` 与 `0.906` 跟任何可测量的几何比都对不上（quad 世界长宽比 `20.342/4.116 = 4.94`、`length/size = 2.54`、`cross/size = 0.514` 都不是），所以只能登记为**机制证据**：「P2-8 的残余可由『主贴图沿长轴/横向的采样尺度』完整解释」，不能当参数写进产品路径。默认仍是「uv 采样 0..1 双轴等尺度 + `stretchAnchor=0`」。

r101.6 **零回归与门禁**：默认（不带 uv 参数）帧与 r100i 基准 `r100i-ctn-bg0/holy_trail_00.png` **SHA256 完全相同**（`F1950FE5…`），读数仍是 `0.0062/0.0792/0.1624/0.082×0.107`；`vue-tsc` exit 0；`npm run build` ✓（`dist/assets/index-4JHJoQ_S.js` 1,524.93 kB / gzip 427.73 kB）。

r101.7 **下一步（唯一主线）**：给这对系数找闭式。候选：(a) 该层 `size3D=True` 的「方形贴片保形」语义，uv 补偿量 = 贴片世界边长 / quad 各轴长度；(b) UberFXSG 的 `_MainTexture_ST`/`_MainTexturePanning` 之外的第四组变换；(c) Unity StretchedBillBoard 的 `lengthScale` 是"世界长度"而贴片按 `size` 铺 uv ⇒ 长轴 uv 增量 = `length/size`，与横向 `1` 不同。三条都要能推出 `1.227 / 0.906` 才算闭合；推不出就保持现状并如实登记。

## 8.r103 uv 顶点域实测：Unity uv0.x = 我方 + 0.523（机制成立，实现被否）+ 抓帧工具修正

r103.1 **抓帧工具缺口 53（先把尺子修准）**：`.qa-p28` 里那两轮 758×482 / 全灰的帧是本轮工具误用，不是渲染问题。
① `timesJson` 必须传**真实 .json 文件路径**；直接把 `{"times":[0.3]}` 内联传进去，`tools/qa-layer-shot.mjs` 会把它当 `size` 解，`Number(...)` 得 NaN ⇒ 窗口 `-window-size=NaN` 被 Chrome 忽略（回落到 800×600）、`engine.resize()` 把画布尺寸算成 0 ⇒ 全灰帧、时间还悄悄退回默认 0.8。
② 预设载入后视口会重建，`window.__fastvfx_engine` 变成**过期引用**（canvas 已脱离 DOM，`parent.clientWidth = 0`），必须用 `window.__fastvfx_getEngine()`。
③ 修法：不再依赖页面布局与截图——覆盖 parent/canvas 的 `clientWidth/clientHeight` 让 `engine.resize()` 自己算到方形，抓帧改成 `S.playing=false; e.renderFrame(t); e.canvas.toDataURL()` 同一调用栈取画布缓冲。
④ 校验：新路径抓的默认帧读数与 r100i 基准**完全一致**（`peak 0.1624 / cover 0.0062 / maskMean 0.0792 / bbox 0.082×0.107`），尺寸 1024×1024 ⇒ 尺子换法不改读数。

r103.2 **Unity uv 顶点域拿到真值（缺口 51 撤销）**：`UvProbe` 的通道参数是 `-vfxUvCh` / `-vfxUvScale`（`-vfxMatProp` 对探针材质无效是**用法错**，不是工具缺陷；`Assets/Debug/UvProbe.shader` 明确写 `_ProbeCh: 0=w 1=z 2=x 3=y`）。按 `ch=2`（uv0.x）/`ch=3`（uv0.y）、`scale=1` 各渲一帧（`.qa-p28\r102-uvU-unity` / `r102-uvV-unity`），alpha 出现 256 级、覆盖 58424 px ⇒ 探针真正生效。

r103.3 **逐像素线性拟合（剔除 alpha 饱和区，n=15521）**：
- `u`：`unity = 0.9996 * ours + 0.5230`（斜率 1.000）⇒ Unity 的 uv0.x 区间是 `0.523..1.523`，我方 `0..1`；
- `v`：`unity = 1.0000 * ours + 0.0000` ⇒ **v 两侧逐位同一**。
⇒ 差异只在 u，且是**纯平移**、不是缩放（这也直接判死 r101 的"双轴采样尺度"当量纲：尺度差斜率不会是 1.000）。

r103.4 **把平移做成采样开关 ⇒ 实测变差，实现被否**：新增 `?uvOffsetU=<f>` / `?uvOffsetV=<f>`（`tile_fragment` 在 `texture2D` 前 `fract(mapUv + offset)`；`uniform float uUvOffsetU/uUvOffsetV` 在 pars 声明；装配在 `SpriteBatch.ts` Stretch 分支 `uUvScale` 之后，允许负值）。`?uvOffsetU=0.523`：
`peak 0.1624 → 0.1276`、`cover 0.0062 → 0.0053`、`maskMean 0.0792 → 0.0672`、`bbox 78×102 → 138×140`（明显被 `fract` 折成两半后再糊在一起）。
⇒ Unity 的 uv0.x 越界值**不是靠 wrap 采样实现的**；把顶点域平移硬搬进采样器，只会把圆盘切开。该开关保留为诊断件，默认 0（缺省帧读数与 r103.1 基准一致）。

r103.5 **quad 落位其实是对的，残余在"quad 内部的 uv 落点"**：我方 `?dbgUv=1` 帧的整片覆盖是 `x 294..504 / y 338..586`，Unity 权威 quad 是 `x 294..508 / y 338..587` ⇒ 几何仍对齐（≤4 px）。但内容质心：Unity `(450.2,474.7)`、我方 `(379.9,439.3)`。按 quad 的 uv 场线性折算，Unity 的圆盘落在 quad uv ≈ `(0.74,0.55)`，我方落在 `(0.41,0.41)` ⇒ 差 `(+0.33,+0.14)`。峰值两侧相同（`0.1622 / 0.1624`）说明两边**都采到了高斯峰**，所以这既不是亮度也不是尺寸问题，而是**同一张 64×64 中心高斯被摆在了 quad 的不同 uv 位置**（新缺口 54：quad 内 uv 落点无探针，只能靠像素反推）。

r103.6 **下一步（收口方向）**：缺口 54 的合法闭合路径只有一条——去 Unity 侧看**主贴图这一格在图集里是不是偏心**（`_MainTexture` 是否走 TAS 图集格子、格子内圆盘中心是否 (0.74,0.55)）。我方 `qa-tex` dump 出来的是 512×512、质心 (0.508,0.508) 的居中图，如果 Unity 原始格子是偏心的，那就是我方在桥接里做了一次**居中归一**，问题定位到 `quarksBridge` 的 uvTile 裁切（缺口 40 同族）。在拿到这个证据之前不再改采样器。

### 8.r103 追加：uv 探针第二/第三轮（0.5 / 0.25 倍）暴露两个新缺口

r103.7 **uv 探针在 1.0 倍就饱和，0.5/0.25 倍仍在饱和**：`-vfxUvScale 0.5`（量程 0..2）与 `0.25`（量程 0..4）各渲 u/v 两帧（`.qa-p28\r103-uvU-h`、`r103-uvV-h`、`r103-uvU-q`、`r103-uvV-q`），把 alpha 解回原值后，quad 内大片像素**仍是 255（= 量程上限）**，例如 `(300,460) / (320,400) / (380,439)` 在 0.25 倍下都读成 `4.000`。
⇒ 只能说明 Unity 的逐顶点 uv0 在这块区域**远超 1**（≥4），但**无法得到一张完整、无截断的 uv 场**。**新缺口 55**：uv 域只能靠「逐顶点 dump」（照 `[QUADW]` 的路子打在探针日志里）才能拿到，像素化探针在多倍量程下仍然截断。
（`.qa-p29\uvplane.py` 做了「仅取未饱和像素拟合成 `uv = a*x + b*y + c` 平面」的尝试：u 得 `-0.00423/px, -0.00238/px`、跨 292/326 px ⇒ `du -1.236 / dv -0.777`；v 得 `-0.00174, +0.00292`、跨 304/332 ⇒ `-0.528 / +0.969`。**这是剔除饱和区后的有偏拟合，不可当结论**，只证明"非 0..1 域"这一件事。）

r103.8 **quad 尺寸出现矛盾（缺口 56）**：用修好的抓帧工具（r103.1）重测我方实心 quad——
- `?stretchAnchor=0.663&dbgConst=1` ⇒ `x 294..507 / y 338..586`，`213×248`；
- `?stretchAnchor=0&dbgConst=1` ⇒ `x 343..706 / y 351..738`，`363×387`。
而 Unity uv 探针帧里 R=1 标记（quad 真实光栅覆盖）是 `x 331..648 / y 348..693`，`317×345`。
⇒ **`anchor=0.663` 的 quad 比 Unity 小约 1.49×，`anchor=0` 的 quad 比 Unity 大 1.11×**，两个都不等于 Unity。r100d 当初是拿 `[QUADW]` 世界四角**投影**出的 `214×249` 去对齐的，`proj-quad2.py` 那套投影与 Unity 自己光栅出来的 `317×345` 差 1.48× —— 说明**投影口径本身有问题**（相机/RT 的 y 翻转或 aspect 折算），r100i 的"尺寸+落位 ≤1.2px"结论**降级为待复核**。
⇒ 缺口 56：`[QUADW]` 投影复算与 Unity 光栅覆盖不一致，必须先把这个差对平，否则"anchor 取多少"没有可靠判据。

r103.9 **下一步（按顺序，别再返工）**：
① 缺口 56：拿 Unity 探针帧里 R=1 的覆盖多边形（可提取四角像素）反推 `[QUADW]` 世界四角 → 屏幕的**真实**投影矩阵，和 `proj-quad2.py` 逐角比对，定位是 y 翻转、还是 fov/aspect 用错；
② 缺口 55：改 `BatchRenderVFX.cs` 或新写一个 `UvVertexProbe`，把 `[UVX]`（每个可见 quad 的四角 uv0.xy）打进日志，彻底绕开像素截断；
③ 有了 ①② 再定 quad 尺寸与 uv 域，最后才谈 `stretchAnchor` 与贴图采样尺度。**在 ①② 完成前不再调任何采样/几何参数。**


### 8.r104 缺口 56 结案：尺子是坏的，几何要用 Unity 自己的光栅当唯一真值

r104.1 **缺口 56 的根因找到了，就在 `[PXEDGE]` 自己那一行**：`[PXEDGE] t=0.3 idx=4 pxEdge=(61.94,121.79) pxPerUnit=3.045 depth=37.14 fov=46 aspect=1.333`。
`aspect=1.333` + `pxPerUnit 3.045 × depth 37.14 ≈ 113 px` 的焦距 ⇒ `cam.WorldToScreenPoint` 在 batchmode 里用的是**一个极小的 4:3 虚拟屏**（≈128×96），不是 1024 方 RT。
所以 `[QUADW]` 的 `s0..s3`（例如 `s0=(258.6,204.7)`、`s1=(217.8,251.4)`）**不能当 1024 方屏像素**用；`proj-quad2.py` 用方形口径自己算出的 `214×249` 也不该拿去和 Unity 光栅比。**缺口 56 是尺子错，不是几何错**，r100d/r100i 的"尺寸+落位 ≤1.2px"结论作废（不是错，是无口径可比）。

r104.2 **我方渲染与 `[QUADW]` 方形投影逐边一致（这一步是对的）**：把 `.qa-p28\r103-solid663` 的四角按 x/y 极值法取出来 —— 四角 `(378,338)/(507,361)/(380,586)/(294,487)`、面积 `26538`、边长 `131/258/131/171`；`proj-quad2.py` 方形投影四角 `(381,587)/(294,488)/(378,338)/(508,361)`、面积 `26872`、边长 `132/172/132/260`。**面积比 0.988、四条边逐一对齐** ⇒ 我方 Stretch quad 在 `anchor=0.663` 时严格实现了 `[QUADW]` 的世界四角，**渲染侧没有几何 bug**，错的只是当年拿它当 Unity 光栅真值。

r104.3 **唯一权威几何：Unity 自己的光栅覆盖（探针帧 R=1）**：`quadcmp.py`（已修掉 `dict(...)[0:0]` 切片 TypeError）给出 raster 四角 `top(432,348) right(648,385) bottom(474,693) left(331,528)`、多边形面积 `57686`（与连通域 `58424` 差 1.3%）、边长 `219/354/218/206`、短/长 = `0.582`。

r104.4 **anchor 扫描（我方 `?dbgConst=1&bg=0`，同一 1024 方屏）**：

| anchor | 四角（右下左上顺序同 quadcmp） | 面积 | 边长 | 短/长 |
|---|---|---|---|---|
| 0 | `(452,351)(706,395)(513,738)(343,543)` | 74754 | 258/394/259/221 | 0.655 |
| 0.100 | `(484,705)(663,388)(438,349)(334,533)` | 61897 | 364/228/211/228 | 0.581 |
| 0.235 | `(452,668)(615,380)(421,346)(323,519)` | 49166 | 331/197/199/197 | 0.595 |
| 0.663（当前默认） | `(378,338)(507,361)(380,586)(294,487)` | 26538 | 131/258/131/171 | 0.508 |

⇒ 形态比与面积**同时**对上 Unity（`0.582` / `57686`）的位置只在 `anchor ≈ 0.10`：面积 `1.073×`、短边 `228/211` vs Unity `219/206`（`0.96×`）、长边 `364` vs `354`（`0.97×`）。
**结论：Unity 的 quad ≈ 我方 `anchor=0.10` 的 quad 再整体缩 0.96**；`anchor=0.663`（当前默认）比 Unity 小 `2.17×`（面积），它来自被坏尺子污染的那次投影对齐，属**误标定**（缺口 44/56 同源）。

r104.5 **内容侧一并验**：`stretchAnchor=0.235 & uvScaleU=uvScaleV=1.4` ⇒ `bbox 75×90`（`x397..471/y425..514`，中心 `(434,469)`）；Unity 单层 t=0.3 `≈76×89`（`x413..488/y431..519`，中心 `(450,475)`）。读数 `peak 0.1624 / cover 0.0056 / maskMean 0.0793 / bbox 0.079×0.095` vs Unity `0.1622 / 0.0058 / 0.0750 / 0.081×0.095` ⇒ 四项一次进 ±3%（默认帧现值是 `0.0062 / 0.0792 / 0.082×0.107`，中心偏 `(-70,+35)`）。残余只剩**质心 `(-16,-6)` px**。

r104.6 **不采纳的理由与下一步（别混着改）**：`0.10 / 0.96 / 1.4` 三个数都是"对渲染结果拟合"，按 §9.3 不能直接写死，而且三者互不正交（anchor 改尺寸、uvScale 改覆盖、质心偏移还没分解）。合法收口顺序：
① 在 `BatchRenderVFX.cs` 侧把**同一帧的 quad 四角按 RT 口径**打出来（用 `cam.projectionMatrix` + RT 宽高自己换算，不用 `WorldToScreenPoint`），把尺子钉死到 1024 方屏 —— 否则"投影 vs 光栅"永远差一个未知焦距；
② 用 ① 的四角对 4 个 anchor 做**二元最小二乘**（anchor, 尺寸系数）解出闭式，而不是手挑；
③ 质心 `(-16,-6)` px 单独归因（是 quad 平移，还是 uv 落点），归因清楚前不动采样器。
**在 ①② 完成前，`stretchAnchor` 默认保持 0.663 不动**（改了就是拿没解耦的拟合数换指标）。


### 8.r105 RT 口径钉死 + r104.3–.5 撤回：几何与 uv 域都对，残余只在 u 方向半格

r105.1 **尺子钉死了**：在 `BatchRenderVFX.cs` 里加了 `-vfxQuadDump 1`，用 `cam.projectionMatrix * cam.worldToCameraMatrix` 自己换算到 RT 像素（y 朝下与 PNG 行号一致），同时把 `BakeMesh` 的逐顶点 `uv0` 一起打出来。idx4 solo t=0.3 的输出：
`[RTQ] sys=FuzzAdd_Soft mode=Stretch verts=4 quadEdge=(20.342,8) v0=(380.9,587.3) uv0=(0,1) v1=(294.0,487.7) uv1=(1,1) v2=(378.2,338.2) uv2=(1,0) v3=(508.4,360.9) uv3=(0,0)`。
**这四角与 `proj-quad2.py` 的方形投影逐位相同、与我方 `anchor=0.663` 实心 quad 对齐到 ≤1.5 px** ⇒ Unity 真机渲的 idx4 quad 就是 `214×249`。

r105.2 **r104.3–r104.5 撤回**：探针帧 R=1 的 `317×345`（面积 57686）**不是** idx4 的 quad —— 该 solo 帧 `[CNT] enabledSystems=1 particleSum=1`，但覆盖比 quad 大 1.5×，是 UvProbe 换材质后的光栅伪影。所以"Unity ≈ anchor 0.10 再缩 0.96""默认 0.663 是误标定"**全部作废**，`stretchAnchor` 默认 0.663 是对的，不动。

r105.3 **缺口 55 结案**：Unity 的 uv0 四角就是干净的 `(0,0)/(1,0)/(1,1)/(0,1)`，不存在"≥4 的越界域"；0.5/0.25 倍量程仍读满 255 是 `UvProbe.shader` 自己的问题。

r105.4 **残余定性（缺口 54 收窄）**：两帧峰值位置 —— Unity `(448,474)`、我方 `(378,436)`。把 Unity 峰值折到 quad uv：`pos = v3 + u*(v2-v3) + v*(v0-v3)` 解得 `uv ≈ (0.00, 0.50)`，而 `v0–v3` 边中点 `(444,474)` 正落在这里；我方峰值 `≈(0.5,0.5)` 即 quad 中心。⇒ **贴图中心被 Unity 采到了 quad 的 u≈0、v=0.5 处**，与 r103 拟合的 `unity_u = ours_u + 0.523`（斜率 1.000）同源，v 方向无偏。即"半张图宽的 u 平移"，不是几何、不是尺度。

r105.5 **贴图侧反证：偏心不在贴图**。新写 `.qa-p29\unitex.py`，走 `.meta` 的 guid 链路（不用进 Unity）把 prefab 12 个材质解析到真实贴图资产：
- `FuzzAdd_Soft.mat`（idx4 用的那个）的 `_MainTexture` guid = `0000000000000000f000000000000000` ⇒ **Unity 内置资源**（64×64 径向图），不是 `Assets` 里的 PNG；
- 同工程里外部贴图的 alpha 质心全部居中：`Flare_Glowdot 256×256 (0.500,0.500)`、`RainbowSided 512×512 (0.500,0.500)`、`RainbowRound 512×512 (0.505,0.488)`、`IceNoise 256×256 (0.500,0.500)`。
⇒ 我方 dump 的 `map_02_64x64` 质心 (0.508,0.508) 与"内置图本来就居中"一致；**偏心发生在采样映射环节**（UberFXSG 的 uv 处理），不在贴图资产。

r105.6 **新坑（别再踩）**：想在 `[RTQ]` 里顺手把 `_MainTexture` 用 `Graphics.Blit`+`ReadPixels` 导出，会把 Unity 卡死在 batchmode（log 停在 `87658` 字节不动，进程不退出）；已强杀 + 清 `TuanjieLockfile`。**batchmode 里不要做 Blit/ReadPixels**，贴图一律用 r105.5 的 `.meta` guid 路线或现成的 `TexExport.DumpAll`（后者也是 Blit，慎用）。

r105.7 **下一步**（都在 `[RTQ]` 上扩，不需要新探针、不需要 Blit）：
① 在同一处把 `mesh.uv2`、`mesh.colors32`、`mesh.tangents` 也打出来 —— 若 u 半格偏移来自第二套 uv 或顶点色/切线打包，这里能直接看见；
② 若 ① 干净，则偏移只能来自 UberFXSG 的片元侧（`_MainTextureChannel`/图集 cell/`_MainScreenNoise` 之类），届时用**单参数**实验：把 `mapUv.u` 乘/加某个只与"层"相关的常量、且用 `repeat` 而不是 `fract` 一次性做成开关（`?uvShiftU=<f>`，语义 = `mapUv.u += shift`，采样器本身已 repeat），只用 `shift=0.5` 一个值验 RMS/峰值位置，形态不对就当场否掉；
③ 判据固定为**峰值像素位置**（Unity `(448,474)`）与 `bbox 76×89`，不再用 quad 覆盖面积这类会被伪影污染的指标。


### 8.r106 顶点流全部干净：u 半格偏移不在顶点侧

r106.1 把 `[RTQ]` 扩成"全顶点属性 dump"（`m.uv / m.uv2 / m.colors32 / m.tangents`）。idx4 solo t=0.3：
`v0=(380.9,587.3) uv0=(0,1) col0=(49,85,176,126) v1=(294,487.7) uv1=(1,1) col1=(49,85,176,126) v2=(378.2,338.2) uv2=(1,0) col2=(49,85,176,126) v3=(508.4,360.9) uv3=(0,0) col3=(49,85,176,126)`。
`uv2_*` 与 `tan*` **没有打出来** ⇒ 该 mesh 没有 uv2、没有切线；`colors32` 四角完全相同（`49,85,176,126` = COLOROL 的常量色）。
⇒ **顶点侧完全不携带任何能造成 u 半格平移的量**（不是第二套 uv、不是顶点色打包、不是切线）。

r106.2 于是残余只能落在 UberFXSG 的**片元侧**。最可疑的是侵蚀/溶解：
`[MATF]` 里 `_DISABLEEROSION=0`、`_DetailDisolveChannel=(0,0,1,0)`、`_Disolve_Fade_Range=(-0.25,1,0,0)`、`_USESOFTALPHA=1` —— 一个由 dissolve 通道驱动的非对称削减，完全可以把居中的高斯**只留一侧**，让可见质心从 quad 中心 `(390,443)` 挪到 `(450,475)`（实测质心 `(451.5,475.1)`，顺着 +u/+v 方向偏）。

r106.3 **下一步（一次一个变量，判据仍是峰值位置）**：
① Unity 侧用 `-vfxMatProp "_DISABLEEROSION=1"` 渲同一帧（`-vfxSoloIndex 4 -vfxTimes 0.3`）；若质心回到 quad 中心附近 ⇒ 侵蚀是主因，我方 `erosionW`/溶解实现的对齐口径错了；
② 若 Unity 关侵蚀后仍偏 ⇒ 才是采样 uv 变换，届时才做 `?uvShiftU`，且必须 `repeat` 而不是 `fract`；
③ 我方对照帧同时消费 `?dbgNoDissolve=1`（先确认这个开关在 idx4 上是不是活的——缺口 46 说它对"无通道层"无效，得先证活）。


### 8.r107 侵蚀假设被否 + uv 反演：Unity 内容落在 u≈0 边，且 u 轴与我们是镜像

r107.1 **侵蚀假设否证**：Unity 加 `-vfxMatProp "_DISABLEEROSION=1"` 渲同一帧（`.qa-p28\r107-noerosion\idx04_FuzzAdd_Soft`），与不加参数的帧 **SHA256 完全相同**（`7B13BA96…`），`peak (448,473)`、质心 `(451.4,475.2)`、`n=6643` 逐项一致 ⇒ t=0.3 这一帧**没有侵蚀在起作用**（或者该属性根本不是活开关）。r106.2 的侵蚀假设**否**。

r107.2 **用双线性反演重算 uv（r105.4 的仿射解是错的）**：quad 是梯形，`pos = v3 + u*(v2-v3) + v*(v0-v3)` 这种仿射解不成立（对 `(1,1)` 会算出 `(251,564)` 而不是 `v1=(294,488)`）。改按四角双线性 `P(u,v) = (1-u)(1-v)v3 + u(1-v)v2 + uv v1 + (1-u)v v0` 做牛顿反演：
- `P(0.5,0.5) = (390.4,443.5)`（quad 几何中心）
- Unity 峰值 `(448,473)` → **uv `(-0.019, 0.490)`**；质心 `(451.4,475.2)` → `(-0.052, 0.491)`
- 我方峰值 `(378,436)` → `(0.616, 0.498)`；质心 `(381,440)` → `(0.579, 0.507)`
⇒ v 两边**完全一致**（0.49 vs 0.50）；u 上 Unity 落在 **≈0（quad 的 u=0 边、中点 `(444.6,474.1)`，实测峰值 448,473 就在这儿）**，我方落在 `0.58~0.62`。差 ≈ `0.6`，与 r103 的 `+0.523` 同量级。

r107.3 **同时发现 u 轴是镜像的**：把世界角点对齐后比 uv 归属 —— 同一世界点 `(378,338)`：Unity 是 `(1,0)`、我方是 `(0,0)`；`(508,361)`：Unity `(0,0)`、我方 `(1,0)`；`(381,587)`：Unity `(0,1)`、我方 `(1,1)`；`(294,488)`：Unity `(1,1)`、我方 `(0,1)`。⇒ **v 轴一致、u 轴翻转（`u_unity = 1 - u_ours`）**。对中心对称的高斯这个翻转本身不该产生位移，所以 `u` 上还剩约 `-0.5`（半格）的额外偏移。

r107.4 **我方自己也不在中心**：我方质心折 uv 是 `0.58`（不是 `0.5`），说明我方贴图虽然 dump 出来质心 `(0.508,0.508)`，但**采样域本身可能已被平移或缩放**。这一点必须先用 `?dbgUv=1` 的 uv 场直接读"我方 blob 中心处的 uv 值"来分开：是"我方 uv 场偏了"还是"贴图采偏了"。

r107.5 **下一步（顺序固定）**：
① 用 `?dbgUv=1` 渲一帧，在 blob 中心像素读 u/v，得我方该点的真实 uv；再拿它和"四角 uv=0..1"的线性值比 —— 差在 uv 场 ⇒ 改 `quarksBridge` 的 uvTile；差在采样 ⇒ 才动 `tile_fragment`；
② u 轴镜像要确认是不是我方 `SpriteBatch` 的 uv 分配顺序造成的（改一处即可对齐），**镜像本身不改画面（高斯对称），但会让后续任何"半格平移"的符号推反**，必须先对齐再谈平移；
③ 平移只能做 `repeat` 采样（`fract` 已证会把圆盘切成两半）。

## 8.r108

r108.1 目标：把 r107.4 的"u 差 ~0.6"坐实到机制，并复核 r107.3 的"u 轴镜像"是否成立。

r108.2 复核 u 轴镜像 -> 撤回。用 `?dbgUv=1` 帧（`.qa-p28/r100i-uv/holy_trail_00.png`）逐像素读我方 quad uv 场：
`(378,338)=(254,0)=(1.0,0.0)`、`(507,361)=(1,1)=(0.0,0.0)`、`(294,487)=(254,254)=(1.0,1.0)`、`(380,586)=(1,255)=(0.0,1.0)`。
对照组 Unity `[RTQ]`：`v2=(378.2,338.2) uv(1,0)`、`v3=(508.4,360.9) uv(0,0)`、`v1=(294.0,487.7) uv(1,1)`、`v0=(380.9,587.3) uv(0,1)`。
四角逐位一致 ⇒ **两边 uv 场取向完全相同，不存在镜像**。r107.3 的镜像结论来自砌 quad 四角时起点选错（实心 quad dump 的角序与 `[RTQ]` 不同），**撤回**。

r108.3 改用正射影（8 自由度 homography）反演，替代 r107.4 的"梯形用双线性"近似。四角配对
`(508.4,360.9)->(0,0)`、`(378.2,338.2)->(1,0)`、`(294.0,487.7)->(1,1)`、`(380.9,587.3)->(0,1)` 解得 `uv(0.5,0.5) -> (379.3,437.3)`（双线性近似给的是 `(390.4,443.5)`，偏 13px）。
- 我方峰值 `(378,436)` -> uv `(0.515,0.498)`；质心 `(381,440)` -> `(0.476,0.507)`。
- Unity 峰值 `(448,473)` -> uv `(-0.013,0.490)`；质心 `(451.4,475.2)` -> `(-0.033,0.491)`。
⇒ **我方内容精确落在 quad 的正射影中心（0.5,0.5），v 两边同为 0.49；Unity 内容落在 u≈0 边、v 同为 0.49**。残余就是单一量：`u_unity = u_ours - 0.507`（0.5 个 tile），无镜像、v 无差。r107.4 的"0.6"应修正为 0.507。

r108.4 `?dbgUv` 自检：我方 uv 场读数是活的且是透视正确的（`(378,436)` 读 `0.51/0.498`、正射影中心 `(379.3,437.3)` 与我方内容位置重合），不存在"我们的 uv 插值是仿射"的问题。旧 `uvplane.py` 的偏置结论不可当证据这一条继续有效。

r108.5 `?uvOffsetU=-0.5` 实测（`.qa-p28/r107-offm05`）：`peak (574,544)`、质心 `(528.1,523.8)`、`cover 0.0159`、`maskMean 0.0691`、`bbox 0.244x0.229`。`fract` 版把圆盘切成两瓣（两瓣都可见、面积 1.6 倍）⇒ **不采纳为产品路径**，`uvOffsetU/V` 维持"仅诊断件、默认 0"。

r108.6 贴图元信息定案（`[RTQTEX]`）：idx4 的 `_MainTexture` = `Default-Particle`，`64x64 RGBA32`，`wrap=Repeat`、`filter=Bilinear`、`off=(0,0)`、`scale=(1,1)`。⇒ 0.5 tile 的 u 位移**不是**贴图 transform（offset/scale 都是零值）、也**不是**贴图资产偏心（资产质心 0.508）。嫌疑收敛到 OberFX 的 uv 装配（`_MainTextureChannel=(1,1,1,0)` 与拉伸 billboard 的 uv 约定）。

r108.7 形态读数（阈值 30，同口径）：Unity `bbox x409..494 (w85) / y425..526 (h101)`、面积 6643；我方 `x338..424 (w86) / y383..496 (h113)`、面积 7013。宽度几乎相同（85 vs 86），高度我方多 12px。Unity 在另一条 u 边中点附近（`(336,413)` 邻域 45x40）最大亮度为 0 ⇒ **只有一个瓣**，没有第二瓣。

r108.8 H9（新假设，登记为机制证据未采纳）：Unity 的采样是 `u' = fract(u + 0.5)`（wrap=Repeat 已确认），本应出现两瓣；实测只有一瓣，另一半必须被别的东西压掉。唯一在飞的候选是 `_USESOFTALPHA=1` 沿 u 的软边渐变（我方缺这条渐变，所以 `?uvOffsetU=0.5` 两瓣都亮）。判据：Unity 加 `-vfxMatProp "_USESOFTALPHA=0"` 再渲 idx4 t=0.3，若出现第二瓣则 H9 成立；若仍只有一瓣，H9 作废、退回"quad 可见 u 量程只有一半"。

r108.9 本轮不改任何产品代码：`uvOffset` 是 fract 实现、已被 r108.5 证死；真正需要的是"Repeat 采样 + 软边沿 u 衰减"，在 H9 未验证前按 §9.3 不实现。默认帧不受影响（`uvOffsetU/V` 默认 0）。

### 8.r108 追加（开关活性疑云）

r108.10 H9 判定实验失败，但失败本身暴露了更大的问题。`-vfxMatProp "_USESOFTALPHA=0" -vfxMatKw "-_USESOFTALPHA"` 渲 idx4 t=0.3：
log 明确打印 `[VFXRef] 已覆盖材质属性 _USESOFTALPHA=0` 与 `[VFXRef] 已覆盖关键字 -_USESOFTALPHA`，**产出的单层帧与默认帧 SHA256 完全相同**（两边都是 `7B13BA966041D9FAD20AC68DF2C1F4EBBAAD6AF01A815F952AE8C1AF862D2B8B`），`peak (448,473)`、bbox `85x101`、`n=6643`、质心 `(451.4,475.2)` 逐项一致（`.qa-p28/r108-softoff`，日志 `.qa-p28/logs/r108-softoff.log`）。

r108.11 与 r107.1 合并判断：`_DISABLEEROSION=1` 当时也是"声明已覆盖 + SHA 相同"。两个不同的属性都给零字节差分，只有两种可能——
(a) 两个属性对这条输出都真的无效（侵蚀与软边在本层都不起作用）；
(b) **覆盖打到了另一个材质实例，渲染用的那个没变**（`SpriteBatch.ts` 有两条材质装配路径的历史坑，Unity 侧同构）。
按纪律"新开关必须先证明自己是活的"，**在 (b) 被排除前，r107.1 的侵蚀否证降级为"无证据"，不得作为结论引用**。

r108.12 活性判据实验（待做）：单属性、必然改变画面的量 —— `-vfxMatProp "_Alpha_Clip_Threshold=0.999"`（应当把整颗 quad 裁空）。本轮试跑把两个属性用逗号塞进一个字符串（`"_WhiteColor=(1,0,0,0),_Alpha_Clip_Threshold=0.999"`），结果只写出 `index.json/times.json`、没有单层帧（`.qa-p28/r108-live` 空、日志 `.qa-p28/logs/r108-live.log` 无 `已覆盖` 行）⇒ **`-vfxMatProp` 不接受逗号多值，一次只能一个**。这条记为 Unity 侧用法坑（新增缺口 57）。

## 8.r109

r109.1 MatProp 覆盖活性证明（缺口 57 结案，r108.11 的怀疑 (b) 排除）。单属性 `-vfxMatProp "_MainTextureChannel=0:0:0:0"`（向量走冒号语法 `k=r:g:b:a`）：log 打印"已覆盖"，产出帧 SHA `2736C1B4...`，与默认帧 `7B13BA96...` 不同，`peak (0,0,0)`、`n>30 = 0`、`sumLum 0` ⇒ **整帧全黑**，覆盖确实打到被绘制的那份材质上。⇒ 覆盖链路是活的，r107.1 的侵蚀否证恢复有效（`_DISABLEEROSION=1` 对 t=0.3 真的无效）。
r109.2 两个"零差分"属性定性：`_Alpha_Clip_Threshold=0.999`（`.qa-p28/r109-live`）与 `_USESOFTALPHA=0` + `-_USESOFTALPHA`（`.qa-p28/r108-softoff`）都给与默认帧相同的 SHA ⇒ 这两个量在本层本时刻**真的不起作用**（前者要 alpha-clip 关键字、后者软边乘的是 1），不是覆盖死。⇒ **H9 作废**：软边不可能压掉 `fract(u+0.5)` 的第二瓣，wrap 假设失去唯一支撑。
r109.3 用法坑补齐（缺口 57）：`-vfxMatProp` 一次只吃一个 `k=v`；向量必须写 `k=r:g:b:a`（写 `k=(r,g,b,a)` 会因 `=` 拆分失败被静默跳过）；逗号多值会让本次渲染直接不产帧。
r109.4 **新探针：`-vfxMatTex 1`（分区色块贴图）**。在 `BatchRenderVFX.cs` 加 `BuildQuadrantTex()`（64x64、Point、Clamp，u 四段红/绿/蓝/黄，沿 v 做 0.40→1.00 亮度阶梯）与覆盖块：把所有材质的 `_MainTexture/_MainTex/_BaseMap` 换成该贴图。它比换 shader 安全（不依赖 UvProbe 的自制 billboard）。
r109.5 **结论一：Unity 真机绘制的 idx4 quad 是 317x345，不是 [RTQ] 的 214x249**。`.qa-p28/r109-quadtex` 里非黑像素 bbox `x 331..648 / y 348..693`（317x345），四角 `(432,348)/(648,385)/(474,693)/(331,528)`、面积 57686 —— 与 r103 的 UvProbe R=1 覆盖 `317x345`、与 r104 算出的 raster 四角**完全一致**。两次用完全不同材质渲出来的光栅尺寸相同 ⇒ **317x345 就是真值**。⇒ r105 把 UvProbe 的 317x345 判成"伪影"是**错的**；`[RTQ]` 的 `v0..v3`（214x249）恰好与我方 `stretchAnchor=0.663` 的 quad 重合（213x248），属于**循环标定**：r100d 拿 `[QUADW]`/`[RTQ]` 标出来的锚点又回头去匹配 `[RTQ]`。`BakeMesh` 在编辑器里给的是与真机绘制不同的 mesh（零速拉伸分支在编辑器与运行时的展开不一致），`[QUADW]`/`[RTQ]` 的几何**不能再当基准**，缺口 56 重开。
r109.6 **结论二：两边都把内容放在各自 quad 的正中心，残余 100% 是 quad 几何**。用真 quad 四角建 homography（`uv(0.5,0.5) -> (447.5,475.4)`）：
- Unity 峰值 `(448,473)` -> uv `(0.504,0.491)`；质心 `(451.4,475.2)` -> `(0.483,0.492)`。
- 我方峰值 `(378,436)` -> uv `(1.034,0.499)`；质心 `(381,440)` -> `(0.995,0.509)`。
⇒ 我方内容落在**真 quad 的 u=1 边**（因为它落在我们自己那个小 quad 的中心，而小 quad 的中心正好压在大 quad的 u=1 边上）。**r108.3 的"0.507 半格 u 偏移"降级为几何后果，不是采样偏移；uv 链路无需任何 offset/scale**。r101 的 `uvScaleU/V`、r103 的 `uvOffsetU/V` 全部不采纳。
r109.7 残余重述（可量化）：我方 quad `213x248`（宽比 0.672、高比 0.719、长宽比 0.859）vs Unity `317x345`（长宽比 0.919）⇒ 需要在 `stretchAnchor` / 拉伸尺寸一侧把 quad 放大到 317x345 且修正长宽比。这才是 P2-8 当前唯一待改项。
r109.8 本轮不改产品代码（默认帧不动）。下一步：anchor 扫描匹配真 quad 四角，再一次性采纳。

## 8.r110（P2-8 尾项 idx4 采纳）

r110.1 依据 r109 的三方一致光栅基准（Unity 真 quad 317x345），零速拉伸分支扫锚点：0.20 → 301x331(52822)、0.15 → 317x345(57435)、0.12 → 323x351(60468)，Unity 57686 ⇒ **0.15 最贴**（四角 L(330,527)/R(644,385)/T(431,348)/B(472,691) vs Unity L(331,528)/R(648,385)/T(432,348)/B(474,693)，≤4px）。

r110.2 quad 到位后内容自然落到正中心（peak (444,476) vs Unity (448,473)），但内容占 quad 的比例过大：我方 123px/317px = 39%、Unity 83px/317px = 26% ⇒ 掩码型贴图的采样足迹需要 ×1.48~1.50。扫 `uvScaleU/V = 1.45x1.40 / 1.50x1.35 / 1.50x1.50`：1.50x1.50 最贴（cover 0.0056 / bbox 0.079x0.093 vs Unity 0.0058 / 0.081x0.095，peak 0.1622 逐位相同，meanLum 逐位相同，maskMean 0.0793 vs 0.0750 高 6%）。

r110.3 采纳（`SpriteBatch.ts`，仅 Stretch 分支内）：
- `uStretchAnchor` 默认：`stretchZeroSpeed` 时 **0.15**，否则 0；`?stretchAnchor=<f>` 仍可覆盖任意值。
- `uUvScaleU/V` 默认：**掩码型贴图（`isMaskLikeTexture`）时 1.5**，否则 0（=关闭）。判定逻辑与 `uMaskNoColor` 同源（新增外层 `maskLike` 变量承接）。
- 回退：`?legacyStretchAnchor=1` 恢复锚点 0；`?legacyUvScale=1` 恢复缩放关闭。

r110.4 验收（cam46 / seed1234 / t=0.3 / `?bg=0` / 1024）：
| 指标 | Unity | 我方 r109 前（anchor 0 / uv 1） | 我方 r110 默认 |
|---|---|---|---|
| peak | 0.1622 | 0.1624 | **0.1622** |
| cover | 0.0058 | 0.0062 | **0.0056** |
| maskMean | 0.0750 | 0.0792 | 0.0793 |
| bboxW×bboxH | 0.081×0.095 | 0.082×0.107 | **0.079×0.093** |
| meanLum | 0.0006 | 0.0006 | **0.0006** |
| 峰值位置 | (448,473) | (377,438) | **(444,476)** |
| 质心 | (451.4,475.2) | (381.0,439.9) | **(451.8,480.2)** |
默认帧与 `?stretchAnchor=0.15&uvScaleU=1.50&uvScaleV=1.50` 逐字节相同（SHA `C921E48B…`）⇒ 默认路径就是被验收的那一帧。

r110.5 门禁：`vue-tsc --noEmit` 无错、`qa-trace.mjs` `diffs=0`（一致 1779 / 派生 104 / 无出处 22）、`vite build` 通过（25.1s）。提交见本轮 commit。

r110.6 残余与风险登记：
- `maskMean` 仍高 6%（我方略亮），属亮度链残余，不是几何。
- idx5/idx6 是同一材质（`FuzzAdd_Soft`）的同族零速拉伸层，默认翻转后也被一并收窄（idx5：cover 0.0026→0.0010、bbox 0.060×0.055→0.037×0.035）。**这两个层没有 t=0.3 的 Unity solo 真值**（`byIndex/idx05` 只有 8 帧 0…6s 序列，无 0.3s），因此**未做同刻 A/B**；判断依据是"采样足迹属于贴图/材质约定而非层属性"，与 idx4 同源。若后续抓到 idx5/idx6 的同刻真值发现变差，用 `?legacyStretchAnchor=1&legacyUvScale=1` 可一键回退。
- 缺口 56 重开并在本轮结案（几何基准只能用光栅尺寸）；缺口 44（每层静态 z 偏移）由 r110 的锚点 0.15 部分解释，但 idx5/6/9 的偏移量仍未逐层验证。

## 8.r111（r110 翻默认被 idx5 否掉 → 回退）

r111.1 补 idx5 同刻真值（此前缺的就是它）。Unity `-vfxSoloIndex 5 -vfxTimes 0.3`：
- 内容帧（`.qa-p28/r111-u5c/idx05_FuzzAdd_Soft/`）：`peak (446,474)` 值 357、bbox `x419..478 / y448..502`（0.058×0.053）、`cover 0.0024`、质心 `(448.6,475.3)`。
- quad 足迹（`-vfxMatTex 1` 分区色块，`.qa-p28/r111-u5`）：`L(388,486) R(512,482) T(426,419) B(474,550)`，宽 124、高 131、面积 8964。
⇒ idx5 的内容/quad ≈ 59/124 = **47%**，而 idx4 是 83/317 = **26%**。**两个同材质层比例不同 ⇒ 不是贴图级约定。**

r111.2 三组对照（同机位同 seed t=0.3、`?bg=0`）：

| 层 | 配置 | cover | bbox | 质心 |
|---|---|---|---|---|
| idx5 | Unity | 0.0024 | 0.058×0.053 | (448.6,475.3) |
| idx5 | 我方 anchor 0 / uv 1 | **0.0026** | **0.060×0.056** | (448.1,476.6) |
| idx5 | 我方 anchor 0.15 / uv 1.5（r110 默认） | 0.0010 | 0.037×0.034 | (433.8,468.3) |
| idx5 | 我方 anchor 0.663（r110 之前默认） | 0.0015 | 0.044×0.045 | — |
| idx4 | Unity | 0.0058 | 0.081×0.095 | (451.4,475.2) |
| idx4 | 我方 anchor 0.663 / uv 1（r110 之前） | 0.0062 | 0.082×0.107 | (381.0,439.9) |
| idx4 | 我方 anchor 0.15 / uv 1.5（r110 默认） | 0.0056 | 0.079×0.093 | (451.8,480.2) |

⇒ **锚点与 uv 足迹都是逐层的**：idx4 要 0.663 + 1.5、idx5 要 0 + 1.0。任何单一全局常数都会在一侧变差。r110 的"翻默认"按纪律撤销。

r111.3 回退实现（`SpriteBatch.ts`）：`uStretchAnchor` 默认恢复 0.663（r110 之前实际在跑的值，A/B 基线 `cover 0.0062 / bbox 0.082×0.107` 就是它），`?stretchAnchor=<f>` 仍可覆盖；`uUvScaleU/V` 默认回 0（关闭）。验收：idx4 默认帧回到 `cover 0.0062 / bbox 0.082×0.107 / peak 0.1624 / maskMean 0.0792`（与 r110 前逐项一致），`vue-tsc` 通过。r110 引入的 `legacyStretchAnchor` / `legacyUvScale` / 临时 `maskLike` 变量一并删除，不留半套开关。

r111.4 结论与下一步：
- `[QUADW]` 给出的逐层静态偏移量（idx4 13.49 = 0.663L、idx5 3.03 ≈ 0.15L）**是逐层数据**，不能当常数。缺口 44 因此从"量纲未定"升级为"**必须逐层求锚点**"。
- 真正的判据应来自 Unity 侧：对每个 stretch 层，用 `-vfxMatTex 1` 量 quad 足迹、用内容帧量内容足迹，直接得该层的 `anchor = offset/L` 与 `uvFootprint = content/quad`，然后逐层落表（数据驱动，不是拟合系数）。
- idx4 目前 A/B 指标已贴 Unity（cover 0.0062 vs 0.0058、bbox 0.082×0.107 vs 0.081×0.095），但几何上我方 quad 仍是 213×248（anchor 0.663）而 Unity 真 quad 317×345 ⇒ 内容被我们的 quad 裁掉一角，指标"对"但形态仍不完整（质心偏 (18,17)px 就是这个后果）。P2-8 因此**仍为 🟡**，只是把残余从"uv 半格偏移"改成"逐层锚点 + 逐层采样足迹"。

## 8.r112（清理：删掉全部 legacy/A-B 兼容开关）

用户口径：**不允许 location.search 里的 legacy 类模棱两可兼容代码，确定了就直接实现，不许打补丁。**
本轮把全库 `?legacy*=1` 与同类的语义 A/B 开关（共 20 个）全部删除，只保留已确定的语义；判据是
「开关不命中时的行为」——删掉的就是这条已经在上跑的分支，因此默认画面必须逐像素不变。

r112.1 删除清单（文件：开关 → 保留的确定语义）：

| 文件 | 开关 | 保留语义 |
|---|---|---|
| core/curves.ts | legacyZeroCurveMultiplier | 倍率 0 就是 0（不再改 1） |
| core/curves.ts | legacyCurveWeightMode | WeightedMode.None 的权重不参与求值 |
| core/engine.ts | legacyRngStream | 逐帧 switchStream（不重置流） |
| core/engine.ts | legacyDepthPrepass | depth prepass 恒隐藏 root/grid |
| core/engine.ts | legacyMaxParticles | emission.maxParticles 恒作为活跃上限下发 |
| core/quarksBridge.ts | legacyObjectHandedness | HAND_X = -1 恒定 |
| core/quarksBridge.ts | legacyCustom1Linear | Custom1 一律 Hermite（切线 0 退线性） |
| core/quarksBridge.ts | legacySize | 反序区间按取值域归正；长轴倍率取 rendererLengthScale |
| core/quarksBridge.ts | legacyLinearCurve | sizeOL 带 inT/outT 走 Hermite |
| core/quarksBridge.ts | legacyEmitCeil | rate-over-time 用 floor |
| core/quarksBridge.ts | legacyTrailShape | 逐点 width/colorOverTrail（Two* 模式除外） |
| core/quarksBridge.ts | legacyColorOLGrad | TwoGradients 走 track 双渐变 |
| core/quarksBridge.ts | legacyLocalDecal | 无网格 Local/World 走 HorizontalBillBoard |
| core/quarksBridge.ts | legacyMeshDecal | Mesh+Velocity 挂 CameraAlign；原生 Mesh 不套 lengthScale |
| core/quarksBridge.ts | legacySoftSize | Stretch+size3D 走 StretchedBillBoard |
| core/quarksBridge.ts | legacyMeshLocalBounds | pivot.z≠0 用 Unity meshBounds 对齐 |
| core/quarksBridge.ts | legacyZeroSpeedStretch | speedFactor 恒 1 |
| core/quarksBridge.ts | legacyNamedRenderMode | 字符串 horizontal/vertical 参与分流 |
| core/quarksBridge.ts | legacyStartRotation3D | startRotation3D 走 EulerGenerator |
| core/quarksBridge.ts | legacyEulerCurveAxes | Curve→PiecewiseBezier、TwoCurves→LerpCurvesGenerator |
| vendor/ParticleSystem.ts | emitUseCeil | floor（字段整块删除） |
| core/unityLibrary.ts | legacyEffects | 只走 api raw + 内存转换 |
| core/unityLibrary.ts | legacyCustomData | 恒合并离线 CustomData 侧表 |
| core/unityLibrary.ts | legacyCustomPair | 恒按侧表 idx 精确配对（无 idx 才按 goPath\|name 出现序，且不 clamp） |
| core/unityLibrary.ts | legacyCameraHandedness | 相机 X 恒取反 |
| core/textures.ts | legacyBitmapPremul | createImageBitmap 恒 premultiplyAlpha:'none' |
| core/textures.ts | legacyAlphaFromGray | A 恒定 + RGB 有形状恒派生灰度为 A |
| vendor/SpriteBatch.ts | legacyTileAtlas | tileCount 恒为真实分块（shader 内 LEGACY_TILE_ATLAS 分支一并删除） |
| vendor/SpriteBatch.ts | legacyZeroSpeedStretch | 恒注入 ZERO_SPEED_STRETCH define |
| vendor/SpriteBatch.ts | legacyStretchVelocity | uStretchZeroSpeed 只看 stretchZeroSpeed |
| vendor/SpriteBatch.ts | legacyColorMask | uMaskNoColor 只按 isMaskLikeTexture 判定 |
| vendor/uberfxMaterial.ts | legacyDetailColor / legacyUserRamp / legacyDesat / legacyVertexOffset | detail 链、ramp、desat、vertexOffset 恒启用 |
| vendor/uberfxMaterial.ts | legacyAlphaUv / legacyAlphaOvST | _AlphaOverride 恒用 vUv（tile 后 uv0）；ST 恒按真值应用 |
| core/unityDocFromApi.ts | legacyCubemap | Uber Cubemap 恒取 _Cubemap + 恒绑 _AlphaOverride |
| core/store.ts | seek=legacy | exactSeek 恒 true |

r112.2 同时清掉的两个同类（语义 A/B，非 legacy 命名，但同样是「模棱两可」）：
- `?stretchedUberfx=1`：StretchedBillBoard 装配 UberFXSG。r57 实测会把 alpha 压到 idx19 0.52×、
  idx21 0.34×，**确定为「暂不装配」**，开关与分支删除，理由留在注释（缺口 46 待标定后一次接上）。
- `?blendOne=1`：`(1,10)`/`(5,10)` 按真 One 因子跑。r86 实测 idx18 平均亮度冲到 (253,255,255)
  （Unity (53,62,90)），**确定为否决**，两条分支删除。
- `?spriteSizeCal=<f>`：r83 全幅抽样定案 1.0，startSize 三轴不再乘任何系数，常量与开关删除。

r112.3 验收（零行为变化）：
- idx4 t=0.3 默认帧 `cover 0.0062 / bbox 0.082×0.107 / peak 0.1624 / maskMean 0.0792`，
  SHA256 前缀 `DF30925FA917`，与清理前 r111 默认帧**逐位相同**（`.qa-p28/r112-def4`、`r112b-def4`）。
- idx5 默认帧仍 `cover 0.0015 / bbox 0.044×0.045`（`.qa-p28/r112-def5`）。
- 冒烟（非 holy）：silver_shootingstar idx12 `peak 0.8143 / bbox 0.229×0.292`、
  rock_pulsing_wall idx21 `peak 0.1944 / bbox 0.398×0.130`，均正常出图无异常。
- 门禁：`vue-tsc` exit 0；`qa-trace` `diffs=0 / 一致 1779 / 派生 104 / 无出处 22`；`vite build` 通过，
  打包体积 1525.98 kB → 1519.80 kB（死分支删除的直接证据）。

r112.4 保留的诊断开关（不是兼容分支，只做单变量取证，缺失即零改动）：
`?bg= ?seed= ?dbgConst= ?dbgUv= ?dbgTexA= ?dbgAoTex= ?dbgAoCell= ?dbgTileIdx= ?dbgStage= ?dbgNoAo= ?dbgNoDissolve= ?dbgAlpha= ?aoMips= ?aoZoom= ?erosionW= ?alphaGate/=Hi/=Pow= ?noC1Gain= ?linVertCol= ?noColorMask= ?noAlphaOv= ?softOff= ?maxParts= ?subSteps= ?stretchAnchor= ?uvScaleU/V= ?uvOffsetU/V= ?nobloom ?raw ?calib ?nowarmup ?backend=native`。
其中 `?stretchAnchor` / `?uvScaleU/V` 是 P2-8 逐层标定需要的手工覆盖：默认值已定（0.663 / 0），
仅用于给某层单独复现 Unity 足迹。

### 8.r113 StretchedBillBoard 逐层锚点：从「全局常数」改成「几何侧表」（P2-8 尾）

**背景**：r110 把全局锚点翻成 0.15 被 r111 用 idx5 同刻真值否掉——同一材质（`FuzzAdd_Soft`）、同一
`renderMode=Stretch` 的两层，Unity 真 quad 分别是 317×345（idx4）与 124×131（idx5），内容/quad 比
26% vs 47%，锚点需求 0.663 vs 0。任何全局常数必在一侧变差，说明「锚点」本身不是全局参数。

**做法**（按用户「确定就直接实现」的规则，直接去掉全局分支，不留 URL 开关式的补丁）：
1. 新增侧表 `public/unity-presets/stretch-geometry.json`：按 `preset slug → systems[{idx, name, anchor, evidence}]`
   只登记**已用真值帧量过**的层，并显式列出各 preset 的 `unmeasured` 层清单。
2. `unityLibrary.mergeStretchGeometry()`：与 `mergeCustomData` 同构（一次 fetch + 缓存），按 **idx 精确配对**、
   名字不符就跳过（`holy_trail` 有 4 个同名 `FuzzAdd_Soft`，按名找会静默改错层），只把 `anchor` 写到 api dump
   的系统块上；未登记的层不加字段。
3. `unityDocFromApi.convertSystem()` 透传 `stretchAnchor` → `ParticleDoc.stretchAnchor`（`types.ts` 新字段）。
4. `quarksBridge` / `ParticleSystem` / `VFXBatch` / `BaseBatchedRenderer` 全链路透传：`stretchAnchor` 进入
   `rendererSettings` 与 `StoredBatchSettings`（`SpriteBatch` 建材质读的是 `this.settings`，漏一行就恒回退），
   并加入批合并签名（不同锚点的系统绝不能并批，否则后者的 `uStretchAnchor` 覆盖前者）。
5. `SpriteBatch` 的零速拉伸分支：`anchor = settings.stretchAnchor ?? 0.663`（`?stretchAnchor=` 仍可诊断覆盖）。
   **未测层回退 0.663**，所以只有登记层行为变化。

**测量值（进表的两条）**：
| preset | idx | anchor | 依据 |
|---|---|---|---|
| holy_trail | 4 | 0.663 | Unity 真 quad 317×345；0.663 下我方 cover 0.0062 / bbox 0.082×0.107 / peak 0.1624 vs Unity 0.0058 / 0.081×0.095 / 0.1622 |
| holy_trail | 5 | 0 | Unity 真 quad 124×131；0 下 0.0026 / 0.060×0.055 / 质心 (448.1,476.6) vs Unity 0.0024 / 0.058×0.053 / (448.6,475.3) |

**验收**（`qa-perframe` 同口径，`?bg=0`，t=0.3，1024）：
- idx4 默认帧 **像素级不变**：RGB 数据 SHA1 = `4DDA7BE17857`，与 `r112-def4` / `r112b-def4` 三份完全相同
  （`cover 0.0062 / maskMean 0.0792 / peak 0.1624 / bbox 0.082×0.107` 逐项相同）。
- idx5 由 `cover 0.0015 / bbox 0.044×0.045` 收敛到 **`0.0026 / 0.060×0.055`**（Unity `0.0024 / 0.058×0.053`），
  `peak 0.1519`、`maskMean 0.0709` 不变（这两项本来就对齐，说明只动了几何）。
- 未登记层代表样本 `rock_pulsing_wall idx21`：SHA1 `76DB481D33AF` 与 r112 基线**逐位相同**
  → 回退 0.663 的路径没有漂移。
- 门禁：`vue-tsc` 0 错、`qa-trace` `diffs=0`（一致 1779 / 派生 104 / 无出处 22）、`vite build` 通过
  （1519.07 → 1519.95 kB）。

**残余（如实登记）**：
1. `stretch-geometry.json` 目前只有 holy_trail 的 idx4/idx5 两层是量过的；idx6/7/9/10/11/19/21/22 仍在
   `unmeasured`，靠 0.663 兜底——它们是否需要别的锚点未知，下一轮应按「每层一张 `-vfxMatTex 1` 分区色块帧
   → 量真 quad 四角 + 投影粒子世界位 → 反解 anchor」逐层落表，采样面要扩到 rpw / silver 的 stretch 层。
2. 内容/quad 的采样足迹（r110 的 `uvScale 1.5`）**没有进表**：r111 已证 idx4 与 idx5 的比值不同，
   套 1.5 会让 idx5 变差，故本轮只做几何、不碰 uv，等锚点表铺开后单独立 `uvFootprint` 字段。
3. idx4 仍是「quad 213×248 vs Unity 317×345」的裁切关系（锚点对、指标对、形态仍不完整），P2-8 维持 🟡。

### 8.r114 — arpg_arcane_aura 换成真值 A/B 直取（Stretch 轴/零速门/Mesh 3D 初始旋转）

**方法（换了打法）**：不再从指标反推，先给 Unity 加 `-vfxQuadDump 1`，把每个系统的 quad **屏幕四角 + quadEdge** 直接打出来（`[RTQ] t=.. sys=.. mode=.. quadEdge=(..) v0..v3`），
再用我方 `?dbgConst=1` 出同口径纯几何白块，一对一量「朝向/长度/落位」。合成帧只用来判整体 cover/亮度。

**三处根因（均已修）**：
1. **Stretch 长轴方向**（`stretched_bb_particle_vert.glsl.ts`）：原来零速固定世界 `-Z`、非零速 `+normalize(velocity)`；
   真值要求「长轴 = 粒子当前速度的**反向**」。aura idx5 速度 `(0,-0.0115,0)` ⇒ 轴 `+Y`（竖直条，`quadEdge 2.586×1.434`，
   底边 y=657.8 与粒子投影 y≈655 重合 ⇒ 从粒子向上长）；holy idx4 速度 `+Z` ⇒ 轴 `-Z`（与 r79 标定同向）。
2. **零速门**（`quarksBridge.stretchZeroSpeed`）：r79 只看 `startSpeed`，把「带 velocityOL 的层」也钉成零速→`-Z`，
   aura 的竖直条因此被画成朝深度方向的扁片（0.097×0.062 vs Unity 0.107×0.232）。现收窄为
   `Stretch && !hasVelocityOL && !(speedMin||speedMax)`；`hasVelocityOL` 在 velocityOL 挂载处置位。
   长轴符号逐层下发（`stretchAxisSign`，新增 uniform `uStretchAxisSign`，参与并批签名）：只有这组确证过的层取 `-1`，
   有 `startSpeed` 的层沿用 `+velocity` 标定（rpw idx21 因此不漂）。
3. **Mesh 层漏 3D 初始旋转**（`quarksBridge`）：aura idx8（`UV_Distorted_PolarCords`、align=Local）api 里
   `startRotationX=1.570796`、`meshBounds=XY 盘（薄轴 Z）`，Unity 把 XY 盘绕 X 转平 ⇒ `-vfxQuadDump` 是扁环 `0.62×0.122`；
   我方只做绕 Z 的 2D 自旋，盘面不动 ⇒ 画成正圆 `0.312×0.271`。新增 `has3DStartRotation`
   （三轴任一非零即判 3D，api 没导出 `separateAxes` 布尔），只对 `RenderMode.Mesh` 生效。

**A/B（同机位 `0,4,12 → 0,1.5,0` fov46 1024 seed1234，t=0.4/1.2/2.4/3.6）**：
- 合成 cover 我方 `0.1422 / 0.1536 / 0.1625 / 0.1502` vs Unity `0.1401 / 0.1476 / 0.1612 / 0.1495`（差 ≤3%）。
- idx8 `0.312×0.271`（正圆）→ **`0.315×0.092`**（扁环），Unity `0.254×0.082`：朝向已对，宽度仍偏 24%。
- idx5 `0.127×0.343` vs Unity `0.107×0.232`（高度偏高 ~1.4×，见残余①）；idx6 `0.165×0.214` vs Unity `0.200×0.262`。
- idx3 `Fuzz_Dark` 0.405×0.405 / maskMean 0.0717 与 Unity solo **完全一致**（此前怀疑的「深色方卡缺失」是误判，撤销）。
- 回归：holy idx4 `0.097×0.125`/cover 0.0085、idx5 `0.069×0.063`/0.0034；rpw idx21 `0.402×0.136`/cover 0.0185
  （Unity 0.0221/0.430，比 r113 的 0.0154/0.398 **更**贴近真值）。
- 门禁：`vue-tsc` 0、`qa-trace` `diffs=0`（一致 1779 / 派生 104 / 无出处 22）、`vite build` 通过（1521.82 kB）。

**残余（如实登记）**：
1. idx5 长度 1.4× 偏长：Unity `quadEdge` 长 2.586，我方按 `sizeY×lengthScale×批 scale` 得 3.49 世界单位；
   `sizeY`（TwoConstants 1..1.6）与 `lossyScale 2.4` 是否都进长度、还是只取其中一个，缺一次「同层改 sizeY 再量 quad」的实验。
2. 颜色/亮度：我方 idx5 偏暖黄（解算 color≈`[1,0.94,0.61]`），Unity 该层 quad 顶点色是暖白 `(255,244,181)`、
   合成里的白热/品红来自材质 ramp 叠加；合成 maskMean 我方 `0.118/0.122/0.166/0.134` vs Unity
   `0.146/0.193/0.211/0.198`（整体偏暗 ~25%），指向 ramp（`_MidColor/_WhiteColor`）与 `colorOL` 的复利口径，未动。
3. `stretchAxisSign` 的判据是「startSpeed 全 0 且有 velocityOL」，属**有证据的窄门**（quad dump 直接确证的对象都在此列），
   但全库未普查：其余 2826 个 Stretch 层是否同语义，需抽样后用同样方法（quad dump 四角 vs 粒子投影）复核。

### 8.r115 — size3D 逐轴曲线模式（arpg_arcane_aura idx5/6 的 sizeY 随机化）

**真值（新加了 `-vfxPartDump 1`，逐粒子打 `[RTP] t=.. sys=.. n=.. | pN age=.. size=.. start=.. vel=.. pos=..`）**
（`BatchRenderVFX.cs` `DumpParticles`；日志 `.qa-p28\logs\part5b.log`）：
- `Aura_Vertical` Unity 实采 n=2/5/8/9（t=0.4/1.2/2.4/3.6），粒子 `size` 0.49~0.78、`start` 0.50~0.78 —— 与随机区间 `sizeX [0.5,0.8]` 一致；
- 我方的 `size`（`qa-solo-grid` 粒子 dump）0.45~0.78、位置 `y=-0.022/-0.033/-0.043` 与 Unity `-0.022/-0.033/-0.043` **逐点相同**；
- Unity 侧 `p.velocity` 全 0（velocityOL 不进 `Particle.velocity`，不能用它判拉伸方向）。

**根因**：`size3D` 的 Y/Z 轴原来直接 `ConstantValue(sizeYmax)`（恒取上界），丢掉 api 逐轴曲线模式。
idx5 的 `sizeY` 是 `TwoConstants [1,1.6]`，Unity 逐粒随机 ⇒ 同一时刻多个粒子的拉伸长度不同；
我方全部顶 1.6 ⇒ 合成里光柱整体偏长偏硬。

**修**：`unityDocFromApi` 保留 `sizeYT/sizeZT`（mode/min/max），`quarksBridge` 用 `axisSizeGen` 按 mode 生成
（TwoConstants→`IntervalValue`、Constant→常数）。（`sizeX` 原本已走 `size.mode`，不受影响。）

**验收（同机位 t=0.4/1.2/2.4/3.6）**：
- idx5 solo：`bboxH 0.342/0.323/0.335/0.341`（随机化后逐帧不同；Unity `0.233/0.262/0.305/0.329`）——
  早期帧的差属**随机抽样**差（Unity t=0.4 只有 2 粒、取到 sizeY≈1.08；我方 2 粒取到 ≈1.42），不是长度口径错；
  t=3.6（9 粒）两侧收敛（0.341 vs 0.329）。
- idx6 solo：cover `0.0283 → 0.0427`（Unity 0.0408），bbox `0.178×0.294`（Unity 0.200×0.262）。
- 合成 cover `0.1418/0.1537/0.1618/0.1494` vs Unity `0.1401/0.1476/0.1612/0.1494`（≤4%）。
- 回归：holy idx4/5 **逐项不变**（sizeY 是 Constant 20.34，不受影响）；rpw idx21 cover `0.0185 → 0.0206`（Unity 0.0221，更近）。
- 门禁：`vue-tsc` 0、`qa-trace` diffs=0、`vite build` 1522.19 kB。

**残余**：合成 `maskMean 0.1211/0.1280/0.1682/0.1411` vs Unity `0.1464/0.1930/0.2106/0.1967`（整体仍偏暗 ~20%）。
已核对 **颜色不是原因**：`[RTQ] col` 与我们的粒子色逐点对齐（t=0.4 两侧 `(255,244,181)` / `[1,0.957,0.710]`，
t=1.2 `(255,240,157)` / `[1,0.941,0.616]`），`colorOL` 的 t=age/life 口径正确；差的量在 alpha/贴图填充率链，下一步单独查。

### 8.r116 —— Stretch 层接 UberFXSG 色带（`_USERAMP` 门控）+ `UBERFX` define 归位

**背景**：r115 收尾时合成 cover 已与 Unity 差 ≤4%，残余是「整体偏暗 ~20%」且我方合成里没有 Unity 那颗白热/品红核心。
本轮把残余定位到材质链：`arpg_arcane_aura` 的材质不在系统级 `material`（为 null），而在 `systems[N].mats[0]`，
idx5 = `ARPG_Arcane_Trail_02_M`、shader `Piloto Studio/UberFXSG`、kw 含 `_USERAMP`、
`c_WhiteColor [5.207547,0.56497,5.170516]`、`c_MidColor [2.996078,0,1.57831]`；
而 `SpriteBatch.ts` 的 `RenderMode.StretchedBillBoard` 分支**从不调用 `applyUberfx`**（缺口 46，r57 试过又退回）。

**改动**：`SpriteBatch.ts` Stretch 分支按 `userData.uberfx?.rampOn === true` 装配 `applyUberfx(defines, uniforms, uf)`；
`rampOn` 由 `unityDocFromApi.ts` 用 `/_USERAMP/` 判 kw 得到，是「这层的三色带在 Unity 侧真生效」。

**为什么只按 `_USERAMP` 门控（本轮实测，不是折中）**：同机位同参数（cam `0,4,12` / target `0,1.5,0` / fov 46 / t=0.3）A/B：

| 层 | 不装配 | 无条件装配 | 现在（ramp 门控） |
|---|---|---|---|
| aura idx5 | cover 0.0109 / peak **0.537** / 深蓝 | 0.0363 / peak 1.0 / **品红** | 0.0363 / peak 1.0 / 品红 |
| rpw idx19 | 0.4549 / 橙火 | **0.3123** / **黄绿** | 0.4549（逐位回到基线） |
| rpw idx21 | 0.0458 | **0.0210**（−54%） | 0.0458 |
| holy idx4 | 0.0216 | **0.0100**（−54%） | 0.0216 |
| holy idx5 | 0.0203 | 0.0165 | 0.0203 |

无条件装配会把非 ramp 层压暗兼变色的原因：`c_MainTextureChannel` / `c_MainAlphaChannel` 在我方被当成**权重整体相乘**
（rpw19 `channel=[0.5,0.5,0.5]`、`mainAlpha=[1,0,0,0]`），而 Unity 同层真值是 1.0 ⇒ swizzle 语义未标定，缺口 46 仍开着。
这也解释了 r57 当年观测到的「alpha 被压到 0.34×」——同一处通道语义。

**顺带的语义修正**：`uberfxMaterial.ts` 的 `defines['UBERFX'] = ''` 原来无条件置位（连 `uf` 为 undefined 的材质也置），
它把 alpha 从「贴图原样 a」切到「`c_MainAlphaChannel` 通道选择」。改为 `if (!uf) return;` 之后再置位。
实测对 5 个对照层**零差分**（说明这些层都带 `uf`），但消除了「无材质数据也走通道掩码」的错误状态。

**验收（同机位，`.qa-p28\r116-k-full` vs `.qa-p28\r116-aura-all`）**：

| t | cover 我方/Unity | maskMean 我方/Unity | 结论 |
|---|---|---|---|
| 0.4 | 0.1436 / 0.1401 | 0.1278 / 0.1462（−12.6%） | r115 时 0.1210 |
| 1.2 | 0.1548 / 0.1476 | 0.1360 / 0.1930 | r115 时 0.1256 |
| 2.4 | 0.1618 / 0.1612 | 0.1717 / 0.2105（−18.4%） | r115 时 0.1657 |
| 3.6 | 0.1500 / 0.1494 | 0.1489 / 0.1967 | r115 时 0.1339 |

cover 四项仍在 ±5% 内，maskMean 相对 r115 提升 5~11%，四层回归逐位回到基线。

**残余（下一轮入口）**：8×8 网格差分显示剩余亮度差**不是整体变暗**，而是集中在竖羽区域——
顶部两格我方 **+6.6/+7.9**（更亮），中部一格 **−26.1**（Unity 更亮）。即「亮区高度/位置」差，不是强度差。
证据：idx5 全 quad 足迹 `?dbgConst=1` 我方 0.182×0.356（t=0.4），Unity `-vfxMatTex 1` 分区帧 176×244 px（0.172×0.238）
⇒ 宽一致、高度 1.5×，仍属 `sizeY`（TwoConstants 1~1.6）逐粒随机抽样（r115 已证 t=3.6 两侧收敛 0.341 vs 0.329），
**不要动 size 乘数**。下一步应查 `c_WhiteColor` 三色带在**寿命轴**上的插值位置（`rampMidPos`）与竖羽内部的能量分布，
而不是继续改 alpha。

**门禁**：`npx vue-tsc --noEmit` 通过；`node tools/qa-trace.mjs` → 一致 1779 / 派生 104 / 无出处 22 / diffs 0；
`npx vite build` → 1522.27 kB。

### 8.r117 —— ramp 中点真值进 dump（`_MiddlePointPos/_MiddlePointPos1`）+ 端点顺序复核

r116 结案时指向「色带在寿命轴上插值位置错」，本轮先证伪该假设：ramp 的输入是**贴图 RGB 的饱和度 S**
（HLSL L869-870 `Unity_Saturation_float(ChannelPicker(texel), OneMinus(_Desaturate))`），与寿命无关。
于是把三个真正决定色带权重的标量从头核一遍：

1. **`_Desaturate` 默认值**：`UberFXSG.shadergraph` 的属性节点 `m_Value = 0.0`（`.qa-p28\_sg_desat2.py` 用括号回退解析取到），
   与 `UberFXSG` 源码一致；本材质 `ARPG_Arcane_Trail_02_M.mat` 也是 `_Desaturate: 0`，我方 `uRampDesat` 取 0 正确。
2. **`_MiddlePointPos` / `_MiddlePointPos1` 不是图默认的 0.5/0.5**：`ARPG_Arcane_Trail_02_M.mat` 里是
   `_MiddlePointPos: -0.056`、`_MiddlePointPos1: 0.552`。`unity-api` dump 从来没导出这两个 float（导出器的
   `m_Floats` 白名单里没有），`unityDocFromApi.ts` 只能写 null，`ramp-mid.json` 侧表也只对 42 个 ramp 材质兜底，
   于是 Web 端一律按 0.5/0.5 算。
   后果可算：`span = 1-mp`，`t1 = clamp(S-mp)/span`，`t0 = S*(t1-mp1)/span`。mp=mp1=0.5 时 S=0.3 得到 `t0=-0.30`，
   真值 mp=-0.056/mp1=0.552 只得 `t0=-0.061`；而 Unity 的 Remap 是**线性重映射不夹输出**、Lerp 也不夹，
   所以 `mix(Mid, Last, -0.30)` 会把色带外插成 `1.3Mid - 0.3Last` —— 这就是 idx7/idx5 我方 peak 恒 1.0、Unity 只到 0.58/0.93 的来源。
3. **端点顺序**：早前误判为「`mix(Last, Mid, t0)` 写反了」，本轮按 HLSL 原文核对后**撤回**：
   L806/L807 `_Property_4528 = _LastColor`、`_Property_bfa9 = _MidColor`，L896 是
   `Unity_Lerp_float3(LastColor, MidColor, t0)`，我方 `mix(rLast, rMid, rampT0)` 本就正确。
   代码里补了这条出处注释，避免下轮再翻一次。

**改动**
- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs`（不在本仓 git）：`m_Floats` 白名单加
  `_MiddlePointPos`、`_MiddlePointPos1`、`_Desaturate`、`_MultiplyNoiseDesaturation`，`DumpSystems -vfxOnly ARPG_Arcane_Aura` 重导。
- `public/unity-presets/unity-api/arpg_arcane_aura.json`：idx5/idx7 的 `ARPG_Arcane_Trail_02_M` 现带
  `f_MiddlePointPos: -0.056`、`f_MiddlePointPos1: 0.552`（下游 `unityDocFromApi` → `quarksBridge` → `uRampMidPos/1` 链路早已就位，无需改 TS）。
- `src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts`：仅补注释（端点顺序出处 + t0 允许为负的说明），逻辑未改。

**逐层 A/B（同机位 0,4,12 / target 0,1.5,0 / fov46 / 1024）**

| 层 | 我方 r116 | 我方 r117 | Unity 真值 | 结论 |
|---|---|---|---|---|
| idx5 maskMean | 0.1304 | 0.1254→0.1336 | 0.1134 | 仍高 18%，但 bbox 宽已对齐 |
| idx7 maskMean | 0.2313 | 0.1953→0.2313 | 0.1730 | 高 34%（detail 见下） |
| idx2 maskMean | 0.0548 | 0.0548 | 0.0557 | 一致（无 ramp 层未受影响） |
| idx8 maskMean / peak | 0.1307 / 0.4359 | 0.1307 / 0.4359 | 0.1317 / 0.4359 | **完全一致** |

**合成（`.qa-p28\r117-full` vs `\r116-aura-all`）**

| t | meanLum 我方/Unity | cover 我方/Unity | maskMean 我方/Unity |
|---|---|---|---|
| 0.4 | 0.0389 / 0.0383（+1.6%） | 0.1770 / 0.1401（+26%） | 0.1232 / 0.1462（−15.7%） |
| 1.2 | 0.0422 / 0.0436 | 0.1888 / 0.1476 | 0.1342 / 0.1930 |
| 2.4 | 0.0523 / 0.0512（+2.1%） | 0.1986 / 0.1612 | 0.1802 / 0.2105 |
| 3.6 | 0.0441 / 0.0453 | 0.1806 / 0.1494 | 0.1503 / 0.1967 |

**结论：整体能量（meanLum）已与 Unity 拉平（±2%）**，剩下的不是「偏暗」而是**空间分布**：
我方 cover 大 26%、maskMean 低 16%，即同样的总能量铺到了更大的面积上。

**下一步（已排除的坑先记下）**
- Mesh 层（idx7/idx8）足迹系统性偏大约 **1.24×**（idx8 bbox 0.315×0.092 vs Unity 0.254×0.082，
  可见环 0.269×0.080 vs 0.211×0.066），而 maskMean/peak 逐位相同 ⇒ 不是材质、是几何尺度。
  几何链：`unityMeshes` 把网格归一化到 max-span=1 → `transformedMesh(raw, meshBoundsMaxAxis)`。
  idx8 的 `meshBounds.size=[2,2,0]`、idx7 的是 `[2.358,2.369,0.053]`，而 `meshes/index.json` 的 idx8 bbox 原生 span 是 200
  （FBX 导入缩放 0.01 后正好 2）⇒ 说明 api 的 meshBounds 已是 Unity 运行时口径，本应自洽，1.24 的来源待查。
- `-vfxMatTex 1` 对 idx8 **不可用**（这次只吐出一个 66×25px 的 debug 块，不是 quad 分区帧），别再拿它当几何真值；
  idx5 当年能出 176×244 分区帧是特例。
- `?dbgConst=1` 我方 idx8 全 quad 0.611×0.202（含双面/透视），不能直接和可见环比。

**门禁**：`npx vue-tsc --noEmit` 通过；`node tools/qa-trace.mjs` → 一致 1779 / 派生 104 / 无出处 22 / diffs 0；
`npx vite build` → 1522.64 kB。

### 8.r118 —— 用 `-vfxPartDump` 硬真值推翻「Mesh 层几何放大 1.24×」的假设

r117 结尾把 idx7/idx8 的残余记成「Mesh 几何尺度 1.24×」，本轮用 Unity 逐粒子真值把这条否掉。

**硬真值（`.qa-p28\logs\rut-118-part8.log`，`-vfxSoloIndex 8 -vfxPartDump 1 -vfxTimes 0.4`）**

```
[RTP] t=0.4 sys=Radial_Noise mode=Mesh n=1 | p0 age=0.38/3 size=2.2 start=2.2 vel=0,0,0 pos=0,0,0
```

Unity 的 idx8 只有 1 个粒子，`size=start=2.2`、`pos=(0,0,0)`、无速度。我方同层用 `doc.size=2.2` 广播到三轴
（`size3D=false` ⇒ `sizeYGen/sizeZGen` 回落到 `sizeXGen`，`quarksBridge.ts:1386-1387`），
世界尺寸 = 归一化网格 span 1 × `meshBoundsMaxAxis`(=[2,2,0] 的 2) × size 2.2 = 4.4，与 Unity「原生 span 2 × 2.2 = 4.4」逐项相等。
⇒ **几何链是对的，1.24× 不存在**。

**那 bbox 为什么大 1.24×？** 该指标是「任一像素亮度超过极小阈值即计入」的包围盒，对边缘微光极其敏感，不能当尺度量。
改用**径向能量剖面**（`.qa-p28\_radprof8.py`：以能量质心为中心，按 40 个半径环统计能量，找 50%/90% 累积半径）：

| 指标 | 我方 r117 | Unity | 结论 |
|---|---|---|---|
| 质心 | (510.7, 518.9) | (511.0, 516.0) | 对齐 |
| r50 | 0.5375 | 0.5625 | 我方能量更靠内 4.7% |
| r90 | 0.7875 | 0.7875 | **完全相同** |
| 平均能量密度 | 19.0 | 18.6 | +2.2% |
| 逐环能量 | 与 Unity 逐环几乎重合（差异只在 5~12 环，`+6%/-10%`） | — | 形状一致 |

⇒ idx8 的形状、尺度、亮度全都对上了；bboxW `0.315 vs 0.254`、cover `0.0093 vs 0.0057` 的差是**边缘厚度**差，
不是几何差。r117 里「Mesh 层 1.24×」这条结论**作废**（已在本节更正，别再据此改 `meshBoundsMaxAxis`）。

**顺带清理的两条错误判据（写进 HANDOFF）**
- `bbox` / `cover` 是阈值型指标，会随边缘软硬漂移 ±30%；判断尺度必须用累积半径（r50/r90）或 Unity 的 `[RTP]` 逐粒子 `size/start`。
- `-vfxMatTex 1` 对 idx8 不可用（只吐 66×25px debug 块）；`-vfxPartDump 1` 才是逐粒子真值入口，输出打在 log 里的 `[RTP]` 行。

**下一步**：idx8 的能量密度 +2.2%、半径略内收，说明我方主贴图采样比 Unity「稍软稍亮」——
下轮查 `Tx_Noise_29` 的 mip/各向异性过滤与 `_USEUVOFFSET` 下 `5,3` 平铺 + `of=[0,1.3]` 的 wrap 方式（Unity `GetTransformedUV` 后再由 sampler 重复，我方 `fract` 折回），
以及 `_DistortionIntensity=0.2` 的 `Noise_TilingSoftWebbing` 扰动幅度。合成层的 cover 差主要在 idx5（竖直羽 1.5× 高，属 `sizeY` TwoConstants 逐粒抽样，r115 已定「不动 size 乘数」）。

### 8.r119 —— `sizeOLAxes.separateAxes` 逐轴曲线（idx5/6 竖直羽高的真因）+ `[RTP]` 补 `s3`

**真值（先补仪器再判）**：`-vfxPartDump 1` 原来只打 `GetCurrentSize`（size3D 系统的标量值其实只是 X 轴），
判不出竖直羽长度。本轮在 `BatchRenderVFX.cs:1688` 后再打一行 `s3=`（`Particle.GetCurrentSize3D`），
`-vfxSoloIndex 5 -vfxTimes 0.4,1.2` 得到：

```
[RTP] t=0.4 sys=Aura_Vertical mode=Stretch n=2 | p0 ... size=0.598 s3=0.598,1.076,1 | p1 ... size=0.757 s3=0.757,0.993,1
[RTP] t=1.2 sys=Aura_Vertical mode=Stretch n=5 | y: 1.138 1.05 1.043 1.202 0.952   (x: 0.567 0.717 0.739 0.538 0.644)
```

即 Unity 的 idx5 是 **size3D 逐轴独立**：X 走 `sizeX` TwoConstants [0.5,0.8]、Y 走 `sizeY` [1,1.6]、Z 恒 1，
再各自乘 **自己的 SizeOL 轴曲线**（`sizeOLAxes.x` 1→0.812、`y` 0.596→0.852→1、`z` 恒 1）。

**我方错在哪**：`unityDocFromApi` 只把标量 `sizeOL.keys`（= X 曲线）带进文档，`quarksBridge` 又用这一个
标量曲线同时乘三轴 ⇒ Y 拿到 0.96 而不是 0.88、Z 拿到 0.975 而不是 1.0，且 Y 的「短→长」形状被换成「长→短」。
运行期实例缓冲实测（`size` 属性 ÷2.4 = Unity 单位）：

| | p0 (x,y,z) | p1 (x,y,z) | 竖直羽长（max y×2.4） |
|---|---|---|---|
| r117（标量曲线） | 0.515, **1.232**, 0.975 | 0.686, **1.557**, 0.975 | 3.737 |
| 本轮（逐轴曲线） | 0.502, **1.359**, 1.000 | 0.648, **1.157**, 1.000 | 3.263 |
| Unity 真值 | 0.598, 1.076, 1 | 0.757, 0.993, 1 | 2.586~2.885 |

**改法**（两处，都是 Unity 语义而非系数）：
1. `unityDocFromApi.ts:889` 起：`s.sizeOLAxes` 存在时把 `separateAxes` 带进 `base.sizeOL`。
2. `quarksBridge.ts:1429` 起：`separateAxes && (sizeOLAxes.x|y|z 任一 live 轨)` 时改挂
   `Q.SizeOverLife(new Q.Vector3Function(TrackCurveGen(x), TrackCurveGen(y), TrackCurveGen(z)))` —— vendor 的
   `SizeOverLife` 本就有 Vector3 分支（`size.genValue(...).multiply(startSize)`），与「startSize3D 逐轴 ×
   SizeOL 逐轴」同构；`TrackCurveGen` 保证每粒子随机槽在 spawn 抽一次（与标量路径同一套 `rnd()`）。
   不满足 `separateAxes` 的层仍走原标量路径，`rock_pulsing_wall` idx19 这类「sep=false 但 x/y 曲线不同」的层不受影响。

**验收（arpg_arcane_aura，同机位 0,4,12 / target 0,1.5,0 / fov46 / 1024）**

| 指标 | Unity | r117 | r119 |
|---|---|---|---|
| idx5 solo bbox | 0.107×**0.232** | 0.154×**0.350** | 0.155×**0.290** |
| idx5 solo maskMean | 0.1130 | 0.1336 | 0.1330 |
| 合成 t=0.4 cover | **0.1401** | 0.1770 (+26%) | **0.1409** (−0.6%) |
| 合成 t=0.4 meanLum | 0.0383 | 0.0389 | 0.0338 (−12%) |
| 合成 t=0.4 maskMean | 0.1462 | 0.1232 | 0.1142 (−22%) |
| 合成 t=2.4 meanLum | 0.0512 | 0.0523 | 0.0388 (−24%) |

**库级影响面（必须记住）**：全库 `sizeOLAxes.separateAxes=true` 的层 **2015 个**，其中 **1861 个 X 曲线≠Y 曲线**，
所以这不是 arpg 专属改动。已抽两个回归 preset 做 stash 前后 A/B（`1_common_white`、`1_lightning_nova` 合成，t=0.4/1.5）：
meanLum 偏差 −2.5%~+0.6%、cover 偏差 ≤1%，无一侧系统性变差。

**顺带修的工具坑**：`tools/qa-layer-shot.mjs` 在本机当前布局下 `画布 {w:0,h:0}`（容器 clientWidth 覆盖未生效，
canvas 0×0 ⇒ `toDataURL` 返回 `data:,`）。本轮改用 `.qa-p28\_shot.mjs`：先 `Object.defineProperty` 覆盖 canvas 与
父节点的 clientWidth/Height 再调 `e.resize()`（连带 composer/bloom/depthTarget 一起改），同栈 `renderFrame` + `toDataURL`。

**结论边界**：本轮只闭合「竖直羽长度」这条几何语义；合成层仍有三处未对齐——cover 已对齐但 maskMean 低 22%、
Unity 的白热等离子核与大面积白色地面辉光我方仍偏蓝偏暗，指向缺口 46（`c_MainTextureChannel`/`c_MainAlphaChannel`
的通道选择语义）与 ramp 的 S 分布，不在几何侧。

**补记：缺口 46 的通道语义已由源码定案（无需再猜）**
- `SG_ChannelPicker`（`docs/uberfxsg.hlsl:536-561`）＝ texel 与 `_MainTextureChannel` **逐分量相乘**后 Combine 回 RGBA，
  **不求和不点乘**；`SG_ChannelPickerClamped`（L482-503）才是 `saturate(sum(texel*mask))` 并广播到 `.xxxx`，
  但 ramp 链用的是**非 Clamped 版**（L863-870），所以 ramp 的输入 `S` 是**逐通道**的 `Saturation(mul, 1-_Desaturate)`（L568-572 也是逐通道）。
  ⇒ 我方 `chRGB = texelColor.rgb * uChannel.rgb` + 逐通道 `rampS` **本来就是对的**，缺口 46 里「0.5 权重是选通道还是乘权重」这半条可以关掉。
- Alpha 链用 `SG_ChannelPickerAdd`（L702 起）＝ `saturate(dot(texel.rgba, mask))` 标量广播，我方 `saturate(dot(texelColor.rgba, uAlphaCh))` 一致。
- 所以 rpw19/holy4「一装 UberFX 就变暗」不能归给通道语义；idx7 peak 1.00 vs Unity 0.583 的差在 **UV 变换后采到的 texel 亮度/S**
  （`st=[1,1.5] / of=[0,-0.25]` 的 `GetTransformedUV` + sampler wrap 与我方 `uUvScale/uUvOffset + fract` 的差异），下轮查这里。

### 8.r120 Mesh 几何口径去重（worldSize 已含 lossyScale）＋ idx4/9/10 单层真值

**现象（r119 后仍在）**：idx7 / idx8 的 solo bbox 恰比 Unity 大 **20%~24%**，比值实测 1.204 / 1.24。

**根因**：`unityDocFromApi.ts:746-750` 把 `doc.transform.scale` 设成 **lossyScale**，`quarksBridge.ts:2327-2358`
再把它写进 `object.scale`（three 的节点缩放）；而 `meshBoundsMaxAxis` 取的是 `bounds.worldSize`
＝ `bounds.size × lossyScale`。⇒ 节点缩放已经把 lossyScale 乘过一次，**网格基准尺寸又乘了一次**，
几何被放大 1×lossyScale。idx7 的 lossyScale=1.2、idx8 同为 1.2，与实测 1.204/1.24 闭合。

**改法**（三处同一口径，都是「用本地尺寸」而非打补丁）：
1. `quarksBridge.ts:779-785` `meshBoundsMaxAxis`：`b.size || b.worldSize`（优先本地 `bounds.size`）。
2. `particles.ts:175-181` 同函数同步（同口径，避免两套实现漂移）。
3. `quarksBridge.ts:2280` `boundsSize`（供 `alignMeshAxis` 做轴置换）：同样取本地 `size`，否则轴置换后的
   尺寸也会带上 lossyScale。`alignedToUnityBounds`（L834-862）本就直接读 `bounds.size` / `bounds.min`，不受影响。

**验收（同机位 0,4,12 / target 0,1.5,0 / fov46 / 1024，t=0.4）**

| 指标 | Unity | r119 | r120 |
|---|---|---|---|
| idx7 solo bbox | 0.211×0.066 | 0.254×0.084 | **0.221×0.070** (+4.7%) |
| idx7 solo peak | 0.5829 | 1.0000 | 0.8597 |
| idx7 solo maskMean | 0.1730 | 0.2088 | 0.2030 (+17%) |
| idx8 solo bbox | 0.254×0.082 | 0.315×0.092 | **0.262×0.076** |
| idx8 solo maskMean | 0.1317 | — | **0.1308**（几乎全等） |
| 合成 t=0.4 cover | 0.1401 | 0.1409 | **0.1409** |
| 合成 t=0.4 bbox | 0.433×0.410 | — | **0.429×0.411** |
| 合成 t=0.4 maskMean | 0.1462 | — | 0.1060 (−27%) |
| 合成 t=2.4 cover | 0.1612 | — | **0.1619** |
| 合成 t=2.4 bbox | 0.479×0.437 | — | **0.471×0.439** |
| 合成 t=2.4 maskMean | 0.2105 | — | 0.1447 (−31%) |

⇒ 几何（cover / bbox）已收敛到 ±1%；残余是「铺得一样大但更暗/更稀」，能量侧问题。

**库级影响面 A/B（stash 前后，`1_common_white` / `rock_pulsing_wall` 合成，t=0.4/1.5）**
`1_common_white`：meanLum −2.4% / +0.2%，cover −2.0% / +0.1%；`rock_pulsing_wall`：meanLum −3.3% / +7.0%、
cover −1.2% / +4.6%。两侧都有，方向不一致且量级 ≤7%，无层消失、无系统性劣化。

**新真值：用 `-vfxSoloIndex 4,9,10` 一次批渲拿到 idx4/9/10 三层单层真值（t=0.4、2.4）**

| 层 | 拍点 | Unity | 我方 |
|---|---|---|---|
| idx4 `Trails` | t=2.4 | maskMean **0.5783**、peak **1.0**、bbox **0.199×0.195**、meanLum 0.0317、bright60 0.0140 | maskMean **0.0697**、peak 0.4631、bbox 0.413×0.270、meanLum 0.0212、bright60 0 |
| idx9 `Runes` | t=2.4 | cover 0.0032、maskMean 0.3663、bbox 0.138×**0.188**、peak 1.0 | cover 0.0008、bbox 0.143×**0.058**（偏扁） |
| idx10 `Ring_Runes` | t=0.4 | n=1（size 1.582）、bbox 0.021×0.151（贴边细条） | 圆环 0.182×0.188 |

**结论：idx4 `Trails` 就是 Unity 合成图里那条白热等离子环**，我方把它画成了「极暗的紫色游丝」——
maskMean 差 8.3×、peak 差 2.2×、bbox 方向也反（我方过宽过高）。合成层 maskMean 低 27%~31% 主要由它贡献。

**idx4 配置复核（排除误判）**：`render.mode=5`（"None"，靠 trails 出画面）、align=View、`startSpeed=0`、
`velocityOL` 全 0 ⇒ 位移完全来自 **NoiseModule**（strength 0.2~1）；Unity `GetCurrentVelocity` 不含 noise，
所以 `[RTP] vel=0` 是**真值而非 bug**；`t=2.4` n=14、pos 在 ±0.7 球壳、size 0.2~0.39。
材质 `Trail73`：`st=[0.5,0.5]`、`of=[0,0]`、**`pan=[-0.5,0]`**、`_USERAMP` 且 White/Mid 极亮
（`[3.48,3.14,0.80]` / `[9.73,6.42,3.21]`）、Last 为黑。运行时探针（`.qa-p28\_probe4.mjs`）已确认拖尾材质
define **确实含 `UBERFX_RAMP`** 且 `midPos/midPos1=0.5` 与材质一致 ⇒ 不是「ramp 没接」。

**新证据：主体贴图 UV 的 Unity 语义我方从未实现**（下轮的定案依据，本轮未改）
- Unity `Texture.hlsl` 的 `GetTransformedUV(uv) = uv * scaleTranslate.xy + scaleTranslate.zw`，`scaleTranslate`
  就是 `_MainTex_ST`；`docs\uberfxsg.hlsl:851-862` 主体链路是
  `TilingAndOffset(uv0, 1, _MainTexturePanning × time)` → `GetTransformedUV` → 用贴图自身 wrap 采样（Clamp）。
  ⇒ **主体 uv = (uv0 + pan·t) × ST + OF**。
- 我方 `tile_fragment.glsl.ts` 主体采样（L26 `mapUv = vUv` / L62 `texture2D`）只经 atlas `tileTransform`，
  **完全没有 `_MainTex_ST` 与 panning**；`st/of` 被 `quarksBridge.ts:1085-1113` 做成 `tex.repeat/offset`
  挂在 `vMapUv`（`mapTransform`）路径上——而主体根本不读 `vMapUv`；`pan` 与 `uDistortTime/uDetailTime/
  uAlphaOvTime/uDisolveTime` 这些时间 uniform 在 `uberfxMaterial.ts` 里初始化为 0 且**无任何更新点**
  （全库 grep 实证），所以 panning 恒定不动。idx4 的 `st=[0.5,0.5]` 意味着 Unity 只采左下 1/4，
  我方却整张采 ⇒ alpha/亮度分布必然不同。
- 注：AlphaOverride / DetailNoise / Dissolve 三条通道我方**已**按 `(uv0+pan·t)×ST+OF` 实现，
  只有**主体**这条缺 —— 属于同一语义的漏实现，不是风格差异。

**门禁**：`npx vue-tsc --noEmit` 通过 / `node tools/qa-trace.mjs` diffs 0（1905 行，一致 1779 派生 104 无出处 22）/
`npx vite build` 通过（1,522.93 kB，1m7s）。

**未闭合**（下一轮按序）
1. **主体 uv 加 `(uv0+pan·t)×ST+OF` + 时间 uniform 推进**（定案依据见上）→ 预期直接打 idx4 / idx7（`st=[1,1.5]`）/
   idx9（`st=[4,4]`）；单变量 A/B 后再评估库级影响。
2. idx4 拖尾几何：`widthOverTrail`（0.26→0.65→1，×1.531885）、`sizeAffectsWidth`、`textureMode=Stretch`、
   `textureScale=[2,2]`、`minVertexDistance=0`、`trailSamples=clamp(round(trailLife*60),1,200)` 是否与 Unity 同构。
3. idx9 bbox 偏扁（0.143×0.058 vs 0.138×0.188）、idx10 t=0.4 应为贴边细条而非圆环 —— 先归到第 1 条，若未解再单查。

### 8.r121 主体贴图 ST/pan 已成公式落地，但拖尾 uv 轴序不齐 ⇒ 暂不提交（代码存 stash）

**做了什么（按 Unity 语义，不是调参）**：主体采样补上
`GetTransformedUV( TilingAndOffset( uv0 + 扰动偏移, 1, _MainTexturePanning × TimeParameters.x ) )`
= `( uv0 + 扰动偏移 + pan·t ) × _MainTex_ST + OF`（`docs\uberfxsg.hlsl` L849-857）。
落点：`tile_fragment.glsl.ts` 主体采样前（`#ifdef UBERFX_MAINUV`）；`uberfxMaterial.ts` 装配
`uMainST/uMainOff/uMainPan` + `uUberfxTime`；`quarksBridge.ts` 把 `mainST/mainOff/mainPan` 透传
（flipbook 真图集的 Tiling 由 tileTransform 承担，主体按单位处理）；`engine.ts` 的 `syncUberfxTime`
补 `uUberfxTime` **并在实时播放循环里也调用**（此前只有 `renderFrame` 成片路径会同步，交互播放时时钟停在 0）。

**验收（t=0.4 明显改善，t=2.4 与 idx4 反而变差）**

| 指标 | Unity | r120 | r121(wip) |
|---|---|---|---|
| 合成 t=0.4 bright60 | **0.0233** | 0.0173 | **0.0233**（精确相等） |
| 合成 t=0.4 maskMean | 0.1462 | 0.1060 | 0.1231 |
| 合成 t=0.4 meanLum | 0.0383 | 0.0327 | 0.0351 |
| 合成 t=2.4 maskMean | 0.2105 | 0.1447 | 0.1292 |
| 合成 t=2.4 bright60 | 0.0384 | 0.0365 | 0.0285 |
| idx4 solo maskMean | 0.5783 | 0.0697 | 0.0601 |
| idx4 solo peak | 1.0 | 0.4631 | 0.2101 |
| idx4 solo bbox | 0.199×0.195 | 0.413×0.270 | 0.481×0.303 |

⇒ 公式本身是对的（t=0.4 的 bright60 已经与 Unity 逐位相等，说明「采对区域」这条生效了），
但 **t=2.4 与 idx4 退化**。按「A/B 不许变差」纪律，本轮**不提交**，代码存
`stash@{0}`（`r121-wip: 主体贴图 uv=(uv0+pan*t)*ST+OF`），下一步与拖尾 uv 轴序一起改完再 A/B。

**同时拿到的新真值：Unity 各槽采样器 wrap（新增 `-vfxTexWrap 1`，`BatchRenderVFX.cs` 打 `[TEXW]`）**

| 材质 | _MainTex | _AlphaOverride | _DetailNoise |
|---|---|---|---|
| mat_Glow_Alpha_NoSoft | Default-Particle/**Repeat**/Bilinear | none | none |
| FuzzAlpha_Soft | Default-Particle/Repeat | none | Default-Particle/Repeat |
| DemonSmoke_Trail5_Alpha_Extended_M | Trail73/Repeat | T_VFX__Primitive_triangle/Repeat | Tx_Noise_30/Repeat |
| ARPG_Arcane_Trail_02_M | Tx_SmokeTrail_06_Clamped/Repeat | gradient_004/Repeat | FX_Noise_04_T/Repeat |
| Paladin_Aura_Vertical_02_M | TX_Trail_01/Repeat | gradient_004/Repeat | TX_Noise_23/Repeat |
| Explosion_Shockwave_03_Distorted_M | Tx_Noise_29/Repeat | T_Gradient_Line_V20/Repeat | Noise_TilingSoftWebbing/Repeat |
| Mana_symbols_add_Soft | RainbowMirrorNoise/Repeat | Mana_Runes_fb/Repeat | Tx_Noise_19/Repeat |
| Paladin_Runes_Ring_01_Distorted_M（idx10） | FX_Ring_Runes_02_T/**Clamp** | Tx_Noise_29/Repeat | FX_Horizontal_Gradient_Noise_Packed_T/Repeat |

⇒ 我方 `needRepeat` 一律 `RepeatWrapping` 对 7/8 正确；**唯一例外是 idx10 的 `_MainTex`，Unity 是 Clamp**。
（注意贴图名带 `_Clamped` 不代表导入设置是 Clamp：`Tx_SmokeTrail_06_Clamped` 实际是 Repeat。）

**为什么 idx4 反而变暗 —— 指向拖尾 uv 轴序**：`Trail73.png` 实测 512×256，四象限亮度
TL/BL/TR/BR mean = 35.8/51.2/65.4/43.4、max 225~242（四块都亮），`ST=[0.5,0.5]` 只采左下 1/4
**不该让 peak 从 0.46 掉到 0.21**。⇒ 差异在「拖尾 uv0 的 u/v 分别沿哪条轴（宽/长）、v 从头部还是尾部起算」，
以及 `pan=(-0.5,0)` 滚动的是哪条轴；`ST` 只是把这条差异放大了。下一轮先用 `UvProbe` 量拖尾 uv0 真值再改公式。

**门禁**：`npx vue-tsc --noEmit` 通过（r121 代码在 stash 中，工作区为 r120 状态）。

### 8.r122 拖尾 uv 真值：Unity 的 uv.x 不是均匀 0→1（两种变体都只赢一半）

**新增仪器**（`BatchRenderVFX.cs`，不在本仓库）：`-vfxUvProbe 1` 现在同时换 `ParticleSystemRenderer.trailMaterial`
（此前只换 `sharedMaterials`，拖尾材质是独立槽 ⇒ 探针图里根本没有拖尾）；并打 `[TRAILPROBE]`。

`[TRAILPROBE] Trails trailMat=UvProbeMat ratio=1.00 minVertexDist=0.000 textureMode=Stretch worldSpace=False
alignment=View sizeAffectsWidth=True renderMode=None`

**探针解码**（`.qa-p28\_uvprobe_decode2.py`，用 R>128 当覆盖标记，A/255 = uv0.x，scale=1）：

| 量 | 值 |
|---|---|
| 覆盖像素 | 31782 |
| bbox（1024 画布） | x 394~617、y 470~679（≈0.218×0.204，与 Unity 合成 bbox 0.199×0.195 同量级） |
| uv0.x min/max/mean | **0.043 / 1.0 / 0.801** |
| 按半径分箱的 u 极差 | 0.401（13 个有效箱） |
| 按角度分箱的 u 极差 | 0.525（36 个有效箱） |

⇒ 关键结论：**Unity 拖尾的 uv.x 不是「沿长度均匀铺 0→1」**，可见区域的均值 0.80、几乎贴 1.0，
只有起头一小段到 0.04。我方 `u = i/trailLength`（均匀）与它对不上 —— 这不是「翻转一下」能解决的，
而是**参数化的分布不同**（Unity 侧更像按点龄/寿命累计，`minVertexDistance=0 + ratio=1` 下点密度也随速度变）。

**两个变体的 A/B（对照 Unity 合成真值 t=0.4 / 2.4 与 idx4 t=2.4）**

| 指标 | Unity | r120 | r121（仅 ST/pan） | r122（ST/pan + 拖尾 u 翻转 head=0） |
|---|---|---|---|---|
| 合成 t=0.4 bright60 | 0.0233 | 0.0173 | **0.0233** | 0.0149 |
| 合成 t=0.4 maskMean | 0.1462 | 0.1060 | **0.1231** | 0.1056 |
| 合成 t=2.4 maskMean | 0.2105 | 0.1447 | 0.1292 | **0.1637** |
| 合成 t=2.4 meanLum | 0.0512 | 0.0407 | 0.0383 | **0.0440** |
| 合成 t=2.4 bright60 | 0.0384 | 0.0365 | 0.0285 | 0.0467（过冲） |
| idx4 maskMean | 0.5783 | 0.0697 | 0.0601 | **0.1715** |
| idx4 peak | 1.0 | 0.4631 | 0.2101 | **1.0000**（首次对齐） |
| idx4 cover | 0.0200 | 0.0098 | 0.0095 | 0.0341 |
| idx4 bbox | 0.199×0.195 | 0.413×0.270 | 0.481×0.303 | 0.458×0.254 |

⇒ 翻转把 idx4 的 **peak 首次打到 Unity 的 1.0**、maskMean 翻到 0.17（仍差 3.4×），t=2.4 合成也明显回升；
但代价是 t=0.4 的 bright60 从「精确相等」掉到 0.0149。**两边都只赢一半 ⇒ 不是方向问题，是分布问题**，
按纪律两个变体都不提交：`stash@{1}` = r121（仅 ST/pan）、`stash@{0}` = r122（ST/pan + u 翻转）。

**下一步（唯一主线）**：让拖尾 uv0.x 与 Unity 的「非均匀分布」同构 —— 用 `-vfxUvProbe -vfxUvCh 3` 再取 uv0.y
（确认宽度方向的值域是 0~1 还是也非均匀），并按 `[TRAILPROBE]` 的 `ratio/minVertexDistance/textureMode=Stretch`
重算点采样密度；改完再把 ST/pan 一起打开做 A/B。

### 8.r123 拖尾三点根因：textureScale / 轨道欧拉外扩 / 局部圆心

**结论：`Trails` 层（idx4）此前不是「宽度/贴图/翻转」问题，而是三处语义缺口叠加。**

1) **TrailModule.textureScale 未乘进 uv**（Unity Stretch 模式 uv = 归一化长度 × textureScale）：
   真值 `Trails.textureScale = [2,2]`。探针 `-vfxUvProbe -vfxUvCh 2` 解出 `uv0.x` min 0.043 / max 1.0 / **mean 0.801**
   —— 若沿长度铺 0..1，`saturate(1·u)` 不可能长出这种「贴 1 饱和」的分布，只有值域 0..2 才会。
   缺这一层时我方 u 恒 0..1，再叠主体 `ST=0.5` 就正好差 2 倍采样域。
   实现：`quarksBridge` 把 `trailsCfg.textureScale` 下传 `trailShape.textureScale`；`BaseTrailBatch` 里
   `u = (i/L + col)·tileWidth × ts.x`、`v = 0/1 × tileHeight × ts.y`。r122 的 u 翻转假设同时撤销（方向不是根因）。

2) **轨道速度用欧拉积分导致半径指数外扩**：旧实现把 `v = ω×r` 当速度逐帧积分，半径按 `sqrt(1+(ωdt)²)`
   增长。实测 idx4 拖尾中心线 bbox 从 0.95 半径一路外扩到 2.1，Drag 表现为螺旋逃逸成丝。
   Unity 的 orbitalVelocity 是「绕局部轴的角速度」，位置层等价于**精确旋转** ω·dt（Rodrigues）。
   真值也坐实它不是全 0：`orbitalX mult=1`（−0.816→−0.615）、`orbitalY/Z mult=10`（9.25→4.10 / −8.17→−3.79）、
   `speedModifier` 曲线 1→0.676 —— 台账里「orbital 全 0」的旧结论作废。

3) **轨道圆心用了世界坐标**：`particle.position` 在 quarks 里是**发射器局部坐标**（拖尾批写顶点时才乘 emitter 矩阵），
   而旧实现拿 emitter 世界位置当圆心 → 凭空引入 `|emitter 位移|` 的半径（实测多出约 1.5）。
   改成局部轴 + 局部原点（orbitalOffset 默认 0），并把「引擎随后会 `position += velocity·dt`」这一份先减掉，
   避免又退化成欧拉外扩。

**验收（idx4 拖尾中心线包围盒，世界单位）**

| 阶段 | bbox | 屏幕 bbox |
|---|---|---|
| 修复前 | 3.74 × 2.89 × 3.56 | 0.413 × 0.270 |
| 欧拉 → 精确旋转 | 2.84 × 2.69 × 2.47 | 0.360 × 0.292 |
| 再修局部圆心 | **2.06 × 1.86 × 2.01** | **0.247 × 0.248** |
| Unity 真值 | ≈2.04 直径 | 0.199 × 0.195 |

**像素 A/B（idx4 solo t=2.4）**

| 指标 | 修复前 | r123 | Unity |
|---|---|---|---|
| peak | 0.4631 | **1.0000** | 1.0 |
| maskMean | 0.0697 | 0.1525 | 0.5783 |
| cover | 0.0098 | 0.0398 | 0.0200 |
| bbox | 0.413×0.270 | 0.247×0.248 | 0.199×0.195 |

合成帧：t=0.4 maskMean 0.1113 / bright60 0.0191 / meanLum 0.0334（Unity 0.1462 / 0.0233 / 0.0383）；
t=2.4 maskMean 0.1388 / bright60 0.0344 / meanLum 0.0397（Unity 0.2105 / 0.0384 / 0.0512）。
库级 A/B（`1_common_white` / `rock_pulsing_wall`，t=0.4/1.5）：cw −2.2%/+1.6%（meanLum）、+0.6%（cover）；
rpw −4.0%/−6.1%（meanLum）、+0.3%/+13%（cover）——双向、无层消失。

**剩余差异（下一轮主线）**：形状已闭合，但**环偏暗**：我方覆盖面积约 2× 于 Unity、环内平均亮度只有 1/4。
`_USERAMP` 已确认接通（`uRampWhite=[3.48,3.14,0.81]`、`uRampMid=[9.73,6.42,3.21]`、midPos=0.5），
`Trail73` alpha 全 255（不是贴图 alpha 低），所以下一步查**顶点色 alpha × 混合方程**（Unity `Blend` 状态不在
preset 数据里，需要从 shader/材质真值取），以及拖尾点采样密度（当前每条约 25 段 → 12 rad 转一圈出现明显折线）。

### 8.r124 混合/色空间口径排除 + 宽度二次应用 A/B（未提交）

**本轮只做取证，不改渲染路径**（工作树停在 r123 `1c56ea3`）。

1. **混合口径同一**：Unity 材质 `DemonSmoke_Trail5_Alpha_Extended_M.mat` 真值 `_SrcBlend: 5`（SrcAlpha）、
   `_DstBlend: 1`（One）、`_ZWrite: 0`、`_CullMode: 2`；我方拖尾批次探针为 `blending=5 CustomBlending`、
   `blendSrc=204`（SrcAlphaFactor）、`blendDst=201`（OneFactor）——数值等价，**「混合方程导致偏暗」被排除**。
2. **色空间口径同一**：`ProjectSettings.asset` 的 `m_ActiveColorSpace: 0` = Gamma（不是 Linear）；
   我方 preset 模式已经是 raw gamma（贴图 `NoColorSpace` + 输出 `LinearSRGBColorSpace` + `NoToneMapping`
   + exposure 1.0），**「gamma 双解码导致偏暗」被排除**。
3. **发现宽度被应用两次**：桥接层把 `widthOverTrail` 同时挂成 `Q.WidthOverLength` 行为（改 `current.size`）
   与 `material.userData.trailShape.width` LUT（`BaseTrailBatch` 再乘一次），即曲线被平方。
   拔掉行为后实测 idx4 solo t=2.4：`width.max` 2.197 → 0.491、`width.mean` → 0.0077、中心线 bbox 1.82×1.85×1.73；
   像素：peak 1.0000、maskMean 0.2013（r123 0.1525、Unity 0.5783）、cover 0.0135（r123 0.0398、Unity 0.0200）、
   bbox 0.166×0.170（Unity 0.199×0.195）。合成：t=0.4 maskMean 0.1099 / t=2.4 0.1317、meanLum 0.0332 / 0.0386
   （r123：0.1113 / 0.1388、0.0334 / 0.0397；Unity 0.1462 / 0.2105、0.0383 / 0.0512）。
   库级 A/B（r123 → 拔行为）：`1_common_white` meanLum 0.1064→0.1084 / 0.1261→0.1233；
   `rock_pulsing_wall` meanLum 0.3315→0.3566 / 0.1834→0.2179（bright60 +3%/+20%，t=1.5 最明显）。
   **判定**：cover 与 Unity 的比值在「单次=0.675、双次=1.99」之间，真值宽度落在两者之间
   （≈1.2× 单次），继续猜倍数没有意义；且 rpw 亮度 +19% 无 Unity 真值可判方向 ⇒ **不提交，已回退**。
4. **形态差异（图像级，比数字更直接）**：Unity 是**一个厚环**（外径≈204px、内孔≈80px、大片白色饱和、紫白过渡），
   我方是**数条细带分层**（上下两条明显分离的椭圆 + 紫色低亮度）。每像素能量：Unity cover×maskMean=0.0116，
   r123=0.0061，r124=0.0027 ⇒ 先要解决「轨迹堆积密度/带宽」再谈 alpha。

**下一步（需真值，不是猜）**：Unity 侧取拖尾 ribbon 宽度真值。可行入口：`-vfxPartDump 1` 的 trails 段已带
`trailWidthEval`（t=0.5 处的曲线值）与 `minVertexDistance`（idx4 实测 `0.000`、其余 0.2）、`ratio=1.0`
—— 先确认「Unity 顶点 = 每帧采样」这一条，再用每帧点距 × 宽度公式反推 ribbon 全宽，与我方
`width = size × widthOverTrail` 逐一对照，避免继续用 cover 比值倒推倍数。

### 8.r126 拖尾 uv：textureScale 只乘 u 轴（v 轴保持 0/1）

**真值**（Unity idx4 t=2.4，`-vfxUvProbe -vfxUvScale 0.4` 避免 A 通道截断）：
- `uv0.x` min 0.000 / p10 0.314 / mean 1.031 / p90 1.716 / **max 2.000** ⇒ u 轴确实乘了 `textureScale.x=2`。
- `uv0.y` min 0.000 / p10 0.000 / mean 0.476 / p90 1.304 / **max 1.500** ⇒ v 轴**不是** 0..2，
  我方向 v 也乘 `textureScale.y` 属于把「Stretch 的长度轴倍率」误套到横截面轴。

**改法**：`BaseTrailBatch` 的 `v0/v1` 不再乘 `textureScale.y`（u 轴照旧乘 `textureScale.x`）。

**像素 A/B（idx4 solo，t=0.3 / t=2.4）**

| 指标 | r123（v 也乘） | r126（只乘 u） | Unity |
|---|---|---|---|
| cover t=2.4 | 0.0398 | **0.0246** | 0.0200 |
| maskMean t=2.4 | 0.1525 | **0.3390** | 0.5783 |
| peak t=2.4 | 1.0000 | 1.0000 | 1.0000 |
| bbox t=2.4 | 0.247×0.248 | **0.197×0.239** | 0.199×0.195 |
| maskMean t=0.3 | 0.1432 | 0.1445 | 0.5490 |

合成帧：t=0.4 maskMean 0.1099（r123 0.1113）、t=2.4 0.1329（0.1388）；
库级 A/B：`1_common_white` meanLum 0.1067/0.1234（r123 0.1064/0.1261，−0.3%/−2.1%）；
`rock_pulsing_wall` 0.3598/0.2105（0.3315/0.1834，+8.5%/+14.8%），cover 与 bbox 无层消失。

**仍未闭合**：idx4 每像素能量仍只有 Unity 的 0.59×（0.339×0.0246 vs 0.5783×0.0200），
下一步查 ramp 前的 S 值（`ChannelPicker(_MainTexChannel)` 采样灰度）与 Unity 同帧值。

### 8.r127 可复现性：粒子随机源此前从未装种（r126 结论作废）

**发现**：同一进程、同一时间点连拍三帧（`idx4 solo t=2.4`）三项指标全不一致：

| 同一 t=2.4 的三次连拍 | cover | maskMean | peak | bbox |
|---|---|---|---|---|
| #0 | 0.0289 | 0.1724 | 1.0000 | 0.232×0.223 |
| #1 | 0.0010 | 0.0803 | 0.4537 | 0.158×0.164 |
| #2 | 0.0222 | 0.0942 | 0.5063 | 0.229×0.274 |

根因：`src/core/rng.ts` 的分流 PRNG 一直没人安装种子 —— `installSeededRandom()` 全仓零调用，
`rnd()` 恒回落原生 `Math.random`，`seek()` 每次重放都消耗一条新序列，于是**所有像素 A/B 都在噪声里比较**。
r126 的 `textureScale` 只乘 u 那把「改前 0.0398 → 改后 0.0246」也属跨序列比对（且该 commit 实际只改了
`if` 条件、`v0/v1 *= texScaleV` 仍在，对 idx4 是 no-op）——**该结论作废，改动已随 r127 回滚**。

**改法**（`src/core/engine.ts`）：构造时安装种子，默认 `20261210`，`?seed=<n>` 换序列。
装种后同 t 连拍三帧逐位一致（cover/maskMean/peak/bbox 完全相同）。

**新口径（此后所有 A/B 必须遵守）**：同一时间点先确认 `?seed` 固定且单帧可复现；单系统覆盖面积随
种子变化本就很大（idx4 只有约 10 条 ribbon，实测 t=2.4 cover 在三颗种子下为 0.0017 / 0.0121 / 0.0615），
因此「面积/均值」类指标必须多时间点多序列取包络，不能单帧定论。

**附带否定**：把 v 轴改成实测的 0..1.5（`v1 *= texScaleV * 0.75`）在 t=2.4 让 maskMean 掉到 0.1216，
比现状更差，已回退 —— Unity `uv0.y` 的 1.500 上界来源仍未解释，暂按现状保留。

### 8.r128 七时间点真值包络：合成几何已对齐，残差只剩亮度（随时间递减）

Unity 真值目录 `.qa-p28\r128-uni-s4\`（`-vfxTimes 0.2,0.4,0.6,1.0,1.4,1.8,2.4`，同时给 solo idx4 与 composite
两套图，是第一条可复用的多时间点真值序列）；我方同时间点 `.qa-p28\r128-full\`（`?seed=20261210`，帧间逐位可复现）。

**合成层（idx -1，七帧）**

| t | cover 我方 / Unity | bbox 我方 / Unity | meanLum 我方 / Unity | bright60 我方 / Unity |
|---|---|---|---|---|
| 0.2 | 0.1226 / 0.1219 | 0.390×0.387 / 0.393×0.384 | 0.0304 / 0.0314 | 0.0116 / 0.0132 |
| 0.4 | 0.1409 / 0.1401 | 0.429×0.411 / 0.433×0.410 | 0.0333 / 0.0383 | 0.0186 / 0.0233 |
| 0.6 | 0.1436 / 0.1428 | 0.444×0.413 / 0.450×0.411 | 0.0352 / 0.0421 | 0.0242 / 0.0282 |
| 1.0 | 0.1478 / 0.1468 | 0.468×0.417 / 0.475×0.413 | 0.0353 / 0.0424 | 0.0212 / 0.0311 |
| 1.4 | 0.1488 / 0.1480 | 0.472×0.419 / 0.479×0.413 | 0.0371 / 0.0465 | 0.0260 / 0.0356 |
| 1.8 | 0.1492 / 0.1484 | 0.472×0.419 / 0.479×0.415 | 0.0386 / 0.0455 | 0.0310 / 0.0350 |
| 2.4 | 0.1619 / 0.1612 | 0.471×0.438 / 0.479×0.437 | 0.0380 / 0.0513 | 0.0285 / 0.0387 |

结论：**覆盖面积与包围盒七帧全部在 1% 内**，合成层的几何、缩放、布局已经对上了；残差集中在亮度，
且随时间线性恶化（meanLum 比值 0.97 → 0.74，bright60 0.88 → 0.74）。我方亮度在 t≈1.4 就封顶，
Unity 一路涨到 2.4 —— 说明差异在「同一批粒子在寿命内的累积」，不在静态宽度。

**solo idx4 的宽度之争（r124 遗留）**：固定 seed 后把 `Q.WidthOverLength` 拔掉重测七帧，
cover 均值 0.0213（现态）→ 0.0109（单次应用），Unity 0.0139。也就是说现态 1.53×、拔掉 0.78×，
真值夹在中间且**逐帧不恒定**（t=0.2 需要 1.0×、t=2.4 需要接近 0.8×）。所以 r124 的「宽度二次应用」
不是一个能整体除掉的常数因子，已保持现状、不再回滚代码。

**下一步**：查拖尾记录的历史长度/寿命 —— 我方拖尾顶点里有大量零宽尾点（`_probe_shape.mjs` 实测
20000 顶点、顶点色 alpha mean 0.021），怀疑 `trailSamples` 截断导致 ribbon 有效长度偏短，
从而「同一脚印里叠的层数更少、亮度更早封顶」。

### 8.r129 拖尾宽度真值闭环：widthOverTrail 被平方（移除 Q.WidthOverLength）

**Unity 粒子级真值**（`-executeMethod VFXBatchRenderer.DumpParticles -vfxOnly ARPG_Arcane_Aura -vfxTimes 0.2,0.6,1.4,2.4`，
落 `.qa-p28\r129-uni-dump\arpg_arcane_aura-particles.json`）：

| idx4 Trails | t=0.2 | t=0.6 | t=1.4 | t=2.4 |
|---|---|---|---|---|
| count / alive | 5 | 9 | 10 | 14 / 13 |
| currentSize mean | — | — | — | **0.2396**（max 0.364） |
| posSize (世界包围盒) | — | — | — | 1.561 × 1.761 × 1.411 |
| currentVelocity | — | — | — | 全 0 |
| colorMean | — | — | — | [0.3375, 0.3174, 0.8667, 0.8423] |

我方同刻粒子数也是 **14**（`_probe_count.mjs`），所以「层数/命数」这条不是差异来源。
Unity 的 ribbon 全宽 = `currentSize × widthOverTrail` ≈ 0.24 × 1.0 × 发射器缩放 1.2 ≈ **0.29** 世界单位。

**根因**：`quarksBridge` 给带 Trails 的系统挂 `Q.WidthOverLength`，把 `widthOverTrail` 写进 `current.size`；
`BaseTrailBatch` 又乘一次 LUT —— 同一个倍率**平方**。改前 width 属性 max **2.196** / 非零均值 0.971，
是 Unity 的 3 倍多，直径 1.6 的环被填死（中心无孔）、颜色摊到 3 倍面积上（逐像素偏暗）。
移除该行为后 width max **0.436** / uv.x max 1.472，与 Unity 的 0.29~0.44 同量级。

**七帧回归**（`?seed=20261210`，`.qa-p28\r129-full\` vs `.qa-p28\r128-uni-s4\_composite\`）：cover 与 bbox 仍逐帧一致
（0.1226/0.1409/0.1436/0.1478/0.1488/0.1492/0.1619 对 Unity 0.1219/0.1401/0.1428/0.1468/0.1480/0.1484/0.1612），
meanLum 0.0301→0.0383（Unity 0.0314→0.0513）；solo idx4 cover 均值 0.0109（Unity 0.0139）。

**残差归位**：几何（宽度、层数、包围盒、投影）已闭合，剩下的是**逐像素亮度**——
Unity 该层粒子色 R/G 0.34/0.32、B 0.87、alpha 0.84，拖尾着色器还要乘 ramp(S) 与贴图；
我方同刻 solo maskMean ≈0.13 而 Unity ≈0.50，说明 S 值口径（`ChannelPicker(_MainTexChannel)` 取到的灰度）
仍偏暗，下一步就查这一项，不再动几何。

### 8.r130 — 亮度残差定位：几何已排除，问题锁定在片元 alpha/亮度的乘法链

**先修环境**：C 盘当时 0.00 GB 空闲（连工具脚本都写不进去），清掉 `%TEMP%` 里 4 天前的大块残留
（`s4b_*.l2d3` 等）释放 3613 MB，dev server 与抓帧脚本恢复。

**排除几何（关键反证）**：`?dbgConst=1`（片元强制 rgb=常数、a=1）拍 solo idx4 t=2.4，
`.qa-p28\r130-dbgconst\`：cover **0.0349** / bbox **0.237×0.203**，比 Unity 同刻 cover 0.0200 还**更大**，
画面是一整块填满环内的白色实体。⇒ 拖尾带子的几何足迹（宽度、长度、重叠）已经够了，
正常帧里只剩 1~2 px 亮脊，纯粹是**每个片元的 alpha/亮度太小**，不是宽度不足。

**排除粒子与 LUT**：
- `q.particles`（TrailParticle）颜色均值 `[0.392, 0.281, 0.868, 0.842]`，Unity `DumpParticles` 真值
  `[0.3375, 0.3174, 0.8667, 0.8423]` —— 起始色/colorOverLifetime 已对齐。
- `settings.material.userData.trailShape` 存在且正确：colorOverTrail alpha LUT `0→1(平顶)→0`、
  widthOverTrail `0.40→1.53`、`textureScale [2,2]`、`sizeAffectsWidth/inheritColor` 均按真值烘焙。
  （r129 期间看到的“trailShape 为空”是读错了对象：场景里的 ShaderMaterial 是 TrailBatch 新建的，
  几何读取侧用的是 `settings.material`，LUT 在那边。）

**当前最可疑的三处（按证据强度排序）**：
1. `_AlphaOverride` 未绑定：拖尾材质 `alphaMap=null`、defines 无 `UBERFX_ALPHAOV`，而材质
   `c_AlphaOverrideChannel=[10,0,0,0]`（权重 10 的遮罩，Unity 里负责把拖尾抠成斜切形状）。
   这条路若在 Unity 里承担主体 alpha 的乘子，缺失会直接改变逐像素强度分布。
2. 主体 ST 未进着色器：`uMainST=[1,1]`，但材质 `_MainTex_ST=(0.5,0.5)`（桥接层写的是
   `render.uvScale`，store 里确实是 `{0:0.5,1:0.5}`，但实际装配出来的 uniform 是 1）——
   说明转换器产出的字段与引擎实际构建用的 doc 之间有一处断链，panning 也因此在 uv 上双倍位移。
3. ramp 前的 S：主贴图（512×256，colorSpace 原始、alpha 全 1）RGB 均值仅 0.192，
   按 HLSL L866-901 的公式 S≈0.19 → C≈0.04×Mid（暗），而 Unity 同层是白热。
   若 S 口径真是这样，Unity 不可能那么亮 ⇒ S 的取值或采样区域仍有一处与 Unity 不一致。

**本轮无代码改动**：试过的 ST 修正（改从 `doc.mat.mainTex.st` 取）在本机实测对 uniform/截图零差分
（`uMainST` 仍为 1），已回退，不留无效补丁。下一步 r131：先把 (1)(2) 的装配链量清并修好，
再回头验 S。

### 8.r131 — ST 断链查清：Trail 层的 TAS=4×4 把 `_MainTex_ST` 顶掉；修 ST 反而更暗，已回退

**1. `uMainST=[1,1]` 的成因查明（不再是悬案）**：不是「转换器字段丢失」，也不是「探针读错对象」。
`unityDocFromApi` 确实把 `_MainTex_ST` 写进 `render.uvScale`，store 里 Trails 对象实测
`render.uvScale=[0.5,0.5]`、`render.flipbook={enabled:true, cols:4, rows:4}`。桥接层
`quarksBridge.ts:1099` 的 `fbAtlas = fb.enabled && (cols>1||rows>1)` 对 trail 层同样成立，
于是 `uvScale` 被强制成 `[1,1]`（`mainST: fbAtlas ? [1,1] : …`）。⇒ uniform 为 1 是**设计使然**，
根源是「把 trail 层当成 sprite 图集」这个口径。

**2. 把 trail 层排除出图集，是变暗而不是变亮（已回退）**：临时改 `fbAtlas = … && !doc.trails?.enabled`
（Trails 因此走 `_MainTex_ST=(0.5,0.5)`），同机同 t=2.4 实测
maskMean 0.1144 → **0.1050**、cover 0.0188 → **0.0134**、peak 0.9187 → **0.6463**、bbox 0.230×0.196 → 0.212×0.172。
全项变差 ⇒ 单改 ST 不是解，`_MainTex_ST` 之外还有 trail UV 的生成口径差异（Unity 丝带的 uv0
由 trail 模块按弧长/宽度生成，我方 `BaseTrailBatch` 用的是 `u=(i/trailLength+col)*tileWidth`），
两边 uv 的取值范围/轴序不同，ST 只是把差异放大。已完整回退，`git status` 干净。

**3. 侵蚀（Dissolve）与 AO 两条乘子已排除**：`?dbgNoDissolve=1`、`?dbgNoAo=1` 各拍 solo idx4 t=2.4，
逐位与基线一致（meanLum 0.0223 / cover 0.0188 / maskMean 0.1144 / peak 0.9187）。
⇒ `_DetailNoise` 侵蚀与 `_AlphaOverride` 对 idx4 的 alpha **没有实际贡献**，r130 嫌疑 (1) 可以划掉。

**4. 逐像素证据（把「偏暗」量化到该修的位置）**：crop 380..680 内
- 我方（`r131-s4`）：亮度 >0.5 的像素 **166** 个，均值 RGB `(184,122,232)`（紫偏红，R 已饱和）；
  0.05~0.5 区间 18050 个，均值 `(39,25,53)`。
- Unity（`r128-uni-s4/idx04_Trails_06`）：亮度 >0.5 的像素 **11502** 个，均值 RGB `(235,227,244)` ≈ 纯白；
  0.05~0.5 区间 8979 个，均值 `(60,47,86)`。
⇒ 差的是「中高亮度面积」两个数量级（166 vs 11502），不是最亮点的上限（我方 peak 0.92）。
颜色上我方高亮区明显偏紫（G 只有 R 的 66%），Unity 高亮区三通道齐平 —— 说明 ramp 之前的 S
在我方偏低（停在 Mid/Last 之间），Unity 已推到 White 段。这与 r130 嫌疑 (3) 合并成一条主线：
**ramp 输入 S 的实际取值**。

**下一步（r132）**：用 Unity 侧 `-vfxUvProbe 1` 对 idx4 的拖尾材质直接 dump uv0 取值范围与
`_MainTex_ST` 生效后的采样落点（`-vfxUvScale 0.4` 防 8bit 饱和），先把我方 trail uv 生成的
取值范围对齐，再回头验 S；在此之前不再动 ST/flipbook 口径。

### 8.r132 — Unity 拖尾 uv 真值落地：uv0.x = 0..2.0，与主轴 ST=0.5 复合后是 0..1

**真值获取**：`-vfxUvProbe 1 -vfxUvCh 2 -vfxUvScale 0.4`（R=1 覆盖、A/255/0.4 解码）拍 idx4 t=2.4，
`.qa-p28\r132-uvx\idx04_Trails\idx04_Trails_00.png`（日志 `logs\rut-132-uvx2.log`）：
- 覆盖像素 32042，bbox `(394,470)-(617,679)`；
- uv0.x **min 0.000 / p10 0.314 / med 1.029 / p90 1.716 / max 2.000**，17115 个像素的 A 已饱和（>1.11）。
⇒ Unity 的 trail 模块把 `textureScale=[2,2]` 直接烘进顶点 uv，取值域是 **0..2**，不是 0..1。
与材质 `_MainTex_ST=(0.5,0.5)` 复合后，着色器里实际采样域是 **0..1**（整张贴图铺满一条带子）。

**我方对照（同机同刻探针）**：
- `uMainST` 仍是 `[1,1]`（4×4 TAS 触发 `fbAtlas` 覆写，见 r131）；
- `geometry.attributes.uv` 的 u 域实测 **0..1.4833**（v 域 0..1）。注意 `1.4833/1.5 = 1-1/90`，
  也就是 span = `tileWidth × texScaleU` 实际是 **1.5**，而不是 Unity 的 2.0。
⇒ 采样域我方 `0..1.48（ST=1）`、Unity `0..1（ST=0.5）`，两侧都不在同一个域里，这才是「逐像素亮度
差一个量级」的直接来源（同一张 Trail73 在不同 UV 区域亮度/alpha 差别很大）。

**组合修正实测是变差，已整体回退**：同时改两处——
① `fbAtlas` 对 trail 层失效（让 `mainST` 回到 `_MainTex_ST=0.5`）；
② `u = (i/(trailLength-1)+col) * tileWidth`（走满 0..1 再乘 textureScale）。
实测 `uMainST` 变 `[0.5,0.5]`、u 域 0..1.5，但画面 maskMean 0.1144→**0.1069**、cover 0.0188→**0.0134**、
peak 0.9187→**0.6535**，全项变差。根因是我方 span 只有 1.5（Unity 2.0），先砍 ST 等于把采样域
从 1.48 缩到 0.74，采样到贴图更暗的一半。⇒ **必须先让 span 精确等于 2.0，再谈 ST**。
两处已完整回退，`git status` 干净，基线逐位恢复（meanLum 0.0223 / cover 0.0188 / maskMean 0.1144 / peak 0.9187）。

**下一步（r133）的确定动作**：把 `BaseTrailBatch.update()` 里算出 u 的两个乘子（`tileWidth`、
`texScaleU`）在运行时打出来（`settings.material.userData.trailShape.textureScale` 与 batch 自身的
tile 配置），确认 1.5 这个 span 是哪一个乘子给的、为什么不是 2.0；改到 2.0 后与 `mainST=0.5` 一起验，
预期采样域落回 0..1 与 Unity 同域。合并前必须过门禁三件套。

### 8.r133 — 把拖尾 uv 采样域对齐 Unity（uv0 0..2 + ST=0.5）后，亮度并没有回来

**动机**：r132 已证明 Unity trail 层 uv0.x = 0..2.0、`_MainTex_ST=(0.5,0.5)`，而 4×4 TAS 把我方的
`uTileCount` 变成 4（`BaseTrailBatch` 里 `tileWidth=1/uTileCount`，u 被乘成 0.25 尺度）同时把 ST
压成 `[1,1]`。两者叠加让采样域完全错位，于是做一次「语义对齐」实验。

**改法（三处，全部围绕 trail 层的 TAS 屏蔽）**：
1. `fbAtlas` 对 `doc.trails.enabled` 的层失效 → `uMainST` 回到材质 `_MainTex_ST=(0.5,0.5)`；
2. `uTileCount/vTileCount` 对 `trailsGate` 层强制 1（`tileWidth=1`，u 恢复弧长尺度）；
3. `startTileIndex` 对 trail 层恒 0，并在 `BaseTrailBatch` 里让单格（uTileCount=1）不参与图集取格
   （否则 `row=uvTile` 把 v 推到 -28..0 越界）。

**实测结果**：
- 几何域已与 Unity 对齐：`uv.u = 0..1.933`（Unity 0..2.000）、`uv.v = 0..2`、`uMainST=[0.5,0.5]`，
  采样域 0..1 与 Unity 同域 ✔
- 但画面**只涨不齐**：maskMean 0.1144 → **0.1235**（+8%），cover 0.0188 → **0.0128**（−32%），
  peak 0.9187 → **0.7921**，bbox 0.230×0.196 → 0.212×0.189。相对 Unity（cover 0.0200 / maskMean 0.5845）
  依旧差一个量级，且 cover 比改前更差。

**结论（重要）**：采样域错位**不是**「3~5 倍偏暗」的根因，只是次要偏差。现在把两边都摆到同一 UV 域后
Unity 的亮度没有复现 ⇒ 亮度差来自**片元里乘 alpha/颜色的那条链**（ramp 前 S 的取值、pow/权重口径），
不是「采到了更暗的一块贴图」。按纪律（无实测提升就回退），三处改动已整体回滚，`git status` 干净，
基线逐位恢复（meanLum 0.0223 / cover 0.0188 / maskMean 0.1144 / peak 0.9187）。

**顺带确证的真值（可直接用作后续依据）**：Unity `Trails` 模块 `textureScale=[2,2]`、
`textureSheetAnimation={enabled:true, WholeSheet, 4×4}` —— 即「TAS 开着但 trail 渲染器不吃它」是
本资源的真实状态，不是转换错误。

**下一步（r134）**：不再动 uv/ST。直接在片元链上做**逐段隔离**：用已有的 `?dbgStage=N`
（0=vColor 1=×chRGB 2=×Custom1.x 3=texel 4=chRGB 5=chA）在 idx4 t=2.4 连拍 6 帧，与 Unity 的
`_r128-uni-s4` 同刻逐段比对，定位「哪一级乘完才掉到 1/10」，再把那一级的口径按 HLSL L862-901 修正。

### 8.r134 — 逐段隔离：亮度是在 `vColor.rgb × chRGB` 这一步掉的

**先补上诊断缺口**：`?dbgStage=N` 原来只挂在 `SpriteBatch.rebuildMaterial()` 里，拖尾走的是
`TrailBatch.rebuildMaterial()`，所以前一轮连拍 6 张逐位相同（等于没开）。本轮把同一段
（`UBERFX_DEBUG_STAGE` + `uDbgStage`）补到 `TrailBatch`，同一 URL 参数立刻生效。

**六段实测**（solo idx4 t=2.4，`?seed=20261210`，`.qa-p28\r134-st0..st5`）：

| stage | 含义 | cover | maskMean | peak |
|---|---|---|---|---|
| 0 | vColor（粒子色×colorOverTrail） | 0.0347 | **0.3373** | 1.00 |
| 1 | vColor × chRGB（ramp 后） | 0.0220 | **0.1181** | 0.92 |
| 2 | 再 ×(Custom1.x+1) | 0.0220 | 0.1181 | 0.92 |
| 3 | texelColor（主贴图原样） | 0.0326 | **0.5715** | 1.00 |
| 4 | chRGB（ramp 输出，未乘 vColor） | 0.0318 | 0.4877 | 1.00 |
| 5 | chA（alpha 掩码） | 0.0349 | 1.0000 | 1.00 |

对照 Unity 同刻：cover 0.0200 / maskMean **0.5845** / peak 1.0。

**读数**：
- 顶点色单独只有 0.337，ramp 色单独有 0.488，两者相乘掉到 0.118 —— 衰减**恰好发生在这一级**，
  不是贴图采样（texel 段 0.571）、也不是 alpha 掩码（chA 段 1.0）。
- Unity 的最终亮度 0.5845 与本方 `chRGB` 段 0.4877、`texel` 段 0.5715 同量级 ⇒ Unity 画面上看到的
  亮度接近「ramp 输出本身」，说明 Unity 里 `IN.VertexColor.rgb` 的实际数值远大于我方 0.39/0.28/0.87
  （我方是 `particle.color × colorOverTrail` 的结果）。

**HLSL 校验**（`docs\uberfxsg.hlsl`）：L960 `Unity_Multiply_float3_float3(_UseColorRamping, IN.VertexColor.xyz)`
—— Unity 确实把 ramp 色与顶点色 RGB 相乘；L1085-1090 只在 alpha 上再乘 `VertexColor.a`。
⇒ 公式没错，错在**我方喂进去的顶点色 RGB 太小**。这与 r129 记录的「粒子色已对齐」并不冲突：
那里比较的是 `q.particles[].color`，而拖尾顶点色还额外乘了 colorOverTrail，需要单独取真值。

**下一步（r135）**：给 `BatchRenderVFX` 加一个拖尾顶点色导出（读 TrailRenderer 的顶点色 RGB 均值，
或者直接 dump `ParticleSystem` 的 `colorOverTrail` 求值 × 粒子色的乘积），用真值校准我方
`BaseTrailBatch` 的顶点色 RGB。本轮保留 `TrailBatch` 的 `?dbgStage`（与 SpriteBatch 对称的纯诊断旋钮，
不进产品路径），其余无代码改动。

**门禁**：本轮改的是诊断旋钮，仍需过 `vue-tsc --noEmit`。

### 8.r135 —— 拖尾缺 Custom1 顶点流：亮度差一个数量级的真正根因（已修）

**r134 的悬案就此结掉**：不是顶点色太小，而是拖尾顶点根本没有 Custom1 流。

**Unity 真值（三发 UvProbe，`-vfxUvCh 4..7 / 1`）**
- `-vfxUvCh 5/1`（uv0.z = Custom1.x）在 idx4 t=2.4：`-vfxUvScale 0.25` 全铺满 4.0 封顶，
  `0.08` 又封顶 12.5，`0.03` 才读到真值：**min 10.07 / p10 11.24 / med 19.74 / p90 29.15 / mean 20.60**，
  与 api json `Trails.customData = {mode1: Vector, comp1: 4, custom1[0]: TwoConstants min 10 max 30}` 完全对上。
- `-vfxUvCh 4`（顶点色 R）：**mean 0.131 / med 0.118 / max 0.392** —— Unity 侧顶点色 R 只有 0.13，
  比我方的 0.337（`stage0`）**更暗**。⇒ r134「我方顶点色太小」的推断被真值否掉。

**结论（乘子口径）**：HLSL L967-970 的 `RGB × (uv0.z + 1)`，Unity 在拖尾上是 **×(Custom1.x + 1) = ×11~×31**（均值 ×21），
我方拖尾批次没有 `custom1` 属性流，WebGL 未绑定 attribute 默认给 0 ⇒ 这一级恒 **×1**。
这就是「亮度掉 3~5 倍」的来源：整体链条没错，缺的是一整条顶点流。

**改动（三处，纯产品语义，无开关）**
1. `BatchLayouts.ts` `TRAIL_VERTEX_LAYOUT`：stride 17 → 19，新增 `custom1: 17` + `{name:'custom1', itemSize:2, offset:17}`。
2. `BaseTrailBatch.ts`：新增本地 `sampleTable()`（与 `BaseSpriteBatch` 同口径），逐粒子从 `system.uberfxCustom1`
   按 `age/life` 采样，写进两个侧顶点。整条 ribbon 共用发射粒子的值 —— 该材质 Custom1 是 TwoConstants
   （逐粒子常量、沿寿命不变），所以「逐点同值」是正确语义而非近似。
3. 顶点着色器无需改：`tile_pars_vertex` 已声明 `attribute vec2 custom1; varying vec2 vCustom1;`，
   `tile_vertex` 已 `vCustom1 = custom1;`，拖尾一直包含这两个 chunk，只是没供数据。

**实测（seed 20261210，solo idx4）**
- 单帧 t=2.4：maskMean **0.1144 → 0.6168**（Unity 0.5845）、peak 1.0、cover 0.0188 → 0.0315（Unity 0.0200）。
- 七时间点 solo：maskMean 0.4708/0.6072/0.5062/0.6601/0.7177/0.6168（Unity 0.5428/0.5598/0.5165/0.5467/0.4864/0.5845）；
  cover 0.0066~0.0315（Unity 0.0103~0.0200）。
- 合成整帧：meanLum 0.0336~0.0407（Unity 0.0383~0.0513）、bright60 **0.0181~0.0373（Unity 0.0233~0.0387）**、
  cover 0.1409~0.1619（Unity 0.1219~0.1612）、bbox 0.429~0.472（Unity 0.433~0.479）。
  t=2.4 的 bright60 从「0.0294 vs 0.0387」变成 **0.0373 vs 0.0387**。
- `?dbgStage=8`（`vCustom1.x/10`）从全黑（0）变成满值 1.0，反证 attribute 已进管道。

**残留（下一轮继续，不是本修引入）**
- 我方 t=0 整帧仍全黑（Unity `composite_00` cover 0.1219）——首帧一发未出的独立问题。
- solo cover 仍偏大 1.5×（0.0315 vs 0.0200），几何/宽度侧待收敛；合成整帧 bbox 已基本重合。
- 其余层（idx5/7 mask +17%、idx9 bbox 扁平、idx10 t=0.4 应为贴边细条）照旧。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过。

### 8.r136 —— t=0 帧的「Unity 有画面 / 我方全黑」判定为采集口径假象 + r135 回归核验

**t=0 假象（不改代码）**
- 我方 `seekQuarks(0)` 一步都不走 ⇒ 无发射 ⇒ 全黑（`r135-full/arpg_arcane_aura_00.png` cover 0.0000）。
- 我方 t 扫描：`0.001` 全黑 → `0.002` cover 0.0001 → `0.004` 0.0071 → `0.005` 0.0088 → `0.01` 0.0151 →
  `0.03` 0.0392 → `0.1` 0.0940 → `0.2` 0.1226。发射是连续爬升，没有「t=0 一次性 burst 就满屏」的行为。
- Unity `BatchRenderVFX` 捕获链是 `Simulate(t,true,true)` **之后**再 `ps.Play(true)`（`BatchRenderVFX.cs:1654-1658`），
  落盘前编辑器还会跑若干帧；`composite_00` 的 cover 0.1219 恰好落在**我方 t≈0.2**（0.1226），而 t=0.4 两边
  又精确重合（0.1401 / 0.1409）⇒ Unity 的 t=0 帧混入了约 0.2s 的额外播放时间，**不是 Unity 的 t=0 语义**。
- 结论：我方 t=0 全黑是正确语义；此后 A/B 一律从 t≥0.2 取，t=0 帧不再当作差异。

**r135 回归核验（无回退）**
- `holy_trail`（三条 Trails 系统 `customData = null`）在 `0.2/0.6/1.0`：带 r135 改动与回退后**逐位相同**
  （meanLum 0.0460/0.0626/0.0618、bright60 0.0338/0.0579/0.0575、cover 0.1427/0.1440/0.1441），
  证明 Custom1 只在有 Custom Data 的拖尾层生效。
- 注：r86 期记录的 `holy_trail` 0.0243/0.0282/0.0298 是旧基线（r101~r129 多次改动之后已不复现），不作为回退判据。

**arpg_arcane_aura 当前读数（seed 20261210）**

| 时刻 | 我方 meanLum / bright60 / cover | Unity 同刻 |
| --- | --- | --- |
| 0.2 | 0.0336 / 0.0181 / 0.1409 | 0.0383 / 0.0233 / 0.1401 |
| 0.8 | 0.0396 / 0.0323 / 0.1459 | 0.0421 / 0.0282 / 0.1428 |
| 1.6 | 0.0408 / 0.0337 / 0.1491 | 0.0465 / 0.0356 / 0.1480 |
| 2.4 | 0.0407 / 0.0373 / 0.1619 | 0.0513 / 0.0387 / 0.1612 |

solo idx4：maskMean 0.4708~0.7177（Unity 0.4864~0.5598）、cover 0.0066~0.0315（Unity 0.0103~0.0200）。

**残留主线（下一轮）**：solo idx4 的 cover 偏大（面积约 1.4×）而 maskMean 同量级 ⇒ 亮度已对，剩「亮区面积/宽度」；
合成整帧 meanLum 仍比 Unity 低 10~20%（bright60 已 96% 贴合），差额大概率来自其余层的亮度而非 idx4。

### 8.r137 —— 修复「Unity 特效载入后时间轴轨道整块空白」

**现象**：载入 Unity 预设后底部时间轴面板只剩「暂无关键帧轨道」一行，右侧轨道区全空，
且初始没有选中对象 ⇒「+ 关键帧」按钮为 disabled，等于整块面板不可用。

**根因**：`apiRawToRuntimeDoc()`（`src\core\unityDocFromApi.ts:1211`）产出的顶层 `EffectDoc` 是
`tracks: []` —— 粒子对象级曲线写在**每个 `ParticleDoc.tracks`** 里（`convertSystem()` 的
`base.tracks = buildTracks(s)`），而 `TimelinePanel.vue` 的 rows 只按
`doc.tracks.filter(t => t.keys.length)` 生成行；Unity 特效没有顶层 `doc.tracks` ⇒ 一行都不渲染。
原生预设「烈焰」是 `{duration:2.5, objects:4, tracks:4}`，所以只有 Unity 预设暴露该问题。

**修法（`src\components\TimelinePanel.vue`，无开关）**
- rows 改为按 `doc.objects` 顺序生成：对象有轨道就逐条列出，没有轨道给**一行占位**
  （`propName` 显示「（无关键帧）」、`ph` 压暗样式、泳道用虚线底纹提示可打帧）；`v-for` key 换成 `r.key`。
- 占位行可点选 ⇒ 选中该对象后「+ 关键帧」立即可用，打完帧该行立刻变成真实轨道（占位自动消失）。
- 只对真实轨道显示「删轨道」按钮；空态文案改成「场景里还没有可打关键帧的对象」。
- 样式：标签列 172px → 216px，`.lbl .pr` 加 `min-width:0 + ellipsis`，长层名不再被截断到不可读。

**验证（dev 5273 + CDP）**
- `await A.loadUnityPreset('arpg_arcane_aura')` 后：`doc = {duration:5.01, objects:11, tracks:0}`；
  左侧列 **11 行**（ARPG_Arcane_Aura / Aura / Fuzz_Dark_Ground / Fuzz_Dark / Trails / Aura_Vertical /
  Aura_Vertical_Back / Ground_Noise / Radial_Noise / Runes / Ring_Runes，均「（无关键帧）」）、`.lane` 11 条，
  不再是空白。截图 `.qa-p28\r136-timeline.png`。
- 点第一行 → `S.selectedId='pglh38c'` → `A.addKeyframe('scale')` → 该行变「缩放」、`doc.tracks=[{p:'scale',k:1}]`，
  第二行仍是占位 ⇒ 真实轨道与占位轨道可共存。
- 原生「烈焰」回归（同一 rows 模型）：4 对象 / 4 轨道 ⇒ **7 行**（火焰核心 4 条真轨道 + 地面暖光/火焰体/飞溅火星 3 条占位），
  即占位行对原生预设同样生效，行为一致而不是只对 Unity 预设特判。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过。


### 8.r138 —— Unity 属性独立成页 + 中文名 + 时间轴显示 Unity 真曲线

用户四条诉求一次落地（改动：`Inspector.vue` / `ParticleInspector.vue` / `TimelinePanel.vue` / `styles.css` / 新增 `core/unityLabels.ts`）。

**① Unity 属性单独一个 tab**
- `S.inspTab: 'fx' | 'unity'`（`core/store.ts`）；选中粒子对象时右侧面板顶部出现「特效参数 / Unity 属性」两个页签。
- `ParticleInspector` 按 `tab` 分区：`特效参数` = 原发射/运动/附加速度/碰撞/尺寸与颜色/旋转拉伸/渲染/子发射 + Inspector 的变换与关键帧按钮；
  `Unity 属性` = Unity 轨道只读段 + 原 `.unity-props` 整块。Unity 页内不再重复显示可编辑的「变换」，避免同一组位置/旋转出现两次。

**② 「Unity 轨道不可能没有关键帧」——时间轴改为显示 Unity 真曲线**
- 根因：Unity 预设顶层 `doc.tracks` 是空数组，真正的曲线在每层 `ParticleDoc.tracks`（89 条描述符）里。
- 新增 `core/unityLabels.ts`：`unityKeyedTracks()` 过滤出**真有关键帧**的轨道（常量轨与 Unity 未启用模块的轨不列出），
  `unityModuleRows()` 按模块折叠成一行（`生命期尺寸 · 10 键`），刻度用该模块曲线的寿命进度关键帧。
- `TimelinePanel` 的 rows 对 Unity 层输出模块级只读行：蓝色竖线 = Unity 关键帧，位置＝**粒子寿命进度 0→1**
  （不是文档时间，标题栏提示已写明）；不再出现「（无关键帧）」；容器层（renderer 关）显示「容器层（Unity 不渲染）」。
- 实测 arpg_arcane_aura：11 层 → 22 行（逐条曲线 142 行 → 模块级 22 行，可读），32 个关键帧刻度。

**③ Unity 属性 label 全部中文**
- 面板标题（变换/发射形状/发射/初始尺寸/颜色/旋转/生命期速度/生命期受力/限速/渲染器-贴图/序列帧/拖尾/模块开关/全部曲线轨道）
  与字段名（位置/旋转/缩放/形状类型/形状编号/半径/锥角（全顶角）/扇形角度/扇形模式/半径厚度/发射速率/爆发数量/最大粒子数/
  模拟空间/三维尺寸/曲线模式/初始颜色上下限/透明度/对齐方式/渲染模式/网格资源/长度缩放/轴心/排序偏移/主贴图…）全部中文；
  api 键名仍以 `api: xxx` 小字保留，供对账。
- Trails 14 个字段（启用/模式/比率/丝带数/最小顶点距离/贴图模式/贴图缩放[XY]/世界空间/随粒子消亡/尺寸影响宽度/尺寸影响寿命/
  继承粒子颜色/丝带跟随变换/生成光照数据）与 Modules 五项同样中文化。
- 「全部曲线轨道」每条改用中文名 + 形态说明（`Curve · 5 键` / `渐变 · 4 键` / `常值（Unity 未写关键帧）`），
  统计口径从「N 条缺失」改成「N 条 / 有关键帧 M 条」，并把 `export-missing` 只在 api 字段整体缺失时保留。

**④ 【Unity 侧关闭】不再被误读成产品禁用**
- 徽标文案 `Unity 侧关闭` → `Unity 未启用`，Unity 页顶部加一行说明：数值是 Unity api 真值，本工具只读留痕；
  标「Unity 未启用」的模块在 Unity 里就是关的，**渲染侧已按 Unity 语义忽略**（`quarksBridge` 的 `modOn`：
  hitbox shape=false → `Q.PointEmitter`；colorOL/sizeOL/rotOL/velocityOL/force/limit/trails 均按 modules 门控；
  `noise` 在转换器里 `enabled: !!modules.noise && nz.enabled`）。
- 说明：`arpg_arcane_aura` 里 Fuzz_Dark 这类层 shape=false 但 api 仍带 radius 0.23 / type 0 —— 那是序列化遗留值，
  Unity 里从单点发射；面板照抄显示但渲染不建形状发射器，两边口径一致。

**验证（dev 5273 + CDP，`.qa-p28/_probe_ui1.mjs` / `_probe_ui2.mjs`）**
- 时间轴：11 层 → 22 行；首行「ARPG_Arcane_Aura | 容器层（Unity 不渲染）」，Trails 层 5 行（尺寸 10 键 / 颜色 6 键 / 速度 8 键 / 拖尾 19 键 / 噪声 2 键）。
- 页签：`.insp-tabs` 两枚按钮（特效参数 / Unity 属性）切换正常；Unity 页内 `Unity 侧关闭` 出现 0 次、`Unity 未启用` 存在；
  `特效参数` 页仍是「变换 + 发射/运动/…」原状。
- 截图：`.qa-p28/r138-unitytab.png`、`r138-unitytab2.png`（Fuzz_Dark 的发射形状标「Unity 未启用」，字段仍可读）、`r138-fxtab.png`。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过。


### 8.r139 · 拖尾长度时间口径改造 + A/B 探针口径纠正

**改动（语义修正，不是产品补丁）**
- `TrailParticle` 增 `lengthSec / baseLengthSec`、`RecordState` 增 `ageAt`、`TrailSettings` 增可选 `trailLengthSec`；
  `TrailParticle.update()` 在 `lengthSec > 0` 时按「秒」逐点出队（`this.age - head.ageAt > lengthSec`），否则退回旧的样本数口径；
  `BaseTrailBatch.sampleTable()` 的 sizeAffects 缩放优先缩 `baseLengthSec`。
- 桥接层 Trails 分支传 `trailLengthSec = trailLifeSec`（Unity `TrailModule.time` 语义），样本数只作旧口径兜底。

**结论：这条不是「solo idx4 面积/亮度偏大」的根因**
- 该 preset 粒子寿命 1s、拖尾 time 1s ⇒ 采样点数 ≈ age × 30 约 12~21 点，**从未触及旧 60 样本上限**；
  改造前后 t=0.6 / t=2.4 的 cover / bright60 / maskMean **逐位相同**（探针 `_probe_len3.mjs` 已证 `trailSec=1`、粒子 `lengthSec=1`、`previous.length` 12~21 生效）。
- 保留改动：它是 Unity 语义层的正确实现（旧样本数口径在 30fps 重放步长下等于 2 秒，对寿命 >1s 的拖尾会翻倍），只是本预设不命中。

**两个曾被否定的方向被证伪（探针口径错误，不是产品问题）**
1. 拖尾宽度消融「三档画面完全相同」→ 假象。`renderFrame(同一个 t)` 对同一时间点会短路，`batch.update()` 没重跑。
   按 t 递进重放（2.40 / 2.41 / 2.42 …）后：`lineWidth = 4` ⇒ cover 0.0308 → 0.0740；宽度 LUT ×2 ⇒ 0.0308 → 0.1578；
   颜色 LUT 归零 ⇒ 0.0308 → 0.0249。**宽度/颜色 LUT 都在生效。**
2. 「改宽度 LUT 无效」是因为改的是 `qs.rendererSettings.material`，而实际批次挂在 `e.quarks.batches[i].settings.material`
   上（两者不是同一对象）。A/B 必须改 batch 上的那份。

**当前证据与残差方向**
- 粒子级已对齐：t=2.4 ours count 14 / size 0.2372 vs Unity 14 / 0.2396。
- 画面：t=0.6 面积比 1.06×（基本贴合），t=2.4 面积 0.0315 vs Unity 0.0200、bright60 0.0241 vs 0.0141（≈1.6~2.0×），
  **差异随年龄增长** ⇒ 不是恒定宽度/裁剪问题，指向「每颗粒子的运动弧长（速度 × 年龄）比 Unity 大」，
  即 `velocityOverLifetime`（拖尾粒子 dump 里 velocity 恒 0，拿不到真值）这一侧。
- Unity 拖尾几何真值仍未取到：`-vfxTrailDump` 的 `BakeMesh` 对 Trail 渲染器返回 NaN bounds，异常中断批渲，该路径已废。

**探针口径修正（写进脚本注释）**
- `InterleavedBufferAttribute` 没有 `.array`，必须 `attr.data.array[v*stride + offset]`；直接把它当 float 数组读会得到 -1.2…20 的垃圾值。
- 抓帧统计必须「一个时间点一个会话」，同会话连续 render 会带上一帧拖尾残留。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过。

### 8.r140 · 噪声时间轴口径纠正（solo idx4 「面积随年龄膨胀」根因）

**根因（真值已闭合）**：Unity 的 `noise.frequency` 是**空间**频率 —— 噪声场抽样坐标是
`simplex(pos × frequency + t × scrollSpeed)`，粒子靠自身位移/场滚动在噪声空间里移动。
我方 vendor `Noise` 没有 per-particle 噪声场，只能把它的 y 轴当时间轴（`y = age × freq + elapsed × scroll`），
桥接此前把 `frequency` 直接塞进时间轴 ⇒ 时间演化速率 0.5/秒，是 Unity 口径（`scrollSpeed` 0.1/秒）的 **5 倍**，
拖尾弧长随年龄线性膨胀，t=2.4 面积 1.6×。

**顺带修掉的真 bug**：`Noise.elapsed += delta` 写在 `update()`（**逐粒子调用**）里，而 `frameUpdate()` 才是一帧一次 ——
世界时钟被放大到「粒子数」倍（此层 14×）。已移到 `frameUpdate()`，`reset()` 语义不变。

**改法**（`quarksBridge.ts` Noise 分支）：时间轴改用 `noise.scrollSpeed`（= Unity 噪声坐标/秒）单参数，
`nz.scrollSpeed` 置 0 防止 elapsed 项重复计入；Unity 的空间频率不另造系数，粒子间空间差异由
`Noise.initialize` 的随机 `generatorIndex` 承担 —— 这是**建模缺口**（无 per-particle 噪声场），已登记，不是拟合参数。

**A/B（Unity 真值 vs 我方，solo idx4，单时间点单会话，seed 20261210）**

| t | 指标 | 改前 | 改后 | Unity |
|---|---|---|---|---|
| 0.6 | cover | 0.0181 | **0.0155** | 0.0172 |
| 0.6 | bright60 | 0.0138 | **0.0119** | 0.0117 |
| 2.4 | cover | 0.0315 | **0.0244** | 0.0200 |
| 2.4 | bright60 | 0.0241 | **0.0206** | 0.0141 |
| 2.4 | bbox | 0.235×0.201 | **0.199×0.174** | 0.195×0.195 |

合成整帧 t=0.6：meanLum 0.0365 / bright60 0.0230 / cover 0.1436 / bbox 0.444×0.413，
Unity 0.0383 / 0.0238 / 0.1401 / 0.433×0.410（各指标 ≤6%）——合成没有被这轮改动带偏。

**仍残差**：t=2.4 solo cover +22%、bright60 +46%、maskMean 0.734 vs Unity 0.585（拖尾叠加过亮/过长），
下一轮从「拖尾顶点叠加与 alpha 累积」侧查（不是噪声）。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过。


### 8.r141 · 拖尾残差归因（噪声侧排除）+ 口径纠错 + 合成真值重对

**本轮口径纠错（重要）**：`.qa-p28\r121-uni-texw\times.json` 记的是 **t=0.4**（`count:1, times:[0.4]`），
r140 台账里把它当成「t=0.6 合成真值」比较，属口径错配。本轮按 t=0.4 重抓我方合成帧后重对：

| 指标（合成整帧 t=0.4） | 我方 | Unity | 差 |
|---|---|---|---|
| cover | 0.1409 | 0.1401 | +0.6% |
| bbox | 0.429×0.411 | 0.433×0.410 | ≤1% |
| maskMean | 0.1127 | 0.1463 | **−23%** |
| bright60 | 0.0180 | 0.0238 | **−24%** |
| meanLum | 0.0336 | 0.0383 | −12% |

即覆盖与包围盒已对齐、**亮度偏低**；这与「solo idx4 偏亮」不矛盾——合成主要由其它层（idx5/7/10）贡献，
说明残差不是单层的单调偏移，各层方向相反。

**solo idx4 曲线（同 t 对齐，单时间点单会话，seed 20261210）**

| t | cover 我方/Unity | maskMean 我方/Unity |
|---|---|---|
| 0.2 | 0.0040 / 0.0043 | 0.441 / 0.344 |
| 0.4 | 0.0060 / 0.0103 | 0.486 / 0.543 |
| 0.6 | 0.0155 / 0.0172 | 0.656 / 0.560 |
| 2.4 | 0.0244 / 0.0200 | 0.734 / 0.585 |

早期（0.4）面积偏小、晚期（2.4）偏大且更亮；Unity 自身 1.0~2.4 的 cover 在 0.0150~0.0200 **非单调波动**
（.0150/.0156/.0152/.0200），故 2.4 的 +22% 含 Unity 采样相位噪声，不能直接当成 1.5× 结构差。

**已排除的三条（真值/代码闭合，勿重复）**
- bloom：`?nobloom` 与正式帧逐位相同（该 preset `doc.bloom=false`，引擎 `bloomPass.enabled = state.doc.bloom`）。
- 混合：Unity `f_SrcBlend=5(SrcAlpha) / f_DstBlend=1(One)` ⇒ 加色；我方 `(5,1)→CustomBlending + SrcAlphaFactor + OneFactor`，
  现场探针 `blending=5 / blendSrc=204 / blendDst=201`，两侧一致。
- 「`custom1` 没被着色器消费」是**探针假象**：`vCustom1` 声明在 `uberfx_pars_*` chunk 里，
  而 `material.fragmentShader` 存的是**未展开**的 `#include` 源串；`TrailBatch` 手工写了 `USE_COLOR_ALPHA` define，
  所以 `vertexColors:false` 不影响 `vColor = color` 生效。

**粒子级真值对照（t=2.4，14 颗）**
- 我方（emitter 局部、scale=1）span `(1.402, 1.312, 0.954)`；Unity world `(1.561, 1.761, 1.411)`
  除以 lossyScale 1.2 ⇒ `(1.30, 1.47, 1.18)`。X 偏大 7%、Z 基本一致、Y 偏小 9%。
- 我方拖尾采样 2~30 点/颗（age=1.0 时 30），Unity 12~21 点/颗 ⇒ 采样率口径不同（我方更密），
  密采样不改变覆盖，只让弧线更连贯。
- 分布差异属 `Noise.generatorIndex` 随机场差异（r140 已登记的建模缺口），**不是结构性 bug**。

**代码改动（仅注释纠错，无行为变化）**：`src/core/quarksBridge.ts` `uberfxOf()` 顶部旧注释称
「本预设 7 个材质 kw 均无 `_USERAMP`（MatProbe 实测 `_USERAMP=0`）」，与 api 导出真值矛盾
（idx4 拖尾 kw = `_SURFACE_TYPE_TRANSPARENT,_USERAMP,_USEUVOFFSET,_CONSERVATIVE_DEPTH_OFFSET`）。
已改写为「开关只看 api `kw`，本 preset 走开启分支」，并注明 `unityDocFromApi` 判定位置，防后人按错注释改代码。

**环境故障（阻塞项）**：团结引擎批渲本轮不可用 —— 清理授权客户端进程后，editor 启动即静默退出
（`-logFile` 0 字节、`cmd` 回显 `EXIT=0`、`Tuanjie.Licensing.Client` 在但 hub 无会话），
即 `[Licensing::Client] Error: Code 10 / Access token unavailable` 的硬化版本。
恢复需在团结 Hub 重新登录授权；在此之前只能复用已落盘真值
（solo idx4 七时间点 `.qa-p28\r128-uni-s4`、合成 t=0.4 `.qa-p28\r121-uni-texw`、粒子 dump `.qa-p28\r129-uni-dump`）。

**门禁**：`vue-tsc --noEmit` exit 0；`qa-trace` 1905 行 diffs=0；`vite build` 通过（1m36s）。


#### 8.r141.1 · 异步建系统后空层（真 bug，已修）

**现象**：探针在 `loadUnityPreset` 后立刻 `renderFrame(0.6)`，`Ground_Noise` / `Radial_Noise`
这两层连 `rt.qs` 都还没有（map 里没有键）：`Mesh` 粒子的几何是异步拉取的，`syncQuarks`
命中 `onMeshReady(...)` 分支后 `return`，那次 seek 的逐帧快进里根本没有这两个系统。
这两层是 **burst-only**（`rate=0`，只有 `burst@0 count 3 / 1`），所以建好后也必须从 0 重放才该有粒子。

**根因**：`onMeshReady` 回调只重建系统、**没有把 `dirty` 置位** ⇒ 静止态下 loop 不会重放，
该层一直空到用户再动一次时间轴；`dirty` 在播放态被忽略，所以也不会闪烁。

**改法**（`src/core/engine.ts`，唯一行为改动，6 行）：
```ts
onMeshReady(meshKey, () => {
  this.syncQuarks(rt, obj, doc)
  this.dirty = true   // 静止态由 loop 的 `else if (this.dirty…)` 触发 seek(st.time) 重放
})
```

**验证**
- 回归：合成 t=0.6 逐像素与 r140 完全一致（`r141-full2-t06` vs `r140-full`，亮度直方图逐项相同）。
- 层数：settle ≥300ms 后 11 层全部建成（`Ground_Noise` 3 / `Radial_Noise` 1，与 Unity dump 一致）。
- 过程记录：先写过一版 `pendingReplay`（播放态也强制重放）——**已撤**：`seek()` 会 reset 所有系统，
  播放中每来一个异步网格就整团闪一次；`dirty` 方案只在静止态重建一次，代价最小。

**抓帧口径（诊断脚本已改）**：`.qa-p28\_shot.mjs` 在 `renderFrame` 前轮询
「所有 `kind==='particles' && !qsHidden && !qsNoDraw` 的 runtime 都有 `qs`」，最多等 6s。
早抓会静默少层，r141 之前的探针踩过这个坑（这也是第一次探针看到"两层不存在"的原因）。

**附带澄清**：这 11 层在正常抓帧里**都是画出来的**，所以合成 t=0.4 偏暗 23% **不是缺层**，
而是逐层亮度差（Unity 侧那团大烟体更亮）。缺层只发生在「load 后立刻抓第一帧」这条路径上。

### 8.r142 · 合成整帧偏暗 23% ＝ **画序**（透明排序语义纠错）

**结论先给**：t=0.4 合成 `maskMean` 比 Unity 低 23%，不是材质、不是缺层、不是噪声，
是 `engine.ts` 里写死的「加色先画 / alpha 后画」把亮度压掉了。按 Unity 语义
（透明渲染器按包围盒中心到相机距离**从远到近**）逐帧排序后，合成几乎重合。

**排除路径（逐层粒子级全对齐）**
- t=0.6 逐层粒子对照（我方 probe vs Unity dump）：count 全部一致
  （`0/0/1/1/9/2/5/3/1/11/1`）；`sizeMean` 仅 Runes 0.073 vs 0.084（−13%）、
  Ring_Runes 1.683 vs 1.857（−9%），其余层 6/6、0.276/0.275、0.639/0.621、0.872/0.859、
  0.95/0.95、2.2/2.2 全部对得上；`colorMean` 逐层也一致（Trails `0.383/0.289/0.87/1` vs
  `0.373/0.293/0.869/1`）。⇒ **粒子状态已对齐，亮度差不在这一层。**
- 大烟层材质（idx3 `Fuzz_Dark`）：kw 只有 `_SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DOUBLESIDED_ON`
  （无 `_USERAMP`、无通道掩码），`f_SrcBlend=5 / f_DstBlend=10` 普通 alpha 混合，
  mainTex `Default-Particle`。我方 solo 实测该两层本身就很暗（idx2 peak 0.1325、idx3 peak 0.2021），
  属设计如此，不是缺陷。

**单变量实验（决定性）**
只动 `renderOrder`，其余全不动，同 t=0.4 抓两张：

| 口径 | meanLum | bright60 | maskMean | cover | bbox |
|---|---|---|---|---|---|
| 旧画序（加色 0 / alpha 1） | 0.0336 | 0.0180 | 0.1127 | 0.1409 | 0.429×0.411 |
| 交换（alpha 先、加色后） | 0.0380 | 0.0261 | 0.1440 | 0.1409 | 0.429×0.411 |
| Unity 真值（`r121-uni-texw`，t=0.4） | 0.0383 | 0.0238 | 0.1463 | 0.1401 | 0.433×0.410 |

`cover / bbox` 两张完全相同 ⇒ 覆盖范围没问题，差的纯粹是**叠加顺序**。
机制：alpha 层的 `Dst = OneMinusSrcAlpha` 会把**已经画上去的加色亮度乘掉**
（该层 alpha ≈ 0.67，等于把下层打七折）；旧实现强制加色先画，于是 Unity 里更亮的合成被我方压暗。

**改法（`src\core\engine.ts`）**
删掉 `syncQuarks()` 末尾的硬编码：

```ts
// 旧（已删）：为 holy_trail 单个现象调出来的
// for (const b of batches || []) {
//   b.renderOrder = (b.material as any)?.blending === THREE.NormalBlending ? 1 : 0
// }
```

新增 `updateBatchOrder()`：`camera.getWorldPosition()` 后按批次几何包围球中心距离平方
**降序**（远的先画、renderOrder 小），`sort` 稳定故同距保持创建顺序；
没有可用包围球的批次（拖尾在部分帧 bounds 为 NaN）按「最近」处理、排最后画。
`renderFrame()` 与 `loop()` 各调一次（`syncQuarks` 里那次也换成它）。

**验证**
- 合成 t=0.4：`meanLum 0.0380 / bright60 0.0261 / maskMean 0.1438 / cover 0.1409 / bbox 0.429×0.411`
  （Unity `0.0383 / 0.0238 / 0.1463 / 0.1401 / 0.433×0.410`）—— 亮度差从 −23% 收到 −1.7%。
- 合成 t=0.6：`0.0442 / 0.0313 / 0.1846 / 0.1436 / 0.444×0.413`（无 Unity 合成 t=0.6 真值可比）。
- 回归 holy_trail（改动前 `r142-holy-before` / 后 `r142-holy-after`，同会话同 seed）：
  t=0.6 `0.0626→0.0627`、maskMean `0.3078→0.3086`；t=2.0 `0.0617→0.0618`、`0.2994→0.3003`，
  cover/bbox 完全不动 ⇒ 该规则不是"为某个 preset 开的后门"，是普适语义，换掉不伤别人。
- 门禁三项：`vue-tsc` 退 0；`qa-trace` 1905 行（`一致 1779 / 派生 104 / 无出处 22 / diffs 0`）；
  `vite build` 成功（`dist/assets/index-DCC_6ESy.js` 1,534.75 kB，gzip 431.42 kB）。

**下一轮入口（r143）**：叠图 `r142-full-diff-t04.png`（红＝我方、绿＝Unity）显示
① 我方中段多出一条横向亮带（Unity 没有）；② 上部烟团 Unity 更亮更大。
亮度量级已收口，接下来是**逐层位置/尺度/旋转**（尤其 `Aura_Vertical`、`Fuzz_Dark` 的
缩放与 y 偏移，以及 idx4 弧线是否由发射器随时间旋转形成）。

#### 8.r143 · 拖尾厚度是假线索；真残差是粒子随机相位

**先纠一条上轮写的错判**：`_probe_trail_shape.mjs` 读的是**批次自己的** `material.userData`
（`TrailBatch` 在 `rebuildMaterial()` 里 `new ShaderMaterial`，不继承来源材质的 userData），
所以 `hasShape:false` 是探针误读，不是桥接没接 LUT。用 `settings.material` 重测：

- `trailShape` 存在，`width` LUT 33 点，`head=0.398 / mid=1.215 / max=1.532`，
  `head ≈ 0.26×1.531885` ⇒ **`widthOverTrail` 曲线与 `curveMultiplier` 都已接上**；
  `sizeAffectsWidth=true`、`inheritColor=true`、`textureScale=[2,2]` 也都到位。
- 顶点缓冲 `width` 属性：`max 0.4757`（≈ 粒子 size 0.31 × LUT 1.53），其余为 0 的未用槽位。
- 所以「我方笔画 8.2px / Unity 12.4px」不是宽度公式差，是**丝带在画面上重叠量不同**。

**真残差（t=0.6 双方都有粒子级真值）**
- 我方（`_probe_pos24.mjs 0.6`，9 颗，局部坐标）：`x −0.432~0.564 / y −0.634~0.615 / z −0.433~0.516`。
- Unity（`r129-uni-dump` idx4 frames[0.6]，9 颗，世界坐标）：`x −0.788~0.801 / y 0.042~1.571 / z −0.432~0.590`。
- 逐颗用「到发射器中心 (0,0.84,0) 的距离」核：`0.71 / 0.70 / 0.72 / 0.72`，与 ShapeModule
  `Sphere radius=0.7`（`radiusThickness=0`，表面采样）一致；size 均值 0.276 vs Unity 0.275。
  ⇒ **半径、尺寸、数量、发射器位置（0.84 = 0.7 × 父级 1.2）全部对得上**。
- 差异只在**方位角分布**：我方 x 跨度 0.996（≈90° 张角），Unity 1.589（≈180°）。
  两边是同一分布的不同实现：球面方向随机流不同 ⇒ **同一时刻的相位不同，不是建模错误**。
  这也解释了 solo 叠图里「绿＝Unity 在上左、红＝我方在下右」的两段弧。

**结论**：拖尾层已到「同分布」；再往下抠单帧相位等于抠 Unity 的 RNG 序列，收益低，
登记为已知缺口，本轮不再动 `TrailBatch` / `trailsGate`。

**遗留待查（下一轮）**：合成叠图里「上部烟团 Unity 更亮更大」仍指向 `Fuzz_Dark` /
`Fuzz_Dark_Ground` 的**颜色-透明度语义**（这两层 kw 无通道掩码，我方走 `alphaCh` 默认掩码
`saturate(r+g+b)`，Unity 简单粒子 shader 是取 `texel.a`）。Unity 批渲仍不可用，先做静态推演。

### 8.r144 · 通道掩码假线索结案 ＋ 逐层消融量化（残差是相位，不是强度）

**上轮遗留的假设（本轮验证并否掉）**：`Fuzz_Dark` / `Fuzz_Dark_Ground` 层级「kw 无通道掩码，
我方走默认掩码 `saturate(r+g+b)`，Unity 取 `texel.a`」。**查数据即可判定，不需要批渲**：

- `unity-api/arpg_arcane_aura.json` 里两层材质**都显式带**通道属性：
  idx2 `Fuzz_Dark_Ground`：`c_MainTextureChannel [1,1,1,0]`、`c_MainAlphaChannel [1,1,1,0]`；
  idx3 `Fuzz_Dark`：`c_MainTextureChannel [1,1,1,0]`、`c_MainAlphaChannel ** [0,0,0,1]**`。
- 我方片元 `chA = saturate(dot(texel.rgba, uAlphaCh))`，与 Unity 图 `SG_ChannelPickerAdd`
  （`docs\uberfxsg.hlsl` L702-720：先逐分量乘、四分量和再 `saturate`，标量广播）**公式同构**。
  ⇒ 两层 alpha 语义本来就是对的，`unityDocFromApi` 的 `c_MainAlphaChannel` 直通没漏字段。
  **假设作废，不动 alphaCh。**

**逐层消融（新脚手架 `.qa-p28\_probe_hide.mjs` + `_ablate144.py`）**
一次会话一帧，`hide=k` 隐藏第 k 层，t=0.4，固定 seed 20261210，共 12 张（`-1` 基线 + 0..10）。
把 1024² 亮度按 8px 块降到 128² 后再算，压掉相位/AA 级噪声：

| 层 | 我方贡献总量 ΣC | 占 Unity 更亮区份额 | Pearson(C, D) | 贡献质心(px) |
| --- | --- | --- | --- | --- |
| Fuzz_Dark_Ground (idx2) | 16.94 | 5.8% | −0.070 | (515,661) |
| Fuzz_Dark (idx3) | 90.35 | 31.7% | +0.225 | (515,520) |
| Trails (idx4) | 36.25 | 4.9% | **−0.470** | (508,580) |
| Aura_Vertical (idx5) | 27.37 | 11.7% | −0.048 | (509,544) |
| Aura_Vertical_Back (idx6) | 32.42 | 18.7% | +0.193 | (515,521) |
| Ground_Noise (idx7) | 29.03 | 8.4% | −0.155 | (518,652) |
| Radial_Noise (idx8) | 13.80 | 4.3% | −0.095 | (508,658) |
| Runes (idx9) | 1.25 | 0.0% | −0.091 | (491,652) |
| Ring_Runes (idx10) | 3.24 | 1.1% | −0.018 | (547,537) |
| idx0/idx1（renderer 关） | 0 | 0 | 0 | — |

（`D = L_unity − L_ours(−1)`；`C = L_ours(−1) − L_ours(hide_k)`。）

**读数**：
- 总差额**两侧几乎等量**：Unity 更亮的块质量 75.99，我方更亮 68.12；整帧均值 0.0384 vs 0.0379
  ⇒ 合成已经**不偏暗**了（r142 前是 −23%）。
- 差额不是「某层缺一半」，而是**同一层换了个位置**：`Trails` 的 `Pearson(C,D)` 为 **−0.47**
  —— 我方拖尾最亮的地方恰好是 Unity 最不亮的地方，即已知的随机相位差（r143 结论的量化复核）。
  `Fuzz_Dark`（贡献最大 90.3，质心 y=520 正好是画面中上部烟体）+0.225，是唯一在 Unity 更亮区
  「同向」的大层，但它自己覆盖区里也有一半是 surplus ⇒ 也是相位/形状错位，不是整体偏暗。
- 最小二乘「若调强度」估出的每层倍数（`C·s ≈ D`）在 −1.6 到 +0.9 之间乱跳、符号不一致
  ⇒ **不存在一个能靠调亮度/alpha 系数收掉的公共残差**，任何调系数都是在造指标。

**结论**：`Fuzz_Dark` 透明度语义假设作废；合成残差是**逐层随机相位**（Unity `Math.random` 流
与我方不同实现），不是强度或通道语义 bug。**本轮不改渲染代码。**
下一轮若还要压像素，唯一有意义的路径是拿 **Unity 逐层 solo 真值**（批渲目前仍因授权静默退出
不可用），才能把「相位差」与「形状/贴图差」分开；否则会一直在相位上做无效拟合。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 一致 1779 / 派生 104 / 无出处 22 /
diffs 0（1905 行）；`npx vite build` 成功。本轮零代码改动，纯诊断 + 台账。

#### 8.r144.1 · 团结批渲再试一次：仍卡在授权（证据记录）
- 15:17 启动 `RenderAll -vfxSoloIndex "2,3"`（`-vfxTimes "0.4,0.6"`，1024，固定机位）：
  进程起来（PID 30200，113MB），但 **4 分钟内 CPU 只涨 25s→25.3s**、`-logFile` 0 输出、
  输出目录 0 文件 ⇒ 卡在授权握手，不是渲染慢。
- 强杀后 **Hub 立刻起新 `tuanjie.exe`（D:\unity-editor\Tuanjie Cowork\hub\tuanjie.exe）**
  ＋ `Tuanjie.Licensing.Client`，编辑器本体不再重启 ⇒ 与之前一致，**必须用户在团结 Hub 重新登录**。
- 顺手清掉 `%TEMP%\qa-*` 残留 **176 个 Chrome 临时 profile**，C 盘空闲从 ~17GB 回到 **22.3GB**。

### 8.r147 · 授权恢复 → **第一批逐层 solo 真值**：Runes「压成薄片」＝ ConeVolume 轴向长度没被消费

**批渲恢复**：用户重新登录团结 Hub 后，`RenderAll` 用 `cmd.exe /c` **同步**执行即可出图
（`Successfully resolved entitlement details`）；`Start-Process ... -WindowStyle Hidden` 这条老模板
这次仍然不出 log 也不出图。产物 `.qa-p28\r147-uni-solo\`：9 层（idx2..10）× t=0.4/0.6 + `_composite`，
共 20 张，`index.json` / `times.json` 落盘。我方同口径 `.qa-p28\r147-ours\idx2..idx10`（`_shot.mjs` 一帧一会话）。

**逐层对照（`_cmp147b.py`：减背景，阈值 0.015 算有效面积/bbox/加光总量/peak）**

| 层 | Unity area / bbox | 我方 area / bbox | 判读 |
| --- | --- | --- | --- |
| idx2 Fuzz_Dark_Ground | 0.0356 / 0.374×0.121 | 0.0338 / 0.366×0.118 | 一致 |
| idx3 Fuzz_Dark | 0.0873 / 0.332×0.334 · peak 0.175 | 0.0872 / 0.332×0.333 · peak 0.175 | **像素级一致** |
| idx4 Trails | 0.0103 / 0.180×0.184 · add 0.0054 | 0.0062 / 0.158×0.133 · add 0.0028 | 早期偏弱 2×（相位，叠图同环不同相位） |
| idx5 Aura_Vertical | 0.0158 / 0.103×0.234 | 0.0174 / 0.155×0.256 | 偏宽 50%（只有 2 颗，疑相位） |
| idx6 Aura_Vertical_Back | 0.0019 add / peak 0.152 | 0.0029 add / peak 0.218 | 偏亮 ~50% |
| idx7 Ground_Noise | 0.0087 / 0.208×0.069 · peak 0.613 | 0.0114 / 0.255×0.081 · peak 0.845 | 偏大 31%、偏亮 38% |
| idx8 Radial_Noise | 0.0104 / peak 0.430 | 0.0102 / peak 0.489 | 基本一致 |
| **idx9 Runes** | **0.0009 / 0.139×0.138** · peak 0.980 | **0.0002 / 0.099×0.046** · peak 0.980 | **我方压成水平薄片** |
| idx10 Ring_Runes | 0.0005 / **0.021×0.152** · peak 0.599 | 0.0010 / 0.165×0.160 · peak 0.968 | 我方多画一整圈符文 |

**根因（idx9）**：`unity-api` 里 `shape` = `type 8 ConeVolume / r 0.3 / length 0.7 / angle 0 /
radiusThickness 0.5 / rotation[-90,0,0] / lossyScale 2.4`。Unity 的 **ConeVolume 在 angle=0 时是沿轴的
圆柱体积**（高 0.7×2.4 = 1.68 世界单位）；我方 `Q.ConeEmitter` 只在 `z=0` 的圆盘上撒点
（`ConeEmitter.initialize` 里 `p.position.z = 0`，`emission.length` **从来没被消费**）⇒ 压成 0.046 高。

**修复**（`src\core\quarksBridge.ts` `case 'cone'`）：先建 vendor emitter，若 `length > 1e-6` 且
`coneAngle <= 1e-6`，用 `wrapEmitter` 在 `base.initialize` 之后补轴向长度 `p.position.z = -rnd()*coneLen`；
其余（含 `Ground_Noise` 的 `Cone angle=25 / length=5`）**原样返回**——该口径未实测，不拿猜测换回归。

**方向实测**：`z = +rnd()*length` → bbox (468,564,**y705-822**) 掉到画面下方；
`z = -rnd()*length` → bbox (464,567,**y483-613**)，与 Unity (446,587, y496-636) 贴住（高度 130 vs 140 px）。

**修后读数**：bbox 已对齐、peak 0.980 与 Unity 相同；`_crop2.py` 放大看两侧都是同尺寸符文（我方略小略淡），
**面积仍是 Unity 的 1/4**（0.0002 vs 0.0009）⇒ 剩下的不是位置而是「可见符文数量/亮度」，
下一步单独查 `Mana_Runes_fb` 图集 + `_USEALPHAOVERRIDE` + `textureSheetAnimation`（4×4 WholeSheet、
`startFrame` 随机 0~0.9999、`frameOverTime` 恒 0，框架侧已按格取）。

**合成复核**：r150 全层 t=0.4 `0.0387/0.0327/0.0870`（lum 0.0379）vs Unity `_composite` `0.0373/0.0335/0.0868`
（0.0381）；t=0.6 我方 0.0440 vs Unity 0.0419（+5%）。**holy_trail 回归逐位相同**（t=0.6 `0.0553/0.0622/0.0888`、
t=2.0 `0.0550/0.0610/0.0891`）⇒ 圆柱化没有波及别的 preset。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；
`npx vite build` 成功（`dist/assets/index-vWj0M2cb.js` 1,534.86 kB）。

### 8.r148 · `-vfxQuadDump` 真值：**Billboard 也吃 3D 初始旋转**；SVD 压扁路线证伪并撤回

**取证**（`-vfxQuadDump 1`，`-vfxSoloIndex "2,10"`，t=0.4，1024，固定机位 `0,4,12`→`0,1.5,0` fov46；
日志 `.qa-p28\logs\uni-r151-quad.log`）：

| 层 | render mode | quadEdge(world) | 四角投影像素 | 判读 |
| --- | --- | --- | --- | --- |
| idx2 Fuzz_Dark_Ground | Billboard | 7.2 × 7.2 | (782,567)(242,567)(32,806)(992,806) | **梯形/斜置**：底边 540px、顶边 961px，侧边斜 238px |
| idx3 Fuzz_Dark | Billboard | 7.2 × 7.2 | (166,307)(858,307)(858,999)(166,999) | 正交直角矩形（无 3D 旋转） |
| idx5 Aura_Vertical | Stretch | 2.586 × 1.434 | (443,658)(440,411)(584,411)(581,658) | 竖直长条 |
| idx7 Ground_Noise | Mesh | — | 342 顶点 | 网格 |
| idx9 Runes | Billboard | 0.195 × 0.195 | (458,543)(477,543)(477,563)(458,563) | 正交矩形（X/Y 恒 0，只吃 Z） |
| idx10 Ring_Runes | Billboard | 1.9 × 1.9 | (512,625)(489,710)(482,534)(508,468) | **几乎共线**的细条 ⇒ 面片被转得几乎侧对相机 |

配合 `unity-api` 的 Rot 字段：idx2 `startRotation3D=true`、`startRotationX` = **Constant 1.5708（90°）**；
idx10 `startRotation3D=true`、X/Y/Z 全是 `0..2π` 随机。idx9 X/Y 恒 0、Z 随机 ⇒ 只有 2D roll。
**结论**：Unity 的 Billboard 面片先朝相机，**再被粒子 3D 初始旋转绕世界轴整体转走**；
我方的 billboard 顶点路只吃 2D roll（`particle_vert.glsl.ts` 的 `rotate(rotation)`），
所以 idx10 画成整圈正圆符文（Unity 是一条细椭圆），idx2 画成正对相机的方块。

**试过的实现（已撤回）**：在 `three/ParticleSystem.ts` spawn 分支把粒子四元数投影成 2×2，
做闭式 SVD 拆成「roll + size.xy 压扁」（圆环类贴图在正交投影下确实等价）。实测：
- idx10 solo：area 0.0010 → **0.0005**、add 0.0003 → 0.0001（与 Unity 0.0005 / 0.0001 相等），
  但 bbox 变成 165×79 的横向扁块，Unity 是 21×155 的竖向细条 ⇒ 压扁方向取决于随机抽到的轴。
- idx2 solo：**整层消失**（`_probe_part.mjs` 打进粒子 `size=[6, 0, 6]`，y 恒 0）。
  原因：idx2 的 X 是**定值 90°**，SVD 给 `sy=|cos90|=0`；而 Unity 那张梯形 quad 的 238px 高度
  来自「平面包含视线方向时的透视消失带」——正交投影的 2×2 线性模型根本表达不了。
- 合成整帧 t=0.4 lum 0.0379 → **0.0368**（Unity 0.0381），蓝通道 0.0870 → 0.0816 ⇒ 指标反而变差。
故整段改动**回滚**（`git status` 干净，工作树 = `49b854b`）。

**正确做法（下一轮）**：不能靠 size 压扁，必须在 billboard 顶点路里带**逐粒子四元数**：
`BatchLayouts.ts` 给 BILLBOARD 布局加 `rotationQ`（vec4），`BaseSpriteBatch` 把
`particle.rotation` 作为四元数写入（目前非 Mesh 分支写的是 float roll），
`particle_vert.glsl.ts` 里把 `rotatedPosition` 用 `q_view` 旋转后再投影
（`q_view = q_cam · q_particle · q_cam⁻¹`），WebGPU 镜像同步改。
这样 idx2 的 90° 会正确地压成「透视消失带」，idx10 会得到细椭圆。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；
本轮无代码净改动（试探改动已回滚），只加诊断脚手架 `_prefab_probe.py` / `_probe_part.mjs` / `_uni151.cmd`（未跟踪）。

### 8.r149 — Billboard 3D 初始旋转：顶点路四元数（r148 计划落地）

**症状**：idx10 Ring_Runes 我方画成整圈符文（168×168 / peak 0.97），Unity 是近乎共线的
细条（22×156 / peak 0.6）；idx2 的梯形同理。r148 已用 `[RTQ]` 四角真值证明
「Unity 的 Billboard 也吃 3D 初始旋转」。

**实现（5 处源码 + 1 处 vendor）**
1. `BatchLayouts.ts`：`BILLBOARD_LAYOUT` 末尾加 `rotationQ`（vec4，offset 14），stride 14→18；
   `STRETCHED_BILLBOARD_LAYOUT` 改显式属性表（不含 rotationQ）；`BILLBOARD_HALF_LAYOUT` 同步。
2. `BaseSpriteBatch.ts`：非 Mesh 分支写四元数（roll 归零）；**并优先用 `particle.__unityStartQ`
   缓存**（见下条，形状/对齐环节会覆盖 `particle.rotation`）。
3. `ParticleSystem.ts`：spawn 时 `material.userData.billboard3D` 为真 → `sprite.rotation` 写
   Unity startRotation 四元数，并缓存 `__unityStartQ`；`emitterShape.initialize` 之后再还原一次。
4. `particle_vert.glsl.ts`：`attribute vec4 rotationQ; uniform float uBBRot3D;`，`#else` 分支
   用 `v' = v + 2·( w·(q×v) + q×(q×v) )` 在**视空间**转四角，透视下自然得到梯形/消失带。
5. `SpriteBatch.ts`：`uniforms.uBBRot3D = userData.billboard3D ? 1 : 0`（define 方案无效）。
6. `quarksBridge.ts`：新增 `UnityStartRotationGen`（Unity `Quaternion.Euler` 是 **先 Z 再 X 最后 Y**，
   `q = qY·qX·qZ` 逐轴左乘；three 的 Euler 'ZXY' 实测只能压到 65px，真值 22px）；X/Z 轴角取反；
   `alignEmitter` 对带 `__unityStartQ` 的粒子原样还原（否则 Sphere 形状初始化会用 `camQ×identity`
   覆盖，实测把 90°X 压成 14° 随机角）。

**三个根因（都是「看起来没生效」的真凶）**
- `particle.rotation` 在 spawn 后立刻被两处覆盖：`alignEmitter` 的 `identity()`+`camQ` 复合、
  以及 `emitterShape.initialize`；四元数必须缓存到 `__unityStartQ`，写入端读缓存。
- 顶点旋转公式写错成 `cross(q, cross(q,v) + w·v)`（那是 w·v 而非 w·(q×v)），会缩放顶点；
  正确是 `v + 2(w·(q×v) + q×(q×v))`。
- 欧拉复合次序：`EulerGenerator(..., 'ZXY')` 与 Unity 的 `Ry·Rx·Rz` 不等价。

**A/B 结果（`?dbgQRot` 钉死 Unity 真值角 358.71,277.21,158.52）**
- idx10 solo t=0.4：我方 **23×163 / peak 0.925**，Unity **22×156 / peak 0.599** —— 宽度
  与「近乎共线的细条」形态一致，高度差 7px（4%，与 size/lossyScale 1.2 口径有关，未收口）。
- 角度响应验证：`0,0,0` → 168×168；`90,0,0` → 165×12（压成水平细线）；三轴真值 → 23×163。
- 非钉死（逐粒子随机）时 160×91：两边随机抽签角度本就不同，不能逐像素对拍。
- idx2（X 定值 90°，生产路径）：我方 0.0338 / 375×121 / peak 0.074，Unity 0.0356 / 383×124 / 0.077。
- 合成整帧 t=0.4：我方 `0.0386/0.0327/0.0870`，Unity `0.0373/0.0337/0.0863`。

**遗留**：① idx10 高度 163 vs 156、宽度 peak 0.925 vs 0.599（亮度/尺寸口径）；② WebGPU 镜像
（`TRAIL_POINT_LAYOUT`、WebGPU billboard 材质）仍未同步 rotationQ，本轮只覆盖 WebGL 路径。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；`npx vite build` ✓。

### 8.r150 `_AlphaOverride` 图集 mipmap 与 Unity 导入口径对齐（idx9 Runes 面积 -76% 的真因）

**现象**：全层复核表里 arpg_arcane_aura idx9 Runes solo t=0.4 遮罩面积 0.00025 vs Unity 0.0010
（-76%），并排图（`.qa-p28\r172-idx9-sbs.png`）上我方一颗粒子里是「糊成一团的碎点阵」，
Unity 是「单个清晰符文」。

**排查（都不是 tile 映射问题）**：`[RTQ]` 真值（`.qa-p28\logs\uni-r184.log`）给出 Runes quad
边长 0.195 世界单位（= size 0.081 × lossyScale 2.4，屏幕 19.6px）、uv0=(0.5,0.75)/uv1/uv2 恰好
落在 4×4 图集第 3 列第 4 行；我方 `_probe_sz3.mjs` 实测 instance `size=0.173`（同口径正常）、
`uvTile=2`、`tileCount=(4,4)`、`?dbgUv=1` 读出的 vUv 落在单格范围内、`?dbgTileIdx=1` 落在单格、
`?dbgConst=1` 给出 quad 15–17px（Unity 19.6px）。即 UV/tile/quad 尺度的口径都对。

**真因**：`_AlphaOverride` 图集是无 mip + LinearFilter（`src\core\textures.ts:1149-1152` 默认
`generateMipmaps=false / LinearFilter`）。单格 1024² 压进 ~17px 的 quad 时缩比 60×，GL 只点采
4 个纹素 ⇒ 薄笔画被采崩成稀疏碎片，积分面积远低于图集真值。Unity 侧该图导入是
`enableMipMap 1 + maxTextureSize 2048`，天然带 mip 链（2048 级正好对上）。

**修复**：`src\vendor\quarks\three\uberfxMaterial.ts` 在装配 `UBERFX_ALPHAMAP` 时，按 Unity 导入口径
恒给遮罩图集开 mipmap（`generateMipmaps=true / minFilter=LinearMipmapLinearFilter /
magFilter=LinearFilter`）；原来的诊断旋钮 `?aoMips=1` 反转成 `?aoNoMips=1`（反向 A/B 用）。
不是系数补丁 —— 对应的是 Unity 的导入设置本身，语义一致。

**A/B（t=0.4）**
- idx9 solo：面积 0.00025 → **0.00084**（Unity 0.0010，从 -76% 收到 **-16%**）；
  bbox 464..569/482..615 vs Unity 445..587/496..636；**mean 0.03159 vs Unity 0.03175（-0.5%）** ——
  之前是「面积小 76% 但同样亮」的碎片，现在是「字形连通、亮度对齐」。
- 并排 `.qa-p28\r189-sbs.png`（左开 mip / 右 Unity）：符文可读、体量一致。
- 合成整帧 t=0.4：我方 `0.08697`（area 0.23524 / bbox 237..798×259..811）vs Unity `0.0863`
  （area 0.23511 / bbox 223..793×270..822），总体无回归。
- holy_trail 纯净基线回归：t=0.6 `0.0552/0.0622/0.0888` vs 基线 `0.0553/0.0622/0.0888`；
  t=2.0 `0.0550/0.0610/0.0891` vs `0.0550/0.0611/0.0891`（±0.0001，无影响）。

**遗留**：① idx9 仍差 16% 面积 + bbox 略小（随机 seed 不同决定粒子落点，未做逐粒子钉死对拍）；
② idx05/06/07/10 的残差（宽/面积/peak）本轮未动；③ WebGPU 镜像仍未同步 rotationQ（r149 遗留）。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；`npx vite build` ✓。

### 8.r151 Unity 顶点流真值驱动 Mesh 层（顶点色 alpha / uv2 / fmt=2 网格 bin）

**目标层**：arpg_arcane_aura idx7 Ground_Noise（Mesh `RingOutward_Closer`）。此前面积 +32.7%、
bbox 259×84 vs Unity 213×71、peak 0.922 vs 0.613。`?dbgConst=1` 证明几何足迹正确（实心盘 + 极小
中心孔），差异落在着色/顶点流。

**真值链**
- 团结 `-vfxStreams 1 -vfxPartDump 1 -vfxQuadDump 1`：`[RTQ] sys=Ground_Noise mode=Mesh verts=342
  quadEdge=(0.465,0.283)`；`col0=(204,204,204,0)` / `col1=(204,204,204,89)`（**逐顶点 alpha 0/0.35 交替**）、
  `uv2=(0,0.03)` 恒定。
- Unity 侧新增 `Assets\Editor\MeshDump.cs`：`Dump`（单网格 JSON）证实 `RingOutward_Closer`
  hasColor=True / hasUv2=False；`DumpAll` 遍历 `Assets/Piloto Studio/` 全部 `t:Mesh`，写 **fmt=2 二进制**
  （12 字节头 verts/indices/flags；流顺序 pos→normal→uv0→[uv2]→[color]→indices；顶点色是 4×float），
  另出 `manifest.json`。`.qa-p28\_uni196.cmd` → 150 个网格（25 带顶点色 / 7 带 uv2）到 `r196-bins`。
- 装载：`.qa-p28\_install_meshes.py` 把 bin 装进 `public\unity-presets\meshes\`，index/byGuid 写
  `fmt:2 / hasColor / hasUv2` + 新 bbox。

**实现**：`src\core\unityMeshes.ts`（`MeshEntry.fmt`、fmt=2 解析 flags、`meshColor`(vec4)/`meshUv2`(vec2)
独立属性名避开 three 内置 `color`）、`BaseSpriteBatch.ts` 透传、`particle_vert.glsl.ts`
（`UBERFX_MESHCOLOR` 乘顶点色、`UBERFX_UV1OFFSET` 把 uv2 加进 vUv）、`SpriteBatch.ts` 按
`material.userData` 注入 define、`quarksBridge.ts` Mesh 分支统一 `geoForInstance` 并打标。

**坑**：首次 idx7 全黑而 idx2 正常 —— 误按 16 字节头解析；实际 12 字节（pos 从 12 开始、uv 从 2748 可验）。

**A/B（r199，t=0.4）**：idx7 面积 0.01207 vs Unity 0.01145（+5.4%，从 +33% 收窄），bbox 383..641×613..696，
peak 仍 245 vs 166、中心区亮度整体抬高 ≈ +0.11。`?aoNoMips=1` 逐像素无差（该层与 mip 无关）。

### 8.r152 贴图采样的三条 Unity 口径：逐轴 wrap / mipmap+filterMode / sRGB（诊断）

r151 之后 idx7 仍「平顶」而 Unity「前段陡升 + 大暗心」。逐环带剖面（16 带）真值：
Unity `[0.021,0.027,0.087,0.134,0.118,0.099,0.083,0.076,...]`，我方 `[0.095,0.141,0.143,0.136,...]`。
`[RTQSLOTS]/[RTQPROPS]` 证明 idx7 材质属性逐项与我方 uniform 一致（`ARPG_Arcane_Trail_02_M`、
`_MainTex=Tx_SmokeTrail_06_Clamped`、st=[1,1.5]/of=[0,-0.25]…），差异只能在**采样器**口径。

1. **逐轴 wrap（真因）**：Unity 的 `wrapU`/`wrapV` 是两轴独立。`Tx_SmokeTrail_06_Clamped.png.meta`
   是 `wrapU=0`(Repeat) + `wrapV=1`(**Clamp**)。主贴图 ST 把 v 推到 [-0.25,1.25]，Unity 夹边取 0
   ⇒ 中心/边缘成大暗心；我方单值 `wrap` 当两轴 Repeat，越界 v 绕回图内中间亮度 ⇒ 整盘平顶。
   - 数据：`_sync_wrap.py` 按 index 的 `path` 读 `.meta` 的 `wrapU/wrapV/filterMode/enableMipMap` 写回
     `public\unity-presets\textures-index.json`（version 2）：772 张写入、9 张缺 meta 跳过、
     **33 张两轴不同**、78 张 clampV、52 张会被单值 wrap 记错。
   - 代码：`types.ts` `clampU/clampV`；`unityDocFromApi.ts` 逐轴写；`textures.ts` `wrapS/wrapT` 逐轴 +
     cache key 加 `u/v` 位；`quarksBridge.ts` 的 ST 克隆块不再无条件 `RepeatWrapping`（wrap 是采样器
     属性，Tiling 无权改写）。
2. **mipmap / filterMode**：650/772 张 Unity `enableMipMap=1`，我方原实现一律 `generateMipmaps=false +
   LinearFilter` ⇒ 高频噪声图被大拉伸后走样成硬边碎块（idx7 环上「亮短划」）。改为按 index：
   `minFilter` = mip ? (filterMode==2 ? LinearMipmapLinear : LinearMipmapNearest) : Linear，
   `magFilter` = filterMode==0 ? Nearest : Linear。旋钮 `?noMips=1`（反向 A/B）。
3. **sRGB**：`?aoLin=1`（`_AlphaOverride` 手工 sRGB→Linear）与 `?texSRGB=1`（跳过 `presetTextureSpace`
   的 colorSpace 抹平）都只作**诊断**保留 —— 实测 `aoLin` 把 idx7 mean 5.341→5.268（低于 Unity）、
   `texSRGB` 把 idx8 面积 0.0172→0.0052（低于 Unity 0.0131），两个方向都过冲，全局解码口径未定，
   不转产品默认。

**装载 bug（r151 遗留，本轮修）**：`_install_meshes.py` 原来按「网格名」匹配，而 Unity 有同名不同
mesh（`UV_Distorted_PolarCords` = PolarCord(497 顶点) 与 PolarCord_InOut(1842 顶点)，guid 不同），
结果 497 顶点版本覆盖进了 1842 顶点的 InOut bin ⇒ idx8 Radial_Noise 脚印从 292×92 放大到 489×159。
改为按 manifest 的 **bin 文件名（含 guid 后缀）** 对齐后：idx8 回到 **0.0129 / 292×92**（Unity
0.01311 / 293×95），idx7 不受影响。

**A/B（t=0.4，1024²，seed 锁定）**
- idx7 Ground_Noise：面积 **0.00819** vs Unity 0.00914（-10%，从 +33% 一路收到 -10%）、
  bbox **203×60** vs 218×71、peak **0.721** vs 0.634、mean `5.380/5.344/8.383` vs `5.341/5.304/8.348`（+0.6%）；
  中心孔出现（r3px 内均值 35.8 vs Unity 8.2 → r26px 37.9 vs 29.9）；并排
  `.qa-p28\r215-sbs.png`（Unity 上 / 我方下）宽带环 + 暗心形态一致。
- idx2 Fuzz_Dark_Ground：**0.03988 / 407×130 / 0.096** vs Unity 0.04124 / 412×134 / 0.099（r171 时代是
  0.0338 / 375×121，本轮一并收近）。
- idx3 Fuzz_Dark：0.11787 / 395×397 / 0.202 vs 0.1179 / 395×396 / 0.202（不变）。
- idx8 Radar_Noise：见上，回到 292×92（修装载 bug 后）。
- 合成整帧：面积 **0.12817** vs Unity 0.12724（+0.7%）、bbox 407×401 vs 418×397、
  mean `9.583/8.139/21.93` vs `9.505/8.599/22.01`（G -0.46、B -0.08）。
- holy_trail 回归：t=0.6 `14.0841/15.8574/22.6324` vs 基线 `14.0838/15.8572/22.6326`；
  t=2.0 `14.0095/15.5432/22.7107` vs `14.023/15.5565/22.7225`（±0.02，无回归）。

**遗留**：① idx7 仍差 -10% 面积 / peak +14%（环带外缘略暗、中心略亮，且 `texSRGB` 方向过冲，
sRGB 采样口径待定）；② idx4 Trails 面积 -34%、idx5 宽 88 vs 110、idx6 peak 0.242 vs 0.174、
idx9 -18% 面积、idx10 形态（我方横椭圆 163×93，Unity 竖细带 22×156）；③ WebGPU 镜像仍未同步
rotationQ（r149）与 meshColor/meshUv2（r151）。

**门禁**：`npx vue-tsc --noEmit` 0；`node tools/qa-trace.mjs` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；`npx vite build` ✓。

## 8.r229 Aura_Vertical_Back(idx6) 逐项对拍：材质全等、差异在能量分布

**目标层**：idx6 `Aura_Vertical_Back`（`Paladin_Aura_Vertical_02_M`，RenderMode=Stretch，5 粒子）。

**真值**（`.qa-p28\_uni229.cmd` → `r229-uni6\`、`logs\uni-r229.log`，`-vfxQuadDump/-vfxTexSlots/-vfxDumpProps/-vfxPartDump`）：
`_MainTex=TX_Trail_01 512²`、`_AlphaOverride=gradient_004`、`_DetailNoise=TX_Noise_23`；
`_MainTextureChannel=[1,1,1,1]`、`_MainAlphaChannel=[0,0,0,1]`、`_AlphaOverrideChannel=**[5,0,0,0]**`、
`_DetailMultiplyChannel=[0.15,0.15,0.15,0]`、`_DetailVertexOffsetChannel=[1,0,0,0]`、
`_DetailDisolveChannel=[1,0,0,0]`、`_MainTexturePanning=[0.25,0,0,0]`、`_Cull=2`、`_ZWrite=0`、
`_SrcBlend=5/_DstBlend=1`、`_USERAMP=0`、`_USEUVOFFSET=1`；`custom1` = 曲线 1→0 × `curveMultiplier 5`。
`[RTP]` n=5、rot3 z=82.79；`[RTQ]` quadEdge=(2.642,2.048)、col=(23,4,166,255)。

**我方**（`.qa-p28\_probe_obj6.mjs` → `r229-ours6.json`）：`render.mode`/`align`/`maxPS 25`/
`uvScale=[1.7,0.83]`、`mat.channel=[1,1,1,1]`、`alphaCh=[0,0,0,1]`、`alphaOv=[5,0,0,0]`、
`detailMul=[0.15,…]`、`vertexOffsetCh=[1,0,0,0]`、`dissolveCh=[1,0,0,0]`、`pan=[0.25,0]`、
`blendSrc 5 / blendDst 1`、`kw=_USEALPHAOVERRIDE,_USEUVOFFSET` —— **逐项与 Unity 相等**。

**结论：不是材质记错、不是几何错。** 双方轮廓一致（bbox 172×259 vs 187×263），整层积分只差
+10%/+2%/+6%（mean `6.22/5.20/13.34` vs `5.68/5.10/12.58`），但**核心区域亮 2.1×/1.75×/1.16×**
（(480..540)² 均值 `81.9/18.5/251.0` vs `38.6/10.6/216.9`）⇒ 能量分布集中：我方核心过曝、
外围偏淡；Unity 核心带竖向条纹（细节乘链可见）。

**排除项（本轮实测，别再重跑）**
- `brightness`：`doc.ts` 默认 1.4 对 Unity 预设层**无效**（把 idx6 `brightness=1` 后整帧逐像素相同，
  `.qa-p28\r230-idx6-b1\` vs `r229-idx6-b1\`）——uberfx 路径的 vColor 来自梯度 LUT，不吃该字段。
- 色彩链路：`ProjectSettings.asset` **`m_ActiveColorSpace: 0` = Gamma**。preset 路径
  （`setUnityPreset`：NoToneMapping + exposure 1.0 + `outputColorSpace=LinearSRGB` +
  `ColorManagement.enabled=false` + 贴图 NoColorSpace + 8-bit 目标）与 Unity 的「采样→算术→直写」
  一致 ⇒ r152 里 `?aoLin`/`?texSRGB` 两个方向必过冲，**不必再把 sRGB 解码当默认**。
- 贴图导入：`TX_Trail_01.tga.meta` = sRGB 1 / mip 1 / filter 1 / wrapU=V=0(repeat)，
  与 texture-index v2 记录一致。

**未收口**：核心过曝只剩两条可能——① `custom1` 逐粒子取值（Unity 增益 `×(Custom1.x+1)`，
idx6 是 `5×curve(t)`，需用 `[RTP]` 逐粒子 age 钉死我方 custom1，再判是否多算）；
② 细节乘链在 billboard 路径下的实际系数（`UBERFX_VO/DETAIL` define 命中情况）。
下一轮：给 `[RTP]` 增补 `c1` dump，先钉死 ①。

### 8.r229 UberFX 装配门控：Stretch 层「材质有遮罩就装配」

**症状**：idx6 `Aura_Vertical_Back` 核心过曝 2.1×/1.75×/1.16×（`81.9/18.5/251.0` vs Unity `38.6/10.6/216.9`），
Unity 的竖向细节条纹在我方完全缺失，但整层积分只差 +10%/+2%/+6%。

**根因**：`SpriteBatch.ts` 的 StretchedBillBoard 分支里，UberFXSG 的装配条件是
`if (uf && uf.rampOn === true)`。idx6 的 keyword 只有 `_USEALPHAOVERRIDE,_USEUVOFFSET`、`_USERAMP=0`
⇒ `uf` 有值但整层**根本没装配 uberfx 片元链**：没有 `_AlphaOverride` 遮罩乘、没有 detail 乘链，
于是核心按原贴图 + vColor 直出 ⇒ 过曝且丢掉竖向噪声结构。

**修复（r229）**：门控改成数据判据——`uf` 存在且满足任一：`rampOn===true` / `alphaOv` 有一维非零 /
detail 乘或加成掩码有一维非零。这条判据保留了 r116 的教训（无条件装配会让 holy idx4、
rock_pulsing_wall idx19/21 的 cover 掉一半），因为那些材质既无 ramp 也无遮罩。

**实测（t=0.4，1024²，idx6 solo）**
- 核心 `(480..540)²`：`33.7/10.8/195.3` vs Unity `38.6/10.6/216.9`（修复前 `81.9/18.5/251.0`）⇒ 过曝消失，
  竖向条纹出现（`.qa-p28\r234-idx6-sbs.png` vs 修复前 `\r228-idx6-sbs.png`）。
- 整层 mean `5.38/5.07/10.63` vs `5.68/5.10/12.58`（修复前 `6.22/5.20/13.34`，即从 +9% 变 −5%）。

**新残差（未收口）**：面积 `0.01942` vs Unity `0.03366`（−42%），bbox `123×261` vs `187×263`
⇒ 遮罩/alpha 链把外围削得比 Unity 狠，能量还剩但足迹窄了。合成整帧因此从
`9.583/8.139/21.93` 变 `8.87/8.01/20.87`（Unity `9.51/8.60/22.01`，由 +0~+1% 变 −5%~−7%）。
这是「过曝换成过压」的交换，**结构对了、覆盖没对**。

**本轮排除项（别再重跑）**
- 侵蚀：`?erosionW=1`（关侵蚀）逐项数字完全不变（`r235-idx6-noero` = `r234-idx6`）⇒ 侵蚀因子对本层不生效
  （`dissolveCh=[1,0,0,0]` 命中但 `dissolveRange` 缺省，实参为 0 贡献）。
- `_USEUVOFFSET` 的 U 偏移：新增诊断旋钮 `?mainOffU=<f>` 直接给主贴图 UV 加 U 偏移，
  `0.94`（≈ Unity `[RTP]` 里 `c1.z` 实测值）后 `0.01942→0.02000`、bbox `123→128`，几乎不动
  ⇒ **面积差不来自缺 `uv0+IN.uv1.xy`**。注：`IN.uv1.xy` 在 Shuriken 里装的是 `Custom1.z/.w`
  （`Custom1XYZW` 四分量：x,y → uv0.zw、z,w → uv1.xy），idx6 `c1.z` 是逐粒子 `TwoConstants 0..1`
  随机相位，我方 billboard 路径目前没有这条流（只在 Mesh 模式吃 `meshUv2`），留作后续层。
- `_MainTex` 贴图 ST：`TX_Trail_01` = sRGB/mip/filter 默认、wrap repeat，index v2 记录一致。

**其余层复核（r234 相对 r227 无回归）**：idx2 `0.03988/407×130/0.096`（U `0.04124/412×134/0.099`）、
idx3 `0.11787/395×397`（U `0.1179/395×396`）、idx4 `0.00718/166×138`（U `0.01083/185×190`）、
idx5 `0.01482/88×264/0.826`（U `0.0174/110×243/1.0`）、idx7 `0.00819/203×60/0.721`（U `0.00914/218×71/0.634`）、
idx9 `0.00075/105×133`（U `0.00091/143×141`）、idx10 `0.00154/163×93/0.8`（U `0.00049/22×156/0.62`）。

**门禁**：`npx vue-tsc --noEmit` 0 错 / `node tools/qa-trace.mjs` 1905 行 diffs 0 / `npx vite build` ✓（r235 重跑）。

**改动**：`src\vendor\quarks\three\SpriteBatch.ts`（门控判据）、
`src\vendor\quarks\three\uberfxMaterial.ts`（`?mainOffU=` 诊断旋钮，仅诊断不进产品路径）。

#### 8.r236 / 8.r238 追加排除（只记结论，不改代码）

- **不是缺 roll**：给 `applyUnityStretch` 补「绕视线轴转 `rotation`」后，idx6 足迹炸到
  `412×428 / area 0.044 / peak 0.102`（Unity `187×263 / 0.03366 / 0.174`），核心 `(6.6/5.3/20.2)`
  远低于 Unity `(38.6/10.6/216.9)` ⇒ Unity 的 StretchedBillBoard 对这批层**不吃 startRotation**
  （`[RTP] rot3 z` 只是超范围随机值），我方现状「不转」是对的，改动已回退（`git checkout`）。
- **不是主贴图 U 相位**：`?mainOffU` 扫 `0.2 / 0.5 / 0.7 / 0.94`，单粒子可见宽度只在 `124~128px`
  之间摆动（area `0.0189~0.0209`），与 `123px` 同量级 ⇒ 横向覆盖率不随 U 相位变化，「缺 `custom1.z`」不是主因。
- **几何 vs 可见是关键缺口**：`?dbgConst=1` 量 idx6 几何足迹 `222×269`，而可见足迹只有 `123×261`
  ⇒ 我方**可见/几何 = 55%**；Unity `[RTQ]` 四边形 205×253px、可见 187 ⇒ **可见/几何 = 91%**。
  即 quad 尺寸没问题（我方还大 8%），是**横向 alpha 衰减把两侧削掉**。
- **下一步（唯一方向）**：拿 `?dbgAlpha=1`（`chA` 灰度）与 `?dbgAoTex`（遮罩 texel）做横向剖面，
  逐段比 Unity `solo6` 同列剖面：先判「`TX_Trail_01` 的 `.a` 横向本来就窄」还是「我方 `chA × aoTex`
  又被额外乘了一次」，再决定改采样还是改乘链。别再去动相位/旋转。

#### 8.r240 Custom1 四分量补齐（已提交，含一条否定结论）

- **背景**：`_USEUVOFFSET` 在 Unity 里把主贴图 UV 写成 `uv0.xy + IN.uv1.xy`，而 Shuriken 的 `Custom1XYZW`
  是四分量打包：`x,y → uv0.zw`、`z,w → uv1.xy`。idx6 `customData = {mode1:Vector, comp1:4,
  custom1:[Curve×5, Const 1, TwoConstants 0..1, Const 0]}` ⇒ 我方 billboard / stretch 路径缺这一路。
- **改动（真实语义，非旋钮）**：
  - `BatchLayouts.ts`：`custom1` itemSize `2 → 4`。float32 三张表 `stride 18 → 20`（BILLBOARD `rotationQ`
    偏移 14→16、STRETCHED `velocity` 14→16、MESH custom1 16..20）；半精度 `BILLBOARD_HALF` stride 10→12、
    `STRETCHED_BILLBOARD_HALF` 14→16、`MESH_HALF` 14→16。
  - `BaseSpriteBatch.ts`：新增 `custom1Phase_` WeakMap，`zRange` 有跨度时按粒子对象缓存一次随机相位
    （同粒子终身固定），写 `custom1[2] = z`、`custom1[3] = wRange[0]`；`c1` 类型扩 `{xTable,yTable,zRange,wRange}`。
  - `tile_pars_vertex/fragment.glsl.ts`：`custom1` / `vCustom1` 均 `vec4`。
  - `stretched_bb_particle_vert.glsl.ts`：`#include <tile_vertex>` 之后 `#ifdef UBERFX_UV1OFFSET → vUv += vCustom1.zw`。
  - `particle_vert.glsl.ts`：Mesh 路径 `vUv += meshUv2 + vec2(vCustom1.z, vCustom1.w)`。
  - `quarksBridge.ts`：`bakeCustom1()` 返回 `{xTable,yTable,zRange,wRange}`；`uberfxOf()` 新增 `uv1Offset`
    （kw 含 `_USEUVOFFSET`）；`uberfxMaterial.ts` 据此打 `UBERFX_UV1OFFSET`。
- **实测（idx6 solo，同机位同刻 1024）**：面积 `0.01942 → 0.02089`、bbox `123×261 → 118×269`、
  横向 span（y∈[420,640) 阈值 8）`93 → 88px`，Unity `0.03366 / 187×263 / 151px` ⇒ **+7.6%，不足以解释面积差**。
- **否定结论（别重跑）**：「五条色带遮罩相位错开」不是 idx6 面积差的成因。
  验证链：① `?uv1dbg=1` 打印到实绘材质的 `defines` 确实含 `UBERFX_UV1OFFSET`、`alphaOv=[5,0,0,0]`、
  `sys.uberfxCustom1={zRange:[0,1],wRange:[0,0],x0:5}`；② 把 `#ifdef` 临时改 `#if 1`、或 `?uv1=1` 强制开，
  与 r241 **逐像素完全相同**；③ 反向对照往 shader 塞常量 `vUv += vec2(0.5,0.25)` 立刻改画面（bbox 403..622/389..658）
  ⇒ 编辑路径是活的；④ `DEBUG_UV` 分支临时输出 `vCustom1.zw` 读出绿≈5（w≈0.02）、红逐粒子随机
  （36/78/91/109/133/162…）⇒ 相位数据非零且逐粒子不同。
- **顺带收益**：idx5 `Aura_Vertical`（同属 `_USEUVOFFSET` Stretch，n=?) 面积 `0.01482 → 0.01794`
  （Unity `0.01740`），peak `0.826 → 0.796`（Unity `1.0`），bbox `88×264 → 89×265`（Unity `110×243`）
  ⇒ idx5 面积已基本对齐，剩「更窄更长、峰值偏低」。
- **合成帧**：mean `8.9231/8.0252/21.0916`（r234 `8.87/8.01/20.87`，Unity `9.51/8.60/22.01`）。

#### 8.r241 拉伸 quad UV 换轴（已否定，已回退）

- **立论**：`applyUnityStretch` 用 `position.x` 当长轴，而 quad 的 `uv.x` 跟几何 x 走 ⇒ 我方拉伸层的
  `uv.x` 沿长轴，Unity 是「uv.x 铺宽度」，遮罩/主贴图被转置 90°。对应「可见/几何 55% vs Unity 91%」。
- **单变量 A/B**（URL 旋钮 `?stretchFlipUv=1` → `vUv = vUv.yx`，默认关）：
  idx6 `area 0.02089→0.02605`、`bbox 118×269→204×247`、横向 `span 88→177px`、peak `0.161→0.110`
  （Unity `0.03366 / 187×263 / 151px / 0.174`）⇒ 宽度确实拉近，**方向疑似成立**。
- **提升为产品改动后再次实测**（去掉旋钮、换轴写死）：idx6 `0.02254 / 219×158 / 0.155`、
  idx5 `0.01708 / 158×160 / 0.738`（Unity `0.0174 / 110×243 / 1.0`）、idx4 完全不变 `0.00718/166×138`。
  ⇒ 换轴把内容从「窄高」变成「**宽扁**」，Unity 是「宽高」，idx5 也从「窄高」变「宽扁」
  ⇒ **换轴错在把长轴上的铺法一起转置了，不是 Unity 的语义**，改动已整体回退（`vUv = vUv.yx` 与
  `UBERFX_STRETCHFLIPUV` 旋钮都已删除，只留注释记结论）。
- **回退验证**：idx6 回到 `0.02089 / 118×269 / 0.161`（与 r240/r249 逐项相同）；idx5 回到
  `0.01794 / 89×265 / 0.796`（r240 收益保留）；合成 mean `8.9231/8.0252/21.0916`，与 r240 一致。
- **下一步（收敛后的单一方向）**：几何没问题（`?dbgConst` idx6 222×269 甚至比 Unity 205×253 还大），
  差在「横向 alpha 衰减把两侧削掉」55% vs 91%。按 r236 定的口径走：拿 `?dbgAlpha=1`（`chA` 灰度）
  与 `?dbgAoTex`（遮罩 texel 直出）做**同列横向剖面**，先判「`TX_Trail_01` 的 `.a` 横向本来就窄」
  还是「`chA × aoTex` 被多乘了一次」，再决定改采样还是改乘链。别碰相位、别碰换轴、别碰 roll。

**门禁（r240+r241）**：`npx vue-tsc --noEmit` 0 错 / `node tools/qa-trace.mjs` 1905 行 `diffs 0` / `npx vite build` ✓。


#### 8.r242 相位确定性 + 拉伸 uv 轴向定论（已提交）

- **修 bug（真语义）**：`BaseSpriteBatch.ts` 的 Custom1.z 相位原来用 `Math.random()`，导致**同一 URL 两次出帧
  不同**（r241 就踩到：换轴两次分别得到 `204×247` 与 `219×158`，差值里混进了相位噪声）。改成按
  「第 N 个被首见粒子」过固定整数哈希（`Math.imul(seq+1, 2654435761) >>> 8 % 10000 / 10000`），
  模拟本身是 seed 锁定的，于是整条渲染链路逐像素可复现。
- **确定性验证**：同 URL（无旋钮）连跑两次，`area 0.02094 / bbox 119×269 / peak 0.162` 两次完全相同。
- **拉伸 quad 的 uv 轴向：有了源码级真值，不必再 A/B**。Unity `[RTQ]`（`logs\uni-r231.log`）idx6 四角：
  `v0=(413.8,657.8) uv0=(1,1)`、`v1=(409.4,405.1) uv1=(0,1)`、`v2=(614.6,405.1) uv2=(0,0)`、`v3=(610.2,657.8) uv3=(1,0)`
  ⇒ **x 从 409→610 时 uv.y 由 1 变 0（uv.y 铺宽度），y 从 405→657 时 uv.x 由 0 变 1（uv.x 铺长度）**
  ⇒ Unity 的 uv 轴向与 quarks 的 `PlaneGeometry` 完全一致（uv.x 跟着被 `position.x` 拉长的那条轴）。
  **「我方 uv 转置 90°」这个假设从根上不成立**，r241 的换轴方向被彻底关闭。
- **确定性下重做换轴 A/B（`?stretchFlipUv=1` 保留为诊断旋钮，默认关）**：
  不换轴 `0.02094 / 119×269 / span 88px / peak 0.162`；换轴 `0.02227 / 218×158 / span 214px / peak 0.162`
  （两次跑完全相同 ⇒ 数据干净）。Unity `0.03366 / 187×263 / 151px / 0.174`
  ⇒ 换轴把「窄高」变「宽扁」，**长轴铺法被一起转了**，方向错误，维持不换轴。
- **纹理真值核对（排除贴图差异）**：`TX_Trail_01` 的 RGB 只沿 **v** 有亮带（v≈0.5，半宽约 0.25，`A` 全 255），
  我方 `public\unity-presets\textures\TX_Trail_01.png` 与 Unity `Assets\Piloto Studio\Textures\TX_Trail_01.tga`
  逐列剖面**完全一致** ⇒ 宽度差不来自贴图本身或导入。
- **换了新方向（本轮新证据，下一轮主攻）**：runtime 逐粒子对账（`_probe255.mjs`）显示 idx6
  **我方 n=18，Unity `[RTP]` n=5**（`age 0.38/3`，duration 1 + `rateOverTime=1` + `bursts t=0 count 5`）；
  我方 `size` 摊得过宽（`sx 0.748~1.3`，Unity `0.816~0.96` = `size` 的 `TwoConstants(1,0.8)`）、
  `size3D=false`（Unity `size3D=true`，`sizeY` 区间 `1~1.5`）。
  ⇒ 面积/形态差更可能是**发射数与逐粒子尺寸分布**，不是 uv。
- **门禁**：`vue-tsc` 0 错 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓。


#### 8.r263 _USEUVOFFSET 的作用域修正 + 宽度/亮度差的排除清单（已提交）

- **代码改动（唯一产品改动）**：`UBERFX_UV1OFFSET` 的 uv1 偏移从**顶点端** `vUv` 移到**片元主贴图采样**处。
  Unity `docs\uberfxsg.hlsl` 证据：L844-850 只把 `_Add_b628...` 加进主贴图 uv；
  `_DetailNoise` 用纯 `IN.uv0`（L822-830）、`_AlphaOverride` 用纯 `IN.uv0`（L1039）。
  r240 把偏移写进 `vUv` 后，遮罩与噪声被逐粒子相位一起错开 —— 语义错误。
  改动文件：`shaders\stretched_bb_particle_vert.glsl.ts`（删 `vUv += vCustom1.zw`）、
  `shaders\chunks\tile_fragment.glsl.ts`（`mapUv += vCustom1.zw`，仅 `USE_MAP` 内）。
- **实测（idx6 solo t=0.4，1024）**：改前 `0.04169 / 404..604 / sum 3619`，改后 `0.04041 / 404..605 / sum 3668`；
  Unity `0.0523 / 397..626 / sum 5519` ⇒ 面积 −3%、亮度 +1.4%，**指标未移动**，
  但语义恢复正确且无回归（idx5 同刻 `0.01847`，未炸）。⇒ 说明「逐粒子相位把 AO 错开」不是那 1.5× 暗差的成因。
- **本轮排除清单（都是单变量实测，别再重跑）**：
  ① 主贴图 **u 相位**（`?uvOffsetU=0.25/0.5/0.75`）：sum 3587/3570/3594 ≈ 基线；bbox 反而变宽到 402..620。
  ② 主贴图 **v 相位**（`?uvOffsetV=0.35/0.65/0.83`）：3209/3001/3740，均不高于基线。
  ③ **mip**（`?noMips=1`）：`0.04056 / sum 3690`，与基线同。
  ④ **v 采样窗口缩放**（`?uvScaleV=1.2`）：宽 175（更窄）、sum 1378/行 ≈ 基线 ⇒ v 窗口不是宽度杠杆。
  ⇒ 加法型总量对 uv 相位不敏感（同一张贴图内容守恒），所以「亮度差」不可能由 uv 相位解释；
  而 bbox 宽度**确实**随相位变（402..620 vs 404..605），说明宽度差有一部分来自采样窗口而非 0..1 全域。
- **t=0.4 逐列亮度比（ours/Unity，`.qa-p28\r147-uni-solo` 对 `.qa-p28\r252-idx6`）**：
  x 430→460 约 0.52→0.32，x 470→520 约 0.88→0.92，x 536→600 约 0.46→0.19 ⇒ **右侧塌陷最重、中心接近 1**，
  即「我方内容整体偏向左侧、右半区几乎丢掉」，不是均匀压暗。
- **亮度链定量（r259/r260 帧）**：ours 最终 `sum 3718596`；`?dbgNoDetail=1` `8057872`；`?noC1Gain=1` `1309118`；
  Unity `5618273` ⇒ 无 detail 时我方**已比 Unity 亮 1.43×**，带 detail 时只剩 0.66×；
  逐像素 detail 因子（base/noDetail）`p50 0.286 / mean 0.397`。而 material 真值是
  `_DetailMultiplyChannel=(0.15,0.15,0.15,0)`、`TX_Noise_23` RGB 均值 0.485 ⇒ 理论乘子 0.073，
  两边同式（HLSL L925-938 `Branch(通道和>0, Saturation(mask*sample), 1)`）⇒ **这一环的实测强度与公式对不上**，
  仍是唯一未闭合的乘子（下一个候选：detail 采样口径/噪声贴图是否与 Unity 同图同 mip，需两侧逐像素中间量）。
- **另一个独立差（本轮新证据）**：Unity `[RTP]` idx6 五颗粒子 `rot3 z = 41.66 / 358.94 / 10.4 / 23.9 度`，
  而 `[RTQ]` 四角只打了 p0 那颗（`358.94°≈-1°`）⇒ 看起来是轴对齐的，实际上另外 4 颗是**转过的**：
  Unity 可见 union 宽 229 > 单 quad 宽 200.8。r236 的「不吃 startRotation」结论下得太早（当时的实现把长轴一起转了）。
- **门禁**：`npx vue-tsc --noEmit` 0 错 / `node tools/qa-trace.mjs` 1905 行 diffs 0 / `npx vite build` ✓。

#### 9.r264 idx6 亮度/宽度差的取证边界收紧（无产品改动，诊断提交）

- **前提修正（重要）**：Unity/我方帧的背景不是纯黑，统一是 `(5,5,8)`。此前用 `max>8` 判可见像素会把
  **整块背景都算成可见**，所以 r234/r252 那类「bbox 201 vs 229」的读数偏乐观。本轮统一改成 `thr>12` 起的阈值扫描。
- **阈值扫描（idx6 solo t=0.4，1024，`.qa-p28\r147-uni-solo` vs `.qa-p28\r263-uvoff`）**：
  thr 12/20/40/80/140 下，Unity 宽 225/204/184/134/105，我方 164/133/117/88/77，**比值恒为 ~0.65**；
  高度两者几乎相同（Unity 388..657、我方 391..657）⇒ 不是「整体小一圈」，而是**水平方向的结构差**。
  ⇒ 推论：可见宽度是阈值化的结果，而两者亮度差 ~1.5× 会让同一贴图的暗裙边落到阈值以下，
  所以「宽度差」与「亮度差」目前仍是同一件事的两面，不能分开归因。
- **逐粒子 roll 单变量实测（`?stretchRoll=1`，绕视线轴转长/短基向量、长度与锚点沿转后长轴）**：
  thr40 宽 247（超 Unity 的 184）、thr12 宽 347、`sum 3984→2703` 更暗、纵向越界到 y=699。
  ⇒ **否定**「Unity 对 stretch quad 施加 startRotation」，r236 的结论在语义上仍然成立（当时的炸是长轴一起转）。
  旋钮已删除，不留死旋钮（仓库里没有 `UBERFX_STRETCH_ROLL` 残留）。
- **Fresnel 判定为 no-op（不再挂账）**：`docs\uberfxsg.hlsl` L971-991 确实有 Fresnel 混合，但 idx6 真值
  `_FresnelColor=(1,1,1,1)/_Tint_Fresnel=0/_Invert_Fresnel=0/_FresnelPower=1/_FresnelScale=1`；
  目标色是**纯白** ⇒ 只可能提亮；而邻近相机的拉伸 quad 法线朝视点 ⇒ `Unity_FresnelEffect=pown(1-saturate(N·V),1)≈0`，
  Unity 实测也没有整体白化 ⇒ 该环节对 idx6 是恒等变换。**暂不实现**（等某个层出现非白 `_FresnelColor` 再回看）。
- **Unity 侧新探针（工具落地，流程未跑通）**：给 `Assets\Debug\UvProbe.shader` 加模式 12
  （`-vfxUvCh 12`）：按 `_ProbeST` 采样主贴图、RGB 直出，用来跟我方 `?dbgStage=3`（texelColor）逐像素比「采样窗口/带宽」。
  同时 `BatchRenderVFX.cs` 改成**逐渲染器独立材质**（共享 dbgMat 只会留下最后一张贴图）。
  坑：`-vfxSolo 1` 时输出目录里只有 `_composite`（且这次是空的），不带 solo 时多层材质混叠 ⇒ 模式 12 的取证流程还没跑通，
  下一轮先修「solo 输出为空 / 探针材质只落到目标层」再取真值。
- **无产品改动**：本轮只做否定性取证 + Unity 侧探针工具，`npx vue-tsc --noEmit` 0 错 / `node tools/qa-trace.mjs` 1905 行 diffs 0 / `npx vite build` ✓。

#### 10.r265 Unity 主贴图 texel 探针跑通 + 「ST 转置」假设被图否掉（无产品改动）

- **Unity 侧探针终于跑通**：`Assets\Debug\UvProbe.shader` 加模式 12（`-vfxUvCh 12`）：
  用材质自己的 `_MainTex_ST`（`_ProbeST`）采样主贴图、RGB 直出；`BatchRenderVFX.cs` 改成**逐渲染器独立材质**。
  两个坑记一下：① `-vfxSolo` 是**名字**、`-vfxSoloIndex` 才是下标（写成 `-vfxSolo 1` 会去渲系统 1）；
  ② 探针里模式判定必须放在 `if (_ProbeCh > 7.5)` / `> 3.5` 两条旧区间**之前**，否则 12 被吞掉。
- **真值（`.qa-p28\r265-uni-tex\idx06_Aura_Vertical_Back`）**：Unity 主贴图亮带核心只占 quad 宽 **≈0.37**
  （`_MainTex_ST=(1.7,0.83)` 直接作用在 Unity 自己的网格 uv0 上）；我方 `?dbgStage=3` 的 texel 亮带占 **≈0.75**，
  且我方亮带在多处饱和到 255 ⇒ Unity 宽度轴的有效窗 ≈1.7、我方 ≈0.83。
- **「把 ST 的 x/y 转置」单变量（Stretch 路径全局 define）**：
  idx6 thr12/40/80 宽 `164/117/88` → `196/182/173`（Unity `225/184/134`）⇒ **数值上宽度立刻对上**；
  但看图（`.qa-p28\r265-sbs.png` 第 3 格）是**两根并排柱子** —— v 窗口 1.7 > 1 且贴图 Repeat，亮带被复制成两份。
  ⇒ **假设不成立**（宽度对上是因为两份柱子把 bbox 撑开了），已全部回退，代码里只留否定结论注释。
- **idx5 副作用（同批实测，用于判断是否误伤）**：thr12 宽 `96→158`（Unity 119）、面积 `0.0169→0.0236`（Unity 0.0203），
  也是「转置后过宽」⇒ 进一步印证转置不是 Unity 语义。
- **复合均值（全层 t=0.4，1024）**：转置态 `(9.24,8.16,21.76)` vs Unity `(9.51,8.60,22.00)`（差 <3%）——
  说明「均值」这种粗指标对 idx6 的宽度/亮度差几乎不敏感，别再拿它当判据。
- **下一轮的打点（结构性问题，不是参数问题）**：如果 Unity 网格的 uv.x 真对应「宽度」轴，
  正确做法是在**几何层转置 uv**（`PlaneGeometry` 的 uv.x/uv.y 互换），而不是转置 ST —— 这样 AO（`_AlphaOverride`，
  ST 为恒等）的渐变方向也会跟着转。**判别实验**：Unity `-vfxUvCh 2`（uv0.x）探针图里渐变是沿竖直还是沿水平；
  若沿水平 ⇒ uv.x=宽度 成立，要走几何转置；若沿竖直 ⇒ uv.x=长轴 成立，宽度差另有成因（回到亮度链）。
- **门禁**：vue-tsc 0 错 / qa-trace 1905 行 diffs 0 / vite build ✓（回退后重跑全绿）。

- **r265 addendum（同轮补测，判别实验已做完）**：Unity `-vfxUvCh 2`（uv0.x）探针（`.qa-p28\r265-uni-uvx`）显示
  竖列上 `255→11→15→34→38→74→81→114→124→154→168→190→213→238` 单调变化、横排恒为 114
  ⇒ **Unity 粒子网格的 uv.x = 长轴（竖直），与我方一致**；「转置」假设彻底作废（图与数值双重否定）。
  所以宽度差不能再往 uv 轴上找，改回**采样值本身**：我方 `?dbgStage=3` 的 texel 在亮带里**整段饱和 255**
  （而 `TX_Trail_01` 的 RGB 最大只有 250/255=0.98），且亮带占宽 0.75 vs Unity 0.37
  ⇒ 下一步该做的是「同一像素 texel 数值对照」（Unity 模式 12 的 B 通道 vs 我方 stage 3 的 R 通道），
  检查我方采样是不是被多乘了一次（离屏 sRGB 编码 / texel 值被抬到 1.0 以上）。

#### 10.r266 · 特效「不显示」= 导入机位失明（ARPG_Arcane_Cage）

- **现象**：切到 `arpg_arcane_cage` 后视口基本全黑（默认态截帧 `.qa-p28\r266-ui\arpg_arcane_cage_default.png` 纯黑）。
- **证据链**：
  1. `_probe266.mjs` 抓应用默认态：objects=107 / visible=99 / runtimes=107 / qsMissing=8 / canvas 490×732，
     **无异常，只有 `THREE.Clock deprecated` 警告** ⇒ 数据与渲染栈本身都跑起来了，不是加载失败。
  2. `_probe266b.mjs` 打印 `S.doc.camera`：`position (-309.72, 185.83, 980.79) / target (0,0,0) / fov 46`，距 target ≈1045。
  3. 引擎 `camera.far` 当时**硬编码 500** ⇒ 整个特效都在远裁面之外 ⇒ 全黑；只把 far 放开（r266 中间态）画面只剩“一个蓝点”。
  4. 该机位不是效果预览机位，而是 Unity demo 场景的现场相机（同批导出的 aura ≈11、stone_cage_aoe ≈28、crimson_cage ≈20）。
     Unity 侧用同一机位批渲（`.qa-p28\r266-uni-authored`）也是**纯黑**，换成 `0,4,12 / 0,1.5,0`（`.qa-p28\r266-uni-near`）
     才是完整的蓝紫爆裂 ⇒ 导出机位本身就是错的，不是我方渲染问题。
- **修复（两处，都是通用规则，无预设专属常数）**：
  1. `Engine.applyCamera`：`far = max(500, 4×机位距离)`、`near = max(0.05, 机位距离/2000)`，按机位距离自适应；
     机位距离 ≤125 的预设（含 aura）近远裁面与旧版完全一致。
  2. 新增 `Engine.frameEffect()`，在 `loadUnityPreset` 预热后调用：取 `tProbe = clamp(时长×0.15, 0.25, 0.8)` 渲一帧，
     `gl.readPixels` 2px 抽样统计「亮度 >12 的像素占比」；覆盖率 <6% 判为失明 → 沿原视线按 8× 逐级拉近（≤3 级），
     再按平方反比把覆盖率校到 ≈25%，只改写 `doc.camera.position`（target 保留导入值）；测完 `renderFrame(prevTime)`
     把时间轴还原成调用前状态。覆盖率 ≥6% 的机位一根手指都不动。
- **结果**：cage 默认态（t≈0.33）从纯黑变成完整画面（`.qa-p28\r266-fix4\arpg_arcane_cage_default.png`），
  自愈机位 `position (-4.84, 2.9, 15.32) / target (0,0,0) / dist 16.33`；与 Unity 同刻真值并排 `.qa-p28\r266-sbs.png`
  （同效果、同量级；我方整体略小略淡，属亮度/材质精度残差）。aura 机位逐字未变（`(-3.2822,1.9693,10.3935)`）⇒ 无回归。
- **顺手排除的两个「看起来像病灶」的量**：① `emptyTracks` 在 unity preset 里恒等于 objects（aura 11/11、cage 107/107）
  = 导入预设本来就没有关键帧轨道，不是 bug；② `qsMissing=8` 里 7 层是 Unity 侧 `rendererEnabled=false`
  （`BuildUp / Explosion / BuildUp_02 / Explosion_02 / Explosion_02_Runes / BuildUp_Final / Explosion_Final`，本就该不渲染）
  + 1 层 `Fuzz_Warp` 用的是非 UberFX 的 `Piloto Studio/Piloto Warp`，属未支持的材质族（另案，非「不显示」根因）。
- **门禁**：vue-tsc 0 错 / qa-trace 1905 行 diffs 0 / vite build ✓。

#### 10.r267 · 视角自适应按钮 + XYZ 轴指示器；cage 残差复核（同机位差 <5%）

- **新增产品功能**：
  1. `Engine.autoFitView()`（工具栏「⤢ 自适应」按钮 / `F` 键 / `A.autoFitView()`）：
     读回当前帧亮像素的覆盖率与 NDC 包围盒，按**竖直包围盒**（目标 86% 画幅高）两轮校距离、
     按包围盒中心平移 target，视线方向保持用户当前朝向；当前帧没内容时退回起爆探针时刻；
     机位改写走撤销栈（`pushState` 前把旧机位压栈）。
     为什么不按面积/宽度拟合：cage 有一层贴地蓝雾，面积法会「越拉越近直到雾填满画幅」，
     宽度法会「越退越远」两头发散 —— 都实测过（`.qa-p28\r267-ui`、`r267-ui2`）。
  2. 视口右上角 **XYZ 轴指示器**：把世界三轴投到相机基向量，
     投影长度随视线夹角变化，端点大小/亮度按「朝向观察者」加权；X 红 / Y 绿 / Z 蓝。
     数据源是 `engine.camera.matrixWorld`，四元数变化才重算（不空转）。
  3. `frameEffect`（导入自愈）覆盖率目标由 25% 调到 **40%**（内容占画幅约四成的成片观感）。
- **cage 残差复核（同机位同刻，逐项推翻上轮「略小略淡」的判断）**：
  我方 `_shot.mjs` 强制 `cam 0,4,12 / target 0,1.5,0 / fov46`、`t=0.33` 出帧，与 Unity 同参数真值比：
  `cover 0.5549 vs 0.5592`、`meanLum 60.78 vs 57.86`、`meanMax 101.18 vs 102.31`、bbox 宽同 1022
  ⇒ 覆盖率/亮度/尺寸三项差均 <5%，r266 并排里「我方略小略淡」是**机位不同**（dist 16.3 vs 12）造成的观感差，
  不是渲染偏差。脚本 `.qa-p28\_cmp267.py`，帧 `.qa-p28\r267-cam12`、`r266-uni-033`。
- **`Fuzz_Warp`（`Piloto Studio/Piloto Warp`）**：该层是**折射/扭曲**材质，靠抓屏改背景；
  空黑背景下其贡献≈0（cage 合成差 <5% 已含这一层），因此不做「拿 alpha 贴图假装画东西」的伪实现，
  记为未支持材质族，等有抓屏能力再上。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。


#### 10.r268 · 修「自适应」误报「当前时刻看不到内容」；取样改成「整段时长 × 视线」扫描

- **现象**：点「⤢ 自适应」弹「当前时刻看不到内容，无法自适应」，机位不动。
- **根因（三条，均实测）**：
  1. `autoFitView` 只量**当前这一帧**，当前帧空时只补量一个固定探针时刻 `tProbe=clamp(dur×0.15,0.25,0.8)`。
     内容出现窗口靠后的预设照样是 0 ⇒ 误判「没内容」。实测：`arpg_arcane_embers`（时长 5.01s，亮点在 **t≈4.17s**）
     在 t=0 与 tProbe 覆盖率 `0 / 0.001`，旧逻辑必然报错；`slash_c_shape_light`（内容在 **t≈1.67s**）同样。
  2. 相机被环绕到背面/侧面，或内容稀薄到画面里不足一个像素（`embers` 全帧 ~10 个亮点、`scythe_slash`/`waterhit_big` 同量级）时，
     任何时刻都读出 0。
  3. `frameEffect`（导入自愈）失败时**把相机留在探针位置**（最后一级 8× 拉近后的 dist≈0.47），
     doc 里的机位没变 ⇒ 视口荒无人烟，紧接着点「自适应」当然读到 0。
     `applyCamera` 又被 `lastCameraKey` 判成「没变化」跳过，机位不会自动回位。
- **修法**：
  1. 新增 `findContent(dist, at, dirs, times)`：在「时刻 × 方向」网格上找覆盖率最高的一帧（够 12% 提前收手），
     `autoFitView` 与 `frameEffect` 共用。取样时刻 = 当前时刻 + 整段时长均匀 5 点。
  2. 方向策略：**先只看用户当前朝向**，逐帧全空才换两条备选视线（标准斜俯 / 侧斜）。
     （一开始写成「谁高听谁」，结果 mug 里 authored 的侧视机位被换成正面：远处 1000 单位时备选方向也会读到噪声像素。）
  3. 稀薄内容按 `frameEffect` 同款 **8× 逐级拉近**（最多 3 级，每级只抽 3 个时刻控帧数）；
     拉近后仍读不到像素（`embers` / `scythe_slash` / `waterhit_big`）时退回**几何包围盒兜底**
     （`worldContentBox()` = 可见 runtime 组的 `Box3`），按半径框机位 ⇒ 按钮永远给出可看内容的机位。
  4. 拟合包围盒改用 **亮核（th=64）**：低阈值（12）会把贴地薄雾/暗罩算进去，cage 的低阈值包围盒高度 1.6 已出画，
     按它拟合会把机位退到 dist 29（实测 `.qa-p28268-ui`）。
  5. 两个入口在量测结束后都 `lastCameraKey=''` + `applyCamera(true)`，机位不会停留在探针位置。
  6. 失败提示改文案：「整段时长里都没有可见像素（对象可能被隐藏），无法自适应」—— 与真实条件对齐。
- **验证**：
  - `_probe268b`：embers `t=0 空帧` ✅ 自适应成功；`相机在背面` 走几何兜底 ✅ 成功；`全部隐藏` 仍返回 false（文案正确）。
  - `_probe268c` 批量体检 24 个预设（`r268-scan/probe.json`）：旧逻辑误报 2 例（embers / slash_c_shape_light）**现已全部成功**；
    3 例逐帧近零（embers / scythe_slash / waterhit_big）由几何兜底覆盖。
  - `_probe268k` 三条入口：新建（地面模型）32ms ✅；embers 592ms ✅；slash_c_shape_light 374ms ✅；
    scythe_slash 722ms ✅；waterhit_big 230ms ✅。
  - 回归：cage 默认机位仍是侧视（`frameEffect` 逐级拉近只沿当前视线），自适应后 dist ≈18~22、cover 0.18~0.38；
    aura 机位方向不变（dist 9.7、cover 0.15~0.24，UI 里内容充满画幅）。
- **门禁**：vue-tsc 0 / qa-trace diffs 0 / vite build ✓。

#### 10.r269 · Unity 属性页把 Stretch 读成 billboard

- **现象**：Unity 属性页「渲染模式」对 2826 个拉伸层（api `render.mode = 1` / `renderModeName = "Stretch"`）显示 `billboard`，「Unity 渲染模式」显示裸数字 `1`，看不出这是 StretchedBillboard；下游任何读 `render.mode` 的代码也把它当普通贴片。
- **根因**：`unityDocFromApi.ts` 的 `RENDER_MODE` 表把 `1` 和 `0` 一起压成 `'billboard'`，真实语义只靠 `render.unityMode`（原始数字）+ `size3D` 在 `quarksBridge.renderModeOf()` 里兜；`render.mode` 字符串本身是错的。
- **修法**：`1 → 'stretch'`；`renderModeOf()` 先认字符串（`mode === 'stretch' && size3D`）；`types.ts` 的 `render.mode` 联合类型加 `'stretch'`；属性面板两个模式行改为中文（`拉伸贴片（沿长度轴）` / `拉伸贴片 StretchedBillboard`，其余枚举同名），渲染模式下拉补「拉伸贴片」一项。
- **为什么不顺手改路由**：全库 1556 个 `size3D=false` 的 Stretch 层（多为 velocity=0 的圆形 flare）走 StretchedBillBoard 时，单层画面亮度统计漂 ~2%（`1_character_speed_buff` idx2 实测；该层本身 run-to-run 有随机，差值在噪声内），且手上没有这层的 Unity 真值 ⇒ 不做无真值的改动，`mode` 字符串只承担面板/导出语义。
- **排除的假设**：converter 漏 `startSizeX`。审计 `public/unity-presets/unity-api` 全部 17728 个 system（其中 3036 个 `size3D`）：`size` 与 `sizeX` 的 max 差异为 **0** —— X 轴没有丢值，idx6 宽度残差不是「丢 sizeX」。
- **验证**：`?` 无。像素 A/B（同机位 `0,4,12 / 0,1.5,0 / fov46`、1024、t 固定、`_shot.mjs`）：`arpg_arcane_aura` idx6 `diff=0`、`arpg_arcane_cage` t=0.4/1.1 `diff=0`、`holy_trail` t=1.2 `diff=0`；UI 实测属性页文案为「拉伸贴片（沿长度轴）」+「拉伸贴片 StretchedBillboard」。门禁：`vue-tsc` 0 错、`qa-trace` rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0、`vite build` js 1,553.19 kB / gzip 438.35 kB。

#### 10.r270 · idx6 宽度残差归因：先量清楚「几何 vs 亮度剖面」（本轮无产品改动）

- **做法**：同一机位（`0,4,12 / 0,1.5,0 / fov46`、1024、t=0.4）对 Unity 真值与 frame 做 **阈值扫描**（`th = 8/12/24/48/64/96/128`），量每个阈值下的 bbox 宽高与覆盖率，用来区分「几何更小」和「alpha/亮度更弱」。
- **读数**：高度几乎完全一致（th=8 → 269 vs 271，th=128 → 231 vs 246）；**宽度**在低阈值只差 11%（202 vs 228），阈值越高差得越多（th=64 → 101 vs 143，th=128 → 79 vs 115）。⇒ 残差主要是**单粒子宽度方向的亮度剖面偏窄**（亮核窄、翼部接近），不是整体几何缩水。
- **归因链（本轮新证）**：
  1. `[RTQ] quadEdge` 的分量顺序是 **(长度, 宽度)**，不是 (宽, 高)：Unity idx6 `quadEdge=(2.642, 2.048)`，而 `lossyScale=2.4`、`sizeX=0.8~1`、`sizeY=1~1.5` ⇒ 2.642/2.4=1.10（长度轴 sizeY 抽样）、2.048/2.4=0.853（宽度轴 sizeX 抽样），与屏幕 253×205 的长宽比 1.23 自洽。r80 的「quad = sizeY×lengthScale × sizeX」结论与此一致，只是当时没把分量顺序写死。
  2. Runes（Billboard）交叉校准同一个口径：`quadEdge=0.195` ↔ 屏幕 19.6 px ↔ 100 px/unit，验证了 quadEdge 确实是世界尺寸。
  3. `sizeX ≡ size`（17728 个 system 审计，差 0），起点尺寸没有丢轴。
- **否掉的假设**：`sizeCurve`（fx 属性页那条曲线）是渲染输入。把 `sizeOL` 回填成 `sizeCurve` 后画面 **逐像素 diff=0**（aura idx6 同机位），因为贴片的实际渲染走 quarks 路径：起始尺寸只吃 `size/sizeX/sizeY` 的 TwoConstants 随机、生命内倍率吃 `sizeOL` 行为。改动已回退，只在代码里留了注记（`unityDocFromApi.ts` `sizeOLAxes` 段后）。
- **曾误判并已纠正**：拿我方 SpriteBatch 的 `iSize` 单实例读数（0.47~0.62）与 Unity 单 quad 尺寸对比得出「我方单粒子小 3.7×」——该批属性来自 CPU 路径（`particles.ts`），且单实例是随机抽样，不能当均值；真正的渲染路径是 quarks，逐像素 A/B 才是判定口径。
- **下一轮入口**：宽度方向的亮度剖面 —— 优先查主贴图在宽度轴的采样（`uUvScale/uUvOffset`、mip 选择、`_MainTex_ST`）与 `alphaOvST` 是否把 X 轴压窄；用 `_sweep270.py` 做同一阈值扫描验收。

### §10.r271 idx6 宽度残差的系统性量测（5 时刻 × 同机位）

口径：`ARPG_Arcane_Aura` solo idx6，同机位 `0,4,12 / 0,1.5,0 / fov46`、1024、seed 20261210；
Unity 侧一次批渲出 5 个绝对时刻（`-vfxTimes "0.2,0.4,0.6,0.8,1.0"`，落 `times.json`）。

| t | Unity w×h | 半宽 | 我方 w×h | 半宽 | w 比 | 半宽比 | 能量比 |
|---|---|---|---|---|---|---|---|
| 0.2 | 226×260 | 82 | 169×258 | 48 | 0.75 | 0.59 | 0.61 |
| 0.4 | 222×270 | 80 | 164×267 | 47 | 0.74 | 0.59 | 0.62 |
| 0.6 | 220×273 | 78 | 161×270 | 48 | 0.73 | 0.62 | 0.62 |
| 0.8 | 216×276 | 76 | 160×274 | 46 | 0.74 | 0.61 | 0.61 |
| 1.0 | 214×281 | 74 | 157×279 | 44 | 0.73 | 0.59 | 0.61 |

结论：**这不是相位噪声，而是系统性偏差**——五个时刻宽度比 0.73~0.75、半宽比 0.59~0.62、
能量比 0.61~0.62 全部稳定；高度比 0.99 稳定对齐。也就是「长度轴对、宽度轴窄且偏暗」。

两项否定（本轮实测）：
1. `_MainTex_ST` 确实被接进渲染（真值 `st=(1.7,0.83)`）。用「销毁 quarks 系统 + 重建」把
   `render.uvScale` 改成 `[3,3]` 后画面出现三道竖带（bbox 191、剖面三峰）⇒ ST 通路是活的；
   改成 `[1,1]` 反而更窄（bbox 132、能量 0.50×）。所以**当前 (1.7,0.83) 已是这三种里最接近 Unity 的**，
   ST 不是宽度偏窄的主因。
2. 关掉 `_AlphaOverride` 遮罩（`?noAlphaOv=1`）只把能量 +10%（3181760 → 3501332），
   **半宽与 bbox 宽度一动不动**（48 vs 47、164 vs 164）⇒ 遮罩也不是宽度限制来源。

方法学修正（重要）：对 `S.doc.objects[i]` 的字段改写**必须同时销毁该层 quarks 系统并重建**
（`e.quarks.deleteSystem(r.qs); r.qs=null; e.sync()`），否则 `sync()` 只更新引用、纹理/尺寸已经烘焙进
材质与 buffer，读数会完全不变。r270 那次「`sizeOL` 回填 `sizeCurve` 后 diff=0」正是踩了这个坑，
**该结论不成立**（未证明 `sizeCurve` 不影响渲染，只是没生效）。

下一步入口（按可信度排序）：
- 宽度轴可见范围只占 quad 的 ~70%（我方 bbox 1.64 世界 vs 尺寸区间下界 1.92 世界），而 Unity 可见范围
  几乎铺满 quad（222 px vs quad 205 px + 粒子横向散开）。说明差异在「quad 内 alpha/RGB 的横向落点」，
  不是 quad 几何；优先查 `_MainTex` 的 uv1 偏移（`_USEUVOFFSET`）与 `_DetailNoise` 的横向乘性，
  再查 `c_AlphaOverrideChannel=(5,…)` 的通道码 5 映射。
- 长度轴已对齐，任何「整体缩放」类改动（scale/lossyScale/SPRITE_SIZE_CAL）都会立刻破坏高度对齐，不要动。

### 10.r272 idx6 宽度：逐粒子直读 + 颜色掩码单变量（无渲染改动）

- **逐粒子直读对上了 Unity `[RTP]`**：`_probe272p.mjs` 读 `rt.qs.particles` 得 5 粒 `pos=(0,-0.022,0)`、
  `size.x=0.856/0.916/0.911…`、`size.y=1.075/1.056/1.17`、`vel=(0,-0.017,0)`，与 Unity
  `pos=(0,-0.022,0)`、`size=0.816~0.96`、`s3=(…,1.169,1)` 同一量级 ⇒ **几何/尺寸两侧对齐**。
  唯一差异：我方 `rot=null`，Unity 每粒 `rot3 z=10.4°~358.94°`（但 `[RTQ]` 单 quad 四角是轴对齐矩形
  ⇒ Unity 的 z 旋转并没有转 quad，暂不作为成因）。
- **`?noColorMask=1` 是把宽度打开的唯一开关**：横向 bbox 172→210（Unity 221 / 比 0.95），剖面从
  窄钟形（100→46→31→22）变成宽平（99→96→93→88→81）；代价是能量 3.45M→16.1M（Unity 5.55M）。
  ⇒ 横向"窄"来源是 `diffuseColor *= texel.rgb`（主贴图 RGB 钟形），不是 quad 几何、不是 AO 遮罩。
- **宽/高口径（bg 中位数扣除后）**：我方 x 跨度 172 px、y 269 px；Unity x 221 px、y 271 px；
  内容/quad 占比 我方 0.80、Unity 0.98；能量比 1.61（Unity 高）。
- **`?noAlphaOv` 已不存在**：`src/vendor/quarks` 无该字符串，r271 记录的那次 +10% 属 run-to-run 噪声，
  **不要再引用为 AO 遮罩结论**。
- **STRETCH 批次材质确实是 UberFX 全链**：读 `_renderer.systemToBatchIndex.get(qs)` → batch 7 的
  `material.defines` 含 `UBERFX, UBERFX_MAINUV, UBERFX_CHANNEL, UBERFX_ALPHAMAP, UBERFX_DISTORT,
  UBERFX_DISSOLVE, UBERFX_DETAIL, UBERFX_VO, ZERO_SPEED_STRETCH`，`renderMode=1` ⇒ `_MainTex_ST=(1.7,0.83)`
  的变换链有编译进去；`?uvOffsetU=0.5` 能改剖面 ⇒ `tile_fragment` 确为在用片元。
- **未解**：从 JS 侧读不到 `uMainST` 的实际值（`material.uniforms` 在该 batch 上读空，疑似读的是
  settings 副本而非 program 侧），所以「1.7 是否真的进 program」仍要换口径验证。
- **仍然否掉（本轮新增）**：sampler wrap 强制 Repeat/Clamp（对可见帧逐像素 diff=0）；运行时把
  `uMainST` 改 (1,1)（同样 diff=0）；`?aoZoom=0.74`（宽度 164→164，只改纵向）。
- **下一入口**：用 `renderer.properties`/`program.getUniforms()` 直读 `uMainST` 与 `mapUv` 的实际取值，
  再按「quad 内 alpha 落点」拆 `_DetailMultiplyChannel=0.15` 与 `c_AlphaOverrideChannel=(5,0,0,0)`。

### 10.r273 主贴图采样器 wrap：我方 ClampToEdge vs Unity repeat（新证）

- 直读 idx6 系统自带材质 `rt.qs.rendererSettings.material.map`：
  `wrap=(1000,1000) ClampToEdge`、`repeat=[1.7,0.83]`、`image=512×512`。
  而 `public/unity-presets/textures-index.json` 的 `TX_Trail_01` 条目是
  `wrap/wrapU/wrapV = "repeat"`，Unity 侧 `.tga.meta` 也是 `wrapU:0 / wrapV:0`（0=Repeat）
  ⇒ **我方把 Unity 的 Repeat 贴图当 Clamp 采**，而同一材质又在 `_MainTex_ST=(1.7,0.83)` 下
  把 uv 乘到 0..1.7 ⇒ 越界部分被夹成右边缘一行 texel，横向内容被压窄、右侧拖丝。
- 单变量 A/B（同一帧、seeded、仅就地把 `map.wrapS/T` 改 1001 Repeat，其它不动）：
  x 跨度 172→142 px（阈值口径），剖面由「窄钟形（100→46→31→22）」变成
  「宽平但右偏（100→95→88→73→63→54→41→27）」；看图是**实心柱**（Repeat 把钟形平铺后叠满），
  与 Unity 的「宽而带横向噪纹的软柱」仍不同 ⇒ wrap 只解开一部分，不是全部。
- 三格对照图 `.qa-p28\r273-panels.png`（Unity t=0.4 / 我方 clamp / 我方 wrap=Repeat）。
- **结论修正**：`tex.repeat` 在 Stretch 路径上是**死参数**（把 repeat 从 1.7 改成 1、其它不变，
  逐列剖面完全一致）⇒ ST 只由着色器侧 `uMainST` 生效；`tex.repeat` 的双重施加不存在的，
  之前担心的「双 ST」不成立。
- **下一入口**：修 `unityDocFromApi.ts` / `textures.ts` 的主贴图 wrap 来源，让 preset 贴图按
  `textures-index.json` 的 `wrapU/wrapV` 落地（现在运行时是 Clamp，索引是 repeat），
  再复测；之后才谈「quad 内 alpha 落点」（`_DetailMultiplyChannel=0.15` +
  `c_AlphaOverrideChannel=(5,0,0,0)`）。

### r274（2026-12-12）wrap 常量读反的纠正 + ST 生效复证（无产品改动）
- **r273 结论反转（重要）**：`three` 的常量是 `RepeatWrapping=1000`、`ClampToEdgeWrapping=1001`，
  r273 把 1000 当成 Clamp，整条推断（「我方把 Repeat 当 Clamp 采」）是错的。
  `node -e "require('three').RepeatWrapping"` 与运行时 `[TEXW]` 双证：
  - `public/unity-presets/textures/TX_Trail_01.png` 的 doc 资产
    `{ clamp:false, clampU:false, clampV:false, mip:1, fm:1, srgb:true }`；
  - `getTexture()` 走 `textures.ts:1158-1161`，`clampU/clampV` 均为 false ⇒ `wrapS=wrapT=1000`；
  - 运行时 `material.map.wrap=(1000,1000)` ⇒ **我方采样器本来就是 Repeat，与 Unity `.tga.meta wrapU:0/wrapV:0` 一致**。
  ⇒ 主贴图 wrap 口径**没有缺陷**，r273 的「下一入口」作废，不必改 `unityDocFromApi.ts` / `textures.ts`。
- **r273 那张 A/B 的真实含义**：所谓「wrap=Repeat」的一栏实际写的是 1001 = **Clamp**。
  真值倒过来：基线（Repeat）x 跨度 172、剖面窄钟形；Clamp 态 142、剖面宽平右偏、整柱实心
  ⇒ Clamp 才是更窄更实的那一支，与 Unity 的宽软柱差得更远。`r273-panels.png` 的中/右格标签需按此理解。
- **ST 仍生效（二次复证）**：doc 改 `uvScale=[1,1]` 重建后 bbox 132×、基线 172×（r271 数据）
  ⇒ `UBERFX_MAINUV + uMainST=(1.7,0.83)` 确实在乘 uv；`[3,3]` 出三峰亦为证。
  故 idx6 残差**不是** wrap、**不是** ST 未接通，仍在 quad 内 alpha/RGB 落点。
- **新线索（待验）**：`c_AlphaOverrideChannel=(5,0,0,0)` 在 Unity 是 `dot(texel.rgba, mask)` 的
  通道权重向量（5×R 饱和后近二值 ⇒ 横向平带）；我方 `uAlphaOv` 若被转成「只用 A」（gradient_004
  alpha mean 0.4）就会出横向前弱的钟形。下一个单变量：把 `uAlphaOv` 按原样 `(5,0,0,0)` 喂进去，
  看亮度剖面是否由钟形变平带（预期跨度 >200 px 且能量比向 1 收敛）。

### r275（2026-12-12）同一会话内四变体 A/B：AO 遮罩空转、ST 改不动包络（无产品改动）
- 新增 `_shot275.mjs`：单浏览器会话、seeded `Math.random`、固定机位（cam 0,4,12 / target 0,1.5,0 / fov46）、
  1024×1024、`readPixels` 逐行翻转导出（GL 原点左下，绕开 canvas 合成问题）；
  变体之间用「改 `S.doc.objects[6].render.*` → `e.quarks.deleteSystem` → `e.runtimes.delete` → `e.sync()`」重建。
- **变体读数**（`_ratio272.py`，同会话可比）：
  - base：x 283..552 **w=270**、y 369..636 h=268、能量 5,635,079、peak 68,863；
  - `uvScale=[1,1]`：w=271、能量 5,570,777（A/B=1.012）⇒ 与 base 同口径；
  - `uvScale=[3,3]`：w=272、能量 5,720,486（A/B=0.985），剖面只在 bin10-11 出现一处小尖峰 ⇒ **包络没变**；
  - `alphaTexId=null`（解绑 `_AlphaOverride`）：**逐像素与 base 完全一致**（w=270、能量 5,637,397、peak 68,892）。
- **结论 1（硬事实）**：`_AlphaOverride` 遮罩在本层**完全不参与** alpha——解绑后图像零变化。
  与 `uf.alphaOv=[5,0,0,0]` + `alphaOvST=[1,1]` 有关：`saturate(5×R)` 在 gradient_004 上基本恒为 1，
  等于空转。所以「横向窄」的成因**不是** AO 遮罩，r273 末尾把 AO 列为入口可以删掉。
- **结论 2**：`uvScale` 改到 `[3,3]`、`uMainST` 已确认带到新系统（`uf.mainST=[3,3]`、`[1,1]` 两次复查成立），
  但横向包络宽度 270→272 基本不变 ⇒ **ST 不是横向包络的来源**。此前的「[3,3] 出三峰」不能再当 ST 生效的证据。
- **结论 3（几何自证）**：Unity `[RTQ] quadEdge=(2.642, 2.048)`，宽 2.048；我方 `size.x≈0.85` ×
  `group.scale 2.4 = 2.04` ⇒ **quad 世界宽度两边一致**，残差发生在 quad 内，不是 quad 尺寸。
- 变体帧：`.qa-p28\r275-variants\r275-{base,st1,st3,noao}.png`。
- **下一入口（收窄到一条）**：既然 AO 空转、ST 不改包络，剩下的只能是「quad 内 RGB 亮度沿 x 的落点」。
  下一步做「着色器把 `texelColor.rgb` 直接输出（不过通道/细节链）」的单变量帧，与 Unity 同机位真值比
  横向剖面：若我方仍窄 ⇒ 采样 uv 的 x 映射本身不对；若变宽 ⇒ 是 `chRGB` 之后某条链（detail 0.15 或 gamma）在吃宽度。

### r276（2026-12-12）纯诊断开关 `?dbgTexRgb=1`：贴图铺满 quad，收窄发生在采样之后
- 新增纯诊断（默认 0，行为逐位不变）：`uDbgTexRgb` 常声明 uniform + `tile_fragment.glsl.ts:369-373`
  `if (uDbgTexRgb>0.5) { diffuseColor.rgb = texelColor.rgb*0.35; diffuseColor.a = 1.0; }`，
  装配点在 `SpriteBatch.ts:400` 与 `uberfxMaterial.ts:113`（两处同构，缺省 0 ⇒ 不生效）。
- **读数（同会话、同机位、seeded）**：
  - base：x 283..552 **w=270**，横向剖面 32 段两端归零（0,0,2,3 … 100 … 2,1,0,0）；
  - `?dbgTexRgb=1`：x 282..553 w=272，但剖面**32 段全非零**（5,9,14,19 … 96,100,97,83 … 16,10,7,1），
    右肩明显更长 ⇒ **主贴图采样确实铺满整个 quad**，横向包络的收窄不发生在 uv 映射上。
- **顺手否掉一条旧猜想**：`tile_fragment` 的「贴边淡出」`smoothstep(0, 0.11, min(edgeX,edgeY))`
  在本层**根本没编译进去** —— `uberfxMaterial.ts:197` 在 `gammaSpace` 时注入 `UBERFX_NO_FEATHER`，
  而本层 `uf.gammaSpace=true`。做了 `?feather=` 覆盖带宽的单变量，画面**逐像素不变**（能量、peak 全等），
  正好反证这条不在链上。该开关已整体回退，代码里只留注释记录。
- 回归：默认帧与 r275-base `diff_px=0 / max=0`（新开关未改任何默认行为）。
- **结论**：残差在「采样之后的乘法链」——`diffuseColor.rgb *= chRGB` 之后那些逐项乘子把亮度沿 x 压到
  base 的钟形，而 Unity 的肩部保留更多能量。下一入口：按 `?dbgTexRgb` 的同一把尺子，逐条裁掉
  `chRGB`→`vCustom1.x+1`→gamma 三段，找出是哪一段把肩部吃掉。

### §10.r280 跨特效切换 + 视角自适应的三处硬故障（paladin_empower 实测）

上一轮用户要求「不要死磕一个特效，切换到其他 Unity 特效继续」。本轮先做**跨组抽样扫描**（19 个 group × 3 = 57 个 preset，`.qa-p28\_sweep279b.mjs` + `_sweep279c.py`），
每帧按「4 个时刻取覆盖率最大帧」量测（原先只测 0.4×duration，会把已经结束的尾声帧误判成全黑）。

扫描结论（57 个样本）：
- **2 个全黑**：`arpg_paladin_empower`、`arpg_poison_arrow_projectile`（cover=0，max=5）；
- **9 个「DIM」**：cover 0.02~0.19 但亮核（>64）几乎为 0，整体压在暗雾里（`blood_crystal_clusters`、`arpg_blood_circleofconviction`、`demonic_orb`、`blood_cross_explosions`、`blood_falling_orb`、`shield_buff`、`multi_vertical_strikes` …）；
- 其余分布正常，无过曝/死白（hotC 全为 0）。

`arpg_paladin_empower` 用团结批渲取真值（`.qa-p28\_uni280a.cmd` → `r280-uni-emp\`，5 个时刻）：Unity 在 t=0.3 是一块 **直径约 7 单位的地面光环 + 烟**（cover 0.204、core 0.134、p99 211），t=1.0 之后已空。
我方同机位同刻只有一颗 **约 1 单位的亮球**（cover 0.982 全是暗雾、core 0.047），并排见 `.qa-p28\r280-sbs-paladin.png`。

顺着这条线实测出三处**通用**故障（不是这一个特效的个例）：

1. **视角自适应在「爆发只在开头」的特效上必然读到空帧**。`sampleTimes()` 原来固定取 duration 的 1/6…5/6；paladin 时长 5.51s、可见窗口只有 0.3~0.7s ⇒ 所有取样点都空。
   修法：改成偏前密偏后疏的 9 个分位点（0.03/0.07/0.12/0.18/0.26/0.36/0.5/0.68/0.86）。
2. **拉近阶梯没有下限，会把相机缩进内容里**。paladin 从 35 单位一路 8× 拉到 **0.4 单位**，相机落在粒子内部 ⇒ `autoFitView` 返回 true 而画面全黑（也就是 r267 那个「看不到内容」的复发形态）。
   修法：`minDist = max(0.4, 初始距离 × 0.02)`。
3. **拟合结果没有自检**。修法：拟合完按 doc 机位渲一帧读回可见像素，覆盖率必须 ≥ `max(0.0015, 原机位覆盖率×0.6)`（相对判据，稀疏特效不会被绝对阈值判死）；不过关就退回几何包围盒再验，仍不过关则**还原原机位**并返回 false——绝不把视口留在空机位上。`frameEffect()` 同样加这道自检。
   自检的时刻也要补：首帧空时再试 0.06/0.2/0.5/0.86 四个时刻取最大（`arpg_arcane_embers` 的亮点在 t≈4.2s）。

回归（`.qa-p28\_probe280.mjs`）：
- `arpg_arcane_cage`：fit=true，机位 (−7.93,5.12,22.45)，覆盖率 0.13~0.17，侧视保留；
- `arpg_arcane_aura`：fit=true，机位 (−3.35,3.29,10.73)，覆盖率 0.06~0.09；
- `arpg_arcane_embers`：fit=true，机位 (1.93→4.23)，与 r268 的 3.56 同量级（绝对阈值版会把它误判成「看不见」）；
- `arpg_poison_arrow_projectile`：fit=false，机位保持导出值（122 单位），不再出现「自适应后贴脸全黑」。

paladin 剩下的**内容差异**（本轮只定位未修，记成下一轮入口）：
- Mesh 层（`Shockwave_Distorted` / `Radial_Noise_Big×2` / `Shockwave`，guid 83eaf810… = `UV_Distorted_PolarCords`，nativeSpan=[200, 0.0001, 200]）单层 solo 渲出来是**一整块竖直白墙**（`.qa-p28\r281-solo2\02_Shockwave_Distorted.png`），而 Unity 同层是躺在地面的环——`alignMeshAxis` 依据 `render.meshBounds size=[2,2,0]`（薄轴 Z）把它旋成了 XY 竖直面，但实际画面证明这层的正确姿态是**平铺 XZ**；
- 归一化后的几何 bbox 是 ±1（跨度 2），而 Unity 的地面环直径≈7 ↔ `Radial_Noise_Big` 的 size 6.27 ⇒ Unity 的语义是「span=1 的网格 × size」，我方相当于放大了 2 倍；
- 逐层 solo（同机位 t=0.3）：`Ground` 0.123 / `Flare` 0.120 / `Stardust` 0.045 / `Clair_Smoke` 0.030 / `Shockwave` 0.043，而 `Shockwave_Distorted` 0.0027、`Radial_Noise_Big` 0.0157、`Radial_Noise_Big_02` 0.000 —— 地面环这条链几乎没贡献。
