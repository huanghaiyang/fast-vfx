# 管线换源：api raw dump → 运行时 doc 内存转换器（第二十六轮起稿）

> 状态：转换器与加载链路已落地；确定性 / 类型 / build / seed 幂等验收通过。
> 字段级 diff 表（新转换 doc ↔ 旧 effects vfx 逐层逐字段）留待下一轮补。
> 本轮**未触碰** `src/core/textures.ts`（另一进程 WIP：内存灰度 alpha 派生）、`engine.ts`、`main.ts`、QA 脚本、`src/components/**`；未改 `effects/*.vfx.json` 与 `unity-api/*.json` 任何字节。

## 1. 背景与目标

旧链路：离线 `tools/unity-apply-api.mjs` 预生成 `effects/<slug>.vfx.json`，运行时直接 fetch 静态 doc。
该离线转换器沉淀了若干已知偏差（默认贴图回退白面片、burstCount 30→1、shape radius / startSpeed 旧兜底、gradient/colorLife 重映射、meshScale×2 烘进 sizeBase）。

本轮换源：

- 新增 `src/core/unityDocFromApi.ts`：**纯函数**，api raw dump 在浏览器内存内一次性翻译成运行时 `EffectDoc`，无补丁式修饰、无离线中间产物。
- 加载链路 `src/core/unityLibrary.ts` / `src/core/store.ts`：默认路径改读 `unity-api/<slug>.json` + 内存转换；**默认路径绝不 fetch `effects/`**。
- `?legacyEffects=1` 仅作同帧像素对照诊断保留（默认关），该参数下仍读旧 `effects/*.vfx.json`。

## 2. 转换器输入 / 输出契约

### 2.1 输入

`public/unity-presets/unity-api/<slug>.json` 原始 dump：

```
{ prefab, id, systems: [ { system 富字段 } ] }
```

每个 system 含：`modules / moduleEnabled / gravityCurve / startSpeed / startRotation* / startColor / colorOL / sizeOL / rotOL / velocityOL / forceOL / limitVelocityOL / trails / textureSheetAnimation / rotationBySpeed / sizeBySpeed / colorBySpeed / noise / rate / rateMultiplier / rateOverTime / rateOverDistance / bursts / shape / render / mats / size / sizeX/Y/Z / lifetime / delay / looping / maxParticles / simSpace / worldPos / localPos / localRot / lossyScale …`

辅助索引（运行时懒加载，不参与转换随机性）：

- `meshesIndex`（`meshes/index.json`，`byGuid[guid] = [{name, file}]`）
- `texturesIndex`（`textures-index.json`）
- `manifest`（`manifest.json` `effects[]`，权威 id/name/duration/file）

### 2.2 签名

```ts
apiRawToRuntimeDoc(api: ApiRawDoc, indexes?: {
  meshesIndex?; texturesIndex?; manifest?
}): EffectDoc
```

### 2.3 输出结构

与现有运行时 schema 完全兼容：顶层 `version / name / duration / loop / bg / grid / bloom / camera / objects[] / tracks[] / textures[] / modelAssets[]`；每个 `objects[]` 含 `id/kind/name/visible/transform/emission/motion/sizeBase/sizeMin/size/size3D/simSpace/startColor/colorLife/gradient/brightness/sizeOL/overLife/velocityOL/forceOL/limitVelocityOL/noise/trails/mat/render/bursts/shapeTypeName/shapeEnum/offReason/unityWorldPos/modules/tracks` 等。

### 2.4 纯函数契约（已离线校验）

- 无副作用、无写盘、无网络请求；不读 `effects/*.vfx.json` 作输入或兜底。
- 同一 api 输入两次调用，`JSON.stringify` 深度相等；无 `Date` / `Math.random` / 全局可变状态。
- 所有随机槽在运行时由分流 RNG 分配；转换器只做字段翻译，不取随机值。
- 确定性 id：FNV-1a（`goPath || name`）+ 同名出现次序消歧。

## 3. 已覆盖字段清单

### 3.1 身份 / 可见性 / 位姿

- `id`（FNV-1a + occurrence）、`kind=particles`、`name`、`visible`（`active && rendererEnabled`）、`offReason`（`renderer-off` / `gameobject-off`）。
- `transform.position`：`worldPos` 优先，缺省 `localPos`；`transform.rotation`：`localRot`；`transform.scale`：`lossyScale` 优先，缺省 `localScale`；`unityWorldPos` 留痕。

### 3.2 模块开关

- `modules`：api `modules` 为主，`moduleEnabled` 补缺键；消费侧按 `modules.<key>` 门控挂行为。

### 3.3 发射（emission）

- `lifetimeMin/Max`（MinMaxCurve 双值）、`duration`、`loop`（`looping`）、`rate`（`rateMultiplier`）、`maxCount/maxParticles`、`delay`（Start Delay）。
- `bursts[]`：`t / mode / countConstant / countMin / countMax / cycles`，按 api 真值区间与常数，**不做 1→30 重映射**；`burstCount` 取最大 `count.max` 四舍五入，`burstTime` 取首爆发 t。

### 3.4 形状（shape）

- 枚举映射（ParticleSystemShapeType 真值表，纠正旧表 4/12 误映射）：sphere / hemisphere / cone / box / circle / singleSidedEdge / ring / rectangle。
- `shapeTypeName`、`shapeEnum`、`radius`（直取 api 真值，缺省不编 0.1 兜底）、`surface`（壳层类型表）、`radiusThickness`、`coneAngle`（`shape.angle`）、`arc / spread`、`shapeScale / shapePosition / shapeRotation`、`length`、`arcMode`、`donutRadius`、`normalDirection`。

### 3.5 运动（motion）

- `speedMin/Max`（`speed ?? startSpeed`，MinMax 双值）、`gravity`、`simSpace`。

### 3.6 尺寸

- `sizeBase` / `sizeMin` / `size {mode, min, max}` / `size3D`；3D 时 `sizeY / sizeZ`。
- **size 直接来自 api `size`，不叠 legacy meshScale 倍率**（修掉旧版 meshScale×2 烘进 sizeBase 的问题）。

### 3.7 自转 / 起始颜色

- `startRotation`：弧度 → 角度，写 `spin.angleMin/angleMax`。
- `startColor`：`mode / min / max / grad`（MinMaxGradient 真值翻译，不做 YAML 重映射）。

### 3.8 生命周期曲线 / 颜色

- `colorOL` → `colorLife {c, a}`；Mesh 层 `gradient` 由 colorOL 色键 + alpha 键重建。
- `sizeOL {mode, mult, keys}`（keys `[t, v, inT, outT]`）；`rotOL` → `overLife.rot {mode, mult, keys}`（rad/s 单位留痕）。

### 3.9 外力 / 速度 / 阻尼

- `velocityOL`（x/y/z、orbitalX/Y/Z、orbitalOffsetX/Y/Z、radial、speedModifier 全通道对象直拷）。
- `forceOL`（x/y/z、space、randomized）；`limitVelocityOL`（limit/drag/limitX/Y/Z/dampen/separateAxes/两个 size·velocity 联动标量）。

### 3.10 Noise / Trails

- Noise：`enabled / strength / frequency / scroll / damping / octaves`。
- Trails：`enabled / mode / ratio / ribbonCount / minVertexDistance / textureMode / textureScale / worldSpace / dieWithParticles / sizeAffectsWidth / sizeAffectsLifetime / inheritParticleColor / attachRibbonsToTransform / generateLightingData`，并挂 4 条轨迹轨 key（lifetime / widthOverTrail / colorOverTrail / colorOverLifetime）。

### 3.11 渲染器 / 材质 / 贴图槽

- Render：`unityMode`、`mode`（billboard / horizontal / vertical / mesh）、`minParticleSize / maxParticleSize`、`pivot`、`align / alignName`、`sortingFudge`、`lengthScale`、`velocityScale`、`mesh / meshGuid / meshBounds`、`meshAsset`（按 guid 查网格索引 `.bin`）。
- Material：主贴图槽名/guid、DetailNoise 槽、DetailMask、主纹理/alpha 通道、ramp（White/Mid/Last）、useramp、alpha-clip、fresnel、softFade、blend（src/dst → additive/alpha）、pan、keyword、扭曲强度/通道/ST/offset、hdrWhite、AlphaOverride 槽名/guid/通道；`distortTexId / alphaTexId` 仅在可解析时绑定，**不回退白色兜底**。
- TAS（Texture Sheet Animation）→ flipbook `cols / rows / holdLast / fps / cycles`。

### 3.12 tracks 全量重建

- 移植 `tools/unity-tracks-build.mjs` 的 DESCRIPTORS 契约（约 90 条轨）：lifetime / startSize(X/Y/Z) / startRotation(X/Y/Z) / startColor / startSpeed / gravity / rate·rateMultiplier·rateOverTime·rateOverDistance / sizeOL 三轴 / colorOL / rotOL + rotationOL XYZ / velocityOL 全通道 / forceOL / limitVelocityOL 全量 / trails 4 轨 / noise 全量 / TAS 9 轨 / colorBySpeed / sizeBySpeed(+XYZ+range) / rotationBySpeed(+range)。
- 曲线轨：mode/multiplier/min/max/keys（Hermite t/v/inT/outT/inW/outW）；渐变轨：colorKeys/alphaKeys/mode/colorSpace；标量/区间数组轨原样留痕。缺失字段标 `source=export-missing` + 原因，不编系数。

## 4. slug 映射规则（manifest 权威）

`resolveApiFile(apiManifest, effectId)`：

1. api manifest `entries` key 与 effect id **完全相等** → 取 `canonical.file`；
2. 否则 api key 去序号前缀（`^\d+_`，如 `4_aoe_spear_sword_blue` → `aoe_spear_sword_blue`）后与 effect id 相等 → 取 `canonical.file`；
3. 解析不到返回 `null`，**不回退 effects 兜底**，不硬编码前缀猜测。

实测命中：

| effect id | api 文件 | 命中方式 |
|---|---|---|
| `aoe_spear_sword_blue` | `4_aoe_spear_sword_blue.json` | strip 序号前缀 |
| `character_speed_buff_loop` | `1_character_speed_buff_loop.json` | strip 序号前缀 |
| `holy_buff_crystals_aoe` | `holy_buff_crystals_aoe.json` | direct 命中（注意同名近似文件 `holy_buff_crystal.json` 不可混） |

## 5. spear（aoe_spear_sword_blue）验证结果

### 5.1 thingy 尺寸（首个验收点）

浏览器内新管线回读 `Lightning_Sword_thingy_dark_fres_alpha`：

- `sizeBase = 0.5`，`size = {mode:0, min:0, max:0.5}`；**不再出现 stale `sizeBase=3`**。
- `bursts = [{t:0, mode:0, countConstant:1, countMin:0, countMax:1, cycles:1}]`，`burstCount=1`；`speed [0,0]`；shape circle，radius 1。
- render：`mode=mesh`，mesh `SM_KingSwordMagic_ColorA`，guid `6397869b…`，`meshAsset=sm_kingswordmagic_colora_639786.bin`，`lengthScale=1.5`，`align=2`。
- 同层其余 16 实例 `sizeBase` 落在 0.5 / 0.51 / 0.6 / 1.4 系列（api 真值）。

### 5.2 thingy solo 8 帧（采样窗覆盖 delay 3.4 / life 3，即 [3.4, 6.4]）

采样时刻：3.587 / 3.962 / 4.338 / 4.713 / 5.088 / 5.463 / 5.838 / 6.213。

| 帧 | t | cover | maskMean | peak | bboxW | bboxH |
|---|---|---|---|---|---|---|
| 0 | 3.587 | 0.0015 | 0.0621 | 0.0850 | 0.777 | 0.319 |
| 1 | 3.962 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 2 | 4.338 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 3 | 4.713 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 4 | 5.088 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 5 | 5.463 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 6 | 5.838 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |
| 7 | 6.213 | 0.0059 | 0.0552 | 0.0850 | 0.599 | 0.564 |

- 指标口径：bbox/cover 按亮度阈值统计；thingy mesh 本体是暗色调剪影（低于亮度阈值），中段帧阈值读数为 0，但画面内网格剪影仍在（见帧图 `.vfx/tmp/r26-thingy/`）。
- **bbox 未达参考目标 0.054×0.027 ±0.02**：上表 bbox 聚合了场景内 16 个散布实例，且我方相机取景与 Unity 方形参考渲染口径不同；单粒子 bbox 未隔离测量。该项留待 Unity 参考帧同机位复核，不属于转换器 size 映射问题（sizeBase 已确认来自 api 真值 0.5）。

### 5.3 全幅 8 帧（cam46 口径，1024²）

新管线（默认 api 源）：

| 帧 | meanLum | bright60 | cover | maskMean | peak | bboxW | bboxH |
|---|---|---|---|---|---|---|---|
| 0 | 0.1325 | 0.1508 | 0.9476 | 0.1385 | 0.5541 | 1.000 | 1.000 |
| 1 | 0.1304 | 0.1324 | 0.9491 | 0.1361 | 0.4469 | 1.000 | 1.000 |
| 2 | 0.1296 | 0.0840 | 0.9666 | 0.1341 | 0.5930 | 1.000 | 1.000 |
| 3 | 0.1502 | 0.1374 | 0.9633 | 0.1560 | 0.5305 | 1.000 | 1.000 |
| 4 | 0.1896 | 0.2955 | 0.9909 | 0.1913 | 0.6521 | 1.000 | 1.000 |
| 5 | 0.1433 | 0.1300 | 0.9910 | 0.1446 | 0.4004 | 1.000 | 1.000 |
| 6 | 0.0561 | 0.0001 | 0.7007 | 0.0630 | 0.3701 | 1.000 | 0.904 |
| 7 | 0.0362 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.000 | 0.000 |

旧 effects 备份对照（`?legacyEffects=1`）：cover 区间 0.0229 – 0.2476，bbox ≤ 0.702。

- **整屏异常本轮未闭合**：逐层 solo 定位主源为 `FuzzAlpha`（solo cover 0.9243、bbox 1.000×1.000、maskMean 0.1375、peak 0.3786）；其余候选层 solo 均不构成整屏（Beam_Fire_Bg_Add 0.1187、FB_Lightning 0.004、Flecks 0.0001、Shockwave ring 0.2168、Hex 0.0744、LightFlash/StarDust 0.0000）。
- FuzzAlpha 在 api raw 中 `mainTex = Default-Particle`（guid 全零），转换器如实解析为内置贴图；旧离线备份当时挂的是程序化 `tex_glow`，属旧转换器占位选择，不是 api 真值。
- 候选根因（待后续轮审计，本轮未调参、未整体降 alpha 掩盖）：`_USESOFTALPHA` / `SoftFadeFactor` 软 alpha 律未接、startColor 双端随机我方恒取 max、colorLife alpha 消费路径未审计；缺 Unity spear 参考帧对照方向。

### 5.4 `?legacyEffects=1` 对照分支

- 可用：带该参数时 `fetchUnityEffect` 读 `item.file`（`effects/*.vfx.json`），`normalizeDoc` 后入缓存；浏览器内直接调用返回 276 对象，与默认分支隔离。
- 默认分支不触碰 `effects/`；面板 / chunk 的 `api:` 溯源键名保持不变（trace 依赖）。

## 6. 本轮验收实测（seed 1234，1024²）

| 项 | 结果 |
|---|---|
| `vue-tsc --noEmit` | exit 0 |
| `npm run build` | ✓ **221 modules**（基线 220 + 新转换器 1 模块），build 成功 |
| `node tools/qa-trace.mjs` | 1845 行：一致 1712 / 派生 100 / 无出处 33 / **差异 0** |
| holy `qa-seed-state` | **TOTAL system-frame diffs=0** |
| holy `qa-seed-frames` 1024² 8 帧 | MAE=0 / maxDiff=0 / **diffPx=0** |
| csb `qa-seed-state` | **TOTAL system-frame diffs=0** |
| csb `qa-seed-frames` 1024² 8 帧 | MAE=0 / maxDiff=0 / **diffPx=0** |
| 离线确定性 | spear 276 / holy 281 / csb 11，三组 `JSON.stringify` 两次调用深度相等（deterministic true） |

## 7. 旧 converter 偏差修复对照

| 旧离线转换器偏差 | 新转换器处理 |
|---|---|
| mainTexGuid 空 → 强制回退 Default-Particle 白面片 | 内置槽按 guid/name 识别；不可解析不留白色兜底；库内贴图按 guid/名查索引 |
| burstCount 30 → 1 重映射 | 按 api `count` 常数 / min / max / cycles 真值直拷 |
| shape radius 叠 0.1 旧兜底 | 直取 api `shape.radius`，缺失留空 |
| startSpeed 叠 5 旧兜底 | 直取 api `speed/startSpeed` MinMax 双值 |
| gradient / colorLife YAML 重映射 | MinMaxGradient / colorOL 按 api 真值翻译 |
| meshScale×2 烘进 sizeBase | size 直取 api `size`，不叠 legacy meshScale |

## 8. 尚不能从 api 还原的语义（判断与遗留）

1. **orbitalX/Y/Z + orbitalOffset**：api 已导出真值，但绕轴旋转语义本轮未接（记缺口，不编系数）；消费侧 quark 行为待补。
2. **World 空间速度/力轴映射**：本批真值均为 Local；World 路径缺真值样本，未编转换规则。
3. **startColor 双端随机采样律**：转换器只留 min/max/grad；运行时随机分流属 RNG 域，双端随机的实际取端口径需参考帧复核。
4. **softAlpha / SoftFadeFactor 律、colorLife alpha 消费**：属 shader / 消费侧（quarksBridge / 渲染片元），转换器仅留痕；FuzzAlpha ambient glow 偏大的根因在此层，不在字段翻译层。
5. **MinMaxCurve 次曲线 / 常数区间未导出部分**：api 探针只导主曲线键，缺真值不补系数；track 标 `export-missing`。
6. **mask 变体贴图 id 落回 plain `tex_u_*`**：属贴图注册链（`textures.ts` 另一进程范围），本轮未动。
7. **视觉幅度与 Unity 参考帧的逐项对齐**：缺 Unity spear / holy 同机位参考帧，像素级贴合需后续参考帧 + GPU 回读复核；本轮确定性验收不依赖此项。

## 9. 改动文件

- 新增：`src/core/unityDocFromApi.ts`
- 改写：`src/core/unityLibrary.ts`（双管线 + slug 解析 + 索引懒加载 + 缓存 / inflight / abort 保留）
- 改动：`src/core/store.ts`（调用点 `fetchUnityEffect(item)`）
- 改动：`src/core/types.ts`（`TextureAsset` 补可选 `srgb/normal/clamp`）
- 未改：`engine.ts`、`main.ts`、`textures.ts`、QA 脚本、`src/components/**`；`effects/*.vfx.json`、`unity-api/*.json` 字节未动。

## 10. 贴图内存派生（alphaUsage=2 灰度派生，`textures.ts` 轮）

> 上一轮（§7.16）灰度派生 alpha 由离线脚本预烘进磁盘 PNG；本轮改为**运行时内存派生**：贴图解码后在内存按 Rec.709 亮度重建 A 通道，RGB 原值保留；不写盘、不生成派生资源、不每帧重算。本轮授权改动仅限 `src/core/textures.ts`；转换器线的 `unityLibrary.ts` / `store.ts` / `unityDocFromApi.ts` / `types.ts` 未触碰。

### 10.1 命中清单与 index ↔ pkg meta 对账

触发信号：`textures-index.json` 条目 `alphaSource === 'gray'`。pkg meta `alphaUsage=2` 不随包下发、运行时不可见，仅做离线对账（扫 `.vfx/pkg/**/asset.meta`，3018 个 meta）。

| 口径 | 数量 | 说明 |
|---|---:|---|
| index 标记 `alphaSource=gray` | **34** | 运行时派生判定依据 |
| pkg meta 标记 `alphaUsage=2` | **34** | 离线对账 |
| index 有 / meta 无（index \ meta） | **0** | 双向差集为空 |
| meta 有 / index 无（meta \ index） | **0** | 未映射 guid 0 |
| 白名单跳过 | **1** | `GhostTrail_Clamped2`（见 10.3） |
| 实际内存派生 | **33** | 逐张中位数与尺寸见 `tools/perf/results/gray-derive.json` |

> 运行时 vfx 贴图条目不含 `alphaUsage`；若 index 缺失但 meta 标了 `alphaUsage=2`，本对账已证明两集合完全相等，不存在「meta 有而 index 漏标」的贴图。派生 33 张：Beam_Upwards、Circle_ChunkyBorder、CrystalNoise、FX_Flare_Ultrawide_Rotated_T、FX_Circle_Thin、FX_Magic_Ring_001_T、FX_Snake_Teeth、FX_Magic_Ring_Hit_T、FX_Tech_Square_Edge_02_T、FX_Tech_Circle_Edge_03_T、Flare_FatDot、Flare_Cross、Flare_Glowdot、Flare_Glint、Flare_SoftCross、FireQuad_Stylized、Flare_Ultrawide、Glowing_Soft_02、GhostTrail、Glowdots_Speckles、Impact_Lightrays、GroundCrack_RadialPostExplody、LightFlash、RibbonTwirly、Speckle_Cluster、ImpactSmoke_Flipbook、SwordSlash_Anime_Square、Tx_SmokeTrail_02_Clamped、Paladin_Noises_Packed_T、Tx_SmokeTrail_06_Clamped、Tx_Trail_04、T_Splash、WindBlades_Animated。

### 10.2 派生规则、时机与缓存

- 规则：`A = round(0.2126·R + 0.7152·G + 0.0722·B)`，RGB 逐像素不动；与 §7.16 磁盘烘焙同一口径。
- 时机：`createImageBitmap` 解码成功后一次性 RGBA 改写，结果入 `imgCache`；`<img>` 回退路径同规则改写。
- 去重/缓存：复用既有 `imgLoading` 并发去重与 `imgCache` / `texCache`，同一 URL 不重复下载、解码、派生；派生只算一次，后续帧直接读缓存。
- 不写盘：离屏 canvas 仅作内存载体，无派生 PNG、无 `textures-lite/` 资源落地。

| 环节 | 位置 |
|---|---|
| 缓存类型联合（含 HTMLCanvasElement） | `src/core/textures.ts:900` |
| 索引 URL / 条目类型 | `src/core/textures.ts:911`、`:913` |
| 白名单集合（未审计项） | `src/core/textures.ts:928` |
| 索引懒加载（失败退化为空表，不阻塞加载） | `src/core/textures.ts:930` |
| URL → 贴图名对齐 | `src/core/textures.ts:948` |
| gray 判定（白名单优先跳过） | `src/core/textures.ts:954` |
| 一次性 A 通道改写例程 | `src/core/textures.ts:964` |
| 预载入口（并发去重） | `src/core/textures.ts:987` |
| bitmap 派生后入缓存、`bitmap.close()` | `src/core/textures.ts:1003` |
| `<img>` 回退路径派生 | `src/core/textures.ts:1017` |
| QA/性能探针（不参与生产路径） | `src/core/textures.ts:1107` |
| 单张派生计时 / 通道均值读回 | `src/core/textures.ts:1120`、`:1128` |
| 探针挂全局钩子 | `src/core/textures.ts:1156` |

### 10.3 白名单（已知未审计项）

| 贴图 | 处置 | 原因 |
|---|---|---|
| `GhostTrail_Clamped2` | **默认保留旧行为**：不派生灰度 alpha，保留源 A=255（1.0） | 该层 `alphaCh=[1,0,0,0]`、另挂 MaskPacked，主贴图 A 消费路径尚未走完 Unity↔我方对照；§7.16.2 隔离实验显示派生后 peak 0.4693→0.3256（−31%），已回退旧图。审计通过前禁止误派生；后续审计通过后从 `GRAY_DERIVE_EXCLUDE`（`textures.ts:928`）移除即可。 |

### 10.4 性能实测

测量脚本 `tools/perf/measure-gray-derive.mjs`，结果 `tools/perf/results/gray-derive.json`；单张仅计 RGBA 改写环节（不含下载/解码），≥5 次取中位数；8 张并发计整段 wall time（含 fetch + decode + derive）。

| 指标 | 实测 |
|---|---|
| 单张派生耗时中位数（最差情形 `FX_Circle_Thin` 1024²，7 次 reps `[8.3, 8.3, 7.8, 8.4, 7.1, 8.0, 8.1] ms`） | **8.1 ms** |
| 8 张并发总耗时中位数（3 轮 `[63.1, 46.5, 51.1] ms`） | **51.1 ms** |
| 逐张贴图派生中位数区间 | 0.2 ms（`Flare_Glint` 128²）～10.5 ms（`FireQuad_Stylized` 1024²） |

派生为一次性加载期开销，不进入逐帧渲染循环；同一 URL 命中缓存后零派生成本。

### 10.5 与磁盘烘焙的等价性证据

**离线逐像素对账**（`tools/perf/reconcile-gray.py`）：

- 33 张派生贴图：磁盘烘焙 A 与按 RGB 重算的 Rec.709 A 逐像素比对，**max abs diff = 0**（全部 0 差异像素）。
- `GhostTrail_Clamped2`：max abs diff 255（旧 A=1.0），已在白名单跳过，不参与派生。

**gow 层**（`mat_GOW_Flare_Cross_Add`，`_MainTex` = `Flare_Glint` 128×128）：solo 推进 8 帧（t=0.375…3.0），逐帧探针读回贴图通道均值，8 帧恒定：

| 口径 | R | G | B | A |
|---|---:|---:|---:|---:|
| 运行时浏览器解码读回（本轮内存派生） | 0.04106 | 0.04106 | 0.04106 | **0.04060** |
| 磁盘 PIL 基线（`gow-intensity.md` §3.4） | 0.0466 | 0.0466 | 0.0466 | **0.0451** |

- 浏览器读回值与 PIL 基线存在约 10% 整体偏移，R 与 A 同等受影响；该偏移来自既有解码 / 颜色管理读通路，非派生公式引入。派生 A 跟随浏览器已解码 RGB，离线公式等价性由逐像素 max diff 0 证明。
- 8 帧 A 均值恒定 0.04060，未随帧漂移。

### 10.6 本轮门禁实测（2026-11-27，dev 5275，seed=1234）

| 门禁 | 实测 | 判定 |
|---|---|---|
| `npm run build` | **221 modules**，20.70s；JS 1459.64 kB / gzip 404.57 kB（+1 模块为并行线 `unityDocFromApi.ts`，非本轮引入） | ✅ |
| `npx vue-tsc --noEmit` | exit 0 | ✅ |
| `node tools/qa-trace.mjs` | 1845 行：一致 1712 / 派生 100 / **无出处 33** / 差异 0（无出处未增加） | ✅ |
| csb `qa-seed-state` | **TOTAL system-frame diffs=0** | ✅ |
| holy `qa-seed-state` | **TOTAL system-frame diffs=0** | ✅ |
| csb 跨进程 1024² 8 帧（`qa-square.mjs` 双会话） | 8/8 `diffPx=0` | ✅ |
| holy 跨进程 1024² 8 帧（`qa-square.mjs` 双会话） | 8/8 `diffPx=0` | ✅ |

### 10.7 本轮未做 / 排除项

- 不改贴图分辨率；未建 `textures-lite/` 派生资源（降采样验证本轮不落地）。
- 未触碰并行线 `store.ts` / `unityLibrary.ts` / `unityDocFromApi.ts` / `types.ts`；未改 `quarksBridge.ts`、`curves.ts`、`*.glsl.ts`、`particles.ts`、`vendor/**`。
- 未手改任何 `effects/*.vfx.json`、`unity-api/*.json` 数值。

## 11. 字段级 diff 审计（新转换 doc ↔ 旧 effects vfx）

> 本轮新增离线审计：对 manifest 权威映射的每个 preset，用内存转换器把 api raw 转成 runtime doc，与磁盘 `effects/<slug>.vfx.json` 逐字段深比较。机器可读结果：`docs/unity-probe/pipeline-cutover-diff.json`；审计脚本：`tools/audit-cutover-diff.mjs`（运行时先 esbuild 打包 `src/core/unityDocFromApi.ts` 到 `.vfx/tmp/conv.mjs`，`node tools/audit-cutover-diff.mjs` 可复现全量结果）。
> 本轮未改 `effects/*.vfx.json`、`unity-api/*.json` 任何字节，未改 `src/` 实现；归因不了的转换器缺口只记录在 §11.6，不擅自补转换器。

### 11.1 口径与方法

- **输入**：`manifest.json` `effects[]` 为权威清单；api 文件解析规则同 §4（direct 命中 → 去 `^\d+_` 序号前缀命中；解析不到记 skipped，不回退 effects 兜底）。
- **转换**：`apiRawToRuntimeDoc(apiRaw, { meshesIndex, texturesIndex, manifest })` 纯函数调用两次确定性一致；比较前做稳定序列化（对象键排序固定，数值保留原精度，-0/0 视为相等，数值容差 1e-3 仅作邻近标记，不改变四类归属）。
- **配对**：`objects` 按 `name` + 同名出现次序游标配对（api 与旧文件系统顺序不一致，不能按序号配）；`tracks` 按 `key` 配；`textures` 按 `id` 配；其余数组按序号配。
- **四类定义**：
  - **一致 match**：路径两边都存在且深度相等；
  - **仅新管线有 newOnly**：转换器输出有、旧 effects 文件缺（api 侧可溯源，属新管线留痕 / 补充字段）；
  - **旧有 api 无出处 stale**：旧 effects 文件有、转换器输出无（陈旧伪造值或前端 schema 遗留槽），逐条留路径与旧值；
  - **值不同 diff**：两边都有但值不等，记 before(旧) / after(新)。
- **截断规则**：全量唯一字段路径约 59.4 万条（数组下标烘焙进路径），JSON 超过 1MB 时只保留：全局四类计数、per-preset 计数、每类 Top20 路径聚合 + 样例值、路径聚合表 stale+diff 降序前 300 条、重点 preset 每类前 400 条记录、全局 stale 样例 200 条；其余路径由脚本复现。本轮产物 899KB，未触发进一步截断。

### 11.2 全局四类计数

| 口径 | 条数 |
|---|---:|
| manifest 条目 | 669 |
| 成功比对 preset | 659 |
| 跳过（api 文件未解析） | 10 |
| **一致 match** | **19,209,322** |
| **仅新管线有 newOnly** | **297,256** |
| **旧有 api 无出处 stale** | **588,754** |
| **值不同 diff** | **652,543** |
| 字段记录总数 | 20,747,875 |

- 平均每个 preset：一致 29,149 / newOnly 451 / stale 893 / diff 990。
- 659 个 preset 全部带有 diff 与 stale 记录，主要由 §11.6 的系统性 schema 默认槽与遗留曲线数组驱动，并非逐 preset 的语义偏差；归因须按字段后缀分组看，不能只看总量。
- 跳过的 10 个 preset（编号后缀 slug，无对应 api dump）：`melee_hit_467`、`slash_468`、`aura_472`、`aura_506`、`curse_508`、`curse_debuff_509`、`slash_513`、`character_body_fx_662`、`curse_666`、`curse_debuff_667`。新管线对这些 id 解析不到 api 文件，按契约返回 `null`，不回退读 effects。

### 11.3 Top 偏差字段（后缀级，已去数组下标）

**旧有 api 无出处 stale（旧文件多出来的槽）**

| 条数 | 字段路径后缀 | 性质 |
|---:|---|---|
| 238,202 | `.objects.sizeCurve.points` | 旧离线版烘的遗留尺寸曲线关键点；转换器默认三点曲线 |
| 46,977 | `.objects.velOverLife.x.points` | 旧 legacy 速度曲线槽；新管线走 `velocityOL` tracks |
| 46,977 | `.objects.velOverLife.y.points` | 同上 |
| 46,977 | `.objects.velOverLife.z.points` | 同上 |
| 37,374 | `.objects.gradient.stops.a` | 旧烘渐变 stop alpha；billboard 层未重建（见 §11.6） |
| 31,759 | `.objects.gradient.stops.k` | 旧烘渐变 stop 键位 |
| 17,068 | `.objects.render.orient` | 旧 schema 渲染标志，Unity 无对应概念 |
| 17,068 | `.objects.render.hidden` | 同上 |
| 17,068 | `.objects.render.sizeAspect` | 同上 |
| 17,061 | `.objects.overLife.size` | 表示迁移：新管线挂顶层 `sizeOL` / tracks |

**值不同 diff（两边都有、值不等）**

| 条数 | 字段路径后缀 | 性质 |
|---:|---|---|
| 50,202 | `.objects.sizeCurve.points.v` | 遗留曲线默认值 vs api 真值 |
| 42,002 | `.objects.gradient.stops.color` | 渐变 stop 颜色口径差异 |
| 34,123 | `.objects.sizeCurve.points.t` | 遗留曲线关键点时间 |
| 28,340 | `.objects.gradient.stops.t` | 渐变 stop 时间 |
| 17,068 | `.objects.id` | 确定性 id 方案变更（FNV-1a + 次序消歧），结构性差异 |
| 17,068 | `.objects.emission.burstInterval` | 前端中立默认槽，api 无通道 |
| 17,068 | `.objects.motion.spread` | 遗留口径槽（api `shape.arc` 已挂 `emission.spread`） |
| 17,068 | `.objects.motion.damping` | 前端中立默认槽 |
| 17,068 | `.objects.brightness` | Unity 无此字段，前端中立默认值 |
| 17,068 | `.objects.spin.speedMin` | 前端自转默认槽，api 无直出通道 |

**仅新管线有 newOnly（转换器留痕 / 补充字段，旧离线版未写）**

| 条数 | 字段路径后缀 | 性质 |
|---:|---|---|
| 17,068 | `.objects.forceOL` | 转换器直拷 api 力模块对象，旧版省略 |
| 17,068 | `.objects.limitVelocityOL` | 同上，限速模块 |
| 16,354 | `.objects.overLife.rot` | 生命周期自转留痕（`rotOL`） |
| 13,668 | `.objects.gradient.stops` | 新管线 mesh 层按 colorOL 重建的渐变 stops |
| 10,383 | `.objects.bursts.countConstant` | burst 常数真值留痕 |
| 5,423 | `.objects.sizeMin` | 尺寸区间下端留痕 |
| 5,181 | `.objects.emission.maxCount` / `maxParticles` | 粒子上限留痕 |
| 5,181 | `.objects.emission.radiusThickness` | 形状壳层厚度留痕 |
| 5,181 | `.objects.emission.arc` / `spread` | 形状弧度及其别名留痕 |
| 5,181 | `.objects.emission.shapeScale` / `shapePosition` / `shapeRotation` | 形状位姿留痕 |

**偏差最大的 preset（stale + diff 降序 Top10）**

| preset | stale | diff | newOnly | match |
|---|---:|---:|---:|---:|
| `mana_cross_damage_area` | 12,113 | 18,836 | 18,970 | 30,812 |
| `aoe_spear_sword_blue` | 10,013 | 12,850 | 12,531 | 19,689 |
| `aoe_spear_sword_purple` | 10,013 | 12,843 | 12,531 | 19,696 |
| `aoe_spear_sword_thingy` | 10,013 | 12,834 | 12,531 | 19,705 |
| `holy_buff_crystals_aoe` | 10,046 | 10,205 | 1,213 | 442,362 |
| `rune_aoe_aftershock_stuff` | 7,314 | 10,853 | 10,284 | 16,157 |
| `rune_aoe_aftershock_blue` | 7,314 | 10,845 | 10,284 | 16,165 |
| `rune_aoe_aftershock_purple` | 7,314 | 10,841 | 10,284 | 16,169 |
| `blood_cross_explosions` | 7,680 | 7,854 | 957 | 326,020 |
| `mana_mines` | 5,502 | 9,434 | 9,233 | 14,574 |

### 11.4 三件重点 preset diff 摘要

| preset | 对象数 | 一致 | newOnly | stale | diff |
|---|---:|---:|---:|---:|---:|
| `holy_buff_crystals_aoe` | 281 | 442,362 | 1,213 | 10,046 | 10,205 |
| `aoe_spear_sword_blue` | 276 | 19,689 | 12,531 | 10,013 | 12,850 |
| `character_speed_buff_loop` | 11 | 16,896 | 65 | 337 | 372 |

**`aoe_spear_sword_blue`（sizeBase 3 → 0.5）**

- 104 个对象 `sizeBase` 与旧文件不同；典型层 `Lightning_Sword_thingy_dark_fres_alpha`：**旧 3 → 新 0.5**（api `size.max` 真值）；另有 `Beam_Fire_Bg_Add` 旧 2 → 新 0.7、`Simple_StarDust_Noise_Desaturated_Add` 旧 0.8 → 新 2 等双向偏差。
- 归类说明：该字段两边都存在，四分类落在 **diff（值不同）**；但旧值 3 正是 §7 所列「旧离线版把 meshScale×2 烘进 sizeBase」的**陈旧伪造值，api 无出处**，新管线直取 api `size`、不叠 legacy 倍率。新值 0.5 可溯源到 api system `size.max`。
- 其余主要 diff：`sizeCurve.points` 遗留曲线、`gradient.stops` 渐变口径、`burstInterval / motion.spread / motion.damping / brightness / spin.speedMin` 等前端默认槽；stale 以 `sizeCurve.points` 多余关键点、`render.orient/hidden/sizeAspect`、`overLife.size/color` 为主；newOnly 集中在 `forceOL / limitVelocityOL / overLife.rot / bursts.countConstant`。

**`holy_buff_crystals_aoe`**

- stale 主要为 `sizeCurve.points`（182）、`gradient.stops.a/.k`（28/28）、`velOverLife.*.points`（20/14/14）、`render.orient/hidden/sizeAspect`（13 各）、`overLife.size`（12）；diff 主要为 `sizeCurve.points.v/t`（33/22）、`transform.position`（32）、`gradient.stops.color/t`（20/13）、`id / burstInterval / motion.spread / motion.damping / brightness`（11–12 各）。
- `transform.position` 差异来自位姿取值口径：转换器优先 `worldPos`、缺省 `localPos`，旧文件按 `localPos` 落盘；trace 侧已按 `worldPos ?? localPos` 对齐（§11.5）。

**`character_speed_buff_loop`**

- 体量最小（11 对象）：stale 以 `sizeCurve.points`（154）、`gradient.stops.a`（21）、`velOverLife.*.points`（21 各）、`render.orient/hidden/sizeAspect`（11 各）、`overLife.size/color`（11 各）为主；diff 以 `sizeCurve.points.v/t`、`gradient.stops.color/t`、`id / burstInterval / motion.spread / motion.damping / brightness / spin.speedMin` 为主。
- 该 preset 即 §11.5 溯源审计的默认样本。

### 11.5 溯源口径改造（`tools/qa-trace.mjs`）

旧版 trace 把磁盘 `effects/*.vfx.json` 的字段往 api 键上溯源；新版改为：先 `apiRawToRuntimeDoc` 在内存得到 runtime doc，再对 runtime doc 字段回追 api system/module 路径，追不到记「无出处」。旧版留存为 `tools/qa-trace-legacy.mjs` 供改前复现。

**改前 / 改后对照（默认样本 `character_speed_buff_loop`）**

| 口径 | 行数 | 一致 | 派生 | 无出处 | 差异 |
|---|---:|---:|---:|---:|---:|
| 改前（legacy，读 effects 磁盘文件） | 1,845 | 1,712 | 100 | **33** | 0 |
| 改后（runtime doc ↔ api raw） | 1,834 | 1,712 | 100 | **22** | 0 |

- **无出处 33 → 22**，减少 11 条；差异保持 0。
- 消失的 11 条：`uvScale` ×4、`uvOffset` ×4、`render.meshScale` ×3 —— 这些字段在新 runtime doc 中不存在（api 材质无 `st/of` 时转换器不留占位；api 无 meshScale 通道，旧版参照 lengthScale × 包围盒的烘值不再生成），随旧 schema 一并移除。
- 保留的 22 条：`motion.spread` ×11、`brightness` ×11，均无 api 字段可补，属前端 schema 层遗留 / 中立默认值，不在转换器字段翻译范围（§11.6）。

**抽样：旧版 3 条无出处记录的改后去向**

| 旧记录对象 | 旧字段 | 改后状态 | 改后溯源路径 / 原因 |
|---|---|---|---|
| `Smoke_loop_flipbook_thingy_Clean_alpha_soft` | `motion.spread` | 无出处（遗留槽） | runtime `motion.spread` 为前端默认 18；api 对应通道 `s.shape.arc` 已派生到 `emission.spread`，该槽未被消费 |
| `1) Character Speed Buff Loop` | `uvScale` | 字段移除 | 新 runtime doc 不含 `render.uvScale`；api `mat.st` 缺失，转换器不留占位（旧版误标无出处的材质 Tiling 槽） |
| `Wind_Blade_Pickbook_Add` | `render.meshScale` | 字段移除 | 新 runtime doc 不含 `render.meshScale`；api 无 meshScale 通道，旧离线版烘值不再生成 |
| （补充）`FuzzAlpha_Soft` | `brightness` | 无出处（中立默认） | Unity 无此字段；runtime `brightness` 保留前端默认值 1.4，不参与 api 溯源 |

### 11.6 归因判断：哪些无出处不必补、哪些疑似转换器缺口

**A. 前端 schema 遗留 / 中立默认槽（api 本就无通道，不属于转换器缺口，不必补）**

- `render.orient`、`render.hidden`、`render.sizeAspect`、`colorBaked`：旧前端 schema 标志位，Unity api 无对应概念。
- `velOverLife.x/y/z.points`：旧 legacy 速度曲线槽；新管线速度生命周期走 `velocityOL` tracks（转换器已直拷 `s.velocityOL`）。
- `motion.spread`、`brightness`、`motion.damping`、`spin.speedMin/speedMax`、`render.fadeIn/fadeOut`、`collide.bounce`、`sub.count`、`emission.burstInterval`、`noise.damping`：前端中立默认值 / 自转默认槽，api 无直出字段；新管线不编造系数，保留默认值。

**B. 表示位置迁移（数据未丢，挂载点变化，非缺口）**

- `overLife.size` / `overLife.color`：旧离线版挂在 `overLife` 下；新管线分别挂顶层 `sizeOL`、`colorLife` 与对应 tracks，字段可在新 doc 其他路径找到。

**C. 疑似转换器待补 / 待归因（本轮只记录，未改 `src/`；另一进程在改转换器）**

1. **`gradient.stops.a` / `.k`（billboard 层渐变 alpha 未重建）**：转换器仅在 mesh 层（`render.mode===4`）按 `colorOL.grad` 的 alpha 键重建 `gradient.stops`；billboard 层的 `startColor / colorOL` alpha 未落进 gradient stops，表现为旧文件有 `stops.a/.k` 而新 doc 缺。此项与 §8.3「startColor 双端随机采样律未解」同族，需 Unity 参考帧复核后，再决定是否在转换器补 billboard 层渐变重建。
2. **`transform.position` 少量差异**：转换器位姿优先 `worldPos`、缺省 `localPos`，旧文件按 `localPos` 落盘；消费侧位姿口径需对齐确认。trace 取值已改为 `worldPos ?? localPos`，审计侧的位置 diff 属口径差，不是数值伪造。

**D. 未覆盖数据源**：10 个编号后缀 slug preset 无 api dump（§11.2），新管线解析不到 api 文件返回 `null`；这些 preset 的字段审计不纳入本批四类计数。

---

## 12. FuzzAlpha 整屏异常根因（第二十七轮）

### 12.1 问题口径

新管线 `aoe_spear_sword_blue` 全幅 cover 0.9476–0.9910；逐层 solo 唯一主源 `FuzzAlpha`（solo cover 0.9243、bbox 1.0×1.0、maskMean 0.1375、peak 0.3786）。api raw 该层 `mainTex` guid 全零 → 解析为 builtin `Default-Particle`；旧 effects 挂 `tex_glow` 是旧转换器的占位选择，不是真值。

### 12.2 三段表：Unity 真值 → 我方 → 判定

取样实例：api `4_aoe_spear_sword_blue.json` 中 `size.constant=17.48`、delay 0.2、life 6 的 `FuzzAlpha` 实例。

| 项 | Unity api 真值 | 我方运行时实测 | 判定 |
|---|---|---|---|
| 混合模式 | `f_SrcBlend=5, f_DstBlend=10`（SrcAlpha / OneMinusSrcAlpha，Normal）；`f_AlphaClip=0`；`f_SoftFadeFactor=0` | `blendingOf` 5/10 → `NormalBlending`（`src/core/quarksBridge.ts:540`）；片元 `gl_FragColor=vec4(outgoingLight, diffuseColor.a)`（`src/vendor/quarks/three/shaders/particle_frag.glsl.ts:77`） | 混合映射正确；alpha 参与混合，未误判成加色 |
| alpha 通道 | `c_MainAlphaChannel=[0,0,0,1]`（取贴图 A） | `chA=saturate(dot(texel.rgba,uAlphaCh))`、`diffuseColor.a*=chA`（`src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts:33,41`）；运行时 map 64×64 已绑定 | alpha 由贴图 A 驱动，**非恒 1**；`?dbgAlpha=1` 灰度帧四角衰减到背景可佐证 |
| 贴图资产 | `mainTex` = Default-Particle（guid 全零，`st=[1,1], of=[0,0]`）；64×64 实测软径向圆：四角 α=0、中心 255、mean α 0.16，r30 环 α≈1.1 | 同一张 `public/unity-presets/textures/builtin/Default-Particle.png`；不在 textures-index，不做灰度派生，alpha 保留 | **排除「资产导成不透明白块」**；贴图本身外圈透明 |
| 粒子尺寸 | `size.constant=17.48`（mode Constant）；`sizeOverLifetime=false`；`lossyScale/localScale=[1,1,1]` | `size=doc.sizeBase`（`quarksBridge.ts:633`，注释明确禁止再叠 meshScale）；运行时 size `[17.48,17.48,17.48]` | 尺寸链直取 api，未二次放大；17.48 是世界单位真值，屏幕占比还取决于机位 |
| 起始颜色 | max `[1,1,1,1]`；min 为导出垃圾值 `[-1.348e24, 0, 1.240e36, 0]` | `startColorVec` 取 max 端、alpha clamp 0..1（`quarksBridge.ts:109`）；未按 MinMaxRandom 在 min–max 间采样 | **残留候选①**：min 端 alpha=0 被丢弃、恒取 max 端 α=1，起始亮度/alpha 偏上；影响强度，不解释几何铺满 |
| 颜色生命周期 | colorOL alpha 键 `t0→0, t0.109→1, t0.985→1`；colorOL 已挂载（`quarksBridge.ts:806`） | `gradientOf` 取 colorOL 渐变；startColor alpha 与 colorLife alpha 的消费口径待复核 | **残留候选②**：billboard 层渐变 alpha 重建缺口（同 §11.6-C1），colorLife alpha 消费路径可能偏宽 |
| SoftFade | 本层 `f_SoftFadeFactor=0`；同族 `FuzzAlpha_Soft` softFade=1 | 通用 softAlpha / SoftFadeFactor 律未接 | 本层 softFade=0，不是本层铺屏的杠杆；Soft 族另计 |
| 参考帧对照 | Unity cam46 同期帧近黑：cover 0.0011–0.0052；auto 宽机位为地面环 + 火柱，背景纯黑，无整屏蓝晕 | 我方 solo cover 0.9243；全幅新管线 cover 0.8136（8 帧均值），bbox 0.875×0.863 | **Unity 真实观感不是整屏大面积**；我方整屏光晕属复刻侧残留，不能写成「Unity 本身就这么大一片」 |

### 12.3 已排除项与未闭合项

**已排除**

- 贴图导错成不透明白块（Default-Particle 实测软圆、外圈透明）。
- 片元 alpha 恒 1（通道 alpha 由贴图 A 驱动；dbgAlpha 灰度帧四角衰减到背景）。
- 尺寸叠 meshScale 二次放大（bridge 只读 sizeBase，lossyScale 已进 object.scale）。
- blend 映射错（5/10 → NormalBlending，未误判加色）。

**未闭合（本轮未改 `src/`，未整体降 alpha 掩盖）**

1. **startColor 双端随机采样律**：转换器 / bridge 恒取 max 端；Unity MinMaxRandom 在 min–max 区间取值。min 端是导出垃圾值，需先判定 min 是否本就无效（缺省应等同 max），再定采样口径——不能凭猜改。
2. **billboard 层 colorOL / startColor alpha 未落进 gradient stops**（§11.6-C1 同族），colorLife alpha 消费口径待 Unity solo 参考帧复核。
3. **17.48 世界尺寸在我方机位的屏幕占比**：缺 Unity 同机位 FuzzAlpha solo 帧；当前不能判定几何链是否还有机位 / 缩放偏差。

本轮未改 shader、未调参、未为压 cover 数字而整体降 alpha。

### 12.4 改后全幅 cover

本轮无 `src/` 改动；spear 全幅 cover 8 帧均值 **0.8136**（legacy 0.1136，Unity 0.0022），残留待上述三项闭合后复测。

---

## 13. 抽样 preset 新管线不劣化验证（第二十七轮）

### 13.1 口径

- 同机位 8 帧、1024²、seed 1234，span 取 manifest duration；new = 默认 api 内存转换管线，legacy = `?legacyEffects=1` 读旧 `effects/*.vfx.json`；Unity 列取 cam46 参考帧同口径聚合（无参考帧记 `–`）。
- 7 指标列序：meanLum / bright60 / cover / maskMean / peak / bboxW / bboxH；下表每个指标给 `new / legacy / unity` 三列，8 帧均值。
- 判定基准：相对 legacy 不出现核心粒子缺失 / 几何散布失控 / 亮度量级反向偏离；有 Unity 参考帧时以 Unity 为上限参照。

### 13.2 指标总表

| preset | meanLum (new/leg/uni) | bright60 | cover | maskMean | peak | bboxW | bboxH |
|---|---|---|---|---|---|---|---|
| `character_speed_buff_loop` | .0551/.0488/.0768 | .0002/.0003/.0897 | .3465/.2472/.2939 | .0853/.0815/.198 | .4256/.4438/1.0 | .7077/.7046/.6281 | .803/.6929/.615 |
| `holy_buff_crystals_aoe` | .1635/.0402/.0343 | .3393/.0051/.0244 | .429/.0566/.0679 | .1565/.0635/.2352 | .3116/.3511/.9409 | .625/.3756/.5602 | .5663/.2959/.1761 |
| `aoe_spear_sword_blue` | .121/.0529/.0213 | .1163/.0294/.0013 | .8136/.1136/.0022 | .1205/.189/.4307 | .4434/.7838/.95 | .875/.4046/.0775 | .863/.3951/.0563 |
| `simple_flames` | .0404/.0424/– | .0122/.0177/– | .0409/.0608/– | .135/.1313/– | .2322/.2288/– | .3492/.8406/– | .2486/.373/– |
| `embers` | .0362/.0362/.0227 | 0/0/.0037 | .0001/.1017/.0072 | .0583/.1017/.3253 | .0735/.3513/.9187 | .1499/.0616/.7474 | .2329/.2685/.3866 |
| `deathice_tripleconefrezing` | .0291/.0362/.0207 | .0001/0/.0003 | .0692/.0008/.0018 | .0387/.0495/.1817 | .1462/.2279/.8195 | .8391/.1837/.2275 | .8373/.0549/.0624 |
| `mini_shock_nova_buff` | .0577/.107/.068 | .023/.1091/.086 | .3914/.192/.2057 | .2231/.3142/.246 | .5976/.9003/.9968 | .971/.5034/.6546 | .6105/.4466/.3846 |
| `curse_debuff` | .0374/.0361/.0215 | 0/0/.0007 | .0509/.0067/.0127 | .0817/.0827/.0972 | .2183/.1924/.6664 | .3551/.1195/.1251 | .332/.1114/.1343 |
| `vortex` | .0226/.0379/– | .0038/.0011/– | .0673/.0286/– | .0855/.1238/– | .1792/.4652/– | .968/.2546/– | .6054/.2376/– |

### 13.3 逐件判定

| preset | 判定 | 依据与定位 |
|---|---|---|
| `character_speed_buff_loop` | **不劣化** | cover / bbox 与 legacy 同档（cover .3465 vs .2472，unity .2939）；meanLum .0551 离 Unity .0768 比 legacy .0488 更近；峰值略降，无核心缺失。 |
| `holy_buff_crystals_aoe` | **变差** | 主星簇 Add 层（`Crystal_Aura_Radial_Bigger_Add` / `Crystal_Aura_quad_Add` 一类）粒子缺位；rune / mesh 层（`Holy_AOE_Cbuff_rune_bright_Add` / `Holy_AOE_CBuff_rune_blue_Add` / `Geometric_Shield_*`）被放大成满屏三角线框；残留蓝光晕把 cover 抬到 .429、bright60 .3393（legacy .0051、unity .0244）。候选字段：mesh / thingy 层 size / scale 链、alignment；待逐层 solo 复核。 |
| `aoe_spear_sword_blue` | **变差** | 主源 `FuzzAlpha` 整屏光晕，根因见 §12；全幅 cover .8136（legacy .1136，unity .0022）。 |
| `simple_flames` | **不劣化** | cover .0409 比 legacy .0608 更窄，meanLum 持平；legacy bboxW .8406 属旧版虚高，新管线 bbox .349×.249 更收敛；无 Unity 参考帧。 |
| `embers` | **变差（偏空）** | 新管线存活粒子近乎 0：cover .0001、maskMean .0583（legacy .1017，unity .3253）；legacy 自身也偏大。候选：burst / rate 发射窗口或 lifetime 消费口径。 |
| `deathice_tripleconefrezing` | **变差** | `trail_SHINY` / `Fire_cone_Decal` 一类薄层被铺成全屏淡红斜纹：bboxW/H .839/.837（legacy .184/.055，unity .228/.062）；主锥 / 白点偏暗。候选：trail / decal 层 size 或位置链。 |
| `mini_shock_nova_buff` | **变差** | 核心亮环 / 爆发粒子缺位，边缘薄雾把 bboxW 撑到 .971；meanLum .0577 低于 legacy .107（legacy 自身过亮成白盘），两者都偏离 Unity 橙椭圆光晕。候选：Add 核心层发射 / startColor。 |
| `curse_debuff` | **轻度变差** | rune 主环形态在，无核心缺失；外围薄雾扩大 cover / bbox（cover .0509 vs legacy .0067、unity .0127；bboxW .355 vs .120/.125）。候选：alpha 残留 / soft 层。 |
| `vortex` | **变差** | 地面烟 / 雾层被拉成满幅宽淡绿板：bboxW .968（legacy .255），cube 簇本体近黑；无 Unity 参考帧。候选：smoke 层 size / position 链。 |

### 13.4 本轮未在验证中改动 src

变差项的层 / 字段定位为候选方向，需下一轮逐层 solo + Unity 同机位参考帧复核后再动转换器 / 消费侧；本轮未为对齐指标数字而调参或整体降 alpha。

---

## 14. 第二十八轮：stops 同律重建 / startColor 四 mode 随机 / embers 定案 / 机位合并

> 本轮是唯一改 `src/` 的进程；另一进程只做 Unity dump 补导与真值采集。未调参、未造系数、未整体降 alpha、未用 meshScale 手调几何。

### 14.1 ① billboard 层 `gradient.stops` alpha 重建（与 mesh 层同律）

**改动前**：仅 mesh 层（render.mode===4）从 `colorOL.grad.a` 重建 stops；Sprite/billboard 路径保留 `defaultParticleBase` 火焰兜底 stops（等距 `t=[0,.35,.8,1]`），colorOL 真值 alpha 键未落进 stops。

**改动后**：转换器新增纯函数 `stopsFromUnityGradient(raw, fallbackRgba)`（`src/core/unityDocFromApi.ts:345-385`），调用点从 mesh-only 分支泛化为所有 renderMode（`unityDocFromApi.ts:815-828`）：

- 经既有 `normGradient` 归一 rich `colorKeys/alphaKeys` 与 compact `c/a` 两种格式；
- 键位时间取 Unity gradient 的 `ctime`（色键 t ∪ alpha 键 t，去重排序），**不硬编码 0/1、不等距均分**；
- RGB 取 ≤t 最近色键、alpha 取 ≤t 最近 alpha 键；首键 t>0 时补 `t=0` 初值 stop（alpha 取 startColor max 端，`unityDocFromApi.ts:379-383`）；
- 渐变字段整体缺失返回 null 并标 `export-missing`，不编键位；colorOL 缺渐变时退回 startColor 渐变，两者都缺保留兜底 stops 并标 `source:'fallback-flame'`；
- `ColorStop.k` 字段类型补可选声明（`src/core/types.ts:13-17`）。

消费侧 ColorOverLife 挂载门旧版只认 `doc.gradient.stops.length`，billboard 有 `colorLife` 时漏挂；已改为 `colorLife.c.length || stops.length`（`src/core/quarksBridge.ts:939-943`）。

**stops 条数 × k（t）值分布对照**（离线 `apiRawToRuntimeDoc` 转换，`r28-stops-evidence.mjs`；Unity ctime 取 api `colorOL.gradient/grad` 色键 t ∪ alpha 键 t）：

| 层（preset） | renderMode | 改前 stops t | 改后 stops t | Unity ctime |
|---|---|---|---|---|
| `Flecks_Shiny_Additive`（embers） | Billboard | 兜底等距 `[0,.35,.8,1]` | `[0,.0058,.0213,.4981,.7015,.9477,1]`（7 条） | `[.0058,.0213,.4981,.7015,.9477,1]`（首键 >0 补 t=0） |
| `Smoke_loop_flipbook_thingy_alpha_soft`（holy） | Billboard | 兜底等距 `[0,.35,.8,1]` | `[0,.002,.1161,.1299,.4213,1]`（6 条） | `[.002,.1161,.1299,.4213,1]` |
| `FuzzAlpha_Soft`（holy，8 键层） | Billboard | 兜底等距 `[0,.35,.8,1]` | `[0,.002,.065,.3862,.761,.912,.9675,1]`（8 条） | `[.002,.065,.3862,.761,.912,.9675,1]` |
| `RandomShape_Rainbow_particle_Alpha_soft`（holy） | Billboard | 兜底等距 `[0,.35,.8,1]` | `[0,.0058,.3996,.7036,.8432,.9477,1]`（7 条） | `[.0058,.3996,.7036,.8432,.9477,1]` |
| `Geometric_Shield_Border_Add_soft`（holy） | Mesh | 旧 mesh 分支重建 | `[0,.0975,.8241,1]`（4 条） | `[0,.0975,.8241,1]` |
| `Fire_Casting_add_soft`（holy） | Mesh | 旧 mesh 分支重建 | `[0,.001,.3002,.4308,.8834,1]`（6 条） | `[.001,.3002,.4308,.8834,1]` |

- 改后 billboard 层 stops 键位与 mesh 层走同一 `stopsFromUnityGradient` 律，**billboard 与 mesh 现已同律**；t 全部对齐 Unity ctime，无 0/1 硬编码、无等距均分。
- Flecks alpha 末段 `.1059` 平推到 t=1（Unity 分段平直语义，alpha 键 `.947677→.105882` 后保持平直）。
- 离线校验：embers 2 系统、holy 28 系统逐层比对，改后 t 集合与 Unity ctime 并集一致（重复系统名按出现顺序对齐）。

### 14.2 ② `startColor` 双端随机（MinMaxGradient 四种 mode）

**改动前**：`startColorVec(doc)` 恒取 max 端（`src/core/quarksBridge.ts` 旧版，已删），api min 端 alpha=0 / 未初始化垃圾值（如 `-1.348e24`、`1.240e36`）被丢弃；mode 1/2/3/4 全部走 `Q.ConstantColor(max)`，粒子间无随机。

**改动后**（`src/core/quarksBridge.ts:111-251`，装配点 `:1532-1533`）：

| Unity mode | 语义 | 生成器 | 随机槽 |
|---|---|---|---|
| 0 Color | 常数 | `Q.ConstantColor(max)` | 无 |
| 1 Gradient | 每粒子随机 t 取样渐变，生命期固定 | `StartColorGradientOnce`（`:182-197`） | 1 个 memory 槽（取样 t） |
| 2 TwoColors | min→max 整体 lerp | `StartColorRandomOnce`（`:158-179`） | 1 个 memory 槽（单 scalar） |
| 3 TwoGradients | 随机选一条渐变 + 随机取样 t | `StartColorTwoGradientOnce`（`:200-222`） | 2 个 memory 槽（选渐变 / t） |
| 4 RandomColor | 同 TwoColors 区间随机 | `StartColorRandomOnce` | 1 个 memory 槽 |

- 清洗：`sanitizeStartColor`（`:111-123`）通道非有限或越界（RGB [0,4]、alpha [0,1]）回退 max 端同通道，垃圾值不进 lerp。
- 渐变解析：`gradientFromRaw`（`:126-149`）兼容 rich `colorKeys/alphaKeys` 与 compact `c/a`。
- 随机全部走既有 seed 化流 `rnd()`（`src/core/rng.ts`，系统分流流）；随机槽在 `startGen` 压进 `particle.memory`（与 `BurstCountGen` 同范式），绑定粒子身份而非调用顺序，生命期内固定、不随帧重取；restart 由 `system.restart` 包层 `resetStream` 复位。
- 备注（未决）：Unity TwoColors 是单 scalar 整体 lerp 还是逐通道独立，未在本机 Unity 源码复核；当前按单 scalar 整体 lerp 实现，与 vendor 既有 `ColorRange.ts:18-27` 单 scalar 范式一致，注释留痕于 `:155-156`。mode 3 TwoGradients 在本轮 9 样本库 0 例，实现未经运行时验证。

**运行时证据**（vortex.json，seed 1234，t=2；生成器类名经 CDP 读 `rt.qs.startColor.constructor.name`）：

| 层 | mode | min.a | max.a | 改前 alpha | 改后观测 alpha（post-ColorOverLife） | 挂载生成器 |
|---|---|---|---|---|---|---|
| `Smoke_loop_flipbook_thingy_Clean_alpha_soft_1` | 2 TwoColors | .2196 | .2353 | 恒 .2353（max 端） | 0.007–0.139（13 粒） | `StartColorRandomOnce` |
| `Wind_Stuff_something_idk_1_add_Soft` | 2 TwoColors | .4039 | .2706（反序） | 恒 .2706（max 端） | 0.007–0.228（3 粒） | `StartColorRandomOnce` |
| `holder` | 4 RandomColor | 垃圾值 | 0 | 恒 0 | 0（26 粒，max 端即黑） | `StartColorRandomOnce` |
| `Horizontal_Lightning_Pan_yellow_add_Soft`（mini_shock） | 1 Gradient | – | 渐变 | 恒 max 端单色 | 0.118–0.133（2 粒，t 取样散布） | `StartColorGradientOnce` |

- 观测 alpha 是 ColorOverLife 衰减后的粒子色；startColor 区间本身由 min/max（或渐变键）限定，上表 post-OL 区间仅供散布形态参考。
- **可复现证据**：同 seed 双进程 `qa-seed-state` holy / csb 均 `TOTAL system-frame diffs=0`；`qa-seed-frames` 1024² 8 帧 holy `MAE=0 maxDiff=0 diffPx=0`，csb `MAE=0.00012 maxDiff=1 diffPx=0`（maxDiff 1 低于 >2 阈值）。随机槽绑定粒子身份，两次独立进程输出一致。

### 14.3 ③ `embers` 存活≈0 定案

**逐字段对 api**（`public/unity-presets/unity-api/embers.json`，Unity 侧真值见 `docs/unity-probe/embers-alive.md` / `.json`）：

| 字段 | `Embers` | `Flecks_Shiny_Additive` |
|---|---|---|
| emission 模块 | **false**（rateOT 10 是未启用存根） | true |
| rateOverTime | 10（存根） | 35 |
| rateOverDistance | 0 | 0 |
| bursts | 无 | 1 个：time=0，countMode=Constant，countConstant=0，probability=1 |
| lifetime | [0,5] | [1.5,1]（TwoConstants 反序） |
| maxParticles | 1000 | 1000 |
| simSpace | 0 Local | 0 Local |
| startDelay | 0 | 0 |
| duration / loop | 5.0 / true | 5.0 / true |

**逐帧存活对照**（8 帧 t=0.625…5.0，Unity 取自 `embers-alive.json`；new / legacy 为本轮 CDP 探针 `r28-alive-probe.mjs`）：

| t (s) | Unity Embers | Unity Flecks | new Embers | new Flecks | legacy Embers | legacy Flecks |
|---:|---:|---:|---:|---:|---:|---:|
| 0.625 | 0 | 21 | 0 | 50 | 0 | 48 |
| 1.250 | 0 | 41 | 0 | 50 | 0 | 48 |
| 1.875 | 0 | 46 | 0 | 50 | 0 | 48 |
| 2.500 | 0 | 44 | 0 | 50 | 0 | 48 |
| 3.125 | 0 | 44 | 0 | 50 | 0 | 48 |
| 3.750 | 0 | 42 | 0 | 50 | 0 | 48 |
| 4.375 | 0 | 44 | 0 | 50 | 0 | 49 |
| 5.000 | 0 | 40 | 0 | 50 | 0 | 49 |

- **定案**：`Embers` 层 emission 模块关闭，存活恒 0 是**正确行为**，不是「发不出来」；`Flecks` 发得出来、数量同档（Unity 稳态 40–46，我方 50、legacy 48–49），排除「活不过采样点」。残留定位在颜色 / alpha 消费链（colorOL RGB 末段压 0、alpha 口径、ColorOverLife 挂载门——挂载门已在 ① 修）；与 rate / burst / lifetime / maxParticles / simSpace / startDelay 无关，**本轮未抬 rate**。
- Flecks 首粒颜色：new `[0.36,0.066,0,0.90]` … `[0.191,0,0,0.869]`（按帧首粒年龄不同），legacy `[0.387,0.077,0,0.904]` … `[0.138,0,0,0.833]`，量级同档；Unity 参考 maskMean .3253 / peak .9187，我方 maskMean .0611 / peak .0736 仍偏暗，残留归颜色链（brightness / colorOL 消费），不在本轮发射链范围。

### 14.4 ④ holy rune / mesh 满屏线框（根因=相机未继承）

**逐层 solo 排查**（qa-square soloName 子串匹配）：`Shield` solo 蓝色水晶立方体 + 橙色边缘线框居中、尺寸适中（~30% 宽），非满屏；`Holy_AOE` solo 改前橙色三角 / 六边形边线跑出画面；rune solo 早期帧空白。

**真值核对**（holy api + legacy vfx camera）：rune bright/blue/Strike 均 render.mode0 Billboard、align Local(2)、lengthScale 3、size constant 21.32、bounds `[2,2,0]` center `[0,0,0]`、scalingMode 0（Shape）、localScale/lossy `[1,1,1]`；Shield Border mesh `DiamonCube_Edge`（guid `2430254590c61f7468cf2851f7489c4f`）bounds `[2.8284,4.8061,3.2660]` center `[0,-0.671,0]`、lengthScale -1、size 1/0.7。meshBounds / startSize / lengthScale（含负值）/ scalingMode / alignment 链逐一排除：Shield solo 几何尺寸适中，rune quad 4 顶点在远机位角度收敛。

**根因**：新管线引擎相机为转换器兜底 `[0,2.2,6]` fov45；legacy / Unity cam46 为 `[15.4109,5.9866,48.8013]` fov46。api dump 不含相机字段，manifest 只给 `file` 指回 legacy vfx。转换器硬编码近机位兜底，远机位 preset 的世界尺寸被近机位放大成满屏线框。

**修复**（消费侧，转换器保持纯函数契约不读 vfx）：`mergeLegacyCamera(doc, effectId, manifest)`（`src/core/unityLibrary.ts:101-120`）只读 legacy vfx 的 `camera.position/target/fov` 元信息合并进转换 doc；调用点 `:167-169`；fetch 失败 / 缺字段保留兜底机位。未用 meshScale 手调。

**solo bbox 对照**（1024²，cover / bboxW / bboxH；Unity 逐层 solo 参考帧缺失，仅给全幅 Unity 参考）：

| solo 层 | 改前 cover/bboxW/bboxH | 改后 cover/bboxW/bboxH | 备注 |
|---|---|---|---|
| `Holy_AOE` | .0702 / .500 / .500 | .0221 / .219 / .225 | 改后居中八边形符文环，无出框线框（帧 00 实读） |
| rune | 0 / 0 / 0（早期帧空白） | .0236 / .219 / .225 | 改后符文环居中收敛 |
| `Shield` | .0150 / .334 / .109 | .0091 / .226 / .048 | 水晶多面体居中，边缘线框收窄 |

全幅 holy 8 帧均值：改前 bboxW/H .625/.5663、cover .429；改后 .4259/.3215、cover .107；Unity 全幅参考 .5602/.1761、cover .0679。机位收敛方向正确，bboxH 仍大于 Unity 参考，颜色偏橙偏亮残留归 ①② / brightness 链，不在 ④ 范围。

### 14.5 九 preset 改前 / 改后 / Unity 指标对照（8 帧均值，1024²，seed 1234）

列序 meanLum / bright60 / cover / maskMean / peak / bboxW / bboxH；r27=改前基线（`.vfx/tmp/r27-reg/metrics.json`），r28=本轮改后（`.vfx/tmp/r28-reg/metrics.json`），uni=Unity cam46 参考（无参考记 –）。

| preset | 指标 | r27 new | r28 new | legacy | Unity | 方向判定 |
|---|---|---|---|---|---|---|
| `character_speed_buff_loop` | meanLum/cover/peak/bboxW/bboxH | .0551/.3465/.4256/.7077/.803 | .0532/.3098/.4372/.6693/.7564 | .0488/.2472/.4438/.7046/.6929 | .0768/.2939/1.0/.6281/.615 | **往 Unity 靠近**（cover/bbox 收敛向 Unity） |
| `holy_buff_crystals_aoe` | meanLum/cover/peak/bboxW/bboxH | .1635/.429/.3116/.625/.5663 | .0523/.107/.3412/.4259/.3215 | .0402/.0566/.3511/.3756/.2959 | .0343/.0679/.9409/.5602/.1761 | **往 Unity 靠近**（机位修复，cover/bbox/亮度量级回落；peak 仍远低于 Unity） |
| `aoe_spear_sword_blue` | meanLum/cover/peak/bboxW/bboxH | .121/.8136/.4434/.875/.863 | .0365/.0047/.3617/.0799/.083 | .0529/.1136/.7838/.4046/.3951 | .0213/.0022/.95/.0775/.0563 | **往 Unity 靠近**（满屏光晕收敛，bbox 贴近 Unity；peak 仍低） |
| `simple_flames` | meanLum/cover/peak/bboxW/bboxH | .0404/.0409/.2322/.3492/.2486 | .0495/.1231/.2283/.4709/.5726 | .0424/.0608/.2288/.8406/.373 | – | **变亮变满**（无 Unity 参考；cover/bbox 高于 r27 与 legacy，待参考帧复核） |
| `embers` | meanLum/cover/peak/bboxW/bboxH | .0362/.0001/.0735/.1499/.2329 | .0362/.0006/.0736/.1388/.4148 | .0362/.0002/.3513/.0616/.2685 | .0227/.0072/.9187/.7474/.3866 | **混合**（bboxH 接近 Unity；cover/peak/maskMean 仍远低于 Unity，颜色链残留） |
| `deathice_tripleconefrezing` | meanLum/cover/peak/bboxW/bboxH | .0291/.0692/.1462/.8391/.8373 | .0359/.0013/.138/.1696/.1374 | .0362/.0008/.2279/.1837/.0549 | .0207/.0018/.8195/.2275/.0624 | **往 Unity 靠近**（全屏斜纹收敛，cover/bboxW 贴近 Unity） |
| `mini_shock_nova_buff` | meanLum/cover/peak/bboxW/bboxH | .0577/.3914/.5976/.971/.6105 | .0417/.0536/.6034/.9696/.4451 | .107/.192/.9003/.5034/.4466 | .068/.2057/.9968/.6546/.3846 | **混合偏靠近**（cover/meanLum/bboxH 回落向 Unity；bboxW 仍超 Unity） |
| `curse_debuff` | meanLum/cover/peak/bboxW/bboxH | .0374/.0509/.2183/.3551/.332 | .0359/.0059/.2032/.1195/.1113 | .0361/.0067/.1924/.1195/.1114 | .0215/.0127/.6664/.1251/.1343 | **往 Unity 靠近**（外围薄雾收敛，bbox 贴近 Unity） |
| `vortex` | meanLum/cover/peak/bboxW/bboxH | .0226/.0673/.1792/.968/.6054 | .0354/.0031/.2965/.2844/.055 | .0379/.0287/.4652/.2533/.2386 | – | 无参考；**bbox 收敛**（满幅宽板消失），peak 上升待参考帧复核 |

### 14.6 验收实测（seed 1234，1024²）

- `vue-tsc --noEmit`：**exit 0**；`npm run build`：✓ **221 modules**，built in 55.35s。
- `node tools/qa-trace.mjs`：1834 行，一致 1712 / 派生 100 / **无出处 22**（`motion.spread` ×11 + `brightness` ×11，即目标残留两项）/ **差异 0**。
- `qa-seed-state`：holy **TOTAL system-frame diffs=0**；csb **TOTAL system-frame diffs=0**。
- `qa-seed-frames` 1024² 8 帧：holy `MAE=0 maxDiff=0 diffPx=0`；csb `MAE=0.00012 maxDiff=1 diffPx=0`。

### 14.7 本轮遗留（未闭合）

- Unity TwoColors 单 scalar vs 逐通道独立：未在本机 Unity 源码复核，当前按单 scalar 实现（vendor `ColorRange` 同范式），注释留痕。
- mode 3 TwoGradients 样本库 0 例，实现未运行时验证。
- embers Flecks 颜色 / alpha 偏暗（maskMean .0611 vs Unity .3253）、mini_shock bboxW 仍超；simple_flames / vortex 的 Unity 参考帧已在第三十轮补齐，结论改为「偏暗 / 幅度不足」而非「变满」（见 §14.9）。归颜色链与贴图注册链，本轮未抬 rate、未整体降 alpha。
- 远机位 preset 机位已按 legacy vfx 合并；api dump 本身不导相机，若 legacy vfx 缺失则保留兜底近机位。

### 14.8 第二十九轮：10 个编号后缀 slug 入库 + manifest 显式映射（2026-11-27）

#### 14.8.1 背景与口径

- §11.2 跳过的 10 个编号后缀 slug（`melee_hit_467` 等）此前按契约返回 `null`；Unity 侧已补导出 rich dump（见 `unity-probe/api-dump-10.md` §1–6）。本轮按 slug 名落盘并补 manifest 索引，**未改既有 673 个 api json 字节**。
- 入库：10 份 dump 以 `<slug>.json` 新增 `public/unity-presets/unity-api/`；manifest 新增 10 条 `canonical.{file,guid,prefab,systemCount,nonParticle}` 显式映射，按 GUID 索引命中，不再依赖 `^\d+_` 前缀猜测；同名跨包重复（Aura/Curse/Slash/Curse Debuff）由 GUID 区分。

#### 14.8.2 manifest diff 与计数（git 深比对）

| 口径 | 改前 | 改后 |
|---|---:|---:|
| api manifest entries | 669 | 679 |
| 既有条目 mutate / missing | — | **0 / 0** |
| 新增 slug | — | 10（恰为本轮清单） |
| api dump json 文件 | 673 | 683 |
| effects manifest 条目 | 669 | 669（未改） |
| 可比对 preset | 659 | **669** |

#### 14.8.3 10 preset 加载与 8 帧基线指标（seed 1234，1024²，5277）

| slug | objects/rts | 首帧存活 | meanLum | bright60 | cover | maskMean | peak | bboxW | bboxH |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| melee_hit_467 | 12/12 | 72 | 0.0362 | 0.0000 | 0.0000 | 0.0725 | 0.1069 | 0.0872 | 0.0943 |
| slash_468 | 12/12 | 154 | 0.0363 | 0.0000 | 0.0015 | 0.0070 | 0.0633 | 0.0739 | 0.0816 |
| aura_472 | 11/11 | 23 | 0.0374 | 0.0000 | 0.0318 | 0.0729 | 0.2275 | 0.3513 | 0.1569 |
| aura_506 | 12/12 | 56 | 0.0453 | 0.0034 | 0.1206 | 0.1047 | 0.3837 | 0.6794 | 0.2589 |
| curse_508 | 17/17 | 183 | 0.0394 | 0.0008 | 0.0611 | 0.1005 | 0.2827 | 0.5765 | 0.2383 |
| curse_debuff_509 | 5/5 | 4 | 0.0356 | 0.0000 | 0.0107 | 0.0831 | 0.2033 | 0.1605 | 0.1497 |
| slash_513 | 10/10 | 117 | 0.0369 | 0.0010 | 0.0053 | 0.0195 | 0.1058 | 0.0597 | 0.0826 |
| character_body_fx_662 | 7/7 | 14 | 0.0553 | 0.0031 | 0.3124 | 0.0860 | 0.8651 | 0.9878 | 0.8719 |
| curse_666 | 15/15 | 150 | 0.0375 | 0.0000 | 0.0154 | 0.1647 | 0.2938 | 0.2834 | 0.1674 |
| curse_debuff_667 | 6/6 | 5 | 0.0369 | 0.0004 | 0.0040 | 0.1011 | 0.4461 | 0.1309 | 0.1354 |

- 10 个 preset `loadUnityPreset` 全部不再返回 null，runtime 数 = objects，首帧存活 >0；帧图 `.vfx/tmp/r29-reg/<slug>/`，聚合 `.vfx/tmp/r29-reg/metrics.json`。
- 这 10 个 preset **无 Unity 参考帧**，上表为当前管线基线快照，不做方向判定；`simple_flames`、`vortex` 仍挂账。未为凑结论改渲染、未调参、未造系数。

#### 14.8.4 验收实测（seed 1234，1024²）

- `vue-tsc --noEmit`：**exit 0**；`npm run build`：✓ **221 modules**。
- `node tools/qa-trace.mjs`：1834 行，一致 1712 / 派生 100 / **无出处 22**（`motion.spread` ×11 + `brightness` ×11）/ **差异 0**。
- `qa-seed-state`：holy **TOTAL 0**；csb **TOTAL 0**。
- `qa-seed-frames` 1024² 8 帧：holy `MAE=0 maxDiff=0 diffPx=0`；csb `MAE=0.00012 maxDiff=1 diffPx=0`。
- 禁动清单遵守：未改 `engine.ts`、`main.ts`、`textures.ts`（另一进程 WIP）、QA 脚本、`src/components/**`、`effects/*.vfx.json`、既有 `unity-api/*.json` 字节；本轮仅新增 10 份 dump + manifest 增量映射。

### 14.9 第三十轮：补齐 simple_flames / vortex 参考帧与 holy rune solo，落方向判定（2026-11-27）

- 范围：只补 Unity 侧参考帧、我方同口径抓帧与指标台账；**未改 `src/`、未改 effects / unity-api 数值**。
  `docs/unity-probe/` 下的批渲/抓帧/聚合脚本为适配环境与新增样本而扩展（冷启动轮询 120s→600s、
  PS 5.1 中文正则兼容、新增 preset 清单、命中数从日志回读），不改任何真值数据。
- 新渲：`simple_flames` / `vortex` 各 auto + cam46 8 帧 1024²；holy 三层 rune solo cam46 各 8 帧，
  命中数 2/3/1；共 11 次 batchmode，退出后锁与进程均已释放。
- 判定（cam46，8 帧最大包络 bbox）：
  - `simple_flames`：cover .1231 vs Unity .3870、bboxW .4805 vs 1.0000、peak .2283 vs .9040，
    L1 2.2414（auto 1.4138）→ **偏暗偏窄、峰值严重不足**；目视色相也不一致（Unity 黄绿烟羽 / 我方红色火焰片）。
  - `vortex`：bboxW .2959 vs .2695 同档，bboxH .0557 vs .1094、peak .2892 vs .8137、
    cover .0032 vs .0121，L1 .7921（auto 2.2843）→ **几何宽度同档，高度与亮度/峰值不足**。
  - holy rune：bright/blue 宽度同档（.449/.448、.450/.483），高度 .450/.452 vs Unity .052/.055
    （约 8.2–8.7× 过大），peak .185/.190 vs .433/.556；dark 双侧空帧。
    api 真值 `align=2 Local`、`localRot=[0,180,180]`、`lengthScale=3`，尺寸/朝向律未闭合，登记缺口。
- 证据：`docs/unity-probe/regression-baseline.md` §10、`regression-solo.md` §8 及两份同名 JSON；
  参考帧 `docs/unity-ref/`（gitignored），我方帧 `docs/unity-probe/regression-ours/`。


### 14.10 第三十一轮：核心语义代码修复（2026-11-27）

- 范围：**首次在本轮改 `src/`**（`src/core/quarksBridge.ts`、`src/core/engine.ts`），不改任何
  `unity-api` / `effects` 真值数据；以下修复均由字段级真值或 Unity 官方语义驱动，不抬亮度、不造系数。
- 修复 1 · startColor mode 4：Unity `MinMaxGradient.RandomColor` 是四通道各自 `Random.Range`，
  旧实现与 mode 2 TwoColors 共用单 scalar lerp，把颜色散布锁在一条线上。新增
  `StartColorPerChannelRandom`（4 个 memory 槽，随系统分流 RNG 复位）；mode 2 保持单 scalar。
  全库 mode 4 共 69 层（9 个主 preset 中仅 vortex `holder` 一例，其 min/max 为 dump 垃圾值，
  本轮不作为指标验收样本）。
- 修复 2 · lengthScale 口径统一：新增 `rendererLengthScale()`，负值按「镜像 + |ls| 拉伸」保留，
  仅非有限值/0 回退 1；`transformedMesh` 与 StretchedBillBoard 长轴倍率共用，消除同字段两处口径漂移。
- 修复 3 · Unity 欧拉顺序：`Transform.localEulerAngles` 是 ZXY，`object.rotation` 从 XYZ 改 'ZXY'。
- 修复 4 · RenderAlignment.Local/World 朝向：three.quarks 的 BillBoard 顶点着色器强制朝相机，
  无法表达 Unity 的 Local 对齐。这类 Billboard 层改走 Mesh 渲染路径，装配包内真实网格；
  Blender/FBX 导出的网格原生薄轴才是运行时朝向（api `meshBounds` 把平面统一记成 XY，
  再按它做轴置换会把躺平的符文环立成正圆）；Unity 原生 Billboard 下 `lengthScale` 不生效，
  且粒子 size 是直径（`meshBounds.size=[2,2,0]` → 半宽 1，直接取最大轴会放大一倍）。
  导出 `shouldRenderAsMesh()`，`engine.ts` 的网格异步就绪门控与桥接层同源，
  避免该层在 FBX 加载完成前建成默认平面。
- 验证：`npm run typecheck` exit 0；`npm run build` ✓ 221 modules；`qa-trace` 无出处 22 / diff 0（不变）。
  holy rune solo cam46 8 帧聚合（1024²，seed 1234）：
  bright bboxW **0.4690** / bboxH **0.0460** vs Unity 0.4480 / 0.0520（修复前 0.449 / **0.450**，约 8× 过大），
  L1 **0.3546**（修复前 0.7227，−51%）；blue bboxW **0.4770** / bboxH **0.0530** vs Unity 0.4830 / 0.0550，
  L1 **0.4847**（修复前 0.9095，−47%）。peak 0.1776 / 0.1765 vs Unity 0.4334 / 0.5563 仍偏暗，
  归缺口 2 颜色幅度消费链。`aoe_spear_sword_blue` 满幅 StarDust 残留消失（Unity 参考帧本就无满幅板），
  L1 2.6767→0.8058；embers / deathice / mini_shock 的 r30→r31 指标差异经 HEAD 全回退对照
  （原始源码抓 embers L1 同为 2.0716）确认是抓帧环境基线漂移，非本轮代码退化。
- 修复 5 · 着色器编译：`particles.ts` 自定义片元用了 GLSL ES 不存在的 `saturate()`（本 shader
  未 include three 的 `<common>` 宏），`aoe_spear_sword_blue` 抓帧时报 `VALIDATE_STATUS false`
  且整层静默消失。改成等价 `clamp(dot(...), 0.0, 1.0)`，typecheck 通过；修复后需复抓该 preset 确认无页面错误。

### 14.11 r32 颜色链收口复核（2026-11-28，未改源码）

- 目标：接续 §14.10 遗留的颜色幅度缺口（rune peak .18 vs Unity .43–.56、embers Flecks maskMean .061 vs .325）。
- 运行时探针（`__fastvfx_store` / `__fastvfx_engine`）回读 holy bright rune 层：
  `doc.brightness=1.4`（前端中立默认）、`renderMode=Mesh`、`MeshBasicMaterial`+Additive、`map=null`；
  活粒子 `p.color=[0.820755,0.429069,0.10453,1]`（亮度 **0.489**，等于 colorOL 真值），
  `colGen` 为 Gradient（color 恒 [0.82,0.43,0.10]、alpha 键 0→1→1）；`ColorOverLife` 语义正确（乘 startColor）。
- 逐项排除（均非可安全修复的代码 bug）：
  1. `gradientOf` colorLife 分支不消费 `brightness`/HDR `k` —— 正确：`brightness` Unity 无字段（qa-trace 无出处 22 之一），
     消费它等于造系数；HDR 三色带 `c_WhiteColor=[8,...]` 由 `userRamp=0` 在 Unity 侧休眠（MatProbe 实测），非峰值源。
  2. `stops[].k` 在转换器恒为 1 —— 与 userRamp=0 一致，非漏接。
  3. Mesh 路径 `iColor` 探针读到全 0 —— 是 quarks 批布局在渲染间隙的瞬态，非丢色（rune 走 `rt.qs` quarks 后端，非自研 particle）。
  4. `StartColor*` 生成器实例级 `idx=memory.length` —— 与 vendor `ColorRange` 同范式：每粒子 memory 独立且按固定顺序 startGen，布局稳定，无越界。
  5. dark rune 层双侧空帧 —— Unity 参考 8 帧 cover 全 0、peak 0.0314，**我方空帧是正确行为**，从缺口 8 消项。
- 唯一明确的功能缺口：`doc.mat.softFade`（`f_SoftFadeFactor` 真值，全库 129 种取值、3860 层=1 / 5621 层=0.1 / 1185 层=0）
  被转换器导出但桥接层 `softParticles:false` 硬编码、引擎无 `depthTexture`。接通需给 composer 加 DepthTexture prepass，
  属独立功能改动；本场景无遮挡几何、软粒子 fade 恒 1，视觉收益为零，本轮未接。
- 结论：颜色链字段层面已全部闭合，剩余 peak/cover 差距为导出贴图亮度/覆盖率与未导出的软边行为所致（§14.7 早有定论），
  不抬亮度、不改系数、不改源码。门禁 qa-trace 1834 行 diff 0 / 无出处 22（不变）。

### 14.12 r33 软粒子（_USESOFTALPHA / f_SoftFadeFactor）真值链接通（2026-11-28）

- 范围：改 `src/core/quarksBridge.ts`、`src/core/engine.ts`，零真值数据改动、零系数造数。
- 真值：Unity UberFXSG `SG_SoftParticle`（`docs/uberfxsg.hlsl:679`）实为相机深度软粒子，
  `fade = clamp((sceneDepth_eye − particleZ_eye)/max(0, _SoftFadeFactor), 0, 1)`，
  由 `_USESOFTALPHA` keyword 门控。旧账本 r10「非相机深度 soft particle」的说法与源码矛盾，以 HLSL 为准。
  全库 `softAlphaKeyword=true` 8475 层（其中 sf>0 8472 层）；转换器早导出 `kw`（含 keyword）与 `softFade`（=f_SoftFadeFactor）。
- 桥接层：`softParticles = softFade>0 && kw 含 _USESOFTALPHA`；`softNearFade=0`、`softFarFade=softFade`。
  这样 quarks 的 `fade = saturate((viewDepth − linearDepth)/softFade)` 与 Unity 同式。
- 引擎层：新增独立 depth RT（带 DepthTexture，UnsignedInt/DepthFormat，随画布 resize），
  `renderDepthPrepass()` 临时隐藏 quarks/编辑器辅助物 + `scene.overrideMaterial=MeshDepthMaterial`，
  只把会遮挡的不透明几何写进 depthTexture；无几何处 clear=1.0（far）→ fade 退化为 1，粒子不变。
  门控：仅当 quarks.batches 有 `SOFT_PARTICLES` define 的 batch 时才 prepass + setDepthTexture，
  其余 preset 零开销。setDepthTexture 幂等（uniform 比对后才赋值）。
- 验证：`npm run typecheck` exit 0；`npm run build` ✓221 modules；`qa-trace` 1834 行 diff 0 / 无出处 22（不变）。
  运行时探针（mini_shock_nova_buff）：11 batch 中 3 个有 SOFT_PARTICLES define，3 个全部持有有效 depthTexture，
  renderer.depthTexture 与 depthTarget 均在位，无 shader 编译错误。
  8 帧回归对比：7 个 preset 中 6 个 L1 delta=0.0000，mini_shock 1.2274→1.2282（+0.0008，重抓稳定值，属抓帧基线微差非退化）。
- 说明：纯 VFX 预览无遮挡几何，软粒子 fade 恒 1，本轮视觉零变化；功能链已就位，加入遮挡模型后即生效。
  gow peak 差不由软粒子解释，仍归贴图/并发 parity 缺口。

### 14.13 r34 TAS 帧索引归一化修复（2026-11-28）

- 范围：改 `src/core/unityDocFromApi.ts` / `src/core/types.ts` / `src/core/quarksBridge.ts`，零真值数据改动。
- 真值：全库 4676 个启用 TAS 的系统里 `frameOverTime` 与 `startFrame` 的所有 `constant/min/max/keys.v`
  均 ≤1（无例外），即 api dump 导出的是**归一化相位**而非帧号；Unity 手册明确 `rowMode` 只在
  `animation=SingleRow` 时生效，`WholeSheet` 必须按整张图集推进。
- 旧实现：`floor(startFrame)` 把 `[0,0.9999]` 随机起始帧全压成第 0 帧；`frameOverTime` 只映射到列，
  5×5 WholeSheet 实际只在随机选中的一行里播 5 帧。新实现：`phase=(start + f·cycles) % 1`，
  `span = WholeSheet ? cols·rows : cols`，`frame = row·cols + floor(phase·span)`；`animation` /
  `timeMode` 由转换器从 api 原样带进 `render.flipbook`，类型定义同步补齐。
- 验证：`npm run typecheck` exit 0；`npm run build` ✓221 modules；`qa-trace` 1834 行 diff 0 /
  无出处 22（不变）；`qa-seed-state` simple_flames 8 帧 `TOTAL system-frame diffs=0`。
- 8 帧 1024² seed1234 对照（Unity cam46 / 旧我方 / 新我方）：
  `simple_flames` cover .3870/.1231/**.0814**、peak .9040/.2283/.2300、bboxW 1.0000/.4805/.4053；
  `vortex` cover .0121/.0012/.0011、bboxH .1094/.0557/.0547；
  `mini_shock` cover .2058/.0508/**.0566**、peak .9968/.6034/.6085；`embers` 基本不变。
- 判定：语义修复本身坐实（随机起始帧与整张图集推进已按真值生效），但 `simple_flames` / `vortex`
  的 cover 未因此改善、反而略降——说明这两项的缺口仍是贴图/颜色幅度链（§8 缺口 2/7），
  不是帧索引选错。不因指标变差就回退语义修复，也不借机造系数凑亮度。

### 14.14 r35 `_AlphaOverridePanning` AO 遮罩滚动真值链接通（2026-11-28）

- 范围：改 `src/core/unityDocFromApi.ts` / `src/core/quarksBridge.ts` /
  `src/vendor/quarks/three/SpriteBatch.ts` / `src/vendor/quarks/three/shaders/particle_frag.glsl.ts` /
  `src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts` / `src/core/engine.ts` / `tools/qa-trace.mjs`，
  零真值数据改动。
- 真值：Unity `_AlphaOverridePanning` 是 AO 遮罩贴图的滚动速度，HLSL 采样为
  `TilingAndOffset(IN.uv0.xy, (1,1), TimesParams.x × panning)`（`docs/uberfxsg.hlsl` L1034-1040），
  即 `aoUV = uv0 + panning × time`。旧实现用 `texture2D(uAlphaMap, vRawUv)` 裸采样，完全不滚动。
- 数据面：全库 `_USEALPHAOVERRIDE` 材质 6914 个，其中 `alphaOverridePan` 非零 283 个（131 个预设），
  取值 `[0,-0.1]`×65 / `[0,1]`×46 / `[0,-0.25]`×29 等；`_MainTex` 为空时 Unity 把 AO 遮罩当主体
  （前端 texelAlpha 路径），此时 pan 应滚动主贴图 uv。
- 实现：转换器带出 `mat.alphaOvPan`；`uberfxOf` **按 `_USEALPHAOVERRIDE` keyword 门控**后写入
  `userData.uberfx.alphaOvPan`（keyword 未开的几何盾层字段非零但 Unity 分支不生效，不能误滚动）；
  SpriteBatch 绑定 `uAlphaOvPan` + `uAlphaOvTime`，pan 非零才开 `UBERFX_AOPAN`；
  shader 双路径：有 `UBERFX_ALPHAMAP` 时叠加到 `aoUv`，texelAlpha（无第二贴图）时叠加到主贴图 `mapUv`；
  engine `syncUberfxTime` 逐帧把 `uAlphaOvTime` 对齐到 seek 时间。
- 验证：`npm run typecheck` exit 0；`npm run build` ✓221 modules；`qa-trace` 1845 行（+11 = 新增
  `mat.alphaOvPan` 全「一致」）diff 0 / 无出处 22（不变）。
  - 功能：`arpg_arcane_aura`（kwAO=true、pan=[0.1,0.1]、Ring_Runes billboard）→ `UBERFX_AOPAN` + `uAlphaOvPan=[0.1,0.1]`，
    `uAlphaOvTime` 随 t=0/2/5 精确为 0/2/5；t=0 与 t=4 截图渲染正常、无黑块。
  - 零退化：主回归 6 preset（holy/simple_flames/vortex/embers/curse_debuff/deathice）`AOPAN` batch 全 0；
    holy 的 `Geometric_Shield_Border_Add_soft` pan=[0.2,0] 但 kwAO=false，门控后正确地不开启（修掉首版误开）。
- 已知边界：AO pan 层若走 Trail 渲染（`TrailBatch`，如 blood_cross 的 Icicle 拖尾）不消费 uberfx，
  本次修复不覆盖——属既有 Trail 通路缺口（§5），非本次引入。

### 14.15 r36 Trail 通道接入 UberFXSG 材质语义（2026-11-28）

- 背景：`TrailBatch.rebuildMaterial` 原来只接 `map` / `alphaMap` 两件事，完全不读 `userData.uberfx`。
  全库 393 个 Trail 系统（165 个 preset）里 190 个带 `_USEALPHAOVERRIDE`、191 个带 `_USESOFTALPHA`，
  这些层在 Unity 里和面片层共用同一套材质语义，在我方拖尾通路上则整段失效
  （通道掩码、`_AlphaOverride` 抠形 + 滚动、`_DetailNoise` 扰动/抠洞、材质 alpha、软粒子全丢）。
- 材质归属复核：Unity 预制体里 `m_TrailMaterial` 在全部 `ParticleSystemRenderer` 序列化块中都不存在
  （`grep -rn m_TrailMaterial --include=*.prefab` 为空）→ 拖尾回落到 renderer 的 `material`，
  所以用 `doc.mat` 的 uberfx 真值渲染拖尾是 Unity 侧真实行为，不是张冠李戴。
- 结构：把装配抽成 `src/vendor/quarks/three/uberfxMaterial.ts`
  - `applyUberfx(defines, uniforms, uf)`：材质 alpha/clip/Fresnel、通道掩码、AO 贴图与 AOPAN、扰动、抠形；
  - `applySoftParticles(settings, defines, uniforms)`：`SOFT_PARTICLES` + `softParams`/`depthTexture`/`projParams`
    与相机 near/far 注入（返回 `onBeforeRender`）。
  - SpriteBatch 收敛为调用这两个函数（行为不变，`.vfx/tmp` 前后像素差 ≤34/765、frame0 全等）。
  - 新增 GLSL 声明块 `shaders/chunks/uberfx_pars_fragment.glsl.ts`，`particle_frag` 与 `trail_frag` 共用，
    避免"define 开了、uniform 没声明"的编译错误（首版 trail 就踩了这个：DISSOLVE/DISTORT 变量未声明）。
- Trail 侧：`TrailBatch` 调 `applyUberfx` + `applySoftParticles`，强制 `UBERFX_NO_FEATHER`
  （Unity 颜色链无"贴片边缘按 UV 羽化"，拖尾的 vUv 横跨整条丝带，羽化会削掉两端与边缘）；
  `trail_frag` 在 `UBERFX` 或 `USE_MAP` 时走 `tile_fragment`，末尾接 `soft_fragment`；
  `trail_vert` 接 `soft_pars_vertex` / `soft_vertex`（放在 `mvPosition` 之后）。
- 验证：
  - `npm run typecheck` exit 0；`npm run build` ✓221 modules；`qa-trace` 1845 行 diff 0 / 无出处 22（不变）。
  - blood_cross：13/13 trail batch 带 `UBERFX`+`UBERFX_CHANNEL`(+7 带 `UBERFX_ALPHAMAP`)，
    13/13 软粒子 batch 拿到有效 depthTexture；前后差异图集中在竖直拖尾丝带上（2993/6042 px），
    证明改动落在拖尾而不是面片。
  - define 隔离实验（blood_cross t=2.6，裁中央丝带区）：full 0.0535 / noDissolve 0.0544 / noDistort 0.0547 /
    noAO 0.0548 / noChannel 0.0763 / noUberfxAll 0.0726 → 主贡献是通道掩码（HLSL L549-559 是无 keyword
    门控的逐分量乘），与本轮语义一致；AOPAN/DISSOLVE 在该层贡献可忽略。
  - 主回归：embers（纯面片）meanLum .0362→.0362，帧 0 像素全等；mini_shock cover .0508→.0566（与 r34/r35 同档）；
    vortex peak .2874→.2277（拖尾通道掩码生效，Unity .8137 仍差在颜色幅度链）；deathice 指标不变（该 8 帧拖尾极小）。
- 遗留边界：`_USEUVOFFSET`（Unity 用 uv1.rg 叠加到 uv，导出端无 uv1 真值）与 `mapTransform`
  在拖尾 UV 上不生效，仍按原口径记为缺口；Trails 的 4 条曲线轨（lifetime/width/colorOverTrail）不在本轮范围。

### 14.16 r37 Trails 逐点语义：widthOverTrail / colorOverTrail / sizeAffectsWidth / inheritParticleColor（2026-11-28）

- 背景：r36 把材质语义接进拖尾通路后，拖尾几何仍是"宽度=粒子尺寸、颜色=粒子色沿整条丝带恒定"。
  Unity TrailModule 有三个逐点语义没接：`widthOverTrail`（沿长度的宽度倍率）、`colorOverTrail`
  （沿长度的 RGBA 倍率），以及两个开关 `sizeAffectsWidth` / `inheritParticleColor`。
  账本口径下受影响面：全库 275 个启用拖尾系统（107 个 preset）中，
  **197 个 widthOverTrail 非中性**（常数实测 0.14 / 0.22 / 0.35 / 2.5 / 3 / 5 / 6 / 8，最长 8×）、
  **45 个 sizeAffectsWidth=false**、**83 个 inheritParticleColor=false**、**160 个 colorOverTrail 非恒等渐变**。
  剔除"逐尾随机"模式（见下）后可接 **256 个系统**：其中 178 个非中性宽度、45 个 `sizeAffectsWidth=false`、
  68 个 `inheritParticleColor=false`、178 个 Gradient 色轨。
- 求值方向（关键口径）：Unity 沿拖尾长度求值 **t=0 在头部（最新点，贴着粒子）、t=1 在尾部（最旧点）**。
  两条独立证据：① 全库 47 个带 alpha 键的 colorOverTrail 中 39 个 alpha 随 t 递减、仅 8 个递增
  （尾迹向尾部淡出）；② `3_mana_laser_thingy` 的 `mat_GOW_Flare_Cross_Add` 组合为
  "头部窄+亮、尾部宽+透明"（width 0→1、alpha 1→0），只有 t=0=头部时几何与亮度才自洽。
- vendor 侧现状：`BaseTrailBatch` 顶点里 `i=0` 是**最旧点**（`Particle.update()` 用
  `previous.push()` 追加在队尾，`previous[0]` 是队首），所以映射取 `tt = (n-1-i)/(n-1)`。
- 实现（不改真值数据）：
  - `src/core/quarksBridge.ts`：`trailsGate` 命中后把 `trails.widthOverTrail` / `trails.colorOverTrail`
    两条真值轨烘焙成 33 点 LUT（纯 `number[]`，JSON 安全，材质 clone 不丢），挂在
    `material.userData.trailShape = {width, color, sizeAffectsWidth, inheritParticleColor}`。
    vendor 几何层不能引 core 的曲线求值器，这是唯一不破坏分层的落点。
  - `src/vendor/quarks/three/BaseTrailBatch.ts`：逐顶点按 `tt` 线性插值取宽度倍率与 RGBA 倍率；
    `sizeAffectsWidth=false` 时宽度基数取 1（Unity 拖尾基准宽度）而非粒子尺寸；`inheritParticleColor=false`
    时基色取白。三个开关都缺省为"旧行为"，材质上没有 `trailShape` 时走原代码路径。
  - 回归开关 `?legacyTrailShape=1`（与 `?legacySize=1` 同范式，只读 URL、不进 RNG 流）关掉整条链路做 A/B。
  - **逐尾随机模式本轮不接**（`TwoConstants`/`TwoCurves` 宽 19 个、`TwoColors`/`TwoGradients` 色 14 个）：
    Unity 每条拖尾在生成时抽一个随机槽整条共用，vendor 的 `TrailParticle` 没有该槽位，只能中点取样。
    实测中点取样在 vortex 上把 bboxW 从 .1943 抬到 .5225（Unity cam46 .2695）、peak .2277→.1291
    （Unity .8137），比不接更远离真值 —— 按硬约束 5「不造系数」整链退回旧行为，登记缺口 12。
    19 个系统因此保持 r36 状态（宽度=粒子尺寸、颜色=粒子色）。
- 验证：
  - `npx vue-tsc --noEmit` 0；`vite build` ✓（1469.01 kB）；`qa-trace` 1845 行 `diffs:0`、无出处 22（不变）。
  - 运行时探针（CDP，seed 1234）：`holy_trail` 的 `FuzzAdd` 拖尾批次 `hasShape=true`，
    color LUT 头 `[0.472,0.295,0,0.173]` → 尾 `[0.047,0,0.008,0]`；实际顶点里 `i=0`（最旧点）采到
    尾部值 `[0.047,0,0.008,0]`、向头部渐亮 —— 方向与 Unity 口径一致。
  - `blood_cross_explosions` 的 `Icicle_Mat_ic_add_soft` 层：`sizeAffectsWidth=false` + `widthOverTrail=3`，
    顶点宽度 3.6（=1×3×objectScale1.2）；旧口径下该层宽度 = 粒子尺寸 0.1×1.2 = 0.12，**差 30×**。
  - A/B（同 seed 同帧，`?legacyTrailShape=1` 对照）：blood_cross 4 帧中 frame0 差 3276 px、
    frame1 差 17142 px（maxdiff 20–53/255）、frame2/3 全等（粒子已死）；指标 cover .0153→.0113、
    maskMean .2263→.2317、peak/bbox 不变。holy_trail 4 帧字节全等（拖尾层被上层亮层盖住，属预期）。
  - 零退化：`vortex` 8 帧逐帧 `diffPx=0`（随机模式整链退回旧行为，唯一带 Unity 参考帧的拖尾重 preset
    与 r36 完全等价）；`deathice_tripleconefrezing` 8 帧逐帧 `diffPx=0`（15 个拖尾系统在这些帧无可见贡献）。
- 遗留边界（仍登记在缺口表）：逐尾随机模式（`TwoConstants`/`TwoCurves`/`TwoColors`/`TwoGradients`，19 系统）
  待 vendor 补 per-trail 随机槽后接；`trails.colorOverLifetime`（逐点 age 渐变）、`ribbonCount>1`、
  `minVertexDistance`、`textureScale`、`dieWithParticles`、`sizeAffectsLifetime` 仍未接。
  另记：`inheritParticleColor=false` 时 Unity 基色是"白 × 材质 `_Color`"，我方拖尾 shader 尚无材质色通道，
  本轮按白处理（材质色缺失是既有缺口，不在本轮范围）。


### 14.17 r38 `uv0.zw` 就是 Custom1：颜色亮度乘子 + erosion 窗口接通（2026-11-28）

- 背景（接 §14.10 / r37 的未闭合项）：r37 把 `_DetailDisolveChannel` 补进导出后，embers 单帧峰值
  0.08→0.475，但 aoe_spear / curse_debuff / vortex 三个 preset 的 peak 反而回退。当时给片元的实现是
  `alpha *= smoothstep(range.x, range.y, noise)` —— **结构不对**：Unity 的阈值被逐粒子属性推着走，不是常量。
- 取证 1（HLSL 结构）：`docs/uberfxsg.hlsl` L993-1019
  `t0 = range.x + (range.y − range.x)·(uv0.w − 1)`、`t1 = t0 − range.x`、`a *= saturate(smoothstep(t0,t1,noise))`。
  即 erosion 的上下沿随 `uv0.w` 平移，`range=[-0.25,1]` 展开后窗口从「不抠形」一直推到「整片抠掉」。
- 取证 2（uv0.zw 是什么）：新建 `Assets/Editor/CustomDataProbe.cs` 直接读
  `ParticleSystemRenderer.GetActiveVertexStreams` 与 `GetCustomParticleData`，实测这些粒子渲染器启用的是
  `Position,Normal,Color,UV,Custom1XYZW`（**没有 UV2**），而 Unity 把 Custom1 绑到 `TEXCOORD0.zw`
  （文档口径：UV→TEXCOORD0.xy、UV2→TEXCOORD0.zw；没有 UV2 时该槽位给 Custom1）。于是：
  - `uv0.z` = Custom1.x → HLSL L967-970 `表面RGB × (uv0.z + 1)`（亮度乘子）
  - `uv0.w` = Custom1.y → HLSL 上的 erosion 阈值驱动
  - Custom Data 模块是**按归一化寿命生成的曲线**（`Curve` / `TwoConstants` / `Constant`），
    例：`Flecks_Shiny_Additive` c0=`Curve×25 [[0,1],[1,0]]`、c1=`Curve×2 [[0,0.5],[1,1]]`。
    这解释了 embers 的 Unity 参考帧为什么是过曝白（G≡R、peak 249）——材质本身把亮度放大了最多 26 倍。
- 旁证（说明这条链不是可选装饰）：`-vfxMatProp "_Disolve_Fade_Range=-1000:-999:0:0"`
  把 erosion 强推成恒 1 后，aoe_spear / mini_shock / vortex 有 26%~80% 的像素变化（embers 只 0.7%）。
  erosion 确实在起作用，不能直接删；同时说明此前那版「静态 smoothstep」在幅度上完全跑偏。
- 实现（数据 → 运行时全链）：
  1. `Assets/Editor/BatchRenderVFX.cs`：`DumpSystems` 新增 `customData` 块（`enabled/mode1/comp1/custom1[4]`），
     分量用 `CdCurve()` 导出 —— 必须带 **主曲线 `curve`**：`mode=Curve` 时键在 `curve` 上，`curveMin` 是空的，
     只导 minCurve 会得到一条空曲线（首版就踩了这个坑）。
  2. `src/core/types.ts`：新增 `Custom1Component` / `Custom1Track`，`ParticleDoc.custom1`。
  3. `src/core/unityDocFromApi.ts`：`custom1Component()` 把 dump 的 MinMaxCurve 折成
     `{mode, constant, constantMin/Max, multiplier, keys[[t,v]]}`（`curve` 优先、老 dump 回退 `curveMin`）。
  4. `src/core/quarksBridge.ts`：`bakeCustom1()` 把 x/y 各烘成 33 点 LUT，挂到 quarks 系统的
     `uberfxCustom1`；`Curve` 线性插值、`TwoConstants` 取中值、`Constant` 取常数。
  5. `src/vendor/quarks/three/BatchLayouts.ts`：6 个布局全部追加 `custom1`（vec2）：
     billboard stride 12→14、stretched 16→18、mesh 16→18，半精度布局同步（8→10 / 12→14）。
  6. `BaseSpriteBatch.update()`：逐粒子按 `age/life` 线性采样两条 LUT 写进实例缓冲；
     没有 LUT 的系统写 `(0,0)`（= ×1、erosion 窗口落到噪声下界之外，与 Unity「未启用 Custom1 流」等价）。
  7. `tile_vertex` / `tile_pars_vertex` / `tile_pars_fragment` / `tile_fragment`：
     `diffuseColor.rgb *= (vCustom1.x + 1.0)`（在 `× VertexColor.rgb` 之后，对齐 HLSL 顺序）；
     erosion 改成 `dT=vCustom1.y−1`、`dE0=range.x+(range.y−range.x)·dT`、`dE1=dE0−range.x`，
     手写 `clamp((noise−dE0)/(dE1−dE0))` 再 `m*m*(3−2m)` 复刻 HLSL smoothstep（`range.x>0` 时边缘反向也成立）。
- 数据侧：重新 dump 了回归用到的 8 个 api 文件（`embers` / `simple_flames` / `vortex` /
  `deathice_tripleconefrezing` / `10_mini_shock_nova_buff` / `4_aoe_spear_sword_blue` /
  `5_curse_debuff` / `curse_debuff`）。注意 `curse_debuff` preset 的 canonical 是 **Necromancy 版
  `Curse_Debuff.prefab`**（不是 `5) Curse Debuff`），只更新后者时该 preset 读到的仍是空 customData ——
  这是「改了代码没生效」的典型陷阱，已按 `unity-api/manifest.json` 的 canonical 逐条对齐。
- 验证（1024²、8 帧、`?seed=1234`、cam46 参考帧；peak / maskMean / cover 为 8 帧均值）：
  | preset | peak 前→后 (Unity) | maskMean 前→后 (Unity) | cover 前→后 (Unity) |
  |---|---|---|---|
  | embers | 0.457→**0.927** (0.919) | 0.150→**0.333** (0.325) | 0.0020→0.0039 (0.0072) |
  | simple_flames | 0.392→**0.913** (0.904) | 0.081→0.162 (0.282) | 0.059→0.118 (0.387) |
  | mini_shock | 0.613→**0.966** (0.997) | 0.081→0.083 (0.246) | 0.177→0.194 (0.206) |
  | aoe_spear_sword_blue | 0.496→0.634 (0.950) | 0.156→0.241 (0.431) | 0.0058→0.0065 (0.0021) |
  | curse_debuff | 0.194→**0.446** (0.666) | 0.099→0.135 (0.097) | 0.0021→**0.0112** (0.0127) |
  | deathice（拖尾） | 0.159→0.188 (0.820) | 0.044→0.055 (0.182) | 0.0091→0.0030 (0.0018) |
  | vortex | 0.195→0.178 (0.814) | 0.097→0.095 (0.260) | 0.0065→0.0044 (0.0121) |
  「前」= r37 那版（静态 erosion、无亮度乘子）。embers / simple_flames / mini_shock / curse 的峰值
  从「差 2~4 倍」收敛到「差 0~2%」，说明 ×(Custom1.x+1) 就是 embers 缺的那 2× 与 curse 缺的那颗亮核。
- 门禁：`npx vue-tsc --noEmit` 0；`npx vite build` ✓（1473.09 kB）；`node tools/qa-trace.mjs`
  1845 行 `diffs:0`、无出处 22（不变）。
- 抽查（不在 7 个回归集内）：`holy_buff_crystals_aoe` peak **0.728**（Unity 0.941；§5 记 r31 时 0.341），
  cover 0.159 vs Unity 0.068 —— 峰值靠亮度乘子追上来了，「偏满」仍在（既有几何缺口，非本轮引入）。
- 遗留（登记缺口）：
  1. **拖尾通路未接**：`trail_frag` 无 `vCustom1`、`BaseTrailBatch` 也不写该属性 → deathice 的
     `trail_SHINY_1` 等层仍缺 `×(x+1)`，这与它 peak 0.188 vs Unity 0.820 的差距一致。
  2. **vortex 四层整层缺失**（`Water_Vortrex_Fill_2__Add/_Alpha/_rings_Add/_Edge_Add`，mode=mesh）：
     它们引用的 mesh guid `c3e4714d…` 不在 `public/unity-presets/meshes/index.json`（161 个已索引）里，
     `getMesh` 拿不到 → `syncQuarks` 早退，永远不建系统。要补得先把该 FBX 导成 bin。
  3. **全库未重导**：只重导了回归这 8 个 api 文件；其余 676 个 dump 仍无 `customData`（缺字段时
     `bakeCustom1` 返回 null，行为等于「无 Custom1」，不会画错）。补齐需整库重跑 `DumpSystems`（含写盘 ~343MB）。
  4. `TwoConstants` 按中值取（无逐粒子稳定随机槽）；曲线插值是线性（Unity 默认 Hermite），
     键间曲率大的曲线会有小偏差。
  5. `_Disolve_Fade_Range` 仍未进 api dump（只在 MatProbe allProps 里），桥接层缺省 `[-0.25,1]`；
     对非该值的材质，erosion 窗口会整体偏移。

### 14.18 r39 补齐 28 个缺失网格：Mesh 层从「静默不建」到 100% 可建（2026-11-28）

- 起点（缺口 14）：vortex 的 4 个 `Water_Vortrex_Fill_*` 层整层不建，`getMesh()` 返回 undefined
  → `engine.syncQuarks` 早退。r38 只把这条记成「vortex 一家的 mesh 资产缺失」，实测后是**全库系统性问题**：
  - 全库 684 个 api dump 里，`render.mesh` 有 **148 个不同名字**，运行时 `meshes/index.json` 只索引了 143 个（`count` 标 161，实际 key 143/含重复文件）；
  - 缺失 **28 个名字**，被 **947 个系统**引用。头部：`CaracolSphere` 430、`RadialUV_WithPoles` 140、
    `Cylinder.001` 73、`RadialUV_WithPolesDense` 73、`RingRotation` 32。
  - 这正是 `holy_buff_crystals_aoe` / vortex 这类「几何偏少、偏暗」的另一半原因（r38 之前只解释了亮度）。
- 根因三条，都不是「资产不存在」：
  1. **导出器只吃 FBX**：`tools/unity-meshes.mjs` 的循环第一行就 `if (!pn.endsWith('.fbx')) continue`，
     而 14 个缺失网格是独立的 Unity **Mesh 资产**（`Assets/Piloto Studio/Models/*.asset`，65KB 的 YAML），
     例如 `c3e4714d…/pathname` = `RadialUV_WithPolesDense.asset`。它们从来没被导出过。
  2. **同名不同网格**：`Cylinder.001` 既有独立 `.asset`（47 顶点、0.36×0.41×1.2 的筒）也有 FBX 子网格
     （`Slash_Complete_Circle_64_.fbx`，195 顶点、5.39×5.39×0.15 的薄盘）。按名字找必然拿错，
     第一次合并就踩了：`Cylinder.001` 的 span 与 dump 的 `meshBounds.size` 差 8 倍。必须按
     `render.meshGuid` 反查资产（`AssetDatabase.GUIDToAssetPath` + `LoadAllAssetsAtPath` 里按名挑）。
  3. **内置图元没有 guid**：`Quad` 的 `meshGuid` 是全 0（Unity 内置 Quad），只能合成，
     真值取 dump `meshBounds`：size=[1,1,0]、XY 平面、法线 −Z。
- 实现：
  1. `VFXRef/Assets/Editor/MeshExport.cs`（新增，Unity 侧权威口径）：三种取网格方式
     `-mxAll`（扫 `Assets/Piloto Studio` 下 t:Mesh）/ `-mxNames` / `-mxMap "name=guid,…"`，
     产物与 `unity-meshes.mjs` 字节级一致（**注意头部是 12 字节**：u32 顶点数 + u32 索引数 + 4 字节 padding，
     首版只写了 8 字节，读取端按 12 解析会整体错位 4 字节 —— 表现是「包围盒像是 xyz 循环置换」，
     这个假象排查掉一整轮）；同时输出 `<dir>/meshes-unity.json`（verts/tris/bounds/guid/source）。
  2. `tools/unity-mesh-asset.py`（新增，无 Unity 时的兜底）：直接解 Unity YAML Mesh ——
     `%TAG !u!` 指令必须保留（否则 `!u!43` 句柄未定义），用自定义 Loader 注册
     `tag:unity3d.com` 前缀的 multi_constructor；`m_Channels` **数组下标就是 channel 号**（没有 channel 字段）；
     顶点数据是 interleaved 的 `_typelessdata`（hex），按 `offset/format/dimension` 解。
     实测 14 个 `.asset` 的顶点数与 span 与 Unity 侧**完全一致**（`RadialUV_WithPolesDense` 465 顶点、
     span [0.904,0.902,0.0] 对上 `meshBounds` [0.9,0.9,0]）。
  3. `tools/merge-unity-mesh-export.py`（新增）：按名字合并进 `meshes/index.json`
     （`meshes[name]` + `byGuid[guid]`），文件名沿用 `<slug>_<guid前6>`；已存在默认跳过，
     `--force` 覆盖（用于 guid 口径的纠正）；内置 `Quad` 由它合成。
- 结果：
  - 索引 143 → **171** 个网格，缺失名字 **28 → 0**；`public/unity-presets/meshes` 283 → 310 个 bin（48MB）。
  - 运行时抽样：`vortex` 的 4 个 `Water_Vortrex_Fill_*`、`aoe_spear` 的 34 个 mesh 层、
    `holy` 的 67 个 mesh 层 **全部 `rt.qs` 存在**（此前 vortex 那 4 层连 `qs` 键都没有）。
  - 指标（1024²/8 帧/seed1234/cam46，reg3=补网格前，reg4=补网格后）：
    | preset | peak reg3→reg4 (Unity) | maskMean | cover | meanLum |
    |---|---|---|---|---|
    | vortex | 0.178→**0.635** (0.814) | 0.095→**0.298** (0.260) | 0.0044→**0.0113** (0.0121) | 0.0197→0.0221 (0.0233) |
    | 其余 7 个 preset | 逐位相同 | 相同 | 相同 | 相同 |
    即这次改动**只动此前整层缺失的那一类**，没有波及已标定的层。
  - 视觉抽查：vortex 第 3/6 帧与 Unity 参考帧形状、朝向、直径一致（青色水平涡环），
    此前是完全空白；`rock_cluster_explosions`（24 处 CaracolSphere）无异常实体块或侧立薄片。
- 顺带：`docs/unity-probe/regression-capture.mjs` 的预期对象数原本硬编码在 `EXPECTED` 表里，
  表外 preset 直接判「对象数不符」中止；已加 `EXPECTED_OBJECTS=<n>` 环境变量覆盖（缺口 16 的处置）。
- 追加坑（合并阶段）：**slug 也会撞**。`Pyramid_Base`（`Pyramid - Copy.fbx`，162 顶点）与
  `Pyramid Base`（`.asset`，40 顶点）slugify 后同为 `pyramid_base_84943a`，后者直接把前者的 bin 覆盖，
  索引里两条记录指向同一个文件（前一版还因此让 `Pyramid_Base` 读到 40 顶点的几何）。
  合并脚本已改成「目标文件名被**别的**网格占用就加 `_2` 后缀」，并补了一条全量自检：
  171 条记录的文件名唯一、且每个 bin 的 u32 顶点数与索引元数据逐条相等。
- 遗留：
  1. `meshes/index.json` 的 `count` 字段历史口径是「写出的 bin 数」，与 `meshes` key 数（171）不一致；
     `parseMeshBuffer` 不读它，暂不修。
  2. 新补的 26 个网格来自 Unity 导出（已是 Unity 朝向，`thinAxis` 与 `meshBounds` 一致 → `alignMeshAxis` 不旋转），
     旧 143 个仍来自 FBX（Z-up，靠 `alignMeshAxis` 绕 X 补 90°）。两条通路共存是刻意的：
     整库重导会把已标定的层全部位移，风险远大于收益。
  3. `Skull.002`（2333 顶点）与 `Quad` 已在索引里，但引用它们的层是否视觉正确只做了静态核对（bounds 对齐），
     没有 Unity 参考帧可对比（这 8 个 preset 之外没有参考帧）。

### 14.19 r40 库级 Custom1 语义补齐：离线 YAML 侧表替代整库重导（2026-11-28）

- 起点：r38 把 `× (Custom1.x + 1)` 与 Custom1.y 驱动的 erosion 接通，但**只有回归那 8 个 api 文件带
  `customData`**（缺口 15）。全库 17728 个系统里 **17314 个**（97.7%）的 dump 没有这个块 →
  `bakeCustom1` 返回 null，行为等于「没有 Custom1」：既没有亮度乘子，erosion 也停在 `y=0`（不侵蚀）。
  本轮按「语义优先、先不做整库 Unity 重导（写盘 ~343MB）」的口径处理。
- 关键发现：**CustomDataModule 本来就序列化在 prefab YAML 里**，不必进 Unity 也能拿到同一条真值。
  `%YAML 1.1` 文档里 `ParticleSystem.CustomDataModule` 带 `enabled / mode0 / vectorComponentCount0 /
  color0 / vector0_0..3`，`vector0_x` 是标准 MinMaxCurve（`minMaxState` 0=Constant 1=Curve
  2=TwoCurves 3=TwoConstants + `maxCurve/minCurve` 关键帧 + `scalar` 倍率），正是 dump 的 `custom1[4]` 来源。
- 对账（先证明解析对，再谈落库）：`tools/unity-customdata-yaml.py --verify` 拿**已有 Unity 真值的 8 个
  preset**逐系统比对，`enabled / mode1 / comp1 / modeName / curveMultiplier / constant(Min/Max) /
  curve.keys(t,v,inT,outT,inW,outW)` 全字段 —— **414/414 全等、0 缺失**。对账中抠出四个口径差：
  1. **枚举**：YAML `mode0` 只有 0/1，对应 API 的 `Off` / `Vector`（全库 17236 个系统里没有
     `enabled=1 且 mode0=2` 的样本，`2=Color` 只出现在 stream2 的两处，本轮不消费）。
  2. **关闭模块的读数**：模块 `enabled: 0` 时 API 的 `custom1[*]` 全是 0（Unity 不初始化关闭模块的曲线对象），
     但 YAML 里保留着作者当初调的值（deathice 的 4 个 `trail_SHINY*` 就是 `constant=10`）。
     侧表按「关闭即无 Custom1」归零，与 dump 同语义 —— 这一步让对账从 363/414 变成 414/414。
  3. **TwoConstants**：API 的 `constant` 取上界、`constantMin/Max` 存区间；YAML 是 `scalar/minScalar`。
  4. **wrap**：YAML `m_PreInfinity=2` vs API `preWrap=8`（不同枚举域），本轮不消费 wrap，
     对账时不比这两项（其余字段全比）。
  5. **同名同父的顺序**：`vortex` 的 `DefaultHDParticleMaterial/Flare` 有两份、`goPath|name` 完全相同，
     必须按 Unity 的**深度优先层级序**（`m_Children` 递归）排序才能与 dump 的系统顺序对齐；
     首版按 YAML 文档 id 排序，两份 Flare 的 `curveMultiplier`（2.805866 / 7.18344）整好互换了。
- 实现：
  1. `tools/unity-customdata-yaml.py`（新增）：按 api dump 的 `prefab` 字段反查 guid → 只解析这 683 个 prefab；
     逐 ParticleSystem 输出与 `DumpSystems` 同构的 `customData` 块；`--only=` 单跑、
     `--verify` 对账、`--combined=` 出汇总。多进程 8 worker，全库 3.5 分钟（单进程约 30 分钟）。
  2. 产出 `public/unity-presets/customdata/<slug>.json`：683 个文件 / 22MB / **14472 个有效系统**
     （占全库 81.6%），过滤规则是「`enabled` 且 Custom1.x 或 Custom1.y 在整条寿命上不全为 0」——
     全 0 等于没有 Custom1，不入表（少 3.6MB 冗余）。
  3. `src/core/unityLibrary.ts` 的 `mergeCustomData()`：**只补缺**。dump 里系统带 `customData` 键就整份不掺侧表
     （所以 8 个已重导 preset 零影响）；按 `goPath|name` + 出现序配对；fetch 404 / 解析失败静默跳过。
     `?legacyCustomData=1` 关掉合并，专供 A/B 抓帧（不进 RNG 流，不影响 seed）。
  4. `tools/qa-trace.mjs`：同源读侧表后转换（保证 custom1 的数值仍能追到 `s.customData.*`），
     并新增 8 类 Custom1 追溯行（mode/multiplier/keys 数 × x/y + 分量数）。
- 结果（1024² / 8 帧 / seed 1234 / cam46 口径，before = `?legacyCustomData=1`）：
  | preset | meanLum b→a (Unity) | maskMean | peak | cover |
  |---|---|---|---|---|
  | `character_speed_buff_loop` | 0.0463→**0.0755** (0.0768) | 0.0906→0.1427 (0.1980) | 0.4003→**0.9582** (1.0000) | 0.2744→0.3962 (0.2939) |
  | `melee_hit` | 0.0205→0.0205 (0.0205) | 0.0335→**0.0811** (0.0623) | 0.0806→**0.1973** (0.1791) | 0.0000→0.0000 (0.0001) |
  - csb 是本轮最有说服力的一条：它此前被记为「方向已对、meanLum 仍低 31%」（§7 账本 0.0532 vs 0.0768），
    补上 Custom1 后 meanLum **落在 Unity 2% 内**、peak 0.40→0.96（Unity 1.00）；
    代价是 cover 从 0.274 抬到 0.396（Unity 0.294）—— 亮起来之后低亮度层也进了「非背景」掩膜，
    这是掩膜口径的连带效应，不是新几何。maskMean 仍低于 Unity（0.143 vs 0.198）。
  - `melee_hit` 是反例侧的证据：peak / maskMean 大幅靠近 Unity 并**略微过冲**（0.081 vs 0.062），
    说明这条链路不是「一律压暗或一律提亮」，而是逐系统的真值在起作用。
  - **已重导的 8 个 preset 逐像素不变**：`embers` 关/开侧表 8 帧 `diffPx=0`（合并被 `every` 守卫短路）。
- 门禁：`vue-tsc` 0 错误、`vite build` ✓ 1473.97 kB、`qa-trace` 1894 行 / 一致 1768 / 派生 104 /
  **无出处 22（不变）** / diffs 0。
- 遗留：
  1. 拖尾批次仍不消费 Custom1（缺口 13）—— 侧表现在证明了全库有 **5 个拖尾系统**的 CustomData 是启用的
     （deathice `pos/Projetil`×3 的 `Projetil`、vortex 的 2 个 `holder`），但 deathice 的
     `trail_SHINY*` 四层确实是 `enabled=0`，缺口 13 里「deathice peak .188/.820 压在这条上」的前提仍不成立。
  2. `_Disolve_Fade_Range` 仍未进链路（缺口 18）：1300 个材质里 1206 个是缺省 `[-0.25,1]`，
     另有 94 个是 `-1 / -0.6 / -0.45 / -0.1 …`。`.mat` YAML 里有真值（`- _Disolve_Fade_Range: {r: …}`），
     但它属于**材质**级参数，而运行时只吃 api dump 的 `mats` 块，缺 mat guid → 侧表也接不上，
     需要 dump 侧补字段（`BatchRenderVFX` 加一行 `f_Disolve_Fade_Range`）。
  3. Custom1.z / .w 未消费（shader 只用 x/y）；`TwoConstants` 取中值、曲线线性插值的既有近似不变。

### 14.20 r41 两条「多画」根因：RenderMode.None 与 PBR FX 的 albedo 槽（2026-11-28）

- 起点：§10 的第一项是拖尾语义，但**先定因**的前提是「能用像素判」。这一轮先把「Unity 根本不画、我们却在画」
  的两处根因拔了——它们不是幅度问题，是**多画**，会让所有幅度比较都失去意义。
- **根因 1：`ParticleSystemRenderer.renderMode = None(5)` 未消费**
  1. dump 里 626 个系统是 `render.mode=5`（Unity「不渲染粒子本体」，trail-only 层与纯容器层都用它）。
     `RENDER_MODE[5]` 落在 `'billboard'`，`renderModeOf` 再兜到 `Q.RenderMode.BillBoard` → **全部画成贴片**。
  2. 量化：626 个里 186 个带 Trails（桥接层已切 `RenderMode.Trail`，本来是对的），
     剩 440 个无拖尾；其中 **170 个真的会发粒子**（`rate>0` 或 `burst` 非空且渲染器启用），散布在 159 个 preset 里。
  3. 实现：转换器落 `render.hidden = (mode===5)`（`types.ts` 早有这个槽名与注释，但从没被赋值过），
     `quarksBridge` 出 `noDraw = !trailsGate && render.hidden`，`engine` 见 `built.noDraw` **照常建系统、跳过 `addSystem`**
     ——Unity 语义是「模拟照常、渲染器不画」，quarks 没有 None 模式，最贴近的落法就是不上批次。
  4. 证据：`eye_of_poseidon` 首帧 1406 像素（最大通道差 247）的伪影消失；
     `rock_pulsing_wall` 两个 `Ground_rock1_pbr_alpha`（rate=25、size 2~3、无贴图）此前整帧画成石块，
     单帧差异 8.8 万像素（最大差 250）。同状态复跑 8 帧 `diffPx=0`（确定性成立），
     而 `embers` / `deathice` 这两处没有 None 层的 preset **逐像素不变**（`diffPx=0`）——改动只落在该落的层。
- **根因 2：PBR FX 系的 albedo 不在 `_MainTex`**
  1. 全库 16282 个材质里 15583 是 UberFXSG（albedo → `mainTex`），另有 **327 个 `Piloto Studio/PBR FX`**
     （+4 `PBR Simple`）把 albedo 放在 `texSlots._BaseColorMap`，`mainTex`/`tex` 都是 null。
     转换器只看 `mainTex`/`tex` → `textureId` 为空 → 整层被画成**白色不透明面片**。
  2. 影响面：**327 层 / 65 个 preset**（`blood_cross_explosions` 56、`demobase` 38、`sunder` 16、
     `rock_spike_aftershock` 15、`triple_shock_slam` 12 …）。9 个回归 preset 一个都不在其中。
  3. 实现：`mainSlot = mainTex || (无 tex/mainTex 时 texSlots._BaseColorMap)`，并落 `mat.texSlot`
     留痕（`mainTex` / `tex` / `_BaseColorMap`）。**这不是「近似图回退」**：同材质同 shader 的 albedo 槽，
     硬约束 4 约束的是「缺图不许拿相似图顶替」，此条不属于该情形。
     alpha 裁剪仍走既有 `mat.clip`（`f_AlphaClip` + `_ALPHATEST_ON`），贴花靠贴图 alpha 抠形。
  4. 证据（`rock_pulsing_wall`，cam46，8 帧 1024²，before = 只有根因 1 的修复）：

     | 版本 | meanLum | bright60 | cover | maskMean | peak |
     |---|---|---|---|---|---|
     | Unity cam46 | .0338 | .0190 | .0535 | .1738 | .7148 |
     | before（白矩形） | .0583 | .0498 | .0776 | .5537 | 1.0000 |
     | after（根因 1+2） | **.0306** | **.0119** | **.0419** | **.1972** | **.7542** |

     白矩形（`Ground_decal5_pbr_alpha` 单层 solo cover 0.0866、max 255）变成带 alpha 的贴花，
     maskMean 从 3.2 倍降到 1.13 倍、peak 从 1.0（过曝）落到 .754（Unity .715）。
     仍然缺的是 **PBR FX 的光照/自发光链**（`_Emission`/`_Normal`/`_OcclusionRoughtMetal` 未消费），
     所以颜色偏灰、没有 Unity 的金色高光——登记为缺口 21 的遗留半项。
- **拖尾语义（§10 第 1 项）先出「不可用像素判」的结论**，不盲接：
  1. 全库 275 个拖尾系统：`mode` 233 个 `PerParticle` / 42 个 `Ribbon`；`colorOverLifetime` 275/275 都有值
     （185 Color + 90 Gradient），`textureScale≠[1,1]` 25 个，`sizeAffectsLifetime` 15 个，`dieWithParticles=false` 24 个，
     `inheritParticleColor=false` 83 个（已接），`sizeAffectsWidth=false` 45 个（已接）。
  2. 但**静态批渲里拖尾没有长度**：抽查的拖尾层 `startSpeed=0`、`rate=0`（粒子钉在发射点），
     丝带样本退化成一个点。实证：`deathice` 的 `trail_SHINY_1`、`silver_shootingstar` 的 `Clair_Trail_Glowy`
     与 `Clair_Trail_Flat_Glowwy` 三层 **Unity solo 8/8 帧全空**（peak = 背景 5.2/255）；
     `holy_trail` 的 3 个 `FuzzAdd` 拖尾层同样为空。
  3. 本工程自己的 solo 抓帧同层也是空（`diffPx` 无从谈起）——**两边都不画，像素判据不存在**。
     所以 `colorOverLifetime` / `textureScale` / 逐尾随机这些拖尾语义**本轮不动**：
     没有可验证的判据就实现，等于「照文档猜一个」，违反 §2 第 5/6 条。
     要验证得先在 Unity 侧做一个「移动发射器 + 拖尾」的测试 prefab（脚本位移），那是下一轮的事。
     缺口 12 因此从「待接语义」改判为「**判据缺失**」。
- **新增 Unity 参考帧（缺口 17）**：`holy_trail`（全幅 8 + `FuzzAdd` solo 8）、
  `silver_shootingstar`（全幅 8 + 2 层拖尾 solo 8）、`rock_pulsing_wall`（8）、`blood_cross_explosions`（8）。
  首读两条**复刻度差**，且都不是本轮两条根因能解释的（贴图修复前后指标逐位不变）：
  `holy_trail` cover .129 vs Unity .025、`silver_shootingstar` .280 vs .023。
  逐层 solo（512²，带画布裁剪）定位到 `_Soft` 贴片层：`holy_trail` 的 `FuzzAdd_Soft`(size 8) 单层 cover **0.0989**，
  已超过 Unity 整帧 0.025 的四倍；`FuzzAdd_Soft`(size 9.34) 0.0401。登记缺口 22。
- 门禁：`vue-tsc` 0 错误、`vite build` ✓ 1473.x kB、`qa-trace` **1905 行 / 一致 1779 / 派生 104 / 无出处 22（不变）/ diffs 0**
  （新增 `render.hidden` 派生行 11 条 = 该样本 11 个系统的 None 判定）。

### 14.21 r42 用 Unity BakeMesh 真值修正 Local/World Billboard 的水平贴片语义（2026-11-28）

- 起点：用户看 r41 三行对比图（`.vfx/tmp/r41/r41-final.png`）指出「实现还是不正确继续」。
  全局指标已接近（Unity meanLum .0338 / peak .7148 vs ours .0306 / .7542），但形状明显错：
  Unity 是柔和金黄白横向毛刷 + 细密白粒子，ours 是**白色硬边横条 + 深棕放射花瓣 + 竖直灰石块**。
  本轮不以指标接近为验收，按层取证。
- 取证 1（Unity 逐层真值）：给 `BatchRenderVFX.cs` 加 `-vfxSoloIndex` 按下标 solo，
  补 `rock_pulsing_wall` 24 层 × 8 帧 + 全幅 8 帧（`docs/unity-ref/rpw_each46/`，512²、
  cam46 `8.0247,4.8148,25.4115 → 0,0,0`、fov46，共 184 张 PNG），与 `tmp-r42/rpw-solo-*.png` 逐层量化。
  idx16 `Ground_decal5_pbr_alpha`：Unity cover **0** / peak **0.0205**（整层不可见），
  ours cover **0.0179** / maskMean **0.6247** / peak **1.0000** —— 白色硬横条就是这层。
  idx17 `FuzzAdd_Soft`（同 align=Local、rot=270、有真实网格 CaracolSphere）r31 已切 Mesh，
  两边都空 → 说明「有 mesh 的 Local 层」已经对，缺的是无 mesh 的那批。
- 取证 2（Unity 侧几何真值）：扩展 `QuadProbe.cs`（BakeMesh(cam,true) 四角 / 法线 / euler / lossyScale），
  `-vfxOnly "Rock Pulsing Wall" -vfxSoloIndex 12,13,15,16,17,18,19 -vfxTime 0.625,1.875,3.125`。
  **关键结论：RenderAlignment=Local/World + RenderMode=Billboard 的贴片不朝相机，也不沿本地 +Z，
  而是铺在 XZ 水平面** —— idx12/15/16/18 全部 `boundsSize.y=0`、四角 y 恒 0、法线 `(0,±1,0)`；
  连 `localRot=[0,0,0]` 的 `FuzzAlpha`(idx15) 也是水平贴片（Unity solo bboxH .033），
  只有 `rot=[270,0,0]` 的 idx16 法线 `(0,-1,0)`（朝下，单面材质 → 整层不可见）。
  从 cam46 俯视只剩细线。这推翻了「只有绕 X 轴 90/270° 的贴花才躺平」的旧假设。
- 修复：`quarksBridge.ts` 新增 `horizontalDecal` 判定 —— 无真实网格 + `align∈{Local,World}` + `BillBoard`
  → `Q.RenderMode.HorizontalBillBoard`（`particle_vert.glsl.ts` 的 HORIZONTAL 分支把 quad 铺在 XZ 平面，
  offset 走 modelMatrix，roll 仍来自 startRotation）。带真实网格的 Local 层仍走 r31 的 `fixedFacing→Mesh`；
  `shouldRenderAsMesh` 保持 false（这批层不需要等 FBX 异步加载，engine 门控不会误挂起）。
  A/B 开关 `?legacyLocalDecal=1` 关掉新语义，仅系统构建时读一次 URL、不进 RNG 流。
  全库影响面：align Local/World 的 Billboard 层 1887 → 无网格 1125（本轮全部命中）/ 197 preset；
  9 个主回归 preset 里 embers / simple_flames / deathice / mini_shock / aoe_spear / curse / holy /
  character_speed_buff 命中 0，新参考 preset 里 holy_trail / silver_shootingstar 命中 0。
- 结果（`rock_pulsing_wall`，1024²/8 帧/seed1234/cam46）：

  | 版本 | meanLum | cover | maskMean | peak | bboxW/H |
  |---|---|---|---|---|---|
  | Unity | .0338 | .0535 | .1738 | .7234 | .396/.194 |
  | r41 / `legacyLocalDecal=1` | .0306 | .0419 | .1971 | .7568 | .552/.406 |
  | r42 after | **.0272** | .0442 | **.1306** | .7572 | .552/.406 |

  白硬横条变成贴地暗细带（`tmp-r42/r42-final.png` / `r42-final-f3.png`）；
  `rpw-before`（关开关）与 r41 帧**七指标逐位一致**，证明开关可复现、改动只落在该落的层。
- 回归门禁（每 preset 各抓 before=关开关 / after=默认 8 帧，算逐帧 diffPx）：

  | preset | 命中层 | diffPx | 判定 |
  |---|---|---|---|
  | embers | 0 | **0** | 逐像素不变 |
  | blood_cross_explosions | 18 | 1377（仅 f2） | 七指标逐位不变 |
  | vortex | 5 | 2184509 | peak .635→**.730**（Unity .814）、maskMean .298→**.282**（.261）、meanLum .0221→**.0239**（.0233）改善；bboxH .083→.116（.086）变差 |

  vortex 是唯一实质变化的回归 preset，3 项改善 / bboxH 一项变差，如实记录，不做特例回退。
- 门禁：`vue-tsc` 0；`vite build` ✓ **223 modules / 1474.57 kB**（首次因沙箱
  `node-safe-delete-shim` 拦截 vite 清空 `dist` 的 `rmSync` 失败，加 `--emptyOutDir=false` 后通过，
  **非代码错误**）；`qa-trace` 1905 行 / 一致 1779 / 派生 104 / 无出处 22 / **diffs 0**。
- 本轮新增缺口（逐层真值已就位，未动代码）：
  - **23 flipbook 图集未裁切**：idx08/20 `Smoke_loop_flipbook_thingy_Clean_alpha_soft`
    Unity 是柔和暗烟带（bboxW .412/.461、bboxH .072/.102、peak .09），
    ours 是整张 3×3 图集的网格/放射花瓣（隐藏 8,20 后花瓣消失）。
    `UV_TILE` define、`tileCount=[3,3]`、`uvTile` 整数值三者齐备（`tools/qa-tile-value.mjs`），
    但运行时摘掉 `UV_TILE` 画面不变 —— 主体贴图仍按整张图集 UV 采样，需查 `tile_vertex`→`vUv` 链路。
  - **24 StretchedBillBoard 零速语义**：idx19 `FX_Paladin_Hit_Magic_M` Unity cover .0553 / bboxW .514，
    ours .0134 / .172（少画 4×）；idx21 `Smoke_HarsherAlbedo_Alpha_Sandy` Unity cover .0221 / bboxW .430，
    ours .0030 / .088（少画 7×）。QuadProbe 证实这些层 `vel=(0,0,0)` 时 Unity 贴片仍是 3D 倾斜四边形
    （idx19 t=1.875 长轴 (0,6.54,3.78)、38 粒、bounds 11.4×8.1×6.4），
    而 `stretched_bb_particle_vert.glsl.ts` 以 `velocity.xyz` 为长轴，零速退化（vlength=0 / cross 退化）。
    holy_trail idx4/5 同源，是缺口 22 的一部分根因。
  - **25 Mesh 石块层朝向/尺寸**：隐藏 3,6,11 后竖直灰石块消失；
    Unity idx11 cover .0078 / bboxW .445 / bboxH .059（水平细亮带、peak .9748），
    ours .0022 / .031 / .102（竖直块、peak .2928）。
- 层归因工具：`tools/qa-hide-capture.mjs`（`HIDE_INDEX` 按下标隐藏）、`tools/qa-tile-value.mjs`
  （读 uvTile / mapTransform / tileCount）、`docs/unity-probe/regression-capture.mjs` 的 `SOLO_INDEX`、
  `tools/qa-define-ab.mjs`（同会话摘 define A/B）。

### 14.22 第四十三轮（r43）：多 agent 并行协同 —— Stretch 分流丢失 / tile 裁切链 / 零速速度尺度 / Mesh 石块

- **组织方式**：用户要求「多agent协同加快开发进度」。按**源码文件边界互斥**拆 4 个并行子 agent，
  各自带独立 A/B 开关；子 agent 一律不启 Chrome / CDP / dev server（多 agent 同时改代码会让 Vite HMR
  串味、端口冲突），运行时抓帧全部由主 agent 集成阶段串行统一做。

  | 子 agent | 负责 | 独占文件 | A/B 开关 |
  |---|---|---|---|
  | `tile-atlas` | 缺口 23 | `chunks/tile_{pars_vertex,vertex,fragment}.glsl.ts` + `SpriteBatch.ts` | `?legacyTileAtlas=1` |
  | `zero-speed-stretch` | 缺口 24 | `stretched_bb_particle_vert.glsl.ts` | `ZERO_SPEED_STRETCH` define（集成期注入）/ `?legacyZeroSpeedStretch=1` |
  | `mesh-decal` | 缺口 25 / 22 | `src/core/quarksBridge.ts` | `?legacyMeshDecal=1` / `?legacySoftSize=1` |
  | `gate-tooling` | 门禁工具 | 只新建 `tools/qa-r43-gate.mjs`、`tmp-r43/gate-metrics.py`、`tmp-r43/LAYER_TRUTH.md` | — |

  主 agent 集成动作：把 `ZERO_SPEED_STRETCH` define 注入 `SpriteBatch.ts` 的
  `RenderMode.StretchedBillBoard` 分支（默认开、`?legacyZeroSpeedStretch=1` 不注入），跑逐项 A/B、
  按实测真值修正 eps、跑门禁、落账。

- **决定性根因（C 路，缺口 22/24 共同上游）**：`unityDocFromApi.ts:141-148` 的
  `RENDER_MODE[1] = 'billboard'` 是**字符串**，`renderModeOf` 用 `Number(r.mode) === 1` 判 Stretch → NaN；
  `spin.stretch` 恒 0（converter 全文不写它）。于是全库 **2826 个 `RenderMode=Stretch(1)` 层被分流成
  普通 BillBoard**，`size3D` 的 `startSizeY` 被 `particle_vert` 当成 quad 屏幕高度 →
  `holy_trail` 的 `_Soft`(8×20.34) 画成巨大竖直长片（ours H/W 2.54 ≡ 20.34/8；idx5 4.09 ≡ 11.12/2.74，
  而 Unity solo 近方形 .113/.132）。这同时解释缺口 22 的 `_Soft` 超量与缺口 24 的 rpw idx19/21 少画。
  **修**：`renderModeOf` 改读 `render.unityMode`（api 原始数字真值，`unityDocFromApi.ts:936`），
  `unityMode===1 && doc.size3D` → `Q.RenderMode.StretchedBillBoard`；`?legacySoftSize=1` 整体回退。
  全库命中 **1270 层 / 240 preset**（holy_trail 5、rpw 6、silver_shootingstar 0、blood_cross 0；
  `4_aoe_spear_sword_blue` 90 层同类，列为重点回归对象）。判据特意只覆盖 `size3D`，避免一次翻动 2826 层；
  **未扩到 View/Facing**（那是 6257 层 / 654 preset 的灾难面）。

- **缺口 23（A 路）**：静态取证定位整条 tile 裁切链被 `#ifdef UV_TILE` **编译期门控**且无运行时
  uniform 兜底 —— CPU 侧 `material.defines` / `uniforms.tileCount` / `geometry.attributes.uvTile`
  三者齐备并不代表 define 真的编进 program；一旦不成立，`makeTileTransform` 静默返回单位阵 →
  `vUv = uv` → 主体 `texture2D(map, vUv)` 采到整张图集，全程无报错。
  **修**：`tile_pars_vertex` 把 `attribute uvTile` / `uniform vec2 tileCount` / `makeTileTransform`
  改为**恒声明 + uniform 值驱动**（`max(tileCount, vec2(1.0))` 防除零、`&&` 判定保住 1×4/4×1 单轴图集）；
  `tile_vertex` 去掉 `UV_TILE` 门控、`TILE_BLEND` 与 fragment 消费端对齐；
  `tile_fragment` 的 feather 改用无条件声明的 `vRawUv`（`fract(vUv*tileCount) ≡ uv`）；
  `SpriteBatch` 恒装配 `tileCount`，`?legacyTileAtlas=1` 时钳 `(1,1)` + 注入 `LEGACY_TILE_ATLAS`
  双保险回退（规避 `needsUpdate` 重编译失败回退旧 program 的坑）。

- **缺口 24（B 路）+ 集成期新真值**：`stretched_bb_particle_vert` 加零速 fallback：
  长轴 `normalize(normalMatrix * vec3(0,0,-1))`（本地 -Z，天然带 emitter 旋转）、
  长边 `size.y * velocity.w`（velocity.w 即 `lengthScale`，带符号，负值自然镜像延伸方向）、
  短边 `size.x`，`shortDir = normalize(cross(viewDir, longAxis))` 仍面向相机；
  QuadProbe 校验 holy idx4 `20.342 ≡ 20.34×1`、rpw idx19 `7.554 ≈ 5×|-1.5|`（0.7% 残差**不补系数**）。
  非零速公式用 `if (vlength < eps) {新} else {原两行逐字未改}` 隔离，`USE_SKEW` 分支同样兜底。
  **首轮 A/B 4 个 preset 全部逐像素零差**；`tools/qa-r43-define-probe.mjs` 证明 define 确实注入
  （base 5 个批次有 `ZERO_SPEED_STRETCH`、legacy 0 个），但按 `InterleavedBufferAttribute.data.stride /
  offset` 正确读取后，5 个 Stretch 批次的 `velocity.xyz` 模长是 **0.001~0.0038**
  （`speedFactor=0.001` 缩放后），全部 > `eps=1e-5` → 分支从未触发，define 成了死代码。
  Unity `QuadProbe` 报 `vel=(0,0,0)`，说明 **Quarks 侧粒子带有 Unity 真值里没有的微小速度**
  （shape / velocityOL 注入），这是集成期新定位的根因。按实测尺度把 `ZERO_SPEED_EPS` 抬到 `5e-3`
  后 A/B 生效（见下）。

- **缺口 25（C 路）**：逐帧姿态 behavior 只挂 `Mesh && (View||Facing)`，漏 `ALIGN_VELOCITY`；
  `Matrix4.lookAt` 是 -Z 朝速度、+Y 保持 world up，网格长轴仍竖直。Unity 逐层真值反证：
  idx3 `.09/.146`（也竖直，`velocityOL=(0,2,0)`）、idx11 `.445/.059`（水平细带，
  `velocityOL` 水平为主）→ 正是「网格长度轴 +Y 对齐速度」。**修**：`applyMeshVelocityAlign` 用
  `setFromUnitVectors(+Y, normalize(v))`，并让 `align=Velocity` 的原生 Mesh 层不套
  `lengthScale` 沿 Z 拉伸（`transformedMesh` 的 Z 轴 2× 拉伸本就只该给 fixedFacing）。
  命中 **162 层 / 73 preset**（rpw 3），9 个主回归 preset 命中 0。

- **统一门禁工具**：`tools/qa-r43-gate.mjs`（多 preset × 多 variant 串行抓帧、对象数按
  `unity-api/<slug>.json` 自动推断、`DRY_RUN`、`GATE_OUT` 白名单校验、`index.json`），
  `tmp-r43/gate-metrics.py`（七指标 + `--diff` 逐帧 diffPx + `--unity` 对照），
  `tmp-r43/LAYER_TRUTH.md`（24 层逐层真值索引 + 判据层 + 验证命令速查）。
  静态自检：`qa-r43-tile-chain.mjs` **ALL PASS**（4 场景 + 数值模拟，含 4×1 / 1×4 单轴）、
  `qa-r43-stretch-verify.mjs` **20 PASS / 0 FAIL**（未定义 define 时 shader 预处理输出与 r42 逐字一致）、
  `qa-r43-c-layers.mjs`（全库命中面）。

- **A/B 结果**（1024² / 8 帧 / seed1234 / cam46；`base` = 4 路修复 + eps 修正全开）：

  | preset | 版本 | meanLum | cover | maskMean | peak | bboxW/H |
  |---|---|---|---|---|---|---|
  | rpw | Unity | .0338 | .0535 | .1738 | .7234 | .396/.194 |
  | rpw | r42 AFTER | .0272 | .0442 | .1306 | .7572 | .552/.406 |
  | rpw | r43 base（eps 修正前） | .0366 | **.0822**（过冲） | .1580 | .7572 | .557/.448 |
  | rpw | **r43 base（最终）** | .0287 | **.0521** | .1341 | .7572 | .571/.416 |
  | holy_trail | Unity | .0282 | .0246 | .3302 | 1.0000 | .177/.180 |
  | holy_trail | r42 | .0658 | .1268 | .3739 | .9998 | .370/.556 |
  | holy_trail | **r43 base** | **.0369** | **.0400** | .4270 | .9883 | .229/.229 |
  | embers | r42 / r43 | .0217 | .0039 | .3326 | .9273 | .108/.604 |
  | vortex | r42 / r43 | .0239 | .0133 | .2820 | .7299 | .275/.116 |
  | silver_shootingstar | r42 / r43 | .0902 | .2760 | .3910 | .9860 | .685/.627 |

  - **holy_trail 是实质改善**：`cover .1268→.0400`（Unity .0246）、`bboxH .556→.229`（.180）；
    视觉从「两个大结构（蓝竖柱 + 带黑点花环）」回到「单个白光球」（`tmp-r43/r43-holy-f3.png`），
    仅余中心黑斜块。`soft` 单开关回退即完整复现 r42（diffPx 1420044），归因干净。
  - **eps 修正是净改善**：`diffPx(base, stretch-off)` rpw 1096526 / holy 308331；
    rpw `cover .0822→.0521`（过冲消失、命中 Unity .0535）、`bboxH .448→.416`；
    大橙色火焰块消失、两个大黑圆缩小（`tmp-r43/r43-final-f3-bright.png`）。
  - **回归**：`base` 与真实 r42 基线帧在 **embers / vortex 逐像素 diffPx=0**；
    `silver_shootingstar` 的 soft/stretch 单开关 diffPx=0（本轮判据命中 0，超量仍未解）。
  - **如实记录**：rpw 视觉仍有 3 处硬伤（深棕放射花瓣、竖直灰石块、白细横条 + 残余黑圆），
    **本轮不以指标接近验收**；`tile` 单开关 diffPx 860973 说明裁切确实生效，但花瓣未消失，
    缺口 23 只算部分改善。`mesh` 单开关 diffPx 111111，形状未逐层复核。
  - **A/B 工具的两个已知副作用**（不影响产品路径）：① `?legacyTileAtlas=1` 自身对非图集层
    引入 embers 57065 / vortex 113431 diffPx（legacyd define 改变 program 缓存），
    逐项归因应以 **base vs 真实 r42 基线帧** 为准；②「4 开关全回退」与 r42-AFTER 有 455308
    diffPx，集中在 flipbook 花瓣/火焰边缘，来自 A 路**无开关**的 feather 等价性改写
    （`fract(vUv*tileCount)` → `vRawUv`），七指标差 ≤ 0.001。

- **门禁**：`vue-tsc` 0；`vite build --emptyOutDir=false` ✓ **223 modules / 1480.81 kB**
  （`--emptyOutDir=false` 是绕开沙箱 `node-safe-delete-shim` 拦截 dist 清空，非代码错误）；
  `qa-trace` **1905 行 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0**。

- **本轮新增/更新缺口**（详见 `HANDOFF.md` §8 / §10）：
  - **26（新，高）Quarks 侧 velocity 与 Unity `vel=(0,0,0)` 的口径差**：实测 Stretch 批次
    velocity 模长 0.001~0.0038，Unity `QuadProbe` 报 0；`5e-3` 阈值只是按尺度兜住，
    真正要查的是 shape / `velocityOverLifetime` 为何给零速层注入速度。
  - **23 部分改善**：tile 裁切链已健壮化，但 idx08/20 花瓣未归位，需查 `uvTile` 帧索引与图集内容。
  - **24 部分改善**：零速 fallback 已生效，但 rpw idx19/21 逐层幅度未复核。
  - **22 主目标达成、残余未闭合**：holy_trail 大幅收敛；`silver_shootingstar`（.2760 vs .0223）
    与 holy idx17（约 2× 面积 + 5× 亮度）仍需 Unity 侧 `_USESOFTALPHA` 关闭时的 fade 与
    `Default-Particle` 内置贴图 alpha 真值。按 §9.3 纪律不硬压 alpha、不造系数。
  - **25 未验证**：建议 Unity 侧补 `QuadProbe -vfxSoloIndex 3,6,11` 取 BakeMesh 四角坐实方向。

## §14.23 第四十四轮（r44）· 200ms 绝对时间网格精确比对 + `_AlphaOverride` UV 语义修复

> 用户指令：**「改为每 200ms 对比一次，精确比对，实现准确参数与语义的效果」**。
> 本轮把原先「8 帧均值 / 相位式」验收换成**绝对秒数网格上的逐时刻严格同刻比对**，
> 并据此定位并修掉一个此前被均值掩盖的真实语义错误。口径仍是「语义优先，不整库重导」（§10 r40 指示）。

### 14.23.1 精确比对口径：双边同刻，不用拟合系数

- 旧口径的缺陷：Unity `RenderFrames` 用 `span = clamp(max(durMax, lifeMax*0.5), 0.3, 6)`、
  `t = span*(i+1)/Frames`；Web `regression-capture.mjs` 用 `spanSec = clamp(doc.duration,0.3,6)`
  与 8 帧归一化取点。**两边 span 来源不同 → 同帧号不一定同刻**；且 8 帧均值会把
  发射起始 / flipbook 帧推进 / 曲线相位 / loop 周期等时序偏差平均掉。
- 新口径：一份权威时间表同时传给两边，逐点 `Simulate(t,true,true)` / `seek(t)` 同刻比对：
  * `BatchRenderVFX.cs`：新增 `static float[] FrameTimes`，`-vfxTimes "0.2,0.4,..."` 解析，
    `Frames = FrameTimes.Length`，`RenderFrames` 里 `t = FrameTimes[i]` 优先于原 span 公式，
    并写出 `outDir/times.json`。
  * `docs/unity-probe/regression-capture.mjs`：新增 `TIMES` 环境变量，逐点
    `S.playing=false; S.time=t; __fastvfx_getEngine().renderFrame(t)`，写 `times.json`。
  * `tools/qa-grid200.mjs`：编排器。按 api dump 算 Unity span → 生成 `0.2..until` 网格
    （`GRID_STEP` / `GRID_UNTIL` 可覆盖），内置 4 个 preset 机位映射，
    **校验 Unity / Web / 权威三份 `times.json` 逐项一致**（不一致即 `exit 4`，不允许算「精确比对」），
    支持 `--unity-only / --ours-only / --compare-only / --dry`，并清理代理环境变量。
  * `tools/qa-grid200-compare.py`：每时刻出 `diffPx`、双边七指标与 Δ、`bboxIoU`、
    质心偏移、空帧错配、score；汇总 `firstDivergeAt / worstAt / worstScore / meanDiffPx /
    meanIoU / emptyMismatchTicks`；出 `report.csv/json`、`curves.png`、`timeline.png`、`worst.png`。
- **200ms = 6 × (1/30)**，正好落在 Web `seekTo` 与 Unity `Simulate` 的整数固定步长上
  （`particles.ts:seekTo` 以 `1/30` 固定步快进），避免相位漂移。

### 14.23.2 精确比对实证（修复前）

| preset | 帧数 | firstDiverge | worstAt | worstScore | meanDiffPx | meanIoU | emptyMismatchTicks |
|---|---|---|---|---|---|---|---|
| `rock_pulsing_wall` | 25 | 0.2 | **4.4** | 0.84853 | 148897.2 | 0.3424 | **[4.4, 4.6]** |
| `holy_trail` | 30 | 0.2 | 0.2 | 0.22279 | 75009.1 | 0.2784 | [] |

- rpw 全时段 `bboxH` 我方约为 Unity 的 2~3 倍（已登记缺口 23/24/25 的形状缺口）。
- **尾段新证据**：t=4.4 Unity 是空帧（`u_cover=0` / `u_peak=0.0549`），我方仍有两组
  **规则 5×5 黄色点阵**（`o_cover=0.01364`）；t=4.6 同样空帧错配。
  `tools/qa-r44-solo-tail.mjs`（单会话逐层 solo，T=4.4）定位到 **只有 idx20 非空**。
- `holy_trail` 30 帧 `diffPx` 恒定约 75000，t=3/4/5/6 有同步 1s 周期低谷 →
  **loop 周期语义基本正确，差异是时不变结构性超量**，不是相位错。

### 14.23.3 定位到的真实语义错误：`_AlphaOverride` 的 UV

- idx08 / idx20 = `Smoke_loop_flipbook_thingy_Clean_alpha_soft`，`duration=3 / looping=false /
  rateOverTime=50 / bursts t=0 count=15`，TAS 5×5、fps 30、`timeMode=Lifetime`、
  `frameOverTime` 线性 0→1、`cycleCount=1`。`mats[0]`：
  `_MainTex=Tx_Noise_18 st=[5,5]`、`_AlphaOverride=Smoke_loop_thingy_alpha2025-05-30 st=[1,1]`、
  `_DetailNoise=Tx_Noise_12 st=[5,5]`。
- **Unity 真值**（`docs/uberfxsg.hlsl`）：L809 `IN.uv0`、L822 `IN.uv0`、
  L1039 `Unity_TilingAndOffset_float(IN.uv0.xy, ...)` ——
  `_MainTex` / `_DetailNoise` / `_AlphaOverride` **全部共用同一个已被 Shuriken TAS 裁到
  图集单格的 `IN.uv0`**，HLSL 里根本不存在「未裁切原始 uv」这一路。
- **我方错误**：`tile_fragment.glsl.ts` 里主体 `map` 走 tile 裁切后的 `vUv`，
  但 `UBERFX_ALPHAMAP` 块的 `aoUv = vRawUv`（顶点端直通的整图 0..1）→
  一次采进整张 5×5 alpha 图集，生成规则点阵，并把粒子拖到寿命末尾。
- 已排除的假设：`UBERFX_AOPAN` 覆盖主贴图 UV（rpw 运行时 AOPAN 零命中）、
  `looping` 透传错误（`emission.loop=!!s.looping`，rpw 0 true / 24 false）、
  `lifetime.max` 与 `constantMax` 取值偏差（0/24）。
- 影响面：全库命中「启用 TAS 图集 + `_AlphaOverride` 非空」**2699 层 / 565 preset**；
  参考 preset 命中 rpw 2、holy_trail 3、silver_shootingstar 2、vortex 4、embers 0、
  blood_cross_explosions 14、deathice 9、simple_flames 1。

### 14.23.4 修复实现（默认新语义硬编码 + 仅回退用 define）

- `src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts`：
  * `UBERFX_ALPHAMAP` 块默认 `vec2 aoUv = vUv;`，`#ifdef LEGACY_ALPHA_UV` 才回退 `vRawUv`；
    `UBERFX_AOPAN` 的滚动统一改成 `aoUv += uAlphaOvPan * uAlphaOvTime`。
  * `UBERFX_AOPAN && !UBERFX_ALPHAMAP` 分支（`_MainTex` 为空、AO 顶替主体）同样
    默认 `vUv` + legacy 回退。
- `src/vendor/quarks/three/uberfxMaterial.ts`（SpriteBatch / TrailBatch 共用装配层）：
  `?legacyAlphaUv=1` 命中才注入 `LEGACY_ALPHA_UV`。
  **设计刻意反转 r43 的教训**：正确语义硬编码为默认、不依赖 define 是否编进 program；
  即使 define 注入失效只是回退开关失效，产品路径永远正确。
- 非图集层 `tileCount=(1,1)` → `tileTransform` 单位阵 → `vUv == vRawUv`，**逐像素不变**；
  羽化仍用 `vRawUv`（格内局部 UV），语义不变。
- `tile_pars_fragment.glsl.ts` / `tile_pars_vertex.glsl.ts` / `tile_vertex.glsl.ts` 的
  过时注释同步更正为 r44 语义。

### 14.23.5 验证（A/B 坐实 + 全时段收敛 + 零回归）

- **视觉三态**（`tmp-r44/r44-alpha-ab.png` / `r44-final.png`）：
  A `?legacyAlphaUv=1` 重现 **5×5 黄色点阵** → B 产品路径变成**两团柔和暗棕烟雾** →
  C Unity 真值近全黑。点阵确已消失，形状语义修正生效。
- **A/B 定量**：`diffPx(prod,legacy)=19145`，define 确实编进 program
  （dev server 编译产物含 `aoUv = vUv` 分支）；修复可归因。
- **非图集层零回归**：`embers` **同会话** A/B 8 帧 `diffPx` 全 **0**。
  跨会话与 r43/r42 基线比出 19107 是 r43 已登记的「跨会话基线口径差」，不是回归
  （§14.22 纪律：逐项归因一律以 base vs 真实同会话基线帧为准）。
- **200ms 全时段收敛**（修复前 → 修复后）：25 个时刻里几乎每一个 `score` / `diffPx`
  都单调改善；`worstAt` **4.4 → 1.6**（尾段不再是最大偏离点）、
  `worstScore` **0.84853 → 0.78764**、`meanDiffPx` **148897.2 → 142559.1**、
  t=4.4 `score` **0.8485 → 0.6957**、`o_bboxH` **0.212 → 0.138**、
  t=4.6 `o_bboxH` **0.185 → 0.093**。
  这是**全时段普适的语义修复**，不是尾段专用补丁。
- `holy_trail`：`meanDiffPx` 75009.1 恒定、`worstScore` 0.22279 → 0.2216、
  `emptyMismatchTicks=[]` 不变 → 本次 UV 修复未触及它的时不变结构性超量
  （缺口 22/23/24/25），与 14.23.2 判定一致，**如实记录为无改善亦无回归**。
- **门禁**：`vue-tsc --noEmit` 0；`qa-trace` **1905 行 / 一致 1779 / 派生 104 /
  无出处 22 / diffs 0**；dev server HMR 已实际加载新 shader 并渲染出全部验证帧。
  生产构建 `npx vite build --emptyOutDir=false` 在本轮沙箱里三次卡在
  `✓ 223 modules transformed` 之后（`exit=124` / 挂起 23min），
  **卡点已定位为 `public/unity-presets` 的静态资源拷贝**：4389 文件 / **2.8GB**
  （textures 1.8G、effects 576M、unity-api 343M），`outDir/unity-presets/` 目录建好但为空。
  用 `publicDir:false` 跳过该拷贝的最小配置复验（`tmp-r44/vite.verify.config.mjs`）
  **`exit=0`、`✓ built in 17.62s`**（146 modules，CSS 45.18 kB / JS 2951.39 kB，
  非 minify），证明 TS/GLSL 编译链完好，**属沙箱 IO 限制，非代码错误**；
  r42/r43 同命令曾正常产出 223 modules / 1480.81 kB。

### 14.23.6 本轮新增缺口 27（200ms 网格暴露，本轮不造系数修）

- **现象**：`emptyMismatchTicks` 仍是 `[4.4, 4.6]` —— 点阵已消失，但
  t=4.4 Unity 空帧时我方 idx20 **仍有两团柔和烟雾**（`o_cover` 0.014 / 0.005，
  `o_peak` 0.102），t=4.8 才归零；即我方粒子寿命/发射结束比 Unity **晚约 0.6s**、
  且全时段 `cover` 约为 Unity 2 倍。这是 200ms 网格**新暴露的独立时序/生命周期缺口**，
  此前被 8 帧均值完全掩盖。
- **已排除**：5×5 点阵（本轮已修）、`looping` 透传、`lifetime.max` 取值、
  `colorOL` 的 alpha 淡出链（`stopsFromUnityGradient` 确实把 alphaKeys 写进
  `stops[].a`，`buildGradientLUT → gradientAlphaAt` 已消费，LUT alpha 在 t=1 归零）。
- **下一步判据**（先坐实，再改）：Unity 侧对 idx20 在 t=3.8/4.0/4.2/4.4/4.6 取
  `-vfxSoloIndex 20` 逐时刻真值，并用 `tools/qa-r44-solo-tail.mjs` 读
  `emitElapsed` / `count` / `age` / `life` 分布，判清是 ① `duration=3` 在
  `Simulate(t,true,true)` 重放下的发射停止语义（Unity 是否在 duration 后停止整个系统）、
  ② `rateOverTime=50` 与 `burst cycles` 的终止条件，还是 ③ `startLifetime`
  TwoConstants `min=2/max=1`（min>max 的异常区间）在 `IntervalValue` 的映射。
  **按 §9.3 纪律：不硬压 alpha、不造系数、不用拟合值凑 `emptyMismatchTicks`。**

### 14.23.7 产物清单

- 真值帧：`docs/unity-ref/rock_pulsing_wall_grid200/`（25）、`holy_trail_grid200/`（30）。
- 我方帧：`tmp-r44/rock_pulsing_wall-grid200-ours/`、`holy_trail-grid200-ours/`；
  修复前报告备份 `*-grid200-report-BEFORE-r44alpha/`。
- 报告：`tmp-r44/rock_pulsing_wall-grid200-report/`、`holy_trail-grid200-report/`。
- 证据图：`tmp-r44/r44-final.png`（三态 + 全时段 score 曲线）、`r44-alpha-ab.png`、
  `r44-t44-after.png`、`tail-solo/sheet.png`。
- A/B 帧：`tmp-r44/r44-alpha-legacy/`、`r44-embers-after/`、`r44-embers-legacy/`。

---

## 14.24 第四十五轮：缺口 27 根因坐实 —— 逐帧 `setStream` 重置 RNG 流（语义级修复）

承接 §14.23 的缺口 27。用户口径不变（「每 200ms 精确比对，实现准确参数与语义的效果」）、
§9.3 纪律不变（不造系数、不凑指标）。本轮先取双边逐时刻真值，再定位并修掉根因。

### 14.24.1 先证伪了 r44 的假设

r44 把缺口 27 记成「尾段寿命/发射结束比 Unity 晚约 0.6s」。本轮取证**证伪**：

- Unity 侧新增 `-vfxSoloIndex 20 -vfxTimes 2.8..5.2`（`docs/unity-ref/rpw_idx20_times/`）：
  idx20 solo `cover` 在 t=3.6 起衰减、t=4.2 近零、t=4.4 完全空帧；全幅同步。
- 更关键的是 `VFXBatchRenderer.DumpParticles`（`tmp-r45/unity-particles/rock_pulsing_wall-particles.json`）
  的**粒子级真值**：Unity idx20 在 t=4.4 **仍有 9 个粒子存活**（`alive=9`、
  `colorMeanA=0.0924`）、t=4.6 有 5 个、t=4.8 有 1 个、**t=5.0 才归零**。
  即 Unity 与我们的「粒子归零时刻」一致，画面空帧来自尾段粒子数少 + alpha 已淡到阈值下，
  **不是发射/寿命时序差**。系统级 `startLifetime` Range 也确认为
  `mode=3 TwoConstants min=2 max=1`（异常区间），`rateOverTime=50`、`duration=3`。

### 14.24.2 真根因：每模拟帧 `setStream` 把 RNG 流重置回序列开头

新增两个运行时探针 `tools/qa-r45-tail-probe.mjs` / `qa-r45-life-probe.mjs`
（单会话逐 200ms 读 `engine.runtimes` 的 Quarks `particleNum` / `age` / `life` / `color.w`
/ `emissionState` / `startLife` 生成器 / 逐粒子 `memory`）。注意 `qs.particles` 是**池数组**
（长度恒定 93），活跃数必须读 `qs.particleNum`——第一版探针读错，已修正。

- 稳态粒子数：Unity 76（t=2.8）→ 我方 90；逐时刻差值恒定 +14~+21。
- 我方存活粒子 `life=[1.70..1.98]`，直方图**只有 2 个桶**（`{"1.7":51,"1.9":39}`），
  均值 **1.825**；12 个粒子的 `memory` 数组只有 **2 种**取值。
- `startLife` 是 `IntervalValue(1,2)`、`indexCount=1`，随机槽 `memory[1]` 只有
  `0.9842` / `0.7025` 两值 → life 只有 `1.984` / `1.702`。
- 追到 `src/core/rng.ts`：`setStream(key)` **每次调用都 `streams.set(key, mulberry32(...))`**
  把该系统的流复位到初始位置（注释写明「重复调用会把该流重置到初始位置，重建系统时序列自洽」）。
  而 `engine.stepQuarks(dt)` 在**每一个 1/30 模拟帧**都调 `setStream` → 每帧新 spawn 的粒子
  都从同一批随机数取起 → 所有逐粒子区间值（`startLife` / `startSpeed` / `startSize` /
  `startColor` / `startTileIndex`）退化成少数固定值。
- 设计契约其实已经写对：`quarksBridge.ts` 在 `system.restart` 包层调
  `resetStream(streamKey)`，意图是「**只在重放起点复位一次**，之后流连续推进」。
  `stepQuarks` 用 `setStream` 直接破坏了这个契约。

已排除的其它假设：`IntervalValue.genValue` 是否按 `t=time/duration` 插值（否，只读 spawn
时的随机槽）、`startGen` 是否每粒子调用（是，`ParticleSystem.spawn` L833）、
`burstInterval=1.2` 默认值是否造成重复 burst（否，`emit()` 只按 `burst.time` 触发一次）。

### 14.24.3 修复

- `src/core/rng.ts` 新增 **`switchStream(key)`**：只切 `currentKey`、不覆盖已有流，
  流不存在时才初始化一次。并把 `setStream` 的注释改成明确的「构建/复位」语义，
  禁止在逐帧模拟里调用。
- `src/core/engine.ts`：`stepQuarks` 改用 `switchStream`；重放起点仍由 `seekQuarks` →
  `rt.qs.restart()` → `quarksBridge` 包层的 `resetStream(streamKey)` 统一复位，
  保证「同 seed / 同时间轴逐帧一致」。
- A/B 回退 `?legacyRngStream=1`：显式走旧 `setStream` 行为。沿用 r44 的安全设计——
  **正确语义硬编码为默认**，开关失效也只影响回退，不会静默退化成旧错误。

### 14.24.4 语义验证（决定性）

- **寿命分布恢复**：`life=[1.00..2.00]`、`lifeMean 1.536`（理论 1.5）、直方图 10 个桶
  全覆盖、12 个粒子 `memory` 各不相同。A/B：`legacyRngStream=1` 精确重现
  `lifeMean 1.825` / 2 桶，product 为 `1.536` / 10 桶 → 因果链坐实。
- **逐时刻粒子数对齐 Unity**（t=2.8→5.0）：
  `76/74/62/57/44/33/26/15/9/5/1/0`（Unity）→
  `90/90/83/73/63/53/43/33/23/13/4/0`（r44）→
  `74/73/67/55/46/34/27/16/8/5/2/0`（r45）。修复前系统性高 ~20%，修复后几乎逐点贴合。
- **200ms 精确比对**（`tmp-r45/*-grid200-report/`，复用 r44 Unity 真值帧）：
  rpw `emptyMismatchTicks [4.4,4.6] → []`、`meanIoU 0.3424 → 0.4214`（+23%）、
  `worstAt 4.4 → 1.6`（尾段不再是最大偏离点）、t=4.4 `score 0.6957 → 0.0005`、
  `o_cover 0.014 → 0.000`。t=4.4 我方帧 `cover/peak=0/0`，与 Unity 空帧逐像素一致。
  holy_trail 仍 `meanDiffPx≈75009` 恒定、`empty=[]`、`meanIoU 0.2785`，
  即它的时不变结构性超量（缺口 22/24/25）**未受本修复影响，如实记录无改善无回归**。
- **seed 可复现性**：同 seed 两次独立 Chrome 会话抓 t=2.8，`diffPx = 0`
  （`tmp-r45/repro-a|b`）。这是本轮修复的安全底线。
- **门禁**：`vue-tsc --noEmit` 0；`qa-trace` **1905 行 / 一致 1779 / 派生 104 /
  无出处 22 / diffs 0**；跳过 2.8GB 静态资源的编译链复验 `✓ built in 5.60s`。

### 14.24.5 必须如实登记的影响面（不粉饰）

RNG 是**全局流**：全库 17728 个系统里 **10680 个**含 `MinMaxCurve mode>=2` 随机区间，
修复后所有 Quarks 层的逐粒子随机数重新洗牌。因此：

- `embers` 同会话 A/B（product vs `legacyRngStream=1`）8 帧 **diffPx 合计 39347**，
  这与 r44「非图集层逐像素零回归」不同——但那是**局部 UV 语义修复**，本轮是**全局随机
  序列修正**，两者不可类比。
- rpw `meanDiffPx 142559 → 151285`、`oursMeanLum 0.0289 → 0.0275`、
  前中段（t=2.8~3.8）score 略有上升；`worstScore 0.7876 → 0.8076`。
  **尾段与 IoU 显著改善，前中段像素指标略有退让**。
- **结论：所有 r45 之前的像素级基线帧（tmp-r38 ~ tmp-r44）全部失效**，任何
  「逐像素零回归」的旧结论都不能再引用。下一步必须在**新 RNG 基线**下重抓参考帧、
  重新逐层校准此前在退化随机上凑出来的形状/幅度参数（缺口 22/23/24/25）。
  按 §9.3，本轮**不回退、不加拟合系数**去讨好 `meanDiffPx`。

### 14.24.6 产物清单

- Unity 真值：`docs/unity-ref/rpw_idx20_times/`（idx20 solo 13 帧 + 全幅 13 帧）、
  `tmp-r45/unity-particles/rock_pulsing_wall-particles.json`（24 系统 × 13 时刻粒子级真值）。
- 探针：`tools/qa-r45-tail-probe.mjs`、`tools/qa-r45-life-probe.mjs`（修复后支持 `EXTRA_QUERY`）。
- 数据：`tmp-r45/tail-probe.json`、`life-probe.json`、`legacy/life-probe.json`、
  `product/life-probe.json`。
- 200ms 帧/报告：`tmp-r45/*-grid200-ours/`、`tmp-r45/*-grid200-report/`。
- A/B 与复现：`tmp-r45/r45-embers-product|legacy/`、`tmp-r45/repro-a|b/`。
- 证据图：`tmp-r45/r45-final.png`（四态帧 + 粒子数三曲线 + 寿命直方图 + 汇总）。

## §14.25 第四十六轮（r46）· 缺口 22 主根因坐实：CustomData 侧表「同名桶 clamp」把 `x=250` 错配给 idx17

承接 §14.24 缺口 28（r45 基线重置后逐层重新取证）。用户口径不变（「每 200ms 精确比对，
实现准确参数与语义的效果」）、纪律不变（§9.3 不造系数、语义优先）。本轮在**新 RNG 基线**下
诊断 `holy_trail` 的时不变结构性超量，坐实并修掉一条**全库级语义错误**。

### 14.25.1 现象与逐层归因

- r46 诊断图 `tmp-r46/holy-diag.png`：Unity 全幅 4 个时刻都是**单个暗蓝柔光小圆点**；
  我方全幅是**固定位置灰白大圆晕 + 中心黑椭圆**，abs-diff 全时段恒定。
- 逐层 solo（`tmp-r46/holy-solo-sheet.png`，19 层）点名 **idx17 `FuzzAdd_Soft`（size 9.34）**：
  cover 0.0392，是唯一显著亮层（其余 18 层 ≤0.0085）。
- Unity 逐层真值 `docs/unity-ref/holy_trail_solo_cam46/byIndex/idx17_FuzzAdd_Soft/`（8 帧）：
  **peak 0.19~0.35、暗蓝 `[27,45,142]`~`[49,85,255]`、cover 0.0076~0.0145**。
  我方 idx17：peak 0.954、灰白 `[243,243,246]`、cover 0.0326 —— 颜色语义硬错，不是幅度差。

### 14.25.2 排除顶点色链路，锁定 Custom1 乘子

- 运行时颜色探针 `tools/qa-r46-color-probe.mjs`（`tmp-r46/color-probe-idx17.json`）：
  CPU 侧 `q.color = [0.0863, 0.1581, 0.5294, 1]` **已是暗蓝**（= `colorOL` 真值），
  `startColor` 白、age 0.967/life 2。→ 顶点色 CPU 侧正确。
- 检查 `SpriteBatch.ts`（`USE_COLOR_ALPHA` 恒开）、`particle_vert.glsl.ts`（`vColor = color`）、
  `particle_frag.glsl.ts`（`diffuseColor = vColor`）、`BaseSpriteBatch.ts:246-250`（写 color vec4）：
  链路完好，`vColor` 就是暗蓝。→ 灰白只能来自片元乘子。
- `tile_fragment.glsl.ts:70`：`diffuseColor.rgb *= (vCustom1.x + 1.0)`（r38 Custom1 亮度链）。
  侧表 `public/unity-presets/customdata/holy_trail.json` 里同名 `FuzzAdd_Soft` 有两条
  `x` 曲线：**mult=3（恒 1）** 与 **mult=250（1→0）**。暗蓝 × 251 → clamp 成灰白。
- 先排除 Fresnel：`unityDocFromApi.ts:1029` 用 `f_Fresnel > 0.5` 门控，而该字段在
  **全库 16282 个材质里 0 命中**（字段根本不存在），故 `UBERFX_FRESNEL` 从未开启；
  HLSL L1093 也确认 Fresnel 由 `_FRESNEL` keyword 门控（idx17 的 kw 不含）。非本因。

### 14.25.3 真根因：侧表产表过滤 + 消费侧出现序 clamp（全库 110 preset 系统性错配）

- **数据侧**：`tools/unity-customdata-yaml.py` 的 `_worker` 在正常产表路径用
  `is_effective()` **过滤掉非 effective 系统**（`enabled=false` 或 x/y 全 0），
  `holy_trail` 从 **19 → 12 条**，同时**丢失了每条在 Unity 全量列表中的下标**。
  `--verify` 路径（keep_all=True）本就取全量 —— 验证口径与产品口径不一致，是隐患源头。
- **消费侧** `unityLibrary.ts:mergeCustomData`：按 api dump 的**全量 19 系统出现序** +
  `goPath|name` 同名桶对齐，并用 `Math.min(i, cand.length - 1)` 兜底。
  `FuzzAdd_Soft` 在 api 有 **4 个**（idx4/5/7/17），侧表同 key 只剩 **2 条**：
  idx4→cand[0]=x3、idx5→cand[1]=x250、**idx7/idx17 被 clamp 复用 cand[1]=x250**。
- **Unity 全量真值**（`prefab_systems` 19 条未过滤解析，`tmp-r46/unity-systems-truth.json`）：
  **idx4/idx17 是 effective=false / x=0**（本该无 Custom1），idx5=x3、idx7=x250。
  → idx17 被错误注入 `×(250+1)`，这正是灰白亮晕。
- **影响面离线量化**：全库 **110 个 preset** 存在「同名桶 api 数 > 侧表数」，
  都会被 clamp 静默错配；这是与 r45 RNG 同级的结构性语义错误，不是单点特例。

### 14.25.4 修复（数据侧 + 消费侧，按文件边界由 2 个 agent 并行）

- **数据侧**（子 agent）：`tools/unity-customdata-yaml.py`
  ① `prefab_systems()` 排序后给每条写 `idx`（未过滤全量列表的 0-based 下标）；
  ② `_worker` 正常产表改为 `keep = systems` **恒全量、不再过滤**（`--verify` 行为不变）；
  ③ 写盘 payload 每条输出 `{"idx","name","goPath","customData"}`。
  全库重跑 683 个侧表：`prefabs=683 effective_systems=17343`，**683/683 文件 idx 连续从 0 起**，
  681/683 与 api systems 条数相等，逐条 name/goPath 同序一致 17334/17343。
- **消费侧**（主 agent）：`unityLibrary.ts:mergeCustomData`
  ① 侧表带 `idx` → **按 idx 精确配对**；
  ② 「结构性可信」判据（条数相等 + idx 连续覆盖 0..n-1）成立时信任 idx，
     **刻意不做逐条 name 硬校验**（全库有 9 条 YAML `'11'/'21'` vs dump `'1_1'/'2_1'`
     字面差异，idx/顺序仍严格对齐，硬校验反而会静默丢 Custom1）；
     仅条数不等/idx 不连续时才逐条核对 name；
  ③ 旧格式（无 idx）路径**去掉 `Math.min` clamp**，越界层视为「无 Custom1」；
  ④ 新增 A/B 开关 `?legacyCustomPair=1`：回退到旧「effective 过滤 + 出现序桶 + clamp」，
     用于精确复现修复前行为（新侧表已全量，仅回退对齐算法不足以复现，故同时模拟旧过滤）。
- **门禁同源** `tools/qa-trace.mjs`：同步改为 idx 精确配对（与运行时同源），
  否则门禁会按旧 clamp 口径误判。

### 14.25.5 验证（决定性，全部按 200ms 绝对时间网格同刻比对）

- **同会话像素 A/B**（`tools/qa-r46-c1-ab.mjs`，t=2.0、solo idx17、seed 1234）：
  A=product（现状，idx17 拿到 x=250）peak **0.9538** / 灰白 `[243,243,246]`；
  B=运行时清零 `xTable`（等价格 x=0）peak **0.1592** / 暗蓝 `[23,38,118]`；
  **diffPx=42906、maxDelta=220**。坐实 `x=250 → 灰白` 的因果。
- **修复后同会话 A/B**（`tools/qa-r46-verify.mjs`）：product 态 idx17 **已无 Custom1 表**
  （`before=absent`，Unity 语义）；运行时注入旧 `x=250` 曲线精确复现灰白（34667 B），
  与修复前完全一致。三层证据图 `tmp-r46/r46-final.png`：
  Unity peak 0.351 暗蓝 / BEFORE peak 0.954 灰白 / AFTER peak 0.159 暗蓝。
  `A vs Unity diffPx=38109` 明显优于 `B vs Unity diffPx=57780`。
- **逐系统参数级精确比对**（`tmp-r46/verify/systems-truth.json` vs 侧表 idx 真值）：
  **19/19 全等**（Curve 比 `docXMult==curveMultiplier`、Constant 比 `xTableMax≈constant`、
  `enabled=false` 比无表）；api[19] 与侧表 idx 顺序 name 全等。
  idx17：Unity `enabled=false/x=0` → 运行时 `enabled=false/无表` → `×(0+1)=1`。
- **200ms 全时段 A/B**（30 时刻 t=0.2..6.0，Unity `holy_trail_grid200` 真值 30 帧）：
  | 指标 | legacy（修复前） | product（修复后） |
  |---|---|---|
  | meanDiffPx | **75008.8** | **62846.8** |
  | worstScore | 0.22806 @2.4 | **0.13998** @3.4 |
  | meanAbsDLum | 0.00898 | **0.00368** |
  | oursMeanLum | 0.03698（Unity 0.028，超 32%） | **0.02432**（欠 13%） |
  | meanIoU | 0.2785 | 0.2452（**略降**） |
  | emptyMismatchTicks | [] | [] |
  **30/30 时刻 diffPx 与 score 全部改善**。且 legacy `meanDiffPx=75008.8` 与 r45 基线
  「holy_trail ≈75009 恒定」**逐位吻合** → `?legacyCustomPair=1` 精确复现修复前行为，
  改善来自语义修复而非拟合系数。
- **门禁**：`vue-tsc` 0；`qa-trace` 1905 行、无出处 22、diffs 0；
  `--verify` **414/414 match / diff 0 / miss 0**（改动前、改动后、全库重跑后各一次）；
  `vite build --emptyOutDir=false` ✓ 223 modules / 1483.40 kB / 1m48s。

### 14.25.6 必须如实登记的残余与影响面（不粉饰）

- **缺口 22 未完全闭合**：颜色语义硬错（灰白→暗蓝）已修，但 idx17 **幅度仍偏暗偏小**
  （修复后 peak 0.159 / cover 0.0039 / bboxW 0.076 vs Unity peak 0.352 / cover 0.0145 /
  bboxW 0.136），**中心黑椭圆仍在**。这是 `_Soft` 层的软粒子 fade / `Default-Particle`
  内置贴图 alpha 与尺寸口径问题，不是 Custom1 配对根因，按 §9.3 不硬压 alpha、不造系数。
  全幅 `meanDiffPx` 仍恒定 ~62800，说明还有别的偏满层待逐层归因。
- **`meanIoU 0.2785→0.2452` 略降**：灰白大晕消失后 bbox 收缩，与 Unity 柔光球的
  重叠面积反而变小；这是形状/幅度未闭合的连带结果，不做特例回退。
- **全库基线影响面**：Custom1 配对是全库级语义修正（110 个 preset 同名桶错配被纠正），
  这些 preset 的像素帧会变化。**r45 之后重建的新基线中，含同名桶压缩的 preset 部分失效**，
  需在新 Custom1 基线下重新逐层取证；不含同名桶的 preset 逐像素不变（配对结果相同）。
  数据侧另登记 4 处异常（未自行修复）：`demobase`（侧表 0 / api 365）、
  `arpg_poison_arrow_rain_with_cast`（17/37）条数不等；`sm_chest_wooden_e_withcoins` 空；
  `5_epic_red`/`blood_curse` 共 9 条 name 字面差异（idx 对齐不受影响）。

### 14.25.7 产物清单

- 代码：`tools/unity-customdata-yaml.py`、`src/core/unityLibrary.ts`、`tools/qa-trace.mjs`。
- 数据：`public/unity-presets/customdata/*.json`（683 全量重跑，带 idx）。
- 探针：`tools/qa-r46-color-probe.mjs`、`qa-r46-c1-ab.mjs`、`qa-r46-verify.mjs`。
- 真值：`tmp-r46/unity-systems-truth.json`（Unity 19 系统全量）、
  `tmp-r46/color-probe-idx17.json`、`tmp-r46/verify/systems-truth.json`。
- 200ms 帧/报告：`tmp-r46/grid200-product/`、`grid200-legacy/`、
  `grid200-report-product/`、`grid200-report-legacy/`（含 report.csv/json/curves/timeline/worst）。
- 证据图：`tmp-r46/r46-final.png`、`holy-diag.png`、`holy-solo-sheet.png`、`holy-idx17.png`、
  `tmp-r46/c1-ab/{A-product,B-no-custom1}.png`、`tmp-r46/verify/idx17-{A-fixed,B-legacy}.png`。

## §14.26 第四十七轮（r47）· 缺口 29 主根因坐实：Unity 左手系 → three 右手系缺手性转换，画面整体水平镜像

承接 §14.25 缺口 29（r46 残余「全幅 ~62800 结构性超量 + idx17 幅度偏小 + 中心黑椭圆」）。
用户「继续优化」；口径不变（200ms 绝对时间网格同刻精确比对）、纪律不变（§9.3 不造系数、语义优先）。
本轮先做差异形态诊断，坐实所谓「超量」其实是**位置错配**，并修掉一条与 r45 RNG / r46 Custom1
同级的全库级语义错误。

### 14.26.1 形态诊断：不是幅度超量，是整体水平镜像

- r46 product 200ms 报告逐时刻：`centroidDx` 全时段恒定 **+0.0957~+0.1012**、
  `centroidDy` **-0.0049~-0.0012**（几乎为 0）；`u_cover 0.0203` vs `o_cover 0.0107`、
  `u_bboxW 0.159` vs `o_bboxW 0.128`、`u_peak 1.0` vs `o_peak 0.79` —— 我方是
  **「偏小 + 固定右移」**，不是 r46 账本推测的「别的偏满层」。
- t=2.0 精确测量（BG=(5,5,8)/tol=12）：Unity `cx=0.4512 / cy=0.4724`、
  product `cx=0.5469 / cy=0.4709`，**水平错开 0.0957（≈98 px）、垂直仅 -0.0015**。
  `tmp-r47/holy-t2-truth.png` 的 ABS DIFF 是两个左右分离的亮斑，不是亮度差。
- 逐层 solo 交叉：Unity 4 层 `FuzzAdd_Soft` 真值 `cx=0.4391~0.4514`（全在左），
  我方 19 层 `cx=0.531~0.574`（全在右）—— **所有层统一右移**，不是单层发射位置问题。
- api dump `holy_trail` 19 个系统 `worldPos.x` **全为 0**；Unity 批渲日志
  `-vfxCam 9.0909,5.4545,32.8277 / -vfxTarget 0,0,4.04 / -vfxFov 46` 与 Web `doc.camera`
  逐位一致，运行时 `qa-cam.mjs` 也确认 `pos/target/fov/aspect` 一致（`rotY 0.3009` 与
  lookAt 数学吻合）。→ 相机参数没错，错的是**坐标系手性**。

### 14.26.2 真根因：Unity 左手系 vs three 右手系，right 向量恰好反号

- Unity `Quaternion.LookRotation`：`right = cross(up, forward)`；three `Camera.lookAt`：
  `right = cross(forward, up)`。二者 X/Z 分量**恰好反号、up 同向** —— 精确解释
  「X 偏 0.096、Y 完全对齐」。
- 独立数学验证（fov 46 / aspect 1）：点 `(0,0,-1.01)` 投影
  Unity `sx=0.4494 / sy=0.4715`、three 现状 `sx=0.5506 / sy=0.4715`，`dx=+0.1012 / dy=0`；
  target `(0,0,4.04)` 两者同为 `(0.5,0.5)`。Web 当前画面 ≡ Unity 画面的水平镜像。
- 关键放大条件：`holy_trail` 的 **target.z=4.04，而 19 层中 15 层 worldPos.z=-1.01**
  （Δz=-5.05），手性差异被透视放大到 0.096；`rock_pulsing_wall` 的 target.z=0、
  粒子围绕原点分布，手性影响被抵消，故 r44~r46 从未从质心上暴露（这也是此前多轮未发现的原因）。
- 数据边界：`unityLibrary.ts:mergeLegacyCamera` 把 Unity 参考相机（legacy vfx 的 `camera`）
  **原样**写进 `doc.camera`；`unityDocFromApi.ts:735` 也把 `worldPos` 原样写进
  `transform.position`。Unity 数据进入 three 时缺手性转换，是链路上真实缺失的一环，
  不是参考帧问题（`BatchRenderVFX.cs:1340-1341` 就是标准
  `cam.transform.position=FixedCam; LookAt(FixedTarget)`）。

### 14.26.3 运行时 A/B 坐实（同会话，不改源码）

- `tools/qa-r47-cam-hand.mjs`：单会话两态，A=产品现状（相机 x=+9.0909），
  B=运行时把 `doc.camera.position[0]` 取反并 `applyCamera(true)`（x=-9.0909）。
- 运行时投影真值：A `projAtZminus1=[0.5506,0.4715]` → B **`[0.4494,0.4715]`**，
  **与 Unity 数学投影逐位相同**；`rotY 0.3009→-0.3009`，`aspect=1`。
- 像素级（t=2.0，Unity `holy_trail_09.png`）：A `diffPx=31810 / cx偏差 +0.0957 /
  bboxIoU 0.2115`；B `diffPx=15830 / cx偏差 +0.0033 / bboxIoU 0.7378`
  —— diffPx **-50%**、IoU **3.5×**。
- 三态图 `tmp-r47/cam-hand/cam-ab.png`：B 亮斑回到 Unity 位置；**黑椭圆洞 A/B 都在**，
  证明它是与手性无关的独立残余。

### 14.26.4 修复（最小边界 + A/B 回退）

- `src/core/unityLibrary.ts` 仅改 `mergeLegacyCamera`：产品路径对 `position[0]` 与
  `target[0]` 同步乘 `-1`；新增 `?legacyCameraHandedness=1` 精确回退（不转换）。
- 刻意**只动「Unity 数据进入 three」的边界**：`presets.ts` 里为 three 手写的程序化机位、
  `unityDocFromApi.ts:1134` 的兜底相机都不经过此函数，不受影响。
- 未同步转物体/旋转/速度/shape 的 X 分量（见 14.26.6 残余），本轮不凭猜测扩面。
- `tools/qa-trace.mjs` 无需改（本次不涉配对口径）。

### 14.26.5 验证（全部 200ms 绝对时间网格同刻）

- 双边三份 `times.json` 一致（30 时刻 0.2..6.0、`equal=True`）；`EXPECTED_OBJECTS=19`。
- `regression-capture.mjs` 抓 product / `?legacyCameraHandedness=1` 两组 30 帧，
  `qa-grid200-compare.py` 逐时刻比对：

  | 指标 | legacy（修复前） | product（修复后） |
  |---|---|---|
  | meanDiffPx | **62846.8** | **47141.8**（-25.0%） |
  | meanIoU | 0.2452 | **0.7737**（3.15×） |
  | worstScore | 0.13998 @3.4 | **0.13368** @3.4 |
  | worstDiffPx | 62686 | **47168** |
  | meanAbsDLum | 0.00368 | 0.00369（**几乎不变**） |
  | oursMeanLum | 0.02432 | 0.02431（**几乎不变**） |
  | centroidDx | +0.0957~+0.1012 | **-0.0005~+0.0033** |
  | emptyMismatchTicks | [] | [] |

- **30/30 时刻 product 在 diffPx 与 bboxIoU 上同时更优**。legacy 组均值与 r46 product 基线
  （`62846.8 / 0.2452 / 0.13998 / 0.02432`）**逐位吻合** → 回退开关精确复现修复前，
  改善来自语义修复而非拟合。`meanAbsDLum` 与 `oursMeanLum` 几乎不变，进一步证明
  **没有动亮度/幅度**。
- 三态证据图 `tmp-r47/r47-final.png`：UNITY `cx=0.4512` / LEGACY `0.5469` /
  PRODUCT `0.4545`；ABS DIFF 从「两个分离亮斑」变成「单个」，位置闭合。
- **跨 preset 回归（rpw，5 时刻 0.2/1.0/2.0/3.0/4.4，各抓 product+legacy）**：
  合计 `diffPx 516874→497108`（**净改善 +3.82%**），t=1.0/2.0/3.0 的 IoU 分别
  `0.3180→0.3237`、`0.2516→0.3067`、`0.3523→0.4261`；**t=0.2 有 1/5 时刻轻微变差**
  （`178708→181433`，+1.5%，`IoU 0.3106→0.2920`），如实登记不粉饰。
- 门禁：`vue-tsc` 0；`qa-trace` 1905 行 / 无出处 22 / **diffs 0**；
  `vite build --emptyOutDir=false` ✓223 modules / 1483.57 kB / 1m7s。

### 14.26.6 必须如实登记的残余与影响面（不粉饰）

- **缺口 29 未完全闭合**：位置镜像已修，但 idx17 **幅度仍偏暗偏小**、**中心斜黑椭圆洞仍在**
  （r47 三态图 LEGACY/PRODUCT 都有、UNITY 没有）。19 层 solo 只有 idx17/idx18 可见，
  两者中心都有黑点；idx17 材质 `Default-Particle` / `f_SoftFadeFactor=1` /
  `c_AlphaOverrideChannel=[1,0,0,0]`，归软粒子 fade / 内置贴图 alpha / 尺寸口径，
  **不是手性问题**，需独立一轮 Unity 真值。全幅 `meanDiffPx` 仍 ~47142。
- **新增缺口 30：全量世界坐标手性转换未完成**。本轮只转了相机 X；全库 17728 系统中
  **3938 个（22.2%）`worldPos.x/localPos.x ≠ 0`**、818 个 vfx 里 668 个相机 x≠0、
  33 个 target.x≠0。物体/发射器 X、旋转欧拉角、`velocityOL`/`shape` 的 x 分量、
  mesh 顶点都还没转。数学上「只转相机」对 x=0 场景精确，对 x≠0 场景仍有
  `1.906·p.x` 量级残余（rpw t=0.2 轻微变差即此因）。完整转换需逐字段取证，
  **按 §9.3 不凭猜测扩面、不造系数**。
- **第三次全库级基线影响面**：继 r45（RNG）、r46（Custom1 配对）之后，r47 相机手性
  同样改变**所有 Unity preset** 的画面水平位置。tmp-r38~r46 的像素级基线帧在
  「手性」口径上再次失效；本轮 A/B 已用 `?legacyCameraHandedness=1` 建立修复前精确对照，
  后续逐层验收必须在**新 RNG + 新 Custom1 + 新手性三基线**下重新取证。
  不含非零 X 物体的 preset（如 holy_trail）位置已精确闭合。

### 14.26.7 产物清单

- 代码：`src/core/unityLibrary.ts`（`LEGACY_CAMERA_HAND` + `mergeLegacyCamera` X 取反）。
- 探针：`tools/qa-r47-cam-hand.mjs`（同会话相机 A/B + 运行时投影真值）。
- 200ms 帧/报告：`tmp-r47/grid200-product/`、`grid200-legacy/`、
  `grid200-report-product/`、`grid200-report-legacy/`；rpw `tmp-r47/rpw-{product,legacy}/`。
- 证据图：`tmp-r47/r47-final.png`、`holy-t2-truth.png`、`ours-19layers.png`、
  `cam-hand/cam-ab.png`、`cam-hand/{A-current,B-mirror-x}.png`。
- 真值：`tmp-r47/cam-hand/{A-cam,B-cam}.json`（运行时相机/投影）。

## §14.27 第四十八轮（r48）· 缺口 29 残余坐实：depth prepass 把编辑器辅助 picker 球写进深度，软粒子中心 fade 被压成黑椭圆洞

承接 §10 首项，攻 r47 留下的「中心斜黑椭圆洞 + idx17 幅度偏暗」。口径仍是
200ms 绝对时间网格逐时刻同刻比对、语义优先、§9.3 不造系数。

### 14.27.1 形态诊断与排除链

- **排除「主贴图自带中心洞」**：`public/unity-presets/textures/builtin/Default-Particle.png`
  为 64×64 标准白色圆点，中心 RGBA mean `[221.5,221.7,221.6,221.3]`、四角 alpha `0.0`，
  中心无洞。
- **排除 `_AlphaOverride`**：`holy_trail` idx17 材质 `alphaOverride=null`、kw 不含
  `_USEALPHAOVERRIDE`；idx18 有 `_USEALPHAOVERRIDE` 且主贴图是
  `RainbowMirrorNoise_HighRes`。两层贴图/alpha 链完全不同，却**中心都有黑点**，
  共同点只剩 `_USESOFTALPHA`（idx17 `f_SoftFadeFactor=1`、idx18 `0.297`）。
- **读通 shader 链**：`tile_fragment.glsl.ts` 的 `UBERFX_ALPHAMAP` / `UBERFX_NO_FEATHER` /
  `UBERFX_DISSOLVE` 不动中心；`soft_fragment.glsl.ts` 里
  `softParticlesFade = saturate(SOFT_INV_FADE_DISTANCE * ((viewDepth - SOFT_NEAR_FADE) - linearDepth))`、
  `gl_FragColor.a *= softParticlesFade`；`soft_pars_fragment.glsl.ts` 提供
  `depthTexture` / `projParams` / `softParams` / `linearize_depth`。
  黑洞只可能来自 `SOFT_PARTICLES` 读到的场景深度。

### 14.27.2 真根因（两次独立 A/B 互证）

- `tools/qa-r48-hole-ab.mjs`：dump 出 `nBatches 16`，其中
  i5/i6/i7/i9/i10/i11/i12/i13/i14/i15 共 **10 个 batch 带 `SOFT_PARTICLES` define**；
  `softParams` 有 `[0,1]`、`[0,0.3333]`、`[0,5]`、`[0,4.5249]`、`[0,1.8416]`、`[0,3.3670]` 等。
  关断这 10 个 define 后中心 core mean `0.0566→0.1574`、min `0.0205→0.1294`、
  peak `0.1592→0.1886` —— 黑洞消失。
- `tools/qa-r48-scene-ab.mjs`：dump `scene.children`（`nChildren=10`，含
  `Group(children=19)`、`BatchedRenderer(children=16)`、`GridHelper(visible=false)`、
  `Group(children=0)`）。**隐藏所有非 quarks 可见对象**后，`B-hide-helpers` 与
  `B-no-soft` **逐位一致**（core mean `0.1574` / min `0.1294` / peak `0.1886` /
  cover `0.01250`）。
- **结论**：不是 shader alpha 口径问题。`renderDepthPrepass()` 里
  `scene.overrideMaterial = MeshDepthMaterial` 会覆盖所有材质，使 `createRuntime()`
  为每个对象创建的 `opacity=0 / colorWrite=false / depthWrite=false` **编辑器辅助
  picker 球被强制写进深度**。Unity 参考场景无辅助对象、无遮挡时 soft fade 应为 1，
  Web 侧却因这些辅助球产生局部遮挡，把软粒子中心 fade 成 3~4 个重叠黑椭圆。
  全库 `kind==='model'` 对象数 0（缺口 5），隐藏 `root` 不会丢真实遮挡语料；
  将来真有 model 语料需按「不透明 model」白名单单独接回，而不是整体隐藏。

### 14.27.3 运行时 A/B 坐实

`T=2.0` solo idx17：A=product（修复前）core mean `0.0566` / min `0.0205`；
B=关断 `SOFT_PARTICLES` core mean `0.1574` / min `0.1294`；C=隐藏辅助对象与 B 逐位一致。
`qa-r48-scene-ab.mjs` 的 `scene-dump.json` 证明辅助对象确实存在于 `scene.children`。

### 14.27.4 修复（只动 Web 渲染链，不碰 Unity 语义）

`src/core/engine.ts` 新增 `?legacyDepthPrepass=1` 精确回退开关，`renderDepthPrepass()`
保存并隐藏编辑器辅助容器、渲染后恢复：

```ts
const LEGACY_DEPTH_PREPASS =
  typeof location !== 'undefined' &&
  /(?:^|[?&])legacyDepthPrepass=1(?:[&#]|$)/.test(location.search)
```

```ts
const prevRoot = this.root.visible
const prevGrid = this.grid.visible
...
if (!LEGACY_DEPTH_PREPASS) {
  this.root.visible = false
  this.grid.visible = false
}
...
this.root.visible = prevRoot
this.grid.visible = prevGrid
```

刻意不改 `quarks` 批次、`softParticles` 装配或任一 shader chunk；产品路径默认正确语义硬编码。

### 14.27.5 200ms 绝对时间网格精确验证

三份 `times.json`（Unity ref / product / legacy）逐项一致：`count=30`、`step=0.2`、
`t=0.2..6.0`，同刻比对成立。

- **`legacyDepthPrepass=1` 汇总与 r47 product 基线逐位吻合**：
  `worstScore 0.13368@3.4` / `meanDiffPx 47141.8` / `meanAbsDLum 0.00369` /
  `meanIoU 0.7737` / `unityMeanLum 0.028` / `oursMeanLum 0.02431` /
  `worstDiffPx 47168` / `emptyMismatchTicks []`。证明 A/B 只有 depth prepass 一个变量。
- **product**：`worstScore 0.13368→0.11596`（-13.3%）、
  `meanAbsDLum 0.00369→0.00251`（-32%）、
  `oursMeanLum 0.02431→0.02549`（向 Unity `0.028` 靠拢）、
  `meanDiffPx 47141.8` 不变、`meanIoU 0.7737` 不变、`emptyMismatchTicks []`。
- **口径澄清**：`qa-grid200-compare.py` 的 `diffPx = (|Unity-ours|>0).sum()`，
  阈值 0、对幅度不敏感，故恒定 `47141.8`；真正反映幅度的是
  `meanAbsDLum` / `oursMeanLum` / `score`。`bboxIoU` 零变化 + 质心变化
  `≤0.0029`（≈3px/1024，mask 阈值边界微扰）才是「形状/位置未动」的证据。
- `tools/qa-r48-grid-compare.py` 逐时刻复核：差异 ROI 自动定位
  `(438,461)-(523,528)`（86×68，正是中心黑椭圆洞），逐帧差异像素合计 `60978`，
  **99.93% 差异像素是 product 更亮**；`|dLum|` **30/30** 改善、
  `oursMeanLum` **30/30** 抬升、core ROI **30/30** 更贴近 Unity。
- `score` **27/30 改善**（最大 `-0.02805`），**3/30 略变差**
  （t=0.2 `+0.00193` / 0.4 `+0.00466` / 0.6 `+0.01652`）。分项归因坐实：
  三时刻变差全部来自 `0.5·|maskMean差|` 上升
  （`0.00781→0.01333` / `0.00856→0.01740` / `0.00243→0.02319`），
  而同期 `2·|dLum|` 与 `|dCover|` 分项**都是改善的**；t=0.8 起 maskMean 分项
  也转改善（`0.02008→0.00382`）。属「早期 soft 层亮度时间曲线与 Unity 不一致」的真实残余，
  不做特例回退、不调 `brightness` / `alphaGamma` / 拟合系数。
- 单点复验 `T=2.0 OUT=tmp-r48/verify-product node tools/qa-r48-hole-ab.mjs`：
  `A-product.png` 与 `B-no-soft.png` 均 `18624 B`，`diffPx(>12)=0` ——
  产品路径在无遮挡时 soft fade=1 与关断软粒子等价。
- 证据图 `tmp-r48/grid200-ab/{full-ab,core-ab,core-curve}.png`：
  `LEGACY r47` 中心是 3~4 个重叠黑椭圆，`PRODUCT r48` 完全消失；
  第四栏 `|prod-legacy|×3` 只在中心 ROI 有信号，形状/位置无变化。
- 门禁：`vue-tsc --noEmit` **0**；`qa-trace` **1905 行**
  （一致 1779 / 派生 104 / 无出处 22 / **diffs 0**）；
  `vite build --emptyOutDir=false` **✓223 modules** / `1483.79 kB` / `27.68s` /
  `index-w4jLCmgO.js`。

### 14.27.6 必须如实登记的残余与影响面（不粉饰）

- **缺口 29 仍未完全闭合**：中心黑椭圆洞已闭合，但 **idx17 幅度仍偏暗偏小**。
  core ROI mean 仅为 Unity 的 `0.745 (t=2.0)` / `0.559 (t=3.4)` / `0.829 (t=6.0)`；
  core min `leg 0.0205 → prod 0.0286`，Unity `0.0421`。放大图里 Unity 中心接近纯白、
  product 是灰蓝柔光且带云絮状噪声纹理（Unity 平滑）。全幅 `meanDiffPx 47141.8`
  是 `>0` 计数口径，**不代表幅度闭合**。下一轮需按 Unity solo 真值判
  `Default-Particle` alpha / `_USESOFTALPHA` fade / size / detailNoise 口径，
  按 §9.3 不硬压 alpha、不造系数。
- **早期 3 时刻 `score` 略变差**（见 14.27.5），如实挂账，不粉饰、不回退。
- **第四次全库级影响面**：depth prepass 修复影响**所有启用 `SOFT_PARTICLES` 的
  preset**（全库 8472 层 kw 开且 `f_SoftFadeFactor>0`），凡场景含编辑器辅助对象者
  软粒子中心 fade 都会被修正。与前三次**性质不同**：r45（RNG）/ r46（Custom1 配对）/
  r47（相机手性）改的是 Unity 语义口径，r48 改的是 **Web 渲染链自身 bug**
  （辅助几何污染深度），不改变 Unity 真值口径；但含 soft 层 preset 的 r47 及更早像素基线
  在该口径下同样失效，需在新基线下重新逐层取证。
- **缺口 30 未动**：全量世界坐标手性转换仍未完成（22.2% 系统 `x≠0`），
  rpw t=0.2 轻微变差仍挂账。
- 数据侧异常（`demobase` / `arpg_poison_arrow_rain_with_cast` /
  `sm_chest_wooden_e_withcoins`、9 条 name 字面差异）仍只登记未修。

### 14.27.7 产物清单

- 代码：`src/core/engine.ts`（`LEGACY_DEPTH_PREPASS` + `renderDepthPrepass()` 隐藏辅助容器）。
- 探针：`tools/qa-r48-hole-ab.mjs`（batch defines/uniforms dump + `SOFT_PARTICLES` 关断 A/B）、
  `tools/qa-r48-scene-ab.mjs`（`scene.children` dump + 隐藏辅助对象 A/B）、
  `tools/qa-r48-grid-compare.py`（200ms 全幅 A/B 逐时刻复核 + 差异 ROI 自动定位 + 三张证据图）。
- 200ms 帧/报告：`tmp-r48/grid200-product/`、`grid200-legacy/`、
  `grid200-report-{product,legacy}/`、`grid200-ab/summary.json`。
- 证据图：`tmp-r48/hole-fix.png`、
  `tmp-r48/grid200-ab/{full-ab,core-ab,core-curve}.png`、
  `tmp-r48/hole-ab/`、`tmp-r48/scene-ab/`、`tmp-r48/verify-product/`。
- 门禁日志：`tmp-r48/{typecheck,qa-trace,build}.log`。

## §14.28 第四十九轮（r49）· 建立研发 Roadmap 与逐项推进协议；P0-3 台账修订完成；P1-1 参数级归因

承接用户「整理成研发 roadmap，逐项推进」。本轮**不改产品代码**（`src/` 零改动），
产出可追踪台账 + 一项可闭合的文档修订 + 当前指针的参数级取证。

### 14.28.1 Roadmap 与推进协议

新增 `docs/ROADMAP.md`：分 P0~P5 六个 Phase、逐项 ID、类别（未实现 / 实现错误 /
实现不完全 / 判据缺失）、前置依赖、是否需 Unity 侧真值、DoD 验收口径、影响面、
状态栏、推进日志。§0 定义逐项推进协议 7 条：200ms 三表同刻、A/B 可回退且
legacy 与上一轮基线逐位吻合、逐层取证（全幅指标不作验收）、门禁全绿、
`§14.x`+HANDOFF+memory 三处落账、残余如实登记、状态回填。
推进规则：**一次只推进一个 ID；完成或明确阻塞后再移到下一项**；阻塞标 ⛔ 并写明缺什么真值。
任务 `#66`~`#74` 与 Phase 对齐。

### 14.28.2 P0-3 ✅ 完成：soft fade 过时台账修订

r48 盘点发现 `HANDOFF.md` 缺口 5 与 `unity-semantics-map.md §14.3` 仍是 r10 口径
（`softParticles:false` / unsupported / 无独立 depth prepass），与代码矛盾。
本轮改为：r33 已按 kw + `f_SoftFadeFactor` 装配
（`quarksBridge.ts:1854` `softParticles = softFade>0 && useSoftAlpha`）、
`engine.ts:974` 有 `setDepthTexture(rt.depthTexture)`、r48 修了 depth prepass
（§14.27、`?legacyDepthPrepass=1` 回退）；`unity-semantics-map.md §14.3` 加历史状态说明。
**保留真实残余**：vendor `soft_fragment.glsl.ts` 把线性化场景深度与未线性化
`-mvPosition.z` 相减，两侧空间不一致，不是 Unity HLSL L639-654 的
「两侧同为 `_ZBufferParams` 线性眼深度」口径。

### 14.28.3 P1-1 参数级归因（🔵 已归因 / ⛔ 判据阻塞）

新增可复跑探针 `tools/qa-r49-size-probe.mjs`（`T=2.0 OUT=tmp-r49`），
读 `holy_trail` idx17 的 api 真值 → doc → quarks 运行时粒子状态 + 两张 solo 抓帧。
`tmp-r49/size-probe-idx17.json`：

- `doc.modules.sizeOverLifetime=false`、api 却带
  `sizeOL.keys=[[0,0,0,1],[1,1,1,0]]`；运行时 `behaviors=["ColorOverLife"]`
  → **无 SizeOverLife**，`modOn('sizeOL')` 门控正确。
- `particleNum=1`；`size=startSize=[9.34,9.34,9.34]` 与 api `size=9.34` **逐位一致**；
  `age=0.967 / life=2`（lifeT≈0.483）；`color=[0.0863,0.1581,0.5294,1]`（暗蓝、alpha=1）。
- `doc.render.textureId="tex_u_default_particle"`（主贴图已接，非 `mat.map`）；
  `mat.kw="_SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DOUBLESIDED_ON"`、`softFade=1`、
  `alphaCh=[0,0,0,1]`、`channel=[1,1,1,0]`。

**七条排除链**（逐条坐实，均非幅度主因）：

| # | 假设 | 证据 |
|---|---|---|
| 1 | sizeOL 误挂把尺寸压成 0→1 | `modules.sizeOverLifetime=false` + 运行时无 SizeOverLife behavior |
| 2 | startSize 被额外缩放 | 运行时 9.34 = api 9.34 |
| 3 | `fadeIn=0.12/fadeOut=0.35` 额外衰减 | 只在自研 Sprite 路径 `particles.ts:1472` 与手写 `presets.ts` 消费；api dump 无此字段；quarks 路径不读 |
| 4 | colorOL alpha 偏低 | `grad.a=[[0,0],[1,0.098238],[1,0.968566],[0,1]]` 为 `[alpha,time]`，lifeT≈0.483 在平台期 alpha=1；运行时 `color.a=1` |
| 5 | soft fade 压暗 | r48 已证无遮挡时 fade=1 与关断 `SOFT_PARTICLES` 逐位一致 |
| 6 | 位置/手性残余 | 我方 `cx=0.4514` 与 Unity **逐位一致** |
| 7 | 自定义边缘羽化削边 | 运行时给 7 个 feather-ON batch 补 `UBERFX_NO_FEATHER` 后 **A/B 逐像素零变化**（`diffPx(>12)=0 / maxDelta=0`） |

**收敛结论**：幅度残余不在粒子参数 / 模块门控 / 位置 / 羽化 / soft fade，而在
**材质-贴图-混合的 alpha 幅度链**。t=2.0 solo 七指标 vs Unity 8 帧
（**量级参照，非同刻**）：`bboxW 0.1260/0.1732=0.727×`、
`cover 0.0125/0.0236=0.530×`、`peak 0.1886/0.2905=0.649×`、
`maskMean 0.0740/0.0986=0.750×`、`meanLum 0.0212/0.0225=0.944×`。
可见面积收缩比峰值衰减更明显，符合「整体 alpha 偏低 → 边缘先被 BG 容差 12 截断」。
剩余候选：`Default-Particle` 内置贴图 alpha 采样 / 颜色空间、
`c_MainAlphaChannel` 的 `ChannelPickerAdd`、additive 混合与 premultiplied 口径。

**判据阻塞（如实登记）**：`docs/unity-ref/holy_trail_solo_cam46/byIndex/idx17_FuzzAdd_Soft/`
8 帧是 r44 **之前**的「8 帧均值/相位」口径，无 `-vfxTimes`、无绝对时刻，
双边 span 来源不同、同帧号不一定同刻 → **不能做 200ms 同刻验收**。
ROADMAP 新增 **P5-5**（补 idx17 的 Unity 200ms solo 真值 + `Default-Particle` alpha 采样真值）。
在此之前按 §9.3 不造系数、不改 alpha 链。当前指针移到 **P1-2** 或 **P5-5 / P5-2**。

### 14.28.4 门禁与产物

- 本轮 **`src/` 零改动**（只改 `docs/` 与新增 `tools/` 探针），沿用 r48 全绿门禁记录
  （`vue-tsc` 0 / `qa-trace` diffs 0 / `vite build` ✓223）；未重跑 200ms 网格
  （无产品代码改动，不做无意义复跑）。
- 产物：`docs/ROADMAP.md`、`tools/qa-r49-size-probe.mjs`、
  `tmp-r49/size-probe-idx17.json`、`tmp-r49/solo-idx17-t2.png`、
  `tmp-r49/solo-idx17-t2-no-feather.png`、`tmp-r49/size-probe.log`；
  修订 `docs/HANDOFF.md`（口径日期 r49 / 缺口 5 / 缺口 29 / §10）、
  `docs/unity-semantics-map.md §14.3`。

## §14.29 第四十九轮（r49 第二轮）· ROADMAP P1-2：`silver_shootingstar` 逐层归因完成，坐实 cover 超量三来源与 `Uber Cubemap` 未实现语义

> 用户指令：**「继续」**（按 `ROADMAP.md §5` 当前指针推进 P1-2）。
> 口径：语义优先、200ms 绝对时间网格同刻、`HANDOFF.md §9.3` 不造系数 / 不硬压 alpha /
> 不凑视觉。本轮 **`src/` 零改动**，只做取证与台账。

### 14.29.1 口径纠正：旧账 `.2760 vs .0223` 不是当前基线

`P1-2` 标题里的 `.2760 vs .0223` 出自 §14.22 的 r43 A/B 表
（`silver_shootingstar | r42 / r43 | meanLum .0902 | cover .2760 | maskMean .3910 | peak .9860 | bboxW/H .685/.627`），
是 **r44 之前的「8 帧均值 / 相位」口径**。此后 r45（RNG `switchStream`）、r46（Custom1 精确配对）、
r47（相机手性）、r48（depth prepass）是**四次全库级语义修正**，`ROADMAP.md P0-1` 已明确
「tmp-r38~r46 像素基线标废」。因此本轮不拿旧数字对，而在当前三基线 + r48 下重新抓帧。

Unity 侧 `docs/unity-ref/silver_shootingstar_cam46/index.json` 与
`solo_cam46/index.json` 均只有 `{"count":1,"frames":8,"duration":5,...}`、
**无 `-vfxTimes`、无绝对时刻** → 与 P1-1 的 `idx17_FuzzAdd_Soft` 8 帧同构，
**只能作量级 / 形状参照，不能做 200ms 同刻验收**。

### 14.29.2 逐层取证：14 层 solo + 全幅，Unity 8 帧 + 2 层 solo

新增 `tools/qa-r49-solo-sheet.mjs`（一次加载，循环 14 层各截一帧 + 全幅，t=2.0，
口径沿用 `docs/unity-probe/regression-capture.mjs` 的 `S.time=t; renderFrame(t)` +
`o.visible; S.version++`），产物 `tmp-r49/silver/layer_00..13.png`、`full.png`、`layers.json`。
新增 `tools/qa-r49-silver-metrics.py`（与 `qa-grid200-compare.py` **完全同口径**：
`lum=0.2126R+0.7152G+0.0722B`、`mask=|rgb-[5,5,8]|.max(2)>12`），
额外统计 `cyanPx` 定位青色硬边方块；产物 `metrics.json` / `metrics.txt` /
`contact-ours.png` / `contact-unity.png`。

**我方 14 层（t=2.0）**：

| idx | 层名 | cover | maskMean | meanLum | peak | bboxW/H | cyanPx |
|---|---|---|---|---|---|---|---|
| 0 | `Silver_ShootingStar` | 0 | — | 0.02046 | — | — | 0 | EMPTY |
| 1 | `Flare_HolyGlint_desaturate_Soft` | 0.04837 | 0.21513 | 0.02993 | 1.0000 | 0.438/0.435 | 0 |
| 2 | `mat_GOW_Dot_Clip` | 0.00014 | 0.76811 | 0.02056 | 1.0000 | 0.178/0.189 | 0 |
| 3 | `Clair_Shards` | 0.00380 | 0.25415 | 0.02136 | 0.8042 | 0.248/0.236 | 0 |
| 4 | `mat_GOW_Dot_Clip` | 0 | — | — | — | — | 0 | EMPTY（None） |
| 5 | `Clair_Shards` | 0 | — | — | — | — | 0 | EMPTY |
| 6 | `Clair_Smoke_Galaxy` | 0.06571 | 0.74292 | 0.06801 | 0.9006 | 0.257/0.256 | **60762** |
| 7 | `Clair_Trail_Glowy` | 0 | — | — | — | — | 0 | EMPTY（None） |
| 8 | `mat_GOW_Dot_Clip` | 0 | — | — | — | — | 0 | EMPTY（Stretch rate=0） |
| 9 | `Clair_Dust_Add` | 0 | — | — | — | — | 0 | EMPTY（burst=0） |
| 10 | `StarFlareImpact1_soft` | **0.45541** | 0.19958 | 0.10925 | 0.4911 | 0.790/0.822 | 4300 |
| 11 | `Clair_Trail_Flat_Glowwy` | 0 | — | — | — | — | 0 | EMPTY（None） |
| 12 | `Clair_Coaster_Offset` | **0.13047** | 0.49553 | 0.08290 | 0.9961 | 0.781/0.550 | 0 |
| 13 | `Clair_Trail_Cracked_Hollow_Cubemap` | 0 | — | — | — | — | 0 | EMPTY（None） |
| — | **FULL** | **0.52545** | 0.34445 | 0.19661 | 1.0000 | 0.883/1.000 | 56618 |

**Unity 全幅 8 帧**：`cover [0.00017, 0.06800, 0.06565, 0.04470, 0, 0, 0, 0]`、
`meanLum [0.02049, 0.03569, 0.03462, 0.03236, 0.02046×4]`。
U00 近空、U01~03 **只有细十字星芒**、U04~07 全空；**全程无白色扭曲带、无青色方块、
无大范围放射光晕**。Unity solo 的两个 `renderMode=None` 层
（`Clair_Trail_Glowy` / `Clair_Trail_Flat_Glowwy`）**16/16 帧全空**
→ **r41 `RenderMode.None` 不画语义与 Unity 一致**（正向验证，且我方 4 个 None 层全为空帧）。

### 14.29.3 cover 超量的精确分解（运行时隐藏 A/B，仅作归因，不是修复）

新增 `tools/qa-r49-silver-ab.mjs`（5 变体 `full / no06 / no06_10 / no06_10_12 / only01`，
运行时改 `o.visible`，**不改产品代码、不改 `src/`**）与
`tools/qa-r49-silver-ab-metrics.py`（逐像素 + 七指标）。产物
`tmp-r49/silver-ab/` / `tmp-r49/silver-ab-legacy/` / `tmp-r49/silver-ab-report.{txt,json}`。

| 变体 | cover | maskMean | meanLum | peak | bboxW | cyanPx |
|---|---|---|---|---|---|---|
| full | 0.52545 | 0.34445 | 0.19661 | 1.0000 | 0.883 | 56618 |
| no06 | 0.52545 | 0.29205 | 0.16908 | 1.0000 | 0.883 | 2587 |
| no06_10 | 0.18141 | 0.41909 | 0.09328 | 1.0000 | 0.781 | 0 |
| no06_10_12 | **0.05230** | 0.21939 | 0.03094 | 1.0000 | 0.438 | 0 |
| only01 | 0.04837 | 0.21513 | 0.02993 | 1.0000 | 0.438 | 0 |

- **idx10 `StarFlareImpact1_soft` 贡献 0.344 cover（占超量 65%）**：
  api `rateOverTime=125` / `size=4` / `lifetime=0.1` / `shape.position=[0,2,0]`，
  shader `UberFXSG` + `StarFlare_1` 贴图。我方渲染成覆盖 0.79×0.82 画面的青白放射光晕，
  Unity 8 帧里**完全没有对应形状**。
- **idx12 `Clair_Coaster_Offset` 贡献 0.129 cover（25%）**：
  `mode=4 Mesh` / `align=Local` / `mesh=Soulercoaster_Twirl_Volumetric` /
  `rate=5` + burst 5 / `_USEALPHAOVERRIDE` + `_USESOFTALPHA`。我方渲染成大片白色扭曲带，
  Unity 8 帧里同样没有。
- **idx6 `Clair_Smoke_Galaxy` 不改变 cover**（被下层覆盖），但独占 56618 个青色像素、
  把 `meanLum` 抬高 0.0275、`maskMean` 抬 0.0524。
- 去掉 6/10/12 后 `cover 0.05230`，已落入 Unity 量级（max 0.06800）；
  `only01`（星芒层）`cover 0.04837` 与 Unity 帧 01 `0.06800` 同档。
  **但这是「隐藏层」的归因证据，绝不能当产品修复** —— §9.3 禁止靠关层凑视觉。

### 14.29.4 r46 Custom1 配对复验（P1-2 DoD 第 1 条，✅ 通过且排除该假设）

`EXTRA_QUERY=legacyCustomPair=1` 重跑同一 A/B。两组运行时 14 层 Custom1 表**逐位一致**：
idx1 `xMax=25`（`curveMultiplier=25`）、idx2/3/4/5/7/8/11/13 `=35`（constant）、
idx6/10 `=1`（soft 层）、idx9 `=3`、idx12 `=6`、idx0 无表；与
`public/unity-presets/customdata/silver_shootingstar.json`（14 条 `idx` 连续 0..13，
同名桶 `mat_GOW_Dot_Clip`×3 / `Clair_Shards`×2）吻合。
**5 个变体逐像素 `diffPx(>0)=0` 且 `diffPx(>12)=0` 全部** → r46 精确配对在本 preset
正确生效，但同名层曲线值恰好同为 35，legacy clamp 不产生差异。
**结论：P1-2 残余不是 Custom1 配对问题**，r46 假设排除。

### 14.29.5 坐实一个字段级未实现语义：`Piloto Studio/Uber Cubemap`（归入 ROADMAP P3-1）

idx6 `Clair_Smoke_Galaxy` 的材质与其余 13 层**不是同一 shader**：

```json
"shader": "Piloto Studio/Uber Cubemap",
"tex": null, "mainTex": null,
"kw": "_SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DISABLE_SSR_TRANSPARENT,_ENABLE_FOG_ON_TRANSPARENT,_NORMALMAP_TANGENT_SPACE,_USESOFTALPHA_ON",
"softAlphaKeyword": true, "f_SoftFadeFactor": 0.545,
"texSlots": {"_Cubemap":{"name":"Cubemap_Galaxy_Orange"}, "_AlphaOverride":{"name":"tex_WispySmoke01_8x8"}, ...},
"alphaOverride": {"name":"tex_WispySmoke01_8x8"}, "c_AlphaOverrideChannel":[0,0,0,1],
"f_SrcBlend":5, "f_DstBlend":10
```

- `src/` 全库 **0 处 `Cubemap` / `cubemap` 消费端**（`Grep` 无匹配）；
- `unityDocFromApi.ts:963` `m0 = mats.find(m => m.tex || m.mainTex) || mats[0]`：
  该材质 `tex=null` / `mainTex=null` / 无 `texSlots._BaseColorMap` →
  `mainSlot=null`、`bareTex=null` → `mainTexId=''` → `render.textureId=''`；
- `unityDocFromApi.ts:1004` `useAlphaOv = /_USEALPHAOVERRIDE/.test(m0.kw)`：
  kw **不含** `_USEALPHAOVERRIDE` → `alphaTexId` 不绑定，尽管 `_AlphaOverride` 槽有贴图；
- 结果：无颜色贴图、无 alpha 遮罩的 quad 被 `startColor=[0.6549,0.8510,0.8147,0.8]`
  （`mode=2 TwoColors`）淡青色铺满 → **硬边实心青色方块**（`tmp-r49/silver/layer_06.png`，
  约 250×250 px 居中）。Unity 任何帧都不存在该形状。

**全库影响面**（扫描 684 份 `unity-api/*.json` / 16282 材质）：
`Piloto Studio/Uber Cubemap` **65 材质 / 38 preset**（如 `6_time_stop_buff`、
`ambarblade`、`aureateburst`、`colapsingrings` …）、`Piloto Studio/Uber Matcap` 42 材质；
**657 材质无 `mainTex`/`tex`**；主 shader 分布 `UberFXSG 15583` / `PBR FX 323` /
`Piloto Warp 261` / `Uber Cubemap 65` / `Uber Matcap 42`。
这是「未实现」，不是可调系数；cubemap 反射采样需 shader 侧消费端，不能在 P1-2 里顺手改
（违反「一次只推进一个 ID」），且需 Unity 侧颜色/alpha 真值判据。

### 14.29.6 判据阻塞与纪律

- idx10 / idx12 **该不该画、画多大**，现有 Unity 8 帧无绝对时刻、solo 只覆盖 2 个
  `renderMode=None` 层且 16/16 全空 → **无法 200ms 同刻判定**；
- idx6 需先有 `Uber Cubemap` shader 消费端 + Unity 侧 `_Cubemap` / `_AlphaOverride` 采样真值；
- **按 §9.3 与 ROADMAP §0**：不隐藏层凑视觉、不硬压 alpha、不造系数、不改 `src/`
  （本轮 `src/` 零改动）；新增 **P5-6** 补 `silver_shootingstar` 的 Unity 200ms 逐层 solo 真值
  （至少 `-vfxSoloIndex 6,10,12 -vfxTimes 0.2..6.0`）。
- **P1-2 状态**：🔵 逐层归因完成 / ⛔ 判据阻塞。P1-1 与 P1-2 均阻塞后，
  当前指针移到 **P5-5 / P5-6 / P5-2 补判据**，或并行 **P2-2**（Stretch 零速，
  QuadProbe 真值已取、不依赖新真值）。

### 14.29.7 门禁与产物

- 本轮 **`src/` 零改动**（只新增 `tools/` 探针与 `docs/` 台账），未做无意义 200ms 网格复跑。
- `npx vue-tsc --noEmit` **= 0**；`node tools/qa-trace.mjs` **1905 行 /
  一致 1779 / 派生 104 / 无出处 22 / diffs 0**。
- 产物：`tools/qa-r49-solo-sheet.mjs`、`tools/qa-r49-silver-metrics.py`、
  `tools/qa-r49-silver-ab.mjs`、`tools/qa-r49-silver-ab-metrics.py`、
  `tmp-r49/silver/{layer_00..13,full,layers,metrics,contact-ours,contact-unity}.*`、
  `tmp-r49/silver-ab/`、`tmp-r49/silver-ab-legacy/`、
  `tmp-r49/silver-ab-report.{txt,json}`。
- 台账：`docs/ROADMAP.md`（P1-2 状态 / P3-1 影响面 / 新增 P5-6 / §4 看板 / §5 指针 /
  §7 口径例外 4 / §8 第二轮日志）、`docs/HANDOFF.md`（口径日期 / 新增缺口 31 / 缺口 22
  状态 / §10 第 7 项）、`.workbuddy/memory/2026-11-29.md`。

## §14.30 第五十轮（r50）· 补齐 P5-5 / P5-6 的 Unity 200ms 逐层 solo 真值，解除 P1-1 / P1-2 判据阻塞

> 用户指令：**「继续」**（按 `ROADMAP.md §5` 指针推进 P5-5 / P5-6）。
> 本轮 **`src/` 零改动**：只新增 `tools/` 驱动、Unity 侧新真值目录与 `docs/` 台账。
> 纪律：不覆盖 r44 全幅基线、不改 Unity 资产、不擅自改真值源。

### 14.30.1 环境与可行性核实

| 项 | 值 |
|---|---|
| Unity 编辑器 | `D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`（存在） |
| 工程 | `D:\unity-editor\projects\VFXRef`（存在，`Temp\TuanjieLockfile` 不存在） |
| 残留进程 | 仅 1 个 Tuanjie Hub GUI（PID 20244, `--tjhub-rpc-host`），非批渲残留 |
| 批渲入口 | `VFXBatchRenderer.RenderAll`（`Assets/Editor/BatchRenderVFX.cs`） |

`BatchRenderVFX.cs` 已具备本轮所需两个参数：

- `:66-90` `-vfxTimes "0.2,..."` → `FrameTimes`，`Frames = FrameTimes.Length`，
  并写出 `outDir/times.json`（`note: absolute seconds; Unity Simulate(t,true,true) / Web seek(t) share this list`）。
- `:381-403` `-vfxSoloIndex 4,5` → 逐层输出 `outDir/idxNN_<name>/` 子目录，
  「可渲染」判定取进场快照，不会因上一轮关渲染器跳过后续层；
  `:405` 仍额外渲染全幅到 `renderDir`。
- `:1319-1357` `RenderFrames`：`t = FrameTimes[i]` 优先于原 span 相位公式，
  每帧 `ps.Simulate(t, true, true)` → `cam.Render()` → `EncodeToPNG()` → `{name}_{i:00}.png`。

机位映射直接沿用 `tools/qa-grid200.mjs` 的 `CAM` 表（**Unity 原始值，未做 r47 手性取反**，
因为 r47 只改 Web 侧进入 three 的边界）：

| slug | prefab | `-vfxCam` | `-vfxTarget` | fov | soloIndex |
|---|---|---|---|---|---|
| `holy_trail` | `Holy_Trail` | `9.0909,5.4545,32.8277` | `0,0,4.04` | 46 | `17` |
| `silver_shootingstar` | `Silver_ShootingStar` | `1.6173,1.4719,5.3715` | `-0.2055,0.3782,-0.4007` | 46 | `6,10,12` |

### 14.30.2 新增驱动 `tools/qa-r50-solo-grid200.mjs`

两次 Unity 调用必须**串行**（共用工程锁）。脚本内置：干净 env（清 `http_proxy` 等代理变量，
历史坑）、输出目录新建（不覆盖 `holy_trail_grid200/`）、输出齐全等待（最多 600s，
检查根 30 帧 + 每个 `idxNN_` 子目录 30 帧 + `times.json` + 锁释放）、
`times.json` 同刻校验、全幅逐位复现校验、`run.json` 落盘。

```
node tools/qa-r50-solo-grid200.mjs holy_trail           # P5-5
node tools/qa-r50-solo-grid200.mjs silver_shootingstar  # P5-6
node tools/qa-r50-solo-grid200.mjs <slug> --dry         # 只打印命令
```

两次实跑均 `Unity 启动器 exit=0`（58.8s / 47.5s），输出校验 **PASS**、
`times.json` 同刻 **PASS**、锁已释放。

### 14.30.3 产物与三表同刻

| 目录 | 全幅 | solo 子目录 | PNG 合计 |
|---|---|---|---|
| `docs/unity-ref/holy_trail_solo_grid200/` | 30 | `idx17_FuzzAdd_Soft/` 30 | **60** |
| `docs/unity-ref/silver_shootingstar_solo_grid200/` | 30 | `idx06_Clair_Smoke_Galaxy/` 30、`idx10_StarFlareImpact1_soft/` 30、`idx12_Clair_Coaster_Offset/` 30 | **120** |

两份 `times.json` 与 `tmp-r44/holy_trail-grid200-times.json` 权威表
**30 点逐项一致**（`0.2..6.0`、step 0.2）：`timesSame=True`。
至此 P1-1 / P1-2 具备「绝对时刻 + 逐层 solo」判据，§14.28 / §14.29 的 `⛔ 判据阻塞` 解除。

### 14.30.4 判据质量限制：Unity 批渲跨运行不可逐位复现（新增 P5-7 待决策）

`holy_trail_solo_grid200/` 根全幅 30 帧与 r44 `holy_trail_grid200/` 的
**字节逐位复现校验 0/30 一致**。进一步做像素级复核，排除「PNG 编码差异」：

```
30 帧合计 diffPx(>0) = 580761   diffPx(>12) = 135956   maxDelta = 134
（逐帧 >12 在 1036..6316 之间，t=0.2 即 2175，非零且随时间增大）
```

**根因**：`BatchRenderVFX.cs` 全库**未设置 `ParticleSystem.randomSeed` /
`useAutoRandomSeed`**（Grep `randomSeed|useAutoRandomSeed|seed` 仅命中 `Simulate` 注释），
Unity 默认 `useAutoRandomSeed=true` → 每次实例化 prefab 随机种子不同；
`RenderFrames:1334` 的 `ps.Simulate(t, true, true)` 中 `restart=true` 只重置模拟状态、
**不重置随机序列**。故跨 Unity 进程运行不可逐位复现。

**性质**：这是**既有口径限制、非本轮引入**（r44 全幅基线、`*_cam46` 8 帧、
r45 `DumpParticles` 等所有历史真值都是单次运行产物）。r50 新真值仍带
「绝对时刻 + 逐层 solo」，可用于**形状 / 量级 / 时序的 200ms 同刻比对**，
但**不宣称逐像素复现**；逐像素 `diffPx` 只能在单次真值集合内比较。

**不擅自修复**：给每个 ParticleSystem 设 `useAutoRandomSeed=false; randomSeed=1234`
与 Web `seed=1234` 对齐，属于**改 Unity 真值源**，会让 r44 全幅、cam46 8 帧、
所有既有基线失效。按 `HANDOFF.md §9.3` 与 ROADMAP §0 规则列为
**P5-7 待用户决策**，本轮不动 `VFXRef` 任何资产。

### 14.30.5 用新真值直接回答 P1-2 的核心问题

新增 `tools/qa-r50-truth-metrics.py`（口径与 `qa-grid200-compare.py` 完全一致：
`lum=0.2126R+0.7152G+0.0722B`、`mask=|rgb-[5,5,8]|.max(2)>12`），
产物 `tmp-r50/truth-metrics.{txt,json,log}`。

| 层 | Unity 200ms solo（30 时刻） | 我方 t=2.0 solo（§14.29） | 判定 |
|---|---|---|---|
| silver **FULL** | 13/30 非空、`t=0.4..3.0`、`coverMax 0.08810`、`meanLumMax 0.03888`、`peakMax 1.0` | `cover 0.52545 / meanLum 0.19661` | Unity t>3.0 已全空；我方 t=2.0 在活动窗内 |
| **idx6** `Clair_Smoke_Galaxy` | `coverMean 0.00034` / `coverMax 0.00045` / `bboxWMax 0.18359` / `peakMax 0.99524` / `cyanMax 83`；**视觉＝柔和白色云雾球带星点（≈188px）** | 硬边青色方块（≈250px）、`cover 0.06571`、`cyanPx 56618` | **不是「该层不该画」**，而是 `Uber Cubemap` 颜色 + alpha 链完全错（缺口 31） |
| **idx10** `StarFlareImpact1_soft` | 20/30 非空 `t=0.2..4.0`、`coverMean 0.11028` / `coverMax 0.16989`、`bboxWMax 0.52637`、`peakMax 0.36163`；**视觉＝柔和青白放射光晕** | 同形状但 `cover 0.45541` / `bbox 0.790×0.822` / `peak 0.49105` | **形状对，尺寸/面积偏大约 1.5~4×** |
| **idx12** `Clair_Coaster_Offset` | 30/30 非空、`coverMean 0.00834` / `coverMax 0.02217`、`peakMax 0.95686`、`bboxWMax 0.47461`；**视觉＝暗细线圈（twirl 网格）** | 明亮白色宽带 `cover 0.13047` / `bbox 0.781×0.550` | **形状同源，亮度/面积偏大约 6~16×** |

→ §14.29 的悬问「idx10/idx12 该不该画、画多大」有了 30 个绝对时刻的权威答案：
**三层都画**，偏差分属三类可定位语义（shader 链 / 尺寸面积 / 亮度面积），
不再是「缺判据、不能动代码」。

### 14.30.6 P1-1 判据落地

`holy_trail_solo_grid200/idx17_FuzzAdd_Soft/` 30 帧（30/30 非空）：
`coverMean 0.02383` / `coverMax 0.02580` / `meanLumMax 0.02293` /
`peakMax 0.35145` / `bboxWMax 0.18164` / `cyanMax 1748`；
**视觉＝暗蓝柔光小圆点、无黑椭圆洞**（`idx17_FuzzAdd_Soft_09.png` = t=2.0）。
与旧 8 帧量级一致（`cover 0.0236` / `peak 0.2905` / `bboxW 0.1732`），
故 §14.28 的「幅度偏暗偏小」结论在 200ms 真值下成立，且现在可做逐时刻同刻验收。
剩余尾项：`Default-Particle` 内置贴图 alpha 采样 / 颜色空间真值（P5-5 尾项，未补）。

### 14.30.7 门禁、状态回填与指针

- `npx vue-tsc --noEmit` **= 0**；`node tools/qa-trace.mjs` **1905 行 /
  一致 1779 / 派生 104 / 无出处 22 / diffs 0**。`src/` 零改动，未做无意义 200ms Web 复跑。
- `docs/ROADMAP.md`：P5-6 ✅ 完成、P5-5 🟡 主体完成（余 `Default-Particle` alpha 真值）、
  P5-2 🟡 部分完成（顺带补 silver 全幅 30 帧）、新增 **P5-7 待决策**；
  P1-1 / P1-2 从「⛔ 判据阻塞」改为「🟢 判据已补齐，待 200ms 同刻修复」；
  §1 当前指针 / §2 Phase / §4 看板 / §5 指针 / §7 口径例外 5 / §8 r50 日志同步更新。
- `docs/HANDOFF.md`：口径日期 r50、缺口 22 / 29 / 31 与 §10 第 1、7 项状态更新。
- `.workbuddy/memory/2026-11-29.md`：追加 r50 日志。
- **当前指针**：回到 **P1-1 / P1-2**，在新 200ms 逐层真值上做同刻 A/B 与语义修复；
  **P5-7 需用户拍板**；可并行 **P2-2**（QuadProbe 真值已取，不依赖新真值）。
- 本轮新增文件：`tools/qa-r50-solo-grid200.mjs`、`tools/qa-r50-truth-metrics.py`、
  `docs/unity-ref/holy_trail_solo_grid200/`（60 PNG + `times.json` + `run.json`）、
  `docs/unity-ref/silver_shootingstar_solo_grid200/`（120 PNG + `times.json` + `run.json`）、
  `docs/unity-probe/logs/{holy_trail, silver_shootingstar}_solo_grid200.log`、
  `tmp-r50/truth-metrics.{txt,json,log}`。

---

## §14.31 第五十一轮（r51）· P1-1 闭合：`ImageBitmap` premultiplyAlpha 语义根因与最小修复

> 用户指令：**「继续」**（按 `ROADMAP.md §5` 指针推进 P1-1）。
> 本轮**只改 1 个产品源码文件** `src/core/textures.ts`；不改 shader、不改参数、
> 不碰 `brightness` / `alphaGamma` / 拟合系数（§9.3），不碰 Unity 真值源（P5-7 待决策）。
> 口径：Unity 真值 `docs/unity-ref/holy_trail_solo_grid200/idx17_FuzzAdd_Soft/`（r50 补，30 帧）；
> 双边共用 `tmp-r44/holy_trail-grid200-times.json` 200ms 绝对时间网格（30 时刻，三表一致）。

### 14.31.1 环境与取证纪律

- Vite `5275 → HTTP 200`；清理 80 个残留 headless Chrome（余 17 个非 headless）。
- 承接 r49 §14.28 的收敛结论「幅度残余在材质-贴图-混合的 alpha 幅度链」，
  但**不直接改 alpha**：按「逐层取证 → 可复跑探针 → 决定性 A/B」推进，
  每一步都用逐像素/七指标证伪一个候选假设，禁止凭猜测扩面。

### 14.31.2 逐层取证链（5 步，每步证伪一个假设）

1. **证伪 colorSpace / gamma**（`qa-r51-alpha-chain.mjs`、`qa-r51-alpha-metrics.py`）：
   运行时 dump `map.colorSpace = ""`（`THREE.NoColorSpace`）、`format 1023`、
   `blending mode=5 CustomBlending, src=204(SrcAlpha), dst=201(One), premul=false`。
   `base` 与 `lin` **逐位一致**；`srgb` `bboxW 0.08691 / gt12 20475`、
   `rgbwhite_srgb 0.22266 / gt12 39106`；Unity `bboxW 0.15918 / cover 0.01988 / peak 0.18893`。
   → `setUnityPreset()` 已把贴图转 `NoColorSpace`，**preset 漏改假设不成立**；
   偏差在 alpha 径向轮廓的**有效幂次**，不在色彩空间。
2. **分离 quad 几何与贴图轮廓**（`qa-r51-quad-projection.mjs`、`qa-r51-quad-metrics.py`、
   `qa-r51-size-chain.mjs`、`qa-r51-size-ab.mjs`、`qa-r51-radial.py`）：
   纯白 alpha=1 贴图帧 `bboxW 0.31055` = Web 理论 quad `0.31064`
   （`camera.aspect=1` / `projM00=projM11=2.355852` / `quadFullPx 318.1`）
   = Unity BakeMesh 四角投影 `0.30953`（`quad-probe-holy.log`：idx17 `quadEdge=(9.34,9.34)`）。
   `doc.sizeBase = q.size = bufSize = 9.34`，`DEFAULT_GEOMETRY=PlaneGeometry(1,1)` ±0.5，
   `alignedPosition = position.xy * size.xy` → quad 全宽 = `size`，**几何/投影无偏**。
   真实偏差：`Default-Particle` 可见 alpha 圆在 quad 内占比 Unity `0.5143` vs Web `0.4057`
   （`1.2635×`）；`maskMean U/O 0.10012/0.09823`、`peak U/O 0.29728/0.30993` 基本正确
   → **不是整体 alpha 幅度偏低，是有效衰减幂次偏高**。
3. **扫描传递函数**（`qa-r51-alpha-scan.mjs`、`qa-r51-alpha-scan-metrics.py`）：
   运行时改写 `RGB=α^p, A=α` / `RGB=1, A=α^p`。`rgb_p1`（`bboxW 0.15918 / cover 0.01987 /
   peak 0.18893 / gt12 0 / radialL2 0.00082`）与 `a_p2` 同时命中 Unity。
   additive `SrcAlpha/One` 下 `delta = texel.a × texel.rgb`；灰度图 `texel.rgb ≈ A` ⇒ 正确应为
   `delta ∝ A²`，Web 实际接近 `A³`。
   （`qa-r51-quad-projection.mjs` 修复过一次 `V3/M` 作用域；`alpha-scan` 的异常 `base`
   以 `alpha-chain` / `quad-proj2` / `texdump` 三者一致的 18624B 为准，不作产品基线。）
4. **确认真值贴图与运行时形态**（`qa-r51-texdump.mjs`）：归一
   `uDisolveRange=(0,0)` / `uAlpha=1`（原 `[-0.25,1]` / 1），dump 运行时贴图为
   `ImageBitmap` 64×64，`colorSpace ""`、`premultiplyAlpha:false`（**只是 three Texture 标志**），
   `uAlphaCh=[0,0,0,1]` / `uChannel=[1,1,1,0]`；中心行 `x=32 [255,255,255,255]`、
   `x=24 [175,176,176,175]`、`x=8 [13,13,13,19]`。
   `public/unity-presets/textures/builtin/Default-Particle.png` 与
   `public/unity-presets/textures/Default-Particle.png` md5 同为
   `5e0783e107780e1b643652acffb541b3`（`builtin/manifest.json` 记为
   `AssetDatabase.GetBuiltinExtraResource` / `RGBA32` / `hasAlpha`），
   `RGB≈A` 拟合 `log(rgb)=k·log(a)` 得 `k=0.9970`、corr `0.99999`、meanAbsDiff `0.12`。
   → **贴图源与 Unity 同源、内容无误**，问题只能在解码/上传。
5. **决定性 A/B**（`qa-r51-premul-ab.mjs`）：
   ```js
   const opts=(pm)=>({colorSpaceConversion:'none',imageOrientation:'none',premultiplyAlpha:pm});
   for (const n of ['default','none','premultiply']) { const bmp=await createImageBitmap(blob,opts(n)); ... }
   ```
   同帧 5 组：`orig 18624B` / `default 18624B` / `premultiply 18624B` **逐位一致**
   （`bboxW 0.12598 / cover 0.01250 / peak 0.18864 / gt12 12697`）；
   只有 `none 22858B` 命中 Unity
   （`bboxW 0.15918 / cover 0.01988 / peak 0.18893 / cx 0.45136 / gt12 0 / maxD 11 /
   径向 L2 0.000635`，`orig` 为 `0.015103`）。
   → `createImageBitmap` 默认 `'default'` ≡ `'premultiply'`；`'none'` 才是 Unity 语义。

### 14.31.3 根因与最小修复

- **根因**：Unity `Texture2D.Sample` **不预乘 alpha**（`docs/uberfxsg.hlsl` 中
  `surface.Alpha = texel.a × VertexColor.a`，RGB 与 A 独立）；WebGL 上传 `ImageBitmap` 时
  **忽略** `UNPACK_PREMULTIPLY_ALPHA_WEBGL`，只认 bitmap 自身 `alphaMode`。
  `createImageBitmap` 默认 `premultiplyAlpha:'default'` 把 RGB 预乘 A，
  于是 `texel.rgb = A²`、`texel.a = A`，`diffuseColor.rgb *= texel.rgb` 后再经
  `SrcAlpha/One` 混合 ⇒ `delta ∝ A³`；`'none'` 下 `texel.rgb = A` ⇒ `delta ∝ A²`。
  理论 `bboxW/quad = 0.5156`（`A²` 可见域）与 Unity 实测 `0.5143` 一致，
  Web 修复前 `0.4057` 对应 `A³` → **可见圆小 1.26×**。这是「解码上传语义」错误，
  与 HLSL gamma 节点、ChannelPicker、软粒子 fade、`UBERFX_NO_FEATHER` 羽化均无关。
- **修复**（唯一产品改动 `src/core/textures.ts`）：
  ```ts
  const LEGACY_BITMAP_PREMUL =
    typeof location !== 'undefined' &&
    /(?:^|[?&])legacyBitmapPremul=1(?:[&#]|$)/.test(location.search)
  ...
  const bitmap = await createImageBitmap(blob, {
    colorSpaceConversion: 'none',
    imageOrientation: 'none',
    premultiplyAlpha: LEGACY_BITMAP_PREMUL ? 'default' : 'none'
  })
  ```
  产品路径硬编码正确语义；`?legacyBitmapPremul=1` 精确回退修复前行为（A/B 开关）。
  影响面＝**所有走 `ImageBitmap` 的贴图上传**（全库级解码语义对齐），
  `<img>` fallback 与 `deriveGrayAlpha` 不受影响，**不是为 idx17 做的特例**。

### 14.31.4 门禁（全绿）

| 门禁 | 结果 |
|---|---|
| `npx vue-tsc --noEmit` | `TSC_EXIT=0` |
| `node tools/qa-trace.mjs` | `rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0` |
| `npx vite build --emptyOutDir=false` | `✓ 223 modules / built in 25.30s / BUILD_EXIT=0` |

日志：`tmp-r51/r51fix-qa-trace.log`、`tmp-r51/r51fix-build.log`。

### 14.31.5 A/B 回退协议（§0 规则 2）

`tmp-r51/ab-verify.txt`（逐帧逐像素，阈值 0 与 12）：

| 配对 | 帧数 | 逐位一致 | `sum(>0)` | `sum(>12)` | maxDelta |
|---|---|---|---|---|---|
| `legacy-FULL` vs 修复前 `holy-full-ours` | 30 | **30/30** | 0 | 0 | 0 |
| `legacy-SOLO` vs 修复前 `holy-solo-ours` | 30 | **30/30** | 0 | 0 | 0 |
| `product-FULL` vs `legacy-FULL` | 30 | 0/30 | 1,392,173 | 657,582 | 84 |
| `product-SOLO` vs `legacy-SOLO` | 30 | 0/30 | 1,413,565 | 659,547 | 42 |

→ legacy 与 r51 修复前基线**逐位吻合**，改善确实来自该语义开关，不是拟合或渲染调参。

### 14.31.6 200ms 同刻验收（30 时刻，`qa-grid200-compare.py` 同口径）

**solo idx17**（`tmp-r51/r51fix-cmp-{product,legacy}/`）：

| 指标 | legacy | product | Unity |
|---|---|---|---|
| `meanDiffPx` | 47135.9 | **40350.5** | — |
| `meanAbsDLum` | 0.00082 | **0.00025** | — |
| `meanIoU` | 0.6597 | **0.9172** | — |
| `worstScore` | 0.09949 | **0.07042** | — |
| `oursMeanLum` | 0.02177 | **0.02262** | 0.02252 |
| `firstDivergeAt` | 0.2 | **3.0** | — |
| `emptyMismatchTicks` | [] | [] | — |

`core` 比值：`mean(o/u meanLum) 0.9675 → 1.0049`、`mean(o/u cover) 0.6587 → 1.0297`
（从 r49 的 `0.56~0.83×` 收敛）；early-3 `t=0.2/0.4/0.6` 的 `maskMean` 比值
`0.901/0.968/0.968 → 0.925/1.005/1.005`，`dLum`/`dCover` 同步改善
→ **P1-1 DoD 三条全部满足**，P1-3「早期 3 时刻 maskMean 分项」顺带收敛。

**全幅**（`tmp-r51/r51fix-cmp-full-{product,legacy}/`，Unity 真值取
`holy_trail_solo_grid200/` 根 30 帧）：

| 指标 | legacy | product | Unity |
|---|---|---|---|
| `meanDiffPx` | 47142.2 | **44177.6** | — |
| `meanAbsDLum` | 0.00246 | **0.00127** | — |
| `meanIoU` | 0.7756 | **0.8908** | — |
| `oursMeanLum` | 0.02549 | **0.02670** | 0.02796 |
| `emptyMismatchTicks` | [] | [] | — |

逐时刻 **24/30 改善**（solo 26/30 改善）。

### 14.31.7 残余如实登记（§0 规则 6，新增 P1-4）

`tmp-r51/r51fix-tick-attribution.txt`：

- solo 4/30 变差 `t=3.0/4.0/5.0/6.0`（`dScore +0.02411`），
  全幅 6/30 变差 `t=0.8/1.0/3.0/4.0/5.0/6.0`，
  **全部**落在 r50 已登记的 Unity 整数秒 **state A** 时刻。
- 直接证据：t=1.0/2.0 Web 同为 state A（`U_peak=O_peak=0.18893`）时
  `score=0.00020`（几乎逐位贴合）；t=3.0~6.0 `U_peak=0.18893` vs `O_peak=0.35145`
  → Web 保持 **state B**，是**周期二值态 / 相位漂移**，与 alpha premultiply 修复无关。
- 机理：修复前错误的 `A³` 小圆在 Unity state A（小圆）时刻「误打误撞」更接近；
  改成正确的 `A²` 后，被掩盖的时序相位差暴露出来 → **不能因此回退语义修复**。
- 全幅 `worstScore product 0.12167 > legacy 0.11176`（t=4.0），
  `U_peak 1.0 / U_maskMean 0.34927 / U_cover 0.02127` vs
  `O_peak 0.96779 / O_maskMean 0.22635 / O_cover 0.02836`、`bboxIoU 0.7542`
  → 叠加了其它层残余（超出 P1-1 范围，不扩面、不隐藏层凑视觉）。
- → 单列 **P1-4（🟡 待判据）**：需先由 **P5-7** 决策明确 Unity 随机种子口径
  （排除「跨运行随机性造成的假周期」），再补 Unity 侧周期态真值；
  按 §9.3 **不回退修复、不造系数、不为 IoU 做特例回退**。

### 14.31.8 状态回填、指针与文件清单

- `docs/ROADMAP.md`：P1-1 ✅ 完成、P1-3 🟢 顺带收敛、**新增 P1-4 🟡**、
  §1 当前指针 / §3 明细 / §4 看板 / §5 指针 / §7.6 口径例外 / §8 r51 日志。
- `docs/HANDOFF.md`：口径日期 r51、缺口 29 更新、§10 当前指针与第 1 项。
- `.workbuddy/memory/2026-11-29.md`：追加 r51 日志。
- **当前指针**：移到 **P1-2**（silver idx6 `Uber Cubemap` 颜色/alpha 链〔缺口 31〕、
  idx10 尺寸面积、idx12 亮度面积三类偏差，Unity 200ms solo 真值已备）；
  **P1-4 待判据**、**P5-7 需用户拍板**；可并行 **P2-2**。
- 本轮新增/使用：`tools/qa-r51-{alpha-chain,alpha-scan,texdump,premul-ab,quad-projection,
  size-chain,size-ab}.mjs`、`tools/qa-r51-{alpha-metrics,alpha-scan-metrics,quad-metrics,
  radial}.py`；`tmp-r51/{alpha-chain,alpha-scan,texdump,premul-ab,quad-proj2,
  r51fix-solo-product,r51fix-solo-legacy,r51fix-full-product,r51fix-full-legacy,
  r51fix-cmp-product,r51fix-cmp-legacy,r51fix-cmp-full-product,r51fix-cmp-full-legacy}/`、
  `tmp-r51/{ab-verify.txt,r51fix-tick-attribution.txt,r51fix-qa-trace.log,r51fix-build.log}`。

---

## §14.32 第五十二轮（r52）· P1-2 内闭合 idx10：`alphaIsTransparency` 灰度派生 alpha 语义 + 200ms 同刻 A/B

> 用户指令：**「继续」**（按 `ROADMAP.md §5` 指针推进 P1-2）。
> 本轮**只改 1 个产品源码文件** `src/core/textures.ts`；不改 shader、不改参数、
> 不碰 `brightness` / `alphaGamma` / 拟合系数（§9.3）、不写盘、不改索引、
> 不碰 Unity 真值源（P5-7 待决策）。
> 口径：Unity 真值 `docs/unity-ref/silver_shootingstar_solo_grid200/`（r50 补：
> 全幅 30 + `idx06_Clair_Smoke_Galaxy` / `idx10_StarFlareImpact1_soft` /
> `idx12_Clair_Coaster_Offset` 各 30）；双边共用
> `tmp-r44/holy_trail-grid200-times.json` 权威 200ms 时间表（30 时刻 t=0.2..6.0）。
> **口径纪律**：`product_*`（08:28 抓）早于 `textures.ts`（08:54 改）⇒ 即 r52 修复前
> 产品基线；修复后重抓 `r52fix-product` / `r52fix-legacy` 两组，三组共 **12 份
> `times.json` 逐项一致**才允许出结论。

### 14.32.1 环境与取证纪律

- Vite `5275 → HTTP 200`（`5277` 未启）；精确清理 56 个
  `--user-data-dir=...fvx_...` 残留 headless Chrome（`node regression` 进程 0）后重抓。
- 服务端复核：`GET /src/core/textures.ts` 转译产物含 `LEGACY_ALPHA_FROM_GRAY`；
  `textures-index.json` 共 781 条、`StarFlare_1.alphaIsTransparency=true`、
  `alphaSource=None`（**漏标**）。
- 承接 r51 §14.31：r51 修复是全库级解码上传语义，所有走 `ImageBitmap` 的贴图可见
  alpha 轮廓都变了，r49 的 t=2.0 逐层快照按 P0-1 已标废 → **必须重抓 200ms 网格**。
- 逐层取证链：① 重抓 + 量化 → ② 尺寸链排除 quad 几何 → ③ 决定性贴图 A/B →
  ④ 语义来源对账 → ⑤ 最小修复 + A/B → ⑥ 200ms 同刻验收 → ⑦ 视觉验收。
  每步用逐像素 / 七指标证伪一个候选假设，禁止凭猜测扩面。

### 14.32.2 修复前 200ms 逐层基线（`tmp-r52/silver/product_*` / `summary-product.txt`）

复用权威 `docs/unity-probe/regression-capture.mjs`，串行 4 组（full / idx06 / idx10 / idx12）
× 30 帧，151.8s；`tools/qa-r52-silver-metrics.py` 汇总（口径 `qa-grid200-compare.py`
`BG=[5,5,8]` / tol=12 + r49 `cyanPx`）。

| 组 | Unity 非空 | ours 非空 | `O/U cover` | `O/U bboxW` | `meanIoU` | `cyanPx U / O` |
|---|---|---|---|---|---|---|
| full | 13/30 `[0.4..3.0]` | 30/30 | 19.892 | 4.791 | 0.0986 | 341 / 53070 |
| idx06 | 30/30 | 30/30 | 188.612 | 1.675 | 0.2702 | 48 / 57154 |
| idx10 | 20/30 `[0.2..4.0]` | 20/30 | 2.617 | 1.617 | 0.5867 | 1 / 1743 |
| idx12 | 28/30 `[0.4..6.0]` | 30/30 | 16.334 | 2.508 | 0.2222 | 1411 / 0 |

→ 三类偏差全在；但**量级参照不能替代同刻验收**，必须继续逐层归因。

### 14.32.3 逐层取证：排除 quad 几何、锁定贴图 alpha

1. **尺寸链**（`tools/qa-r52-size-chain.mjs` / `size-chain-idx10.json`）：首版缺 1024²
   holder 修正导致 `aspect=0.678 / projM00=3.473962`，补上与 `regression-capture.mjs`
   一致的 holder CSS / `e.resize()` / UI 隐藏后得
   `camera.aspect=1 / projM00=projM11=2.355852 / fov=46`；
   `doc.sizeBase = q.size = bufSize = [4,4,4]`、`DEFAULT_GEOMETRY=PlaneGeometry(1,1)`
   ±0.5、`alignedPosition = position.xy*size.xy` ⇒ 理论 quad 屏幕全宽 `≈0.766`，
   与 Web `bboxW 0.75~0.82` 一致，Unity 仅 `0.43~0.52`
   → **不是 quad 几何/投影偏大，是贴图有效 alpha 可见区域铺得太满**。
2. **决定性贴图 A/B**（`tools/qa-r52-tex-ab.mjs`，t=2.0、idx10 batch=9、归一
   `uDisolveRange=(0,0)` / `uAlpha=1`）：磁盘通道分析
   `StarFlare_1.png` A `min=max=255`（`A>12` 占比 1.000），
   `StarFlare_1_mask.png` A `min=0 / max=255 / mean=23.0`（`A>12` 占比 0.375）、
   `corr(lum,A)=0.9997`。运行时把 `map` 换为 `base / white / gray / mask`：

   | 变体 | `bboxW` | `bboxH` | `cover` | `meanLum` | `peak` |
   |---|---|---|---|---|---|
   | **Unity t=2.0** | **0.46582** | **0.49414** | **0.16833** | **0.04965** | **0.36163** |
   | `base`（源图 A=255） | 0.79004 | 0.82227 | 0.45541 | 0.10925 | 0.49105 |
   | `white`（全白 A=1） | 1.00000 | 1.00000 | — | — | — |
   | `gray`（A:=lum(RGB)） | 0.46777 | 0.49023 | 0.15151 | 0.05290 | 0.49105 |
   | `mask`（`_mask.png`） | 0.46875 | 0.49023 | 0.15112 | 0.05293 | 0.49105 |

   → `gray` / `mask` **同时命中 Unity**，与 `tex-ab/target.json` 的 `cam` 口径一致；
   `white` 证明原贴图 A=255 使可见星芒接近铺满整个 quad。
   shader 链佐证 `tile_fragment.glsl.ts`：
   `chA = saturate(dot(texelColor.rgba, uAlphaCh))`，idx10 `uAlphaCh=[0,0,0,1]`
   直接取 A 通道 ⇒ A 通道错则形状结构性错。
3. **语义来源（非拟合）**：`tools/unity-sync-textures.py:87-96` 对 `alphaUsage==2` 把
   Rec.709 亮度烘焙进 A、`:123` 写 `alphaSource:'gray'`、`:151-156` 对
   `amax-amin<=8` 的贴图另存 `<name>_mask.png`（把亮度搬进 A）。
   统计全库：781 张中已标 `alphaSource:'gray'` 34 张、
   `A 恒定 + RGB 有形状` 597 张、其中 `alphaIsTransparency:true` 且带 `_mask.png` 的
   **83 张** → **刻意收窄到这 83 张**，不一次性波及 597 张。
   silver 28 张按运行时 URL 名（`texNameFromUrl`）逐张核查，命中 **6 张**：
   `StarFlare_1` / `Tx_SmokeTrail_06` / `Tx_Noise_32` / `Tx_Noise_24` / `Tx_Noise_17` /
   `Tx_Noise_33`；`tex_WispySmoke01_8x8`（A 有形状 0..243）与
   `Flare_Glint`（已标 `alphaSource:'gray'`）不受影响。
   `engine.ts:785` 的 `useMaskAsMain` 只在 `tid === 'tex_u_none' && maskTid` 时用
   `_mask` 作主贴图；idx10 主贴图非空，不走该路径 ⇒ 必须在解码层修。

### 14.32.4 最小语义修复（`src/core/textures.ts`，唯一产品源码改动）

```ts
const LEGACY_ALPHA_FROM_GRAY =
  typeof location !== 'undefined' &&
  /(?:^|[?&])legacyAlphaFromGray=1(?:[&#]|$)/.test(location.search)

function indexAlphaIsTransparency(name: string): boolean { /* GRAY_DERIVE_EXCLUDE + 索引 */ }
function alphaNeedsGrayBake(source, w, h): boolean {
  // 与 tools/unity-sync-textures.py:151 的 amax-amin<=8 完全同一判据
  return (aMax - aMin) <= 8 && (rgbMax - rgbMin) > 8
}
const grayBake = !LEGACY_ALPHA_FROM_GRAY &&
  indexAlphaIsTransparency(name) &&
  alphaNeedsGrayBake(bitmap, bitmap.width, bitmap.height)
if (derive || grayBake) { const cv = deriveGrayAlpha(bitmap, w, h); imgCache.set(url, cv) }
```

- `deriveGrayAlpha()`：`A = round(0.2126R + 0.7152G + 0.0722B)`，RGB 保持原值，
  结果落离屏 canvas 入 `imgCache`；**不写盘、不改索引、不造拟合系数**。
- `createImageBitmap` 主路径与 `<img>` fallback **同一判据**（回退路径也必须对齐）。
- `?legacyAlphaFromGray=1` 精确复现修复前行为（直接用源 A）供 A/B 归因。
- 影响面：`alphaIsTransparency===true` 且 A 恒定且 RGB 有形状者（全库 83 张）；
  纯色 / 纯白 / A 自带形状 / 已标 gray 的贴图一律不受影响。
- 与 r51 的 `premultiplyAlpha:'none'` 正交：r51 管「解码上传是否预乘」，
  r52 管「Unity `alphaIsTransparency` 的有效 alpha 来源」，两条链都属全库级语义对齐。

### 14.32.5 A/B 回退协议 ✅（硬门槛）

`tools/qa-r52-silver-grid200.mjs` 串行重抓 `r52fix-product` / `r52fix-legacy`
（各 4 组 × 30 帧，137.1s / 150.8s）；`tools/qa-r52-compare-all.mjs` 一键驱动
8 组 `qa-grid200-compare.py` + 2 组 `qa-r52-silver-metrics.py` +
`tools/qa-r52-ab-verify.py`（产物 `tmp-r52/silver/ab-verify.{txt,json}`）。

```
legacy-vs-prefix   (期望逐位吻合)
  full   30/30 identical  sum(>0)=        0  maxDelta=  0
  idx06  30/30 identical  sum(>0)=        0  maxDelta=  0
  idx10  30/30 identical  sum(>0)=        0  maxDelta=  0
  idx12  30/30 identical  sum(>0)=        0  maxDelta=  0
product-vs-legacy  (期望有语义差异)
  full    0/30 identical  sum(>0)= 18815695  sum(>12)= 8971555  maxDelta=247
  idx06  30/30 identical  sum(>0)=        0  maxDelta=  0   ← 该层无 _MainTex，零影响
  idx10  10/30 identical  sum(>0)= 17297601  sum(>12)= 8760764  maxDelta= 95
  idx12   0/30 identical  sum(>0)=  5610087  sum(>12)= 3202491  maxDelta=249
```

→ **legacy 与修复前基线四组各 30/30 逐位吻合**（`maxDelta=0`），
改善确实来自该语义开关；idx06 逐位不变也吻合「`Uber Cubemap` 无主贴图」的语义预期。

### 14.32.6 200ms 同刻验收（逐时刻，非均值）

**idx10（本轮目标层，20/30 改善 / 0 变差 / 10 空帧持平，`mean(dScore)=-0.59555`）**

| 指标 | legacy（修复前） | product（修复后） | Unity |
|---|---|---|---|
| `meanDiffPx` | 576821.9 | **338317.2** | — |
| `meanAbsDLum` | 0.03526 | **0.00185** | — |
| `meanIoU` | 0.5867 | **0.6831** | — |
| `worstScore` | 1.09405 | **0.15082** | — |
| `oursMeanLum` | 0.07487 | **0.04043** | 0.03961 |
| `emptyMismatchTicks` | [] | [] | — |

`O/U mean` 比值：`cover 2.617→0.882`、`maskMean 1.127→1.204`、
`meanLum 1.890→1.021`、`peak 1.261→1.261`、`bboxW 1.617→0.975`、
`bboxH 1.629→1.001` → **尺寸 / 面积 / 亮度全部收敛到 Unity 量级**，
且 `cyanPx O` 从 1743 降到 0（青色伪影消失）。

**full（25/30 改善 / 5 变差，`mean(dScore)=-0.28812`）**：
`meanDiffPx 652845.7→382527.4`、`meanAbsDLum 0.13122→0.10415`、
`meanIoU 0.0986→0.1224`、`worstScore 2.69350→2.36799`、
`oursMeanLum 0.15611→0.12904`（Unity 0.02489）。

**idx12（15 改善 / 15 变差，`mean(dScore)=-0.00107`）**：
`meanAbsDLum 0.05286→0.05292`、`worstScore 1.51379→1.51515`、
`O/U cover 16.328` 未动 → **r52 修复对它无语义作用**。

**idx06（0/30 变化）**：所有指标逐位不变、`cyanPx` 恒 57154。

### 14.32.7 门禁全绿

- `npx vue-tsc --noEmit` = 0（`r52fix-typecheck.log`）。
- `node tools/qa-trace.mjs`：`rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`
  （`r52fix-qa-trace.log`）。
- `npx vite build --emptyOutDir=false` **✓223 modules / 2m27s**（`r52fix-build.log`）。
- 12 份 `times.json`（3 tags × 4 groups）与权威表 **30 点逐项一致**。

### 14.32.8 视觉验收（`tmp-r52/silver/r52fix-compare-sheet.png`）

4 视图（FULL / idx06 / idx10 / idx12）× 4 列（Unity 真值 / 修复前 / 修复后 / 后−前差异），
t=2.0（frame 09）。首版因 Unity solo 帧命名带层前缀
（`idx10_StarFlareImpact1_soft_09.png`）导致后三行「缺帧」，修脚本为按目录字典序取
第 F 张后重生成。

- **idx10**：修复前「铺满画面的大白团」→ 修复后「小而柔和的放射星芒」，
  **形状与尺寸明显贴近 Unity 柔和青白放射光晕**（本轮决定性视觉证据）。
- **idx06**：修复前后都是**硬边青色方块**（差异列全黑），Unity 是几乎不可见的暗细点云
  → `Uber Cubemap` 消费端缺失，独立缺口。
- **idx12**：修复前后都是**明亮白色宽带火苗**（差异列只有细边缘），
  Unity 是暗细线圈（twirl 网格）→ 亮度/面积 16× 偏差未闭合。
- **FULL**：青色方块 + 白色弧形 + 星芒仍在，Unity 只有细十字星芒
  → 整体形状仍未复刻。

→ 按 `ROADMAP.md §0` 规则 3「全幅指标不作验收依据、必须逐层 solo」与规则 6
「残余如实登记」：**P1-2 整体未闭合，只闭合 idx10 一类**。

### 14.32.9 残余如实登记（不粉饰、不扩面、不回退修复、不造系数）

- **P1-2 状态 🟡 部分完成**（不是 ✅）：DoD 三类偏差中只闭合 idx10 尺寸/面积。
- **idx6 → P3-1**（新增 **P1-6** 指向，不重复立项）：`Uber Cubemap` 颜色/alpha 链
  消费端缺失（缺口 31）；r52 复验 0/30 变化、`cyanPx` 恒 57154，证实是独立缺口。
- **新增 P1-5**：idx12 `Clair_Coaster_Offset` 亮度/面积 16× 偏差，待逐层归因
  （Unity 暗细线圈 `coverMean 0.00834` / `bboxWMean 0.32874` / `cyanPx 1411`
  vs 我方亮白带 `0.13620` / `0.82311` / `cyanPx 0`）。
- **full 空帧错配 17 ticks 前后完全不变**（Unity 13/30 非空 `[0.4..3.0]`、
  ours 30/30 非空）：按 r50 §7.5 口径，Unity `BatchRenderVFX.cs:381-403` 先按
  `-vfxSoloIndex` 循环渲 solo、`:405` 之后才渲 FULL，同次运行多次 `RenderFrames`
  共享随机流（P5-7），**FULL 与 solo 的活动窗口不可互推** ⇒ 全幅
  `emptyMismatchTicks` **不能单独判定 Web 时序错**，逐层 solo 才是 P1-2 验收依据。
  full 5 个变差时刻（t=4.2/4.4/4.8/5.0/5.4）全部落在 `U_cover=0.0` 的 Unity 空帧、
  `O_cover` 变化仅 0.0008~0.0038、`dScore` 0.00012~0.01691，
  属 idx6 / idx12 残余叠加的空帧错配，**与本次 alpha 派生无关**。
  idx12 的 15 个变差时刻同理（`U_cover ≤ 0.02041`、`dScore 0.00110~0.01435`、
  净 `mean(dScore)=-0.00107` 仍为改善），是「可见面积略增」在已过画 16× 的层上的
  边际扰动，不是形状回退。
- **P1-4 / P5-7 状态不变**：仍待判据 / 待用户决策，不擅自改 Unity 真值源。

### 14.32.10 状态回填、指针与文件清单

- `docs/ROADMAP.md`：口径日期 r52；§1 指针 / §3 P1-2 🟡 部分完成 + 新增 P1-5 /
  P1-6 ➡️ P3-1 / §4 看板 / §5 指针→P1-5 / §7.7 口径例外 / §8 r52 日志。
- `docs/HANDOFF.md`：口径日期 r52、头部追加 r52、缺口表新增 **缺口 32**（✅ 本轮闭合）、
  §10 当前指针与第 1 项改写为 P1-5。
- `.workbuddy/memory/2026-11-30.md`：新建并追加 r52 日志。
- **当前指针**：移到 **P1-5**（silver idx12 亮度/面积 16× 偏差逐层归因）；
  **P1-4 待判据**、**P5-7 需用户拍板**；可并行 **P2-2**。
- 本轮新增/使用：`tools/qa-r52-{silver-grid200,silver-metrics,size-chain,tex-ab}.{mjs,py}`、
  `tools/qa-r52-{compare-all.mjs,ab-verify.py,compare-sheet.py}`；
  `tmp-r52/silver/{r52fix-product_*,r52fix-legacy_*,cmp-r52fix-*,
  summary-r52fix-{product,legacy}.{txt,json},ab-verify.{txt,json},
  r52fix-compare-sheet.png,compare-all.log,r52fix-typecheck.log,
  r52fix-qa-trace.log,r52fix-build.log,run-r52fix-{product,legacy}.json}`。

---

## §14.33 第五十三轮（r53）· P1-5 尺寸链闭合：`meshBounds` 运行时真值几何

### 14.33.1 对象与口径

`ROADMAP.md §5` 指针 **P1-5** / 任务 `#79`，用户「继续」。目标：`silver_shootingstar`
idx12 `Clair_Coaster_Offset` 的 Unity 暗细线 twirl 线圈 vs Web 明亮白色 S 形宽飘带，
`O/U cover 16.3×` / `bboxW 2.5×` / `meanLum 3.3×` / `cyanPx U 1411 / O 0`。

口径可信性先验证：`tmp-r53/idx12-ab/base.png` 与
`tmp-r52/silver/r52fix-product_idx12/silver_shootingstar_09.png`、
`tmp-r53/idx12-probe/base.png` **逐位吻合**（`identical=True / sum(>0)=0 / maxDelta=0`），
所有 A/B 都在同一会话 / t=2.0 / solo idx12 / 1024² holder 下只替换运行时 uniform / texture / geometry。

### 14.33.2 三轮决定性 A/B

**第一轮（贴图 / 遮罩 9 变体，`tools/qa-r53-idx12-ab.mjs`）**
`batches[13]` = idx12：`SpriteBatch`，真实 Mesh `count=275 / index=1296`，
`uAlphaCh=[1,0,0,0]`、`uAlphaOv=[1,1,1,0]`、`UBERFX_ALPHAMAP` 已接、`map 512²` / `uAlphaMap 2048²`。
运行时 `instance color` 恒为 `[0.75,1,0.994,0.881]` ⇒ **`startColor` 青绿已消费，颜色链不是根因**；
`cyanColor` 变体 `diffPx=0`（改 instance buffer 不上传，变体如实作废）。
`aoR`（`uAlphaOv=[1,0,0,0]`）/ `aoMask` 只把 `meanLum` 从 `0.0833` 降到 `0.0658 / 0.0678`、
`cover` 仅 `0.1293→0.1167` ⇒ `ChannelPickerAdd` 的 `3L` 饱和只影响亮度、不是面积主因
（且 `[1,1,1,0]` 是 HLSL `SG_ChannelPickerAdd` 真值语义，不是 bug）。
`mapWhite` / `aoWhite` 反而更亮更大；`mapMask` 几乎不变（`_mask` 的 A ≈ R）。
**`geoHalf`（本地 Z×0.5）把 `bboxH 0.5498→0.31445`（Unity `0.2793`）⇒ 几何 Z 被多拉一倍**，
但 9 变体 `bboxW` 恒在 `0.78~0.85`（Unity `0.3066`）⇒ X 方向另有系统性偏差。
视觉（`tmp-r53/idx12-ab/ab-sheet.png`）：Unity 是紧凑暗细线圈，Web 全是 3~4 条亮白大 S 飘带，
`geoHalf`/`combo` 只是把飘带压成横波 ⇒ **形状本身错，根因在几何尺寸链**。

**第二轮（几何剥离 9 变体，`tools/qa-r53-idx12-geo-ab.mjs`）**
`u=meshBoundsMaxAxis=1.365735`、`ls=lengthScale=2`、`shift=(pivot-0.5)=[-1,-0.5,0.38]`。
`geoUnity`（去掉 ls 与 pivot 平移）bbox 跨度 `[1.1839,1.2092,1.3657]`
**逐项等于 Unity `meshBounds.size`**；`diffPx 177133→64478`、`meanAbsDLum 0.06409→0.02562`。
`geoRotY` / `geoRotX` 呈现紧凑线圈 ⇒ 轴向 / 观察角仍需真值对齐（不擅自扩面）。
粒子 dump：11 个粒子位置**全部重合 `(0,1,0)`**、`size 0.479~0.966`、`renderMode=2 (Mesh)`、
`instGeo=true` ⇒ **bboxW 2.5× 不是粒子分布 / `startSize` 造成**。

**第三轮（Unity 真值几何 9 变体，`tools/qa-r53-idx12-fix-ab.mjs`）决定性算术**
`base = aligned × u` 的 X/Y 包围盒 `[-0.5766,0.6073] / [-0.5377,0.6715]`
与 Unity `meshBounds.min/max` 的 X/Y **逐位吻合**，只有 Z 差 `+1.2018`；
**`needZ = 1.2018` 恰等于 `pivot.z(0.88) × meshBounds.z(1.365735) = 1.2018`**（不是拟合系数）。
`correctBB = [-0.5766,-0.5377,-0.1032] ~ [0.6073,0.6715,1.2626]` 与 Unity 真值逐项吻合到 `1e-4`。
`geoCorrect`：`diffPx 59994` / `meanAbsDLum 0.02281`；
`geoCorrectAoR`：`diffPx 58111` / `meanAbsDLum 0.01836`（`-71%`）。
视觉（`tmp-r53/idx12-fix-ab/fix-sheet.png`）：大 S 飘带收敛为**单个紧凑螺旋线圈**。

### 14.33.3 静态语义根因

`quarksBridge.ts:1903`：`const pivot3 = Array.isArray(pivot) ? [pivot[0] ?? 0, pivot[1] ?? 0, 0] : undefined`
⇒ **Unity 真值 `pivot.z=0.88` 被硬编码丢弃**。
`transformedMesh()`：`clone.translate(pv[0]-0.5, pv[1]-0.5, pv[2]-0.5)` 三轴归一化平移
（沿 X 推走 `-1.3657`、沿 Y `-0.6829`）+ `clone.scale(uniform, uniform, uniform*ls)`
（`lengthScale=2` 沿 Z 再拉 2 倍）。而 `meshBounds` 是 Unity 探针导出的
**已含 pivot 锚点的运行时包围盒**，三者重复计数。
`:1914-1920` 注释自己已写明「`lengthScale` 只在 `RenderMode=Stretch` 生效、原生 Mesh 不该
再沿 Z 拉一次」，但 `nativeMeshDecal` 豁免只锁 `align=Velocity`，**漏了 `align=Local/World`**。
Mesh 顶点着色器是 `local_particle_vert.glsl.ts`（`size` 直接乘进 `mat4` 再作用于
`instancingGeometry`），`BaseSpriteBatch` 对 Mesh 写四元数 rotation ⇒ 与 billboard 路径不同。

### 14.33.4 最小语义修复（`src/core/quarksBridge.ts`）

- 新增 `LEGACY_MESH_LOCAL_BOUNDS`（`?legacyMeshLocalBounds=1` 精确回退）。
- 新增 `alignedToUnityBounds(geo, meshBounds)`：`alignMeshAxis` 后按 `size` **逐轴**缩放
  （`size[i]/span[i]`）+ 平移到 `meshBounds.min`；**不叠 `lengthScale`、不叠归一化 pivot 平移**；
  输出几何 bbox 与 Unity 运行时包围盒逐项吻合；`boundsGeoCache` 按 `uuid|size|min` 缓存。
- 触发条件收窄到「原生 `Mesh` + `align=Local/World` + 完整 `meshBounds` + `pivot.z≠0`」
  的 **103 层**（全库 `Mesh+Local/World` 共 **2874 层 / 530 preset**，其余保持 r42 行为，
  避免无真值扩面）；`boundsGeo || transformedMesh(...)` 保证其余层零变化。
- 影响面统计：`684` 份 api dump / `3690` 个 `mode=4` Mesh 层 / `2874` 个 Local/World /
  `pivot.z≠0` 仅 `109`、完整 bounds 且命中条件的 `103` 层。

### 14.33.5 200ms 同刻 A/B 验收

`tools/qa-r53-compare-all.mjs` 串 8 组 `qa-grid200-compare.py` + 2 组 metrics + A/B verify；
两组 `r53fix-product` / `r53fix-legacy` 各 4 组 × 30 帧，`times.json` 30 点逐项一致。

- **A/B 回退 ✅**（`tmp-r53/ab-verify.txt`）：`r53fix-legacy` vs 修复前 `r52fix-product`
  **4 组各 30/30 逐位吻合**（`sum(>0)=0 / maxDelta=0`）。
- **影响面 ✅**：`product` vs `legacy` 只有 `idx12` 与 `full` 变化，
  **idx06 / idx10 各 30/30 逐位不变**（`maxDelta=0`）。
- **idx12**：**30/30 改善 / 0 变差**，`meanDiffPx 187882.7→55678.3`（-70%）、
  `meanAbsDLum 0.05292→0.01642`（-69%）、`worstScore 1.51515→0.69796`、
  `oursMeanLum 0.07588→0.03938`（Unity `0.02296`）、`mean(dScore)=-0.69514`。
  `O/U` 均值：`cover 16.328×→4.399×`、`bboxW 2.504×→0.767×`、`bboxH 1.873×→0.982×`、
  `meanLum 3.305×→1.715×` ⇒ **尺寸 / 面积链结构性闭合**。
- **full**：**30/30 改善**，`meanDiffPx 382527.4→311379.1`、
  `meanAbsDLum 0.10415→0.06980`、`worstScore 2.36799→1.63302`、`mean(dScore)=-0.54917`。
- **idx06 / idx10**：完全持平，`mean(dScore)=0`。
- **视觉验收**（`tmp-r53/r53-verify-sheet.png`，3 行 × t=0.4/1.0/2.0/3.0/4.0/5.2）：
  Unity＝暗细线小线圈；修复前＝3~4 条大 S 亮飘带；修复后＝**单个紧凑螺旋线圈**，
  尺寸与 Unity 同量级；仍偏亮偏白、位置偏左、朝向为横向 S 圈而非圆环、尾段时序有差。

### 14.33.6 门禁

`vue-tsc --noEmit` = 0；`node tools/qa-trace.mjs`
`rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`；
`npx vite build --emptyOutDir false` **✓223 modules / BUILD_EXIT=0**
（首次 `npm run build` 因环境侧 `genie-trash` 清空 `dist` `ETIMEDOUT` 失败，非代码错误，
`--emptyOutDir false` 绕过成功）。日志 `tmp-r53/r53-{typecheck-vue,qa-trace,build2,compare-all}.log`。
清理本轮残留 headless Chrome **96** 个；dev server `5275 -> 200`。

### 14.33.7 残余如实登记（§0 规则 6）

- **P1-5 只标 🟡 部分完成**：尺寸链闭合，但 DoD 的「`cyanPx` 不再恒 0」**未达成**
  （`U mean 1411 / O 0`）、`peak≈1.0` 白饱和、`cover` 仍 `4.399×`、
  **`meanIoU 0.2225→0.1836` 退化**（几何对齐 Unity bounds 后屏幕位置偏移）、
  线圈朝向与 Unity 尾段空帧（t=5.2/5.6）仍错配 ⇒ 单列 **P1-7** / 任务 `#80`。
- **不以指标掩盖形状**：第一轮 `geoRotZ` 的 `bboxIoU` 最高但形状仍是 S 带；
  按用户「必须看视觉形状、逐层真值、语义归因」口径不采信，以 `geoCorrect` 的线圈形状为准。
- `aoR` / `aoMask` 只降亮度不改形状；`[1,1,1,0]` 的 `3L` 饱和是 HLSL 真值语义，
  **不改通道 / 不加系数**，留 P1-7 逐层定位。
- P1-2 残余 idx6 `Uber Cubemap` → **P3-1**（缺口 31）；full 空帧错配 `17 ticks` 前后不变，
  按 r50 §7.5「Unity FULL 与 solo 共享随机流、活动窗口不可互推」不能单独判定 Web 时序错；
  P1-4 / P5-7 状态不变，P5-7 仍待用户拍板、不擅自改真值源。
- **影响面未逐一验证**：本轮 200ms 只覆盖 `silver_shootingstar`；命中的 103 层里其余
  preset 未逐个抓帧复核。`?legacyMeshLocalBounds=1` 可精确回退，`alignedToUnityBounds`
  仅在「完整 `meshBounds` + `pivot.z≠0`」时启用，其余 2771 个 Local/World Mesh 层零变化。
  后续 P1-7 / P2 推进时应补一轮跨 preset 回归（按 §9.3 不凭猜测扩面、不造系数）。

### 14.33.8 落账与产物

`ROADMAP.md`（口径日期 r53 / §1 / §3 P1-5 🟡 + 新增 P1-7 / §4 / §5 指针→P1-7 / §8.3）、
`HANDOFF.md`（口径日期 r53 / 头部 r53 / 缺口 **33** / §10 指针→P1-7）、
`.workbuddy/memory/2026-11-30.md`、TaskList（`#79` completed / 新建 `#80`）。

新增产物：`tools/qa-r53-idx12-{ab,geo-ab,fix-ab}.mjs`、
`tools/qa-r53-idx12-{ab-metrics,geo-metrics,fix-metrics,verify-sheet}.py`、
`tools/qa-r53-{compare-all.mjs,ab-verify.py}`、
`tmp-r53/idx12-{visual-grid.png,textures.png,ab/,geo-ab/,fix-ab/}`、
`tmp-r53/{ab-verify.txt,ab-verify.json,r53-verify-sheet.png,r53-*.log}`、
`tmp-r52/silver/{r53fix-product_*,r53fix-legacy_*,cmp-r53fix-*,summary-r53fix-*}`。

**当前指针 ─► P1-7**（silver idx12 亮度 / 线宽 / 青色 / 位置与时序）；
**P1-4 待判据**、**P5-7 需用户拍板**；可并行 **P2-2**。


## §14.34 第五十四轮（r54）· P1-7 逐层归因完成 / 明确阻塞（零源码改动）

- **对象**：`ROADMAP.md §5` 指针 **P1-7**（silver idx12 `Clair_Coaster_Offset` 亮度 / 线宽 /
  青色 / 位置与时序残余）/ 任务 `#80`。用户「继续」。
- **环境与工具**：`5275` 由 `000` 恢复 `200`；Unity `Tuanjie.exe 2022.3.62t18` 首次批渲因
  `https_proxy` / `HTTPS_PROXY` 大小写重复触发 Bee `Hashtable` 异常
  （`Item has already been added. Key: 'https_proxy' / 'HTTPS_PROXY'`），用
  `env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy -u NO_PROXY` 清除后
  `EXIT=0`；异常退出残留的 `Temp/TuanjieLockfile` 清除后重跑。
- **新建 Unity 探针**：`Assets/Editor/Custom1StreamProbe.cs`（只读真值，不改渲染/模拟参数），
  读 `ParticleSystemRenderer.GetActiveVertexStreams` + Custom Data 模块配置 +
  `GetCustomParticleData`。产物 `docs/unity-probe/custom1-streams-silver.json`（14 层）。
  **idx12 `streams=[Position,Normal,Color,UV,Custom1XYZW]`、`customDataEnabled=true`、
  `mode1=Vector`、`comp1=4`、`c1x=Constant 6 / mult=1`** ⇒ HLSL L960-970
  `×(IN.uv0[2]+1)` 的 **×7 是 Unity 真值**，r38 §14.17 的顶点流结论在本层成立。
  旁证：idx10 `StarFlareImpact1_soft` 是 `Custom1XYZ`（3 分量）。探针 `Simulate` 在该
  prefab 上多数层不产生粒子（仅 idx1 读到 `c1x 3.89 / 7.83`），逐粒子 `c1x` 真值未取到，
  登记为探针局限，不影响静态顶点流结论。
- **第一轮 12 变体运行时 A/B**（`tools/qa-r54-idx12-ab.mjs`、`tools/qa-r54-idx12-metrics.py`、
  `tmp-r54/idx12-ab/ab-metrics.{txt,json}` / `ab-sheet.png`）：`base` 与 200ms
  `r53fix-product_idx12/frame09` **逐位吻合**（`diffPx=0 / maxDelta=0`）。运行时 dump：
  `custom1.x=Constant 6`、`doc.brightness=1.4`、`particleNum=11` 全重合 `(0,1,0)`、
  `size 0.479~0.966`、instance color `[0.75,1,0.9945,0.881]`、
  `uAlphaCh=[1,0,0,0]` / `uAlphaOv=[1,1,1,0]` / `uChannel=[1,1,1,0]`、
  `uDisolveRange=[-0.25,1]`、`blending=NormalBlending(1)`、`depthWrite=false`。
  - 遮罩 / 主贴图 / 混合：`aoR 0.03604 / 0.03746`、`aoMask 0.03689 / 0.03822`、
    `aoWhite 0.04961 / 0.04840`、`mapMask 0.03874 / 0.04236`、
    `mapWhite 0.04531 / 0.05367`、`additive 0.03878 / 0.04552`（`cover / meanLum`），
    相对 `base 0.03877 / 0.04290` 只小幅移动，`cyanPx` 全 0、形状不变 ⇒ **三类非主因**。
  - `oneParticle` `cover 0.00559 / meanLum 0.02215 / absDLum 0.00566` 指标最优，
    但等于砍掉 Unity `rate=5` / `lifetime 1~6` 的 11 粒子真值，**不作修复**。
  - `noCustom1` `peak 1.0→0.887` / `cyanPx 0→25331` / `lum p99 0.828`（Unity 0.833）
    揭示 ×7 是白饱和机制，但删 `uberfxCustom1` = 删 Unity 真值，**不采信为修复**。
  - `rotX`/`rotY` 的 `bboxIoU 0.386 / 0.377` 高于 `base 0.105`，但 `bboxW 1.73× / 1.65×`
    是 bbox 覆盖放大、`alignMeshAxis()` 已做轴置换；按用户「必须看视觉形状」不采信。
- **像素分布决定性判据**：Unity `meanRGB=[74.2,86.0,87.6]`（G−R 明显）/ `all>240 frac=0` /
  `lum p99=0.833` / `cyanPx=2786`；Web base `[151.9,152.2,153.4]`（中性白）/ `0.08` /
  `0.988` / `0`；`noCustom1` `[91.0,120.8,121.2]` / `0` / `0.828` / 25331。
  **Unity 在 ×7 下零饱和像素**，与 Web 输出链不等价。
- **逐条排除 / 坐实**：
  ① `quarksBridge.ts:404-447` `gradientOf()` 的 `colorLife` 分支（idx12 命中）
  `:409-430` 直接 `return new Q.Gradient(...)`，**完全不读 `doc.brightness`** ⇒
  「`brightness=1.4` 兜底值折进色带」假设被代码推翻（该兜底仅 legacy effects 路径生效，
  `unityLibrary.ts:35` 说明默认产品路径不读 `effects/*.vfx.json`）；
  ② HLSL `docs/uberfxsg.hlsl` L960-970 与 r38 §14.17 坐实 ×(uv0.z+1) 全库语义；
  ③ `shape=Sphere radius=0.0001` / `rate=5` / `bursts count=5` ⇒ 11 粒子重合是 Unity 真值；
  ④ `startRotation=TwoConstants[6.283185,0]`，第二轮 A/B
  （`tools/qa-r54-idx12-rot-ab.mjs`）dump 出 10 个粒子四元数
  `[0,0,sin θ/2,cos θ/2]`，角度铺开 23°~275° ⇒ **已正确消费**，形状差异属 RNG 随机性
  与 P5-7 未决策，非实现错误；脚本里 `rotSpread` 用 `.z=a` 破坏四元数导致三张全黑，**作废**。
- **结论**：P1-7 **逐层归因完成、明确阻塞**；DoD 的 `cyanPx 不再恒 0` / `meanIoU 不退化`
  未达成，不粉饰。根因需 Unity 侧「UberFXSG Surface 输出 / 色彩空间 / blend / 光照」
  判据 ⇒ 新增 **P5-8**（⛔ 阻塞），`src/` **零改动**，无 200ms product/legacy 复跑
  （无产品修复可验）。按 §9.3 不删 Custom1 真值、不砍粒子、不用
  `brightness` / `alphaGamma` / 拟合系数凑视觉。
- **门禁全绿**：`npm run typecheck`（`vue-tsc`）`EXIT=0`；`node tools/qa-trace.mjs`
  `rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0`；
  `npx vite build --emptyOutDir false` ✓（`BUILD_EXIT=0`）。日志 `tmp-r54/r54-*.log`。
  Chrome 残留 `16 → 0`。`git status` 中 `src/**` 的改动均为 r45~r53 历史累积，本轮零新增。
- **本轮产物**：`tools/qa-r54-idx12-{ab,rot-ab}.mjs`、`tools/qa-r54-idx12-metrics.py`、
  `D:/unity-editor/projects/VFXRef/Assets/Editor/Custom1StreamProbe.cs`、
  `docs/unity-probe/custom1-streams-silver.json`、
  `tmp-r54/{idx12-ab/,idx12-rot/,custom1-streams.json,custom1-streams.log,r54-*.log}`。
- **状态回填**：`ROADMAP.md`（口径日期 r54 / §1 / §3 P1-7 🟡 / §4 看板 + P5-8 /
  §5 指针→P2-2 / §8.4）、`HANDOFF.md`（口径日期 r54 / 头部 / 缺口 34 / §10）、
  `.workbuddy/memory/2026-11-30.md`、TaskList（`#80` 保持 in_progress / `#81` P5-8 / `#82` P2-2）。
- **当前指针 ─► P2-2**（Stretch 零速语义，QuadProbe 真值已取）；
  **P1-4 待判据**、**P5-7 需用户拍板**、**P5-8 ⛔ 阻塞**。


### 14.35 第五十五轮（r55）· P2-2 取证 + `maxParticles` 活跃上限语义修复（新缺口 35 闭合）

**判据**：rpw 全幅 200ms 25 帧 0.2~5.0（`docs/unity-ref/rock_pulsing_wall_grid200/`，
`times.json` 是 `{"count":25,"times":[...]}`）；逐层 8 帧 0.625~5.0
（`docs/unity-ref/rpw_each46/idx19_*` / `idx21_*`，与 root 8 帧同次运行共享随机流）；
`QuadProbe` 日志 idx19 `vel=(0,0,0)` / 粒子 51,38,30 / 长轴 `(0,6.54,3.78)` 长 7.554 /
`startXY=(2,5)` / `lengthScale=-1.5`。r43 的 `applyZeroSpeedStretch()` 方向与长度口径
（长轴 `normalMatrix×(0,0,-1)`、长边 `size.y×|lengthScale|`）经 QuadProbe 校验吻合，
本轮不动该几何口径。

**14.35.1 只读取证与方向反转**：`qa-r55-stretch-dump.mjs` / `qa-r55-solo-count.mjs`
（首次 `b.system` 判定失败——引擎重构后批次无 system 引用；改读 `b.settings.renderMode`
+ `rendererEmitterSettings.lengthFactor` 并锁定 `ZERO_SPEED_STRETCH` defines 的 5 个批次；
粒子数须用 `geometry.instanceCount`，`position.count/4` 恒 1 是单 quad 顶点数）：
solo 锁定 **b4=idx19（ls=-1.5）、b6=idx21（ls=-1）**；shader 侧 `velocity.xyz` 模长
0.0008~0.0028，**72/72、122/122 全部 <5e-3** ⇒ eps 阈值判的是 `speedFactor=0.001`
打包后的速度而非 Unity 真值速度（1~2），DoD「解释 `startSpeed=0` 层为何有 0.001~0.0038
速度」答：`velocityOL` y=-2~-1（idx19 `startSpeed=Constant 0`）/ `startSpeed 0.01~1`
（idx21）注入；quarks burst 的 `burstIndex` 递增 + `cycle=cycles`（Unity `cycles=1`）
语义正确，非重复发射。`qa-r55-rpw-metrics.py` 显示 r42 登记的「idx19 少画 4× /
idx21 少画 7×」在 r54 基线下已**反转为多画**：product cover O/U 均值 1.753× / 4.073×，
`legacyZeroSpeedStretch=1` 为 3.197× / 6.445× ⇒ 零速 fallback 有效但未闭合。

**14.35.2 新缺口 35（根因）**：`unityDocFromApi.ts:756-757` 把 `s.maxParticles` 写进
`doc.emission.maxCount/maxParticles`（运行时 dump 确认 idx21=20）；但 `engine.ts:809`
调 `buildQuarksSystem` 不传 `opts.maxParticles`，`quarksBridge.ts:2030` 的
`rendererSettings.maxParticle` 赋值在 vendor 全库**无任何消费点**（死字段），
`VFXBatch.maxParticles=1000` 只是 instance buffer 容量（`BaseSpriteBatch` 自动翻倍），
`ParticleSystem.spawn()` 直接 `particleNum++` **无上限**。Unity idx21 `maxPS=20`
而 Web 模拟出 72~122 粒（solo 72 / 28 / 30，全幅 122），是 cover 4× 的主因之一。
粒子数对照 QuadProbe：b4=idx19 solo 47/37/38 vs Unity 51/38/30（±27%，大体吻合）。

**14.35.3 最小修复（2 个 `src/` 文件）**：
1. `src/core/engine.ts`：新增 `LEGACY_MAX_PARTICLES`（`?legacyMaxParticles=1`），
   `buildQuarksSystem` 调用传 `maxParticles: obj.emission.maxParticles`（>0 才传）。
2. `src/vendor/quarks/three/ParticleSystem.ts`：`spawn()` 开头按
   `rendererSettings.maxParticle` 截断——达上限直接 return、超出部分按剩余名额裁剪；
   上限为 0/缺省时不截断，保持 quarks 历史行为（全库 `maxPS≥1000` 层逐像素不变）。
   死亡回收处 `particleNum--`（swap-remove）确保上限按**活跃**粒子数计算。
   影响面：全库 **120 presets / 604 层** `maxParticles<1000`；silver 0 层、
   holy 4 层（idx2/3/16/17 `maxPS=2`）、rpw 5 层（30/20/10/20/10）。

**14.35.4 200ms 同刻 A/B 与回归**：
- 修复前基线 `tmp-r55/rpw/product_*`（r54 基线，25+8+8 帧）；修复后 `r55fix-product`；
  回退组 `r55fix-legacy`（`legacyMaxParticles=1`）。
- **A/B 回退 ✅**：idx19 / idx21 各 **8/8 逐位吻合**（`maxDelta=0`）；full 首轮
  24/25（frame00 84px）——清理 168 个残留 headless Chrome 后重抓 `r55fix-legacy3_full`
  得 **25/25 diffPx=0**，84px 确认为资源耗尽噪声；中途一次 `legacy2` 整帧白屏
  （5680B/帧、角落 `[255,255,255]`）作废。
- **影响面 ✅**：holy `r55fix-product_full` vs `r55fix-legacy_full` **30/30 diffPx=0**
  （`maxPS=2` 层实际粒子本就 ≤2，零回归）；silver `r55fix-product_full` vs
  `r53fix-product_full` **30/30 逐位不变**（无 `maxPS<1000` 层）。
  （`r55fix-legacy_full` vs r51 基线 diffPx 374762 属 r52/r53 累积修复，与本轮无关。）
- **收敛 ✅**：solo dump idx21 粒子数 **72→20 / 28→16 / 30→20**（≤Unity 20）；
  cover 均值 **4.073×→3.251×**（t=0.625 9.798×→6.114×）、`meanLum 1.078×→1.014×`；
  idx19 不变（1.753×，`maxPS=1000` 不截断，符合预期）。
- rpw full `qa-grid200-compare.py`：**14 改善 / 5 变差 / 25**；4 个变差 <0.002 噪声级，
  t=2.8 `score 0.271→0.310`（+0.039）归因：cover `0.09198→0.08849` 向 Unity
  `0.07908` **收敛**，diffPx 上升来自截断粒子删除区域（106047px，x 272~972 / y 96~670）
  的 RNG 个体错位，符合「diffPx 阈值 0 对幅度不敏感」与 P5-7 不可逐位复现口径；
  `meanIoU 0.4409→0.4428`。
- 视觉 sheet `tmp-r55/r55-verify-sheet.png`：idx21 烟团明显缩小向 Unity 暗细烟收敛
  （仍偏亮偏大），idx19 三行逐帧相同。

**14.35.5 残余（如实登记）**：P2-2 只标 🟡 **部分完成**——
(a) 本体「去掉 `eps=5e-3`、按 Unity『长度=`size×lengthScale`、速度只定方向』
    重构 `stretched_bb_particle_vert.glsl.ts`」**未做**（r56；需先分离非零速路径公式，
    `USE_SKEW` 分支一并处理，A/B 可回退）；
(b) idx19 cover 1.75× / idx21 3.25× 仍多画：bboxW/H≈1.1~1.3× 而 cover 3×
    ⇒ 贴片内可见 alpha 面积链（同类 P1-1 / P1-2 残余），不是 quad 几何；
(c) P5-7（Unity 固定 `randomSeed`）仍待用户拍板，逐像素不可复现口径不变。
不删真值、不凑 `brightness` / `alphaGamma` / 拟合系数；`?legacyMaxParticles=1`
与既有 `?legacyZeroSpeedStretch=1` 可分别精确回退。

**14.35.6 门禁**：`vue-tsc 0`（`npx tsc` 的 `App.vue` 报错为历史 .vue 声明问题，
以 `npm run typecheck` 为准）/ `qa-trace` 1905 行 `diffs 0` /
`vite build --emptyOutDir false ✓`；`src/` 仅改 `engine.ts` 与 `ParticleSystem.ts`。

**14.35.7 落账与产物**：`ROADMAP.md`（口径 r55 / §1 / §3 P2-2 🟡 / §4 / §5 / §8.5）、
`HANDOFF.md`（口径 r55 / 头部 / 新增缺口 **35** / §10）、本文件 §14.35、
`.workbuddy/memory/2026-11-30.md`、TaskList（`#82` 保持 in_progress / 新建 `#83`）。
产物：`tools/qa-r55-{rpw-grid.mjs,rpw-metrics.py,stretch-dump.mjs,solo-count.mjs,ab-verify.py,verify-sheet.py}`、
`tmp-r55/{rpw/,holy/,silver/,cmp-*,r55-*.log,r55-ab-verify.txt,r55-verify-sheet.png,rpw-layer-metrics.{txt,json}}`。
除 200ms 覆盖的 rpw / holy / silver 外，命中的 604 层中其余 preset 未逐一抓帧复核，
`?legacyMaxParticles=1` 可精确回退。P1-4 / P5-7 / P5-8 状态不变。

## §14.36 第五十六轮（r56）· P2-2 本体：StretchedBillBoard 零速语义 + speedFactor 千倍缩放

- **真值**：QuadProbe + `stretched_bb_particle_vert` 打包路径。Unity 语义 = 速度只定方向、
  长度 = `size × lengthScale`，与速度模长无关；旧实现 `speedFactor=0.001` 把速度压小 1000×，
  且 `ZERO_SPEED_EPS=5e-3` 误触发零速回退。
- **修复**：`quarksBridge.ts` 传 `speedFactor: 0 → 1`（关 `BaseSpriteBatch` 的 0.001 兜底，
  `?legacyZeroSpeedStretch=1` 回退）；`stretched_bb_particle_vert.glsl` 重写 `applyUnityStretch()`，
  `ZERO_SPEED_EPS` 5e-3→1e-4。
- **验收**：idx19 8 帧均值 cover/unity 3.196× → 1.986×（↓38%）；idx21 略退化 10%
  （5.203 vs 4.722，属贴图 alpha 面积链，r55 已归因）。legacy 组逐位吻合、门禁全绿。
- **残余**：idx19/idx21 的 cover 仍未闭合，归入 P4-1 尺寸/幅度口径；详见 `HANDOFF.md §10`。

## §14.37 第五十七轮（r57）· P3-3 复核 + P2-1 残余定量归因

- **P3-3**：idx08/20 `singleSidedEdge` / `poseEmitter` / `VelocityOverLife` 全链核对正确，
  Z 扩散是 Unity 真值非 bug（r56 Arc BurstSpread(3) 已修）。
- **P2-1 根因定位**：`SpriteBatch.ts` 的 `RenderMode.StretchedBillBoard` 分支漏调 `applyUberfx`
  ⇒ rock_pulsing_wall idx07/09/10/19/21/22 的通道掩码 / `_AlphaOverride` / `_DetailNoise` /
  Custom1 全不生效，露出方形 quad 边。
- **修复**：补 `applyUberfx`，开关 `?stretchedUberfx=1`（**默认关**，默认路径与 r56 逐字节相同）；
  侵蚀采样补 `_DetailNoise` 槽 ST/OF（HLSL L822-830）。
- **归因脚手架（默认关）**：`?dbgNoAo=1` / `?dbgNoDissolve=1`。
- **idx19 面积比（8 帧 dev>5，Unity=1.00）**：base 0.52× / 去侵蚀 0.76× / 去 AO 1.10× /
  两者都去 1.59×；单项都不能解释、去掉任一项都过冲 ⇒ 残余主因在尺寸/幅度（P4-1），
  不在遮罩链；ST 修复只改图案不改面积。
- **结论**：`?stretchedUberfx=1` 保持默认关闭，先做尺寸/幅度口径再回标定遮罩，不造系数。

## §14.38 第五十八轮（r58）· P3-1 子项：UberFXSG RGB 细节链接通

- **真值**（`docs/uberfxsg.hlsl` L914-953）：
  - `mulTerm = (Σ_detailMul > 0) ? Saturation(noise.rgba × detailMul, 1−_MultiplyNoiseDesaturation) : 1`
  - `addTerm = Saturation(noise.rgba × detailAdd, 0)`（luma 0.2126729/0.7151522/0.0721750 广播）
  - `rgb = base × mulTerm + addTerm`，随后仍 `× VertexColor.rgb × (uv0.z+1)`
  - `noise` 与扰动/侵蚀同一次采样：`(uv0 + pan·t) × _DetailNoise_ST + OF`（L825-830）
  - `#if _USERAMP` 时 Unity 用三色带整段替换（L954-958），ramp 未实现 ⇒ 该分支不启用 detail
- **全库盘点**：16282 材质；`_DetailMultiplyChannel` 有效 3368（562 preset）、
  `_DetailAdditiveChannel` 有效 1957（411 preset）；`_MultiplyNoiseDesaturation`/`_Desaturate` 全 0；
  `_USERAMP` 1302（125/127 与 mul/add 重叠，已排除）；detailNoise 缺失的 dm/da 材质 0。
- **实现**：`unityDocFromApi.ts` 导出 `mat.detailMul/detailAdd`；`quarksBridge.ts` 下发 +
  `userData.uberfx.detailMap`（复用 `_DetailNoise` key）；`uberfxMaterial.ts` 装配 `UBERFX_DETAIL`
  + `uDetailMul/uDetailAdd/uDetailMap/uDetailPan/uDetailST/uDetailOff/uDetailTime`，
  `?legacyDetailColor=1` 回退；`tile_fragment` 按上式合成（面片层与 TrailBatch 共用）；
  `engine.syncUberfxTime` 驱动 `uDetailTime`。**默认开启**（Unity 无 keyword 门控）。
- **200ms 同刻 A/B**（Unity `silver_shootingstar_solo_grid200`）：
  - idx12 solo：30/30 改善 0 变差；`meanAbsDLum 0.01643→0.01108`、`meanDiffPx 55678→52623`、
    `worstScore 0.7166→0.6545`、`oursMeanLum 0.03939→0.03404`（U 0.02296）、
    `peak mean 0.983→0.905`（U 0.739）、`satFrac 0.00184→0.000545`（U≈0）、`cover 0.0367→0.0337`
  - full 30 帧：`meanAbsDLum 0.0698→0.06445`、`oursMeanLum 0.09469→0.08934`（空帧错配仍主导）
  - vortex 8 帧：`meanAbsDLum 0.00113→0.00066`、`oursMeanLum 0.02439→0.02305`（U 0.02325）、
    `meanIoU 0.6145→0.6156`；**5/8 时刻 lum 改善、3/8（t=1.875/3.75/4.375）score 微增**
    （diffPx 基本不变 ⇒ 颜色微调，非形状回归）
  - blood 8 帧：近乎中性（`meanAbsDLum 0.00043→0.00041`、`worstScore 0.5444→0.54611`）
- **A/B 口径**：legacy 组不注入 `UBERFX_DETAIL`，片元预处理与 r57 同源；与 r55 基线的
  255131 px 差异来自 r56/r57 已落账的语义改动（erosion/AO ST 等），非本轮引入。
- **残余如实登记**：`cyanPx` 仍 0（P1-7/P5-8 ⛔）；vortex 3 时刻 score 微增；
  `_USERAMP` 色带 / `Uber Cubemap` / PBR `_Emission/_Normal` / `_Disolve_Fade_Range` 未做
  ⇒ **P3-1 只标 🟡 部分完成**。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。
- **产物**：`tmp-r58/{inventory.mjs, inventory2.mjs, ab-idx12.py}`、
  `tmp-r58/silver/{product,legacy}_{full,idx12} + cmp-* + ab-idx12.{txt,json}`、
  `tmp-r58/vortex/{product,legacy} + cmp-*`、`tmp-r58/blood/{product,legacy} + cmp-*`。

## §14.39 第五十九轮（r59）· P3-1 子项：Uber Cubemap 颜色/alpha 槽接通（缺口 31 闭合）

### 14.39.1 对象与根因

**全库盘点**（`tmp-r59/inventory3.mjs`）：shader=`Piloto Studio/Uber Cubemap` 共 **65 材质 / 38 preset**。
共同特征：
- `mainTex=null`、`tex=null` → 当前代码不绑定颜色贴图
- 颜色源在 `texSlots._Cubemap`（仅 3 张：`Cubemap_Galaxy_Orange` / `Cubemap_Galaxy_Silver` / `void-universe-cubemap`）
- alpha 源在 `texSlots._AlphaOverride`
- 61/65 **无** `_USEALPHAOVERRIDE` keyword → 当前代码不绑定 alpha 贴图（L1004 门控）
- `_Cubemap` 槽 **无** ST/OF（零 ST / 零 OF，identity 即可）
- `Uber Matcap` 42 材质 mainTex 正常、也没有真正的 Matcap 槽（另排查，不在本轮）

**根因**（r49 坐实缺口 31）：`unityDocFromApi.ts`：
- L963 材质过滤 `tex/mainTex` → shader 含 Cubemap 时 mats.find 退回到 mats[0]
- 颜色槽（L973-977）只看 mainTex / texSlots._BaseColorMap，不看 shader 字段
- Alpha 门控（L1004）只看 `_USEALPHAOVERRIDE` keyword，不看 shader 字段 → 61/65 不命中

结果：mainTexId=''、alphaTexId=''，quad 被 `startColor=[0.655,0.851,0.815]`（青）铺满成硬边方块。

### 14.39.2 最小语义修复（`src/core/unityDocFromApi.ts`）

1. 材质过滤扩到 `shader`：`mats.find(m => m && (m.tex || m.mainTex || m.shader))`
2. 新增 `isUberCubemap = /Uber Cubemap/.test(shader)`
3. 新增 URL 回退 `LEGACY_CUBEMAP`（`?legacyCubemap=1`）
4. 颜色槽：`cubemapSlot = isUberCubemap && !LEGACY_CUBEMAP && texSlots._Cubemap`，mainSlot 优先 cubemapSlot
5. Alpha：`useAlphaOv = kw命中 || isUberCubemap`（绕过 keyword 门控）；aoSlot 还尝试 `texSlots._AlphaOverride`
6. texSlot 枚举值新增 `'_Cubemap'`

无需改 GLSL / 材质装配 / 桥接层——已有 UberFXSG 管线的 sampler2D 消费端直接吃 `_Cubemap` 贴图。

### 14.39.3 200ms 同刻 A/B 验收

**silver idx6 solo**（Unity `docs/unity-ref/silver_shootingstar_solo_grid200/idx06_Clair_Smoke_Galaxy`）：

| 指标 | Legacy (cube off) | Product (cube on) | Unity | 改善倍数 |
|---|---|---|---|---|
| meanAbsDLum | 0.04376 | **0.00049** | — | **↓ 89×** |
| oursMeanLum | 0.06408 | **0.02080** | 0.02032 | +2.4%（was +215%） |
| worstScore | 0.650 | **0.298** | — | ↓ 54% |
| meanDiffPx | 78,260 | **67,122** | — | ↓ 14% |
| cyanPx 30 帧合计 | **1,714,632** | **18** | ~1,700 | ✅ 青色消除 |
| RGB（遮罩内） | [150,190,195]（硬编码青） | [20-30,17-30,8-29]（暖星系） | — | ✅ 正常化 |
| 改善 tick / 变差 tick | — | **30/30 改善 0 变差** | — | — |

**silver full**（idx6 非主导层）：`meanAbsDLum 0.06445→0.02553`、`oursMeanLum 0.08934→0.05042`。

**A/B 口径**：legacy 组 `?legacyCubemap=1`，cubemapSlot=null、useAlphaOv=False → 与 r58 完全同源；
product 为默认路径。两组唯一代码差异 = `cubemapSlot` 非空 + `useAlphaOv=True`。

### 14.39.4 门禁

`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。

### 14.39.5 残余如实登记 & 状态回填

- **缺口 31 闭合**（`ROADMAP.md` / `HANDOFF.md` / `unity-trace-csb.md` 缺口表：原 `Uber Cubemap 颜色/alpha 链`）
- **P3-1 仍标 🟡 部分完成**（剩余：`_USERAMP` 色带 1302 材质、PBR `_Emission/_Normal` 323 材质、
  `_Disolve_Fade_Range` 需 dump 补一行、`Uber Matcap` 42 材质）
- **指针保留 P3-1**
- idx12 `cyanPx` 恒 0（P1-7 / P5-8 ⛔ 阻塞）不变

### 14.39.6 落账与产物

台账：`ROADMAP.md`（口径 r59 / §1 P3-1 / §4 / §5 指针 / §8.r59 日志）、
`HANDOFF.md`（口径 r59 / §10 当前指针 / §13 追加）、
`.workbuddy/memory/2026-11-30.md`（追加 r59）、本文件 §14.39。

产物：`tmp-r59/{inventory.mjs, inventory2.mjs, inventory3.mjs, inspect.mjs, ab-idx6.py}`、
`tmp-r59/silver/{product,legacy}_{full,idx6} + cmp-* + ab-idx6.{txt,json}`。

## §14.40 第六十轮（r60）· P3-1 子项：`_USERAMP` 三色带接通

### 14.40.1 对象与真值

`_USERAMP` keyword：**142 材质 / 1302 系统**。HLSL 链（`docs/uberfxsg.hlsl`）：

```
L866-870  S = Saturation(主体贴图通道拾取, 1 - _Desaturate)
L871-883  t1 = clamp(S - _MiddlePointPos, 0, 1) / (1 - _MiddlePointPos)
L884-896  t0 = S · (t1 - _MiddlePointPos1) / (1 - _MiddlePointPos)
L897-899  B = Lerp(MidColor, WhiteColor, t1)（Gamma 工程下三色先 LinearToSRGB）
L886-895  A = Lerp(LastColor, MidColor, t0)
L900-901  C = Lerp(A, B, S)          ← S 逐通道当 t
L954-958  UseColorRamping = C        ← 整段替换主体 RGB，detail 乘/加链被丢弃
```

`_MiddlePointPos` / `_MiddlePointPos1` / `_Desaturate` **不在** unity-api dump 的材质块
（dump 只有 `c_LastColor`/`c_MidColor`/`c_WhiteColor` 与 `userRamp` 恒 1），但在 `.mat` YAML
`m_Floats` 里 142/142 齐全 ⇒ 与 customdata 同构的「侧表补缺」。

### 14.40.2 修改面（6 个文件 + 2 个数据产物）

1. `tools/unity-materials.py`：`FLOAT_KEYS` 增三项；生成 `public/unity-presets/ramp-mid.json`
   （`{materials: {name: {mp, mp1, ds}}}`，142 条）。
2. `src/core/unityLibrary.ts`：`mergeRampMid()`——按材质名补 `f_MiddlePointPos`/`f_MiddlePointPos1`/
   `f_Desaturate`，已存在则不动；`ramp-mid.json` 全局 fetch 一次并缓存。
3. `src/core/unityDocFromApi.ts`：`rampOn`（keyword 门控）+ `rampLast/rampMid/rampWhite/rampMidPos/
   rampMidPos1/desat` 导出（缺字段返回 null/0，由下游兜底）。
4. `src/core/quarksBridge.ts`：`uberfxOf` 下发上述字段；`detailColor` 仍对 ramp 材质关断。
5. `src/vendor/quarks/three/uberfxMaterial.ts`：`LEGACY_USER_RAMP`（`?legacyUserRamp=1`）→
   `UBERFX_RAMP` define + 6 个 uniform。
6. `src/vendor/quarks/three/shaders/chunks/{uberfx_pars_fragment,tile_fragment}.glsl.ts`：
   `uberfxLin2srgb()` + 按 HLSL 逐行复刻的 ramp 块（置于通道拾取后、detail 前）。

### 14.40.3 200ms A/B 验收（Unity cam46 8 帧）

| preset | ramp 层 | 改善 | 不变 | 变差 | meanAbsDLum | oursMeanLum（Unity） |
|---|---|---|---|---|---|---|
| `holy_buff_crystals_aoe` | 24/281 | 2 | 6 | 0 | 0.03088→**0.03042** | 0.06320→0.06373 (0.03430) |
| `mini_shock_nova_buff` | 2/8 | 5 | 3 | 0 | 0.02804→**0.02685** | 0.03999→0.04118 (0.06803) |
| `aoe_spear_sword_blue` | 45/276 | — | — | — | 像素 ≤93 px/帧（ramp 层几乎不出图） | — |

- holy：ramp 层只在 t=0.625/1.25 存活 ⇒ 仅 2 时刻变化，全部改善（`score 0.1147→0.0818`、`0.0810→0.0584`）。
- mini：每帧 8.5万~17.5万像素变化、单通道最大差 208~244，整体亮度向 Unity 靠拢（仍受 P1-7/P5-8 亮度链限制）。
- 运行时探针 `tmp-r60/probe-ramp.mjs`：`doc.mat` 的 ramp 字段/侧表值全部就位。
- **A/B 口径**：legacy = `?legacyUserRamp=1`（不注入 define），其余代码逐位同源。

### 14.40.4 新缺口 36（r61 已解决）

全库扫描发现 **433 个非 ramp 材质 `_Desaturate>0`**，r58 的「全库恒 0」假设不成立；
同一行 HLSL L866-870 的去饱和也作用于非 ramp 的 detail 基色。r61 解决（见 §14.41）。

### 14.40.5 门禁与落账

`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓ 21.36s。

台账：`ROADMAP.md`（口径 r60 / §1 P3-1 / §4 / §5 指针 / §8.r60）、
`HANDOFF.md`（口径 r60 / §10 指针 / §5 已实现清单 / 缺口 31 回填 / 新缺口 36 / §15）、
`.workbuddy/memory/2026-11-30.md`（r60）、本文件 §14.40。

---

## §14.41 r61 · 缺口 36 解决：非 ramp 材质 `_Desaturate` 433 个

### 真值

`public/unity-presets/materials.json`（全库 1356 材质的 `.mat` YAML `m_Floats`）：473 个 `_Desaturate > 0`；
其中 42 个有 `_USERAMP` keyword（已在 r60 通过 `ramp-mid.json` + `UBERFX_RAMP` 分支消费），
剩余 **431 个非 ramp 材质**需要独立通路。
unity-api dump 的材质块**不导出** `f_Desaturate`（与 `_MiddlePointPos` / `_MiddlePointPos1` 同）。

### 改动

| 文件 | 作用 |
|------|------|
| `src/vendor/quarks/three/shaders/chunks/uberfx_pars_fragment.glsl.ts` | `#ifdef UBERFX_DESAT` 声明 `uDesat` uniform |
| `src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts` | 通道拾取后（L43-44）、UBERFX_RAMP 之前（L52），加 desat 块：`float chLum = dot(chRGB, vec3(0.2126729, 0.7151522, 0.0721750)); chRGB = mix(vec3(chLum), chRGB, 1.0 - uDesat);` |
| `src/vendor/quarks/three/uberfxMaterial.ts` | `LEGACY_DESAT`（`?legacyDesat=1`）开关；非 ramp 且 `uf.desat > 0.001` 时注入 `UBERFX_DESAT` define + `uDesat` uniform |
| `src/core/unityLibrary.ts` | 新增 `loadMaterialsJson()` fetch `materials.json` 建索引 + `mergeNonRampDesat()` 按材质名补缺（`f_Desaturate !== undefined` 的不动）；在 `ramp-mid.json` merge 之后调用 |

### 静态验证

```
materials.json: 473 desat>0 材质
unity-api holy_buff_crystals_aoe: Flecks_Goopy_Alpha desat=1 rampOn=false
→ mergeNonRampDesat 补 f_Desaturate=1 → apiRawToRuntimeDoc 导出 mat.desat=1 → uberfxOf 传入 uberfx.desat=1 → applyUberfx 注入 UBERFX_DESAT
```

### 门禁

`vue-tsc` 0 exit / `qa-trace` 49205 rows / `vite build` 223 modules ✓

### 台账

- `ROADMAP.md` P3-1 状态 → `🟡 部分完成（r61）`，缺口 36 移至剩余清单外
- `HANDOFF.md` 缺口表 36 → ✅ 已解决
- 本文件 §14.40.4 追加「r61 已解决」、新增 §14.41

## §14.42 r76 · P1-4 闭合：idx17 整数秒 `state A / state B` 是「可见粒子数 1 vs 2」

### 真值（先复核「二值态是不是噪声」）

P5-7 已把 Unity 批渲的 `useAutoRandomSeed=false / randomSeed=1234` 锁死。重渲
`-vfxSoloIndex 17 -vfxTimes <200ms 网格>` → `docs/unity-ref/holy_trail_solo_seedcheck/`：
30 帧仍**只有 2 个不同哈希**（20 + 10），且 state A 与 r50 的 `holy_trail_solo_grid200` 帧
**逐字节相同**（A 是确定态，B 随 URP pass 微差漂 0.5 KB）。⇒ 二值态是真值，不是随机。

`VFXBatchRenderer.DumpParticles -vfxOnly Holy_Trail`（`docs/unity-probe/particles-holy-seedcheck/`）：

```
idx17 FuzzAdd_Soft  duration=1  looping=True  rateOverTime=0  maxParticles=2
  burst(t=0, count=1, cycles=1)   startLifetime=2   startSize=9.34
  colorOL alphaKeys = 0→0, 0.098238→1, 0.968566→1, 1→0
  t=0.2 .. 1.0 : count=1  alive=1   ← state A
  t=1.2 .. 1.8 : count=2  alive=2   ← state B
  t=2,3,4,5,6   : count=2  alive=1  colorMean.a=0.5  ← state A
```

机制：`duration=1` + `looping` ⇒ 每秒整点再发一颗 burst@0。整数秒时**新粒子 u=0（alpha 0）+
老粒子到寿命上限（alpha 0）**，只剩「1 秒前那颗」可见；非整数秒两颗都亮。
`count=2 / alive=1 / a=0.5` 与 solo 图 A 态一一对应 —— 真值侧没有「周期态」这种玄学，就是粒子数。

### Web 取证（新增 `tools/qa-solo-grid.mjs`）

绝对时间表（与 `-vfxTimes` 共用 `times.json`）+ 按下标 solo（同名层也能单独抓）+ 逐帧粒子快照
（`age/life/size/color`，即 Unity `DumpParticles` 的对端；`count` 只数 `[0,particleNum)` 有效段）。

- `t=3.0`：ages `1.9667 / 0.9667`，两颗全亮 —— Unity 是 `1.0 / 0`；
- `t=2.2`：新生粒子 `alpha 0.679` —— Unity `1.0`。

### 根因（两处，都在 seek 路径）

1. **burst 晚一个步长出生**：`seekQuarks` 步长 `1/30`，上游 wrap 判据是
   `emissionState.time > duration`，而 `time += delta` 在 `emit()` 末尾 ⇒ 到 `1.000s` 这一步不 wrap，
   下一个步长才 wrap ⇒ burst@0 在 clock `1.0333` 出生。Unity 在 duration 整倍数处精确 restart burst。
2. **落点帧颜色沿用上一步年龄**：`update()` 先跑 behaviors、末尾才 `age += delta` ⇒ 定位到 t 的那帧
   颜色对应 `t - 1/30`；`age == life` 的将死粒子因此仍以 0.53 alpha 参与绘制（Unity 该刻已 alpha 0）。

### 改动

| 文件 | 作用 |
|------|------|
| `src/vendor/quarks/three/ParticleSystem.ts` | 新增 `wrapEmissionAtBoundary()`：落在 duration 整倍数时把时钟塞到 `duration+1e-6` 交给 `emit()` 自己的 wrap 分支，并按 `time≈0` 重发 burst@0；新增 `settleAgeState()`：`delta=0` 重跑 `ColorOverLife`/`SizeOverLife`（纯年龄函数）→ 颜色对应精确年龄，`age>=life` 置 `alpha=0` |
| `src/core/engine.ts` | `seekQuarks` 在 emission 循环边界处**分段步进**（`nextLoopBoundary`），到点 `fireLoopBoundaries`，循环末尾 `settleAgeState`；`EngineState.exactSeek` 开关 |
| `src/core/store.ts` | `exactSeek`：默认 `true`，`?seek=legacy` 回退（A/B 用） |

影响面：`seek → renderFrame → PNG 序列导出` 全部经过，**预览与成片同步修正**；播放推进
（`stepEmitters → stepQuarks(update)`）未改动。

### A/B（solo 30 帧，同机位 9.0909,5.4545,32.8277 → 0,0,4.04 / fov46 / seed 1234）

| 指标 | legacy | exact（r76） | Unity |
|---|---|---|---|
| state 判错帧 | 4（t=3/4/5/6） | **0** | — |
| 与真值不符帧（含程度差） | 10/30 | **6/30** | — |
| 整数秒 peak | 0.3515（B，错） | **0.1886** | 0.18893 |
| 非整数秒 peak | 0.3515 | **0.3515** | 0.35145 |
| 新生帧（t=1.2 类）peak | 0.3024 | **0.3318** | 0.35145 |
| 首帧 t=0.2 peak | 0.1637 | 0.1637 | 0.18893 |

回归抽查：vortex 9 帧 exact vs legacy **全指标逐位相同**（非循环/无边界 ⇒ 零影响）；
holy_buff 6 帧差异 ≤3.6%（该 preset 真值帧受机位差主导，不作判据，只证不出炸）。

### 残余（→ P1-8）

`u≈0.1` 区间：t=0.2 单粒子 `-13%`、各新生帧 `-5.6%`；逐帧 `size` 恒 7.192 而 Unity `startSize 9.34`。
`alpha` 已排除（`settleAgeState` 后实测 1.0）。下一嫌疑＝`sizeOL`（Unity `keys [[0,0,0],[1,1,1]]` +
`curveMultiplier 1`）是否被 `size3D=false` 旁路 —— 先拿 `.mat`/inspector 判据，**不动 alpha 链**。

### 门禁

`vue-tsc` exit 0 / `qa-trace` 1905 rows `diffs 0` / `vite build` ✓223 modules。

### 台账

- `ROADMAP.md`：口径日期 r76 / P1-4 ✅ / 新登记 P1-8 / §4 看板 23-2-0 / §5 指针 → P1-8 / §8.r76
- `HANDOFF.md`：口径日期 / §3 台账 / §10
- 本文件：新增 §14.42

### 回归（补测，r76 收尾）
`?seek=legacy` vs 产品路径，8 帧均匀时刻（0.625..5.0，1024²）：
`embers` 八帧七指标**逐项相同**（仅 bboxH 0.956/0.956、cover 0.0014 同级），
`simple_flames` 仅 `_02` bboxH 0.848→0.854、`_06` cover 0.7145→0.7146，
即非 holy 系 preset 的像素影响 ≈0；结合 vortex 9 帧逐位相同，判定 `exactSeek` 是
「只在整数秒/循环边界处改变结果」的收窄修复，非全局重标定。

## §14.43 r77 · P1-8 闭合：settle 后未重写实例 buffer；sizeOL 嫌疑撤销

### 判据
`?spriteSizeCal=1` 重抓 `holy_trail` idx17 solo 30 帧（同机位同 seed，times 与 Unity 共用）：
state A `peak 0.1889 / cover 0.0206 / bboxW 0.162 / bboxH 0.163`、state B
`0.3515 / 0.0271 / 0.187 / 0.186`，**与 Unity 真值逐帧全等**；默认（0.77）时几何精确等比 ×0.77。
⇒ 尺寸链无需改，`SPRITE_SIZE_CAL` 是外来系数（→ P2-7）。

### 根因
`settleAgeState()` 改的是 JS 侧 `particle.color/size`；实例属性由 `BaseSpriteBatch.update()`
在渲染前 `collectVisibleSystems()` 一次性写入 `instanceBuffer`。`seekQuarks` 结算后未通知 batch，
落点帧仍按「上一步年龄」的颜色出图：t=0.2 的 u=0.1 被画成 u=0.0833（alpha 0.848），
`0.1889×0.848 ≈ 0.160`，与实测 0.1637 吻合。

### 改动
- `src/core/engine.ts` `seekQuarks`：settle 之后对 `this.quarks.batches` 逐个 `update()`。
  只重建 buffer（实例数组 + `addUpdateRange` + `instanceCount`），不推进模拟、不二次发射；播放路径不动。

### sizeOL 嫌疑撤销
Unity 30 帧 `bboxW` 在 u=0.1→0.9 恒定（0.162/0.187）⇒ 运行时未套 sizeOL；我方式 `size` 恒 9.34 正确。

### A/B
| 帧 | 修前 peak | 修后 peak | Unity |
|---|---|---|---|
| t=0.2 | 0.1639 | **0.1889** | 0.1889 |
| t=1.2 / 2.2 / … | 0.3321 | **0.3515** | 0.3515 |
| t=0.4（对照） | 0.1889 | 0.1889 | 0.1889 |

回归（默认路径 8 帧）：`embers` maskMean −0.003~−0.010 / peak ±0.007；`simple_flames` meanLum +1%~2.4%；
`vortex` 同量级（基线网格不同，不逐帧比）。

### 门禁
`vue-tsc` exit 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。

## §14.44 第七十八轮（r78）· P2-7 层类抽样：0.77 无层类依据，收益来自掩盖 P2-8 层内超量

承接 §14.43（P1-8 闭合：settle 后补 batch 重写）。r77 收尾时 P2-7 的判据缺口是「只有 idx17 一层」，
本轮按层类各抽 2 个样本，把「同机位同 seed 的 Unity solo 帧 / Web solo 帧」三档对照固定下来。

### 14.44.1 工具：`qa-solo-grid.mjs` 支持机位覆盖

`solo` 抓帧此前只能沿用 preset 自带机位，silver / rpw 的真值机位（`1.6173,1.4719,5.3715 → -0.2055,0.3782,-0.4007`
与 `8.0247,4.8148,25.4115 → 0,0,0`）与 doc.camera 不同，无法逐层对齐。新增：

```
node tools/qa-solo-grid.mjs <url> <presetId> <outDir> <timesJson> [size] [soloIndex] \
     [--seed 1234] [--cam "x,y,z"] [--target "x,y,z"] [--fov 46]
```

实现：写 `S.doc.camera = {position,target,fov}` 后调 `engine.applyCamera(true)`（`engine.ts:1224` 自带
`controls.maxDistance` 按编写机位距离自适应，不会被 OrbitControls 钳回 60）。参数缺省时行为不变。

**自校验**：holy idx17 + `?spriteSizeCal=1` + 显式机位重抓 30 帧，与 `.qa-r76/idx17-cal1-settle` 的
七项指标**逐帧全等**（`0.1889/0.0206/0.162/0.162`、`0.3515/0.0271/0.187/0.186`）⇒ 覆盖链路无损。

### 14.44.2 四组层类抽样

| 层类 | 样本 | Unity | cal=1 | 0.77 |
|---|---|---|---|---|
| billboard | holy idx17 30 帧 | bbox 0.162 / 0.187 | **0.162 / 0.187** | 0.125 / 0.144 |
| billboard | silver idx10 20 有效帧 | 0.484×0.506，cover 0.172 | 0.398×0.418，0.105 | 0.307×0.322，0.062 |
| 翻页 TAS | rpw idx20 13 帧 | bboxW 0.434–0.474 | 0.389–0.428 | 0.345–0.382 |
| mesh | silver idx12 30 帧 | 0.076→0.475 抖动 | ≈0.24 恒定 | ≈0.185 |

- billboard / TAS 两类：`cal=1` 一律比 0.77 更接近 Unity（idx17 全等、idx10 0.82×、idx20 0.90–0.94×）。
- mesh 样本作废：Unity 的逐帧 bboxW 抖动（0.076→0.475）与我们恒定的 ≈0.24 是两套形状语义，
  属 P1-7 的 mesh trail 缺口，不能拿来判尺寸系数。

### 14.44.3 全幅反证

- holy 全幅 30 帧：Unity cover `0.0211–0.0277`；ours cal=1 `0.0934–0.2044`、0.77 `0.0568–0.1389`。
- rpw 全幅 25 帧：Unity `0.1617 / 0.1264 / 0.0951`；ours cal=1 `0.0876 / 0.0951 / 0.1067`、
  0.77 `0.0609 / 0.0696 / 0.0794` ⇒ **rpw 侧 cal=1 明确更好，0.77 把整体压到 Unity 的 0.4–0.6×**。

结论：0.77 不是「sprite 尺寸单位」，它在 holy 上"看起来有用"是因为顺带压小了层内超量。

### 14.44.4 超量定位（holy 逐层 solo，t=1.0，`?spriteSizeCal=1`，cam 与真值同）

| 层 | ours cover | ours bbox | peak | Unity 同层 |
|---|---|---|---|---|
| idx4 `FuzzAdd_Soft` | **0.0983** | **0.311×0.437** | 0.3493 | 0.0117–0.0145 / 0.115×0.134 / 0.3490 |
| idx18 `Smoke_loop_flipbook_thingy_alpha_soft` | 0.0389 | 0.271×0.276 | 0.9164 | 粒子级 24 粒 size 3.70 a 0.318 |
| idx17 | 0.0206 | 0.162×0.163 | 0.1889 | 完全一致 |
| 其余 16 层 | ≤0.0075 | — | — | — |

- idx4 的 doc：`render.mode=1(Stretch) / align=View / lengthScale=1 / velocityScale=0 / size3D=true / sizeY=20.34`；
  idx17 `mode=0 / size3D=false`；两者共用 `Default-Particle` 贴图与同量级 startSize，peak 也相同（0.3493 vs 0.3490）
  ⇒ 面积差只能落在「quad 尺寸」上，不是颜色/alpha 强度。
- 按 0.02255 单位/像素（cam 32.8277、target z=4.04、fov46、1024²）换算：Unity idx4 可见核≈5–6 世界单位、
  近方形；ours 屏高≈19.4 单位≈`sizeY`、屏宽≈13.8 ⇒ **长度轴疑似被当成 `sizeY` 且没有按 sizeOL 收缩**。
- `?legacySoftSize=1` 实测 bbox `0.212×0.538`（更窄更高，仍远离 0.115×0.134）⇒ 该回退路径排除。

### 14.44.5 决策

- 默认 `SPRITE_SIZE_CAL=0.77` **维持不动**：翻默认会让 holy 全幅 A/B 明显变差（违反"不允许变差"）。
- P2-7 标注「受 P2-8 阻塞」；idx4/idx18 层内超量登记为 **P2-8**（当前指针）。
- P2-8 闭合后回做 P2-7：预期 holy（超量消失后）与 rpw（本来就偏小）两侧同时支持 1.0。

### 14.44.6 产物与门禁

`.qa-p27/`：`holy-idx17-camcheck`（30）、`silver10|12-{cal1,default}`（各 30）、`rpw20-{cal1,default}`（各 13）、
`holy-full-{cal1,def}`（30）、`rpw-full-{cal1,def}`（25）、`layer-0..18`（t=1.0 单帧逐层）、
`layer4-legacySoft`、`m-*.txt` 指标、`cmp.py` 对照脚本、`times-*.json`。

门禁：`npx vue-tsc --noEmit` exit 0；`node tools/qa-trace.mjs` → `{"rows":1905,...,"diffs":0}`；`npx vite build` ✓223 modules。

## §14.45 第七十九轮（r79）· P2-8 根因链闭环：不是「quad 太大」，是「非零速度 × 20.34 长度轴」

### 14.45.1 真值 vs 我方（同机位 cam 9.0909,5.4545,32.8277 → 0,0,4.04 / fov46 / seed 1234 / 1024²）

| 指标 | Unity idx4 `FuzzAdd_Soft_00` | 我方 idx4（`?spriteSizeCal=1`） |
|---|---|---|
| bbox（px） | (396,408)–(514,546) = 118×138 | (0,565)–(322,1023) = 323×459（触底出画） |
| bboxW / bboxH | 0.116 / 0.136 | 0.315 / 0.448 |
| 亮度质心 | (451,475) ≈ 画面中心 | (111,754) 左下 |
| peak | 0.349 | 0.349 |

形态定性：Unity 是**居中紧凑小圆斑**，我方是**向右上渐隐的巨大斜楔**、底部出画。

**相机自校验**：页面内 `Vector3.project` 算得 (0,0,10.64)→**(414,567)**、(0,0,-1.01)→(564,483)、(0,0,0)→(555,488)。
Unity 质心 (451,475) 与 (414,567) 同区 ⇒ **相机、机位、发射器世界位都没错，错在 quad 几何**。

### 14.45.2 三条候选的裁决

1. **sizeOL（撤销）**：`docs/unity-ref/holy_trail_solo_grid_200/idx04` 8 帧中 `size` 恒 8（帧 00/03/07 字节相同、
   01/05 同、02/06 同 ⇒ 3 帧周期），bbox 只随亮度脉冲 0.115→0.128，u 从 0.1 到 0.9 不缩 ⇒ 该层 sizeOL 运行时也不生效，
   与 idx17 一致。
2. **`_AlphaOverride`（撤销）**：该层 `alphaOverride = null`、`texSlots._AlphaOverride = null`，没有遮罩；
   peak 两侧 0.3490 / 0.3493 一致 ⇒ alpha 链没问题，面积差只能来自几何。
3. **长度轴（坐实）**：`render.mode=1(Stretch) / align=View / velocityScale=0 / cameraVelocityScale=0 /
   lengthScale=1 / size3D=true / sizeY=20.34`。

### 14.45.3 根因字段：`velocityOL` 让速度 0.011 非零，Unity 渲染侧按 0 处理

- idx4 doc：`velocityOL.enabled=true`，`z` = `mode 0 / constant 0 / constantMax 0.11`，`speedModifier.max 0.1`；
  `speed / startSpeed` 全 0；`gravity 0`；`shape = Cone(r=1, l=5, angle=25)`；`simSpace 0`。
- Unity 粒子级 dump 的 `velocity.mean` 写 `[0,0,0]`，但 `posMin.z` 从 t=0.2 的 **10.6422** 漂到 t=1.0 的 **10.651**
  ⇒ 真实位移速度 **0.011/s**，dump 的这个字段没记到速度本身。
- 我方 `tools/qa-solo-grid.mjs` 新增逐帧 `vel` / `lenScale` 后实测：`count=1, size=8, vel=[0,0,0.011], lenScale=0,
  pos=[0,0,0.0088], color a=1` ⇒ 与 Unity 位移一致，口径已经对齐。
- 渲染链：`vlength = 0.011 > ZERO_SPEED_EPS(1e-4)` ⇒ **走真拉伸分支**；`longAxis = normalize(velocity) = +Z`，
  相机在 z=32.83、粒子在 z≈10.65 ⇒ 长轴**指向相机**；长度 `size.y × lengthScale = 20.34` ⇒ 从粒子位置朝相机堆
  20 单位、近端透视放大 ⇒ bbox 323×459、质心 (111,754)、下缘出画。
- 反向验证：`?legacyZeroSpeedStretch=1`（关 `ZERO_SPEED_STRETCH`、回旧 vendor 公式）该层像素**确实变化**
  （diff bbox (0,326)–(626,1024)、maxdiff 85）⇒ 这条拉伸分支就是该层可见像素的来源。

### 14.45.4 本轮改动（默认关闭，零回归）

- `src/vendor/quarks/three/shaders/stretched_bb_particle_vert.glsl.ts`：两处零速分支加
  `#ifdef ZERO_SPEED_QUAD` → `mvPosition.xy += position.xy * size.x;`（零速时画居中方形 quad）。
- `src/vendor/quarks/three/SpriteBatch.ts`：`ZERO_SPEED_STRETCH` 注入处后追加，仅当 URL 含 `?zeroSpeedQuad=1`
  才注入 `ZERO_SPEED_QUAD`。
- `tools/qa-solo-grid.mjs`：粒子快照新增 `vel` / `lenScale`（`velocity.w`）两个字段，供后续判速口径。
- **不设默认**：该层速度 0.011 **不触发**零速分支，所以实验分支对它无效（实测仍 0.315×0.448）；
  Unity 方形 quad 的真实边长缺判据（按 idx17 亮核占比 f≈0.52 反推 ≈4.6×5.4，与 `startSize.x=8` 差 0.6 倍不自洽），
  按 §9.3 不猜系数。
- **零回归面**：默认（不带参）同机位同刻两帧 `ImageChops.difference → None`、extrema `(0,0)`；
  带 `?zeroSpeedQuad=1` 时 `probe-qbatch` 确认 5 个 Stretch 批次的 `defines` 均出现 `ZERO_SPEED_QUAD`。

### 14.45.5 顺带查清：原生 `particles.ts` 与 quarks 双路径并存（→ 缺口 40）

`rt` 结构为 `{id, kind:'particles', group, picker, particle, qs, opacity, qsHidden, qsNoDraw, ...}`，
`rt.group` 下**同时**挂着 221 顶点 `MeshBasicMaterial`（trail 类）与 **4 顶点 `ShaderMaterial`**（属性
`iPos/iVel/iColor/iSize/iRot/iStretch/iSeed/iProg/iTile`、uniform `uAlign/uFlat/uLocal/uVertical/uAspect/uTime/uAxis`）
⇒ 后者是 `src/core/particles.ts` 的自研实例化渲染器。

- 受控实验（`.qa-p28/cap-ab.mjs`，同刻同机位）：`both` 与 `nonative`（隐藏原生 mesh）**像素完全相同**
  （cover 1.6286 一致到 4 位）⇒ 原生不贡献像素。
- 但原生实例数据是坏的：idx4 / idx17 的 `iPos[0..2]` 均为 **NaN**，`iSize` 系统性 ×0.7303
  （idx4 `5.8424 = 8×0.7303`、idx17 `6.821 = 9.34×0.7303`）。idx17 像素与 Unity 全等 ⇒ 那 0.7303 是死路径里的量，
  属红鲱鱼；本轮曾据此误判「改了错的 shader」并回滚过一次。
- `?legacyZeroSpeedStretch` 之外的注意点：`e.quarks.deleteSystem(rt.qs)` / `rt.qs=undefined` 会触发每帧重建，
  用它做「摘系统」对照实验无效。

### 14.45.6 下一步

1. **Unity 量 quad 剪影**：`BatchRenderVFX.cs:389` 已有 `-vfxMatProp`，把 idx4 主贴图换成纯白 1×1 渲一帧，
   白色区域即 Unity quad 的真实屏幕尺寸 ⇒ 决定 `ZERO_SPEED_QUAD` 的 `size.x` 是否要乘**语义化**倍率。
2. **判 Unity Stretch 的判速来源**：dump `velocity=0` 而位移 0.011，二者矛盾；若 Unity 渲染侧只认 `startSpeed`/
   `velocityModule`，则修法落「Stretch 判速改用渲染速度而非积分速度」，比改 quad 更贴语义。
3. **缺口 40**（原生路径 NaN / ×0.7303）单独清掉，避免继续污染归因。

### 14.45.7 产物与门禁

`.qa-p28/`：`ab-both|noqs|nonative|legacyzss|default-r79|quad.png`、`new4/`（8 帧 + `web-particles.json`）、`v4/`（256² 快照）、
`inst4.log` / `inst17.log`（实例属性探针）、`qb4.log` / `qb4b.log`（批次 defines 探针）、
`probe-pos.mjs` / `probe-inst.mjs` / `probe-qbatch.mjs` / `cap-ab.mjs`（四个一次性探针）、`times1.json` / `times8.json`。

门禁：`npx vue-tsc --noEmit` exit 0；`node tools/qa-trace.mjs` → `{"rows":1905,"counts":{"一致":1779,"派生":104,"无出处":22},"diffs":0}`；
默认渲染与改动前逐像素相同（diff bbox None、extrema (0,0)）。

## §14.46 · r80：P2-8 主项闭合 —— Stretch 判速只认发射初速

### 14.46.1 判据来源：`QuadProbe.BakeMesh`

`Assets/Editor/QuadProbe.cs` 不走渲染，直接对每个 `ParticleSystemRenderer` 的可见粒子调
`BakeMesh(mesh, cam, true)`，读出 Unity 真正绘制的贴片四角与边长。启动方式与 `VFXBatchRenderer` 同构：

```
Tuanjie.exe -batchmode -quit -projectPath D:\unity-editor\projects\VFXRef ^
  -executeMethod QuadProbe.Run -vfxOnly Holy_Trail -vfxSoloIndex "4,17" ^
  -vfxTime "0.2,1.0,1.6" -vfxCam "9.0909,5.4545,32.8277" -vfxTarget "0,0,4.04" -vfxFov 46 ^
  -logFile .qa-p28\quad-idx4.log
```

真值（`[QUAD]` 行）：

| 层 | mode | size3D | startXY | verts | quadEdge | p0 | vel | 四角（相对粒子） |
|---|---|---|---|---|---|---|---|---|
| idx4 | Stretch | True | (8, 20.34) | 4 | **(20.342, 8)** | (0,0,10.64) | (0,0,0) | c0(2.06,−3.43,−13.49) c1(2.06,−3.43,−33.83) c2(−2.06,3.43,−33.83) c3(−2.06,3.43,−13.49) |
| idx17 | Billboard | False | (9.34, 1) | 4 | (9.34, 9.34) | — | — | — |

`align=View`、`euler=(0,0,0)`、`lossy=(1,1,1)`、`normal=(0.857,0.514,0)`，t=0.2/1.0/1.6 四角**完全不变**。

### 14.46.2 推论

1. Unity 的 quad 长度 = `sizeY × lengthScale = 20.342`、宽度 = `sizeX = 8` ⇒ **与我方尺寸语义一致**。
   r78/r79 的「Unity 画得更小 / 画成方形」两条假设作废，r79 的 `?zeroSpeedQuad` 分支已删。
2. Unity 的 quad 长轴是**世界 −Z（远离相机）**，整片落在粒子后方（世界 z −2.85…−23.19，相机 z 32.83）。
   20.34 的长度堆在远侧 ⇒ 透视上缩小，可见核心仍在画面中心。
3. 我方速度 0.011（`velocityOL` z: constant 0 / max 0.11）→ `vlength > 1e-4` → 长轴 `normalize(0,0,0.011)=+Z`
   （**朝相机**）→ 20.34 怼向近裁面 → 近端放大成出画斜楔。差别纯粹是**方向**，不是长度。
4. 反证实验：`ZERO_SPEED_EPS` 临时改 1.0 强制零速分支 ⇒ cover 0.0147 / bbox 0.131×0.146 / peak 0.3490，
   直接落进 Unity 区间（0.0117–0.0145 / 0.115–0.128×0.134–0.148 / 0.3490）。

### 14.46.3 语义结论与实现

**Unity 的 StretchedBillBoard 只按发射初速（startSpeed）判「是否零速」，不消费 VelocityOverLifetime 叠加后的速度。**
（`vel=(0,0,0)` 而位移非零，正是这一点的直接证据。）

字段链（每层都要 copy，漏一层就静默失效）：

`quarksBridge.ts`（`startSpeed` 全 0 且 `renderMode===StretchedBillBoard` ⇒ `stretchZeroSpeed:true`）
→ `ParticleSystem.ts`（`ParticleSystemParameters` 字段 + `rendererSettings.stretchZeroSpeed`）
→ `VFXBatch.ts`（`StoredBatchSettings` 字段 + 构造函数 copy —— **本轮第一个 bug 就出在这里**）
→ `BaseBatchedRenderer.ts`（`VFXBatchSettings` 字段 + `equals()` 比较，口径不同的系统禁止并批）
→ `SpriteBatch.ts`（`uniforms['uStretchZeroSpeed']`，`?legacyStretchVelocity=1` 强制 0）
→ `stretched_bb_particle_vert.glsl.ts`（`if (uStretchZeroSpeed > 0.5 || vlength < ZERO_SPEED_EPS)`，两处分支）

### 14.46.4 A/B 数据

统一 `?spriteSizeCal=1`、seed 1234、1024²、cam 9.0909,5.4545,32.8277 → 0,0,4.04 / fov46。

| 场景 | 指标 | legacy | default | Unity |
|---|---|---|---|---|
| holy idx4 t=0.2 | cover / bbox | 0.0655 / — | **0.0080 / 0.096×0.108** | — |
| holy idx4 t=0.8 | cover / bbox / peak | 0.1006 / 0.314×0.445 / 0.3493 | **0.0147 / 0.131×0.146 / 0.3490** | 0.0117–0.0145 / 0.115–0.128×0.134–0.148 / 0.3490 |
| holy idx4 t=1.6 | cover / bbox / peak | 0.1190 / — / — | **0.0190 / 0.148×0.166 / 0.6453** | peak 0.5965 |
| holy 全幅 t=0.2/0.8/1.6 | cover | 0.0568 / 0.1047 / 0.1388 | **0.0176 / 0.0317 / 0.0511** | 0.0211–0.0277 |
| holy 全幅 | bboxW | 0.571 / 0.666 / 0.720 | **0.147 / 0.221 / 0.330** | — |
| rpw idx19 t=1.875 | cover / bboxW / bboxH / peak | 0.0630 / 0.486 / 0.191 / 0.8601 | **0.0519 / 0.580 / 0.148 / 0.9462** | 0.0553 / 0.514 / — / — |
| rpw idx21 t=1.875 | 全部 | 0.0243 / 0.465 / 0.152 / 0.2840 | 同左（逐位相同） | — |
| vortex / silver_shootingstar / blood_cross_explosions（t=0.8, 2.0） | 七项指标 | — | **与 legacy 逐项完全相同** | — |

### 14.46.5 未闭合

- **idx18 flipbook smoke**：cal=1 下 cover `0.0165 / 0.0446 / 0.0568`，与全幅同刻几乎相等 ⇒
  修掉 idx4 后它成了唯一的层内超量源。该层是 Billboard，不吃本轮修复。
- **holy 全幅 t≥0.8 仍略高**（0.0317 / 0.0511 vs 0.0211–0.0277），量级已同阶；剩余量与 idx18 高度相关。
- P2-7（0.77）翻默认的前置已满足，但**本轮刻意不动默认值**，留给独立一轮做全预设 A/B，避免收益混合。

## §14.47 · r81：idx18 flipbook smoke 首个 solo 真值，几何/发射端全部排除

### 14.47.1 真值补齐

idx18 此前**没有任何 cam46 solo 帧**（cam46 byIndex 只有 idx04/05/07/17）。补渲：

```
Tuanjie.exe -batchmode -quit -projectPath D:\unity-editor\projects\VFXRef ^
  -executeMethod VFXBatchRenderer.RenderAll -vfxOnly Holy_Trail -vfxSoloIndex 18 ^
  -vfxFrames 30 -vfxRes 1024 -vfxCam "9.0909,5.4545,32.8277" -vfxTarget "0,0,4.04" -vfxFov 46 ^
  -vfxOut docs\unity-ref\holy_trail_solo_cam46\byIndex\idx18_Smoke_flipbook
```

30 帧（holy_trail_00..29.png，0.2–6.0s，1024²），`qa-perframe` 结果：

| 指标 | 范围 | 备注 |
|---|---|---|
| cover | 0.0211–0.0277 | 极稳，均值 0.025 |
| bboxW / bboxH | 0.162–0.194 / 0.167–0.193 | 第 5 帧起锁 0.187/0.189 |
| meanLum | 0.0245–0.0290 | 30 帧脉动 |
| bright60 | 0.0053–0.0102 | |
| **peak** | **1.0000 全帧** | 中心恒定饱和 |
| maskMean | 0.209–0.338 | |

### 14.47.2 我方同刻（`?spriteSizeCal=1`、seed 1234、1024²）

| t | cover | bboxW×bboxH | peak | meanLum |
|---|---|---|---|---|
| 0.2 | 0.0165 | 0.153×0.202 | 0.6099 | 0.0250 |
| 0.8 | 0.0446 | 0.285×0.339 | 0.9396 | 0.0350 |
| 1.6 | 0.0568 | 0.338×0.434 | 0.8706 | 0.0372 |

### 14.47.3 排除项（本轮实证）

1. **粒子数**：Unity 4/19/25（t=0.2/0.8/1.6），我方 13/20/26 —— 稳态一致，t=0.2 的 13 是探针从既有状态推进的产物。
2. **尺寸**：Unity `curSize` 2.922/3.985/4.675、`quadEdge` 3.576/4.491/6.306；我方 size 均值 3.48/4.14/4.12、
   范围 2.39–6.81 ⇒ 同量级、同分布形态（`random(4,7) × sizeOL(0.58→1)`）。
3. **位置扩散（H1）**：探针读我方 `qs.particles[i].position`，13/20/26 粒的 x/y/z **span 全为 0**；
   Unity 侧 `boundsSize/size` = 1.65/1.52/1.74 基本恒定 ⇒ 两边都是点发射、粒子共位，
   `cone radius 1 / length 5` 都不参与落位（`emitterShape={type:'point'}`，与 `modules.shape=false` 一致）。
4. **cone thickness 映射**：vendor `ConeEmitter.initialize` 的 `lerp(1 - thickness, 1, rnd)` 在 `thickness=1` 时为
   均匀实心盘，与 Unity `radiusThickness=1`（填满体积）同义，`quarksBridge.ts:676-678` 直传正确。

### 14.47.4 结论与下一步

`bbox 0.187 → 0.338`、`cover 0.025 → 0.057` 这 1.8×/2.3× **不是几何差，而是亮度分布差**：
Unity 中心 20+ 张 quad 叠加后**饱和到 1.0**，只有亮核被阈到 bbox；我方叠出来是**均匀灰雾**（peak 0.61–0.94），
暗部被一并计入。

唯一剩余方向：alpha 合成把「叠加强度」拍平。

1. `_AlphaOverride`（该层 `c_AlphaOverrideChannel=(1,0,0,0)`，贴图 `Smoke_loop_thingy_alpha2025-05-30`）
   的采样通道与乘法位置：是 `alpha *= ov` 还是 `alpha = ov`；
2. `_USESOFTALPHA` 的 depth fade 对**共面**粒子是否整体压暗（`softNearFade 0 / softFarFade 0.297`）；
3. 前两条排除后再查 `_MainTextureChannel=(1,1,1,0)` / `_MainAlphaChannel=(1,1,1,1)` 在
   `RainbowMirrorNoise_HighRes` 上的实际取值。

**禁止**用全局 alpha/brightness 系数兜（§9.3）。

---

## §14.48 r82 · idx18：VertexOffset 语义修正 + 逐粒子真值闭合「bbox > quad」

### 14.48.1 先证伪 r81 的 alpha 掩码假设

`VFXBatch.systems` 是 `Set`，层归属不能靠 `uAlphaMap` 尺寸猜（4096 有 4 张图共用）。改为
`Array.from(b.systems).some(s => s.__docName === o.name)` 后 dump 出 idx18 自己的批次：
defines 含 `UBERFX_ALPHAOV / ALPHAMAP / DISTORT / DISSOLVE / DETAIL / VO`，
uniform `uDisolveCh=[1,0,0,0]`、`uAlphaOv=[1,0,0,0]`、`uChannel=[1,1,1,0]`、`uAlphaCh=[1,1,1,1]`、
`softParams=[0,3.367]`、`uDistortMask=[1,0,0,0]`、`uDetailMul/Add=0`。

doc 真值（`holy_trail.json` systems[18].mats[0]）：`c_DetailDisolveChannel=[1,0,0,0]`（**不是旧记录的全 0**）、
`c_MainTextureChannel=[1,1,1,0]`、`c_MainAlphaChannel=[1,1,1,1]`、`c_AlphaOverrideChannel=[1,0,0,0]`、
`f_SrcBlend=5 / f_DstBlend=10`、`f_SoftFadeFactor=0.297`、`f_DistortionIntensity=0.03`；
纹理槽 `_MainTex=RainbowMirrorNoise_HighRes(1024², st 5,5)`、`_AlphaOverride=Smoke_loop_thingy_alpha2025-05-30(4096², st 1,1)`、
`_DetailNoise=Tx_Noise_12(st 5,5, pan 0.04)`。两边掩码**一致**，r81 那条假设作废。

> 踩坑：`b.material` 是 clone，three 的 `Material.copy` 会把 `userData` JSON 化、纹理变 `{}`；
> 读 uberfx 必须走 `pick.settings.material.userData.uberfx`。

### 14.48.2 受控 A/B（`?spriteSizeCal=1`、seed 1234、1024²、idx18 solo、t=0.2/0.8/1.6）

| 变体 | cover | bboxW×H | 结论 |
|---|---|---|---|
| base | 0.0165 / 0.0446 / 0.0568 | 0.153×0.202 / 0.285×0.339 / 0.338×0.434 | 复现 r81 |
| `?dbgNoDissolve=1` | 0.0177 / 0.0547 / 0.0854 | 更大 | 侵蚀项真在削减 |
| `?noAlphaOv=1` | 0.0372 / 0.0930 / 0.1280 | 显著更大 | AO 是主要收缩源 |
| `?dbgAlpha=1` | — | — | 每片一格 tile、puff 占 quad ≈2/3 ⇒ tile 裁切正常 |
| `?legacyVertexOffset=1` | 0.0059 / 0.0117 / 0.0129 | 0.089×0.099 / 0.134×0.130 / 0.135×0.146 | 关 VO 后 bbox 1.5×→0.7× |

Unity `-vfxNoColOL 1` 重渲：cover 0.0267/0.0267/0.0325、bbox 0.183–0.203、peak 恒 1.0 ⇒ COL 对该层影响很小。

### 14.48.3 真因与修复

`docs/uberfxsg.hlsl` L734–782：`scale = IN.uv1.z`（Custom2.z）→ `pick = ChannelPickerClamped(DetailNoise, mask)`
→ `offset = scale.xxx * pick.rgb` → `position += offset * IN.ObjectSpaceNormal`。billboard 四边面 normal=(0,0,1)，
逐分量相乘只剩 z ⇒ 位移 = `scale × pick.z`，**沿法线（深度）**，不改屏幕足迹。

我方原实现 `alignedPosition += voAmt * size.xy` 是自造语义（幅度最高一个整片），把 idx18 拉成 2.2× 环状雾块。

修复（commit `b96a1a8`）：
`particle_vert.glsl.ts` 加 `uVertexOffsetZ`，`voPick = texture2D(uDetailMap, voUv) * uVertexOffsetCh;`
`voDepth = uVertexOffsetZ * voPick.z;`，`mvPosition` 组装后 `#ifdef UBERFX_VO mvPosition.z += voDepth; #endif`；
`uberfxMaterial.ts` 在 `hasVertexOffset` 内补 `uniforms['uVertexOffsetZ'] = new Uniform(Number(uf.vertexOffsetZ) || 0)`。
导出端无 Custom2 流 ⇒ `scale=0`，本预设掩码只含 R ⇒ `pick.z=0`，双重为 0，与 Unity 一致惰性。

### 14.48.4 逐粒子真值（`QuadProbe.cs` 新增 `[PARTS]`）

| t | n | size 范围 | 世界坐标 | rotation |
|---|---|---|---|---|
| 0.2 | 4 | 2.805–3.576 | 全部 (0,0,−1.01) | 42.9–276.8° |
| 0.8 | 19 | 2.631–4.491 | 全部 (0,0,−1.01) | 3.1–334.0° |
| 1.6 | 25 | 2.414–6.306 | 全部 (0,0,−1.01) | 4.5–352.7° |

`quadEdge` 恒等于最大 size ⇒ **size 就是 quad 边长**；粒子完全重合、无位置扩散。
旋转正方形 AABB = 边长×(|cos|+|sin|) ≤ 1.41×：`4.491×1.414 = 6.35` 世界 ÷ 34.0 px/世界 ≈ **0.187**
= Unity 真值 bboxW ⇒ 「bbox 比单张 quad 大 1.5×」是 rotationOverLifetime 的 AABB，不是散开、也不是 bounds pad。
30 帧 cover 只在 0.0211–0.0277 以 5 帧周期脉动、粒子 4→25 只抬亮度不抬面积（同点重合 ⇒ 面积早饱和）。

### 14.48.5 残余与下一步

| 指标 | Unity | r82 后 | 比 |
|---|---|---|---|
| cover | 0.0211 / 0.0277 / 0.0325 | 0.0059 / 0.0117 / 0.0129 | 0.28 / 0.42 / 0.40 |
| bboxW | 0.165 / 0.187 / 0.202 | 0.089 / 0.134 / 0.135 | 0.54 / 0.72 / 0.67 |
| peak | 1.0 | 0.8588 / 0.9807 / 0.9894 | 略低 |
| 质心 x（t=0.8） | 0.4486 | 0.5491 | +0.10 帧宽（≈3 世界单位） |
| 能量和 | 582306 | 478438 | 0.82 |

粒子级 t=0.8：我方 size 3.414–5.458（均 4.15）vs Unity 2.631–4.491（均 3.37）⇒ **我方 quad 大 1.23×**，
但可见轮廓只占 quad 0.77（Unity 基本顶到 quad 边）⇒ 面积差在「alpha 在 quad 内的填充率」，不是尺寸。

下一步三条：① dump 我方 `vUv` 的 tileTransform 与 Unity TAS `frameOverTime` 对表，解释质心 +0.10 偏移；
② 查 alpha 填充率（`?legacyAlphaUv=1` 已试：cover 0.0102/0.0259/0.0300 更接近，但形态变成 5×5 花瓣阵列
⇒ **按形态否决**，不得据此推进产品路径）；③ 热核饱和（Unity 中心硬饱和 255，我方 247 且整片灰白）。

### 14.48.6 门禁 / 回归

- `npx vue-tsc --noEmit` → exit 0
- `node tools/qa-trace.mjs` → rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0
- `npx vite build` → ✓ built in 44.24s（`index-BQr_G0ig.js` 1508.12 kB）
- `silver_shootingstar`、`blood_cross_explosions`（t=0.5/1.5，1024²，seed 1234）default vs
  `?legacyVertexOffset=1` → **meanAbsDiff 0.000000 / maxByte 0**（逐字节相同）
---

## §14.49 r83 · P2-7 关闭：`SPRITE_SIZE_CAL` 0.77 → 1.0（2026-12-05）

### 14.49.1 决策依据

`SPRITE_SIZE_CAL` 是 r57/P2-1 引入、r68 默认化的**全库拟合系数**（对所有粒子系统 startSize 三轴乘 0.77）。
r78 的层类抽样已证：billboard（holy idx17 在 1.0 下七项指标全等真值）、翻页 TAS（rpw idx20 bboxW 0.90–0.94×）、
mesh（受 P1-7 干扰不可用）**没有任何一类支持 0.77**。它在全幅上"看起来有用"的唯一机制，是把
idx4（velocityOL 假拉伸，r80 修）和 idx18（VertexOffset 语义错，r82 修）的层内超量一起缩掉。
两处语义修复落地后，系数失去存在理由 ⇒ 翻默认，`?spriteSizeCal=<f>` 保留为回退。

### 14.49.2 抽样口径（可复现）

```
node tools/qa-solo-grid.mjs "http://127.0.0.1:5273/?spriteSizeCal=1"    <preset> .qa-p28/p27-<preset>-1    .qa-p28/times3.json 1024 --seed 1234 --cam "9.0909,5.4545,32.8277" --target "0,0,4.04" --fov 46
node tools/qa-solo-grid.mjs "http://127.0.0.1:5273/?spriteSizeCal=0.77" <preset> .qa-p28/p27-<preset>-0.77 .qa-p28/times3.json 1024 --seed 1234 --cam "9.0909,5.4545,32.8277" --target "0,0,4.04" --fov 46
```

不传 soloIndex = 全幅（所有层叠加），`times3.json` = `{"times":[0.2,0.8,1.6]}`。
预设：`holy_trail`、`rock_pulsing_wall`、`silver_shootingstar`、`blood_cross_explosions`；
Unity 对表 `docs/unity-ref/{preset}_cam46/` 同序帧。度量 `python tools/qa-perframe.py <dir>`。

### 14.49.3 holy_trail（Unity / cal=1.0 / cal=0.77，t=0.2/0.8/1.6）

| 指标 | Unity | cal=1.0 | cal=0.77 |
|---|---|---|---|
| cover | 0.0218 / 0.0276 / 0.0274 | 0.0224 / 0.0245 / 0.0305 | 0.0152 / 0.0180 / 0.0224 |
| bboxW | 0.165 / 0.188 / 0.187 | 0.169 / 0.177 / 0.200 | 0.147 / 0.163 / 0.181 |
| bboxH | 0.171 / 0.189 / 0.189 | 0.168 / 0.182 / 0.196 | 0.135 / 0.152 / 0.165 |
| bright60 | 0.0071 / 0.0096 / 0.0098 | 0.0048 / 0.0100 / 0.0122 | 0.0028 / 0.0065 / 0.0089 |
| peak | 1.0000 ×3 | 0.8708 / 0.9807 / 0.9886 | 0.8708 / 0.9771 / 0.9886 |

cover 相对真值误差：cal=1.0 为 +2.8% / −11.2% / +11.3%；cal=0.77 为 −30.3% / −34.8% / −18.2%。

### 14.49.4 rock_pulsing_wall（翻页 TAS 为主）

| 指标 | Unity | cal=1.0 | cal=0.77 |
|---|---|---|---|
| cover | 0.0953 / 0.0787 / 0.0824 | 0.0525 / 0.0565 / 0.0463 | 0.0371 / 0.0392 / 0.0322 |
| bboxW | 0.595 / 0.507 / 0.543 | 0.653 / 0.486 / 0.472 | 0.619 / 0.452 / 0.447 |
| bright60 | 0.0458 / 0.0250 / 0.0284 | 0.0152 / 0.0070 / 0.0048 | 0.0109 / 0.0048 / 0.0030 |

两侧都偏小（该预设的既有缺口，与系数无关），但 1.0 的 cover 是 0.77 的 1.41–1.44×，方向正确。

### 14.49.5 两个不作判据的层（如实登记）

- `silver_shootingstar`：我方 cover 0.0020 / 0.0020 / 0.0024（1.0）vs 0.0012 / 0.0013 / 0.0015（0.77），
  Unity 0.0002 / 0.0694 / 0.0681 —— 我方与真值差两个量级（P1-5/P1-7 未闭合），只记录 1.0 略高。
- `blood_cross_explosions`：我方 0.0620 / 0.0793 / 0.1154（1.0）vs 0.0452 / 0.0631 / 0.0692（0.77），
  Unity 0.0036 / 0.0040 / 0.0094 —— **两边都 12× 以上超量**，既不支持 0.77 也不支持 1.0。
  按 §9.3 不拿它当"变差"的证据，但**明确写进台账**，避免下一轮误以为是本轮引入。

### 14.49.6 代码改动与等价性验证

`src/core/quarksBridge.ts`

```
- const SPRITE_SIZE_CAL = (() => { ... return 0.77 ... const v = m ? Number(m[1]) : 0.77 ... v : 0.77 })()
+ const SPRITE_SIZE_CAL = (() => { ... return 1    ... const v = m ? Number(m[1]) : 1    ... v : 1    })()
```

注释同步改写：说明 0.77 是掩蔽系数、偏差来源已在语义层单独定位、`?spriteSizeCal=0.77` 为回退。
全库 grep `spriteSizeCal` 仅此一处（`quarksBridge.ts:260`），无第二处残留。

等价性：不传 query 重抓 holy 三帧，与 `?spriteSizeCal=1` 三帧 **maxByte=0 / diff bbox=None**（逐字节相同）。

### 14.49.7 idx18 质心偏置的排除性结论

- `tile_pars_vertex.glsl.ts::makeTileTransform()`：`col = mod(i, tc.x)`、`row = tc.y - floor(i/tc.x) - 1`、
  无 U 翻转、无半格偏移，与 Unity `textureSheetAnimation`（Grid / WholeSheet / Lifetime / fps 30 / 5×5 /
  rowMode Random / curveMultiplier 0.9999）的映射语义一致 ⇒ **不是尺寸错**。
- 图集内容实测：25 格各缩到 256² 叠加后质心 (0.482, 0.517)，偏移 −0.018/+0.017 格 ≪ 观测 ±0.05 帧宽。
- 观测：Unity 质心 x −0.051、我方 +0.049，y 同为 −0.029 ⇒ **水平镜像对称**，且粒子位置三方全重合。
  候选解释收窄为「列翻转方向」或「两边 startRotation RNG 不同导致的聚合偏置」，留待下一轮用单粒子定格验证。
- `?legacyTileAtlas=1` 对质心无影响（0.5499 vs 0.5491）⇒ 该开关与质心无关。

### 14.49.8 门禁与提交

- `npx vue-tsc --noEmit` → exit 0
- `node tools/qa-trace.mjs` → rows 1905 / 一致 1779 / 派生 104 / 无出处 22 / diffs 0
- `npx vite build` → ✓ built in 52.03s
- 提交：`f8ce7c8`（代码）；台账 `docs/ROADMAP.md §8.r83`、`docs/HANDOFF.md §10`、本节。
- 看板：**25 ✅ / 3 🟡**（P1-5、P1-7、P2-8 尾）。指针：**idx18 第三轮 · alpha 逐像素强度**。
### 14.49.9 追加：30 帧全时间轴验收（holy_trail）

`times30.json` = `{"times":[0.2,0.4,…,6.0]}`，1024²，seed 1234，cam46，全幅不 solo；
对表 `docs/unity-ref/holy_trail_grid200/`（30 帧，200ms 网格）：

| 指标（30 帧均值） | Unity | 我方（1.0） | 比 |
|---|---|---|---|
| cover | 0.0257 | 0.0281 | 1.094（逐帧 1.062–1.132） |
| bboxW | 0.1814 | 0.1920 | 1.059 |
| bright60 | 0.0088 | 0.0110 | 1.248 |

对比旧系数时代（r80 记录：holy 全幅 0.0176 / 0.0317 / 0.0511，逐帧比 0.83 → 1.15 → 1.86）：
翻默认后误差**不再随时间单调恶化**，整条时间轴稳定 +9%，说明 0.77 当初压掉的正是 idx4 随寿命增长的
拉伸超量。剩余 +9% cover / +25% bright60 归 alpha 强度层（idx18 线），与本轮无关。
产物：`.qa-p28/p27-holy30/`、`.qa-p28/u30.txt`、`.qa-p28/o30.txt`。

---

## §14.50 r84 · idx18 第三轮：证伪 mip 假设，缺口收敛到 `uv0.w`（2026-12-05）

### 14.50.1 径向剖面（idx18 solo，t=0.8，各自亮度质心为原点，`max(rgb)` 10px 环均值）

| r(px) | 5 | 15 | 25 | 35 | 45 | 55 | 65 | 75 | 85 | 95 | 105 | 115 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Unity | 255 | 255 | 255 | 246 | 143 | 80 | 48 | 30 | 20 | 14 | 11 | 9 |
| 我方 | 255 | 255 | 252 | 231 | 162 | 62 | 16 | 9 | 8 | 8 | 8 | 8 |

蓝占比 Unity 0.33→0.59（外圈转蓝），我方 0.36→0.44。⇒ 核心更宽 + **柔尾缺失**；`maskMean` 0.58 vs 0.28。

### 14.50.2 假设：Unity 有 mip 与 2048 上限，我方没有 → 实测证伪

`.meta`：`enableMipMap: 1` / `filterMode: 1` / `aniso: 1` / `maxTextureSize: 2048`（源 4096²）。
实现（`textures.ts`：`generateMipmaps=true` + `LinearMipmapLinearFilter`，解码后按 2048 等比降采样，
`?legacyNoMips=1` 回退）后 A/B：

| | cover (0.2/0.8/1.6) | bboxW | peak |
|---|---|---|---|
| mip 开 | 0.0059 / 0.0120 / 0.0132 | 0.087 / 0.128 / 0.142 | 0.8638 / 0.9760 / 0.9894 |
| mip 关 | 0.0059 / 0.0117 / 0.0129 | 0.089 / 0.134 / 0.135 | 0.8588 / 0.9807 / 0.9894 |

≤0.0004 → **回退**（全库贴图管线级改动、无收益不采纳）。语义差异登记为**缺口 41**。

### 14.50.3 侵蚀公式核对（HLSL L993-1024 vs `tile_fragment.glsl.ts`）

```
t  = uv0.w - 1
e0 = range.x + (range.y - range.x) * t      // Remap((0,1) → range)
e1 = e0 - range.x                            // range.x=-0.25 ⇒ +0.25
s  = saturate(smoothstep(e0, e1, channelPicked(_DetailNoise)))
f  = _DISABLEEROSION ? 1 : s
```

我方 `dT / dE0 / dE1 / smoothstep` 逐项一致，**公式无语义错**。

### 14.50.4 反转：旧「反向误差」读数不可复现（撤回）

重测 `?dbgNoDissolve=1`（同机同相）：**0.0061 / 0.0126 / 0.0159**，与 `?erosionW=0` 逐帧一致；
上一稿记录的 0.0177 / 0.0547 / 0.0854 复现不出来 ⇒ 撤销「侵蚀开 0.4×、关 2.6×」的推断。

新增诊断旋钮 `?erosionW=<f>`（默认 `-1`＝按 Custom1.y；`>=0` 把侵蚀输入 uv0.w 钉成常量）
把侵蚀强度扫成一条曲线（idx18 solo）：

| erosionW | 0.2 / 0.8 / 1.6 | 语义 |
|---|---|---|
| 0 | 0.0061 / 0.0126 / 0.0159 | 窗口全开＝不侵蚀 |
| 1.0 | 0.0061 / 0.0126 / 0.0159 | t=0，仍不侵蚀 |
| 1.3 | 0.0060 / 0.0123 / 0.0157 | 轻侵蚀 |
| 1.6 | 0.0029 / 0.0035 / 0.0069 | 重侵蚀（腰斩） |
| 默认 | 0.0059 / 0.0120 / 0.0132 | Custom1.y 1.32–1.56 |
| Unity | 0.0211 / 0.0277 / 0.0325 | — |

⇒ 侵蚀从「关」到「默认」只动 3–5%。**侵蚀是 ≤5% 小项。**

### 14.50.5 Unity 侧真值（`QuadProbe.cs` 扩展）

API 修正：2022.3.62t18 没有 `ParticleSystemRenderer.GetVertexStreamCustom`（CS1061），
改用 `ps.GetCustomParticleData(list, ParticleSystemCustomData.Custom1)`；`Mesh.GetUVs` 也是
`void GetUVs(int, List<Vector2>)` 而非返回值。t=0.8 idx18 n=19：

```
c0=(8.03,1.5258) c1=(8.03,1.4799) c2=(8.03,1.4401) c3=(8.03,1.4061)
c4=(8.03,1.3775) c5=(8.03,1.3538) c6=(8.03,1.3348) c7=(8.03,1.3201)
[CUSTOM2] c0=(0,0,0,0)   [TEXCOORD] ch0=(0.4,1) ch1=(0,0) ch2=none
```

`[MATPROP]`（材质实读，节选本质项）：

| 属性 | 值 |
|---|---|
| `_Disolve_Fade_Range` | `(-0.25, 1)` |
| `_DISABLEEROSION` | `0`（keyword 未启用） |
| `_AlphaOverrideChannel` | `(1,0,0,0)` |
| `_DetailDisolveChannel` | `(1,0,0,0)` |
| `_MainTex` | `RainbowMirrorNoise_HighRes` 1024², st (5,5) |
| `_AlphaOverride` | `Smoke_loop_thingy_alpha` **2048²**, st (1,1) |
| `_DetailNoise` | `Tx_Noise_12` 512², st (5,5), pan (0.04,0.04) |
| `_SoftFadeFactor` / `_Alpha_Clip_Threshold` | 0.297 / 0.5 |

⇒ 我方对 `_Disolve_Fade_Range` 的假设正确；Unity `uv0.w` 输入与我方 `custom1.y=1.5605` 同量级（差 2%），
**「Unity 侧 uv0.w≈0 ⇒ 不侵蚀」被真值否掉**；同时证实 Unity 运行时 `_AlphaOverride` 确实被降到 2048²。

### 14.50.5b 归因表（本轮真正的结论）

| idx18 cover（0.2/0.8/1.6） | 数值 | 相对 Unity |
|---|---|---|
| AO 开 / 侵蚀开（默认） | 0.0059 / 0.0120 / 0.0132 | 0.28 / 0.43 / 0.41 |
| AO 开 / 侵蚀关 | 0.0061 / 0.0126 / 0.0159 | 0.29 / 0.45 / 0.49 |
| AO 关 / 侵蚀开 | 0.0168 / 0.0354 / 0.0405 | 0.80 / 1.28 / 1.25 |
| AO 关 / 侵蚀关 | 0.0168 / 0.0362 / 0.0516 | 0.80 / 1.31 / 1.59 |

t=0.8：关侵蚀 +5%，关 AO **+187%**。⇒ **缺口在 `_AlphaOverride` 采样链（砍 2.8×）**，
Unity 的有效遮罩强度落在两者之间（约 0.5×，我方 0.35×）。

### 14.50.6 下一判据（改指向 AO 的图集格 / V 朝向）

`BakeMesh` 的 TEXCOORD0 只暴露了 `(0.4,1)` 一个样本，不足以定位格索引与朝向；
下一轮要逐顶点、逐粒子 dump uv0（以及 uv1），与浏览器端同粒子的 `vUv`（`makeTileTransform` 之后）
和 `aoUv` 两两对表，判定「差半格 / 错行 / V 翻转」。**AO uv 定案前不得调 α 系数或遮罩强度。**

### 14.50.7 状态

本轮代码改动只有 1 个诊断开关 `?erosionW=<f>`（默认 `-1`，产品路径不变）；
默认帧与 r84 基线 `mip-off` 逐字节相同（`maxByte=0`）。
门禁三件套全绿：`vue-tsc` ✓ / `qa-trace` 1905 行 0 diff / `vite build` ✓ 45.15s、1508.47 kB。
看板仍 25 ✅ / 3 🟡；§8.r84 与 §5 指针已同步为「AO 图集格/朝向」方向。

### 14.51 第四轮 · idx18：maxParts 不是单片 / 输出变换恒等 / AO 缺 mip 在受控单片下成立（r85，2026-12-06）

**① 输出变换标定。** `?dbgConst=0.5` → PNG 中心像素 **127**、四角为背景 (5,5,8)⇒ 恒等，无 sRGB/色调映射。
（`uDbgConst` 必须在 `uberfx_pars_fragment.glsl.ts` 声明，漏了就是全帧黑。）

**② 测量方法纠错（重要）。** `.qa-p28/qa-batch-topo.mjs` 数出 solo idx18 的对象
`Smoke_loop_flipbook_thingy_alpha_soft` 有 **16 个 batch**，只有 **#15** 有实例（20–25 片，
`tileCount=(5,5)`、`uAlphaOv=(1,0,0,0)`、`UBERFX_ALPHAMAP`）。`?maxParts=<N>` 是在实例缓冲写入时
按**系统内 index** 把 color.a 清零 ⇒ 聚合多系统的 batch 里「每系统第 0 片」都会活；而
`?dbgAlpha=1`/`?dbgUv=1` 把 `diffuseColor.a = 1.0` 会**废掉该门控** ⇒ 这些帧是全部 quad 的并集。
**结论：r85 前稿「单片 0.0899 vs 图集 0.2140 = 0.422×，与 cover 2.37× 同比例」撤回。**

**③ 受控单层 A/B（新工具）。** `tools/qa-layer-shot.mjs … --batch 15`，t=0.8，cam46，seed1234，`>10` 视为亮：

| | cover | bboxW | bboxH | 亮区均值 | peak |
|---|---|---|---|---|---|
| 我方（batch 15） | 0.0127 | 0.137 | 0.142 | 0.5022 | 249 |
| Unity solo idx18 第 4 帧 | 0.0189 | 0.153 | 0.158 | 0.2737 | 255 |

形态：Unity = 紧凑饱和白核 + 明显蓝外环；我方 = 更宽更软更灰的白团、核不饱和、蓝环几乎没有。
⇒ 缺口是「**我方更大更暗**」，不是「小 2.37×」。后续方向改判到**核心饱和度 / 蓝环颜色链**。

**④ 「AO 缺 mip」在受控单片条件下成立。** `?dbgAoTex=1&dbgAoCell=18`（钉住第 18 格 + 原始 uv0）：
无 mip 亮区 **2 585 px**、只剩丝状边缘碎片；`?aoMips=1` 亮区 **13 797 px**、与图集第 18 格一致的实心烟团。
机制：4096² 图集单格 819² 压进 ~190px quad（缩比 4.3×），`generateMipmaps=false` + `LinearFilter` 4 邻域点采。

**⑤ 但合成路径无收益。** `--batch 15`：默认 0.0127 / 0.138 / 0.5018 与 `?aoMips=1` 0.0127 / 0.137 / 0.5022
差在千分位，形态只见「斑驳 → 略糊」⇒ 默认仍关，只留诊断（多片叠加把走样平均掉了，所以看不见）。

**⑥ 其它已排除项。** `?softOff=1`：0.0059 / 0.0117 / 0.0129 与基线逐项相同 ⇒ 软粒子零贡献。
运行时 `uAlphaMap` 实导（`.qa-p28/qa-ao-dump.mjs`）：4096²、`flipY=true`、`mips=false`、`min/mag=Linear`、
25 格 R 均值 0.214–0.231，第 18 格就是实心烟团（内容无误）。逐实例 `uvTile` 按 stride 14 / offset 7 读出
t=0.8 为 18,17,…,0,24 **全整数**（此前读到的 -1.01/5.21 是把 interleaved 数组前 12 个 float 误当 uvTile）。

**⑦ 本轮改动（全部默认关）+ 门禁。** 新增 `?dbgConst / ?dbgAoTex / ?dbgAoCell / ?dbgTileIdx / ?aoMips / ?softOff`
与 `tools/qa-layer-shot.mjs`；`vue-tsc` ✓、`qa-trace` 1905/1779/104/22 diffs=0、`vite build` ✓ 44.75s 1511.74 kB。

### 14.52 r86：顶点色色彩空间定性 + 外延缺口重新定量

**1. 输入侧五个字段全部核对通过**（`.qa-p28/qa-inst-color.mjs`，按 stride 14 读全字段）
`color` 20 片全为 (0.241,0.280,0.443)、`custom1=(8.03,1.296~1.600)`、`offset=(0,0,−1.01)`、
`size` 2.506~4.485、`uvTile` 全整数。与 Unity `[CUSTOM]` 真值同量级 ⇒ 输入无错。

**2. 色相差异定量（单层 `--batch 15`，t=0.8，按亮度分桶）**

| 桶 | 我方 | Unity | B/R |
|---|---|---|---|
| L0-31 | (16.5,16.7,19.8) | (9.0,12.1,28.8) | 1.15 vs 3.20 |
| L32-63 | (44.2,45.3,48.7) | (23.3,33.7,77.6) | 1.15 vs 3.33 |

顶点色原值 B/R 1.84、^2.2 后 3.53 ⇒ Unity 用的是线性化后的顶点色。

**3. `?linVertCol=1` 的形态证据**（`tile_fragment.glsl.ts` UBERFX_LINVERTCOL）
(11.4,13.7,29.4) / (26.5,34.2,82.1) / (40.3,54.9,150.5) vs Unity (9.0,12.1,28.8) / (23.3,33.7,77.6) / (43.9,62.0,125.0)。
整幅蓝占比 0.355→0.601。**形态与色阶都对上了**，但……

**4. 全幅回归否决默认翻**（holy_trail 全幅，t=0.2/0.8/1.6）

| | meanLum | bright60 |
|---|---|---|
| Unity | .0241/.0268/.0287 | .0040/.0071/.0097 |
| 默认 | .0243/.0282/.0298 | .0048/.0100/.0121 |
| +linVertCol | .0215/.0229/.0237 | .0000/.0039/.0073 |

⇒ 默认贴 Unity，开了掉 10~25%。`?linVertCol=1` 保留为归因开关，**不翻默认**（§9.3 不造系数）。

**5. `?blendOne=1` 证伪叠加假说**
真 (One, OneMinusSrcAlpha)：单层平均 (122,130,139) → (253,255,255)，加 linVertCol 仍 (189,209,246)
vs Unity (53,62,90)。⇒ Unity 片元输出必然是预乘色，`(1,10)→NormalBlending` 映射正确，不改。

**6. 残余缺口 = 纯外延（本轮新口径）**

| | L0-31 | L32-63 | 总覆盖 |
|---|---|---|---|
| 我方(+lin) | 3 711 | 2 774 | 12 679 |
| Unity | 14 805 | 4 351 | 26 776 |

颜色逐通道已对，面积差 2.1×（最暗桶 4×）。`?aoMips=1` 第三次零贡献（3 719 vs 3 711）⇒ 非 mip 走样。

**7. 改动 / 门禁**：新增 `?linVertCol=1`、`?blendOne=1` 两个归因开关（默认关，产品路径逐字节不变）；
新增 `.qa-p28/qa-inst-color.mjs`、`.qa-p28/qa-blend-check.mjs`；`vue-tsc` 0、`qa-trace` diffs 0、`vite build` ✓ 46.04s（1,513.09 kB）。

### 14.53 r87：真单片隔离 / Unity 逐粒子真值 / r86.4 混合结论翻转

**1. `?alphaGate=<f>`（新手段）**：`tile_fragment` 开头 `if ( diffuseColor.a < uAlphaGate ) discard;`
（位置在 `diffuseColor = vColor` 之后、DEBUG_AOTEX / DEBUG_CONST / LINVERTCOL 等分支之前）。
`?alphaGate=0.61&dbgUv=1` 单 batch 15 只剩 11 208 px、一个连通块、bbox `500..628 × 421..539`
⇒ **第一次拿到真单片**（`?maxParts` 按系统 index 清零、`--inst` 挡不住多 draw，`?dbgAlpha/?dbgUv` 也不废这条闸门）。

**2. 单片遮罩几何（r86.5 的入口）**：`?alphaGate=0.61&dbgAoTex=1&dbgAoCell=18`，按 bbox 半对角归一
253/233/187/124/60/23（r=0,0.2,0.4,0.6,0.8,1.0），px 8 158；加 `?aoMips=1` 为 253/232/191/127/64/23，px 8 197。
遮罩只覆盖 quad 的 0.80（bbox 117×110 vs 边长 131.8 px = size 3.765×35）。
⇒ **mip 第四次零贡献，且首次在真单片尺度**；r85「mip 把 2 585 px 碎片变 13 797 px 烟团」定性为多片叠加假象。

**3. Unity 逐粒子真值**（`QuadProbe.cs` 的 `[PARTS]` 新增 `p.GetCurrentColor(ps)`）：
n=**19**；色恒 **(61,72,113)**；alpha **42→153 每片 +7**（0.165→0.600）；size 2.631~4.491；全 `w=(0,0,-1.01)`；
`[QUAD] quadEdge=(4.491,4.491)` = 最大 size ⇒ **贴片边长 1:1 = size**，`SPRITE_SIZE_CAL=1.0` 正确。

**4. 混合结论翻转**：Unity 单层中心 (255,255,255)（r≤0.2 恒 255），源色 (61,72,113)
⇒ **NormalBlending 不可能超过源色 113**，所以 `_SrcBlend=1` 是真 One + 非预乘直色。
我方 `?blendOne=1&linVertCol=1`：中心削顶成白（方向正确），但 r=0.5~0.7 分别为 (204,235,255)/(84,113,224)/(66,84,195)，
Unity 为 (14,20,48)/(8,11,26)/(7,8,18) ⇒ 尾巴亮 10~25 倍。**r86 用「平均亮度过曝」否决 One 是错的**：
那是「混合模式 + 遮罩太胖」两个因子叠加的结果，不是 One 本身的问题。

**5. 证伪①：统一放大尺寸**。`?spriteSizeCal=1.35`（+lin）单层 px 23 136 / R 133 / 能量 ≈ 1.50 M，
对应 Unity 26 776 / 131 / 1.43 M —— 单层几乎全中；但全幅 cover `.0384/.0400/.0505`（Unity `.0211/.0218/.0277`）、
bright60 2.2 倍、bboxW `.220/.223/.251`（Unity `.162/.165/.187`）⇒ **外延缺口不是尺寸标定错**，退回 1.0。

**6. 证伪②：压 alpha 曲线**。`?alphaPow=1.5/2.5/4` 核心 (221,240,254)→(199,217,229)→(119,129,138)，
只有变暗变小，从不产生白核 ⇒ 否决（且 8.r87.3 已证逐粒子 alpha 分布本身正确）。

**7. 新残余目标**：源格 cell18 自身剖面 215/170/101/50/35（r=0.3~0.7）vs 我方单片渲染 228/187/155/124/93
⇒ 遮罩被**沿半径拉宽 ≈1.35 倍**（我方 r=0.5 的值等于源 r≈0.43）。
下游唯一未排除项：`vUv` 是 tileTransform 裁过的 uv，若裁切是「格内 0.74 子区域」，遮罩正好放大 1/0.74。

**8. 改动 / 门禁**：新增 `?alphaGate=<f>`、`?alphaPow=<p>`（默认关）；`QuadProbe.cs` 加 `GetCurrentColor`；
`vue-tsc` 0、`qa-trace` diffs 0、`vite build` ✓。坑：GLSL 注释里写反引号 → TS1005（本轮再犯）；
页面报错时 `qa-layer-shot` 存的是浏览器截图（1202×1126），抓帧先看尺寸。

### 14.54 r88：分阶段颜色探针 → 白盘真因 = ×(Custom1.x+1) = ×9.03

**1. 撤回 r87.6/r87.8**：按「遮罩值总和 ÷ quad 面积」这一与旋转无关的口径，
我方单片 `alphaGate=0.60&alphaGateHi=0.62&dbgAoTex&dbgAoCell=18` 得 **0.2260**，
源格 25 格 meanR **0.214~0.225**（均值 0.2219）⇒ **1.03**。遮罩能量正确，
「剖面胖 1.35×」是 bbox 半对角归一 + 阈值差异造成的假象。

**2. 运行时事实**：`?dbgConst=0.2` → 恒 51（输出变换第三次确认恒等）；
批次 15 材质 `blendSrc=204 / blendDst=205 / premul=false / blending=1` ⇒ 真 NormalBlending。

**3. 新探针 `?dbgStage=<n>`**（0=vColor 1=×chRGB 2=×(c1+1) 3=texel 4=chRGB 5=chA 6=c1/10）：

| 段 | max | p50 |
|---|---|---|
| vColor | (61,71,113) | (61,71,113) |
| ×chRGB | (56,60,75) | (33,35,49) |
| ×(c1+1) | (255,255,255) | **(236,255,255)** |
| texel | (231,214,170) | (171,119,76) |
| chA | (255,255,255) | (1,1,1) |
| c1/10 | 205 ⇒ c1 = **8.03** | |

**4. 结论**：`vColor` 与 Unity `[CUSTOM]` 的 (61,72,113) 完全一致，是
`diffuseColor.rgb *= ( vCustom1.x + 1.0 )` 的 ×9.03 把整片顶成纯白，颜色在片元内被削平。
r85「更大更暗」、r86「蓝占比够不到本色」由此收敛到同一个根因。

**5. 三种组合**（同机位 1024²，Unity 单层 meanLum .0267 / cover .0152 / maskMean .383 / peak 1.0 / bboxW .142）：
默认 .0270/.0117/**.573**/.981/.134（平白盘）；`noC1Gain` .0212/.0086/.102/**.163**/.111（无白核）；
`noC1Gain+blendOne` .0438/.0362/.665/1.0/**.238**（白核回来了、外延 1.7× 过大）。
⇒ 既不是「×9.03 + Normal」也不是「无增益 + One」，缺的一层大概率是**增益不该无条件乘在 rgb 上**。

**6. 门禁**：`vue-tsc` 0、`qa-trace` diffs 0、`vite build` ✓ 50.77s（1,516.57 kB）；默认单层指标与 r87 逐项相同。

### 14.55 r89：uv0.z 真值 8.039、双背景反解 src/alpha、相机手性镜像（质心悬案结案）

**1. Unity uv0.z 真值**。用 `Assets/Debug/UvProbe.shader`（数值走 A 避 gamma）跑
`-vfxUvProbe 1 -vfxUvCh 1 -vfxUvScale 0.1`（`_ProbeCh` 1=z），整片恒 A=205 ⇒ **uv0.z = 8.039**，
与我方 `custom1.x = 8.03` 同一值 ⇒ `×(uv0.z+1) = ×9.03` 是 Unity 真语义，r88 的猜疑作废。
读法陷阱：`_ProbeScale` 必须 < 1/9，默认 0.25 会把 8.03 截断成 255。

**2. 双背景反解**。新开关：Unity `-vfxBg "r,g,b"`（`BatchRenderVFX.cs`），我方 `?bg=RRGGBB`（`engine.ts`）。
同一层渲黑底与白底，`a = 1 − (L1 − L0)`（线性），`src = out0`（One）或 `out0/a`（Normal）。
判据：ONE 解释下 src>1 像素 **0 个**，NORMAL 解释下 **370 个** ⇒ 真混合是 **One + 非预乘**。

| r | Unity a / src | 我方 a / src |
|---|---|---|
| 0 | 1.004 / 0.740,0.951,1.000 | 0.999 / 0.712,0.865,0.998 |
| 20 | 0.982 / 0.705,0.915,0.978 | 0.984 / 0.720,0.859,0.980 |
| 40 | 0.449 / 0.280,0.377,0.415 | 0.586 / 0.424,0.490,0.559 |
| 60 | 0.013 / 0.004,0.005,0.006 | 0.032 / 0.023,0.025,0.026 |

核心 src 双方 ≈(0.72,0.87,1.0) —— **都不是纯白**，颜色链正确。

**3. 相机手性**（r82 起悬案的根因）。`QuadProbe [PARTS]` 显示 Unity 19 片全部重合在
`(0,0,-1.01)`；我方实例 `off` 亦全为该点。同一组机位下 Unity 质心 x=458.0、我方 562.0，Y 均为 481.6
⇒ 左手系机位在 three.js 中渲成**水平镜像**。cam x 取反后我方 458.2（差 0.2 px）；
全幅 t=1.6 我方 525.4 / Unity 496.4（镜像预测 498.6）。
修法：`qa-layer-shot.mjs`、`qa-solo-grid.mjs` 把 `--cam/--target` 的 x 取反，`--camNoMirror` 复现旧口径。
**结论：r82–r88 的所有 A/B 都是镜像着比的**，镜面对称指标（cover/meanLum/peak）不受影响，
位置/不对称类结论要重读。

**4. 门禁**：`vue-tsc` 0、`qa-trace` diffs 0、`vite build` ✓ 48.41s（1,516.66 kB）。

**5. 流程坑**：Tuanjie 批渲结束不退出，占 `Temp\TuanjieLockfile`，下一次批渲静默 exit 0（0 字节 log）。
必须「跑 → 轮询产物 → Stop-Process → 删 lockfile」。

### 14.56 sizeOL 是三次 Hermite：21 点 Evaluate 真值 + CurveFn 修切线

**1. 新读数**：`QuadProbe.cs` 的 `[PARTS]` 逐粒子补 `st/sl/rl`（startSize / startLifetime / remainingLifetime），
新增 `[SIZEOL]` 段直接让 Unity `Evaluate` 21 点（`mode/mult` 外加 `cmin/cmax`，Curve 模式给 `pts=`）。
idx18 t=0.8：19 片，`st` 4.979…6.451（[4,7]），`sl` 全 1，`rl` 0.24…0.96 步长 0.04 ⇒ 年龄 0.04…0.76；
21 点 `0.5795,0.5802,0.5823,0.586,0.5913,0.5984,0.6074,0.6184,0.6315,0.647,0.6648,0.6851,0.708,0.7337,0.7622,0.7937,0.8283,0.8661,0.9072,0.9518,1`。

**2. 判据**：dump 里这两个键是 `(0,0.579544,outT=0)`、`(1,1,inT=1)`。按三次 Hermite 展开得
`0.159t^3 + 0.2615t^2 + 0.5795`，t=0.5→0.6648、t=0.75→0.7937、t=0.76→0.800，
**与 Unity 21 点逐点相同**⇒ Unity 曲线就是这两个键的 Hermite；切线一直在 `maxCurve.keys` 里，是 loader 丢了。

**3. 我方偏差**：线性插值 t=0.75 给 0.8949（+12.7%）、t=0.8 给 0.916（真值 0.844）⇒ 尺寸整体偏大、右尾到 6.08。

**4. 修法**：`CurveFn` 点类型加 `inT/outT`，段两端切线都有限时走三次 Hermite（`dx = b.t − a.t` 缩放回时间域，
左端 `a.outT`、右端 `b.inT`），切线随 `mult` 同比缩放；无切线仍线性。回退 `?legacyLinearCurve=1`
（实测回退后 mean 4.200 / max 5.587）。

**5. 结果**：mean size 4.200→3.764（Unity 3.423），max 5.587→5.394；黑底七指标
Unity `.0056/.0070/.0091/.6055/1.0/.116/.113` vs 我方 `.0051/.0067/.0083/.6062/.975/.111/.109`
（面积 1.22× 偏大 → 0.91× 略小，maskMean 1.000）。
残余两条：① 20 片 vs 19 片（我方 t=0 多生一片，Unity 首个 interval 后才生；动 emitter 需单独立 ID）；
② mean size 1.100 系 `st` 采样差（[4,7] 理论均值 5.5，Unity 实测 5.255），不造系数补。

### 14.57 发射进位口径：Unity floor / quarks ceil

**1. `[MAIN]` 探针**（`QuadProbe.cs` 新增）：`duration=2 loop=True prewarm=False simSpeed=1 sdMode=Constant sd=0
sdMin=0 sdMax=0 rateMode=Constant rate=25` ⇒ 排除 `startDelay` 解释。

**2. 粒子数实测**（`-vfxSoloIndex 18`，同 cam/target/fov）：
Unity `t=0.04/0.2/0.6/0.8/1.0` → `1/4/14/19/24`；我方 ceil 口径 → `1/5/15/20/25`；改 floor 后 → `0/4/14/19/24`。
t=0.82 关键样本：Unity 20 片、年龄 0.02…0.78、`st` 列表与 t=0.8 逐项相同 ⇒ 最老一片出生于 0.04，
即出生时刻是 `k/rate`，相位比我们晚一个间隔。`?subSteps=4`（1/120）不改变粒子数 ⇒ 与重放步长无关。

**3. 改法**：`ParticleSystem.emit()` 的 `Math.ceil(emissionState.waitEmiting)` → floor，
新增 `emitUseCeil`（默认 false），bridge 按 `?legacyEmitCeil=1` 置位。另保留 `?subSteps=<1..8>` 实验开关
（`store.subSteps` → `seekQuarks` 的 `step = 1/(30·sub)`）。

**4. 代价**：单层 idx18 t=0.8 cover .0083→.0080、maskMean .6062→.5739（Unity .0091/.6055）；
全幅 t=1.6 meanLum .0298→.0283（Unity .0287）、bright60 .0121→.0106（Unity .0097）、maskMean .3276→.2780（Unity .3167）。
片数逐点对齐优先，maskMean 变差如实登记。

**5. 新残余**：单层径向峰值 r=30/40/50/60/80 → Unity `245/143/80/48/20`（延伸到 r≈100），
我方 `231/161/62/20/13`（85 就断）⇒ 外圈衰减过陡，指向遮罩/软边形状而非整体增益。

### 14.58 外圈衰减：排掉 mip/2048，锁定到边缘亮度

- CPU 径向对比（4096 vs 2048+mip3）逐桶差 ≤0.002 ⇒ 缺口 41 不影响遮罩形态。
- 运行时 `dbgAoTex` 单格：内容占 quad 0.90，采样链正常。
- 我方 t=0.2 可见范围 76/121 px（0.63 quad）；待用已知时间重生成 Unity 黑底序列后再定量。

### 14.59 自纠：radial.py 硬编码，外圈结论作废

`.qa-p28\radial.py` 末尾写死两图、忽略 argv ⇒ r91.5 / r92 的径向读数无效，已全部撤回。
新工具 `.qa-p29\radial2.py`（argv 两图，质心加权，与 r89 口径一致）实测：

- t=0.8（黑底、同机位）：Unity `255/254/240/150/67/26/14/12`，我方 `255/249/242/192/74/20/15/—`
  ⇒ 中段偏高 10~28%，r≥60 齐平，只差 r=70 一环。**「外圈衰减过陡」不成立。**
- t=0.2：Unity `232/222/171/85/39/18`，我方 `230/212/127/39/13/—` ⇒ 年轻粒子段我方偏窄（r=30 只有 46%）。

矛盾点：t=0.2 我方 quad 112~137 px 可见仅 76 px（0.60），Unity quad 98~125 px 可见 100 px（0.80），
而 vColor.a 与遮罩格子都一致 ⇒ 待查「遮罩在 quad 里的相对尺寸」。

### 14.60 r94：Unity 遮罩同源确认，缺口收敛到 uv 窗口尺度

- **导出**：`AlphaTexDump.Run -alphaGuid 1c22ae19f668b4a44a79d2f50404540b -alphaOut <png>` → `2048x2048 DXT1 mips=12 wrap=Repeat/Repeat filter=Bilinear`，`ST scale=(1,1) offset=(0,0)`，importer `maxSize=2048 mipEnabled=True npot=ToNearest srgb=True`，`meanR=0.2214 meanA=1.0000`。产物 `.qa-p28\r94-unity-alpha\unity_alpha.png`。
- **同源判定**：cell18 在 Unity 2048 导出图与我方 4096 图集里，thr 0.20/0.10/0.05/0.02 的内容占比 0.295|0.296、0.356|0.357、0.408|0.408、0.454|0.456 ⇒ 同一张图只是降采样。
- **mip 无效**：819² cell BOX 降到 105/140/70 后 thr 0.078 外缘 0.797→0.790/0.793/0.771；运行时 `?aoMips=1` t=0.2 cover .0039 / bbox .074 与默认完全相同（该开关只改已上传纹理的标志位，实际未重建 mip 链，结论仍成立：mip 不是形态成因）。
- **uv 等价**：`?dbgAoTex=1&maxParts=1` 72×63 / 2868 px 与 `+dbgAoCell=18` 72×63 / 3000 px 同级 ⇒ `vAlphaMapUv` 没拼错格、没翻错行。
- **quad 无倍数**：`QuadProbe` 新增 `[PXEDGE]` 段，实测 `quadEdge=curSize`（t=0.2 3.576、t=0.8 4.491），`pxPerUnit=15.964 depth=35.42 fov=46`，探针相机 `aspect=1.333`（GameView 默认值，批渲不受影响：Unity t=0.8 帧 bboxW/H=.115/.111）。
- **尺度假设量化（不采纳）**：`?spriteSizeCal=1.22` → t=0.2 `.0059/.0029/.0042/.090/.093`（Unity `.0059/.0028/.0044/.098/.094`），t=0.8 `.0119/.0070/.132/.138`（Unity `.0085/.0045/.115/.111`）⇒ 常数缩放能救早期、毁后期，说明缺口是年龄相关的遮罩窗口尺度，不是四边形边长。
- **下一刀**：`?aoZoom=<f>`（fragment 里 `aoUv = cell + (uv-0.5)*cellSize*zoom + 0.5*cellSize`）扫 1.00/1.15/1.25/1.35；同时 dump Unity 顶点 `TEXCOORD0/TEXCOORD1` 跨度，确认 alpha map 用的是哪一路 uv。

### 14.61 r99：idx4 白核的定性翻转——从「shader 白项」改为「同像素多次绘制」

- **夹具先自证**：`-vfxMatProp "_MainTextureChannel=0:0:0:0"` → 整帧全黑（peak 0），证明材质覆盖确实进渲染。据此，`_FRESNEL=1`、`_USERAMP=1`、`_USESOFTALPHA=0`、`_USEALPHAOVERRIDE=1` 四档读数逐位一致（.0048/.0169/1.0000/.145×.149）是**真零影响**：这些同名字段是残留 float，分支由 keyword 决定，改 float 无效。新增 `-vfxMatKw "+K,-K"`。
- **三条排除结案**：① Ramping 关（`_WhiteColor/_MidColor/_LastColor` 改纯绿，三档零变化）；② uv0.z 乘子排除（`-vfxUvProbe 1 -vfxUvCh 1 -vfxUvScale 0.05` 逐像素解码，几何遮罩用 R=1；uv0.z 中位 0、p95 2.98 ⇒ `×(uv0.z+1)=1`）；③ detail 加色通道接线活着但当前为零（改 `1:1:1:1` 会把 cover 撑到 .0227、bboxW 撑到 .167）。
- **vColor 真值**：`_ProbeCh 4..7` 得 vColor 中位 `(0.086,0.157,0.53,1.0)`；R/B=0.16、G/B=0.30 = Unity 最暗带色比（0.165/0.312）⇒ 暗部本色、亮部被抬白。
- **叠层证据**：同帧 `_DstBlend=10`（alpha 混合）→ meanLum .0020、peak .6354、bbox 不变；`cam.Render()` 单次（L1593）⇒ 等效绘制 **≈2.4 次**。逐通道最小二乘增益 R9.5 / G6.3 / B3.9，随通道值递减 = 叠层 + 8bit 截断 + 编码，而非标量倍率。
- **形态证据**：y=508 剖面（x380→570）两图同起同落，只有幅度差 ⇒ 几何/尺寸/位置全对，问题纯在幅度与色相。
- **未决**：绘制次数来源（第二输出上下文 / 双面两遍 / URP 两趟），判据是 FrameDebugger 的 draw call 计数。

### 14.62 r99b：白核 = `(1+uv0.z)` 顶过 1.0 的 8bit 截断（⚠️ 本节结论已被 r99c 撤回）

> **撤回（r99c，见 `ROADMAP.md §8.r99c`）**：`QuadProbe` 的 `[VSTRM]` 段实测 idx4 自定义顶点流只有 `Position, Normal, Color, UV`，**没有任何 stream 给 uv0.zw 供数** ⇒ uv0.z 恒 0，`×(1+uv0.z)` 不成立。本节下面的"高 z 区在 blob 中心""中心乘子 ≥51"全部来自换调试材质后顶点布局改变产生的伪值，**不得再作为亮度缺口解释**。idx4 亮度差真正的解释见 §8.r99g（口径事故）+ §8.r100（形状/尺度残差）。

- **SrcBlend=One 实证**：`-vfxMatProp "_SrcBlend=1"` → quad 内部整片 (255,255,255)，基线同点 (35,52,101)；meanLum .0196 vs .0048。⇒ 颜色通道本身 ≫1，alpha 只负责形状。
- **uv0.z 高分辨率分布**（`_vfxUvScale 0.02`，R=1 做几何掩码，104051 px）：0 → 95938 px；2.94 → 4344 px；≥50 → 3142 px；0.9 → 523 px；0.52 → 104 px。乘子 `1+z` = 1 / 3.94 / ≥51，高 z 区在 blob 中心。
- **对账**：外缘 z=0 → 乘子 1 → 保持 vColor 本色（R/B .165、G/B .312，与实测最暗带一致）；中心乘子 ≥51 → 三通道全撞 1.0 → 纯白。r98.2 的"色比单调漂移"因此得到纯截断解释，无需插值项。
- **我方缺口（已作废）**：桥接完全没有 `×(1+uv0.z)`，这是 idx4 亮度差（cover 2.3×、peak 6.2×）的唯一成因。
- **未决（已作废）**：uv0.z 的语义（逐顶点、单 quad 内不插值 ⇒ 同像素叠了多张 quad，与 r99.5 的 2.4 层一致）。
- **r99c 撤回理由（保留原文以便审计）**：① `[VSTRM]` 证明 idx4 无 uv0.zw 供给，值恒 0；② 本节的"多层叠加"读数来自 r99f 才查明的**全层合成图**（49 粒子），不是 idx4 单层。
