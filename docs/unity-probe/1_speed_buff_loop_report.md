# character_speed_buff_loop Unity 侧真值采集报告

- 编辑器：Tuanjie 2022.3.62t18（`D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`）
- Prefab：`Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Pickups Auras and Buffs/Character VFX/Looping Version/1) Character Speed Buff Loop.prefab`
- 采集方式：Unity Editor 批处理探针实测；api 真值文件 `public/unity-presets/unity-api/1_character_speed_buff_loop.json`；形状粒子级统计 `docs/unity-probe/shape-semantics.json`。
- 探针改动（Unity 工程 `Assets/Editor/`）：`BatchRenderVFX.cs`（DumpSystems 增补 shape/render 字段；`-vfxSolo` 输出到系统名子目录、被关系统不参与取景与模拟）、新增 `ShapeSemanticsProbe.cs`。

## 1. 逐系统 shape / render 真值

字段均来自运行时读模块属性；`shapeTypeName`/`renderModeName`/`alignmentName` 为编辑器枚举 `ToString()`。

| # | system | shapeTypeName | length | radius | radiusThickness | arc | angle | alignmentName | pivot | normalDirection | sortingFudge | mesh | lengthScale | renderModeName |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1) Character Speed Buff Loop | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | None |
| 2 | DefaultHDParticleMaterial | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | Billboard |
| 3 | Radial_Flare2_add | Sphere | 5 | 0.85 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 3 | Stretch |
| 4 | FuzzAlpha | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | HorizontalBillboard |
| 5 | FuzzAlpha_Soft | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | Billboard |
| 6 | 1 | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | None |
| 7 | DefaultHDParticleMaterial | Cone | 5 | 1 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 2 | Billboard |
| 8 | Wind_Blade_Pickbook_Add | SingleSidedEdge | 5 | 0.0001 | 1 | 360 | 25 | Local | [0,0,0] | 1 | 0 | RingWind_Angled | 2 | Mesh |
| 9 | Desat_Ice_Shockwave_wide_add_Soft_1 | Sphere | 5 | 0.2 | 0 | 360 | 25 | View | [0,0,0] | 1 | 0 | UV_Distorted_PolarCord | 3 | Mesh |
| 10 | CS_Trail_Wind_soft | Hemisphere | 5 | 0.0001 | 1 | 360 | 40.07 | Local | [0,0,0] | 1 | 0 | SpiralMesh | 2 | Mesh |
| 11 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | Sphere | 5 | 0.5 | 1 | 360 | 25 | View | [0,0,0] | 1 | 0 | - | 1.5 | Billboard |

补充 shape 位姿（`position` / `rotation`，其余系统均为 0）：

| system | position | rotation |
|---|---|---|
| Radial_Flare2_add | [0,0,0] | [-90,0,0] |
| Wind_Blade_Pickbook_Add | [0,0.7,0] | [0,0,0] |
| Desat_Ice_Shockwave_wide_add_Soft_1 | [0,0,0] | [90,0,0] |
| CS_Trail_Wind_soft | [0,0,0] | [90,0,0] |

补充 render：`sortMode` 全部 0(None)；`velocityScale` **11 个系统全部 0**（prefab YAML 逐 renderer `m_VelocityScale: 0`，此前“Radial=1、Smoke=1”的旧备注作废）；`cameraVelocityScale` 全部 0；`normalDirection` 全部 1；`minParticleSize` 全部 0；`maxParticleSize` 见原 `maxPS` 字段。三个 Mesh 层（#8/#9/#10）alignment 分别为 Local / View / Local，pivot 均 [0,0,0]。

补充 shape：`donutRadius` 已逐系统导出，本 prefab 无 Donut 形状，11 个系统均为引擎默认 **0.2**；该字段仅对 Donut 形状生效（见 3b.4）。

## 2. 枚举真值（运行时 `Enum.GetValues` 实测）

