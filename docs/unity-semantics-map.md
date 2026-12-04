# Unity 语义映射表（渲染端）

口径：渲染端每个数值都必须能追到 `public/unity-presets/unity-api/1_character_speed_buff_loop.json`，
由 `tools/unity-apply-api.mjs` 直拷进 `public/unity-presets/effects/character_speed_buff_loop.vfx.json`，
不手改 effects 数值。形状朝向/半空间以 Unity 编辑器探针实测为准：
`docs/unity-probe/shape-semantics.json`（Unity 2022.3.62t18，参数 radius=2 / length=2 / angle=30 / arc=120 / scale=[1,1,2]）。

- 主渲染路径：quarks 桥 `src/core/quarksBridge.ts`（`state.useQuarks !== false`，默认开启）。
- 回退路径：自研实例化粒子 `src/core/particles.ts`（`useQuarks === false` 时使用）。两条路径的字段消费保持同口径。
- 字段链路：api `s.shape.* / s.render.*` → apply-api 透传 → effects `o.emission.* / o.render.*` → 桥/粒子消费。

## 1. 发射形状（Shape module）

| effects 字段 | Unity 语义 / 枚举出处 | 代码位置 | 行为 |
|---|---|---|---|
| `emission.shape` | `ParticleSystemShapeType` 枚举（探针 `shape-semantics.json` enumTable；apply-api `SHAPE` 表 `tools/unity-apply-api.mjs:170-189`）：0 Sphere / 1 SphereShell / 2 Hemisphere / 3 HemisphereShell / 4 Cone / 5 Box / 7 ConeShell / 8 ConeVolume / 9 ConeVolumeShell / 10 Circle / 11 CircleEdge / 12 SingleSidedEdge / 15 BoxShell / 16 BoxEdge / 17 Donut / 18 Rectangle | `src/core/quarksBridge.ts:169` `emitterOf`；`src/core/particles.ts:800` `emitOne` | 按枚举选对应 emitter；壳/体由 `radiusThickness` 区分 |
| `emission.radius` | Unity Shape Radius（Cone 底面半径 / Sphere·Hemisphere·Circle·Donut 半径；**SingleSidedEdge 半长 = radius**） | 桥 `quarksBridge.ts:192`；回退 `particles.ts` `emitRadius` | 球/锥/圆/环按半径撒点；Edge 全长 = 2·radius |
| `emission.length` | Unity Shape.length（锥高等，按形状解释）；探针未导出时写 `null`，不编值。**SingleSidedEdge 不消费此字段**：探针 3b.1 分离实验 r2/l1=3.981、r2/l4=3.988、r1/l2=1.993、r4/l1=7.972，全长恒等于 2·radius，`length` 对边长零贡献 | apply-api `tools/unity-apply-api.mjs:207`；桥 `quarksBridge.ts:129-143,229-231` `EdgeEmitter`；回退 `particles.ts:862-866` | Edge 沿本地 X 撒在 `[-radius, +radius]`；`emission.length` 仅作真值落盘，不参与边长计算 |
| `emission.shapePosition` | Unity Shape Position（本地平移）；ShapeModule 变换末段 translate | apply-api `tools/unity-apply-api.mjs:204`；桥 `quarksBridge.ts:264-286` `poseEmitter`；回退 `particles.ts:893-905` | 出生位置先经 scale→rotation，再叠加 position；只平移位置，不平移速度 |
| `emission.shapeRotation` | Unity Shape Rotation（欧拉角，度，XYZ 顺序）；ShapeModule 中段旋转 | apply-api `tools/unity-apply-api.mjs:205`；桥 `quarksBridge.ts:264-286`；回退 `particles.ts:893-905` | 出生位置与初速方向同套欧拉旋转；顺序 scale→rotation→translate |
| `emission.arcMode` | Unity Arc Mode：**0 Random / 1 Loop / 2 Ping-Pong / 3 BurstSpread**（探针 `arcModeEnum`）；与 vendor `EmitterMode` 0/1/2 对齐 | apply-api `tools/unity-apply-api.mjs:209`；桥 `quarksBridge.ts:182-186` | 0/1/2 映射 Random/Loop/PingPong；BurstSpread(3) vendor 无对应，回退 Random |
| `emission.coneAngle` | Unity `ShapeModule.angle` 是**全顶角 θ**（度）；vendor `ConeEmitter.angle` 是最大速度半角 β。探针 3b.2 实测 θ=30/45/60 → 最大半角 16.10/26.56/40.89°，精确满足 **`tan(β) = 0.5·tan(θ)`**；θ=90° 时 tan 发散，clamp 到 <90° | 桥 `quarksBridge.ts:193-197,214-217`；回退 `particles.ts:886-891` `sampleDir` | 先算 `β = atan(0.5·tan(θ·π/180))`（弧度），再传给 vendor / 采样器；不再把 θ 直接当半角 |
| `emission.arc`（别名 `spread`） | Unity Shape Arc，角度制 0..360；探针 Cone/Circle/Donut `angleCoverage ≈ 119.7° = arc 120`，arc 扇区之外不出粒子 | apply-api `tools/unity-apply-api.mjs:200`；桥 `quarksBridge.ts:177-179,192-222`；回退 `particles.ts:800` | `arcRad = arc·π/180`，传给 Circle/Donut/Cone/Sphere/Hemisphere；扇区外拒绝撒点 |
| `emission.radiusThickness` | Unity Radius Thickness：`1` = 整个体积填充，`0` = 只在表面；探针 thickness=1 径向填满、=0 全在外径 | apply-api `tools/unity-apply-api.mjs:197`；桥 `quarksBridge.ts:175-176,192-222`；回退 `particles.ts:801` | 1 体积 / 0 表面；透传为 vendor emitter 的 `thickness`（同一语义） |
| `emission.surface` | 壳类型推导（type ∈ 1/3/7/9/11/15/16）；仅作 `radiusThickness` 缺省回退 | apply-api `tools/unity-apply-api.mjs:195`；桥 `quarksBridge.ts:175-176` | 探针显式导出 `radiusThickness` 时以探针为准，否则按壳/体类型推导 |
| `emission.shapeScale` | Unity Shape Scale（Vector3）。球/锥/半球/圆/环：椭球压扁因子；**Rectangle/Box：X/Y(Z) 即完整尺寸**，不再用 `radius*2` 近似。探针 3b.3：Rectangle 与 radius 无关，全尺寸 = scale，半长 = scale/2（scale=(1,1,2) → 半extent 0.499/0.494；scale=(2,1,1) → 0.997/0.493） | apply-api `tools/unity-apply-api.mjs:202`；压扁 `quarksBridge.ts:232-249`；Box `quarksBridge.ts:239-245`；Rectangle `quarksBridge.ts:150-163,233-237`；回退 `particles.ts:832-841` | 压扁形状按三轴缩放位置与速度；Box/Rectangle 的 scale 直接作为完整长宽，不二次压扁（`flattenShape` 对 box/rectangle 提前返回）；Rectangle 为**面填充**，不复用 vendor 周长撒点 |
| `emission.size` | YAML 遗留占位（非 Unity 形状尺寸），仅作 scale 缺省回退 | 桥 `quarksBridge.ts:199`；回退 `particles.ts` `legacy` | 不参与形状主口径 |
| `emission.donutRadius` | Unity Donut 环管半径。探针 3b.4 实测：donutRadius=0.2 → 管径向半宽 0.185≈0.2；=0.5 → 0.485≈0.5；即字段本身就是环管半径，已加入 DumpSystems 导出，本预设 11 系统均 0.2 | apply-api `tools/unity-apply-api.mjs:211`；桥 `quarksBridge.ts:224-227` | 直接透传给 vendor `DonutEmitter.donutRadius`；字段缺失时兜底 `0.2·radius` |
| `emission.normalDirection` | Unity Renderer Normal Direction（0..1 光照法线偏向），官方默认 1；来源 `render.normalDirection` | apply-api `tools/unity-apply-api.mjs:239-243`；类型 `types.ts` | 消费端已接字段；本库 unlit 材质无光照法线通道，见未实现清单 |

### 形状轴向（探针实测校正，替代早期假设）

| 形状 | 实测口径（`shape-semantics.json`） | 代码落点 |
|---|---|---|
| Cone | 底面圆盘在本地 XY 平面（`z=0`，halfExtent z=0、x/y≈radius），轴向 +Z；速度半角 β 由 `tan(β)=0.5·tan(θ)` 换算 | `quarksBridge.ts:214-217`（vendor `ConeEmitter` 同向） |
| Hemisphere | 占 **+Z 半空间**（样本 `z ≥ 0.0019`），底面 XY | `quarksBridge.ts:218-220`；回退 `particles.ts:819-830` |
| Circle / Donut | 撒点在 **XY 平面**（`z=0`），法线 +Z；Donut 环管沿 Z 有厚度；arc 从 +X 起逆时针（探针 3b.5） | `quarksBridge.ts:221-227`；回退 `particles.ts:843-859` |
| Rectangle | **XY 平面**面填充，x/y 在 ±scale/2 内均匀分布；尺寸与 radius 无关 | `quarksBridge.ts:150-163,233-237`；回退 `particles.ts:838-841` |
| Box | 完整尺寸 = scale XYZ，中心在原点；探针 scale=[1,1,2] → 半extent `±0.5/±0.5/±1` | `quarksBridge.ts:239-245`；回退 `particles.ts:832-836` |
| SingleSidedEdge | 沿本地 X，`x ∈ [-radius, +radius]`（全长 2·radius），`y=z=0`；速度朝 +Y；不消费 `emission.length` | `quarksBridge.ts:129-143,229-231`；回退 `particles.ts:862-866` |

> 校正记录：早期实现按假设把 Circle/Donut/Rectangle 翻到 XZ 平面、把 Hemisphere 翻到 +Y；探针实测两者都在 XY / +Z，已回退翻转映射（删除 `swapYZ` / `hemisphereToY`）。

### 3b 分离实验实测（出处 `docs/unity-probe/1_speed_buff_loop_report.md` 3b 节，原始数据 `docs/unity-probe/shape-semantics.json`）

