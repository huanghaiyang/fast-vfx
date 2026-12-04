# Missing Params 真值导出与语义口径（1) Character Speed Buff Loop）

- 预设：`Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Pickups Auras and Buffs/Character VFX/Looping Version/1) Character Speed Buff Loop.prefab`（id `1_character_speed_buff_loop`，11 个 system）
- 着色器：`Piloto Studio/UberFXSG`；HLSL 出处：`docs/uberfxsg.hlsl`
- 探针：`Assets/Editor/BatchRenderVFX.cs (VFXBatchRenderer.DumpSystems / DumpParticles)`；headless 探针只读资产；本次仅在探针 C# 内新增导出字段，未改 src/ tools/ effects/。
- 约束：0 git add/commit；未改 `src/`、`tools/`、`effects/`；Unity 探针可改；docs png 不进 git。所有参数均有 Unity API / 材质 YAML / HLSL 出处，无真值项见末尾 unsupported。

## 1. Shape orbitalOffset 与 shape 几何字段

**结论：ShapeModule 不存在 orbitalOffset。** Unity ParticleSystem.ShapeModule 公共 API 不存在 orbitalOffset 属性；prefab m_ShapeModule 序列化字段中也无该字段。轨道中心偏移属于 VelocityModule.orbitalOffsetX/Y/Z（见 velocityOL）。

- API 反射：探针 typeof(ParticleSystem.ShapeModule).GetProperty("orbitalOffset") = null；含 orbit 的公共属性列表 apiOrbitProperties=[]（11 系统一致）。
- YAML：prefab m_ShapeModule 段字段为 type/angle/length/boxThickness/radiusThickness/donutRadius/m_Position/m_Rotation/m_Scale/.../radius/arc，无 orbitalOffset。