- ParticleSystemShapeType：0 Sphere, 1 SphereShell, 2 Hemisphere, 3 HemisphereShell, 4 Cone, 5 Box, 6 Mesh, 7 ConeShell, 8 ConeVolume, 9 ConeVolumeShell, 10 Circle, 11 CircleEdge, 12 SingleSidedEdge, 13 MeshRenderer, 14 SkinnedMeshRenderer, 15 BoxShell, 16 BoxEdge, 17 Donut, 18 Rectangle, 19 Sprite, 20 SpriteRenderer
- ParticleSystemRenderMode：0 Billboard, 1 Stretch, 2 HorizontalBillboard, 3 VerticalBillboard, 4 Mesh, 5 None
- ParticleSystemRenderSpace（renderer alignment）：0 View, 1 World, 2 Local, 3 Facing, 4 Velocity
- ParticleSystemSortMode：0 None, 1 Distance, 2 OldestInFront, 3 YoungestInFront, 4 Depth, 5 DistanceReverse, 6 DepthReverse
- ParticleSystemShapeMultiModeValue（arcMode/radiusMode）：0 Random, 1 Loop, 2 PingPong, 3 BurstSpread

## 3. 九种形状粒子级语义（实测）

实测条件：原点临时 GameObject，radius=2、length=2、angle=30、arc=120、scale=(1,1,2)，startSpeed=0、gravity=0，burst 400 颗，`Simulate(0.05s)` 后 `GetParticles()` 读数；每种形状 radiusThickness=1 与 0 各一次；另附 arc=360 对照。坐标为本 build 局部空间。

| 形状 | rt | 三轴 extent | 径向距离 min~max | 平面法向/主轴 | 角覆盖 | 正负侧占比 (x,y,z) |
|---|---|---|---|---|---|---|
| Sphere | 1 | 2.79, 1.94, 7.80 | 0.34 ~ 3.95 | normal y / main z | 335.7° | 0.73, 1.00, 0.52 |
| Sphere | 0 | 2.93, 1.99, 7.89 | 2.00 ~ 3.99 | normal y / main z | 335.7° | 0.70, 1.00, 0.51 |
| Hemisphere | 1 | 2.76, 1.94, 3.90 | 0.36 ~ 3.91 | normal y / main z | 178.6° | 0.79, 1.00, 1.00 |
| Hemisphere | 0 | 2.96, 2.00, 3.99 | 2.00 ~ 4.00 | normal y / main z | 173.7° | 0.71, 1.00, 1.00 |
| Cone | 1 | 2.90, 1.99, 0 | 0.07 ~ 2.00 | normal z / main x | 119.8° | 0.77, 1.00, 0 |
| Cone | 0 | 2.99, 2.00, 0 | 2.00 ~ 2.00 | normal z / main x | 119.6° | 0.72, 1.00, 0 |
| Box | 1 | 0.99, 1.00, 1.99 | 0.02 ~ 1.16 | normal x / main z | 352.5° | 0.50, 0.48, 0.45 |
| Box | 0 | 1.00, 1.00, 1.99 | 0.11 ~ 1.12 | normal x / main z | 348.4° | 0.48, 0.50, 0.52 |
| Circle | 1 | 2.91, 1.96, 0 | 0.03 ~ 1.99 | normal z / main x | 119.3° | 0.81, 1.00, 0 |
| Circle | 0 | 3.00, 2.00, 0 | 2.00 ~ 2.00 | normal z / main x | 120.0° | 0.77, 1.00, 0 |
| CircleEdge | 1 | 0, 0, 0 | 0 ~ 0 | - | 0° | 0, 0, 0 |
| CircleEdge | 0 | 0, 0, 0 | 0 ~ 0 | - | 0° | 0, 0, 0 |
| SingleSidedEdge | 1 | 3.98, 0, 0 | 0.00 ~ 2.00 | normal y / main x | 180° | 0.45, 0, 0 |
| SingleSidedEdge | 0 | 3.98, 0, 0 | 0.02 ~ 2.00 | normal y / main x | 180° | 0.51, 0, 0 |
| Donut | 1 | 3.22, 2.16, 0.75 | 1.81 ~ 2.19 | normal z / main x | 119.6° | 0.77, 1.00, 0.50 |
| Donut | 0 | 3.25, 2.18, 0.80 | 1.80 ~ 2.20 | normal z / main x | 119.3° | 0.76, 1.00, 0.50 |
| Rectangle | 1 | 0.99, 0.99, 0 | 0.06 ~ 0.66 | normal z / main y | 352.6° | 0.49, 0.54, 0 |
| Rectangle | 0 | 1.00, 1.00, 0 | 0.03 ~ 0.68 | normal z / main y | 354.6° | 0.48, 0.51, 0 |