1. **Edge 边长（3b.1 `edgeLengthSweep`）**：radius/length 独立变化，X 全长 —— r2/l1=3.981、r2/l4=3.988、r1/l2=1.993、r4/l1=7.972；全长 ≈ 2·radius（4.00/4.00/2.00/8.00 ✓），与 length（1/4/2/1 ✗）无关。**Edge 不消费 `emission.length`。**
2. **Cone 角度（3b.2 `coneAngleTest`）**：ShapeModule.angle 为全顶角 θ；实测最大速度半角 β —— θ=30→16.10°、45→26.56°、60→40.89°，比值精确满足 `tan(β) = 0.5·tan(θ)`。映射 `β = atan(0.5·tan(θ))`，θ clamp 到 <90° 防 tan 发散。底面圆盘 z=0、x/y≈radius，与 vendor `ConeEmitter` 一致。
3. **Rectangle 尺寸（3b.3 `rectSizeSweep`）**：radius=1/4 不改变尺寸；scale=(1,1,2) → 半extent 0.499/0.494；scale=(2,1,1) → 0.997/0.493。全尺寸 = shape.scale，半长 = scale/2，XY 贴片、**面填充**（vendor `RectangleEmitter` 沿周长撒点，已弃用）。
4. **Donut 管半径（3b.4 `donutTubeSweep`）**：donutRadius=0.2 → 管径向半宽 0.185≈0.2；=0.5 → 0.485≈0.5；字段即环管半径，api 已补出（本预设 11 系统均 0.2）。
5. **Arc 起始角（3b.5）**：Circle/Donut 扇区从 +X 起逆时针扫向 +Y（0.84°~119.83° / 0.05°~119.86°），与 vendor `theta=u·arc` 一致。

### 目标预设实测落盘（api 直拷，未手改；11 对象）