| # | system | shape | radius | radiusThickness | position | rotation | scale | orbitalOffset |
|---|---|---|---|---|---|---|---|---|
| 0 | 1) Character Speed Buff Loop | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 1 | DefaultHDParticleMaterial | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 2 | Radial_Flare2_add | Sphere | 0.85 | 1 | [0, 0, 0] | [-90, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 3 | FuzzAlpha | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 4 | FuzzAlpha_Soft | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 5 | 1 | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 6 | DefaultHDParticleMaterial | Cone | 1 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 7 | Wind_Blade_Pickbook_Add | SingleSidedEdge | 0.0001 | 1 | [0, 0.7, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | Sphere | 0.2 | 0 | [0, 0, 0] | [90, 0, 0] | [0.1, 0.1, 0.2] | unsupported（API/YAML 均无） |
| 9 | CS_Trail_Wind_soft | Hemisphere | 0.0001 | 1 | [0, 0, 0] | [90, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | Sphere | 0.5 | 1 | [0, 0, 0] | [0, 0, 0] | [1, 1, 1] | unsupported（API/YAML 均无） |

## 2. velocityOverLifetime 完整 MinMaxCurve

- 空间枚举：0=Local，1=World
- 曲线字段：x、y、z、orbitalX、orbitalY、orbitalZ、orbitalOffsetX、orbitalOffsetY、orbitalOffsetZ、radial、speedModifier
- 曲线结构：mode；min；max；mult；keys: [[t, v, inTan, outTan], ...]
- mode 枚举：0=Constant，1=Curve，2=TwoCurves，3=TwoConstants；keys 每键 `[t, v, inTan, outTan]`。

| # | system | enabled | space | orbitalY | orbitalOffset X/Y/Z | radial | speedModifier |
|---|---|---|---|---|---|---|---|
| 0 | 1) Character Speed Buff Loop | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 1 | DefaultHDParticleMaterial | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 2 | Radial_Flare2_add | true | Local | TwoConstants [-10, 10] | [0, 0, 0] | Constant 5 | Curve [0, 0] |
| 3 | FuzzAlpha | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 4 | FuzzAlpha_Soft | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 5 | 1 | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 6 | DefaultHDParticleMaterial | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 7 | Wind_Blade_Pickbook_Add | false | Local | Constant 0 | [0, 0, 0] | Constant 0 | Constant 1 |
| 8 | Desat_Ice_Shockwave_wide_add_Soft_1 | false | Local | Constant 0 | [0, 0, 0] | Constant 25 | Constant 1 |
| 9 | CS_Trail_Wind_soft | true | Local | Constant 1 | [0, 0, 0] | Curve [0, 0] | Constant 1 |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | true | Local | Constant 0 | [0, 0, 0] | TwoConstants [1, 0.5] | Curve [0, 0] |

> 完整曲线（x/y/z、orbitalX/Y/Z、orbitalOffsetX/Y/Z、radial、speedModifier 的 mode/min/max/mult/keys）见 `missing-params.json` → `velocityOL.systems`。

### 2.1 api 注入结果

- 探针 C# `VelocityOL` 已导出全部 10 条曲线 + `space`；本次合入已落盘 api `public/unity-presets/unity-api/1_character_speed_buff_loop.json`。
- 逐字段复核（合并前备份 vs 合并后）：**changed=0，added=60，dropped=0**。既有字段取值零改动；新增 60 项 = 11×`shape.orbitalOffset` + 7 材质 × 7 个 Detail/softAlpha 字段。
- 探针重跑与已落盘 api 之间另有 24 处环境性差异（`activeInHierarchy`、未使用通道的 `startColor.min` 垃圾值、render.mesh 名称拼写），均非渲染参数，未回写覆盖既有 api。

## 3. #9 `CS_Trail_Wind_soft` 聚原点归因

- 配置：simSpace=Local；startLifetime=[0, 0.5]；startSpeed=[0, 0]；shape=Hemisphere radius=0.0001；orbitalY=1，orbitalOffset=[0,0,0]，radial 全 0。

| t | alive | posMin | posMax | posSize | velocity mean | speed mean | rotation mean |
|---|---|---|---|---|---|---|---|
| 0.2 | 2 | [-3.3e-5, 0.999919, 1.5e-5] | [3.6e-5, 0.999992, 2.5e-5] | [6.9e-5, 7.3e-5, 1.0e-5] | [0, 0, 0] | 0 | 90.75195 |
| 0.5 | 7 | [-2.4e-5, 0.999928, -6.5e-5] | [7.8e-5, 0.999973, 7.5e-5] | [0.000102, 4.5e-5, 0.00014] | [0, 0, 0] | 0 | 252.2763 |
| 0.9 | 7 | [-5.0e-5, 0.999941, -1.3e-5] | [7.3e-5, 0.999996, 4.1e-5] | [0.000123, 5.5e-5, 5.4e-5] | [0, 0, 0] | 0 | 186.7055 |

**归因：** shape radius≈0（Hemisphere radius=0.0001），发射面退化为点；不是 orbitalOffset 造成。

- orbitalOffset 角色：ShapeModule 无 orbitalOffset；VelocityModule orbitalOffsetX/Y/Z 全 0。orbitalY=1 是绕轴角速度，但粒子到旋转中心力臂≈0（发射点在中心），切向速度≈0；startSpeed=0、x/y/z=0、radial=0，故三时刻实测速度全 0。粒子只在原地自转（rotation 随生命变化），视觉展开来自 SpiralMesh 渲染尺寸，不是位置扩散。
- 速度观测：三时刻 velocity min/mean/max 与 speed 均为 0；posSize 三轴 ≤1.4e-4。

## 4. `_AlphaOverridePanning` 三槽位复核

- main（主贴图）：pan ← _MainTexturePanning（主贴图 UV 平移，×时间后加进 MainTex UV）
- alpha（遮罩）：alphaOverridePan ← _AlphaOverridePanning（alpha 遮罩 UV 平移，×时间后加进 AlphaOverride UV）
- detail（DetailNoise）：detailNoisePan ← _DetailNoisePanning（DetailNoise UV 平移，×时间后加进 DetailNoise UV）

7 个材质的 alpha 槽位 `_AlphaOverridePanning` 全部为 [0, 0]（复核一致）。

| # | material | main pan | alpha pan | detail pan |
|---|---|---|---|---|
| 2 | Radial_Flare2_add | [0, 0] | [0, 0] | [0, 0] |
| 3 | FuzzAlpha | [0, 0] | [0, 0] | [0, 0] |
| 4 | FuzzAlpha_Soft | [0, 0] | [0, 0] | [0, 0] |
| 7 | Wind_floor_chunk_add_Soft | [-1.5, 0] | [0, 0] | [1, 0] |
| 8 | SpeedBuff_Radial_disk_add_Soft | [0, 2] | [0, 0] | [0, 3] |
| 9 | Wind_Stuff_something_idk_1_add_Soft 1 | [-0.5, 0] | [0, 0] | [0, 0] |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | [0, 0] | [0, 0] | [0.04, 0.04] |

## 5. Detail 通道真值与 HLSL 公式

### 5.1 材质通道真值（YAML + 探针）

| # | material | Multiply | Additive | VertexOffset | Distortion | Disolve | DetailPan | DetailNoiseST(scale/off) | DistortionIntensity |
|---|---|---|---|---|---|---|---|---|---|
| 2 | Radial_Flare2_add | 0000 | 0000 | 1000 | 1000 | 1000 | [0, 0] | [1, 1] / [0, 0] | 0 |
| 3 | FuzzAlpha | 0000 | 0000 | 1000 | 1000 | 0001 | [0, 0] | [1, 1] / [0, 0] | 0 |
| 4 | FuzzAlpha_Soft | 0000 | 0000 | 1000 | 1000 | 0001 | [0, 0] | [1, 1] / [0, 0] | 0 |
| 7 | Wind_floor_chunk_add_Soft | 0000 | 0000 | 0000 | 1000 | 1000 | [1, 0] | [3, 1] / [0, 0] | 0.1 |
| 8 | SpeedBuff_Radial_disk_add_Soft | 0000 | 0000 | 0000 | 1000 | 1000 | [0, 3] | [1, 0.2] / [0, 0] | 0.1 |
| 9 | Wind_Stuff_something_idk_1_add_Soft 1 | 0000 | 0000 | 0000 | 1000 | 1000 | [0, 0] | [1, 1] / [0, 0] | 0 |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | 0000 | 0000 | 1000 | 1000 | 1000 | [0.04, 0.04] | [5, 5] / [0, 0] | 0.03 |

### 5.2 HLSL 属性与行号（主 fragment 块）

- `_DetailNoise`：L428 TEXTURE2D 声明；L407 TexelSize；采样 L755(vertex)/L830(fragment)
- `_DetailNoise_ST`：L408 CBUFFER；= _DetailNoise texenv m_Scale/m_Offset，经 GetTransformedUV 作用于 DetailNoise UV
- `_DetailMultiplyChannel`：L411；L914 读取，L919–938 乘到 base RGB
- `_DetailAdditiveChannel`：L413；L939 读取，L941–953 加到 base RGB
- `_DetailVertexOffsetChannel`：L415；L761 读取，L764–779 顶点偏移
- `_DetailDistortionChannel`：L409；L835 读取，L838–841 选 DetailNoise 通道乘 _DistortionIntensity
- `_DetailNoisePanning`：L418；L746/L824 读取，×时间后加进 DetailNoise UV
- `_DetailMask`：HLSL 未声明（无 TEXTURE2D/CBUFFER），7 材质 texenv 均未绑定 → unsupported

### 5.3 Detail 各阶段公式

**顶点偏移（vertex）** — L743 绑定 _DetailNoise；L746 取 _DetailNoisePanning；L748 pan×time；L749–751 TilingAndOffset；L755 采样；L761 取 _DetailVertexOffsetChannel；L764 ChannelPickerClamped；L774 选中 RGB × uv1.b；L776 × ObjectSpaceNormal；L778 ObjectSpacePosition + 偏移；L779 description.Position

> posOS += ObjectSpaceNormal * uv1.b * SaturateClamped(DetailNoise.rgba · _DetailVertexOffsetChannel).rgb

**UV 扭曲（fragment）** — L821–830 重采样 DetailNoise；L835 取 _DetailDistortionChannel；L838 ChannelPickerClamped；L839 取 _DistortionIntensity；L841 通道值 × intensity；L843 与 uv1.rg 合并；L844–848 _USEUVOFFSET 分支；L850 主 UV = uv0 + offset；L857 采样 MainTex

> distort = SaturateClamped(DetailNoise.rgba · _DetailDistortionChannel).rgba.xy × _DistortionIntensity；offset = _USEUVOFFSET ? (uv1.rg + distort.xy) : distort.xy；mainUV = uv0 + offset

**Detail 乘（fragment）** — L914 取 _DetailMultiplyChannel；L919–926 通道掩码求和>0 分支；L928 channelVec·DetailNoise；L933 Saturate(_MultiplyNoiseDesaturation)；L936 掩码全 0 时取白(1,1,1)；L938 baseRGB × Dmul

> Dmul = (sum(chMul) > 0) ? Saturate(DetailNoise.rgba · chMul, desat) : 1；C_mul = C_ramp × Dmul

**Detail 加（fragment）** — L939 取 _DetailAdditiveChannel；L941 channelVec·DetailNoise；L951 Saturate(0)；L953 C_mul + Dadd

> Dadd = Saturate(DetailNoise.rgba · chAdd)；C_add = C_mul + Dadd

**`_USEUVOFFSET` / `GetTransformedUV` 与 Detail 的关系** — L844–848 #if defined(_USEUVOFFSET)；DetailNoise 采样 L755/L830 均经 GetTransformedUV（应用 _DetailNoise_ST）

> _USEUVOFFSET 只决定扭曲 offset 是否叠加 uv1.rg，不控制 DetailNoise 采样；DetailNoise 的 ST/平移由 _DetailNoise_ST 与 _DetailNoisePanning 独立决定。GetTransformedUV 即贴图内置 ST（tiling/offset）变换。

### 5.4 RGB 精确乘加顺序

| 步 | 行号 | 操作 | 输出 |
|---|---|---|---|
| 1 | L857 采样 MainTex；L862 ChannelPicker；L869 Saturate(desat) | MainTex RGBA → _MainTextureChannel(ChannelPicker) → Saturate(desat) | C0 |
| 2 | L873–901 | Last/Mid/White 三段 ramp remap，按 MiddlePointPos 与 C0 Lerp | C_ramp |
| 3 | L914–938 | DetailMultiply：C_mul = C_ramp × Dmul（掩码全 0 时 Dmul=1，不乘） | C_mul |
| 4 | L939–953 | DetailAdditive：C_add = C_mul + Dadd（无额外 saturate；Dadd 内部已 Saturate） | C_add |
| 5 | L954–958 | _USERAMP ? C_ramp : C_add | C_rampOn |
| 6 | L960 | × VertexColor.rgb | C_vcol |
| 7 | L967–970 | × (uv0.b + 1) | C_uvb |
| 8 | L973–991 | Fresnel：lerp(C_uvb, FresnelColor×vcolBranch, saturate(fresnel)×_FresnelScale) | C_final |
| 9 | L1085–1092 | RGB ×= A_final.xyz（A_final = erosion × VertexColor.a） | surface.BaseColor L1101 |

- Saturate 说明：Detail 乘/加通道各自在 ChannelPicker/Desaturation 节点内 saturate；最终 RGB 链无全局 saturate；alpha 链除 erosion 分支外无额外 saturate。

## 6. `_UseSoftAlpha` / soft fade

**门控：** keyword _USESOFTALPHA（pragma L66；#if defined(_USESOFTALPHA) L1078）。浮点 _UseSoftAlpha 未被 HLSL 引用（inspector 镜像），不作为门控。

| # | material | keyword `_USESOFTALPHA` | `_UseSoftAlpha` 浮点(YAML) | `_SoftFadeFactor` |
|---|---|---|---|---|
| 2 | Radial_Flare2_add | false | 0 | 0.33 |
| 3 | FuzzAlpha | false | 0 | 0 |
| 4 | FuzzAlpha_Soft | true | 1 | 1 |
| 7 | Wind_floor_chunk_add_Soft | true | 0 | 3 |
| 8 | SpeedBuff_Radial_disk_add_Soft | true | 0 | 3 |
| 9 | Wind_Stuff_something_idk_1_add_Soft 1 | true | 0 | 3 |
| 10 | Smoke_loop_flipbook_thingy_Clean_alpha_soft | true | 1 | 0.297 |

- 函数：SG_SoftParticle_18a1e76f... L679；场景深度 Unity_SceneDepth_Eye_float L639
- 输入：深度 sceneDepth = SHADERGRAPH_SAMPLE_SCENE_DEPTH(NDCPosition.xy)，L682；LinearEyeDepth L643/647；粒子深度 particleEyeZ = 1/(_ZBufferParams.z×screenPos.z/w + _ZBufferParams.w)，L685（EyeZW 自定义函数）；bias _DepthFadeBias = _SoftFadeFactor，L690
- 公式：diff = sceneDepthEye - particleEyeZ（L687）；fade = clamp(diff / max(0, _SoftFadeFactor), 0, 1)（L690–694）；A_soft = fade × A（L1077）；gate L1078–1082
- 输入类型：场景深度纹理（soft particle 深度差），不是相机距离衰减。
- 是否需要深度纹理：**true**
- 可行性：我方当前 WebGL/WebGPU 管线无场景深度纹理/深度 prepass，无法复现该 soft fade；需先接入后台深度缓冲（或深度采样节点）后才能实现。未接深度前，softAlphaKeyword=true 的材质应按 A_soft=A（跳过 fade）处理。

## 7. Distortion 字段映射修正（仅文档，未改 tools/effects）

- 现状：`tools/unity-apply-api.mjs` L477 — `distort: m.f_DistortionEnable ?? 0`
- 问题：把强度错挂到 enable 开关；f_DistortionEnable 在本批全 0，导致 distort 恒落 0，f_DistortionIntensity 的 0.1/0.03 未被消费。

| 我方字段 | 真值来源 | HLSL 出处 | 说明 |
|---|---|---|---|
| distort（扭曲强度） | f_DistortionIntensity ← YAML _DistortionIntensity | L410 CBUFFER；L839 读取；L841 乘到 DetailDistortionChannel 选中的 DetailNoise 值 | 这是真正的扭曲强度标量。 |
| distortEnable（可选标志） | f_DistortionEnable ← YAML _DistortionEnable | HLSL CBUFFER/代码 0 处引用（grep 0 命中） | inspector 启用开关；编译后变体未接该分支。7 材质全 0。可作为元数据保留，不能当强度。 |
| distortOnly（可选标志） | f_DistortionOnly ← YAML _DistortionOnly | HLSL 0 处引用 | inspector “仅扭曲、不叠加颜色”开关；7 材质全 0，本批无真值启用。 |
| distortChannel | c_DetailDistortionChannel ← YAML _DetailDistortionChannel | L409；L835/L838 选 DetailNoise 通道 | 扭曲采样通道权重。 |

## 8. Unsupported / 无真值清单

| 项 | 状态 | 原因 |
|---|---|---|
| ShapeModule.orbitalOffset | unsupported | 公共 API 无此属性，prefab m_ShapeModule 序列化字段也无；轨道中心偏移在 VelocityModule.orbitalOffsetX/Y/Z（已导出）。 |
| _DetailMask 贴图槽 | unsupported | HLSL 未声明 _DetailMask 采样器/CBUFFER；7 材质 texenv 均未绑定（api detailMask=null）。 |
| _DetailVertexOffsetChannel 顶点偏移（部分材质） | unsupported | 通道绑定存在，但我方顶点阶段未实现 Detail 噪声顶点位移；#7/#8/#9 通道为 0000（本就关闭），#2/#3/#4/#10 为 R 通道。需顶点噪声位移管线才能落地。 |
| _UseSoftAlpha 浮点开关语义 | unsupported | HLSL 未引用 _UseSoftAlpha；门控只认 keyword _USESOFTALPHA。YAML 浮点（#4/#10=1，#7/#8/#9=0）仅为 inspector 镜像，不能作为着色分支依据。 |
| _DistortionEnable / _DistortionOnly 编译期分支 | unsupported | HLSL 未声明、未引用；仅存于材质序列化浮点。本批全 0，无可观测真值行为。 |
| soft fade（soft particle 深度衰减）运行时复现 | unsupported | 需要场景深度纹理/深度 prepass；我方管线当前无深度采样。 |
| Inspector-only 浮点经 API 读取 | unsupported | m.HasProperty 对未进 shader 声明的浮点返回 false，探针 GetFloat 取不到；本批 _DistortionEnable/_DistortionOnly/_UseSoftAlpha 只能从材质 YAML 读取，已在 yaml 段记录。 |

## 附：探针/产物位置

- 已落盘 api：`public/unity-presets/unity-api/1_character_speed_buff_loop.json`（仅新增字段，既有取值未改）
- 本文件配套机器可读真值：`docs/unity-probe/missing-params.json`