arc=360 对照（rt=1，剔除扇形角跨度影响）：

| 形状 | 三轴 extent | 径向 min~max | 占比 (x,y,z) | 结论 |
|---|---|---|---|---|
| Sphere | 3.84, 3.82, 7.57 | 0.19 ~ 3.91 | 0.49, 0.52, 0.49 | 原点居中完整椭球，z 向被 scale×2 |
| Hemisphere | 3.73, 3.92, 3.85 | 0.23 ~ 3.88 | 0.51, 0.49, 1.00 | 占 +Z 半空间，穹顶轴 +Z |
| Cone | 3.90, 3.93, 0 | 0.15 ~ 2.00 | 0.50, 0.49, 0 | 底边圆盘在 XY 平面，apex 在原点 |
| Circle | 3.95, 3.91, 0 | 0.03 ~ 1.99 | 0.48, 0.50, 0 | 圆盘在 XY 平面，法向 Z |

### 逐形状结论

1. **Sphere (0)**：arc=360 对照下原点居中完整椭球，x/y 半长约 1.9、z 半长约 3.78（scale z=2 放大）。`radiusThickness=1` 为体积填充（径向 0.19 起，向内分布）；`=0` 为外壳（径向 ≥2.0，全部落在球面上）。arc 对 Sphere 不产生角切。
2. **Hemisphere (2)**：占 **+Z 半空间**（fracZ=1，对照 mean z=1.52），穹顶轴 +Z；x/y 方向对称。rt=1 半球体填充，rt=0 半球壳（径向 ≥2.0）。
3. **Cone (4)**：发射底边在 **XY 平面**（z=0），**apex 在原点**；rt=1 填充扇形/圆盘（径向 0.07~2.0，近 apex），rt=0 为底边圆环（径向恒 2.0）。arc=120 时平面内角覆盖约 120°。30° 张角是速度方向上的扩散，零初速采样只记录底边，轴向为底边法向 Z。
4. **Box (5)**：原点居中轴向盒体，半extent (0.5, 0.5, 0.995)，即默认 box 1×1×1 再乘 scale(1,1,2)；rt=0/1 实测分布几乎无差。
5. **Circle (10)**：XY 平面圆盘（法向 Z）。rt=1 填充盘面（径向 0.03~1.99）；rt=0 为圆周线（径向恒 2.0）。arc=120 → 角覆盖约 120°。
6. **CircleEdge (11)**：本 build 下实测退化——400 颗粒子全部生成在原点（extent/径向全 0），rt=0/1 均如此；可用的圆周环等价物是 **Circle rt=0**。
7. **SingleSidedEdge (12)**：沿 **X 轴的线段**，extent ±1.99（=2×radius 2），y=z=0，原点居中；rt=0/1 无可测差异。**真实边长度 = 2×radius，沿局部 X**；不是用 radius 当长度。Wind_Blade 层 radius=0.0001，形状边本身退化，可见长度来自所赋网格 RingWind_Angled。
8. **Donut (17)**：XY 平面圆环，主半径 2，管半径由 `donutRadius`(0.2) 控制（径向 1.80~2.20），z 向管厚 ±0.4；arc=120 扇形；rt=0/1 实测径向带无明显变化（管厚固定由 donutRadius 决定）。
9. **Rectangle (18)**：XY 平面矩形片（z=0），半extent x±0.5、y±0.5，原点居中；**radius=2 不决定矩形尺寸**（尺寸来自 box/scale）；arc 被忽略（覆盖约 353°）。

### 测量备注