| 对象 | shapePosition | shapeRotation | length | arcMode | donutRadius | normalDirection | velocityScale |
|---|---|---|---|---|---|---|---|
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| 1) Character Speed Buff Loop | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| Radial_Flare2_add（Sphere） | `[0,0,0]` | `[-90,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| DefaultHDParticleMaterial | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| Wind_Blade_Pickbook_Add（SingleSidedEdge） | `[0,0.7,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| DefaultHDParticleMaterial | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| 1（隐藏层） | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| CS_Trail_Wind_soft（Hemisphere） | `[0,0,0]` | `[90,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| Desat_Ice_Shockwave_wide_add_Soft_1（Sphere） | `[0,0,0]` | `[90,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| FuzzAlpha | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |
| FuzzAlpha_Soft | `[0,0,0]` | `[0,0,0]` | 5 | 0 | 0.2 | 1 | 0 |

> `donutRadius` 探针 3b.4 已导出（本预设 11 系统均 0.2），由 apply-api 直拷；仅字段缺失时消费端兜底 `0.2·radius`（见清单第 4 项）。`length=5` 是真值落盘字段，但 Edge 不消费（见 3b.1）。

## 2. Mesh 渲染（ParticleSystemRenderer）

| effects 字段 | Unity 语义 / 枚举出处 | 代码位置 | 行为 |
|---|---|---|---|
| `render.align` | `ParticleSystemRenderSpace`（探针 `alignmentEnum`；UnityCsReference `ParticleSystemEnums`）：**View=0 / World=1 / Local=2 / Facing=3 / Velocity=4** | apply-api `tools/unity-apply-api.mjs:235-236`；桥 `applyAlignRotation` `quarksBridge.ts:342-379`、`alignEmitter` `381-384`、逐帧 `CameraAlign` behavior `702-712`；回退 `particles.ts:397-441` | **Local(2)/World(1)**：保留 `startRotation` 生成的姿态，不清成单位四元数；**View(0)**：相机四元数复合 start roll（`camQ * roll`），逐帧重算仍保留 roll；**Facing(3)/Velocity(4)**：朝速度方向后再复合 start roll，无速度退相机/roll。start roll 在发射器 initialize 时缓存到粒子对象，逐帧 behavior 不覆盖缓存 |
| `spin.angleMin/Max` | Unity `startRotation` 随机初始朝向（弧度 MinMaxCurve）；effects/消费端约定角度制，桥接层再 `degToRad` 喂给 quarks `startRotation` | apply-api `tools/unity-apply-api.mjs:156-162`；桥 `quarksBridge.ts:724-727`；回退 `particles.ts:788,960` | 弧度→角度在 apply-api 完成；`startRotation` 绕本地 Z（quarks `UP` 轴为 Z），作为各对齐模式的复合 roll |
| `render.alignName` | 探针若导出 `alignmentName` 则回填枚举名；缺省按数值映射 | apply-api `tools/unity-apply-api.mjs:236` | 仅 trace 用，不参与计算 |
| `render.pivot` | Unity `m_Pivot`（Vector3，网格旋转中心偏移）；api 本预设全为 `[0,0,0]` | apply-api `tools/unity-apply-api.mjs:231`；面片锚点 `quarksBridge.ts:611-612,651`；网格几何偏移 `quarksBridge.ts:337,663-668` | 面片：0.5 居中；网格：几何按 `(pivot-0.5)` 在归一化单位内平移 |
| `render.sortingFudge` | Unity Sorting Fudge：粒子排序次序偏置（渲染顺序/深度偏置），官方默认 0 | apply-api `tools/unity-apply-api.mjs:237`；桥 `quarksBridge.ts:617,675`；回退 `particles.ts:488` | 落到系统/实例的 `renderOrder` 偏置上 |
| `render.lengthScale` | Unity `ParticleSystemRenderer.lengthScale`：沿网格长度轴（本地 Z）拉伸倍率，官方默认 1 | apply-api `tools/unity-apply-api.mjs:238`；桥 `quarksBridge.ts:670,736-740`；回退 `particles.ts:375` | 网格几何 Z 轴 ×lengthScale；等比部分由 meshBounds 最大轴决定，不再有 legacy 手工倍率 |
| `render.velocityScale` | Unity `velocityScale`：沿速度方向拉伸倍率，官方默认 0 | apply-api `tools/unity-apply-api.mjs:239`；桥 `quarksBridge.ts:671` | 字段已透传并读取；各向异性速度拉伸未实现（见清单） |
| `render.mesh` / `render.meshGuid` | Unity Renderer 分配的网格名 / GUID；几何由 `meshAsset`（GUID 反查 `.bin`）解析 | apply-api `tools/unity-apply-api.mjs:234-235`；桥 `quarksBridge.ts:728-729` | GUID 仅 trace；实例化几何来自 `unityMeshes.getMesh(meshAsset)` |
| `render.meshBounds` | Unity 探针导出的网格原生包围盒 `{size, center, worldSize}`（世界单位）。几何已被 `parseMeshBuffer` 归一到 1 单位，实例缩放 = 包围盒最大轴尺寸 × 粒子 size | apply-api `tools/unity-apply-api.mjs:248-250`；桥 `meshBoundsMaxAxis` `quarksBridge.ts:367-374`、`transformedMesh` `736-740`；回退 `particles.ts:161-167,392,398` | 字段缺失时 uniform=1 渲染，不猜 0.01 等系数；legacy 手工 `meshScale` 已从类型、消费端与 apply-api 删除 |
| `mat.alphaTexId` | Unity `_AlphaOverride` 贴图槽；探针 `m.alphaOverride = {name, guid}`（兼容旧键 `m.alphaTex / m.alphaTexGuid`）。内置槽（全 0 / f000 GUID 或 `Default-` 名）由 `builtinNameOf` 识别并直连 `builtin/<name>.png`（见 §13）；库内贴图 `resolveTexSlot` 先按名再按 GUID 反查；仅 keyword 含 `_USEALPHAOVERRIDE` 且可解析才写 `alphaTexId`，名字/guid 另留痕 `alphaTexName/alphaTexGuid` | apply-api `tools/unity-apply-api.mjs:18-115,489-515`；引擎 `engine.ts:635-639`；桥 uberfx `alphaMap` `quarksBridge.ts:565`；着色器 `tile_fragment.glsl.ts:46` | 绑进 uberfx alpha 采样：override 贴图 `texture2D(uAlphaMap,vUv)·uAlphaOv` 乘到主体 alpha；主体贴图 texel alpha 走 `uAlphaCh`（`tile_fragment.glsl.ts:40`）。解析不到留 `null`，**不回退白色/柔光兜底** |
| `mat.mainTexName/Guid`、`detailNoiseName/Guid`、`detailMask` | 探针材质槽 `m.mainTex / m.detailNoise / m.detailMask = {name, guid}`（`detailNoise` 另带 st 平铺）；apply-api 直拷留痕。主贴图 `mainTex` 解析结果进 `render.textureId`；命中内置时直连 `builtin/<name>.png`（§13）；`detailNoise/detailMask` 扰动/遮罩采样消费端尚未接（见清单） | apply-api `tools/unity-apply-api.mjs:397-434` | 槽位缺失/解析不到按 `null`，不猜系数；内置图缺失写 `textureError`，不回退近似图 |

### 目标预设实测取值（api 直拷，未手改）

| 对象 | render.mode | align | lengthScale | velocityScale | sortingFudge | mesh | meshBounds |
|---|---|---|---|---|---|---|---|
| Wind_Blade_Pickbook_Add | Mesh(4) | Local(2) | 2 | 0 | 0 | RingWind_Angled `45c1c5…` | worldSize `[0.948,0.886,0.591]`，最大轴 0.948 |
| CS_Trail_Wind_soft | Mesh(4) | Local(2) | 2 | 0 | 0 | SpiralMesh `e6a480…` | worldSize `[1.601,1.987,1.436]`，最大轴 1.987；最薄轴 Z，size3D Y=0.2 按 §16.2 置换到局部 Z |
| Desat_Ice_Shockwave_wide_add_Soft_1 | Mesh(4) | View(0) | 3 | 0 | 0 | UV_Distorted_PolarCord `cd60a1…` | worldSize `[2,2,0]`，最大轴 2 |
| 其余 Billboard/Stretch 层 | — | View(0) | 1.5~3 | 0 | 0 | — | — |

> 本预设 `_AlphaOverride` 实测：Wind(`Gradient_Quad02`)、Shockwave(`Gradient8.1`)、CS(`Gradient_Quad02_nomipmap`)、Smoke(`Smoke_loop_thingy_alpha2025-05-30`) 四层解析绑定；Radial_Flare2_add（槽位 null）、FuzzAlpha / FuzzAlpha_Soft 的 AO 槽本就未绑，`alphaTexId=null`，不兜底。后两者主贴图 / detailNoise 为内置 `Default-Particle`（f000 GUID），见 §13。

## 3. 枚举出处

- **Shape type**：探针 `shape-semantics.json` → `enumTable`（与 Unity `ParticleSystemShapeType` 一致）；映射表在 `tools/unity-apply-api.mjs:170-189`。
- **RenderAlignment**：探针 `alignmentEnum` → `View 0 / World 1 / Local 2 / Facing 3 / Velocity 4`；代码常量 `quarksBridge.ts:321-325`。
- **RenderMode**：探针 `renderModeEnum` → Billboard 0 / Stretch 1 / Horizontal 2 / Vertical 3 / Mesh 4 / None 5；桥 `renderModeOf` `quarksBridge.ts:349`。
- **SortMode**：探针 `sortModeEnum`（None 0 / Distance 1 / OldestInFront 2 / YoungestInFront 3 / Depth 4 / …）；本库未消费排序模式，仅消费 `sortingFudge`。

## 4. 官方默认值（探针未导出字段的兜底出处）

| 字段 | 默认值 | 出处 |
|---|---|---|
| `align` | View(0) | Unity `ParticleSystemRenderSpace.View = 0`（探针 alignmentEnum） |
| `sortingFudge` | 0 | Unity Renderer 模块 Inspector 默认 Sorting Fudge = None/0 |
| `lengthScale` | 1 | Unity `ParticleSystemRenderer.lengthScale` 默认 1 |
| `velocityScale` | 0 | Unity `ParticleSystemRenderer.velocityScale` 默认 0 |
| `pivot` | `[0,0,0]` | Unity Renderer Pivot 默认 X/Y/Z = 0（api 实测亦为 0） |
| `normalDirection` | 1 | Unity Renderer Normal Direction 默认 1（Inspector 截图口径） |
| `arc` | 360 | Unity Shape Arc 默认 360° |
| `donutRadius` | 字段缺失时兜底 `0.2·radius`（vendor 比例，非官方默认） | 探针 3b.4 已导出本预设 11 系统均 0.2；兜底仅用于字段缺失 |

## 5. 仍未实现 / 待校正清单

1. **View(0) / Facing(3) 网格朝向（已修，残留）**：Mesh 模式每帧 `CameraAlign` behavior / 回退 `flushInst` 把粒子四元数对齐相机（View）或速度（Facing，缺速度退相机）；`instanceof` 类身份误判已改鸭子类型，View 初始化先清形状发射器强加的朝外朝向。残留：未按相机 roll 做公告板上轴校正，非 Mesh 面片仍走 vendor 公告板。
2. **velocityScale 各向异性拉伸**：字段已透传读取，但实例矩阵只做均匀 + Z 轴拉伸，未沿速度方向做各向异性缩放。
3. **normalDirection 光照法线**：本库特效材质为 unlit / MeshBasic + UberFX，无 lit 法线通道；字段已接，光照偏向未参与渲染。
4. **Donut 环管半径 `donutRadius`**：探针 3b.4 已确认字段即环管半径并由 api 直拷（本预设 0.2）；仅当字段缺失时用 `0.2·radius` 兜底。
5. **CircleEdge(11) 探针空撒**：探针该类型 400 颗粒子全部落在原点（探针侧 artifact）；代码按 Circle + thickness=0（只在外径）处理，待探针复测。
6. **BoxShell / BoxEdge / ConeShell / ConeVolumeShell 的表面细分**：`radiusThickness=0` 已传到 emitter，但 vendor emitter 对壳层的贴壳分布与 Unity 不完全等价，未做逐面约束。
7. **Arc Mode 剩余项**：Random(0)/Loop(1)/PingPong(2) 已映射到 vendor `EmitterMode`；**BurstSpread(3)** vendor 无对应枚举，回退 Random；弧上的 Spread 间隔与 Speed 未消费。
8. **Shape Position / Rotation**：已实现 scale→rotation→translate（`poseEmitter`）；当前按本地欧拉 XYZ 旋转，未处理 Shape 自身的 Position/Rotation 随机偏移与父级逆变换。
9. **Local vs World 细分（已修，残留）**：Local(2)/World(1) 不再把粒子姿态清成单位四元数，`startRotation` 生成的 roll 已保留；残留：World 对齐到世界轴所需的父级逆旋转未分解。
10. **Edge 速度方向**：按 Unity 手册取本地 +Y；探针 `startSpeed=0` 未实测速度方向，待有声速的层复测。
11. **`shape.length` 语义**：探针 3b.1 已证明 Edge 不消费 length（全长 = 2·radius）；Cone 高度等其他形状的 length 解释仍未接入。
12. **Rectangle 厚度/方向细分**：当前面填充 x/y 均匀分布、速度 +Z；Unity Rectangle 的 radiusThickness 壳层行为与随机方向未细分（本特效未用到 Rectangle）。
13. **`render.meshBounds`（已接入，残留）**：探针已导出 3 个 mesh 层的 `{size, center, worldSize}`，apply-api 直拷；消费端按「最大轴 × 粒子 size」缩放，字段缺失按 1 渲染。残留：worldSize z=0 的贴片厚度、非均匀轴缩放未细分。
14. **`_AlphaOverride` 贴图（已接入，残留）**：探针槽 `m.alphaOverride = {name, guid}` 已按名再按 GUID 解析，Wind / Shockwave / CS / Smoke 四层绑定进 uberfx `uAlphaMap × uAlphaOv`；Radial_Flare2_add（槽位 null）、FuzzAlpha / FuzzAlpha_Soft 的 AO 槽本就未绑，`alphaTexId=null`，不兜底。后两者的**主贴图 / detailNoise** 是内置 Default-Particle（f000 GUID），已按 §13 直连 `builtin/Default-Particle.png` 真图。残留：`detailNoise / detailMask` 扰动与遮罩采样尚未接；回退路径 `alphaTexId` 已消费（见 §12 表）。

## 6. 校验状态

- `npm run typecheck`（vue-tsc --noEmit）：通过。
- `npm run build`（vite build）：通过。
- 目标 preset：`character_speed_buff_loop`，11 对象 / 11 runtime；quarks 系统按帧构建（网格未就绪时下帧重试，沿用既有门控）。

## 7. 色彩 / 后处理管线（unityPreset 隔离，真值 `docs/unity-probe/post-pipeline.json`）

**探针结论（第四轮实测，报告 5a）**：参考帧 = **raw Gamma**，没有任何后处理。

- 批渲场景 = EmptyScene + 新建 Camera + 一盏 DirectionalLight；**无 Volume / PostProcessVolume**（673 个 prefab 亦无 Volume 组件）。
- URP asset：`m_ColorGradingMode=0`(LDR)、`m_DefaultVolumeProfile={fileID:0}`、asset 内无 tonemap / bloom 字段；Renderer 无 Bloom / Color Grading RendererFeature。
- 工程 `m_ActiveColorSpace: 0` = **Gamma**；`m_LightsUseLinearIntensity=0`；RT `ARGB32` 8-bit；`ReadPixels→EncodeToPNG` 全链路无 sRGB↔Linear 转换。
- `Exposure Fix Profile` 只被 6 个 Demo 场景的全局 Volume 引用，批渲不加载，**不参与参考帧**。
- 因此：**不凭空造曝光 / tonemap 曲线 / bloom 强度**；参考帧按 raw 记录。

| 链路环节 | Unity 真值 | 编辑路径（默认） | unityPreset 路径（`loadUnityPreset` 进入） | 代码位置 |
|---|---|---|---|---|
| ToneMapping | 无（NoToneMapping） | `NoToneMapping` | `NoToneMapping` | `engine.ts` `setUnityPreset` |
| 曝光 exposure | 相机默认 1.0，无曝光偏移 | 0.95（既有标定值） | **1.0** | `engine.ts` `setUnityPreset` |
| Bloom | 无 | 按 `doc.bloom` / `bloomStrength` | **强制关**（即便 `doc.bloom=true`） | `engine.ts` `setUnityPreset` / `sync()` 守卫 |
| 色彩空间 / ColorManagement | Gamma，8-bit 直读 | `ColorManagement.enabled=true`，输出 sRGB | **`ColorManagement.enabled=false`**，缓存贴图 `colorSpace=NoColorSpace`，`renderer.outputColorSpace=LinearSRGBColorSpace`（不做 sRGB 编码） | `engine.ts` `setUnityPreset` / `presetTextureSpace`；贴图遍历 `textures.ts forEachCachedTexture` |
| 颜色分级 / LUT | 无 | — | 不接（无真值） | — |

- 隔离边界：`store.ts` `loadUnityPreset` → `setUnityPreset(true)`；`setPreset` / `newDoc` / `importProject` / `restoreAutosave` → `setUnityPreset(false)` 恢复编辑路径口径（曝光 0.95、sRGB 输出、ColorManagement 开、bloom 按 doc）。preset 期间后创建的贴图由 `presetTextureSpace` 补做 Gamma 口径。
- **亮部采样对比**（`tools/qa-pipeline.mjs`，1024 视口，证据 `.vfx/tmp/evidence/pipeline-ab.json`）：

| 口径 | exposure | outputColorSpace | bloom | ColorManagement | meanLum | maxLum | brightFrac(>0.6) |
|---|---|---|---|---|---|---|---|
| 编辑路径（before） | 0.95 | srgb | on(0.55) | on | 0.2151 | 1.0000 | 5.24% |
| preset raw（after） | 1.0 | srgb-linear | off | off | 0.0476 | 0.8824 | 0.02% |

> 残留/缺口：composer 目标 RT 类型（three 默认 HalfFloat）未按参考帧 ARGB32 LDR 显式收窄；`useSRGBBackBuffer=1` 在 three 侧无对应开关，未细分。

## 8. `_AlphaOverride` 采样口径（复核确认，报告 5b）

- **开关**：仅材质 keyword 含 `_USEALPHAOVERRIDE` 且贴图可解析时启用；关闭时遮罩 = 白 `(1,1,1,1)`。
- **通道**：`picked = saturate(dot(texel.rgba, _AlphaOverrideChannel))`；本预设四层 mask 均 `(1,0,0,0)` → **AO 标量 = 贴图 R 通道**。着色器已是 `dot(texture2D(uAlphaMap, vUv).rgba, uAlphaOv)`（`tile_fragment.glsl.ts:46`），**不走 three 内置 `alphaMap`（G 通道）**；全库未给 `material.alphaMap` 赋贴图，无 G 通道泄漏路径。
- **UV**：基准 = 网格 **UV0**；真值 AO `m_Scale=(1,1)`、`m_Offset=(0,0)`、`_AlphaOverridePanning=(0,0,0,0)` → **UV0 原样采样**，本预设无 tiling/offset/pan。着色器直接用 `vUv`，未另挂遮罩自身 ST/offset uniform。
- **最终 alpha**：`AO_R × MainTex 通道值 × 软粒子衰减 × (1−erosion) × VertexColor.a`。
- 四层绑定（api 直拷，已核对与库内贴图一致）：Wind=`Gradient_Quad02`、CS=`Gradient_Quad02_nomipmap`、Shockwave=`Gradient8.1`（1D 纵向剖面，列恒定）、Smoke=`Smoke_loop_thingy_alpha2025-05-30`（4096² 烟团 flipbook）。
- **缺口**：`_AlphaOverridePanning` 探针未导出到 api（本预设真值 0）；遮罩独立 ST/offset 未在 shader 侧开 uniform（真值恒等），如后续预设出现非恒等 ST 再补。

## 9. RotationOverLife（rotOL）真值门控

- api `s.rotOL = {mode, mult, keys}`，对应 Unity `ParticleSystemCurveMode`（MinMaxCurve）枚举：

| mode | Unity 枚举 | 语义 |
|---|---|---|
| 0 | Constant | 标量常量角速度（`scalar`），整寿命恒定 |
| 1 | Curve | 单条生命周期曲线 `keys=[t, v, inTangent, outTangent]`；采样值 = `v × mult` |
| 2 | TwoCurves | 每颗粒子在 `minCurve`/`maxCurve` 两条生命周期曲线之间随机：先按年龄 t 分别采样两条曲线，再在两采样值之间随机 |
| 3 | TwoConstants | 每颗粒子在 `[min, max]` 常量区间内随机抽一个常量角速度，整寿命保持该常量 |

- 区间口径：mode 3 的区间是 `[min, max]`，每粒子随机一次常量；mode 2 是两条曲线在同一 t 采样后于两采样值间随机。与 sizeOL / startSize 的 MinMaxCurve 同枚举同口径（**mode 3 才是 TwoConstants 随机区间**，mode 2 是两条曲线随机）。
- **单位：rad/s**。Unity `rotationOverLifetime.z` 角速度脚本 API 口径为弧度/秒（Inspector 面板显示 deg/s 仅为展示换算）；渲染端 quarks `RotationOverLife` 内部弧度制（`rotation += Δt × angularVelocity`），曲线值 `v×mult` 直接以 rad/s 喂入，**不再做 deg↔rad 换算**。deg/s 不适用，本条不标"待标定"。
- **本预设真值（报告 5d，api dump）**：11 系统 rotOL **keys 全空、无真动画曲线**；仅 #2 Radial_Flare2_add（mode 3 TwoConstants，平直 0）与 #7 Wind_Blade_Pickbook_Add（mode 0 Constant，scalar 0）`RotationModule.enabled=1`，其余 9 个系统禁用（#9 CS / #10 Smoke 虽 mode 3，但模块 enabled=false、平直 0）。
- 消费端口控（`quarksBridge.ts` behaviorList）：**仅 `overLife.rot.mode===1` 且 keys 非空**才挂 `RotationOverLife`（CurveFn 按点插值）；mode 0/2/3 一律不挂自转。
- **结论：本预设所有自转分量均为 0 或模块禁用，运行时不产生任何自转；复刻时不得补挂自转、不得自造常量角速度或旋转曲线。**
- 遗留（非单位缺口）：mode 2/3 的 `min/max`（minScalar/maxScalar 与次曲线）探针未导出区间系数，缺真值不编值；单位口径已定（rad/s），不再标"单位待标定"。

## 10. 可复现随机源（`?seed=<n>`，按系统分流）

- 模块 `src/core/rng.ts`：mulberry32 PRNG（32-bit，输出 `[0,1)`）。`installSeededRandom(seed)` 装/卸全局种子；`setStream(key)` 切到某系统的独立流；`rnd()` 取当前流下一个数，未装种子时回落原生 `Math.random`；`resetStream(key)` 在 restart/seek 时把该流重置回初始位置；`combinedSeed(key)` 供不走流机制的自建 RNG 并入全局种子。
- **不用全局猴子补丁**：旧方案覆盖 `Math.random`，three.js 自身 UUID/内部逻辑也消耗同一序列，且异步网格/贴图加载会改变 build 顺序导致序列错位。现在粒子语义随机点全部显式调 `rnd()`，three.js 自身随机不经过这里。
- 分流：`buildQuarksSystem(doc)` 入口用 `doc.name`/`goPath` hash 成 stream key，每个系统一条独立 mulberry32 流；系统构建顺序、异步资源到达顺序互不影响。桥接层包装 `system.restart`：restart/seek 重放前先 `resetStream`，保证同一帧两次 seek 序列一致。自研回退路径 `particles.ts` 保留自身 xorshift32，初值由 `combinedSeed(doc.name)` 并入全局种子。
- 接线：`App.vue` `onMounted` 解析 `?seed=<n>`，**在预设载入之前**安装；不传 seed 时不安装，原生随机与默认分布保持不变。
- 替换范围（粒子语义）：core/shape 全部 emitter、core/functions（IntervalValue/ColorRange/RandomColor/RandomColorBetweenGradient/RandomQuatGenerator）、core/behaviors（ChangeEmitDirection/EmitSubParticleSystem/TurbulenceField）、core/math（Vector2/3/4 random、Quaternion.random、MathUtils randInt/randFloat/randFloatSpread）、core/util/MathUtil、three/MeshSurfaceEmitter、three/ParticleSystem burst 概率、`quarksBridge.ts` 自带 Edge/Rectangle/Box/flipbook 行随机。未替换：UUID 生成器、UI 临时 id、SimplexNoise 默认随机（非粒子语义）。
- QA（`tools/qa-seed.mjs`，1024²，t=0.93，160×160 亮度采样，跨进程）：seed=1234 两次 MAE 0 / maxDiff 0 / 差异像素 0%；seed=1234 vs 5678 MAE 0.0118 / maxDiff 47 / 45.62% 像素不同；不传 seed 两次 MAE 0.0059 / maxDiff 169 / 17.45% 像素不同（背景占比高，差异集中在粒子区）。

## 11. Mesh 本地轴向 + View 逐帧对齐

- **轴向置换修正**：FBX 提取的平面圆盘在 `.bin` 里躺成 XZ 平面（法线 +Y），Unity 运行时 `Mesh.bounds` 是 XY 平面（法线 +Z）。`unityMeshes.ts alignMeshAxis` 两侧薄轴比对：都识别出薄轴且不一致时绕 X 补 90°（Y↔Z）；实体几何（三轴均有跨度）或轴已一致原样返回。Shockwave 实测：修后几何 bbox `[-1,-1,0]..[1,1,0]`、法线 `+Z` ✓。
- **不烘焙 shape 旋转**：Shape 模块的 `shapeRotation [90,0,0]` 只作用于发射形状（位置/速度），**不烘进网格朝向**；探针 5c 节点本地旋转为单位四元数。
- **View 逐帧生效**：Mesh + View(0)/Facing(3) 挂 `CameraAlign` behavior，每帧 `update(p)` 重写粒子四元数（`camQ * roll`），不是出生时设一次；回退路径 `particles.ts flushInst` 每帧重读 `camQ` 重算。View 初始化时先把形状发射器强加的「朝外」朝向归零，只缓存 startRotation roll，避免形状朝向被复合进 billboard。
- **门控 bug 修复**：`applyAlignRotation` 原先用 `instanceof Q.Quaternion` 判定，vendor/桥接层模块实例身份不一致时会误判返回；已改为鸭子类型（`multiplyQuaternions`/`clone` 存在性检查）。
- 实测（`qa-debug.mjs`）：Shockwave 粒子四元数 = 相机四元数 `[-0.095,0,0,0.995]`，roll = 单位四元数 ✓。

## 12. 本轮未实现 / 缺口登记（按真值判定）

| 项 | 真值 | 状态 |
|---|---|---|
| `normalDirection` | 11/11 = 1 | **本预设无真值需求**：unlit / MeshBasic + UberFX 无 lit 法线通道，光照法线偏向不参与渲染；未造实现。 |
| `velocityScale` / `cameraVelocityScale` | 11/11 = 0；cameraVelocityScale 全 0 | **本预设无真值需求**：速度方向各向异性拉伸未实现（字段已透传读取）。 |
| rotOL 自转 | 无真曲线，keys 全空；仅 #2/#7 模块 enabled，余 9 禁用 | 消费端口控已接（仅 mode 1 真曲线挂自转）；本 preset 不产生自转，不得补挂。mode 2/3 min/max 区间与次曲线探针缺口；单位已定 rad/s（非待标定）。 |
| `_AlphaOverridePanning` | 四材质 `(0,0,0,0)`；AO ST `(1,1)`/`(0,0)` | UV0 原样；pan 探针未导出为 api 字段，记缺口。 |
| composer RT 类型 | 参考帧 ARGB32 8-bit LDR | **已接入**：preset 隔离路径 composer target 切 `UnsignedByteType`（8-bit RGBA），退出 preset 恢复 HalfFloatType（`engine.ts` `rebuildComposerTarget`）。 |
| `_USESOFTALPHA` / soft fade | 5 层开（#5/#8/#9/#10/#11，factor 1/3/3/3/0.297），#3/#4 关 | **unsupported**：无 depth prepass，composer RT 直挂 depthTexture 构成同 FBO 反馈环（规范未定义），直通屏幕路径无深度纹理可采；`softParticles` 保持 false，未假接。口径与前置条件见 §14.3。 |
| Shockwave 尺寸 / 亮度 / 落点标定 | 参考帧为暗弱径向扇盘 | 轴向与 View 朝向已对齐；实例尺寸（meshBounds 最大轴 × size）、alpha/颜色衰减与参考帧的逐帧标定仍待后续核对（不手改 effects 数值凑外观）。 |
| 回退路径 `alphaTexId` | — | **已消费**：自研回退路径 `particles.ts:697` 读取 `mat.alphaTexId`，与 quarks 桥接路径同口径。 |
| Trails（`trails.*`） | 全库 219 个对象 `trails.enabled=true`；`tracks.trails.lifetime/widthOverTrail/colorOverTrail/colorOverLifetime` 已落轨 | **已部分接线**：门控命中后切 `RenderMode.Trail`，消费 `widthOverTrail`→WidthOverLength、`lifetime`→样本数、`worldSpace`、`textureMode=Stretch`、`inheritParticleColor`、`ribbonCount=1`；`colorOverTrail` 渐变、Ribbon/Stretch mode、`ribbonCount>1`、留存模型等逐条缺口 + 需改 vendor 文件见 §14.5.2，不笼统标 unsupported。 |

## 13. 内置贴图（Unity builtin textures，真值导出）

**盘点产物**：`docs/unity-probe/builtin-textures.json`（探针 `tools/unity-builtin-probe.mjs`，扫 669 个 api 预设）。
**判定口径**：GUID 全 0（`^0{32}$`）/ 内置 extra 资源 GUID（`^0{16}f000000000000000$`），或名字命中内置注册表 / `Default-` 前缀。库内贴图（`None`、`White` 等，`textures/` 下有同名 PNG）**不算内置**。

### 13.1 导出清单（Unity Editor 脚本 `Assets/Editor/ExportBuiltinTextures.cs`，headless 两轮复跑）

| 内置名 | 文件 | 尺寸 | 格式 | alpha | sRGB 标志 | 来源 | 字节 | MD5 |
|---|---|---|---|---|---|---|---|---|
| Default-Particle | `public/unity-presets/textures/builtin/Default-Particle.png` | 64×64 | RGBA32 | 是（alphaMin=0） | 本构建 API 未暴露（manifest 记 null，不猜线性/sRGB） | `AssetDatabase.GetBuiltinExtraResource`（assetPath `Resources/tuanjie_builtin_extra`） | 4721 | `5e0783e107780e1b643652acffb541b3` |

- 导出保真：原位 RenderTexture 复制，**不缩放、不重绘、不用应用侧近似图**；宽高 / alpha 通道原样保留；清单见 `public/unity-presets/textures/builtin/manifest.json`（width/height/format/hasAlpha/alphaMin/srgb/source/bytes/md5/assetPath）。
- 两轮 headless 复跑 PNG 字节一致（4721B，MD5 同上）。

### 13.2 引用分布（哪些系统 / 槽位用）

| 内置名 | 槽位形式 | 槽位 | 引用次数 | 涉及预设 / 系统 |
|---|---|---|---|---|
| Default-Particle | 对象槽 `{name, guid=f000…}` | `mainTex` / `detailNoise` / `_MainTex` / `_DetailNoise` | 8 | `1_character_speed_buff_loop`：系统 **FuzzAlpha**、**FuzzAlpha_Soft**（即 #3/#4 Fuzz） |
| Default-Particle | 裸名 `m.tex` 字符串 | `tex` | 2559 | 519 个预设（明细见 `builtin-textures.json` 的 `slots`） |
| 合计 | — | — | **2567** | 519 预设 |

### 13.3 其余贴图槽位审计（无内置引用登记）

| 槽位 | 内置引用 | 结论 |
|---|---|---|
| `_DetailNoise` / `detailNoise` | 有 | 即上表 FuzzAlpha / FuzzAlpha_Soft 的 detailNoise 槽，命中 Default-Particle。 |
| `_DetailMask` / `detailMask` | 0 | 全库 `detailMask` 均为 null，无内置引用；`_DetailMask` 键未出现在 api。 |
| `_AlphaOverride` / `alphaOverride` | 0 | 四层 AO 均为库内贴图（Gradient_Quad02 / Gradient8.1 / Gradient_Quad02_nomipmap / Smoke_loop_thingy_alpha2025-05-30），无内置引用。 |
| `_AlphaOverridePanning` | — | **panning 向量，不是贴图槽**；探针未导出到 api（本预设真值 `(0,0,0,0)`，见 §8）。 |
| `unity_Lightmaps` / `unity_LightmapsInd` / `unity_ShadowMasks` | 0 | 空槽，无内置引用。 |

### 13.4 映射与缺图报错契约（`tools/unity-apply-api.mjs`）

- `builtinTexPath(name)` 直连 `textures/builtin/<name>.png`；effects 条目 `dataUrl = /unity-presets/textures/builtin/<name>.png`，`gen: "builtin"`，并带 manifest 的 md5/width/height/hasAlpha 留痕。**不再走根目录自绘近似图**（旧 `textures/Default-Particle.png` 路径不再被新生成的 effects 引用）。
- 内置图缺失：写 `o.textureError = "builtin:<name> missing"`；同名缺失 `console.error` 一次并在 `stats.textureErrors` 计数；**不静默回退应用近似图**，不推近似贴图条目。
- 未命中候选（本构建经 `GetBuiltinExtraResource` / `GetBuiltinResource` / 材质回退扫描均未取到，且 api 无引用）：`Default-White`、`Default-Black`、`Default-Gray`、`Default-NormalMap`、`Default-CubeMap`、`Default-Diffuse`、`Default-Bump`（manifest 记 `missing: true`）。

### 13.5 自测记录

- 重跑 `apply-api --only=1_character_speed_buff_loop`：FuzzAlpha / FuzzAlpha_Soft `render.textureId = tex_u_default_particle`，`dataUrl = /unity-presets/textures/builtin/Default-Particle.png`，条目 MD5 `5e0783e1…` 与 Unity 导出文件一致；磁盘文件存在，渲染端加载路径不 404；本预设 effects 内无残留根目录 `textures/Default-Particle.png` 引用。
- 抽验裸名路由预设 `ice_nova`：条目同样指 `builtin/Default-Particle.png`、MD5 一致（验证后已恢复该预设工作区补丁，未留改动）。
- 缺图用例（临时 `Default-White` 探针）：`textureError = builtin:Default-White missing`，console.error 一次，`textureErrors=1`，textures 条目为空、无近似兜底；探针文件已删除。
- 除定向验证的预设外，其余既有 effects 本轮未全量重生成；下次全量 `node tools/unity-apply-api.mjs public/unity-presets` 后，其余内置引用会一并改指 `builtin/`。

## 14. UV Distortion / Detail 通道 / Soft Fade（第九轮登记）

### 14.1 UV Distortion（已接入）

`_DistortionIntensity`（api `m.f_DistortionIntensity`）按真值接入 UV 扰动：

| # | 系统 | 真值 | 状态 |
|---|---|---|---|
| #7 | Wind_Blade_Pickbook_Add | 0.1 | 已接 UV Distortion |
| #8 | Desat_Ice_Shockwave_wide_add_Soft_1 | 0.1 | 已接 |
| #10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 0.03 | 已接 |
| 其余 | #2 Radial / #3 FuzzAlpha / #4 FuzzAlpha_Soft / #9 CS 等 | 0 | 不扰动 |

生效对照（R8 → R9）：#7 peak .356→**.401**、cover .089→**.106**；#8 peak .226→**.267**、cover .166→**.192**。

### 14.2 Detail 通道（无真值贡献 / unsupported）

| 通道 | 真值 | 状态 |
|---|---|---|
| `c_DetailMultiplyChannel` | 全 `[0,0,0,0]` | 无贡献；Detail 乘加通路未实现 |
| `c_DetailAdditiveChannel` | 全 `[0,0,0,0]` | 同上 |
| `c_DetailVertexOffsetChannel` | #2/#3/#4/#10 `[1,0,0,0]`，#7/#8/#9 `[0,0,0,0]` | **Detail 顶点位移 unsupported**（缺 Detail 采样/位移通路） |
| `detailNoise` / `detailMask` 扰动遮罩 | 槽位已读取留痕 | 采样消费端未接（见 §5 清单 14） |

### 14.3 Soft Fade / 软粒子深度差衰减（`_USESOFTALPHA`，r10 历史判定：unsupported）

> **状态更新（2026-11-29，r49 / ROADMAP P0-3）**：本节 14.3.1–14.3.4 是第十轮的历史记录，
> 其中「管线关闭 / 无独立 depth prepass / `softParticles:false` 保持、未假接」在
> **r33 接通软粒子链**（`quarksBridge.ts:1854` `softParticles = softFade>0 && useSoftAlpha`、
> `engine.ts:974` `setDepthTexture(rt.depthTexture)`）与 **r48 修复 depth prepass**
> （隐藏编辑器辅助容器，`?legacyDepthPrepass=1` 回退，`pipeline-cutover.md §14.27`）
> 之后**已不再成立**。当前状态见 `HANDOFF.md` 缺口 5。本节保留作为设计依据：
> 14.3.1 的 Unity HLSL 真值公式与 14.3.4 的前置条件仍然有效，且
> **「vendor soft chunk 线性化场景深度与未线性化 `-mvPosition.z` 两侧空间不一致」
> 仍是当前真实残余**，尚未按 Unity 公式重写。

#### 14.3.1 Unity 真值（出处 `docs/uberfxsg.hlsl`，api `m.kw` / `m.f_SoftFadeFactor`）

- **门控 keyword**：`#if defined(_USESOFTALPHA)`（HLSL L1078）；未定义时直接走未乘 fade 的颜色（L1081）。
- **场景深度**：`Unity_SceneDepth_Eye_float`（HLSL L639-649）：透视下 `LinearEyeDepth(SAMPLE_SCENE_DEPTH(uv), _ZBufferParams)`，即**线性视空间眼深度**。
- **粒子 eyeZ**：`EyeZW_float`（HLSL L651-654）：`z = screenPos.z/screenPos.w; eyeZ = 1/(_ZBufferParams.z·z + _ZBufferParams.w)`，同为**线性眼深度**。
- **衰减公式**（HLSL L687-694）：`diff = sceneDepth - eyeZ`；`fade = clamp(diff / max(0, _SoftFadeFactor), 0, 1)`。
- **合成位置**：HLSL L1077 `fade.xxxx × (AO × 主贴图通道)`，位于 erosion（L1084）之前；`_SoftFadeFactor` = api `f_SoftFadeFactor`（眼空间淡出距离，米）。
- **本预设真值（api 材质序，`1_character_speed_buff_loop.json` `systems[].mats[]`）**：

| api 序 | 系统 | `f_SoftFadeFactor` | `_USESOFTALPHA` | 说明 |
|---|---|---|---|---|
| #3 | Radial_Flare2_add | 0.33 | 否 | keyword 未开，不参与软粒子 |
| #4 | FuzzAlpha | 0 | 否 | keyword 未开 |
| #5 | FuzzAlpha_Soft | 1 | 是 | 开 |
| #8 | Wind_Blade_Pickbook_Add | 3 | 是 | 开（Mesh） |
| #9 | Desat_Ice_Shockwave_wide_add_Soft_1 | 3 | 是 | 开（Mesh） |
| #10 | CS_Trail_Wind_soft | 3 | 是 | 开（Mesh） |
| #11 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 0.297 | 是 | 开 |

> effects 落盘字段：`mat.kw`（keyword 串，apply-api `tools/unity-apply-api.mjs:493`）、`mat.softFade`（`f_SoftFadeFactor`，apply-api `:488`）。门控必须按 `/_USESOFTALPHA/.test(mat.kw)` 判定，不按对象序号。

#### 14.3.2 当前管线状态（关闭 / 空实现，未假接）

- 桥接 `src/core/quarksBridge.ts:924`：`softParticles: false`（`softNearFade: 0.08 / softFarFade: 0.6` 为 vendor 默认占位，未接 `_SoftFadeFactor`）。
- 引擎 `src/core/engine.ts`：**从未调用** `BatchedRenderer.setDepthTexture`；场景内无任何深度 RT / depth prepass。
- GLSL 休眠分支：`soft_pars_vertex/soft_vertex/soft_pars_fragment/soft_fragment` 四个 chunk 全部包在 `#ifdef SOFT_PARTICLES` 内；`SpriteBatch.ts:103-116` 仅当 `settings.softParticles === true` 才编 `SOFT_PARTICLES` define 并挂 `depthTexture/softParams/projParams` uniform。当前门控恒 false，这些 chunk 不进编译。
- 回退自研路径 `particles.ts` 同样无深度采样。

#### 14.3.3 判定：unsupported 原因（为什么不挂 composer RT 深度纹理）

1. **同 FBO 反馈环（feedback loop，规范未定义）**：three 把 `renderTarget.depthTexture` 直接绑成当前帧缓冲的 `DEPTH_ATTACHMENT`（`node_modules/three/src/renderers/webgl/WebGLTextures.js:1894` `framebufferTexture2D`）。粒子批次是 `this.scene` 的子节点，在同一个 `RenderPass` 内画进该 RT；片元里再采样这张作为活动 FBO 深度附件的纹理，属于 WebGL2/OpenGL ES 3.0 规范的反馈环，**结果未定义**（驱动可能返回清屏值/残留值/垃圾深度），表现为随机黑边、整层压暗或不淡出，不可控。
2. **无 depth prepass 阶段**：现管线单个 `RenderPass` 把编辑器辅助线（grid/gizmo/pathGroup）、colorWrite 关闭的 picker、quarks 合批批次画在一起；没有任何一道先把不透明场景单独渲进独立深度 RT、供粒子阶段读取。
3. **composer 多缓冲 / 直通路径**：`EffectComposer` 在 RT1/RT2 间 ping-pong，深度只存在于 RenderPass 的写缓冲；后续 `UnrealBloomPass / OutputPass` 不携带深度。`doc.bloom=false` 时引擎走 `renderer.render(scene, camera)` 直绘默认绘制缓冲（`engine.ts:871,920`），默认帧缓冲**对外不暴露可采样的深度纹理**，composer 挂深度纹理的方案覆盖不到这条路径。
4. **语料无遮挡物，无标定基线**：全库 effects 预设 `kind==='model'` 的不透明对象数 = **0**（22547 个粒子对象之外没有任何网格遮挡体）；Unity 参考场景为 EmptyScene + Camera + 一盏 DirectionalLight（`docs/unity-probe/post-pipeline.json`）。即便补齐 prepass，深度图处处是远平面清屏值，`sceneDepth > eyeZ` → `fade=1`，功能在本语料上是 no-op，没有参考帧可标定软边/黑边/banding。
5. **深度精度风险**：相机 near=0.05 / far=500（`engine.ts:122`），24-bit 透视深度在近场非线性压缩明显；软边因子 0.1~3 眼单位下线性化误差易出 banding。当前 vendor chunk（`soft_fragment.glsl.ts:15-17`）把线性化后的场景深度与**未线性化**的 `linearDepth = -mvPosition.z` 直接相减，两侧空间不一致，不是 Unity 口径，不能直接开启。

#### 14.3.4 正确实现前置条件（后续出现带遮挡体的预设时再做，本轮不半接）

- 独立深度 prepass RT（`WebGLRenderTarget` + `DepthTexture`，`UnsignedIntType` / `DepthFormat`），每帧先隐藏粒子批次/编辑器辅助/picker，只渲不透明场景进该 RT；主渲染阶段再把 `depthRT.depthTexture` 经 `quarks.setDepthTexture(...)` 下发。
- 两条渲染路径（composer / 直通屏幕）都要挂 prepass；RT 随 `resize()` 重建、`dispose()` 释放；preset 切换不残留旧深度。
- Shader 按 HLSL L639-654 重写：场景深度与粒子 eyeZ 两侧都走 `_ZBufferParams` 线性眼深度；`fade = clamp((sceneDepth-eyeZ)/max(_SoftFadeFactor, 1e-4), 0, 1)`，只乘 alpha（erosion 之前）；`_SoftFadeFactor` 从 `mat.softFade` 读，门控 `mat.kw` 含 `_USESOFTALPHA`。
- 验收：带遮挡体场景下 solo 前后对比，确认无黑边、无 24-bit 深度 banding；目标 preset 因无遮挡物，前后应 0 差。

**本轮处理**：`softParticles` 保持 `false`；未挂任何深度纹理、未开 `SOFT_PARTICLES` define、未留空 depth uniform；GLSL chunk 维持休眠。

### 14.4 Shape / velocityOL orbitalOffset

- **ShapeModule 公共 API 无 `orbitalOffset`**：api 标 `supported:false`（轨道中心偏移属 VelocityModule `orbitalOffsetX/Y/Z`）。
- velocityOL `orbitalOffsetX/Y/Z`：本预设 11 系统 mode0 **全 0**。
- #9 CS 聚原点：Hemisphere radius 0.0001 退化成点 + 速度全 0，与 orbitalOffset 无关。

### 14.5 Trails / Ribbon（vendor 能力盘点 + 逐字段对照表）

> 第二轮摸底结论：vendor `quarks` 内**已带**完整 trail 子系统（`RenderMode.Trail=3`、`TrailBatch`/`BaseTrailBatch`、`WebGPUTrailBatch`、`TrailParticle`、`WidthOverLength` 行为），第一轮报告「无历史位置环、无 ribbon 输出路径」的判断不准确。本轮桥接层已按下表接线（门控命中后切 `RenderMode.Trail`）；下表逐字段标注已接 / vendor 缺什么 + 需改文件，不再笼统写 unsupported。**路径限制**：trails 仅在 quarks 桥接路径可渲；自研 Sprite 回退路径 `particles.ts` 无历史链表与条带网格几何，不消费 trails 配置。

#### 14.5.1 vendor 已有实现（源码证据）

- **历史位置环**：`core/Particle.ts:278-387` `TrailParticle`，`previous: LinkedList<RecordState>`；`update()` 每帧 push 一条快照（position、size.x、color），环长受 `length`（样本数）限制，死亡后逐帧 dequeue。
- **Ribbon 网格**：`three/BaseTrailBatch.ts:72-204` CPU 填充交错顶点缓冲（position/previous/next/side/width/uv/color）+ 索引三角形带；`three/TrailBatch.ts`（WebGL/GLSL）与 `three/webgpu/WebGPUBatches.ts:180` `WebGPUTrailBatch`（WebGPU）两条渲染后端都接 Trail 模式；`BatchedRenderer.ts:23` 按 `RenderMode.Trail` 分派。
- **宽度曲线行为**：`core/behaviors/WidthOverLength.ts:17-28`，按轨迹长度分数 `(previous.length-i)/length` 回写环内每条快照的 `size`，可直接接 `widthOverTrail` MinMaxCurve。
- **颜色快照继承**：环内 `RecordState.color` 在 push 时拷贝 `particle.color`；ColorOverLife 改粒子色后，新快照带新色、旧快照留旧色，天然对应 Unity `inheritParticleColor=true`。
- **轨迹空间**：`BaseTrailBatch.ts:118-127` 读 `system.worldSpace`；世界空间直写坐标，本地空间套 `emitterMatrix/parentMatrix`。
- **贴图 UV**：`BaseTrailBatch.ts:157-161` U 沿轨迹长度拉伸 `u=i/length`，V 取 `uvTile` 行；贴图来自系统 material 的 `map`。

#### 14.5.2 字段对照表（Unity `trails.*` ↔ 桥接状态 ↔ vendor 缺口 + 需改文件）

> 接线口径（bridge `quarksBridge.ts:685-692`）：门控 `modOn('trails') && trails.enabled && live('trails.lifetime' | 'trails.widthOverTrail')`（`live()` 内部过滤 `source==='api'`）；命中后 `renderMode = RenderMode.Trail`，`rendererEmitterSettings = { startLength: ConstantValue(样本数), followLocalOrigin: false }`，构造参数独立传 `worldSpace`；`widthOverTrail` 真值轨挂 `WidthOverLength`；系统对象挂 `__trails` 留痕。未接字段只留痕、不假装生效。
> 根因与帧级证据：桥接层曾误把 `followLocalOrigin` 写成 `!worldSpace`，本地空间 trails 被钉在出生点、历史环退化成同一点，条带三角全部退化（vendor 钉位置分支见 `ParticleSystem.ts:1025-1035`，跳过 1037 行速度积分）；修复为固定 `false`（对齐 vendor Trail 缺省 `ParticleSystem.ts:648-652`）后，aura 样例 ON 帧可见紫色螺旋 ribbon。帧级证据与 ON/OFF 对比图见报告 `docs/unity-probe/curve-render-consume.md` §8.3；段数/drawCount 只证明几何入列，不能单独充当像素可见性证明。

| Unity 字段 | 桥接状态 | vendor 现状 / 缺口 | 需要改的 vendor 文件 |
|---|---|---|---|
| `widthOverTrail`（曲线沿轨迹宽度） | **已接**：`Q.WidthOverLength(new TrackCurveGen(track,1))`，按轨迹长度分数写快照宽度 | 行为已存在，可直接消费 | 无（`core/behaviors/WidthOverLength.ts` 复用） |
| `inheritParticleColor=true` | **已接**：轨迹快照 push 时拷贝 `particle.color`，ColorOverLife 改色后新快照带新色 | 天然继承；`inheritParticleColor=false`（轨迹强制纯色）无端口 | 若要接 false：`three/BaseTrailBatch.ts` 顶点色取值加纯色分支 |
| `lifetime`（轨迹留存时长） | **部分接**：秒 → 样本数按 60fps 折算（`round(lifeSec*60)`，夹 1..200）；Curve/TwoCurves 轨按生命中点采样。口径近似：无帧节拍真值，样本数 ≠ 秒 | `TrailParticle.length` 是离散样本数；死亡后环逐帧 dequeue，无按时间衰减的留存模型 | 死亡留存模型：`core/Particle.ts` `TrailParticle.update()`；样本数↔秒换算待帧节拍探针 |
| `textureMode=Stretch` | **已接**：U 恒按轨迹长度拉伸（`u=i/length`） | 仅 Stretch；Vitab/Grid 图集翻页无实现 | Vitab/Grid：`three/BaseTrailBatch.ts` UV + trail shader |
| `worldSpace` | **已接**：构造参数 `worldSpace`；`followLocalOrigin` 固定 `false`（不由 worldSpace 反推，见 §14.5.2 根因说明） | 世界/本地两套坐标变换已支持 | 无 |
| `ribbonCount=1` | **已按单条接**：每粒子一条三角形带 | `ribbonCount>1` 一条粒子分裂多条 ribbon 无实现 | 多分裂：`three/BaseTrailBatch.ts` 几何组织 + 索引缓冲 |
| `ratio`（轨迹发射比例） | **留痕未消费**（`__trails.ratio`） | 发射环节无概率/比例端口 | 发射概率：`three/ParticleSystem.ts` emit 段 |
| `minVertexDistance` | **留痕未消费**（`__trails.minVertexDistance`） | 环每帧无条件 push，无「移动距离小于阈值不记录」采样 | 距离阈值采样：`core/Particle.ts` `TrailParticle.update()` push 前判定 |
| `textureScale:[x,y]` | **留痕未消费**（`__trails.textureScale`） | UV 未做重复/缩放，复用 material `map.matrix` | UV 缩放：`three/BaseTrailBatch.ts` UV 写入 + trail_vert/trail_frag shader |
| `colorOverTrail`（渐变沿轨迹位置） | **未接（真缺口）**：`hasColorOverTrail` 仅留痕 | 无沿环内快照重着色的 Behavior；顶点色 = push 时快照粒子色。不能复用 ColorOverLife（按粒子生命，不是轨迹位置） | 新增 `core/behaviors/ColorOverTrail.ts`：仿 `WidthOverLength.ts` 遍历 `previous` 链表，按长度分数采样 `colorOverTrail` 渐变回写 `RecordState.color` |
| `colorOverLifetime`（轨迹随粒子生命渐变） | **部分成立**：粒子色经 ColorOverLife 变化后新快照继承新色；轨迹侧独立渐变通道未接 | 粒子本身无 ColorOverLife 时此轨无输入 | 独立轨迹渐变：随上条 `ColorOverTrail` 行为同文件扩展生命分数采样 |
| `dieWithParticles=false`（粒子死后轨迹继续） | **未接（真缺口）**：固定随粒子消失 | `TrailParticle.died` 后每帧 dequeue 环，轨迹立即消失；无死后保持/消散模型 | 留存模型：`core/Particle.ts` `TrailParticle.update()` |
| `sizeAffectsWidth` | **部分成立**：ribbon 宽度已 `current.size * widthScale`；开关未显式读取 | 布尔开关无端口 | 开关分支：`three/BaseTrailBatch.ts:153` 宽度计算 |
| `sizeAffectsLifetime` | **未接（真缺口）** | 无尺寸→轨迹寿命/环长映射 | 环长模型：`core/Particle.ts` |
| `mode=Ribbon`（跨粒子共享一条丝带） | **未接（真缺口）** | `BaseTrailBatch` 只按单粒子历史链表成条；无跨粒子几何合并 | 跨粒子丝带：`three/BaseTrailBatch.ts` 几何组织 |
| `mode=Stretch`（速度拉伸面片） | **未接（真缺口）** | Trail 模式只有历史条带，无速度拉伸 billboard 面片 | 拉伸面片：另走 StretchedBillBoard 渲染路径 |
| `alignment`（View/Local/World 朝向） | **未接（真缺口）** | ribbon 截面在屏幕空间由 previous/next 投影 2D 法线展开（`trail_vert.glsl`），恒相机对齐 | 朝向枚举：`three/BaseTrailBatch.ts` + trail_vert.glsl 截面法线 |
| `attachRibbonsToTransform`（附着变换） | **未接（真缺口）** | 无附着点跟随；`followLocalOrigin` 仅记录本地初始位置 | 附着跟随：`core/Particle.ts` / `three/BaseTrailBatch.ts` |
| `generateLightingData` | **不接** | 本管线 trail 为 unlit ShaderMaterial，无光照数据概念 | 不适用（全 unlit） |

> 路径限制：上表全部能力只在 quarks(three.quarks) 桥接路径生效；自研 Sprite 回退路径 `src/core/particles.ts` 缺 `TrailParticle` 历史链表与条带 batch 几何两套能力，trails 配置块在该路径下不消费。

#### 14.5.3 本轮已落地的接线项

1. 门控：`modOn('trails')` && `trails.enabled` && 存在 `source==='api'` 的 `trails.lifetime`/`trails.widthOverTrail` 真值轨，才切 `RenderMode.Trail`；否则保持现有贴片路径。
2. `rendererEmitterSettings = { startLength: ConstantValue(样本数), followLocalOrigin: false }`；`startLength` 样本数 = `lifetime` 秒 × 60fps 折算（近似口径，见 §14.5.2 lifetime 行）。
3. `widthOverTrail` → `WidthOverLength`；`worldSpace` → 构造系统 `worldSpace`；`textureMode=Stretch` 复用现有 UV；`inheritParticleColor=true` 走快照继承。
4. `colorOverTrail` / `colorOverLifetime` 独立通道 / Ribbon·Stretch mode / `ribbonCount>1` / `minVertexDistance` / `textureScale` / `alignment` / `attached` / 死亡留存模型按 §14.5.2 缺口单列，不编近似实现。

## 15. 面板只读留痕字段 api 键名（R10 B 线）

> 这些字段在转换器 `tools/unity-apply-api.mjs` 只做只读留痕（`o.size` / `o.bursts` / `o.shapeTypeName` / `o.shapeEnum`），供右侧「Unity 属性」对照表展示，**不参与模拟改写**；effects 落盘的可编辑口径仍取可编辑派生字段（sizeBase/sizeMin、burst/burstCount/burstTime）。

| 面板分组 | 留痕字段（effects 键） | api 源键 | 说明 |
|---|---|---|---|
| Shape | `shapeTypeName` | `shape.shapeTypeName` | Unity `ParticleSystemShapeType` 枚举名；无字符串时为 null |
| Shape | `shapeEnum` | `shape.type` | 枚举数值（0 Sphere / 1 SphereShell / 2 Hemisphere / …，同 §3 映射表） |
| Size | `size.mode` | `size.mode`（回退 `sizeX.mode`） | MinMaxCurve mode：0 Constant / 1 Curve / 2 TwoCurves / 3 TwoConstants |
| Size | `size.min` | `size.min`（回退 `sizeX.min`，缺失 0） | 随机下限；可编辑口径落 `sizeMin` |
| Size | `size.max` | `size.max`（回退 `sizeX.max`） | 随机上限；可编辑口径落 `sizeBase` |
| Emission | `bursts[]` | `bursts[]` | 逐项留痕：`t`（时刻）、`mode`（count.mode）、`countMin`/`countMax`（count.min/max）、`cycles`；模拟只取首条 count.max → `burstCount`、首条 t → `burstTime`，其余 burst 不参与模拟 |

- 转换器位置：size 留痕 `unity-apply-api.mjs:257-263`；bursts 留痕 `:325-332`；shape 枚举留痕 `:363-365`。
- 无出处标注：rate 曲线（MinMaxCurve 曲线形状）面板标 `unsupported`；detailMask 整行隐藏。

## 16. 曲线轨道消费（`objects[i].tracks`，本轮专项）

> 权威数据源是每个对象的 `tracks[]`（契约 `{key,label,module,enabled,api,mode,kind,multiplier,min?,max?,gradient?,constants?,source,note?}`）。求值器统一在 `src/core/curves.ts`，Mesh（quarks 桥接）与 Sprite（自研 `particles.ts`）两条路径共用同一套求值函数；`source==='api'` 且 `enabled!==false` 才放行，`export-missing`（legacy 2184 / 单关键帧 23 / 空轨 15）一律不消费。

### 16.1 求值器语义（`src/core/curves.ts`）

| 能力 | 位置 | 语义 |
|---|---|---|
| 轨道表 / 真值门控 | `trackMap` `curves.ts:19`；`liveTrack` `curves.ts:32` | `liveTrack` 仅放行 `source==='api'` 且 `enabled!==false`；其余返回 null，行为不挂。 |
| MinMax 曲线求值 | `evalMinMax` `curves.ts:107` | 采样时间是**粒子生命归一化时间** `t01=age/life`（非全局时间）。段内按 Unity `AnimationCurve` Hermite/加权切线 Bezier 插值；`inW/outW` 缺省权重 1/3；首尾帧外推取端点。mode：`Constant` 取 `constant`；`TwoConstants` 在 `[constantMin,constantMax]` 按 spawn 固定随机槽取值；`TwoCurves` 在 min/max 两条曲线间按槽取值；`Curve` 取 max 单条。结果 × `multiplier`。随机槽走项目分流 `rnd()`，不用 `Math.random`。 |
| Gradient 求值 | `evalGradient` `curves.ts:226` | `colorKeys` / `alphaKeys` 分别线性插值（Unity GradientMode Blend）；`TwoGradients`/`TwoColors` 按槽在 min/max 渐变间取。 |

### 16.2 字段追溯表（api 键 → tracks 键 → 代码位置 → 行为）

| Unity 模块 / api 键 | tracks 键 | quarks 桥接（Mesh/Sprite 共用行为） | 自研路径 `particles.ts` | 行为口径 |
|---|---|---|---|---|
| Force over Lifetime `forceOL.x/y/z` | `forceOL.x` / `forceOL.y` / `forceOL.z` | `quarksBridge.ts:833-871`（`ForceOverLifeTracks`） | `particles.ts:353-355`、`1177-1179` | 加速度 `v += F·dt`；模块关闭或三轨全空不挂。 |
| Force 空间 `forceOL.space` / `forceOL.randomized` | `forceOL.space` / `forceOL.randomized` | `quarksBridge.ts:835-838`、`841-857,870` | `particles.ts:385-386`、`1234-1252` | space enum 0=Local/1=World 已读取留痕；World 轴变换需发射器世界四元数，桥接层未传入（§16.4）。randomized 真时按固定随机槽取单位方向施加合力。 |
| Limit Velocity over Lifetime `limitVelocityOL.limit` | `limitVelocityOL` | `quarksBridge.ts:874-892`（`LimitVelocityTracks`） | `particles.ts:356`、`1194` | 整体限速：速度大小 `sp > l` 时 `v *= l/sp`。 |
| Limit Velocity 逐轴 `limitX/Y/Z` | `limitVelocityOL.limitX/Y/Z` | `quarksBridge.ts:869-871`、`881-887` | `particles.ts:357-359`、`1187-1189` | 三条 api 轨同时存在判 `separateAxes`，逐轴钳到 `±limitX/Y/Z`。 |
| Limit Velocity Drag | `limitVelocityOL.drag` | `quarksBridge.ts:872`、`893-896` | `particles.ts:360`、`1204-1209` | 线性阻力 `v *= max(0, 1 - drag·dt)`。 |
| Limit Velocity Dampen / Drag 修饰 | `limitVelocityOL.dampen` / `.separateAxes` / `.multiplyDragByParticleSize` / `.multiplyDragByParticleVelocity` | `quarksBridge.ts:880-883`、`896-903` | `particles.ts:392-395`、`1260-1275` | 限速区内 `speed -= speed·dampen·dt`；drag 乘粒径 / 乘速度大小。api 有真值（第一轮误记「未导出」，已补）。 |
| Rotation over Lifetime `rotationOL.x/y/z` | `rotationOL.x` / `.y` / `.z` | `quarksBridge.ts:729-731`、`944-973`（`RotationOverLifeTracks`） | `particles.ts:361`、`1302`（**自研路径仅 Z**） | Mesh 四元数：三轴角速度合成增量四元数左乘并归一化；公告板 2D 角度只绕 Z。旧 legacy `overLife.rot(Z)` 仅在无 `rotationOL.z` 真值轨时回退。单位 rad/s。 |
| Size by Speed `sizeBySpeed` | `sizeBySpeed`（含 `sizeBySpeed.x` 回退） | `quarksBridge.ts:1043-1059`（`SizeBySpeedTracks`） | `particles.ts:363`、`1365-1367` | 按当前速度在 `speedRange` 内归一化取曲线，**只乘尺寸倍率**，不覆盖 SizeOverLife。 |
| Color by Speed `colorBySpeed` | `colorBySpeed` | `quarksBridge.ts:1063-1083`（`ColorBySpeedTracks`） | `particles.ts:364`、`1370-1372` | 按速度归一化取渐变，**只覆盖 RGB**，alpha 保留 ColorOverLife 结果。 |
| Rotation by Speed `rotationBySpeed.x/y/z` | `rotationBySpeed.x` / `.y` / `.z` | `quarksBridge.ts:1089-1121`（`RotationBySpeedTracks`） | `particles.ts:362`、`1303-1306`（**自研路径仅 Z**） | 按速度归一化取角速度；Mesh 四元数三轴 / 公告板绕 Z。 |
| TAS `tas.frameOverTime` + 起始帧 `tas.startFrame` | `tas.frameOverTime` / `tas.startFrame` | `quarksBridge.ts:1169-1149`（`TasFrameOverTime`） | `particles.ts:407`、`1428-1436` + shader `iTile`（`particles.ts:18,55`） | 曲线 ∈[0,1] 映射帧索引；自研路径本轮已接 CPU 帧选择，不再只由 `uTime`/prog 推帧。 |
| TAS 网格 / 循环 / 行模式 / fps / speedRange | `tas.numTilesX` / `.numTilesY` / `.cycleCount` / `.rowMode` / `.rowIndex` / `.fps` / `.speedRange` | `quarksBridge.ts:1174-1183`、`1186-1191` | `particles.ts:408-412`、`1433-1452` | 列循环 `colT=(f·cycleCount)%1`；行 Random/Index/None；fps/speedRange 留痕（timeMode 分支见 §16.4）。 |
| Noise `noise.strength/frequency/scrollSpeed/damping/octaveCount/Multiplier/Scale/remap` | 同名 | `quarksBridge.ts:990-1022`（适配 `Q.Noise`；vendor 端口扩展 `Noise.ts`） | `particles.ts:402-406`、`1316-1359` | 多倍频迭代 + 滚动 + 阻尼；remap 轨留痕，重映射行为未接（§16.4）。 |
| size3D 局部轴置换（SpiralMesh `e6a480…`） | `sizeAxis` / `meshAxis`（converter 烘焙） | `quarksBridge.ts:696-698`、`1263-1267` 按置换表组 `Vector3Function` | 自研路径 2D 贴片不消费分轴 | 真值来自 `docs/unity-probe/mesh-axis.json`：SpiralMesh extent X1.601/Y1.987/Z1.436，最薄轴 Z，建议 `size3D Y → 最薄轴 Z`；置换表 `[0,2,1]`（局部 XYZ ← Unity XZY）。未登记 guid 恒等 `[0,1,2]`，不猜旋转。 |

### 16.3 本轮修复的跨进程非确定源

- `vendor/quarks/core/behaviors/Noise.ts:27-32` 与 `TurbulenceField.ts:23-29`：`SimplexNoise` 排列表原先默认构造走 `Math.random()`，两个 headless 进程生成不同排列表 → 粒子扰动位置不可复现。已改为按 `combinedSeed(...)` 派生确定性种子构造；这是 `?seed=1234` 1024² 双进程 8 帧 MAE 0 的前置修复。

### 16.4 缺口 / unsupported 登记（未造假、未编系数）

| 项 | 状态 | 原因 / 前置能力 |
|---|---|---|
| Trails（`trails.*`） | **已部分接线**，余为真缺口 | 已接：widthOverTrail→WidthOverLength、lifetime→样本数（60fps 近似折算）、worldSpace、textureMode=Stretch、inheritParticleColor、ribbonCount=1；证据帧见 §14.5.2。缺口逐条（colorOverTrail 渐变行为 / Ribbon·Stretch mode / ribbonCount>1 / 死亡留存模型 / minVertexDistance / textureScale / alignment / attached / sizeAffectsLifetime）与需改 vendor 文件见 §14.5.2，不编近似实现。 |
| `forceOL.space` World 轴变换 | 部分实现 | space enum 已读留痕；World=1 时合力需按发射器世界四元数旋转，桥接层未传入世界姿态，当前仍按局部轴叠加。证据：crimson `forceOL.space=1`。 |
| TAS `timeMode` FPS 分支 | 部分实现 | 当前走 `frameOverTime` 曲线（Lifetime）；`fps` 轨留痕，FPS 时间模式（按 `age·fps` 推帧）未分支。`mode/animation/uvChannelMask/spriteCount` 未读。 |
| Noise `remap*` / 分轴强度 / Amount 通道 | 部分实现 | `noise.remap` 轨留痕；`remapEnabled/remapX/Y/Z`、`strengthX/Y/Z`、`positionAmount/rotationAmount/sizeAmount` 未映射。 |
| BySpeed 独立 `speedRange` | 缺真值 | 三组证据 + csb 系统 api 中 BySpeed 模块未导出独立区间（`speedRange` 仅存在于 TAS）；按 Unity 默认 `[0,1]` 归一化。 |
| 自研路径姿态 | 路径限制 | rotOL/rotBySpeed 在自研路径仅绕 Z；X/Y 角速度对 2D 贴片无适用姿态。 |

## 17. 全库探针补全与 R12 统计（2026-11-26）

### 17.1 trails 反射字段与全库分布

- 反射导出字段：`enabled / mode / ratio / lifetime / widthOverTrail / colorOverTrail / colorOverLifetime / dieWithParticles / sizeAffectsWidth / sizeAffectsLifetime / inheritParticleColor / ribbonCount / attachRibbonsToTransform / minVertexDistance / textureMode / worldSpace / textureScale / generateLightingData`；`alignment / attached` 反射确认不存在。
- 全库统计：`trails.enabled=true` **275** 系统；`widthOverTrail` 曲线 86 条（keys>2 47）、`lifetime` keys>2 28、`colorOverTrail` colorKeys>2 89、TwoCurves 0。`o.trails` 配置块覆盖 667 preset / 17,157 对象，enabled=true 266 对象 / 106 preset。
- 消费状态与逐字段缺口仍以 §14.5.2 / §16.4 为准；本节只登记探针口径与分布数字。

### 17.2 其余反射结论

- `velocityOL` **无 `speedRange`**：反射确认该字段只存在于 BySpeed 与 TAS；已导 `sizeBySpeed / rotationBySpeed / colorBySpeed.range`。
- mesh-axis 落地：SpiralMesh extent X1.60053 / Y1.98719 / Z1.435748，最薄轴 Z；converter 按 guid 烘 `sizeAxis=[0,2,1]`（局部 XYZ ← Unity XZY），47 个 SpiralMesh 对象套用；未登记 guid 恒等 `[0,1,2]`，不猜旋转。
- trails **已栅格化，限 quarks 桥接路径**（自研 Sprite 回退路径不消费）；帧级证据（根因修复后复测）：aura #3 Trails ON 帧可见紫色螺旋 ribbon，对比图 `docs/cmp-r12-trails-aura-onoff.png`（diffPx 16418 / 6.2630% / MAE 0.003693 / maxDiff 120）；radial #3 Trail_Distorted 仅中心细短亮痕，对比图 `docs/cmp-r12-trails-radial-onoff.png`（diffPx 157 / 0.0599% / MAE 0.000146 / maxDiff 235）。早期 `evidence-trail/*.json` 的段数/drawCount/旧 diffPx 生成于修复前，只作几何构建记录，不作像素可见性证明（详见报告 §8.2–8.3）；缺口列表见 §14.5.2（`colorOverTrail` 渐变、Ribbon/Stretch、`ribbonCount>1`、`minVertexDistance`、`textureScale`、`dieWithParticles` 留存、`sizeAffectsLifetime`、自研路径）。
- 后处理排除：`BatchRenderVFX.cs` 无 Volume/Bloom/Tonemap/Exposure 开关，URP profile 为空；唯一 Exposure Profile 仅 demo 场景引用，不参与批渲。

### 17.3 行为时钟复位（R13 抓帧幂等）

- 根因：vendor `Noise` 行为内 `elapsed += delta`（update）/ `duration += delta`（frameUpdate）；`ParticleSystem.restart()` 逐个调 `behavior.reset()`，而 `Noise.reset()` 原为空 → 行为时钟在 restart/seek 后残留，二次 `renderFrame(t)` 重放继续累加，噪声坐标（`elapsed*scrollSpeed`）偏移，同帧不幂等。
- 修法：`Noise.reset()` 清零 `elapsed/duration`（对齐 `ApplySequences.reset()`）；未拆 `renderOnly()`，播放循环行为不变。RNG 流已在 `system.restart` 包装内 `resetStream(streamKey)`（quarksBridge），二次 seek 序列自洽。
- 旁证缺口：`EmitSubParticleSystem.reset()` 同样为空，`subEmissions[i].time` 不复位；本预设运行时行为表无该行为，未改，留待含子发射的特效复核。