- 零初速零重力下所有粒子 velocity ≈ 0（velMag 全 0），方向/轴向结论由位置几何得出。
- 本 build 默认朝向：Circle/Cone/Rectangle/Donut 发射面在 XY 平面（法向 Z），Hemisphere 穹顶朝 +Z；与部分外部文档的 XZ 约定不同，以本次实测为准。
- 原始粒子明细、径向分档、角度跨度见 `shape-semantics.json` 各 `sample`/`radialBins` 字段。

## 3b. 补充分离实验（第二轮实测）

### 3b.1 SingleSidedEdge 边长决定因素（edgeLengthSweep）

固定 SingleSidedEdge，只变 radius / length，测 X 轴 extent（y/z 恒 0）：

| 组 | radius | length | xMin | xMax | X 全长 | 对照 2×radius | 对照 length |
|---|---|---|---|---|---|---|---|
| r2_l1 | 2 | 1 | -1.983 | 1.998 | 3.981 | 4.00 ✓ | 1.00 ✗ |
| r2_l4 | 2 | 4 | -1.989 | 1.998 | 3.988 | 4.00 ✓ | 4.00 ✗ |
| r1_l2 | 1 | 2 | -1.000 | 0.993 | 1.993 | 2.00 ✓ | 2.00 ✗ |
| r4_l1 | 4 | 1 | -3.998 | 3.974 | 7.972 | 8.00 ✓ | 1.00 ✗ |

**结论：线段全长 = 2×radius（半长 = radius），沿局部 X；`length` 字段对 SingleSidedEdge 边长无贡献。** 渲染端不要把 `emission.length` 当线段长度用。

### 3b.2 Cone angle 是全顶角还是半角（coneAngleTest）

Cone，radius=5、arc=360、startSpeed=2、1000 颗，按速度方向相对 +Z 轴统计半角（fracVz+=1，发射朝 +Z）：

| ShapeModule.angle | p50 | p90 | p95 | p99 | max | mean |
|---|---|---|---|---|---|---|
| 30 | 11.50 | 15.25 | 15.64 | 15.99 | **16.10** | 10.82 |
| 45 | 19.54 | 25.39 | 26.00 | 26.41 | **26.56** | 18.33 |
| 60 | 31.77 | 39.36 | 40.12 | 40.78 | **40.89** | 29.26 |

- angle=30 时实测最大半角 **16.1°（p99 15.99°）**，落在 15°（=angle/2）一侧，**不是 30°**；即 `angle` 不是直接作为半角传给速度方向。
- 三组边界值满足精确经验关系：**tan(实测半角 β) = 0.5 × tan(angle θ)**（tan 比值 0.500 / 0.500 / 0.500）。
- 渲染端映射提示：若 vendor ConeEmitter 期望半角，不能直接把 `angle` 当半角用；θ=30 对应 β≈16°。具体 vendor 映射需按上式再标定。

### 3b.3 Rectangle 尺寸来源（rectSizeSweep）

| 组 | radius | scale | extent (x,y,z) | 半extent (x,y) |
|---|---|---|---|---|
| r1_scale112 | 1 | (1,1,2) | 0.998, 0.988, 0 | 0.499, 0.494 |
| r4_scale112 | 4 | (1,1,2) | 0.994, 0.995, 0 | 0.497, 0.498 |
| r2_scale211 | 2 | (2,1,1) | 1.993, 0.986, 0 | 0.997, 0.493 |

**结论：Rectangle 尺寸与 `radius` 无关；全尺寸 = 默认 box 1×1 × `shape.scale`，半长 = scale/2**（x 向 scale=2 → 半长 0.997；y 向 scale=1 → 半长 0.495）。z=0 贴片。

### 3b.4 Donut donutRadius = 环管半径（donutTubeSweep）

Donut，主 radius=2、arc=360：

| donutRadius | 径向 min~max | 管径向半宽（实测） | z 向 extent |
|---|---|---|---|
| 0.2 | 1.827 ~ 2.198 | 0.185 ≈ 0.2 | 0.779 |
| 0.5 | 1.526 ~ 2.496 | 0.485 ≈ 0.5 | 1.927 |

**结论：`donutRadius` 就是环管半径**（管径向半宽实测与设定值一致）；主环半径由 `radius` 决定。`ShapeModule.donutRadius` 反射确认存在且可写（Single），已加入 DumpSystems 导出。

### 3b.5 Circle / Donut 的 arc 起始角

arc=120、XY 平面、参考轴 x/y（atan2(y, x)，相对 +X 逆时针）：

| 形状 | angleMin | angleMax | 覆盖 |
|---|---|---|---|
| Circle | 0.84° | 119.83° | 119.0° |
| Donut | 0.05° | 119.86° | 119.8° |

**结论：扇区从 +X 轴附近起始，逆时针扫向 +Y，覆盖约 0°~120°**（不是从 -X 或 +Y 起算）。

## 3c. 网格包围盒与材质贴图槽（第三轮实测）

### 3c.1 三个 Mesh 层的网格真实包围盒

来源：`ParticleSystemRenderer` 引用的 `Mesh.bounds`；单位为 Unity 世界单位（网格局部空间）。`worldSize` = 局部 size × 节点 lossyScale，`worldCenter` = 局部 center 经节点变换。三系统节点 lossyScale 均为 1，故 worldSize 与局部 size 相同。

| system | mesh（文件名） | guid | size（局部） | center（局部） | min | max | worldSize | worldCenter |
|---|---|---|---|---|---|---|---|---|
| Wind_Blade_Pickbook_Add | RingWind_Angled | 45c1c589d02312b4b9fdf2d8f0d5fd7b | [0.94784, 0.886199, 0.591197] | [-0.001599, 0.008257, 0.088221] | [-0.475519, -0.434843, -0.207378] | [0.472321, 0.451356, 0.383819] | [0.94784, 0.886199, 0.591197] | [-0.001599, 0.008257, 0.088221] |
| Desat_Ice_Shockwave_wide_add_Soft_1 | UV_Distorted_PolarCord | cd60a1c027a384f4c9395e289ae0d5de | [2.000, 2.000, 0.000] | [0, 0, 0] | [-1, -1, 0] | [1, 1, 0] | [2.000, 2.000, 0.000] | [0, 1, 0] |
| CS_Trail_Wind_soft | SpiralMesh | e6a4803e0db00744eb1c2247886bbf3a | [1.60053, 1.98719, 1.435748] | [0.113446, 1.000, -0.242213] | [-0.686819, 0.006405, -0.960087] | [0.913711, 1.993595, 0.475661] | [1.60053, 1.98719, 1.435748] | [0.113446, 2.000, -0.242213] |

备注：renderer 内 FBX 子资产名分别为 RingWind_Angled / Spiral / UV_Distorted_PolarCords（与文件名 SpiralMesh / UV_Distorted_PolarCord 略有差异），guid 与上表一致；api `render.mesh` 保留文件名，`meshGuid` 为稳定键。CS 网格几何局部 y∈[0.006, 1.994]，节点再上移 1。

### 3c.2 材质贴图槽（`_MainTex` / `_AlphaOverride` / `_DetailNoise` / `_DetailMask` / `_USERAMP`）

- 表中 `未绑` 表示该贴图属性存在但引用为 null；`—` 表示 shader 无此属性。`_DetailMask` 全部材质均无此属性。`_USERAMP` 全部为 0。
- 通道：`c_MainTextureChannel` / `c_MainAlphaChannel` / `c_AlphaOverrideChannel`（RGBA 选择向量，R=1/G=2/B=3/A=4）。

| system | 材质 | _MainTex (guid) | _AlphaOverride (guid) | _DetailNoise (guid) | MainAlpha / AO 通道 |
|---|---|---|---|---|---|
| 1) Character Speed Buff Loop | （空材质，内置默认） | — | — | — | — |
| DefaultHDParticleMaterial | （空材质） | — | — | — | — |
| Radial_Flare2_add | Radial_Flare2_add | flare1_flare2 (`7ea8c495…4c93c`) | 属性存在，未绑 | 属性存在，未绑 | A / R |
| FuzzAlpha | FuzzAlpha | Default-Particle（内置） | 属性存在，未绑 | Default-Particle（内置） | A / R |
| FuzzAlpha_Soft | FuzzAlpha_Soft | Default-Particle（内置） | 属性存在，未绑 | Default-Particle（内置） | A / R |
| 1 | （空材质） | — | — | — | — |
| DefaultHDParticleMaterial | （空材质） | — | — | — | — |
| Wind_Blade_Pickbook_Add | Wind_floor_chunk_add_Soft | Tx_Noise_35 (`2ab49b65…3653`) | **Gradient_Quad02** (`174d2425…6a1a`) | Tx_Noise_31 (`8c59664e…140`) | R / R |
| Desat_Ice_Shockwave_wide_add_Soft_1 | SpeedBuff_Radial_disk_add_Soft | Tx_Noise_35 (`2ab49b65…3653`) | **Gradient8.1** (`b741d9bf…28f9`) | Tx_Noise_31 (`8c59664e…140`) | R / R |
| CS_Trail_Wind_soft | Wind_Stuff_something_idk_1_add_Soft 1 | Tx_Noise_31 (`8c59664e…140`) | **Gradient_Quad02_nomipmap** (`aaf863c8…ef64`) | Tx_Noise_31 (`8c59664e…140`) | R / R |
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | Smoke_loop_flipbook_thingy_Clean_alpha_soft | Tx_Noise_18 (`d50a21db…c7dc1`) | Smoke_loop_thingy_alpha2025-05-30 (`b6a1c613…881f`) | Tx_Noise_12 (`25d16a8d…124c`) | RGB / R |

**关键结论：Wind / Shockwave / CS 三个网格层的 `_AlphaOverride` 在 Unity 侧均已绑定渐变贴图**（不是未绑）；渲染端出现的硬边方块不应归因于 override 贴图缺失，需排查 vendor 端是否采样了 override 槽位、R 通道取值与 `_USEALPHAOVERRIDE` 关键字开关。

## 4. Solo 参考帧

目录：`docs/unity-ref/1_speed_buff_loop_solo/<systemName>/`，每系统 8 帧、1024²；与全幅渲染同一 RenderAll 管线（相机方向 (0.42,0.26,1)、fov 40、自动取景），其它系统渲染器关闭并 Stop+Clear，不参与取景与模拟。

| system | 帧数 |
|---|---|
| Wind_Blade_Pickbook_Add | 8 |
| CS_Trail_Wind_soft | 8 |
| Desat_Ice_Shockwave_wide_add_Soft_1 | 8 |
| FuzzAlpha | 8 |

备注：FuzzAlpha 为单次 burst、恒定尺寸柔光片，8 帧字节相同；其余三系统 8 帧互不相同。全幅 8 帧（`docs/unity-ref/1_speed_buff_loop/`）未覆盖、未改动。

## 5. 后处理链路 / AlphaOverride 采样 / Shockwave 轴向真值（第四轮实测）

完整机读真值：`docs/unity-probe/post-pipeline.json`；下列结论均可回溯到工程文件/编辑器代码/prefab YAML/shader 导出。

### 5a. 色彩与后处理链路

- **Color Space：Gamma**（`ProjectSettings/ProjectSettings.asset` L53 `m_ActiveColorSpace: 0`；枚举 0=Gamma/1=Linear）；`m_LightsUseLinearIntensity: 0`（GraphicsSettings L62）；`useSRGBBackBuffer: 1`；HDR 显示三开关 L202-L204 全 0。
- **渲染管线**：URP，唯一管线 asset `Assets/VFXRef/URP_Asset.asset`（GraphicsSettings L41 `m_CustomRenderPipeline` GUID `9ade7faa…70274`）；renderer `Assets/VFXRef/URP_Renderer.asset`，`m_RendererFeatures: []`。
- URP asset 实际字段：`m_SupportsHDR=1`(L26)、`m_HDRColorBufferPrecision=0`(L27)、`m_MSAA=1`(L28)、`m_RenderScale=1`(L30)、`m_ColorGradingMode=0`(LowDynamicRange, L117)、`m_ColorGradingLutSize=32`(L118)、`m_DefaultVolumeProfile: {fileID: 0}`(L137，未挂默认 Profile)。asset 内**无** tonemap/bloom 字段（二者只能来自 Volume Profile）。
- **批渲场景无 Volume/PostProcessVolume**：`BatchRenderVFX.cs` L121-L124 新建 EmptyScene；代码全程未创建 Volume；673 个 prefab 中无任何 Volume 组件（`m_Profile`/`m_IsGlobal`/`Volume:` 0 命中）。
- RefCamera（L236-L243）：`clearFlags=SolidColor`，背景 `(0.02,0.02,0.03,1)`，fov 40，near 0.05 / far 400；**代码未赋值 `allowHDR`/`allowMSAA`**（取引擎默认）。目标 RT（L251）`ARGB32`、depth 24、`antiAliasing=4`，8-bit 无 HDR 位宽。
- 回读链路：L254 `Texture2D(RGBA32, mip=false)` → L665 `ReadPixels` → L666 `Apply` → L669 `EncodeToPNG`；**代码内无任何 sRGB↔Linear 转换**（对照 `CalibQuad.cs` L64 显式 `linear:false`）；Gamma 空间下 8-bit 字节直接写 PNG。
- **Exposure Fix Profile 不参与参考帧**：资产 `Assets/Piloto Studio/Shaders_Reforged/Exposure Fix Profile.asset`，自身 GUID `dc9f7a33…5d403`（`d7fd9488…15985` 是 VolumeProfile 脚本 GUID，别混淆）。组件仅一个 Exposure：`mode=FixedValue(0)`、`fixedExposure=10`、`compensation=0`；**无 Tonemapping、无 Bloom**。全工程 GUID grep：只被 6 个 Demo `.unity` 场景的全局 Volume 引用（Bloody/Bonemist/Deathice/Earth/GroundSlams/Water），**0 个 prefab 引用**；批渲从不加载这些 Demo 场景。
- **结论：参考帧没有 tonemap、没有 bloom、没有 exposure、没有任何 ColorGrading Volume。** “偏暗”不能归因于后处理；候选原因在上游：材质自发光/颜色曲线、ColorOverLifetime 颜色与 alpha、顶点色 alpha、`_AlphaOverride`×`_MainTex` alpha 乘积、Gamma 8-bit 量化、以及深色清屏背景 `(0.02,0.02,0.03)`。

### 5b. `_AlphaOverride` 采样口径（`docs/uberfxsg.hlsl`）

- UV 基准：**网格 UV0**（`IN.uv0.xy`），不是生命周期渐变坐标、也不是径向/极坐标。
- 链路行号：L1033 纹理槽 → L1034 `_AlphaOverridePanning` → L1036 `pan = time × panning` → L1039 `TilingAndOffset(uv0, tiling=(1,1), offset=pan)` → L1042/1045/1048 采样 → L1050-L1053 拆通道 → L1054 `_AlphaOverrideChannel` → L1057 `ChannelPickerAdd` → L1059-L1063 `_USEALPHAOVERRIDE` 开关 → L1075 与 MainTex alpha 相乘 → L1084 erosion → L1090 × 顶点色 A → L1102 `surface.Alpha`。
- 通道表达式（函数体 L702-L721）：`picked = saturate(dot(texel.rgba, mask))`，复制到 xxxx；本 prefab 四个材质 mask 均 `(1,0,0,0)` → **AO 标量 = texel.r**。最终 alpha：`AO_R × MainTex 通道值 × 软粒子衰减 × (1−erosion) × VertexColor.a`。
- 材质侧：`_AlphaOverridePanning=(0,0,0,0)`、AO `m_Scale=(1,1)`、`m_Offset=(0,0)`，pan=0 时 AO UV 等于 mesh UV0 原样。
- 四张贴图（wrap 全 Clamp(0)，filter 全 Bilinear(1)，sRGBTexture=1，alpha 通道恒 255，mask 取 R）：

  | 系统 | 贴图 | guid | 尺寸 | mip | 内容特征 |
  |---|---|---|---|---|---|
  | Wind_Blade | Gradient_Quad02 | `174d2425…6a1a` | 512² | 开 | 2D 径向圆盘：中心 R=255，边角 R=0 |
  | CS_Trail | Gradient_Quad02_nomipmap | `aaf863c8…ef64` | 512² | **关** | 同上径向圆盘，仅关 mip |
  | Desat Shockwave | Gradient8.1 | `b741d9bf…28f9` | 512² | 开 | **1D 纵向剖面**：列恒定，行 0→243→167→69→0 |
  | Smoke | Smoke_loop_thingy_alpha2025-05-30 | `b6a1c613…881f` | 4096² | 开 | 2D 烟团 alpha 蒙版：中心 255，边缘 0 |

- UV0 落在网格自身 0..1 象限；Clamp wrap，UV 越界钳到边缘纹素，无 Repeat 平铺。屏幕上看到的渐变形状由 mesh UV0 决定，不是按每粒子生命周期/径向生成。

### 5c. Shockwave 网格轴向（Desat_Ice_Shockwave_wide_add_Soft_1）

- 网格 `UV_Distorted_PolarCord`（`Assets/Piloto Studio/Models/UV_Distorted_PolarCord.fbx`，guid `cd60a1c0…d5de`）局部包围盒：size `[2,2,0]`、center `[0,0,0]`、min `[-1,-1,0]`、max `[1,1,0]` —— **XY 平面、z=0 零厚度**；worldCenter `[0,1,0]`。
- 节点 Transform（prefab L38839-L38853）：`localRotation` 单位四元数 `(0,0,0,1)`、Euler 提示 `[0,0,0]`、`localPosition [0,0.5,0]`、`localScale [0.5,0.5,0.5]`；**节点不带任何额外局部旋转**。
- Renderer（L43629 起）：`RenderMode=4 Mesh`、`RenderAlignment=0 View`、`NormalDirection=1`、`VelocityScale=0`、`CameraVelocityScale=0`、`LengthScale=3`、pivot `[0,0,0]`、`AllowRoll=1`。
- Shape：Sphere，`m_Rotation [90,0,0]`（L39429），scale `[0.1,0.1,0.2]`，radius 0.2，arc 360。该 90° X 旋转**只旋转发射球形状，不旋转渲染网格粒子**。
- startRotation：state 3（RandomBetweenTwoCurves），minCurve 平 0、maxCurve 平 1，rotation3D 开；api 记录 mode 3、min 0、max 0。
- **结论：扇盘朝向相机靠“网格本身 XY 轴向 + View 对齐（billboard）”实现；节点是单位旋转，不需要额外局部旋转。** 渲染端：PolarCord 圆盘放局部 XY 平面、View billboard；Emitter 的 `[90,0,0]` 属于形状模块，不要烘焙进网格朝向。

### 5d. normalDirection / velocityScale / rotOL 复核

- `normalDirection`：11/11 全部 **1**。
- `velocityScale`：11/11 全部 **0**；`cameraVelocityScale` 全部 **0**。
- `rotOL`：**没有任何系统带真动画曲线**，keys 全空。state 3（RandomBetweenTwoCurves）：Radial、CS、Smoke，但曲线均为平直常量；RotationModule 仅 Radial（L10927，state 3 平直）与 Wind（L20631，state 0、scalar 0）`enabled=1`，其余 9 个模块禁用。
- startRotation：Wind / CS / Smoke = 随机 0..2π（max 6.283185）；Desat = state 3 min 0 max 0（等效 0）；其余常量 0。

## 6. 约束核对

- 未执行任何 git add/commit；`docs/**/*.png` 均被 gitignore（已 `check-ignore` 确认）。
- 未修改 `src/`、`tools/`、`public/unity-presets/effects/`；本轮只新增 `docs/unity-probe/post-pipeline.json` 并更新本报告，未重导出 unity-api JSON。
- 所有字段值来自 Unity 运行时读取、prefab/asset YAML、编辑器代码或粒子实测统计，无估算填充。
