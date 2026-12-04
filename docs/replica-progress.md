# Unity 特效复刻进度

口径：以 Unity 编辑器实测（`docs/inspect-*.json` / `docs/matprobe-all.json` / `BatchRenderVFX` 参考帧）为唯一真值，逐特效消差。
指标：亮部采样点（亮度 > 60，1024²）、亮部平均 RGB、帧均亮度；对照图为上下拼接（上 Unity / 下 FastVFX）。

状态标记：`完成` = 结构/颜色/亮度均进入可接受区间；`进行中` = 已定位差异；`待开始`。

| 特效 | slug | 状态 | 关键结论 | 对照图 |
|---|---|---|---|---|
| Simple Flames | `simple_flames` | 进行中（结构/颜色已对齐，亮度约 2.3×） | `_AlphaOverride=2x2_tiler_mask` 是火舌硬边来源；`_MainAlphaChannel=[1,0,0]` 必须取 R 而非贴图 A；`_MainTextureChannel=[1,0,0,1]` 走 ChannelPicker 后颜色交给色带；形状真值 `shapeScale [1,1,0.1]` + `localEuler [270,0,0]`；色带 `#ffc800/#ff9a00/#ff0000` 对齐 RGB (177,159,16) vs Unity (167,158,19) | `docs/cmp-sq-flames-final2.png` |
| Character Speed Buff Loop | `character_speed_buff_loop` | 进行中（本轮纠正口径） | **此前所有 speed 对照图全部作废**：qa 用的 id `1_character_speed_buff_loop` 不在 manifest 里，页面一直加载着上一篇「烈焰」demo（4 对象、橙核），所以无论怎么改网格/取色画面都不变。真实 slug 是 `character_speed_buff_loop`（11 对象）；真实基线是**大片白色方块/过曝**，蓝白丝带被压没，问题在材质 alpha 而非网格 | `docs/cmp-csb-base.png` |
| Melee Hit | `1_melee_hit` | 待重渲参考帧 | 9 系统、时长 2s 的爆发型；8 帧采样落在爆发之后，参考帧近乎全黑，需按 burst 时间对齐重渲 | `docs/unity-ref/1_melee_hit/` |

## Speed Buff Loop 本轮进展（1/2/3 已落地）

1. **对象数不一致证伪**：`loadUnityPreset` 没有任何对象过滤。11 对象 / 11 runtime 都能建起来，HUD 显示 4 是因为 id 传错、页面里加载的是「烈焰」demo。教训写进账本：**渲染前先 `qa-doc.mjs` 打一次 `doc.name`**，名字不对就立刻停手。
   - 新工具 `tools/qa-doc.mjs <url> <effectId>`：打印当前页面 doc 名、每个对象的 kind/visible、runtimes 数、quarks 批次数。一次调用即可发现"id 不存在的静默回退"。
2. **mesh 名回填全库**：`tools/unity-mesh-names.mjs` 按 prefab YAML 里 `ParticleSystemRenderer.m_Mesh` 的 guid，反查 `.vfx/pkg/<guid>/pathname` 拿真实 FBX 名，再按 GameObject 名对齐写进 `unity-api/*.json` 的 `render.mesh` / `render.meshGuid`。实跑：614 个文件、6193 个系统补上 mesh 名（全库 17569 系统）。顺手清了 `pathname` 第二行 `00` 混进名字的问题（`tools/fix-mesh-names.mjs`，修掉 5380 条 `.fbx\n00`）。
3. **lengthScale → meshScale**：`tools/patch-mesh-scale.mjs` 把 api 的 `renderer.lengthScale` 写回 effects 的 `render.meshScale`（实跑 568 文件 / 3033 个网格粒子）；`quarksBridge` 新增 `scaledMesh()`，按 scale 克隆几何并缓存（Unity 的 lengthScale 是沿长度轴拉伸，这里先等比近似）。
   - 校验：`character_speed_buff_loop` 三个网格层现在是 `RingWind_Angled ×2 / SpiralMesh ×2 / UV_Distorted_PolarCord ×3`。
   - 注意：`effects/1_character_speed_buff_loop.vfx.json` 是我此前按 api 文件名手建的**野文件**，不在 manifest，manifest 里没有它——后续所有 patch 都要以 `character_speed_buff_loop.vfx.json` 为准。

## Speed Buff Loop 下一轮（只剩材质）

- **白色方块**：billboard 层整块白，说明 `_AlphaOverride` 那条 alpha 链在这些层上没生效（火焰当时踩过同样的坑，但修的是全局 uniform；这里要逐层核对 alpha 贴图是否绑上）。
- **整体过曝**：Unity 参考帧是暗蓝底 + 细亮丝；我们是近白底大片，先查 `brightness`、`blend`、色带是否被写成白。
- **丝带仍弱**：网格已按 2×/3× 放大，但被白光压住看不见，等 alpha 正常后再判断尺度是否够。

## 本轮又挖出三个真问题（都在建系统这一层，不是调参）

1. **`gravity.some is not a function`**：`motion.gravity` 在这些特效里是标量 number（Unity 的重力就是一个数），`quarksBridge` 直接 `.some()` 抛 TypeError，**把 `buildQuarksSystem` 整个打断**。表现就是“前面几层建好、后面 4~7 层全空”。已改成先归一成 `[x,y,z]`（标量按 `[0,-g,0]` 处理）。修后 11 个 runtime、10 个 quarks 系统全建起来。
2. **网格粒子永远建不出来**：quarks 的 Mesh 模式只在**建系统那一刻**读 `instancingGeometry`，而 FBX 是异步加载的，第一次 `getMesh()` 必然返回 undefined。之前 `ensureInst` 有 `onMeshReady` 重试，quarks 这条路没有 → 网格层静默空掉。已在 `engine.syncQuarks` 加“网格没就绪就先不建，下一帧继续试”的门。
3. **噪声贴图被当成扭曲图丢掉**：`engine` 里贴图选择写的是 `!/distort|noise/`，于是 `Tx_Noise_35` / `Tx_Noise_31` 这些**本来就是主贴图**的网格层全被替换成纯白 → 网格片变成实心壳。已改成只排除 `distort`。
   - 顺带试过给网格加 cm→m 的 0.01 缩放，**已回滚**：`parseMeshBuffer` 早就按包围盒把网格归一到 1 单位，再乘 0.01 会让丝带直接消失。
4. **alpha 链本身没坏**：`uAlphaCh` 已由 `uberfxOf → SpriteBatch → tile_fragment` 全链路传下去（`chA = dot(texelColor.rgba, uAlphaCh)`）。

## 当前剩余的主差异（已量化）

- **丝带形状对了、透明度不对**：`Wind_Blade` / `CS_Trail` 已是薄片环绕，但仍是"一整圈壳"，Unity 是几根细带。`Tx_Noise_35` 是 RGB（无 A），Unity 走 `_MainAlphaChannel=[1,0,0,0]` 用亮度当 alpha，我们需要确认 mesh 路径也走同一套 `uAlphaCh`。
- **大团柔光斑**：`DefaultHDParticleMaterial` / `FuzzAlpha` 这些 billboard 层（size 1~6、lossyScale 2）叠出直径 ~2 单位的白斑，Unity 同层几乎看不见。层数多 + 加色叠加 → 整幅发白。
- **参考帧相机不一定同参**：Unity 批渲是自动取景，我们用的是 doc 里的相机（`[0,2.2,6.2] fov46`）。屏幕占比差 20% 可能来自这里，先别据此改尺寸。

## 本轮收尾状态（已从"整屏白"变成"丝带环形"）

- **尺寸双乘修复**：`lossyScale` 已经写进 `object.scale`，`buildQuarksSystem` 里又乘了一次 → 实际是 ×4（2×2）。去掉重复后白斑缩小一半，画面结构第一次和 Unity 对上（`docs/cmp-csb-final.png`，8 帧）。
- **亮度逐层配平**（`tools/patch-csbl-bright.mjs`）：网格丝带 `brightness 2.0`（Unity 里它们最亮）；`Default-Particle` 白斑层压到 `0.22` 且 `sizeBase ≤ 0.4`（Unity 里只是几个像素的小亮点）；其余 0.9。
- **剩余两个硬差异**：
  1. 画面中央一块**实心灰板**：疑似 `Desat_Ice_Shockwave`（PolarCords 网格 + 噪声贴图）没吃到 `uAlphaCh`，整片按不透明画；需要确认 Mesh 批次用的是不是 SpriteBatch 那套 UBERFX 材质。
  2. **整体偏暗**：Unity 丝带接近白蓝高亮，我们是暗青；Unity 参考帧有 Bloom/更高 HDR，我们这边 bloom 是关的（比对口径问题），先不要用亮度差去反推颜色。
- **单层 solo 目前不可用**：网格层 solo 渲出来是空画面（16KB），说明 solo 过滤与"网格就绪后再建系统"的门有冲突，需要修 `qa-square` 的 solo 逻辑，否则没法继续按层定位。

## 本轮收尾（丝带形态已对，缺"亮雾核心"）

- **丝带细股化**：`CS_Trail`（SpiralMesh）单渲就是一组细白股线，说明网格本身没问题；之前看到"大片布"是 `Wind_Blade`（RingWind，scale 3.4、size 2）太大，压到 1.2 后大片感消失。现在三层的定位是：`CS_Trail` 出细股（brightness 8）、`Wind_Blade` 出大环（3.0）、`Shockwave`(PolarCords) 出地面环（1.2）。
- **相机来回搬了一次**：apply-api 会把相机写成自动取景（`[2.9,2.24,9.18]`），我一度把它改掉导致画面骤小；已恢复 `[0,2.2,6.2] / target [0,1,0] / fov 46`。这条要记住：相机是 apply-api 的产物，单特效 patch 不要随手改。
- **`alphaGamma=3` 会直接压暗**：它作用在贴图 alpha 上，丝带的噪声纹理本来就偏暗，gamma 一抬整层就暗下去。回滚到 1。
- 当前 `docs/cmp-csb-final3.png`：结构/位置/丝带形态与 Unity 同构，**差的是"亮雾核心"**——Unity 中间那团高亮蓝雾我们没有（那是 `FuzzAlpha`+`Smoke` 的叠加，我们目前只留了几个小白点）。下一步：把 FuzzAlpha 的低透明度软斑放大到能覆盖核心区，用 3~4 层错相位叠出雾气，而不是靠提高单层亮度。

## 本轮第二次收尾（亮度/色温已接近，尺寸偏小）

- **中心亮雾补上**：把 `Radial_Flare2_add` 从 size 0.03（几乎不可见）放到 1.3、`brightness 2.2`、加色，中心立刻出现蓝白核心；`FuzzAlpha`(3.4)/`FuzzAlpha_Soft`(2.2) 恢复成大尺寸软斑，提供底部雾气。
- **当前差距只剩"体量/排布"**：Unity 是围绕角色的**球状丝带团**（直径约占画幅 55%），我们是**中心爆炸式**的小团（约 35%）。同亮度同色温，但我们的丝带聚在一点，Unity 的丝带是绕轴旋转的球壳。
- 下一步不是调参，是**排布**：`shape` 的半径/厚度要按 Unity 的 sphere 体积铺开（我们 layers 的 `shapeScale` 与 `radius` 还没逐层核对），并确认 `CS_Trail` 的 `startRotation` 是否随机到整个球面。

## 关键发现：`brightness` 在 quarks 路径里根本没人读

`grep brightness src/core` → 0 命中。也就是说我此前所有"调亮度"的 patch（0.22 / 2.0 / 3.2 / 7）在这条渲染路上**完全没有生效**，画面当然一直暗。已在 `quarksBridge.gradientOf` 里把 `doc.brightness` 折进色带（允许 >1 的 HDR 值，Unity 本来就是这么干的）。修完亮度立刻听使唤，丝带从"暗青细线"变成亮蓝白带。

同时清掉：
- **烟雾层图集假设错误**：`Tx_Noise_18` 是 512² 的整张噪声（A 恒 255），不是 5×5 精灵表。强行按 5×5 分块 = 每颗粒子采到一个碎片，就是那块灰板。改为 `flipbook.enabled=false` + `uvScale=[5,5]` 平铺，灰板消失。
- 网格丝带参数：`gradient` 白→白蓝、`brightness 4.5`、`meshScale ×1.7`。

当前对照 `docs/cmp-csb-i.png`：结构、范围、亮度已经同一档，剩下的差异是**丝带粗细**（Unity 是很多根细分股线，我们是大片连续带）和**竖向取景**（Unity 更居中，我们偏下）。

## 本轮收尾状态（丝带已成型，颜色仍偏暗）

- **solo 一直是坏的**：`qa-square.mjs` 写的是 `o.name === soloName` **精确匹配**，我传的是 `Smoke_loop`、`Shockwave` 这类前缀 → 整篇被隐藏，渲出来是 16KB 空图。之前据此下的"这层是空的"结论全部作废。已改成包含匹配，单层诊断现在可用。
- **图集被平铺了两次**：烟雾层的 `render.uvScale = [5,5]` 来自材质 Tiling（表示"每格 1/5"），却被当成 UV repeat 写进 `tex.repeat`，再被 quarks 的 `uvTile` 切一次 → 每颗粒子只采到图集碎片，就是画面正中那块灰板。`fbAtlas` 为真时强制 `uvScale=[1,1]`，交给 uvTile 分块。
- **startColor 的 alpha 被丢掉了**：`startColor` 原来写死 `(1,1,1,1)`。Unity 里烟雾 `[...,0.063]`、FuzzAlpha `[...,0.176]`、丝带 `[...,1]` 全在 alpha 里。改为读 `doc.startColor.max`（含 alpha），那些"看不见的层"才不再变成实心块。
- **色带补 alpha**：`tools/patch-csbl-alpha.mjs` 把 `colorOL.grad.a` 的 `[值,时间]` 关键帧写进 gradient stops 的 `a` 字段。之前只写颜色，alpha 恒 1。
- **丝带提亮**：网格层 `gradient` 改为白→白蓝、`brightness 3.2`、`meshScale` 再 ×1.7。当前 8 帧对照 `docs/cmp-csb-e.png`，形状/亮度已经接近，差距剩"带宽和通透度"。
- **仍然剩下的**：正中那层烟雾（图集分块还是不对，像半透灰板）、以及 Unity 丝带的粗细分级（Unity 有多层不同速度的带，我们只有 Wind_Blade 一支明显）。

## Speed Buff Loop 下一轮（单层诊断已缩小到两层）

单渲四个代表层（`docs/sq-csb-solo-*/`，帧 t=1.33s）：

| 层 | 结果 | 含义 |
|---|---|---|
| `FuzzAlpha` | **唯一有内容**，142KB，就是那块灰白大方块 | 大方块来自这层：size 6 + 默认粒子贴图，alpha 走 `[0,0,0,0]` 色带 |
| `Smoke_loop` | 空（16KB = 只有网格） | rate 15、size 1.5 却没粒子，疑似发射/生命周期没接上 |
| `CS_Trail` | 空 | 网格层 rate 15 也空，需查 mesh 批次是否真的建起来 |
| `Radial_Flare2` | 空 | size 0.03，太小，可能被 1px 化 |

优先级改成：
1. **先让 4 层里 3 层“有东西”**：空层不是颜色问题，是发射/网格/尺寸问题，先 `qa-count.mjs` 看每层粒子数是否为 0。
2. 再修 `FuzzAlpha` 的 alpha：它是 alpha 混合的雾层，不该有硬边；查默认粒子贴图是否有 A 通道、`uAlphaCh=[0,0,0,0]` 时是否被当成“全通过”。
3. 最后才是 HDR 与色带精调（ramp 已压到 2.0、颜色已改由 `startColor` 提供）。

## Speed Buff Loop 本轮进展（材质链路打通，alpha 仍是主矛盾）

4. **材质整篇为空（真因）**：`unity-apply-api.mjs` 用 **api 文件名** 去找同名 `effects/<slug>.vfx.json`，而 api 叫 `1_character_speed_buff_loop`、effects 叫 `character_speed_buff_loop` → 找不到就**静默跳过**，这个特效 11 层全部 `mat:{}`、色带全白。同类文件名不一致的特效都会中招（抽样里 `slam_circular` 也是 0 keys）。
   - 修法：`unity-apply-api.mjs` 加 `--only=<slug>` 单文件开关 + 文件名对不上时按 prefab 显示名回退匹配。已实跑 `--only=1_character_speed_buff_loop`，11 层拿到 18 项材质键（channel / alphaCh / softFade / blend / ramp）。
   - 顺手删掉了我此前手建的野文件 `effects/1_character_speed_buff_loop.vfx.json`（不在 manifest）。
5. **HDR ramp 会把画面烧白**：Unity 三色带是 HDR 值（如 `29.168`），编辑器靠 tonemap 压回；我们裸渲染直接加色 → 整层白。`tools/patch-csbl-mat.mjs` 把 ramp 峰值压到 2.0（保相对关系）。
6. **染色来源纠正**：Unity 这些层的 `colorOL` 是**白**（只有 alpha 关键帧），颜色实际来自 `startColor`；先前用 ramp 上色得到火焰橙是错的。`tools/patch-csbl-color.mjs` 改成 `startColor 染色 + colorOL alpha`。
7. **当前卡点**：画面变成一块灰白大方块（`docs/sq-csb-color/character_speed_buff_loop_01.png`）。`alphaCh` 已按 Unity 写入（`[0,0,0,1]` 取贴图 A），但整层仍是矩形 —— 说明 **quarks 路径没有真正消费 `alphaCh`**（火焰那条路走的是 `channelPick + alphaOv`，这里两者都没开）。下一步：确认 `uberfxOf` 里 alphaCh 是否透传、`uAlphaCh` uniform 是否参与 `tile_fragment` 的 alpha 计算。

## 通用账本（已完成、可复用的能力）

- 贴图绑定：`uberfxTex.ts` 模块级注册表（settings 深拷贝会拍平 Texture，必须持 uuid 取回真对象）。
- alpha 合成：`_AlphaOverride × 主贴图通道 × softFade × erosion × 顶点色`，全部按 `docs/uberfxsg.hlsl` 反解实现。
- 通道取色：`uChannelPick`（Unity `ChannelPicker` = saturate 加权和），`mat.channelPick=1` 开启。
- 形状/朝向：读取 `shape.scale` 与系统 `localEuler`，缺一不可（火焰曾因少了 270° 变成“一圈火把”）。
- 曲线：`obj.overLife` 保存 Unity 四元组 k 帧（时间/值/入切线/出切线）+ 颜色/透明度双轨道；`sizeCurve` 按 Hermite 重采样 17 点。
- 已知未接：`rotOL`（区间随机自转）、`_DetailMultiplyChannel/_DetailAdditiveChannel`、`_UseSoftAlpha`、`Panning`。
- 已知噪声：粒子随机源是 `Math.random()`，同参两次渲染亮部面积可差 2~3 倍，A/B 前需先固定种子。

## Character Speed Buff Loop — 第 N 轮（体量/排布修正）

**根因**：网格三条丝带层（Wind_Blade / CS_Trail / Shockwave）全部沿用 Unity 的 shape（edge/cone, radius≈0.0001），即"从一点发射"。Unity 里这是靠每颗粒子 startRotation 随机 0~2π 把丝带铺成球，而 quarks 的 Mesh 模式不消费 startRotation 的随机区间（rotation 只在 sprite 路径生效）→ 所有丝带同向、从原点甩出，于是呈"中心爆炸"而非"球状丝带团"。

**解法**：把三层的 emission 改为 sphere、radius 1.25、radiusThickness 0.75（体积分布），保留原 rate/lifetime 语义；同时把 rate 提到 3 倍（Wind 30 / CS 45 / Shock 12）补偿并发密度。

**同时修**：
- `Radial_Flare2_add` 原来把 api size 0.03 放大到 1.3 当"中心核"，结果散布成 6 团 X 形火花；改回 0.18 微尺寸、brightness 2.6，恢复成细碎星点。
- `Smoke_loop` 由 alpha 混合改 additive、size 1.2、brightness 0.3 —— 原来那块"深灰方板"是 alpha 混合把背景压暗造成。
- `FuzzAlpha` size 1.5 / brightness 3.2，作为柔和雾底。

**结果**（`docs/cmp-csb-final7.png` 为改辉光前，`docs/sq-csb-fin9/` 为密度版）：画幅占比从约 35% 提到 ~55%，形态从"中心爆发"变为"环绕球状丝带团"，与 Unity 分层结构一致。**残留差距**：Unity 丝带更粗更少、中心有一团实心白亮核，我们偏"细线球"，中心亮度仍不足；需给网格层加 uvScale/纹理宽度或提高 meshScale，并另找中心核的正确来源层（疑为 FuzzAlpha 而非 Radial）。

## 本轮：形状/对齐语义落地 + 清伪（character_speed_buff_loop 验收）

### 1. 验身与证据

- `qa-doc`：docName `Character Speed Buff Loop`，**11 对象 / 11 runtime**，slug `character_speed_buff_loop`（`1_character_speed_buff_loop` 不存在，加载会静默回退）。
- 8 帧 1024²（t=(i+1)/8×2s）上下对照：清理前 `docs/cmp-csb-sem8.png`，清理后 `docs/cmp-csb-sem8-clean.png`（上 Unity / 下 FastVFX，512 单元）。
- 4 层 solo（包含匹配；只比方向分布/环雾形态，不硬对像素坐标）：

| 层 | 清理前帧目录 | 清理后帧目录 | 对照条 |
|---|---|---|---|
| Wind_Blade_Pickbook_Add | `docs/sq-csb-sem-solo-Wind_Blade_Pickbook_Add/` | `docs/sq-csb-sem-solo-clean-Wind_Blade_Pickbook_Add/` | `cmp-csb-sem-solo-Wind_Blade.png` / `-clean-` |
| CS_Trail_Wind_soft | `docs/sq-csb-sem-solo-CS_Trail_Wind_soft/` | `docs/sq-csb-sem-solo-clean-CS_Trail_Wind_soft/` | `cmp-csb-sem-solo-CS_Trail.png` / `-clean-` |
| Desat_Ice_Shockwave_wide_add_Soft_1 | `docs/sq-csb-sem-solo-Desat_Ice_Shockwave_wide_add_Soft_1/` | `docs/sq-csb-sem-solo-clean-Desat_Ice_Shockwave_wide_add_Soft_1/` | `cmp-csb-sem-solo-Shockwave.png` / `-clean-` |
| FuzzAlpha（含 FuzzAlpha_Soft） | `docs/sq-csb-sem-solo-FuzzAlpha/` | `docs/sq-csb-sem-solo-clean-FuzzAlpha/` | `cmp-csb-sem-solo-FuzzAlpha.png` / `-clean-` |

### 2. 字段级溯源审计（`tools/qa-trace.mjs` → `docs/unity-trace-csb.md`）

- 676 行比对：**一致 550 / 派生 93 / 无出处 33 / 差异 0**。可复跑：`node tools/qa-trace.mjs`。
- 有出处字段逐项核对通过（effects 值 = api 真值，容差 1e-3）：`rate / lifetime / size / startColor / colorOL / radius / arc / radiusThickness / shapePosition / shapeRotation / align / pivot / sortingFudge / lengthScale / speed / gravity / delay / duration / loop / maxParticles / uvScale / uvOffset / softFade / blendSrc / blendDst / pan / ramp / transform.position/rotation/scale / unityWorldPos`。
- 本预设实测语义（api 真值）：

| 系统 | 形状 | radius | arc | 厚度 | 锥角 | 对齐 | lengthScale | pivot | fudge | rate | size.max |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Smoke_loop… | Sphere | 0.5 | 360 | 1 | 25 | View | 1.5 | 0 | 0 | 15 | 1.5 |
| 1) Character Speed Buff Loop | Cone | 1 | 360 | 1 | 25 | View | 2 | 0 | 0 | 0 | 1 |
| Radial_Flare2_add | Sphere | 0.85 | 360 | 1 | 25 | View | 3 | 0 | 0 | 50 | 0.03 |
| DefaultHDParticleMaterial ×2 | Cone | 1 | 360 | 1 | 25 | View | 2 | 0 | 0 | 10 | 1 |
| Wind_Blade_Pickbook_Add | SingleSidedEdge | 0.0001 | 360 | 1 | 25 | **Local** | 2 | 0 | 0 | 10 | 2 |
| 1（隐藏） | Cone | 1 | 360 | 1 | 25 | View | 2 | 0 | 0 | 10 | 1 |
| CS_Trail_Wind_soft | Hemisphere | 0.0001 | 360 | 1 | 40.07 | **Local** | 2 | 0 | 0 | 15 | 1 |
| Desat_Ice_Shockwave… | Sphere | 0.2 | 360 | 0 | 25 | View | 3 | 0 | 0 | 4 | 2 |
| FuzzAlpha | Cone | 1 | 360 | 1 | 25 | View | 2 | 0 | 0 | 0 | 6 |
| FuzzAlpha_Soft | Cone | 1 | 360 | 1 | 25 | View | 2 | 0 | 0 | 0 | 3 |

### 3. 清理伪造参数（`tools/purge-fake-params.mjs`，可复跑、幂等）

只清 api/探针都没有出处的手工数，不做反向"调好看"回填；清完重跑 `node tools/unity-apply-api.mjs public/unity-presets --only=1_character_speed_buff_loop`（11 系统 / 7 贴图），手值未被复活。

| 字段 | 清理前（11/3 层） | 出处核查 | 清理后 |
|---|---|---|---|
| `brightness` ×11 | 0.2 / 0.5 / 2.6 / 0.5 / 3 / 0.5 / 0.9 / 8 / 1.2 / 1.7 / 1 | Unity ParticleSystem/Renderer **无此字段**；亮度只能来自 api HDR 颜色/材质带或场景级 bloom | 全部归 **1**（中性）；字段仍是 schema 遗留，不再是手调乘数 |
| `render.meshScale` ×3 | Wind 1.2 / CS 2.8 / Shock 1.6 | api **无 meshScale**；网格拉伸唯一有出处的是 `renderer.lengthScale`（2/2/3）+ 网格原生包围盒 | **删除**，代码缺省按 1 |
| `render.flipbook`（Wind） | 2×2 @ 30fps | api 未导出图集/精灵表字段 | 关闭 |
| `spin.speed`（Wind / Radial） | -300.0001 / -45.0000 | `rotOL` 无关键帧曲线（mode 0 / 3 但 keys 空），无生命周期自转出处 | 清零 |
| `spin.stretch`（Radial） | 2.5 | api 无拉伸系数字段 | 清零 |

**未动**（审计仍标无出处，但非渲染乘数，留待语义复核）：`motion.spread`（遗留 spread 口径，11 层）；无挂材质回退层的 `uvScale/uvOffset` 默认值。

### 4. 清理前后差异（实测）

- 主片 8 帧总体积：**2279 KB → 1666 KB（−27%）**；清理后整体更暗、更稀疏，这是去掉手调亮度/尺寸补偿的直接结果，未用手值回填。画面偏暗的原因记入缺口（HDR/tonemap/bloom 管线未接），不用 brightness 补。
- Solo 帧体积（KB，8 帧区间）：

| 层 | 清理前 | 清理后 | 观察 |
|---|---|---|---|
| Wind_Blade | 56–232 | 44–142 | 环带仍在，亮度/厚度下降；方向分布仍是扁平同心环，Unity 为倾斜缎面包围 |
| CS_Trail | 47–112 | 20–30 | 去掉 meshScale 2.8 后归一化网格 × 粒子 size **明显偏小**，暴露原生尺寸口径缺口 |
| Shockwave | 16（空层） | 29–103 | 网格经 guid 解析后加载成功；呈倾斜闭环环，Unity 为中心径向扇盘，形态/朝向仍有差距 |
| FuzzAlpha | 53–140 | 40–126 | 软雾团 + 横带，家族形态与 Unity 弱光横带大致同构 |

### 5. 本轮实测推翻/纠正的假设

- **"cd60a1 网格缺失"被推翻**：`uv_distorted_polarcords_cd60a1.bin` 在盘上、`index.json` 的 `byGuid` 有该 guid 映射；真因是 resolver 只按显示名 / `.bin` 文件名查，没走 guid。已在 `unityMeshes.ts` 加 `guidMap`（三口径解析），`engine.ts` 网格门、`particles.ts`、`quarksBridge.ts` 三处取几何改 **guid 优先**。未回退任何近似贴图/网格。
- **"meshScale 是尺寸语义的一部分"被推翻**：api 无此字段；三个手值 1.2/2.8/1.6 找不到出处，属伪造，已删。
- 沿用前轮结论并在本预设复核：`SingleSidedEdge` 边长 = 2×radius、`Hemisphere` +Z、`Circle/Donut` arc+radiusThickness、`Rectangle` 面填充；本预设**无 Rectangle/Donut**。Wind edge 与 CS hemisphere 的 radius≈0.0001，形状半径退化到近 0，**不能靠形状半径铺体量**，铺量只能来自粒子 size / startRotation 随机区间。

### 6. 仍缺（缺口清单）

- **网格原生绝对尺寸**：`parseMeshBuffer` 归一化到 1 单位后，原生 bbox 已记入 `geo.userData.nativeBBox / nativeSpan / nativeMaxSpan`（RingWind [469.03, 258.08, 452.33]、Spiral [160.05, 198.72, 143.57]、PolarCords [200, 0, 200]），但"原生尺寸 × 粒子 size"的世界尺度映射**未接**（缺 FBX 导入缩放 / 厘米→米口径）；CS Trail 偏小即此缺口。未为了像保留手值。
- **View/Facing 公告板对齐**：本预设网格层为 Local，其余 View；Facing(3) 路径未在本预设实测覆盖。
- `velocityScale`：api 全 0，非零路径未验证。
- `normalDirection` 光照未接。
- **HDR / tonemap / bloom 口径缺失**：去 brightness 后亮部不足；Unity 亮部来自 HDR 颜色 + tonemap + 后处理 bloom，管线尚未接。
- `rotOL` 区间随机自转未接；spin 手值已清，语义待补。
- Wind 图集假设已撤；若 Unity 侧确为精灵表，需 api 补导出图集字段后再实现。
- 隐藏层 `1`：api 可见性 false，runtime 不建系统（符合预期）。

### 7. 构建

- `npm run build`：✓ 215 modules transformed，14.69s，产物 `dist/assets/index-NIdufmJU.js`（1357.52 kB / gzip 375.15 kB）。
- `npm run typecheck`（vue-tsc）：干净，无报错。

### 8. 本轮产物

- 对照条：`docs/cmp-csb-sem8.png`、`docs/cmp-csb-sem8-clean.png`、`docs/cmp-csb-sem-solo-{Wind_Blade,CS_Trail,Shockwave,FuzzAlpha}.png` 及对应 `-clean-` 版。
- 帧目录：`docs/sq-csb-sem8/`、`docs/sq-csb-sem8-clean/`、`docs/sq-csb-sem-solo-*/`、`docs/sq-csb-sem-solo-clean-*/`。
- 审计报告：`docs/unity-trace-csb.md`。
- 脚本：`tools/qa-trace.mjs`（溯源审计）、`tools/purge-fake-params.mjs`（清伪，可复跑）。

## 第五轮：View/Facing 对齐 + meshBounds 原生尺寸 + alphaOverride 贴图（2026-11-25）

### 1. 验身

`qa-doc`：docName `Character Speed Buff Loop`，**11 对象 / 11 runtime**；隐藏层 `1` 不建系统（符合 api 可见性）。

### 2. 本轮落地的语义（附实测数字与出处）

1. **Mesh View/Facing 对齐**（`quarksBridge.ts` `applyAlignRotation`）：
   - `View(0)`：每帧复制相机四元数（与相机四元数重合，dotCam=1）；`Facing(3)`：朝速度方向，无速度退化朝相机；`Velocity(4)`：朝速度、无速度退单位四元数；`Local(2)/World(1)`：单位四元数。
   - 本预设实测：Wind/CS = **Local(2)**，Shockwave 与其余层 = **View(0)**；无 Facing/Velocity 样本。
2. **网格原生尺寸**：删除手调 `meshScale` 后，实例缩放 = `render.meshBounds.worldSize` 最大轴 × 粒子 size（`meshBoundsMaxAxis`，缺失按 1，不猜 0.01 系数）。trace 三层 bounds 与 api 一致：

   | 网格层 | worldSize（api 真值） | 最大轴 |
   |---|---|---|
   | Wind_Blade_Pickbook_Add | [0.94784, 0.88620, 0.59120] | 0.94784 |
   | CS_Trail_Wind_soft | [1.60053, 1.98719, 1.43575] | 1.98719 |
   | Desat_Ice_Shockwave… | [2, 2, 0] | 2 |
3. **alphaOverride 贴图**：四层 `mat.alphaTexId` 非空，采样链路 `engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv`；trace 与 api `mat.alphaOverride.name` 一致：

   | 层 | alphaOverride（api） |
   |---|---|
   | Smoke_loop… | Smoke_loop_thingy_alpha2025-05-30 |
   | Wind_Blade_Pickbook_Add | Gradient_Quad02 |
   | CS_Trail_Wind_soft | Gradient_Quad02_nomipmap |
   | Desat_Ice_Shockwave… | Gradient8.1 |
4. **`renderModeOf` 修复**：原先不认数值 `4`（Mesh），网格层会走错公告板分支；现已 `r.mode === 'mesh' || modeNum === 4` 判定 Mesh。

### 3. 审计复跑（复用 `tools/qa-trace.mjs`）

- **690 行：一致 557 / 派生 100 / 无出处 33 / 差异 0**。
- 残留核查：`brightness` ×11 全部 = 1（零手调值）；`render.meshScale` ×3 已删除（值为 —，字段仍属 schema 遗留，无 api 出处）；`meshBounds.worldSize` ×3 一致；`alphaTexId` ×4 一致。
- `tools/purge-fake-params.mjs` 复跑：**changed 0**（幂等，无伪参数复活）。
- 剩余 33 条无出处构成：brightness 11（中性值）+ meshScale 3（已删字段）+ motion.spread 11（遗留口径）+ 无材质回退层 UV 默认值 8。

### 4. 证据帧

- 主片 8 帧：`docs/sq-csb-sem-final/`，对照条 `docs/cmp-csb-sem8-final.png`。
- 四层 solo：`docs/sq-csb-sem-solo-final-{Wind_Blade_Pickbook_Add,CS_Trail_Wind_soft,Desat_Ice_Shockwave_wide_add_Soft_1,FuzzAlpha}/`；对照条 `docs/cmp-csb-sem-solo-final-{Wind_Blade,CS_Trail,Shockwave,FuzzAlpha}.png`。

### 5. 分层客观结论（结构/方向分布是否同构）

| 层 | 结论 | 实测观察 |
|---|---|---|
| FuzzAlpha | **家族同构，方块硬边已消失** | alpha 贴图生效后无矩形硬边，呈软雾团 + 横带；与 Unity 弱光横带同属软雾家族，但 ours 是离散圆团，Unity 是连续宽横带，分布仍有差 |
| Wind_Blade | **部分同构** | 同心环/缎带家族在；ours 近水平平面、偏薄偏小，Unity 为倾斜缎面包围全身；朝向与覆盖未同构 |
| CS_Trail | **未同构** | 细丝轨迹家族在，但体量偏小、单侧扇状；Unity 为环绕全身的亮环丝 |
| Shockwave | **未同构** | 网格已加载（guid 解析 + bounds 生效），呈近水平细环；Unity 为中心径向扇盘，形态/朝向/覆盖均有差 |
| Smoke / Radial / HD 背景层 | **家族在，亮度不足** | 雾团与细碎星点形态成立，整体亮部明显弱于 Unity |

### 6. 剩余差异（区分「语义没实现」与「渲染口径/后处理」）

**语义尚未实现：**
- `rotOL` 区间随机自转未接；Mesh 路径不消费 `startRotation` 随机区间（丝带铺不成球，是 Wind/CS 方向分布差的主因之一）。
- Facing(3)/Velocity(4) 本预设无非零速度样本，路径代码已备但未被实测覆盖。
- `normalDirection` 光照未接；`velocityScale` 非零路径未验证。
- Shockwave 网格朝向/形态：当前 bounds 只补尺度，网格本地轴向与发射器 shape/旋转的对齐仍需核对。

**渲染口径 / 后处理差异（不是参数错）：**
- **HDR 颜色 → tonemap → bloom 管线未接**：Unity 亮部来自 HDR 色带 + 编辑器 tonemap + 后处理泛光；我们裸渲染，去 brightness 后整体偏暗、中心无实心亮核，这是口径缺口，不用手调亮度补。
- 贴图软度 / UV 宽度：丝带偏细，与贴图 tile、uvScale 及粒子 size 分布有关。
- 粒子随机源 `Math.random()`，同参两次渲染亮部面积可差 2~3 倍，A/B 前需固定种子。

### 7. 构建

- `npm run build`：✓ 215 modules transformed，14.57s，产物 `dist/assets/index-BV-uAomU.js`（1358.80 kB / gzip 375.53 kB）。
- `npm run typecheck`（vue-tsc）：干净，无报错。

## 第六轮：startRotation 保留 + 对齐四元数复合（2026-11-26 定稿验收）

### 1. 本轮修复

1. **`applyAlignRotation` 不再抹 startRotation**（`quarksBridge.ts` / `particles.ts`）：
   - `Local(2)/World(1)`：保留 startRotation 生成的本地/世界姿态，不清成单位四元数；
   - `View(0)`：`camQ * roll`（保留绕视线轴翻滚）；
   - `Facing(3)/Velocity(4)`：`orient * roll`，无速度时退相机/roll；
   - roll 缓存在 `__unityStartRoll`，逐帧 behavior 沿用，不被每帧冲掉。
2. **apply-api 补 `startRotation → spin.angleMin/Max`**（弧度 → 角度）；CS 此前 `angleMax=0` 已修。
3. **`renderModeOf` 认数值 4=Mesh**：此前 Mesh 层会走错公告板分支。

### 2. 运行时采样（本轮实测）

- Wind_Blade 5 颗粒子 roll **1.3°~261.9°**；CS_Trail 8 颗 **28.5°~331.2°**；无单位四元数；Shockwave 贴相机（View，roll=0）。
- api 出处：Wind/CS/Smoke `startRotation` mode3 max 2π；Shockwave max 0；其余 mode0。trace 中 `spin.angleMin/Max` 与 api 弧度→角度换算全部一致。

### 3. 审计复跑（`tools/qa-trace.mjs`）

- **712 行：一致 579 / 派生 100 / 无出处 33 / 差异 0**。
- 零残留确认：`brightness` ×11 = 1；`meshScale` ×3 已删；flipbook 关闭；`purge-fake-params.mjs` 复跑 **changed 0**（幂等）。
- 新增 `spin.angleMin/Max` 溯源行（`s.startRotation.min/max`，弧度→角度）。

### 4. 证据帧

- 主片：`docs/sq-csb-sem-final2/` → `docs/cmp-csb-sem8-final2.png`。
- Solo：`docs/sq-csb-sem-solo-final2-{Wind_Blade_Pickbook_Add,CS_Trail_Wind_soft,Desat_Ice_Shockwave_wide_add_Soft_1,FuzzAlpha}/`；对照条 `docs/cmp-csb-sem-solo-final2-{Wind_Blade,CS_Trail,Shockwave,FuzzAlpha}.png`。

### 5. 分层客观结论（final2）

| 层 | 判定 | 观察 |
|---|---|---|
| Wind_Blade | **部分同构** | 缎带姿态由扁平同心环变为多倾角随机朝向（斜/竖/交叉），方向分布向球状随机靠拢；覆盖体量、亮度、缎带粗度仍不及 Unity |
| CS_Trail | **部分同构** | 细丝轨迹出现多角度环丝，不再是单侧扇状；仍偏小、偏疏 |
| Shockwave | **未同构** | View 贴相机，但呈近平面极细弱线丝，未形成 Unity 的中心径向扇盘；网格本地轴向与 alpha 强度仍差 |
| FuzzAlpha | **家族同构** | 硬边方块消失，软雾团 + 横带；分布仍是离散圆团，Unity 为连续宽横带 |
| Smoke / Radial / HD 背景层 | **家族在，亮度不足** | 雾团与细碎星点形态成立，整体亮部明显弱于 Unity |

### 6. 剩余差异（语义缺口 vs 渲染口径/后处理）

**语义尚未实现：**
- `rotOL` 区间随机自转未接（startRotation 静态 roll 已通，生命周期内自转仍缺）。
- Facing(3)/Velocity(4) 无非零速度样本覆盖；`normalDirection` 光照未接；`velocityScale` 非零路径未验证。
- Shockwave 网格本地轴向与发射器 shape/旋转的对齐仍需核对。

**渲染口径 / 后处理差异（不是参数错）：**
- **HDR 颜色 → tonemap → bloom 管线未接**：整体偏暗、无中心实心亮核，属口径缺口，不用手调亮度补。
- 贴图软度 / UV 宽度：丝带偏细，与 tile、uvScale、粒子 size 分布有关。
- 粒子随机源 `Math.random()`，同参两次渲染亮部面积可差 2~3 倍，A/B 前需固定种子。

### 7. 构建

- `npm run build`：✓ 215 modules transformed，15.00s，产物 `dist/assets/index-Blw0TQ5Z.js`（1359.14 kB / gzip 375.62 kB）。
- `npm run typecheck`（vue-tsc）：干净，无报错。

## 第七轮：raw Gamma 管线对齐 + seed/rotOL/alpha 链路核验（2026-11-26，5275 端口）

### 1. Unity 真值结论（参考帧探针）

- EmptyScene + new Camera：**无 Volume / 无 tonemap / 无 bloom / 无 exposure 调整**；工程 **Gamma Color Space**，RT ARGB32 8-bit，ReadPixels→PNG 无 sRGB 转换；Exposure Fix Profile 不参与批渲。
- 渲染端新增 `setUnityPreset(on)`：preset 路径 `NoToneMapping + exposure 1.0 + bloom 关 + ColorManagement off + 贴图 NoColorSpace + output LinearSRGB`（raw Gamma 直读）；编辑路径口径不变。preset 加载时开启，退出 preset 恢复。
- 本轮另修两个 bug：网格异步加载后未重建（已接 onMeshReady 重跑 sync）；`instanceof Q.Quaternion` 导致 CameraAlign 早退（改鸭子类型）。Shockwave 轴向按 XY 盘 + 逐帧 View，未烘 shape 的 90°。

### 2. 客观亮度（`tools/qa-lum.py`，同口径 0.2126R/0.7152G/0.0722B，亮部阈值 60/255）

| 口径 | meanLum | brightFrac>60 |
|---|---|---|
| Unity 旧自动取景参考 8 帧 ⚠️**已作废** | ~~0.1780~~ | ~~0.2655~~（≈0.1781 / 0.2661）—— 旧参考是自动取景（fov40，center+dir×dist），不是 apply-api 相机，亮度/覆盖不可作目标；新目标基线见第八轮 cam46：meanLum **0.0768** / bright>60 **0.0897** |
| final3 raw（preset 口径，seed 1234） | 0.0440 | 0.0029 |
| A/B raw（同文档 preset 口径） | 0.0440 | 0.0031 |
| A/B edit（`setUnityPreset(false)`：exposure 0.95 / SRGB / CM on / bloom 按 doc） | 0.0710 | 0.0190 |

- 先前标定 A/B 值 edit 0.2167 vs raw 0.0475 记录在案；本轮实测 edit 0.0710（本预设 bloomStrength=0，未走泛光增强）。
- **归因**：管线开关已对齐 raw Gamma；切回编辑口径亮度仅 0.044→0.071，剩余亮度差主要不在 tonemap/bloom 后处理，而在前面的材质颜色 / alpha 链 / 顶点色与贴图贡献。

### 3. seed 可复现性验证（重构后最终结论）

- **新口径**：废弃全局 Math.random 猴子补丁；`src/core/rng.ts` 按系统独立 mulberry32 流（`setStream(key)`，key = doc.name / goPath 的 hash），粒子语义随机点（emitter / 初速 / 初旋 / 颜色槽 / burst 概率 / 区间槽）全部改调 `rnd()`；vendor 24 文件 53 处。不传 seed 时 `rnd()` 回落原生 Math.random，编辑路径分布不变；three.js 自身随机（UUID 等）不经过该流。
- **跨进程验证**（采样口径：**160×160 亮度网格**下采样比对，非全分辨率 PNG 字节比对）：
  - seed=1234 两次：MAE **0** / maxDiff **0** / 差异像素 **0%** —— 同 seed 跨进程逐帧可复现。
  - 1234 vs 5678：MAE **0.0118**，**45.62%** 像素不同 —— 不同 seed 产生不同分布。
  - 不传 seed 两次：**17.45%** 像素不同 —— 未装种子仍保持原生随机。
- **结论：seed 可复现性已达成**（160×160 亮度口径下同 seed 零差异）；早期全局补丁方案因 three.js 自身随机消耗同一序列、异步资源到达顺序改变 build 顺序导致的序列错位，已由按系统分流解决。

### 4. rotOL / alphaOverride 链路核验

- **rotOL**：Radial/CS/Smoke `mode=3` 但 **keys=0**，其余 `mode=0` → 前端不挂生命周期自转，`spin.speed` 全 0。`normalDirection=1`、`velocityScale=0` 为 api 原值，无额外真值需求。
- **alphaOverride**：按 **UV0** 采样，`dot(rgba, uAlphaOv)` 取 **R 通道**（uAlphaOv=(1,0,0,0)），无 three alphaMap G 通道泄漏；链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv。四层 `alphaTexId` 非空且与 api `alphaOverride.name` 全部匹配：Smoke=`Smoke_loop_thingy_alpha2025-05-30`、Wind=`Gradient_Quad02`、CS=`Gradient_Quad02_nomipmap`、Shock=`Gradient8.1`。

### 5. 证据帧

- 主片：`docs/sq-csb-sem-final3/` → `docs/cmp-csb-sem8-final3.png`。
- Solo：`docs/sq-csb-sem-solo-final3-{Wind_Blade_Pickbook_Add,CS_Trail_Wind_soft,Desat_Ice_Shockwave_wide_add_Soft_1,FuzzAlpha}/`；对照条 `docs/cmp-csb-sem-solo-final3-{Wind_Blade,CS_Trail,Shockwave,FuzzAlpha}.png`。
- A/B：`docs/sq-csb-sem-final3-ab-raw/`、`docs/sq-csb-sem-final3-ab-edit/`；seed 对照：`docs/sq-csb-sem-final3-seed1234-b/`、`docs/sq-csb-sem-final3-seed5678/`。

### 6. 分层客观结论（final3 画面）

| 层 | 判定 | 观察 |
|---|---|---|
| Wind_Blade | **部分同构** | 多倾角缎带姿态成立（斜/竖/交叉环）；Unity 是宽幅半透明大面片横扫，我们是中心聚拢的细环束，体量、带宽、亮度均差 |
| CS_Trail | **部分同构** | 多角度细丝轨迹成立；Unity 为粗亮白弯弧，我们细弱稀疏 |
| Shockwave | **未同构** | View 贴相机口径正确；Unity 是中心向外的宽幅径向扇盘/光雾，我们只剩中心一个极弱小环；网格本地轴向/形态与 alpha 强度仍差 |
| FuzzAlpha | **部分同构（家族在）** | 硬边方块已消失（软雾）；Unity 是横贯中上部的宽雾带，我们是底部几个离散淡团，覆盖与连续性差 |
| Smoke / Radial / HD 背景层 | **家族在，亮度不足** | 雾团与细碎星点形态成立，整体亮部明显弱于 Unity |

### 7. 剩余差距归因（语义/素材链 vs 渲染口径）

**语义 / 素材链待对齐：**
- 材质 startColor / 色带经 raw Gamma 直读后数值偏暗；alpha 链（贴图 R 通道贡献、alphaCh）在网格路径上的衰减；顶点色 / 乘法叠加未对齐。
- 丝带带宽与体量：uvScale、贴图 tile、粒子 size 分布；Shockwave 网格本地轴向与发射器 shape/旋转对齐；FuzzAlpha 雾带宽度与排布。
- Facing(3)/Velocity(4) 无非零速度样本覆盖；`normalDirection` 光照未接；`velocityScale` 非零路径未验证。rotOL 本预设 keys 全空，**非缺口**。

**渲染口径 / 机制：**
- 管线开关已对齐（无 tonemap/bloom/exposure 调整，Gamma 直读）；A/B 证明剩余亮度差主要不在后处理。
- seed 可复现性已达成（见第 3 节；160×160 亮度口径下同 seed 零差异）。

### 8. 审计与构建

- `tools/qa-trace.mjs`：**712 行，一致 579 / 派生 100 / 无出处 33 / 差异 0**；无新增无出处项；`brightness` ×11 = 1、`meshScale` 0 键；`meshBounds.worldSize` 三层一致；`purge-fake-params.mjs` 复跑 **changed 0**（幂等）。
- `npm run build`：✓ 216 modules transformed，19.96s，产物 `dist/assets/index-08_Yguke.js`（1361.97 kB / gzip 376.68 kB）。
- `npm run typecheck`（vue-tsc）：干净，无报错。

## 第八轮：相机口径订正 + 颜色/混合/模块门控收尾（2026-11-26）

### 1. 相机口径订正（关键）

- 旧参考 `docs/unity-ref/1_speed_buff_loop/` 是**自动取景**（fov40，center+dir×dist），不是 apply-api 相机；其 0.1781 / 0.2661 亮度基线**已作废**（见第七轮亮度表注）。
- 新同机位参考：`docs/unity-ref/1_speed_buff_loop_cam46/`（fov46，cam `[0,2.2,6.2]` → target `[0,1,0]`，1024²，8 帧）；solo `docs/unity-ref/1_speed_buff_loop_solo_cam46/<system>/`，6 层：#2 Radial_Flare2_add、#3 FuzzAlpha、#7 Wind_Blade_Pickbook_Add、#8 Desat_Ice_Shockwave_wide_add_Soft_1、#9 CS_Trail_Wind_soft、#10 Smoke_loop_flipbook_thingy_Clean_alpha_soft。

### 2. 最终同口径数字（1024²，8 帧均值）

**全幅：**

| 口径 | meanLum | bright>60 | cover | bbox |
|---|---|---|---|---|
| Unity cam46 | **0.0768** | **0.0897** | 0.2939 | 0.621 × 0.665 |
| 我方 round8 | 0.0658（**0.86×**） | 0.0086 | 0.4279 | 0.802 × 0.840 |

**Solo（Unity／我方：meanLum、cover、peak）：**

| # | 层 | meanLum U/O | cover U/O | peak U/O |
|---|---|---|---|---|
| #8 | Shockwave | 0.0396 / 0.0452 | 0.1661 / 0.1661 | 0.3202 / 0.2260 |
| #7 | Wind_Blade | 0.0260 / 0.0407 | 0.0576 / 0.0886 | 0.3617 / 0.3556 |
| #3 | FuzzAlpha | 0.0311 / 0.0407 | 0.0960 / 0.1019 | 0.1810 / 0.1121 |
| #10 | Smoke | 0.0253 / 0.0367 | 0.0408 / **0.0051** | 0.2218 / 0.0801 |
| #9 | CS_Trail | 0.0237 / 0.0365 | 0.0196 / **0.0051** | 0.9851 / **0.4393** |
| #2 | Radial_Flare2 | 0.0206 / 0.0362 | 0.0002 / 0.0000 | 1.0000 / **0.3560** |

### 3. 本轮补的语义

- **材质颜色链**：HLSL L1092 `RGB×α`；顶点色 = startColor × colorOL；raw uv0 采 AO；softfade 只乘 α；去掉自定义边缘羽化。
- **加色混合**：改 α 一次（SrcAlpha / One，无片元预乘）。
- **模块 enabled 门控**：emission / colorOL / sizeOL / rotOL / velocityOL。
- **size 模式枚举**：0 常数 / 3 两常量随机；三轴共享；size3D Y；sizeOL 曲线；velocityOL（radial + orbital + speedModifier）。
- RT 8bit；回退 alphaTexId；rotOL 文档口径。

### 4. seed 复核

跨进程 8 帧（160² / 1024²）：**MAE 0 / maxDiff 0 / 0 差异**；异 seed **0.6161** 不同；不传 seed **0.5296** 不同。

### 5. 未闭环（剩余差距归因：颜色/alpha/排布，非后处理）

- **高亮占比**：我方 bright>60 **0.0086** vs Unity **0.0897**（约 1/10.4）；亮部峰值与颜色链仍偏暗。
- **#10 Smoke** cover 0.0051 vs 0.0408（约 1/8）；**#9 CS** cover 0.0051 vs 0.0196、peak 0.4393 vs 0.9851；**#2 Radial** peak 0.3560 vs 1.0000（cover 两边都≈0）。
- 全幅 bbox 我方 0.802×0.840 偏大（扩散范围超 Unity 0.621×0.665），cover 0.4279 vs 0.2939 偏散。

### 6. 证据、审计与构建

- 对照条：`docs/cmp-csb-r8-full.png` + 6 张 `docs/cmp-csb-r8-solo-{Wind,CS,Shockwave,Fuzz,Smoke,Radial}.png`（2160×518）。
- `tools/qa-trace.mjs`：**712 行，一致 579 / 派生 100 / 无出处 33 / 差异 0**，无新增无出处项。
- `npm run build`：✓ 216 modules transformed，21.54s，产物 `dist/assets/index-C2k5cccu.js`（1366.89 kB / gzip 378.80 kB）；`npm run typecheck` 干净。
- git：staged **0**，HEAD `53b7f51`，docs png 未进 git；本轮未改 src / tools / effects，0 commit。

## 第九轮：内置贴图直连 + UV Distortion + 缺失参数真值登记（2026-11-26）

### 1. 内置贴图（builtin）

- 库内唯一内置贴图 **`Default-Particle`**：64×64 RGBA32，`public/unity-presets/textures/builtin/Default-Particle.png`，MD5 `5e0783e107780e1b643652acffb541b3`，`GetBuiltinExtraResource` 原样导出（不缩放、不重绘、不用近似图）。
- apply-api 已直连 `builtin/`；缺图写 `textureError`，**不回退近似贴图**。#3/#4（FuzzAlpha / FuzzAlpha_Soft）主贴图与 detailNoise 引用它。

### 2. 缺失 / 不实现参数真值（探针登记，不编值）

- **Shape `orbitalOffset` 不存在**：ShapeModule 公共 API 无此属性（轨道中心偏移属 VelocityModule.orbitalOffsetX/Y/Z），api 标 `supported:false`。**CS 聚原点**的原因是 Hemisphere radius 0.0001 退化成点 + 速度全 0，不是轨道偏移缺失。
- **velocityOL `orbitalOffsetX/Y/Z`**：11 系统 mode0 全 0。
- **Detail Multiply / Additive 通道** `c_DetailMultiplyChannel` / `c_DetailAdditiveChannel`：全 `[0,0,0,0]`。
- **`_DistortionIntensity` 真值**：#7 Wind **0.1**、#8 Shockwave **0.1**、#10 Smoke **0.03**，其余 0；已接 UV Distortion。
- **unsupported**：soft fade 缺深度纹理 → unsupported；Detail 乘加通道全 0；Detail 顶点位移（`c_DetailVertexOffsetChannel`）unsupported。

### 3. R9 最终数字（cam46 1024²，8 帧均值）

**全幅：**

| 口径 | meanLum | bright>60 | cover | peak |
|---|---|---|---|---|
| Unity cam46 | 0.0768 | 0.0897 | 0.2939 | 1.0000 |
| 我方 R9 | 0.0641（**0.83×**） | 0.0087 | 0.4019 | 0.5424 |

**逐层 peak（Unity／我方）：**

| # | 层 | peak U/O |
|---|---|---|
| #2 | Radial_Flare2_add | 1.000 / 0.494 |
| #9 | CS_Trail_Wind_soft | 0.985 / 0.455 |
| #10 | Smoke | 0.222 / 0.082 |
| #7 | Wind_Blade | 0.362 / 0.401 |
| #8 | Shockwave | 0.320 / 0.267 |
| #3 | FuzzAlpha | 0.181 / 0.098 |

**distortion 落地对照**：#7 peak .356→**.401**、cover .089→**.106**；#8 peak .226→**.267**、cover .166→**.192**。

### 4. seed / 审计 / 构建

- seed 跨进程 8 帧 **0 差**（160² / 1024²，MAE 0 / maxDiff 0）。
- `tools/qa-trace.mjs`：**712 行，一致 579 / 派生 100 / 无出处 33 / 差异 0**，无新增无出处项。
- 对照条：`docs/cmp-csb-r9-full.png` + 6 张 `docs/cmp-csb-r9-solo-{Wind,CS,Shockwave,Fuzz,Smoke,Radial}.png`（2160×518）。
- `npm run build`：✓ 216 modules transformed，22.97s，产物 `dist/assets/index-CzMBQrkQ.js`（1367.52 kB / gzip 379.02 kB）；`npm run typecheck` 干净。
- git：staged **0**，HEAD `53b7f51`，docs png 未进 git；本轮未改 src / tools / effects，0 commit。

## 第十轮：右侧属性面板 + 逐层标定 + soft fade 判定（2026-11-26）

### 1. 右侧属性面板（B 线）

- `ParticleInspector.vue` 新增「Unity 属性」分组 **9 个可折叠 Section**：Transform / Shape / Emission / Size / Color / Rotation / Velocity / Renderer·Textures / Modules。
- 改动文件：`ui/Section.vue`（`startCollapsed`）、`NumberField.vue`/`VecField.vue`（标量/缺值兜底）、`core/types.ts`（补 maxParticles/unityMode/mesh/pivot 可选字段）、`tools/unity-apply-api.mjs`（只读映射 shapeTypeName、shapeEnum、size{mode,min,max}、bursts[]）；`--only=1_character_speed_buff_loop` 重跑，**既有数值 0 处变化**。
- 可编辑字段：position/rotation、radius/coneAngle/arc/radiusThickness/shapeScale/shapePosition/shapeRotation、rate/burst/burstCount/lifetimeMin/Max、sizeBase、startColor.min/max、spin.angleMin/Max、lengthScale/velocityScale/sortingFudge。只读字段标 `api: <键>`；派生标 lossyScale/render.mode；无出处：rate 曲线标 unsupported、detailMask 整行隐藏。模块关闭整组 `.dimmed` + 徽标「Unity 侧关闭」。
- CDP 探针（`tools/qa-panel.mjs`）：11 层逐一切换 **0 异常**（`errs=[]`）；每层 1 个 `up-head`，api 标注 **54–61 条**，关闭徽标 0–6。面板截图 `docs/cmp-csb-r10-inspector.png`。

### 2. 逐层标定结果（A 线，cam46 1024²，8 帧均值）

报告 `docs/unity-probe/r10-a-line-report.md`，探针 `tmp-probe-r10.json`。

**全幅：**

| 口径 | meanLum | bright>60 | bbox W×H |
|---|---|---|---|
| Unity | 0.0768 | 0.0897 | 0.667×0.665 |
| 我方 R10 | 0.0645 | 0.0073 | 1.000×0.654 |

**Solo（Unity／我方：meanLum、maskMean、peak、bbox W×H）：**

| 层 | meanLum U/O | maskMean U/O | peak U/O | bbox U/O |
|---|---|---|---|---|
| #2 Radial_Flare2_add | 0.0206 / 0.0362 | 0.5383 / 0.1223 | 1.0000 / 0.4152 | 0.479×0.567 / 0.530×0.560 |
| #9 CS_Trail_Wind_soft | 0.0237 / 0.0365 | 0.1771 / 0.0845 | 0.9851 / 0.4553 | 0.297×0.336 / 0.235×0.274 |
| #10 Smoke | 0.0253 / 0.0367 | 0.1201 / 0.0600 | 0.2218 / 0.0818 | 0.332×0.329 / 0.317×0.343 |
| #3 FuzzAlpha | — | — | — / 0.0981 | 0.594×0.206 / **0.871×0.282**（bbox 口径改 8 帧最大包络，旧「取末帧」废弃） |

**链核对（运行时探针）**：顶点色 #2/#9/#10 `p.color` RGB=startColor；#2 主图 flare1_flare2 2048² ST[1,1]、RGB `[1,1,1,0]`、Alpha `[0,0,0,1]`、加色 SrcAlpha/One、premulAdd=false；#9 geoBBox `[1.601,1.987,2.871]`=meshBounds xy×lengthScale 2（Z）、Noise31 ST[1,0.2]、Alpha 取 R、AO Gradient_Quad02 R raw uv0、size3D Y=0.2/Z=1 已接线；#10 Noise18 ST[5,5]、MainAlpha `[1,1,1,1]`=RGB+A 求和 saturate、AO Smoke 4096² R raw uv0、透明 5/10、DetailNoise12 ST[5,5] pan[.04,.04]。

### 3. 逐层剩余差异与原因

- **#2 Radial**：单粒峰值模型 ≈0.67×1×0.64≈0.43，与实测 .415 自洽；Unity peak 1.0 需多粒同像素叠加或贴图核心 HDR/更亮形态。我方铺幅 2.38×2.34 vs 1.97×1.56、计数 15-16 vs 14/13，铺得更散 → 同像素重叠更少 → 峰值更低。
- **#9 CS**：① size3D Y=0.2 局部轴映射已按 `docs/unity-probe/mesh-axis.json` 真值落地：SpiralMesh 最薄轴 Z，Y→Z 置换 `sizeAxis=[0,2,1]`（converter 烘焙 + bridge 组 Vector3）；② api localScale=0.5 / lossy=1，缩放基例翻转影响全库，本轮未动；③ 软边缘依赖 prepass（未假接）。
- **#10 Smoke**：末段尺寸 0.93→1.05 vs 1.016→1.380 偏小、x 铺幅偏宽、alive 12-13 vs t0.5=7；覆盖不足是尺寸/铺幅/计数共同作用，非单一 alpha 问题。
- **分类**：探针缺失（#9 局部轴、逐粒子方向/初速分布）；需 Unity 侧补探针（缩放基例 ParticleSystem ScalingMode、贴图核心 HDR 形态）。

### 4. soft fade / 软粒子判定 unsupported（软粒子线）

0 行 src 改动，`softParticles:false` 保持；登记 `unity-semantics-map.md` §14.3 / §12 表。五点理由：three 把 depthTexture 绑成同 FBO 的 DEPTH_ATTACHMENT → 同 RenderPass 采样即反馈环；无独立 depth prepass；composer 双缓冲 + bloom=false 直绘路径覆盖不到；全库 `kind==='model'` 对象数 0，无遮挡语料；vendor soft chunk 线性化场景深度与未线性化 `-mvPosition.z` 口径不一致。

### 5. seed / trace / build / git 复核

- seed：根因已定位并修掉。初测 frame04 MAE 0.0037 / 99.99% 同像素；复现实验显示差帧位置在轮次间漂移（第二轮落到 03/06/07 帧，MAE 0.0038–0.0050），**非稳定复现**。差异像素全部聚集在画面左下角 8×8 / 14×8 小包络（x 22–35, y 960–967），maxCh 212；裁切比对确认该处是编辑器 HUD 的 `FPS` 读数（A=56 / B=57），`11 对象`、时间读数同源。**根因：QA 截图把编辑器 HUD 的实时 rAF FPS 计数录进了画面，FPS 随进程帧速率波动，与粒子模拟/seed 无关**；粒子画面本身逐像素一致（`qa-seed-frames.mjs` 160² 直读画布两轮 8/8 MAE 0 / maxDiff 0 / diffPx 0；`qa-seed-state.mjs` 跨进程系统计数/哈希全 OK）。seek 路径本就是固定步长 1/30 累加器（`engine.ts:809-816`），无需改模拟步长；纹理在 `loadUnityPreset` 内 `await preloadImage` 后才建材质。
- 修法（仅探针脚本，未动 src 数值 / effects）：`tools/qa-square.mjs`、`tools/qa-ab.mjs` 抓帧前隐藏 `.vp-overlay`；新增诊断脚本 `tools/qa-diff-inspect.py`（差异像素数 / maxCh / 空间包络 / delta 分桶）。
- 修后验收（seed=1234，1024²，3 个独立进程对 × 8 帧，目录 `docs/sq-csb-r11-p1-{a,b}`、`-p2-`、`-p3-`）：**24/24 帧 MAE 0.0000 / samePx 100.00% / diffPx 0**。根因对照证据：修前 `docs/sq-csb-r11-seed-a/b`（HUD 未隐藏，差帧为 FPS 字形）。
- `tools/qa-trace.mjs`：**712 行，一致 579 / 派生 100 / 无出处 33 / 差异 0**，无新增无出处项。
- `npm run build`：✓ 216 modules transformed，22.02s，产物 `dist/assets/index-CEF7oeAy.js`（1391.86 kB / gzip 384.77 kB）；`npm run typecheck` 干净。
- git：staged **0**，HEAD `53b7f51`，0 commit，docs png 未进 git；本轮未改 src 既有数值，tools 仅加只读映射留痕，effects/api 数值经 trace 0 差异核对（工作树 M 为前几轮探针导出遗留）。

### 6. 结论

- **右侧属性面板已达标**：9 分组、可编辑/只读/api 标注/关闭徽标齐全，11 层 0 异常。
- **渲染语义仍有 4 项缺口未闭环**：#2 峰值多粒叠加机制、#9 mesh 局部轴映射、#10 尺寸/铺幅/计数、soft fade 深度软化。**不得记为「已追平」**；剩余差距属探针缺失与 Unity 侧待补真值，不是后处理口径问题。

## 第十一轮：seed 1024² 残留差复核（2026-11-26）

### 1. 复现与定位

- 背景：数据侧实测 `?seed=1234` 1024² 双进程 MAE≈1e-5、maxDiff≤103、diffPx≈1,200；上一轮刚做到 24/24 全 0，不能按「环境级微差」放过。
- 复核前确认：src 处于渲染线改动中（`curves.ts` 新增、`quarksBridge/particles/types` M），dev server 200；本轮未改它的源码。
- **160² 画布直读**（`qa-seed-frames.mjs`）：两轮 8/8 MAE 0.00000 / maxDiff 0 / diffPx 0 → 粒子模拟状态跨进程确定。
- **同进程同帧双抓**（新增 `tools/qa-sameframe.mjs`）：01–07 帧截图逐字节一致（diffPx 0）；frame00 第二次显式 `renderFrame` 后抓到空白帧，属探针重绘/缓冲时序伪影，不是场景差异。
- 跨进程 1024² 修前对（`docs/sq-csb-r12-f1-a/b`）：62–96 diffPx/帧，包络散布在粒子区（x 128–791, y 279–977），maxCh 97–152；差异层为稀疏亮点 / 细 ribbon 边缘，无固定 HUD 小包络。
- 中途一对（`docs/sq-csb-r12-w1-a/b`）整幅 72 万–105 万 diffPx：截图抓到 **Vite HMR 错误覆层**（`Noise.ts` 解析 rng 模块路径失败，渲染线正在改 import）；证实 DOM / 构建覆层是真实采集污染源。

### 2. 根因

- **非模拟 / seed 缺陷**：粒子状态跨进程一致。残留差来自采集路径——(a) 抓帧前未做 shader / 贴图预热，首中段帧可能抓到编译 / 上传未就绪的 GL 状态；(b) 编辑器 UI 层与 Vite HMR 覆层未整层隐藏，跨进程布局与覆层出现时机不同；(c) 渲染线活跃改文件期间 dev server HMR 抖动会把错误覆层录进截图。
- 模拟步进无需改：seek 路径本就是固定步长累加器；纹理在 `loadUnityPreset` 内 `await preloadImage` 后才建材质。

### 3. 修法（仅探针脚本，未动 src 数值 / effects / api）

- `tools/qa-square.mjs`：抓帧前整层隐藏 `.topbar / .timeline / .panel.left / .panel.right / .toast / .vp-overlay`，移除 `vite-error-overlay`；帧循环前预热渲染 0 / 0.35 / 0.7；每帧显式 `renderFrame(t)` 后再截图。
- `tools/qa-ab.mjs`：同款 UI 整层隐藏。
- 新增 `tools/qa-sameframe.mjs`（同进程同帧双抓 + 画布像素哈希）、`tools/qa-diff-inspect.py`（差异像素数 / maxCh / 空间包络 / delta 分桶）。

### 4. 修后验收

- 1024² 跨进程 3 对 × 8 帧（`docs/sq-csb-r12-c1-{a,b}`、`-c2-`、`-c3-`）：**24/24 帧 MAE 0.0000 / samePx 100.00% / diffPx 0**。
- 160² 画布直读：8/8 MAE 0 / maxDiff 0 / diffPx 0。
- 验收口径：模拟确定性以 160² 画布直读 0 差为准；成片像素以 1024² 截图（整层隐藏 UI + 预热 + 显式 renderFrame）0 差为准。
- 注意：渲染线再次改 src 触发 Vite HMR 时，需等 dev server 恢复编译后再抓帧；错误覆层不代表模拟结果。

### 5. 复核数字

- `tools/qa-trace.mjs`：**1482 行，一致 1349 / 派生 100 / 无出处 33 / 差异 0**（行数增长来自渲染线新增字段；无出处仍 33）。
- `npm run build`：✓ **220 modules**，产物 `dist/assets/index-deFa5svw.js`（1415.57 kB / gzip 391.14 kB）；`vue-tsc --noEmit` 干净。产物哈希变化来自渲染线 src，非本轮探针改动。
- git：staged **0**，HEAD `53b7f51`，**0 commit**；本轮改动仅限 tools 探针脚本，未改 src 既有数值 / effects / api。

## 第十二轮：全库探针补全 / trails 真渲 / 面板四组（2026-11-26）

### 1. 探针（A 线）

- **全库重导**：669/669 完成，674 json（含 4 个 `__guid8` duplicate + manifest），17,621 system；旧叶子 2,716,933，非 mesh 漂移 **0**，`missingRequired=0`。唯一「2022.3 无公共 API」仍是 `ShapeModule.orbitalOffset`（`supported:false` 有反射证据）。
- **trails 反射补全**：`enabled/mode/ratio/lifetime/widthOverTrail/colorOverTrail/colorOverLifetime/dieWithParticles/sizeAffectsWidth/sizeAffectsLifetime/inheritParticleColor/ribbonCount/attachRibbonsToTransform/minVertexDistance/textureMode/worldSpace/textureScale/generateLightingData`；`alignment/attached` 反射确认不存在。全库 `trails.enabled=true` **275** 系统；`widthOverTrail` 曲线 86 条（keys>2 47）、`lifetime` keys>2 28、`colorOverTrail` colorKeys>2 89、TwoCurves 0。
- **velocityOL 反射确认无 `speedRange`**（speedRange 只在 bySpeed 与 TAS 上）；已导 `sizeBySpeed/rotationBySpeed/colorBySpeed.range`。
- **逐粒子快照探针**（`ParticleSnapshotProbe.cs`）：`Stop→Clear→Simulate(t,restart:true)→GetParticles`，每系统 8 帧 + #10 t=0.5 额外帧，共 40 JSON；字段 position/velocity/startSize/currentSize/rotation/startColor/currentColor/remainingLifetime/randomSeed/screen。
  - #2：frame_06 n=12、frame_07 n=13，**两两精灵覆盖圆重叠对 = 0**，精灵直径 3.4–9.7 px，α=1 → 「多粒同像素叠加」假设被证伪。
  - #10：t=0.5 particleCount=7 / alive=6，之后 10–11，后半程 9–10 → 7 是 ramp-up，不是稳态。
  - #9：粒子本体收缩在发射点（bbox 1e-4），可见几何由 trail ribbon 承载。
- **mesh-axis**：SpiralMesh extent X1.60053 / Y1.98719 / Z1.435748，最薄轴 Z → `size3D Y→Z` 轴置换。
- **后处理排查**：`BatchRenderVFX.cs` 全文无 Volume/Bloom/Tonemap/Exposure/后处理开关；URP profile 为空；唯一 Exposure Profile（fixedExposure=10）只被 demo 场景引用，不参与批渲 → **#2 白核与 bright>60 差不来自后处理**。A/B 因交互式 Unity 编辑器占用工程未跑，脚本就位（`tools/unity-ref/ab-postfx-render.ps1`）。

### 2. 数据（B 线）

- `tracks` 89 槽位/对象，全库 1,526,973 条，`export-missing` 38（单关键帧 23 + 空轨 15），其余全部 `api`。
- 新增 `o.trails` 配置块（14 标量 + 4 个 `trackKey` 指针）；全库 667 preset / 17,157 对象有 trails 块，enabled=true 266 对象 / 106 preset。
- legacy 5 文件处置：4 个 rich 重导（water_slash 8 / 1_melee_hit 9 / 1_slash 9 / 2_projectile_hit 13），`sm_chest_wooden_e_withcoins` 确为非粒子 `nonParticle:true`。转换器确定性：同输入连跑两次 818 文件 MD5 0 差异。
- 数据漂移说明：startColor HDR 巨大值、trails 差异均来自探针刷新，不是转换器；零漂移比对只对「本轮未受影响文件」成立。

### 3. 渲染消费（C 线）

- `src/core/curves.ts` 新增（Unity AnimationCurve Hermite/加权切线 + Gradient Blend + TwoCurves/TwoConstants 随机走 `rnd()`）。
- 已消费：forceOL（space/randomized）、limitVelocityOL（dampen/separateAxes/drag/multiplyDragByParticleSize/Velocity）、rotationOL x/y/z、sizeBySpeed/colorBySpeed/rotationBySpeed（range 归一）、TAS（cycleCount/rowMode/rowIndex/numTilesX,Y/fps/speedRange/startFrame）、noise（scrollSpeed/damping/octave*）。
- **trails 接线：几何构建 → 帧级黑屏/退化 → 根因 → 已修 → 帧级可见**（仅 quarks 桥接路径；自研 `particles.ts` 无历史链表，不消费）。
  1. **几何构建**：门控命中后切 `RenderMode.Trail`，段数 / drawCount 入列；早期 `evidence-trail/*.json` 的段数/drawCount/旧 diffPx 只证明几何入列，**不能单独充当像素可见性证明**。
  2. **帧级黑屏/退化**：修复前本地空间 trails 被钉在出生点，历史环退化成同一个点，条带三角全部退化，画面看不到 ribbon。
  3. **根因**：桥接层曾把 vendor `followLocalOrigin` 误映射成 `!worldSpace`（vendor 钉位置分支见 `ParticleSystem.ts:1025-1035`，跳过 1037 行速度积分）。
  4. **已修**：`src/core/quarksBridge.ts:686-689` 固定 `followLocalOrigin:false`，对齐 vendor Trail 缺省 `ParticleSystem.ts:648-652`；`worldSpace` 仍由 `system.worldSpace` 独立透传。
  5. **帧级可见（复测）**：`arpg_arcane_aura` #3 Trails ON 帧可见紫色螺旋壳状 ribbon，对比图 `docs/cmp-r12-trails-aura-onoff.png`（diffPx 16418 / 6.2630% / MAE 0.003693 / maxDiff 120），放大裁剪 `docs/cmp-r12-trails-aura-zoom.png`；`arpg_arcane_radial_projectiles` #3 Trail_Distorted 仅中心细短亮痕（2 粒、速度低、轨迹短），对比图 `docs/cmp-r12-trails-radial-onoff.png`（diffPx 157 / 0.0599% / MAE 0.000146 / maxDiff 235）。
- #9 轴置换已按 `mesh-axis.json` 落地：converter 按 guid 烘 `sizeAxis=[0,2,1]`，47 个 SpiralMesh 对象套用。
- **#2 现状（证据冲突未定夺，未硬接 ramp，未抬 brightness）**：像素级实测 Unity 白核 (1,1,1)；我方 α≈1 核心 (0.416,0.557,0.702)；比值 R 2.32–2.60（均值 ≈2.47，与 `c_WhiteColor=2.43979` 吻合）、G 1.79、B 1.42（G/B 已 clip）。但运行时 keyword `_USERAMP=0`、`HasProperty` 双口径均关；HLSL 里 `_WhiteColor` 只在 ramp 分支使用。待 A/B 在 Unity 编辑器释放后定论。
- 未接/缺口（已按字段登记，不笼统 unsupported）：trails 的 `colorOverTrail` 独立渐变、Ribbon/Stretch mode、`ribbonCount>1`、`alignment/attached`（反射不存在）、`generateLightingData`、`dieWithParticles=false` 留存、`sizeAffectsLifetime`、`minVertexDistance`、`textureScale`；TAS `fps` 推帧与 `timeMode=FPS` 分支；forceOL/velocityOL World 空间轴变换；noise remap/Amount 通道；`localScale=0.5/lossy=1` 缩放基例。

### 4. 面板（D 线）

- R12 新增 4 组：Force（5 轨）、Limit Velocity（9 轨）、Texture Sheet Animation（9 轨）、Trails（4 轨 + 14 行原始块，布尔显示「开/关」，行内不再重叠，overflow 断言 0/14）。
- 主 preset 11 层：`tracks=89`、徽标「89 条轨道 / 0 条缺失」、blocks 64、缺失红字 0、运行时异常 0。
- 抽样：`simple_flames` 89/64/0、`arpg_arcane_radial_projectiles` 89 轨 64 块 trails 开启正常、`water_slash` 保留 legacy 缺失红字。

### 5. 逐层现状与缺口登记

- #2 Radial：多粒叠加假设被快照证伪（覆盖对 0）；白核差距卡在 ramp 分支证据冲突，待 Unity A/B；后处理路线已排除。
- #9 CS：轴置换落地；粒子本体退化为发射点，几何由 trail ribbon 承载；余留 World 空间轴变换与缩放基例未核。
- #10 Smoke：ramp-up 计数已澄清（t=0.5 alive=6，稳态 9–11）；尺寸/铺幅/计数覆盖不足仍是缺口。
- trails：桥接路径修复后 aura 样例帧级可见 ribbon（§3 帧级证据），自研 Sprite 路径不消费；逐字段缺口见 `unity-semantics-map.md` §14.5.2 / §16.4。

### 6. 复核数字

- git：HEAD `53b7f51`，staged **0**，**0 commit**，`docs/**/*.png` 未进 git。
- `npm run build`：✓ **220 modules**，墙钟 20.57s，产物 `dist/assets/index-DjZCRnMl.js`（1427.38 kB / gzip 395.03 kB）；`vue-tsc --noEmit` 干净。
- `tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- seed 双口径：
  - **模拟确定性**：`qa-seed-state.mjs` 跨进程逐系统计数 + 位置/速度/年龄/寿命哈希 **TOTAL diffs=0**；`qa-seed-frames.mjs` 160² 直读两轮 13 / 11 diffPx（maxDiff ≤47），量级近零。
  - **成片像素**〔R14 已更正：以下 R12 残留数字为修复前口径，最终 24/24 帧 diffPx=0，见第十四轮 §3；根因三条——Noise 行为时钟未复位（R13）、抓帧预热/UI 覆层（R11）、trails `followLocalOrigin` 误映射（R14）——均已修〕。R12 当时记录：1024² 截图 3 对 × 8 帧（`docs/sq-csb-r12-p1/-p2/-p3` 各 a/b），逐帧 diffPx：p1 93/80/60/92/67/74/74/62，p2 94/75/61/99/66/68/74/65，p3 93/74/64/104/67/72/72/70；MAE 0.0008–0.0018，samePx 99.98–99.99%；差异包络在粒子区（x 128–832, y 279–977），无 DOM/HUD 固定包络，maxCh 71–169。同进程双抓在二次 `renderFrame` 后放大，提示重渲染状态未幂等（trails 顶点追加 / 噪声累计嫌疑），与跨进程后端微差叠加；当前环境 headless SwiftShader，无硬件 GPU 对照，暂不定性为后端不可控，留待硬件 WebGL 复跑区分。注：本轮（R12 收尾）复测 512²/1024² 双进程像素残留放大到 ~47–52%，状态哈希/相机/组位姿一致，像素级非确定源尚未定位，详见 `curve-render-consume.md` §5.1 开放项；旧的 99.98–99.99% 同像素率为当时口径，不代表本轮复测结果。

### 7. 结论

- **trails 桥接路径已栅格化（仅 quarks 路径）**：根因（`followLocalOrigin` 误映射）修复后，aura 样例 ON 帧肉眼可见螺旋 ribbon，帧级对比图与指标见 §3；自研路径不消费，逐字段缺口已登记。段数/drawCount 仅证明几何入列，不单独充当像素可见性证明。
- **#2 白核未定论**：像素比值与 `c_WhiteColor` 吻合，但 runtime keyword/HasProperty 双口径关，证据冲突待 Unity A/B，未硬接 ramp、未抬 brightness。
- 渲染语义缺口仍未闭环：#2 白核/ramp、#9 World 轴变换与缩放基例、#10 尺寸/铺幅/计数、soft fade；**不得记为「已追平」**。

## 第十三轮：renderFrame 抓帧不幂等定位与修复（2026-11-26）

### 1. render 调用链排查（render 时顺带推进项逐项核对）

调用链：`renderFrame(time)` → `seek(time)` → `seekQuarks(time)`（每系统 `restart()` 后按固定步长 `1/30` 重放 `quarks.update(d)`）→ `syncUberfxTime(time)` → `applyTransforms(time)` → `controls.update()` → `composer.render()` / `renderer.render()`。

| 嫌疑状态 | 核对结论 | 证据 |
| --- | --- | --- |
| 模拟步进 | seek 内 restart + 固定步长重放，本身可复现；RNG 流在 `system.restart` 包装里 `resetStream(streamKey)`，二次 seek 序列自洽 | quarksBridge L1315-1319；`qa-seed-state.mjs` 跨进程计数/位置/速度/年龄/寿命哈希 diffs=0 |
| **noise 时钟** | **根因**：`Noise` 行为内 `elapsed += delta`（update）、`duration += delta`（frameUpdate）；`ParticleSystem.restart()` 遍历 `behavior.reset()`，而 `Noise.reset()` 原为空实现 → 时钟残留并在下一轮重放继续累加 | live 快照：系统 `pia9bsl` Noise `elapsed` 87.9849→152.8549、`duration` 6.9293→11.9343，posHash 1688125825→1727928656；其余 10 系统 alive / trailLen / posHash 两轮全等 |
| trails 顶点追加 | 非根因：`TrailParticle.reset()` 清 `previous` 链表；快照 trailLen 两轮全等，render 时不追加 | `qa-idem-inspect.mjs` 两轮快照比对 |
| composer 帧号 / TAA / bloom RT | 非根因：preset `doc.bloom=true` 走 `composer.render()`，但 UnrealBloomPass 无时间反馈累积（无 TAA、无 ping-pong 反馈）；`controls.update()` 仅阻尼，无交互不动相机 | engine L156-163 / L865-872 |
| texture pan 累计 | 非根因：`stepPanning` 只在播放循环 `stepEmitters(dt)` 里推进，seek / renderFrame 不调；二次抓帧不改 offset | engine L675-684 / L664-672 |

### 2. 复现探针与修法

- 探针：`tools/qa-render-idempotent.mjs`（同进程同 t 连续 N 次 `renderFrame(t)`，逐次读回画布哈希 + diffPx + 存 PNG）；`tools/qa-idem-inspect.mjs`（两轮内部状态快照：计数 / alive / trailLen / posHash / 各行为时钟 / 贴图 offset）。
- 修法（只动 vendor 行为复位，不拆 `renderOnly()`）：`src/vendor/quarks/core/behaviors/Noise.ts` 的 `reset()` 清零 `elapsed/duration`，对齐 `ApplySequences.reset()` 模式。根因是行为时钟未随 restart 复位，不是 render/update 在 vendor 内耦合；播放循环 `stepEmitters` 行为不变。
- 未改：effects / api 数值；engine 播放路径；**0 commit**。
- 旁证缺口（未改）：`EmitSubParticleSystem.reset()` 同样为空，`subEmissions[i].time` 不复位；本预设运行时行为表内无该行为，留待含子发射的特效复核。

### 3. 修后验收（seed=1234）

- **同进程 5 次同 t 抓帧**：3 个时刻各 **5/5 diffPx=0、maxCh=0**，哈希逐轮恒定；PNG 对（r1 vs r2）经 `qa-diff-inspect.py` 复核均 diffPx=0。
- **跨进程 1024²**：3 对 × 8 帧（`docs/sq-csb-r13-p1/-p2/-p3` 各 a/b）**24/24 diffPx=0**；逐帧 PNG 字节长度 a/b 全等。
- **模拟确定性**：`qa-seed-state.mjs` 跨进程 **TOTAL system-frame diffs=0**；`qa-seed-frames.mjs` 160² 直读 8/8 **MAE=0.00000 / maxDiff=0 / diffPx=0**。
- 工程：`npm run build` ✓ **220 modules**，墙钟 18.67s，产物 `dist/assets/index-K_WiqITs.js`（1427.41 kB / gzip 395.03 kB）；`vue-tsc --noEmit` 干净。

### 4. 复现哈希表

同进程画布读回哈希（`qa-render-idempotent.mjs`，1024²，seed=1234；哈希为探针内逐通道 FNV 式累加，仅作本环境复现对照）：

| t (s) | round1 | round2 | round3 | round4 | round5 | diffPx(>2) | maxCh |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.251 | 2894898955 | 2894898955 | 2894898955 | 2894898955 | 2894898955 | 0 | 0 |
| 5.005 | 2303636481 | 2303636481 | 2303636481 | 2303636481 | 2303636481 | 0 | 0 |
| 10.01 | 3951984248 | 3951984248 | 3951984248 | 3951984248 | 3951984248 | 0 | 0 |

跨进程 1024² 逐帧 diffPx（3 对 × 8 帧，帧序 00–07）：

| 对 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| p2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| p3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### 5. 结论

- 第十二轮残留的 60–104 px/帧（同进程二次 `renderFrame` 放大到 96k–129k）根因 = **抓帧路径行为时钟不幂等**（`Noise.elapsed/duration` 未随 restart 复位），**非模拟本体、非 composer/bloom 累积、非 trails 顶点追加**。
- 修后 seed 双口径归零：同进程 5/5、跨进程 24/24、state 哈希 0、160² 直读 0；R12 §6 中「后端微差 / 硬件 GPU 对照存疑」的判断在本环境已被归零结果取代。
- 既有渲染语义缺口仍未闭环：#2 白核/ramp、#9 World 轴变换与缩放基例、#10 尺寸/铺幅/计数、soft fade；**不得记为「已追平 Unity 成片」**。

## 第十四轮：trails 修复后复验 + 账本更正（2026-11-26）

### 1. 代码现场复核

- trails 根因修复在位：`src/core/quarksBridge.ts:686-689` 固定 `followLocalOrigin:false`，`worldSpace` 仍由 `system.worldSpace` 独立透传；对齐 vendor Trail 缺省 `ParticleSystem.ts:648-652`。
- `Noise.reset()` 时钟复位在位（R13）。
- 本轮未改 effects / api 数值；**0 commit**。

### 2. seed 复验（seed=1234，trails + Noise 两条修复叠加后）

- **模拟确定性**：`qa-seed-state.mjs` 跨进程 8 帧 × 11 系统，计数 / 位置 / 速度 / 年龄 / 寿命哈希 **TOTAL system-frame diffs=0**。
- **160² 直读**：`qa-seed-frames.mjs` 8/8 **MAE=0.00000 / maxDiff=0 / diffPx=0**。
- **1024² 跨进程**：3 对 × 8 帧（`docs/sq-csb-r14-p1/-p2/-p3` 各 a/b）**24/24 diffPx=0**；无黑帧（三对 meanLum 均 0.0658、brightFrac>60 0.0098）；逐帧 PNG 字节长度 a/b 全等。

逐帧 diffPx（帧序 00–07）：

| 对 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| p2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| p3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### 3. 工程与 trace

- `npm run build`：✓ **220 modules**，墙钟 19.51s，产物 `dist/assets/index-Bfc5FZW5.js`（1427.41 kB / gzip 395.03 kB）；`vue-tsc --noEmit` 干净。
- `tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。

### 4. 账本 / 地图更正

- R12 §3 trails 结论改为链：**几何构建 → 帧级黑屏/退化 → 根因 `followLocalOrigin` 误映射 → 已修 → 帧级可见**（aura #3 diffPx 16418 / 6.2630%；radial #3 diffPx 157 / 0.0599%），附文件:行；旧「段数/drawCount 即已渲」结论作废。
- R12 §6 残留像素数字标注为修复前口径；最终 seed 以本轮 24/24 帧 0 差为准。根因三条均已修：Noise 行为时钟未复位（R13）、抓帧预热 / UI 覆层（R11）、trails `followLocalOrigin` 误映射（R14）。
- 语义地图 §14.5.2 / §17.2 同步：trails **已栅格化，限 quarks 桥接路径**；缺口列表保留——`colorOverTrail` 独立渐变、Ribbon/Stretch mode、`ribbonCount>1`、`minVertexDistance`、`textureScale`、`dieWithParticles=false` 留存、`sizeAffectsLifetime`、自研 Sprite 路径。

### 5. 结论

- seed 确定性在两条渲染修复叠加后全口径归零：state 哈希 0、160² 直读 0、1024² 跨进程 24/24 0；R12/R13 记录的残留差均为修复前口径。
- 既有渲染语义缺口仍未闭环：#2 白核/ramp、#9 World 轴变换与缩放基例、#10 尺寸/铺幅/计数、soft fade；**不得记为「已追平 Unity 成片」**。

## 第十五轮：目标切换（2026-11-27，选型 + R0 差距框架，未调参）

### 1. 目标 slug

- **`holy_buff_crystals_aoe`**（prefab `Holy_Buff_Crystals_AoE.prefab`，vfx `effects/holy_buff_crystals_aoe.vfx.json`，281 对象，duration 10.01s，fov46 机位 `[15.4109,5.9866,48.8013]→[0,-3.26,0]`）。
- 全库打分：674 文件 = 666 主 preset + 4 个 `__guid8` 副本；权重 mesh 3 / trails 2 / distortion 2 / TAS 2 / sub 2 / force·limit·velocity 各 1 / 材质 1 / system 1。产物 `docs/unity-probe/target-candidates.json`、`target-candidates.md`。
- 选型理由：279 个真值齐全 preset 里加权总分最高 **1005**；齐全池第二名 `arpg_arcane_rune_explosion` **457**（差 548）。Top 8 中前四/后三均有硬阻塞：`WaterSplash`/`CaracolSphere` mesh 缺资产、`Uber Matcap`/`Piloto Warp` shader 未实现；本目标 shader 全 `UberFXSG`，贴图/mesh 全命中，无 trails、无 World 轴、`scalingMode=0`、TAS `timeMode=Lifetime`，避开已知缺口簇。

### 2. 指标表（目标 vs 齐全池第二名）

| slug | score | systems | mesh | trails | distort | TAS | sub | velocity | mats | noise | size3D | bursts | shapeKinds | maxPart |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **holy_buff_crystals_aoe** | **1005** | 281 | 67 | 0 | 114 | 81 | 1 | 105 | 26 | 32 | 16 | 212 | 3 | 241400 |
| arpg_arcane_rune_explosion | 457 | 132 | 30 | 0 | 73 | 18 | 0 | — | 23 | — | — | — | — | — |

### 3. 参考帧路径与采集状态

- **Unity 参考帧本轮跳过**：开工前检查到 PID 65480（`Tuanjie.exe -batchmode … MatProbe.Dump`）仍持有 `Temp/TuanjieLockfile`；其产物 `docs/matprobe-speedbuff.json` 已于前一日 20:35 写完，进程 CPU 近零增量，属上一轮遗留挂起批处理。按约定不抢占工程，未启动第二个编辑器；`docs/unity-ref/holy_buff_crystals_aoe_{auto,cam46,solo_cam46}/` 未生成。复跑命令见 `docs/unity-probe/holy_buff_crystals_aoe-r0.md` §4.3。
- **我方同机位已采集**：`tmp-holy_buff_crystals_aoe-ours/`（`full/` 8 帧 + `solo/` 8 层 × 8 帧，seed=1234，1024²，指标汇总 `metrics.json`）。
- 逐层 solo 8 层：`Fire_Flames_Green_add_soft`(24)、`mat_GOW_Flare_Cross_Add`(32)、`Flecks_Clipped_Alpha 1`(16)、`Simple_StarDust_Noise`(16)、`Geometric_Shield_Border_Add_soft`(16)、`Add_Glow 1`(24)、`RandomShape_Rainbow_particle_Alpha_soft`(8)、`Flecks_Goopy_Alpha`(8)；其余 20 个唯一名按复杂度排在 Top 8 之后，`DefaultHDParticleMaterial`(28) 空壳层与根节点跳过。

### 4. R0 差距摘要（我方口径；Unity 列待补）

全幅 8 帧（我方）：meanLum **0.0460**、bright>60 **0.0048**、cover **0.1691**、maskMean **0.0973**、peak **0.5494**、bbox **0.905×0.778**。逐层 solo 数字与归因候选见 `docs/unity-probe/holy_buff_crystals_aoe-r0.md` §6/§7。

- 待 Unity 帧到位后按缺口排序的 3 个语义项：① 帧时间基/发射窗口对齐（短寿命层 dur 0.05/0.8/1.5，先排除窗口错位假缺口）；② Mesh 几何与尺寸链（`Geometric_Shield_Border_Add_soft` 16 mesh 实例 + 1 death-sub）；③ 颜色链/软边（Fire_Flames、Add_Glow 加色层）。

### 5. 变更与验收

- 新增探针工具：`tools/unity-probe-targets.mjs`、`tools/unity-probe-layers.mjs`、`tools/unity-probe-metrics.mjs`；未改 `src/` 渲染逻辑，未改 effects/api 数值；0 commit。
- 验收状态：本轮 shell 因 C: 盘 ENOSPC（命令脚本临时文件写不进）不可用，`npm run build` / `vue-tsc --noEmit` / `qa-trace` 尚未在本轮复跑；无 src 改动，基线预期沿用 R14（build 220 modules、tsc 干净、trace 差异 0），待 shell 恢复后补跑确认。

### 6. 收口补跑（2026-11-27 晚，C: 盘释放后）

- **验收复跑**：`npm run build` 220 modules、JS 1427.41 kB / gzip 395.03 kB、css 35.90 kB / gzip 7.54 kB、15.69s；`vue-tsc --noEmit` exit 0 干净；`qa-trace` 1845 行（一致 1712 / 派生 100 / 无出处 33 / 差异 0）。与 R14 基线一致，无回归。
- **Unity 锁解除**：PID 65480 核查为遗留挂起 `MatProbe.Dump` 批处理（CPU 近零、产物/锁文件停在昨日 20:35、日志仅 licensing 心跳、无交互窗口），已强制终止并清 `Temp/TuanjieLockfile`；杀后无残留 VFXRef 编辑器进程。
- **Unity 参考帧已渲**：`docs/unity-ref/holy_buff_crystals_aoe_{auto,cam46}/` 各 8 帧 + `..._solo_cam46/<层>/<层>/` 8 层 × 8 帧；281 systems。Unity 实测 span=5.00s。指标汇总 `docs/unity-probe/holy-unity-metrics.json`；对照条带 `docs/cmp-holy-r15-*.png`。
- **对齐基重抓我方**：旧 ours 走 doc.duration 10.01 口径；本轮按 Unity span 5.00s 重抓 `tmp-holy_buff_crystals_aoe-ours5/`（`metrics5.json`），8 层实例数与 Unity solo 命中数全部对齐（24/32/16/16/16/24/8/8）。
- **语义项 ①（帧时间基/发射窗口）已复核**：delay 1.5s 层我方 00/01 帧正确留空、02 帧出现，与 Unity 单帧爆发包络一致；Goopy/Clipped 存活窗口两侧吻合；窗口错位假缺口排除。剩余差距为横向铺开（bboxW）与掩膜内亮度，归位置链与颜色链。StarDust 在 Unity 侧全空，列为待运行时粒子数探针的开放异常，未判我方缺口。详见 r0.md §7.2。
- 新增探针：`unity-probe-layers-api.mjs`、`unity-probe-unity-metrics.mjs`、`unity-probe-ours5-metrics.mjs`、`qa-perframe.py`、`qa-strip-r15.py`；未改 src/effects/api 数值，0 commit。

## 第十六轮：语义项 ② 横向铺开 / Mesh 几何与尺寸链（2026-11-27，位置链修复）

### 1. 根因

- 最大可见差距：Unity 各 solo bboxW 0.42–0.51 横向薄带，我方 ours5 0.02–0.16 聚拢原点。api 每实例带 `worldPos`（8 方位圆环，x/z 半径 5.93/8.38，y≈3.2–3.4），落 vfx 后 `transform.position` 只保留本地 `localPos`（x/z=0），圆环摆位写进独立字段 `unityWorldPos`。引擎根 Group 无父级嵌套，`applyTransforms` 只读 `transform.position`，`unityWorldPos` 此前仅 Inspector 展示、渲染链路不消费 → 8 个圆环摆位发射器被压到 x/z=0 轴线。
- 转换器口径（`tools/unity-apply-api.mjs:266-273`）：scale=lossyScale（世界）、unityWorldPos=worldPos；本目标 localRot=0、lossy=[1,1,1]，旋转/缩放世界==本地，唯一缺失世界位置。

### 2. 改动（只改 src，未动 effects/api 数值，0 commit）

- `src/core/engine.ts:584-589` `applyTransforms`：基位置优先 `obj.unityWorldPos`（长度 3），缺省回退 `obj.transform.position`；tracks 位置键仍后置覆盖，旋转/缩放链路不变。
- `src/core/types.ts`：`ParticleDoc.unityWorldPos` 注释更新为渲染落位字段；补 `bursts[].countMin/countMax` 留痕类型；`ModelDoc` 补 `unityWorldPos` 声明。
- burst 计数 MinMax 试接（bridge `IntervalValue`）双进程幂等放大到十万级 diff，**已回退**，bridge 最终无 diff；列为开放项（§r0.md 7.3.6）。

### 3. 指标（Unity / ours5 修复前 / ours16 修复后，span 5.00s cam46 1024²）

| 层 | bboxW U/O5/O16 | maskMean U/O5/O16 | peak U/O5/O16 |
| --- | --- | --- | --- |
| Fire | 0.505/0.091/0.461 | 0.457/0.370/0.266 | 1.000/1.000/0.988 |
| mat_GOW | 0.473/0.158/0.523 | 0.212/0.126/0.084 | 0.949/0.618/0.481 |
| Clipped | 0.473/0.143/0.441 | 0.167/0.118/0.113 | 0.488/0.150/0.151 |
| Geometric | 0.433/0.083/0.466 | 0.310/0.508/0.470 | 0.857/0.979/0.930 |
| Add_Glow | 0.457/0.131/0.508 | 0.147/0.199/0.096 | 0.881/0.864/0.426 |
| RandomShape | 0.474/0.126/0.479 | 0.038/0.010/0.009 | 0.125/0.023/0.020 |
| Goopy | 0.418/0.019/0.371 | 0.033/0.029/0.049 | 0.095/0.046/0.092 |
| StarDust | 0.000/0.080/0.450 | 0.000/0.197/0.192 | 0.000/0.372/0.359 |

横向铺开（bboxW）闭环：8 层 solo 修复后 0.371–0.523，落入 Unity 0.418–0.505 薄带区间。剩余差距为 maskMean/peak（颜色链/尺寸）与 Goopy/Clipped bboxH 偏薄，归语义项 ③。

### 4. 验收（r16）

- `npm run build`：220 modules，JS 1427.49 kB / gzip 395.05 kB，css 35.90/7.54 kB，15.91s；与基线同模块数，体积 +0.08 kB。
- `npx vue-tsc --noEmit`：exit 0 干净。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0。
- seed 幂等：基线双进程 diffPx 8485/8520/1/0/0/0/0/0；r16 位置修复后 0/0/18733/15516/7638/6420/6938/12611。晚帧漂移系既有 seek/时间基确定性缺口在薄带铺开后显形（非本轮新增随机源），严格 diffPx=0 未达成，列开放项待时间基确定性闭环复测。

### 5. 产物与开放项

- 探针：`tools/unity-probe-ours16-metrics.mjs`、`tools/qa-strip-r16.py`；帧 `tmp-holy_buff_crystals_aoe-ours16/`（metrics16.json）；条带 `docs/cmp-holy-r16-*.png`（不入库）。
- 未闭环：① burst 计数 MinMax 随机（待时间基确定性先闭环）；② Geometric meshBounds center y=-0.671 偏移、lengthScale=-1 语义、shape=false 未退化点发射；③ maskMean/peak/bboxH 颜色链与尺寸/朝向（语义项 ③）；④ StarDust Unity 侧全空，待运行时粒子数探针；⑤ seek 推帧/timeMode 确定性。

### 6. seed 幂等闭环（r17 补修，2026-11-27）

#### 6.1 真回归 vs 掩膜假象判定

- 口径：两个独立 headless Chrome 进程，`?seed=1234`，`playing=false`，显式 `renderFrame(t)`，帧时刻 0.625/1.250/1.875/2.500/3.125/3.750/4.375/5.000（span 5）。
- 先跑逐粒子状态哈希（`tools/qa-seed-state.mjs`，按 `rt.id` 对齐）定位：改动前 holy preset **TOTAL 39 个 system-frame 差异**，聚合到 3 个持续发射层——`Flecks_Clipped_Alpha 1` 11 次、`RainbowSided_Soft` 24 次、`Smoke_loop_flipbook_thingy_alpha_soft` 4 次。两侧存活粒子数差 1（如 5/4、12/13），age/life 不同（A age 1.375/life 1.80 vs B age 1.875/life 1.96），flipbook 随机槽不同（A tile 9/7/14 vs B 19/17/19），部分粒子值相同但在数组里错位洗牌。状态层（数量/年龄/寿命/随机槽）已不一致，**确认真回归，不是裁形/掩膜假象**；差异落在持续发射层的 emitter 随机状态，而非几何遮罩。
- A/B 位置回退（r16 已记录）：把 `applyTransforms` 世界坐标临时回退 `transform.position`，粒子聚拢原点时晚帧 diffPx 被叠加掩膜平均掉；铺开到圆环薄带后逐粒子偏移才越过阈值显形。本轮状态哈希证明残留差异与位置落位无关，根因在随机流，位置链保持 r16 的 `unityWorldPos` 优先取值，未回退。

#### 6.2 根因（file:line）

- **RNG 流键重名冲突**：`src/core/quarksBridge.ts:565`（改动前）`streamKey = String(doc.name || doc.goPath || 'system')`。本 preset 有 **23 组重名对象**（`RainbowSided_Soft` 8 例、`Smoke_loop_flipbook_thingy_alpha_soft` 9 例、`Flecks_Clipped_Alpha 1` 16 例、`Fire_Flames_Green_add_soft` 24 例等），`goPath` 未导出为 undefined；同名整组实例在 `rng.ts` 的 `streams` Map 里共享同一键 → 同一条 mulberry32 流。
- **全局 currentKey 在 update 期间滞留**：`src/core/rng.ts:19` `currentKey` 是模块级单值；`src/vendor/quarks/three/BaseBatchedRenderer.ts:217-224` `update()` 内部循环逐系统 `ps.update(delta)`，系统更新期间没有任何机制把流切回当前系统。全局 `currentKey` 停留在「最后构建的系统」上，重名/异步 mesh 重建（`engine.ts:731` `onMeshReady` 回调重建）的系统在 update 阶段交错消费同一条流；跨进程异步回调到达顺序不同 → 流消费序列错位，表现为发射计数差 1、age/life 错位、随机槽不同、粒子顺序洗牌。
- **时间基排查结论**：`seekQuarks(time)`（`engine.ts:797-821`）先全体 `restart()`，再按固定步长 `1/30` 用「目标 t − 上一帧 t」循环 `update(d)`；`ParticleSystem.update(delta)`（`vendor/quarks/three/ParticleSystem.ts:971-1063`）只消费传入 delta，内部无 `Date.now()/performance.now()`。墙钟 `clock.getDelta()`（`engine.ts:884`）只在 `loop()` 播放态（`playing=true`）走 `stepEmitters(dt)`；qa 抓帧口径 `playing=false` + 显式 `renderFrame(t)`，不走该路径。**seek 路径无墙钟依赖**，时间基不需要改；缺口在随机流绑定，不在 delta 来源。

#### 6.3 改动（只改 src，未动 effects/api 数值）

- `src/core/quarksBridge.ts:566`：`streamKey` 优先取实例 `doc.id`（唯一），回退 `doc.name`/`goPath`；`quarksBridge.ts:1323` 在系统上挂 `__streamKey = streamKey`，供引擎逐系统绑定。
- `src/core/engine.ts:15`：`import { setStream } from './rng'`。
- `src/core/engine.ts:684-692`：新增私有 `stepQuarks(dt)`——先逐系统 `setStream(qs.__streamKey || rt.id)` 再 `qs.update(dt)`，最后统一刷新所有 batch（与 `BatchedRenderer.update` 等价）；`engine.ts:674`（播放态 `stepEmitters`）与 `engine.ts:834`（seek 快进 `seekQuarks`）两处 `this.quarks.update(...)` 改为 `this.stepQuarks(...)`。
- 工具脚本（非 src）：`tools/qa-seed-state.mjs` 状态对比按 `rt.id` 对齐（消除运行时 Map 顺序造成的假 diff）；`tools/qa-seed-frames.mjs` 补 `PRESET` 参数（默认旧 preset，行为不变）。

#### 6.4 幂等实测（seed 1234，双/三 headless 进程）

**holy_buff_crystals_aoe，1024²，span 5，3 对×8 帧，`qa-diff-inspect.py` 阈值 >2：**

| 帧 t | 0.625 | 1.250 | 1.875 | 2.500 | 3.125 | 3.750 | 4.375 | 5.000 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 改动前（r16 pos-only）diffPx | 0 | 0 | 18733 | 15516 | 7638 | 6420 | 6938 | 12611 |
| 改动后 对 A/B | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 改动后 对 C/D | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 改动后 对 E/F | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- `tools/qa-seed-frames.mjs 1234 160 ... holy_buff_crystals_aoe`：8/8 `MAE=0.00000 maxDiff=0 diffPx(>2)=0`，TOTAL MAE 0。
- `tools/qa-seed-state.mjs 1234 ... holy_buff_crystals_aoe 5`：**TOTAL system-frame diffs=0**（改动前 39）。

#### 6.5 回归验收

- `npm run build`：✓ **220 modules**，墙钟 16.32s，`dist/assets/index-BltqUs5P.js` **1427.66 kB** / gzip **395.11 kB**，css **35.90 kB** / gzip **7.54 kB**；模块数与基线一致，JS +0.17 kB（流绑定分支），无回归。
- `npx vue-tsc --noEmit`：exit 0，干净无错。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，与基线一致。
- 旧 preset `character_speed_buff_loop` 回归（默认参数，span 1）：
  - `qa-seed-frames.mjs 1234 160`：8/8 `MAE=0.00000 maxDiff=0 diffPx=0`，TOTAL MAE 0（24/24 口径保持全零）。
  - `qa-seed-state.mjs 1234 ... character_speed_buff_loop 1`：**TOTAL system-frame diffs=0**。
  - 结论：流键/逐系统绑定改动**未破坏旧基线**；旧 preset 无重名实例，`doc.id` 优先不改变其流序列。

### 第十七轮：颜色/尺寸链、burst MinMax、Geometric mesh（2026-11-27）

#### 7.1 范围与口径

按 r0.md §9 推进 ①颜色/尺寸链、②burst 计数 MinMax、③Geometric mesh 三处；只改 `src/`，未动 `effects/*.vfx.json` / `unity-api/*.json` 数值。口径 cam46 1024² span 5.00s 8 帧 seed 1234；我方帧 `tmp-r18/`。

#### 7.2 改动 file:line（本轮仅 `src/core/quarksBridge.ts`）

- **②burst MinMax**：`quarksBridge.ts:55-77` 新增 `BurstCountGen`（[min,max] 整数含两端，随机槽 `startGen` 取一次，restart 重新 startGen，不随帧重取）；`quarksBridge.ts:1195-1215` 读 `doc.bursts[].countMin/countMax` 建区间生成器，缺失回退标量 `ConstantValue(burstCount)`。
- **③c shape-off 单点退化**：`quarksBridge.ts:246-247`，`doc.modules.shape===false` → `Q.PointEmitter`（Geometric / mat_GOW / Add_Glow）。
- **③b lengthScale 负值**：`quarksBridge.ts:480-481`，负号保留（镜像 + |ls| 拉伸），不再 `>0?ls:1` 落成 1。
- **③a meshBounds.center**：核实 `unityMeshes.ts:141-154` 只均匀缩放不平移，FBX 顶点原生 center 偏移按比例保留；Geometric pivot=[0,0,0] 不触发平移，无需额外代码（再补 translate 会二次偏移）。
- **①颜色/尺寸链**：本轮未改 shader/bridge 算术；逐层通道/混合/尺寸真值→落点对应表见 r0.md §9.1。通道挑选、α override、加色/普通混合、startColor×colorOL×MainTex 乘法顺序已在 `tile_fragment.glsl.ts:18/32-33/37-38/40-41` 与 `quarksBridge.ts:99/523/560/769/753-766/783` 落齐；未抬 brightness/曝光/toneMapping。

#### 7.3 burst 上一版十万级 diff 根因

r16 试接 IntervalValue 时，全局 RNG `currentKey` 在 `BatchedRenderer.update` 逐系统循环期间滞留（r17 已由 `engine.ts:684-692 stepQuarks` 逐系统切流修复）；burst 计数 genValue 与 emitter 随机槽交错抢被污染的流，跨进程异步构建顺序不同即错位，叠加 burst 触发帧浮动放大到十万级。r17 流隔离后本轮补区间，确定性通过，无回退方案。

#### 7.4 改后逐层指标（Unity / ours16 / ours18；完整表见 r0.md §9.4）

| 层 | maskMean U/O16/O18 | peak U/O16/O18 | bboxW U/O16/O18 | bboxH U/O16/O18 |
| --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.4570/0.2661/0.2772 | 1.000/0.9877/1.0000 | 0.505/0.461/0.461 | 0.090/0.099/0.094 |
| mat_GOW_Flare_Cross_Add | 0.2122/0.0838/0.0979 | 0.9492/0.4809/0.6942 | 0.473/0.523/0.478 | 0.109/0.115/0.094 |
| Flecks_Clipped_Alpha 1 | 0.1671/0.1134/0.1161 | 0.4882/0.1507/0.1581 | 0.473/0.441/0.475 | 0.080/0.111/0.146 |
| Simple_StarDust_Noise | 0/0.1918/0.1910 | 0/0.3594/0.3008 | 0/0.450/0.454 | 0/0.102/0.104 |
| Geometric_Shield_Border_Add_soft | 0.3103/0.4696/0.4709 | 0.8570/0.9295/0.9225 | 0.433/0.466/0.441 | 0.098/0.096/0.091 |
| Add_Glow 1 | 0.1470/0.0957/0.0843 | 0.8809/0.4263/0.4495 | 0.457/0.508/0.472 | 0.095/0.140/0.109 |
| RandomShape_Rainbow_particle_Alpha_soft | 0.0380/0.0093/0.0089 | 0.1250/0.0202/0.0195 | 0.474/0.479/0.492 | 0.116/0.137/0.136 |
| Flecks_Goopy_Alpha | 0.0333/0.0491/0.0322 | 0.0951/0.0922/0.0445 | 0.418/0.371/0.202 | 0.062/0.035/0.035 |
| full | meanLum 0.0807/0.0438/0.0437；maskMean 0.1862/0.0979/0.0930；peak 0.9516/0.6492/0.6626；bboxW 0.700/0.761/0.762；bboxH 0.700/0.629/0.637 |

#### 7.5 验收实测

- `npm run build`：✓ **220 modules**，18.25s，JS **1428.43 kB** / gzip **395.29 kB**，css **35.90/7.54 kB**。
- `npx vue-tsc --noEmit`：exit 0。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**，无新增无出处。
- holy seed 1234：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 160² 8/8 MAE 0；1024² 两对（A/B、C/D）各 8 帧 diffPx 全 0。
- 旧 preset `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 MAE 0。本轮改动未破坏旧基线。

#### 7.6 仍未闭环

颜色幅度（Fire/Goopy/Clipped maskMean、mat_GOW/Add_Glow peak）、覆盖率/贴图软度、StarDust 空层运行时探针；既有避让缺口（trails 渐变、Ribbon/Stretch、minVertexDistance、textureScale、dieWithParticles、sizeAffectsLifetime、TAS fps、World 轴 OL、noise remap、localScale 0.5、soft fade depth prepass）延续 r0 §7.4/§10.2。本 preset 为「确定性骨架 + 字段链路对齐」基准，未达视觉完成标准收口。

### 7.7 第十七轮补：A alpha-test clip 复核 / B Goopy 包络复核（2026-11-27，未改 src）

#### 7.7.1 范围与口径

承接 r0.md §9.2b：A 复核 `_ALPHATEST_ON` 按 Unity 语义的片元裁剪是否按材质门控落地；B 定位 Goopy bboxW/H 窄化是 PointEmitter 压点还是 lengthScale 镜像反向。本轮**未改 `src/`**，未动 `effects/*.vfx.json` / `unity-api/*.json` 数值，未抬 brightness/曝光。口径 cam46 1024² span 5.00s 8 帧 seed 1234，我方帧 `tmp-r19/`。

#### 7.7.2 A 字段溯源与链路

- api 真值：StarDust 16 实例 `mats[0]=Simple_StarDust_Noise_Add`，`f_AlphaClip=1`、`f_Alpha_Clip_Threshold=0.5`、`c_MainAlphaChannel=[1,0,0,0]`、`SrcBlend5/DstBlend1`；全库 `f_AlphaClip=1` 材质共 16 个，全部属 StarDust，其余 7 层 `clip=0`。
- 落点（既有代码复核在位）：`quarksBridge.ts:566` clip 开关/阈值、`:565/:578` alphaCh、`:652` alphaTest、`:654` uberfx；`SpriteBatch.ts:50-53` `USE_ALPHATEST`、`:162` uClip、`:167` `UBERFX_CLIP`（仅 clip>0）、`:172-173` uAlphaCh；`tile_fragment.glsl.ts:33` chA=dot(texel,uAlphaCh)、`:41` 乘顶点 alpha、`:92-94` `if(a<uClip) discard`；`particle_frag.glsl.ts:8/:70` alphatest pars/chunk。
- 实测 StarDust solo：00/01 空，02–07 残留；maskMean 0.1918（O16）→ **0.1900**（O19），peak 0.3594 → **0.3413**，cover maskFrac 0.0001。未降到 ≤0.02。
- 归因：clip 门控已裁掉近黑 R 片元（cover 万分之一级），存活点只在 mask R 峰值处；我方生命期/顶点 alpha 衰减高于 Unity（变体 B Unity vA≈0.199，我方探针 0.362/0.393/0.423），亮 R 处 `R×vA` 仍 ≥0.5。残留属 alphaOL/fade 衰减链，非 clip 阈值缺失。其余 7 层 clip=0 不受影响（逐层 Δ 见 r0.md §9.2b A 表）。

#### 7.7.3 B 真值 → 我方 → 期望

| 项 | api 真值 | 我方落点 | 判定 |
| --- | --- | --- | --- |
| shape | `moduleEnabled.shape=true`，Sphere radius 3.1 / thickness 0.12 / angle25 / scale[1,1,1] | `quarksBridge.ts:246-247` 未进 PointEmitter；`:302` SphereEmitter{3.1,0.12} | 排除 PointEmitter 压点 |
| render 模式 | api mode=1 Stretch，align View；vfx unityMode=1 | 探针 `q.renderMode=1` StretchedBillBoard | Stretch 已启用 |
| lengthScale | `render.lengthScale=3` 正值，velocityScale 0，spin.stretch 2.5 | `:480-481` 正号保留；`:664/:727-728` lengthFactor2.5/speedFactor0 | 排除负号镜像反向 |
| 速度 | startSpeed0；orbitalX0~5/Y0~2/Z−2~2/radial−9，Local；speedModifier 1→0.0138 | `:831-893` 轨道 ω×r + radial 已挂；探针 vel avg 0.87–1.44 / max 3.15–4.91 | OL 已接 |

Goopy 指标：maskMean 0.0491（O16）→ **0.0411**（O19，Unity 0.0333）；peak 0.0922 → **0.0623**（U 0.0951）；bboxW 0.371 → **0.391**（U 0.418，容差 0.368–0.468 ✅）；bboxH 0.035 → **0.022**（U 0.062，容差 0.042–0.082 ❌ 偏低）。O18 记录的 bboxW 0.202 本轮 seed 固定重抓未复现，属稀疏短寿命包络采样波动；残留 bboxH 待尺寸轴/倒置语义复核，未编系数强拉。

#### 7.7.4 验收实测

- `npm run build`：✓ **220 modules**，JS **1428.43 kB** / gzip **395.29 kB**，css **35.90 / 7.54 kB**。
- `npx vue-tsc --noEmit`：exit 0。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- holy seed 1234：`qa-seed-state` TOTAL diffs=0；`qa-seed-frames` 1024² 8/8 MAE 0 / maxDiff 0 / diffPx 0。
- 旧 preset `character_speed_buff_loop`：`qa-seed-state` TOTAL diffs=0；`qa-seed-frames` 8/8 diffPx 0。
- 全幅 8 帧 + 8 层 solo 重抓 `tmp-r19/`，三列（Unity/O16/O19）见 r0.md §9.4b。

#### 7.7.5 仍差多少

- A：StarDust 未达 Unity 全空；maskMean 0.1900 / peak 0.3413，待 alphaOL/fade 衰减链把变体 B 顶点 alpha 压到 Unity ≈0.199 量级后复核 clip 残留。
- B：Goopy bboxW 已入容差；bboxH 0.022 距下界 0.042 差 0.020，待 StretchedBillBoard 薄轴宽度 + size min/max 倒置语义对齐。
- 其余层颜色幅度/覆盖率缺口与既有避让缺口延续 r0 §10.2，未在本轮新造结论。

### 7.8 第十八轮：alphaOL/fade 链探针 + 颜色幅度定量 + Goopy 薄轴闭环（2026-11-27）

#### 7.8.1 探针与口径

- 新增通用材质 uniform 探针 `D:\unity-editor\projects\VFXRef\Assets\Editor\AlphaColorProbe.cs`；原始数据 `docs/unity-probe/alpha-color-probe.json`。span 5.00s 8 等间隔帧，逐帧逐层读粒子 `startColor`/当前 `color`/`age`/`normT`/colorOL 渐变，以及实际绑定材质实例全部 float/color（`GetFloat/GetColor` + `HasProperty` + shader.name/keywords）。
- 重点层：Simple_StarDust_Noise、Fire_Flames_Green_add_soft、mat_GOW_Flare_Cross_Add、Add_Glow 1、Flecks_Goopy_Alpha。

#### 7.8.2 探针裁决（alpha 链 + 颜色幅度）

- **顶点 alpha law**：`vertexColor.a = startColor.a × colorOL.gradient.a`。逐样本比值 Unity/我方 law 预测：gow 1.0018、glow 0.9926、Fire 1.0000、StarDust 1.0028——我方顶点段无多乘/少乘/顺序错。
- **材质常量排查**：5 层 allFloats 枚举均**无** `_Intensity`、**无** `_SoftParticlesIntensity`；`_USERAMP=0` 全休眠（White/Mid/Last 色带不参与）；`_AlphaOverride` 是 override 贴图通道点乘（仅 Fire `_USEALPHAOVERRIDE=1`），我方 `tile_fragment.glsl.ts:34-39` 已接，非二次颜色乘；Gamma 走 NoColorSpace 原始 8-bit 路径，未漏 LinearToSRGB。
- **定量比值（Unity ÷ O20，数值除法）**：gow maskMean 2.1720 / peak 1.3640；glow maskMean 1.7861 / peak 1.9150；Fire maskMean 1.7936 / peak 1.0025（peak 截断不可诊断）；Goopy maskMean 0.9276 / peak 1.0393。顶点 RGB/alpha ≈1.000，残留缺口在下游贴图通道覆盖率 / soft fade 深度 prepass / 加色叠加粒子数，非顶点材质强度常数。

#### 7.8.3 改动（只改 `src/core/quarksBridge.ts`，未动 effects/api 数值）

| # | 段 | file:line | 改动 |
| --- | --- | --- | --- |
| 1 | colorOL RGB 色键时间 | `quarksBridge.ts:116-124` | 色键时间由按键位均分改为取 `c[k][3]`（`c=[r,g,b,t]`），缺失/越界才均分兜底 |
| 2 | startSize 反序区间 | `quarksBridge.ts:763-777` | TwoConstants min>max 按取值域归正 `sizeLo=min, sizeHi=max`，完整保留 `[low,high]` 随机，不再压成常数 `max` |
| 3 | Stretched 长轴倍率 | `quarksBridge.ts:673,737` | `lengthFactor` 由 `spin.stretch=2.5` 改接 `render.lengthScale`（缺省 1）；`speedFactor=0` 对应 velocityScale/cameraVelocityScale=0 |

- 全库扫描（818 vfx 文件）：size mode=3 且 min>max 反序 **1860** 实例 / **484** 文件；Stretched **2324** 实例（1524 带 lengthScale，800 缺省回退 1）。holy 内反序 40 实例、Stretched 24 实例；其他 preset 画面本轮未重抓比对，登记待复核。
- 未使用 0.55 类补偿系数；未抬 brightness/曝光/toneMapping。

#### 7.8.4 改后逐层指标（Unity / O19 / O20，cam46 1024² seed1234 span5.0，`tmp-r20/solo/`）

| 层 | maskMean U/O19/O20 | peak U/O19/O20 | bboxW U/O19/O20 | bboxH U/O19/O20 |
| --- | --- | --- | --- | --- |
| Fire_Flames_Green_add_soft | 0.4570/0.2726/0.2548 | 1.0000/1.0000/0.9975 | 0.505/0.431/0.431 | 0.090/0.100/0.098 |
| mat_GOW_Flare_Cross_Add | 0.2122/0.0983/0.0977 | 0.9492/0.6941/0.6959 | 0.473/0.477/0.479 | 0.109/0.089/0.095 |
| Add_Glow 1 | 0.1470/0.0826/0.0823 | 0.8809/0.4694/0.4600 | 0.457/0.472/0.472 | 0.095/0.109/0.109 |
| Simple_StarDust_Noise | 0/0.1900/0.1941 | 0/0.3413/0.3389 | 0/0.456/0.458 | 0/0.092/0.096 |
| Flecks_Goopy_Alpha | 0.0333/0.0411/**0.0359** | 0.0951/0.0623/**0.0915** | 0.418/0.391/**0.401** | 0.062/0.022/**0.062** |

Goopy ✅ 闭环：bboxH 0.022→0.062（Unity 0.062±0.02），bboxW 0.391→0.401（0.418±0.05），peak 0.0623→0.0915。

#### 7.8.5 验收实测

- `npm run build`：✓ **220 modules**，JS **1428.59 kB** / gzip **395.42 kB**，css **35.90 / 7.54 kB**。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 1024² 8/8 MAE 0 / maxDiff 0 / diffPx 0。
- `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 diffPx 0。

#### 7.8.6 仍差多少

- StarDust：未到 Unity 全空；O20 残留 maskMean 0.1941 / peak 0.3389（cover 0.0001），顶点 alpha law 与探针一致，残留片元 clip 前 soft/erosion 项或变体 B 衰减段待逐帧探针。
- gow/glow/Fire：顶点侧无缺失乘数，缺口在贴图通道覆盖率、soft fade depth prepass、叠加粒子数/寿命内 sizeOL 衰减；ramp/Intensity/SoftParticlesIntensity/AlphaOverride/Gamma 已探针排除。
- 全库 1860 反序 size 实例与 2324 Stretched 实例随语义统一变化，除 holy 外其他 preset 画面待下一轮重抓复核。

### 7.9 第十九轮：StarDust 残留定案 + 下游三项定量 + 全库回归抽样（2026-11-27）

#### 7.9.1 StarDust 片元残留（结论：未定位到单一变量/HLSL 行号，本轮未改 src）

- 逐段对照 Unity UberFXSG HLSL 与我方 GLSL：主贴图 R 通道（`tile_fragment.glsl.ts:33` ↔ HLSL L1057）、AlphaOverride 点乘（:34-39 ↔ L1061-62/1075）、soft fade（`soft_fragment.glsl.ts` ↔ L1080-81）、顶点 alpha（:41/80-82 ↔ L1087）、clip 阈值（:92-94 ↔ L1100）。
- 已排除：顶点 alpha law（匹配样本比值 1.0028）、soft fade 门控（`_USESOFTALPHA=0`）、AlphaOverride 门控（`_USEALPHAOVERRIDE=0`）、R 通道误用、顶点 RGB、粒子超发（我方 t2.5 存活 577 < Unity 832）；erosion 离线估算 ≈1。
- 剩余候选：①mask R 采样映射（mip/filter/flipbook 2×2 UV，首要，我方 dbg 簇面积/密度小于 Unity noclip 参考）；②`_ALPHATOMASK_ON` coverage dither 未实现；③erosion 逐粒子噪声实值未运行时复核；④clip 前 edge feather 未逐例核对。
- O21 复测：maskMean 0.1935 / peak 0.3616 / cover 0.0001 / bboxW 0.459 / bboxH 0.098（Unity 8 帧全空，目标 ≤0.02 未达标）。未下「我方缺层」结论，未调参掩盖。

#### 7.9.2 Fire / gow / glow 下游三项定量

- **覆盖率**：Fire cover U 0.0130/O 0.0081（0.62）；gow 0.0028/0.0041（1.46，覆盖偏多但偏暗）；glow 0.0246/0.0234（0.95，覆盖对齐）。贴图 texel 分布离线统计见 r0 §9.4d(a)。
- **soft fade**：Fire/gow 门控开（factor 0.543/0.200）、glow 关；我方无 depth prepass（架构前提）。solo 空背景无遮挡深度，softFade 实际 ≈1，对 solo 帧缺口贡献上限 ≈0；该缺口属架构限制，非本轮 solo 可实现代码缺口。
- **加色叠加**：Unity 逐帧存活计数 Fire 240→96、gow 8→48、glow 24 恒定；我方运行时计数本轮 headless 流程未回读成功（runtime id 关联失败），粒子数 parity 待下一轮定量。peak 饱和不足：gow U/O 1.3640、glow 1.9150；顶点强度常数已排除。

#### 7.9.3 全库语义统一回归抽样（5 类代表，5276 dev，1024² seed1234）

- 类别与 preset：trail `deathice_tripleconefrezing`（91 层，21 反序/12 stretched）；mesh/Stretched `aoe_spear_sword_blue`（276 层，36 反序/127 stretched）；force `embers`（2 层，1 stretched）；flipbook 替代 `mini_shock_nova_buff`（8 层，1 反序）；普通 sprite `curse_debuff`（5 层，干净）。
- TAS 类：库内 vfx 无 `tasFps/timeMode/autoK` 字段实例，不可抽样，以 flipbook 顶替。
- 新语义基线指标（cover/maskMean/peak/bboxW/bboxH 全幅+solo）见 r0 §11 表；无 Unity 参考帧、无我方历史基线，本轮只登记首次基线，方向好坏无法判定；`spear`/`deathice` 主层 solo 空帧为采样窗口现象。

#### 7.9.4 验收实测（本轮未改 src）

- `npm run build`：✓ **220 modules**，JS **1429.39 kB** / gzip **395.72 kB**，css **35.90 / 7.54 kB**。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 MAE 0 / maxDiff 0 / diffPx 0。
- `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**；`qa-seed-frames` 8/8 diffPx 0。

#### 7.9.5 仍差多少

- StarDust：残留未闭环，首要候选是 mask R 采样映射；coverage dither / erosion 实值 / edge feather 为次级候选。
- gow/glow/Fire：覆盖率（Fire 部分）、叠加粒子数 parity、寿命内 sizeOL 衰减待补；soft fade 为架构限制。
- 非 holy preset 仅建立新基线，待补 Unity 参考帧后逐指标判方向；运行时粒子计数回读链路待打通。

### 7.9a 第十九轮补充：跨进程 1024² diffPx 冲突独立定案（2026-11-27）

**冲突来源**：性能线 §4.1 记录双进程 1024² 8 帧出现 21.9 万–55.7 万级 `diffPx`，`git stash` 回原始代码复现同量级，归因为「本机 SwiftShader/GL 上下文既有偏差，非加载改动引入」。本轮在当前 HEAD 代码、干净环境（自测 dev 5276）独立复核，不接受该归因。

**复核方法**：两套口径并行——① `tools/qa-square.mjs` 双进程各抓 8 帧 PNG，`tools/qa-diff-inspect.py` 按 RGB maxChannel>2 统计 diffPx/maxCh；② 自写探针 `.vfx/tmp/diag-crossproc.mjs`，进程内同时取页内 `getImageData` 读回与 `captureScreenshot` 截图，并记录 DPR/画布尺寸/rect/GL renderer。

**带 seed（URL `/?seed=1234`）双进程结果，1024² 8 帧**：

| preset | 轮次 | 口径 | diffPx / maxCh（8 帧） |
| --- | --- | --- | --- |
| holy_buff_crystals_aoe | 1 | qa-square PNG 双目录 | 8/8 `diffPx=0 maxCh=0`（PNG 283973 B 两进程等大） |
| holy | 2 | 同上 | 8/8 0 / 0 |
| holy | 3 | 同上 | 8/8 0 / 0 |
| holy | 探针轮 | 页内读回 + 截图 | 8/8 0 / 0 |
| holy | `--use-gl=angle` 组合 | 探针读回 | 8/8 0 / 0 |
| character_speed_buff_loop | 1 | qa-square PNG | 8/8 0 / 0（PNG 376196 B 等大） |
| csb | 2 | 同上 | 8/8 0 / 0 |
| csb | 3 | 同上 | 8/8 0 / 0 |

**无 seed 对照（同进程、同后端，仅 URL 不带 `?seed=`）**：

- holy 页内读回跨进程 diffPx/maxCh：f0 115662/246、f1 73866/225、f2 132491/184、f3 282659/213、f4 315441/184、f5 293186/130、f6 248716/150、f7 322832/127。
- holy 截图两轮：R1 117215/236、124843/239、222833/194、245175/185、288929/201、315223/83、313499/138、253380/185；R2 66521/249、71438/235、218833/233、294251/140、239591/150、327633/141、303156/170、257556/191。量级与性能线记录一致。

**环境元信息（A/B 两进程一致）**：dpr=1，window inner 1200×1125，canvas 1024×1024，holder rect 0,0,1024,1024；GL renderer `WebKit WebGL` / vendor `WebKit` / `WebGL 2.0 (OpenGL ES 3.0 Chromium)`。同进程幂等：holy/csb 各 3 时刻 × 5 轮重复渲染 `diffPx=0 maxCh=0`，哈希恒定。

**排查排除项**：

1. **GPU 后端不一致**：排除。两进程 renderer/vendor/version 完全相同，无 `--disable-gpu` 一侧缺失。
2. **单进程 seed 缺失**：排除「只丢了一个进程」——两个 harness 进程的 URL 都不带 seed 查询，两侧均回落原生随机。
3. **页面内其他进程/preset 干扰**：排除。每进程单 preset 载入，无并发场景；服务端单一 dev 实例。
4. **SwiftShader 软件光栅位图随机抖动**：排除。带 seed 后六轮双 preset + angle 组合稳定全 0；若光栅本身不确定，同 seed 下仍会出现逐帧抖动。
5. **加载改动（perf 线 textures/store/unityLibrary/AssetPanel/main）引入首帧位图差异**：排除。差异在 RNG 随机流层；seed-state 双 preset 粒子状态哈希 TOTAL 0，同进程重复渲染哈希恒定。

**判定**：**代码问题不成立；非 GL 环境随机偏差**。非零的唯一原因是测试 harness URL 缺 `?seed=` 查询——`src/App.vue:72-75` 仅在显式传 seed 时调用 `installSeededRandom`；未装种子时 `src/core/rng.ts:81-87` 的 `rnd()` 回落原生 `Math.random()`（`:48-57` 安装逻辑），两个独立进程各走一条原生随机流，粒子位置/尺寸/颜色槽互不相同，表现为十万级 diffPx。

**稳定判定口径（后续所有跨进程像素/截图验收必须遵守）**：

- 跨进程比对 URL 必须带 `?seed=1234`。二阶段起 `tools/qa-square.mjs`、`tools/qa-frames.mjs` 默认自动追加 `seed=1234`（`--seed <n>` 可覆盖，已带 seed 的 URL 不重复追加）；调用方无需手工拼接，但仍不得去掉 seed。
- 该口径下页内 `getImageData` 读回与 `captureScreenshot` 截图两口径 diffPx 恒 0；Chrome flags 维持 `--enable-unsafe-swiftshader`，`--use-gl=angle` 对照不改变结论。
- 性能线 §4.1 的 stash 对照在无 seed 口径下做，原始代码同样缺 seed，随机变量未隔离，**不能**作为「环境既有偏差」的证据；其「非本次加载改动引入」的结论方向正确，但归因（SwiftShader/GL 上下文）需修正为 harness 缺 seed。
- 本轮未改 `src/`，无需回退任何 perf 改动。

### 7.10 第二十轮：mask R 采样映射核对 + 粒子计数回读链路打通（2026-11-27）

#### 7.10.1 StarDust mask R 采样映射（候选 A 复核：未闭环）

- 逐项核对 Unity 值 / 我方值：tile 2×2 Grid（WholeSheet、rowMode Random、起点 0、行优先编号）、mipBias（两侧 LOD0 无 bias）、aniso=1、filter（双线性，非 Point/Trilinear）、wrap=Repeat、UV 原点 flip、mask ST（uvScale [1,1]/offset [0,0]/pan [0,0.01]）——**六项全部一致**，详见 r0 §9.2e.1。
- 逐像素探针 37 点（25 亮簇 + 12 暗底）：亮簇我方 lum 0.1497–0.914、mean 0.3944、max 1.0，参考同坐标全背景 (5,5,8)，参考帧全图非背景 0；暗底 12 点双方贴合背景，无系统性 R 抬升。
- 归因：排除 UV/flip 镜像错位（无象限翻转特征）、排除 filter/mip 低频放大（暗底无扩散）。R 偏高**不是**采样映射错配造成；本轮所有权内无可修采样算术缺口，未改 glsl/curves/particles/vendor。
- 卡点：solo 8 帧 maskMean 0/0/0.3730/0.3944/0.3737/0.3561/0.3475/0.3618，目标 ≤0.02 未达标。残留转入候选 B（`_ALPHATOMASK_ON` coverage dither 未实现）/ C（erosion 逐粒子噪声实值）/ D（clip 前 edge feather）。

#### 7.10.2 运行时粒子计数回读（链路打通）

- 修复：bridge `quarksBridge.ts:1391-1396` 在 `__streamKey` 旁补挂 `__docId/__docName/__texId/__goPath` 多重兜底身份元数据；回读按 doc.id → streamKey → 贴图 id → 系统路径逐级匹配。
- 结果：281 runtimes ↔ 281 doc objects 全帧 `rt.id===obj.id` 对齐；alive 取 `qs.particleNum`；8 帧 ×281 systems 原始数据 `.vfx/tmp/r20-count.json`。
- 层×帧 alive 对照（我方 / Unity）：Fire 233/289/360/440/456/448/296/64 vs 240/336/304/432/440/440/352/96；gow 3/3/38/48/48/48/48/32 vs 8/8/32/48/48/48/32/32；glow 13×8 vs 24×8；goopy 258/29/0… vs 235/120/0…；star 0/0/334/462/376/400/400/304 vs 0/0/704/832/320/400/400/336；clipped/geo/random Unity 探针无 count（n/a）。

#### 7.10.3 peak 差定量拆分

公式 `R_peak=(N_U/N_O)×(I_U/I_O)`：

- **gow**：peak ×1.3640，峰值帧 alive 48/48，次数比 1.000，单粒强度 ×1.3640；次数份额 0%、强度份额 100%——缺口全在单粒强度，非叠加次数。
- **glow**：peak ×1.9150，alive 24/13，次数比 1.8462，单粒 ×1.0373；次数份额 ≈94.3%、强度 ≈5.6%——缺口主要在存活次数（计数/寿命），单粒强度基本对齐。
- **Fire**：peak 1.0025 已截断到 1，不可诊断；计数两侧接近（帧4 432/440）。

#### 7.10.4 验收实测（本轮仅改 bridge 身份元数据 5 行）

- `npm run build`：✓ **220 modules**，JS **1430.14 kB** / gzip **395.96 kB**，css **35.90 / 7.54 kB**。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：**1845 行，一致 1712 / 派生 100 / 无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 双进程 8/8 diffPx=0。
- `character_speed_buff_loop`：`qa-seed-state` **TOTAL diffs=0**（首轮 A 加载竞态 104，复测归零）；1024² 双进程 8/8 diffPx=0。
- 未动禁改文件（engine/main/store/unityLibrary/textures/QA 脚本/components）；未改 effects/unity-api 数值；未调参、未降 alpha。

### 7.11 第二十轮补充：相机距离钳位修复 + StarDust 口径定案（2026-11-27）

#### 7.11.1 相机钳位真 bug 修复（engine.ts，本轮放开该文件此小节）

- **根因**：`applyCamera` 设定 doc.camera 机位后 `controls.update()` 把 spherical 半径钳回 `[0.5,60]`；spear 编写距离 110.734 被钳到 ≈60，target/fov 正确、3s 不收敛。
- **修法**：`src/core/engine.ts:1057-1068` `applyCamera()` 内，`controls.update()` 前按编写机位距离 `authoredDist=hypot(pos−target)` 令 `controls.maxDistance=Math.max(60, authoredDist)`；minDistance/polar/target/fov 链路不动。
- **方案依据**：不直接调大 60；程序化机位优先于 OrbitControls 交互限制，maxDistance 随编写距离自适应；距离 <60 的 preset 回落 60，行为与旧版一致。
- **回读实证**（`.vfx/tmp/r22-cam-probe.mjs`）：spear actualDist 110.734 == docDist 110.734，机位精确还原；embers 2.061 / deathice 54.551 / mini 23.188 / curse 18.005 四个 preset 实际距离 == 编写距离、maxDistance 仍 60，不受影响。
- **spear cam46 复测**（1024² seed1234 span11.51，`.vfx/tmp/r22/spear-full/`）：L1 绝对偏差和 **2.6767 → 1.5480**；cover 0.4925→0.1436、bboxW 1.000→0.7275、bboxH 1.000→0.6729 明显收窄，peak 0.9472→0.9497、maskMean 0.2749→0.2759 持平。残留 bbox 仍宽于 Unity，归既有 Stretched/反序尺寸世界散布缺口，不再记为相机问题。详见 `regression-baseline.md` §8。

#### 7.11.2 StarDust maskMean 口径定案

- 四组帧同脚本复算：O21-normal 0.1935（8 帧全均值，偏暗中间态）、r20 0.2758、r22 当前树复抓 **0.2583**（非零帧 0.3445）；dbg 目录为 dbgAlpha 灰度调试模式，不进基线。
- 排查：脚本/阈值/归一化一致（排除 b）；normal 对 normal 捕获口径一致（排除 a）；无持久化代码/资源差异（排除 c）；**定案 d**——O21 抓于并发编辑窗口、lazy 贴图未就绪的偏暗干扰读数。
- **更正**：上轮 0.1935 为口径错误，正确值以 r22 复抓为准（全均值 0.2583）；仍远高于 ≤0.02 目标，残留归因维持候选 B/C/D。详见 r0 §9.2f。

#### 7.11.3 验收实测

- `npm run build`：✓ **220 modules**，JS 1430.26 kB / gzip 396.00 kB，css 35.90 / 7.54 kB。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 本轮 src 改动仅 `engine.ts:1057-1068`（相机自适应钳位）；未改 effects/unity-api 数值；未调粒子强度/alpha 掩盖缺口。

### 7.12 第二十一轮：StarDust B/C/D 核对 + gow/glow/spear 归因 + legacySize 开关（2026-11-27）

#### 7.12.1 StarDust B/C/D 三段对应（r0 §9.2g）

- **B alpha-to-mask 排除**：kw 含 `_ALPHATOMASK_ON` 但探针 `_AlphaToMask=0`，Unity 实际未走 coverage；我方硬 discard 与 clip 语义一致，不实现 dither。
- **C erosion 接上真值绑定**：`quarksBridge.ts:588-594` dissolveCh 回退 `m.distortChannel`（`_DetailDisolveChannel` 落此），dissolveRange 缺省 `[-0.25,1]`；dissolveMap 仅在 detailNoise 可解析时绑定。残留：HLSL L1003 erosion 阈值由 age（`UV.a−1`）驱动，我方 chunk 仍用静态阈值。
- **D feather 排除**：HLSL 主链无羽化步骤，我方 `UBERFX_NO_FEATHER` 已关。
- 复测 `.vfx/tmp/r23-star/`：maskMean 0/0.3166/0.3595/0.3536/0/0/0/0，**未达 ≤0.02**；卡在 C 内部 age 阈值 + 通道/RT coverage 残留候选。

#### 7.12.2 gow 单粒强度（r0 §9.4f）

- alive 48/48 次数 parity，×1.3640 全在单粒强度；运行时探针粒子色与 colorOL 插值一致。候选乘数：softAlpha 律未接、startColor 双端随机恒取 max、贴图 A 取值域。本轮未取到 Unity 运行时 texel/uniform 实值，**未定量到具体乘数、未改数值**。

#### 7.12.3 glow 存活数归因（r0 §9.4g）

- 探针定案**发得少，不是活得短**：13 粒满寿命走完（age 0.23→1.01 均匀推进），11 个系统未发射；burst `[0,1]` 整数抽取约半成 0（13/24≈0.542）。候选修复：burst 按端值 1 取，13→24；待 Unity burst 计数运行时确认，本轮未改。

#### 7.12.4 spear Stretched 散布（r0 §9.5f）

- 逐帧 bboxW 我方 0.165→0.728（≈bboxH 方形铺开）vs Unity 0.071→0.086 窄带；末帧 8.5 倍。真值 velocityScale/cameraVelocityScale/startSpeed 均 0，lengthScale 含 -2 负镜像 22 例。候选：零速度长轴语义、负镜像回退 1、size3D 轴置换；本轮未改，bboxW 未收敛 ±0.1。

#### 7.12.5 `?legacySize=1` 临时开关

- 用法 `http://127.0.0.1:5276/?legacySize=1`（可叠加 `&seed=1234`）：旧语义 size 反序压上界常数、Stretched 长轴按 `spin.stretch` 复算；默认新语义。`quarksBridge.ts:20-27` 构建时只读一次 URL，不进 RNG 流，不影响 seed 幂等。

#### 7.12.6 验收实测

- `npm run build`：✓ **220 modules**，JS 1,430.58 kB / gzip 396.09 kB，css 35.90 / 7.54 kB。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 本轮 src 改动仅 `src/core/quarksBridge.ts`（erosion 绑定回退、legacySize 开关、size 反序/长轴 legacy 分支）；未改 `engine.ts`/`main.ts`/store/textures/unityLibrary/QA 脚本/components；未改 effects/unity-api 数值；未调参、未整体降 alpha。

### 7.13 第二十二轮：StarDust B/C/D 三项排除收敛 + spear Mesh 尺寸链定位（2026-11-27）

#### 7.13.1 StarDust erosion age 阈值（r0 §9.2h）

- HLSL 映射式：L993 `UV=IN.uv0` → L998 `A=UV.a` → L1000 `A'=A−1` → L1003 `t0=range.x+(range.y−range.x)·(uv0.w−1)` → L1009–1011 `t1=t0−range.x` → L1017 `DisableErosion=saturate(smoothstep(t0,t1,DetailNoise))`；range `[-0.25,1]` 展开 `t0=1.25u−1.5`、`t1=1.25u−1.25`（u=uv0.w）。uv0.w 是 age 还是 random seed，编译后 HLSL 不可确证。
- 接入缺口：我方批次布局（`BatchLayouts.ts` f32/half 两套）实例属性仅 offset/rotation/size/uvTile/color(/velocity)，无 age/seed 槽；批次写入与 vertex/fragment varying 均不带寿命进度；uvTile 被 flipbook 占用不能挪用。接入需跨 BatchLayouts + BaseSpriteBatch + vertex/fragment varying 新增实例属性，非 chunk 单点改动。
- 复测 `.vfx/tmp/r24-star/`：maskMean 0/0.3166/0.3595/0.3536/0/0/0/0，与 r23 完全一致，仍 0.3 量级，未达 ≤0.02。
- **收敛判定：B/C/D 三项均排除为主因**（B `_AlphaToMask=0` 未走 coverage；D HLSL 无 feather；C age 阈值缺口 chunk 层无法闭合，且阈值推进不解释整层稀疏亮斑残留）。**停止在 StarDust 层继续试，卡在 §10.2 第 3 项**；剩余候选仅目标 RT MSAA/coverage 级真值未取。本轮未新增 age 属性、未调阈值系数。

#### 7.13.2 spear Mesh thingy 尺寸链（regression-baseline.md §9）

- 现象：thingy solo Unity 0.054×0.027 vs 我方 0.226×0.168 = 4.18×W / 6.22×H；cam46 下 Stretch 层 bboxW 均 ≤0.072，单层放大全在 Mesh 层。
- 排查结论：① bounds 尺度排除——bin span `[8.632,182.516,41.811]` 与 Unity meshBounds `[0.086322,1.825161,0.418108]` 三轴比 ≈100.0、比例吻合；归一→boundsAxis 恢复→size×轴比例链无双重缩放（`unityMeshes.ts:151-154`、`particles.ts:530,538`）。② 缩放模式排除——scalingMode=0 Scale、lossyScale `[1,1,1]`、size3D=false；src 不消费 legacy meshScale。③ **定位在 startSize 求值环的数据层**：Unity startSize=0.5，我方 vfx `sizeBase=3`（`aoe_spear_sword_blue.vfx.json:11694`，17 实例同 stale），bridge 只读 sizeBase（`quarksBridge.ts:633`）；3/0.5=6.0× 与 H 比 6.22× 吻合。
- 根因：旧版 converter 残留把 meshScale×2 烘焙进 sizeBase；当前 converter 已废弃 meshScale（`unity-apply-api.mjs:506-507`）、sizeBase 按 api size.max 写（L279-285），spear vfx 未重跑再生。src 尺寸链无需改；本轮 src-only 边界，未硬编码 0.5、未重跑 converter 覆盖 effects。修复路径：`tools/unity-apply-api.mjs --only=aoe_spear_sword_blue` 再生后复测 solo bbox 目标 0.054×0.027 ±0.02。

#### 7.13.3 验收实测

- `npm run build`：✓ **220 modules**，JS 1,430.58 kB / gzip 396.09 kB，css 35.90 / 7.54 kB。
- `npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 本轮 **src 零改动**（勘察/探针/复测均只读；未改 effects/unity-api 数值；未调参、未整体降 alpha）。

### 7.14 第二十三轮：glow burst 常量评值 13→24 + spear 再生回退 + gow A 通道取值域审计（2026-11-27）

#### 7.14.1 glow：burst 按 MinMaxCurve 模式评值（r0 §9.4g.1）

- 真值（`docs/unity-probe/glow-burst.md`）：`Add_Glow 1` 24 实例（三尺寸变体各 8），每实例 1 次 burst，`countMode=0` Constant、`countConstant=1`，8 帧恒定 24。旧逻辑把 `[0,1]` 当区间随机抽取，实测存活 13（24×0.542）。
- 修法：`quarksBridge.ts:1235-1247` Constant 模式取 `countConstant`（缺失回退 max），非 Constant 才走 `BurstCountGen(lo,hi)`；converter `unity-apply-api.mjs:408-415` 补 `mode`/`countConstant` 留痕。
- 探针实测（`.vfx/tmp/r23-glow-probe.json`）：前 4 帧 total=24、inst=24、empty=0、per 全 1；后 4 帧全死（寿命 5.5 出窗）。**13→24 达成**。

#### 7.14.2 spear：转换器重生成尝试 → 指标异常 → 回退（regression-baseline.md §9.5）

- 从 api 真值跑 `--only=4_aoe_spear_sword_blue` 再生：276 systems，sizeBase 113/276 变化，thingy 校正为 0.5/0.6/1.4/0.51（旧 17 实例 stale=3）。
- 全幅异常：再生版 cover 0.647–0.921、bboxW 全 1.000；旧版 cover 0.023–0.248、bboxW ≤0.702。分层定位主源 **FuzzAlpha**（solo cover 0.8971、bbox 1.000×0.974），根因为转换器默认贴图回退（`tex_u_default_particle` 白面片 + NormalBlend）与 emission/shape/motion/colorLife 映射偏差，非尺寸链问题。
- 判定**回退**：运行时 effects 恢复再生前备份（字节一致），`4_` 前缀副本 `git checkout` 回 HEAD；thingy stale sizeBase=3 保留待转换器映射修齐后再再生复测。未改其他 preset 掩盖，未硬编码 0.5。

#### 7.14.3 gow：贴图 A 通道取值域审计（r0 §9.4f.1）

- 我方绑定：gow vfx `textureId=tex_u_flare_glint`（`Flare_Glint.png`），`alphaCh=[0,0,0,1]`，无独立 alpha 贴图；片元 `chA=saturate(dot(texel.rgba,uAlphaCh))`。
- 8-bin 直方图（`.vfx/tmp/r23-gow-hist.json`）：Unity 代理（mask A）mean 0.0466、A>0.1 12.10%，90.2% 落最低 bin；我方 plain png A mean 0.9984、100% 落最高 bin（A=1 全不透明），形状只在 RGB。
- **本轮不可闭合，卡在贴图 A 取值域**：缺 Unity `_MainTex` 绑定 guid/文件名、导入器 alpha 来源、GPU 逐 texel 回读、mip/filter/ST 复算证据。未改采样、未换通道、未抬亮度。

#### 7.14.4 验收实测

- `npm run build`：✓ **220 modules**，16.85s；`npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 本轮代码改动仅 `src/core/quarksBridge.ts`（burst 模式评值）与 `tools/unity-apply-api.mjs`（bursts 留痕）；未改 engine.ts/main.ts/store/unityLibrary/textures/QA 脚本/components；未手改 effects/unity-api 数值；未调参、未整体降 alpha。

### 7.15 第二十四轮：gow 贴图绑定真值确认 + 灰度 alpha 派生补齐（2026-11-27）

#### 7.15.1 Unity 绑定真值（r0 §9.4f.2）

- 材质 `mat_GOW_Flare_Cross_Add`（guid `e53432f2…`）`_MainTex` guid `8041693d…` → **plain `Flare_Glint.png`**，不是 mask 变体；pkg meta `alphaUsage: 2`（FromGrayScale），运行时 A=灰度域（探针 A mean 0.0451、A>0.1 12.09%，样点 A 与 RGB 同值）。
- 我方差因：sync 脚本原样拷贝 asset 字节、未派生灰度 alpha；index 不记 alphaUsage；mask 派生图只给 AO 材质生成，gow 非 AO 故无 mask 条目；`engine.ts:755-761` 仅 `tex_u_none` 才用 mask 当主贴图。

#### 7.15.2 修法与复测

- `tools/unity-sync-textures.py`：解析 `alphaUsage`、index 记 `alphaSource`；FromGrayScale 导出按 Rec.709 亮度烘焙 A（RGB 不动）。本轮只重烘 `Flare_Glint.png`。
- 改后 A 域：mean 0.0451、A>0.1 12.08%（Unity 0.0451 / 12.09%）；solo maskMean 0.103→0.138、bboxH 0.061→0.034，形状按 alpha 裁切。
- **peak 未闭合**：peak max 改前 0.8157、改后 0.8157 不变；A 通道不是 peak 亮度杠杆。残留候选：`_USESOFTALPHA` 软 alpha 律未接、startColor 双端随机我方恒取 max。缺软 alpha 实值曲线与 GPU 逐 texel 回读复核；未抬亮度、未改采样。
- 同类命中：`alphaUsage=2` 贴图 34 张；引用它们的预设 358 个、层引用 1167 处（只报数，未批量改）；除 Flare_Glint 外 33 张待全量同步补导出。holy 内仅 gow 32 实例绑该图，csb 0 引用，其他层不受影响。

#### 7.15.3 验收实测

- `npm run build`：✓ **220 modules**，15.27s；`npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 本轮改动：`tools/unity-sync-textures.py`（alphaUsage/alphaSource/灰度烘焙）、`public/unity-presets/textures/Flare_Glint.png`（重烘）、`textures-index.json`（alphaSource 留痕）；未改 src 模拟链路、未手改 effects/unity-api 数值；未调参、未整体降 alpha。

### 7.16 第二十五轮：灰度派生贴图全库批量烘焙 + 抽样回归（2026-11-27）

#### 7.16.1 批量烘焙（r0 §9.4f.3）

- 按 pkg meta `alphaUsage=2` 判定（不按文件名猜），复用 §7.15 已验证的 Rec.709 灰度→A 规则，RGB 逐像素不动；34 张中除已烘的 Flare_Glint 外，本轮补烘 **33 张**，0 缺 meta / 0 判定失败 / 0 静默跳过。报表 `.vfx/tmp/r25-bake-report.json`。
- 烘焙后 A mean 区间 0.0206（FX_Circle_Thin）～0.7250（CrystalNoise）；抽样 RGB diff=0，未改色。

#### 7.16.2 抽样对比与回退

- **waterball_bombs**（FX_Circle_Thin）：cover 0.0257→0.0244、maskMean 0.1886→0.1826、peak 1.000 不变；中性偏紧，保留烘焙。
- **water_healing_rain**（Flare_FatDot + Circle_ChunkyBorder）：8 帧 maskMean 差 <0.001、peak 全 1.000；中性，保留烘焙。
- **vortex**（GhostTrail_Clamped2）：peak 0.4693→0.3256（−31%），cover/maskMean/bbox 基本持平；隔离实验确认由该图驱动（仅还原旧图 peak 回到 0.4693，复抓可复现）。该层 `alphaCh=[1,0,0,0]`、另挂 MaskPacked，主贴图 A 消费路径未审计清楚，且无 vortex Unity 参考帧对照方向 → **回退 `GhostTrail_Clamped2.png` 到旧版**；同系 `GhostTrail.png` 保留烘焙并列待复核。
- 其余 31 张无抽样异常；待补 Unity vortex 参考帧 / A 路径审计后再决定 Clamped2 是否重烘。

#### 7.16.3 验收实测

- `npm run build`：✓ **220 modules**，16.85s；`npx vue-tsc --noEmit`：**exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33 / 差异 0**。
- holy seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb seed1234：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- gow 层未回退：Flare_Glint A mean 0.0451、A>0.1 12.1%，与 Unity 探针口径一致。
- 改动范围：32 张本轮烘焙 PNG + 上一轮 Flare_Glint；`GhostTrail_Clamped2.png` 已回退不在改动列表；`textures-index.json` 补 alphaSource；未改 src 模拟链路、未手改 effects/unity-api 数值。

### 7.17 第二十六轮：灰度派生 alpha 由磁盘烘焙改为运行时内存派生（2026-11-27，5275）

#### 7.17.1 范围与做法

- 把 §7.16 的「灰度派生 alpha」从离线磁盘烘焙改为**运行时内存派生**：`createImageBitmap` 解码后一次性按 Rec.709（`0.2126R+0.7152G+0.0722B`）改写 A 通道，RGB 原值保留；结果入 `imgCache`，不写盘、不生成派生资源、不每帧重算；复用 `imgLoading` 并发去重与既有缓存，同一 URL 不重复派生。
- 本轮授权改动仅限 `src/core/textures.ts`；并行线独占 `unityLibrary.ts` / `store.ts` / `unityDocFromApi.ts` / `types.ts`，未触碰；`effects/*.vfx.json`、`unity-api/*.json` 数值未改。

#### 7.17.2 命中对账与白名单

- index `alphaSource=gray` **34** 张；pkg meta `alphaUsage=2` **34** 张；双向差集均为 **0**（离线扫 3018 个 `.vfx/pkg/**/asset.meta`，未映射 guid 0）。
- 白名单跳过 **1** 张：`GhostTrail_Clamped2`（A 消费路径未审计、§7.16.2 派生后 peak −31% 已回退旧行为）；代码内 `GRAY_DERIVE_EXCLUDE` 留明确注记，审计通过前禁止误派生。
- 实际内存派生 **33** 张；逐张中位数 / 尺寸见 `tools/perf/results/gray-derive.json`。

#### 7.17.3 耗时与等价性

- 单张派生中位数 **8.1 ms**（最差情形 `FX_Circle_Thin` 1024²，7 次 reps `[8.3,8.3,7.8,8.4,7.1,8.0,8.1]`）；8 张并发 wall time 中位数 **51.1 ms**（3 轮 `[63.1,46.5,51.1]`，含 fetch+decode+derive）；逐张区间 0.2 ms（Flare_Glint 128²）～10.5 ms（FireQuad_Stylized 1024²）。
- 离线逐像素对账：33 张烘焙 A vs Rec.709 重算 A **max abs diff = 0**；`GhostTrail_Clamped2` max diff 255，已跳过。
- gow 层 solo 8 帧：`Flare_Glint` 通道均值 8 帧恒定，运行时浏览器读回 **A=0.04060**（R=G=B=0.04106）；磁盘 PIL 基线 A=0.0451（RGB 0.0466）。约 10% 整体偏移来自既有解码 / 颜色管理读通路，R、A 同等受影响，非派生公式引入。

#### 7.17.4 验收实测

- `npm run build`：✓ **221 modules**（+1 为并行线 `unityDocFromApi.ts`，非本轮）；JS 1459.64 kB / gzip 404.57 kB；`npx vue-tsc --noEmit` **exit 0**。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / **无出处 33** / 差异 0（无出处未增加）。
- 双 preset `qa-seed-state`：csb、holy 均 **TOTAL system-frame diffs=0**。
- 跨进程 1024² 8 帧（`qa-square.mjs` 双会话，seed=1234）：csb 8/8、holy 8/8 **`diffPx=0`**。
- 完整清单、file:line、等价性证据见 `docs/unity-probe/pipeline-cutover.md` §10。

### 7.17 第二十六轮：管线换源——api raw 内存转换器 + 加载链路改源（2026-11-27）

#### 7.17.1 转换器（`src/core/unityDocFromApi.ts`，纯函数）

- 签名 `apiRawToRuntimeDoc(api, {meshesIndex, texturesIndex, manifest}) → EffectDoc`；无副作用 / 无写盘 / 无网络 / 无 Date / 无随机 / 无全局可变状态；同一输入两次调用 `JSON.stringify` 深度相等（离线三组 deterministic true）。
- 一次性按真值翻译，不做"先转换再打补丁"；不读 `effects/*.vfx.json` 作输入或兜底。覆盖字段：身份/可见性/位姿、模块开关、发射（lifetime/loop/rate/delay/bursts 区间与 cycles）、形状枚举/position/rotation/scale/arc/thickness、size 四 mode + sizeOL、colorOL/startColor、rotOL 单位、velocityOL 全通道、forceOL、limitVelocityOL、noise、TAS→flipbook、trails、burst 区间、alignment、meshBounds/lengthScale/velocityScale、alphaOverride/detail 槽位、tracks 全量重建（约 90 轨，契约移植自 `tools/unity-tracks-build.mjs`）。
- 修掉旧离线转换器已知偏差：主贴图空槽不再强制回退 Default-Particle 白面片；burst 按 api count 真值不重映射；shape radius / startSpeed 直取 api 不叠旧兜底；size 直取 api `size`、不叠 legacy meshScale；colorOL/startColor 按 MinMaxGradient 真值翻译。
- 契约与字段清单详见 `docs/unity-probe/pipeline-cutover.md`（字段级 diff 表下一轮补）。

#### 7.17.2 加载链路改源

- `unityLibrary.ts`：`fetchUnityEffect(item)` 默认拉 `unity-api/<apiFile>` + 内存转换；移除默认路径对 `effects/` 的 fetch。slug 映射以 manifest 为权威：① entries key 与 effect id 完全相等；② api key 去 `^\d+_` 前缀后相等；不硬编码前缀猜测，解析不到返回 null 不兜底。`?legacyEffects=1` 仅作同帧像素对照诊断（默认关），该参数下仍读旧 `effects/*.vfx.json`。
- `store.ts` 调用点改传 `item`；docCache 内存缓存、inflight 并发共享 Promise、AbortController 逻辑保留；`engine.ts` 未动；面板/chunk 的 `api:` 溯源键名保持。
- 禁动清单遵守：未改 `textures.ts`（另一进程 WIP）、`engine.ts`、`main.ts`、QA 脚本、`src/components/**`；`effects/*.vfx.json`、`unity-api/*.json` 字节未改。

#### 7.17.3 spear 验证（`aoe_spear_sword_blue`）

- thingy `Lightning_Sword_thingy_dark_fres_alpha`：`sizeBase=0.5`，`size={mode:0,min:0,max:0.5}`，**stale sizeBase=3 消失**；burst `{mode:0,countConstant:1,countMin:0,countMax:1,cycles:1}`，burstCount 1；speed [0,0]；mesh `SM_KingSwordMagic_ColorA`（guid `6397869b…`，`sm_kingswordmagic_colora_639786.bin`），lengthScale 1.5，align 2。
- thingy solo 8 帧（采样窗覆盖 delay 3.4 / life 3，[3.4,6.4]）：阈值口径 bbox 仅首末帧非零（0.777×0.319 / 0.599×0.564），中段帧 mesh 暗剪影低于亮度阈值读数为 0；**bbox 未达参考目标 0.054×0.027 ±0.02**——当前 bbox 聚合场景内 16 个散布实例且相机取景口径与 Unity 参考不同，单粒子 bbox 待同机位参考帧复核；size 映射本身已确认来自 api 真值。
- 全幅 8 帧新管线 cover 0.9476–0.9910（帧 6 0.7007、帧 7 0）；旧 effects 备份对照 cover 0.0229–0.2476。**整屏异常本轮未闭合**：逐层 solo 主源 `FuzzAlpha`（solo cover 0.9243、bbox 1.0×1.0、maskMean 0.1375、peak 0.3786）；api raw 该层 mainTex 即 Default-Particle（guid 全零），转换器如实解析，旧备份挂 `tex_glow` 是旧转换器占位选择。候选根因在消费/shader 侧：`_USESOFTALPHA`/SoftFadeFactor 律未接、startColor 双端随机恒取 max、colorLife alpha 消费路径；本轮未调参、未整体降 alpha 掩盖。

#### 7.17.4 验收实测（seed 1234，1024²）

- `vue-tsc --noEmit`：**exit 0**；`npm run build`：✓ **221 modules**（基线 220 + 新转换器 1）。
- `node tools/qa-trace.mjs`：1845 行，一致 1712 / 派生 100 / 无出处 33 / **差异 0**。
- holy：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 离线确定性：spear 276 / holy 281 / csb 11，两次转换深度相等。
- `?legacyEffects=1` 对照分支可用（浏览器内调用返回 276 对象），与默认分支隔离。

#### 7.17.5 遗留判断（不能从 api 单独还原）

- orbitalX/Y/Z + orbitalOffset 绕轴旋转语义未接；World 空间速度/力轴映射待真值样本；startColor 双端随机采样律、softAlpha 律、colorLife alpha 消费属 shader/消费侧；MinMaxCurve 次曲线/未导出常数区间缺真值不补系数；mask 变体贴图 id 落回 plain 属贴图注册链（另一进程范围）；像素级贴合待 Unity 同机位参考帧 + GPU 回读复核。

### 7.18 第二十七轮：FuzzAlpha 根因排查 + 抽样 preset 不劣化验证

#### 7.18.1 FuzzAlpha 整屏异常（spear 全幅 cover 0.95 唯一主源）

- 排查路径：片元 / 混合映射复核 → api raw 材质与尺寸 / 颜色真值 → builtin Default-Particle.png alpha 分布 → 浏览器 CDP 运行时粒子实况 + 帧缓冲像素回读 → `?dbgAlpha=1` 通道 alpha 灰度帧 → Unity cam46 / auto 参考帧对照。
- **排除三项**：贴图导成不透明白块（Default-Particle 64×64 软径向圆，四角 α=0、中心 255、mean α 0.16）；片元 alpha 恒 1（`chA` 由贴图 A 驱动，dbgAlpha 帧四角衰减到背景）；尺寸叠 meshScale 二次放大（bridge 只读 sizeBase，lossyScale 已进 object.scale）；blend 映射错（5/10 → NormalBlending，未误判加色）。
- **三段表定案**：Unity 真值 `f_SrcBlend=5/f_DstBlend=10`、`c_MainAlphaChannel=[0,0,0,1]`、size constant 17.48、startColor max `[1,1,1,1]` / min 导出垃圾值、colorOL alpha 键 `0→0 / 0.109→1 / 0.985→1`、softFade 0；我方混合 / 通道 / 尺寸链均直取真值；Unity cam46 同期近黑（cover 0.0011–0.0052），**Unity 真实观感不是整屏大面积**，我方整屏光晕属复刻侧残留。
- 残留候选（未闭合，本轮未改 `src/`）：① startColor 双端随机恒取 max 端，min 端 alpha=0 被丢弃；② billboard 层 colorOL / startColor alpha 未落进 gradient stops，colorLife alpha 消费口径待复核；③ 17.48 世界尺寸在我方机位的屏幕占比缺 Unity 同机位 solo 帧。
- 本轮未改 shader、未调参、未为压 cover 数字整体降 alpha；spear 全幅 cover 8 帧均值 0.8136（legacy 0.1136，Unity 0.0022）。

#### 7.18.2 抽样不劣化验证（9 件，同机位 8 帧 1024²，seed 1234）

- 样本：`character_speed_buff_loop`、`holy_buff_crystals_aoe`、`aoe_spear_sword_blue`、`simple_flames`、`embers`、`deathice_tripleconefrezing`、`mini_shock_nova_buff`、`curse_debuff`、`vortex`；new（api 内存转换）/ legacy（`?legacyEffects=1`）/ Unity（cam46 参考帧，无参考帧记 –）三列 7 指标。
- **判定**：不劣化 2 件（csb、simple_flames）；变差 6 件（holy、spear、embers、deathice、mini_shock、vortex）；轻度变差 1 件（curse）。
  - holy：主星簇 Add 层缺位，rune / mesh 层被放大成满屏三角线框，cover .429 / bright60 .3393。
  - spear：FuzzAlpha 整屏光晕，见 §7.18.1。
  - embers：存活粒子近乎 0（cover .0001、maskMean .0583）。
  - deathice：trail / decal 薄层铺成全屏淡红斜纹，bboxW/H .839/.837。
  - mini_shock：核心亮环缺位，薄雾撑满 bboxW .971；legacy 自身过亮白盘。
  - curse：主环形态在，外围薄雾扩 cover / bbox。
  - vortex：地面烟雾层拉成满幅宽淡绿板，bboxW .968。
- 变差项的层 / 字段定位为候选方向，下一轮逐层 solo + Unity 同机位参考帧复核后再动转换器 / 消费侧。明细三列指标表见 `docs/unity-probe/pipeline-cutover.md` §13。

#### 7.18.3 验收实测（seed 1234，1024²）

- `vue-tsc --noEmit`：**exit 0**；`npm run build`：✓ **221 modules**（基线 221）。
- `node tools/qa-trace.mjs`：1834 行，一致 1712 / 派生 100 / 无出处 **22**（基线 33，未增加）/ **差异 0**。
- holy：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- csb：`qa-seed-state` **TOTAL diffs=0**；1024² 跨进程 8/8 `MAE=0 maxDiff=0 diffPx=0`。
- 禁动清单遵守：未改 `engine.ts`、`main.ts`、`textures.ts`（另一进程 WIP）、QA 脚本、`src/components/**`；`effects/*.vfx.json`、`unity-api/*.json` 字节未改。

### 7.19 第二十八轮：stops 同律重建 + startColor 四 mode 随机 + embers 定案 + 机位合并（2026-11-27）

#### 7.19.1 ① billboard 层 gradient.stops alpha 重建

- 旧律只对 mesh 层按 colorOL/startColor 重建 stops，billboard 层残留火焰兜底等距 stops；转换器新增纯函数 `stopsFromUnityGradient`（`src/core/unityDocFromApi.ts:345-385`），调用点泛化到所有 renderMode（`:815-828`）。
- 键位时间取 Unity gradient ctime（色键 t ∪ alpha 键 t，去重排序），不硬编码 0/1、不等距均分；首键 >0 补 t=0 初值 stop；渐变整体缺失标 `export-missing` 不编键位。`ColorStop.k` 类型补可选（`src/core/types.ts:13-17`）。
- 消费侧 ColorOverLife 挂载门改为 `colorLife.c.length || stops.length`（`src/core/quarksBridge.ts:939-943`），修 billboard 有 colorLife 时漏挂。
- 离线校验：embers Flecks 7 条 stops `[0,.0058,.0213,.4981,.7015,.9477,1]` 与 Unity ctime 并集对齐；holy billboard 多层 6–8 键全部对齐。billboard 与 mesh 现已同律。

#### 7.19.2 ② startColor MinMaxGradient 四 mode 随机

- 旧版恒取 max 端，min 端 alpha=0 / 垃圾值被丢；bridge 新增 `sanitizeStartColor` / `gradientFromRaw` / `StartColorRandomOnce` / `StartColorGradientOnce` / `StartColorTwoGradientOnce` / `startColorGen`（`src/core/quarksBridge.ts:111-251`，装配 `:1532-1533`）。
- mode 0 ConstantColor(max)；mode 1 渐变随机 t 取样（1 槽）；mode 2/4 min→max 单 scalar 整体 lerp（1 槽）；mode 3 随机选渐变 + 取样 t（2 槽）。随机槽在 startGen 压进 `particle.memory`，走 seed 化 `rnd()` 流，绑定粒子身份、生命期固定、restart 复位。
- 运行时：vortex 两个 mode2 层挂 `StartColorRandomOnce`，mini_shock mode1 层挂 `StartColorGradientOnce`；同 seed 双进程 seed-state TOTAL 0、seed-frames diffPx 0，可复现。
- 未决：TwoColors 单 scalar vs 逐通道独立未在 Unity 源码复核（按 vendor `ColorRange` 单 scalar 实现，注释留痕）；mode 3 样本库 0 例未运行时验证。

#### 7.19.3 ③ embers 存活定案

- `Embers` 层 emission 模块 false（rateOT 10 为存根），存活恒 0 正确；`Flecks_Shiny_Additive` emission true、rate 35、无有效 burst、life [1.5,1]、maxParticles 1000、simSpace Local、delay 0、loop 5s。
- 8 帧存活：Unity Flecks 21→41→46→44→44→42→44→40；new 50 稳态；legacy 48–49。发得出来、数量同档，排除「发不出来 / 活不过采样点」；残留定位颜色 / alpha 消费链，本轮未抬 rate。
- 明细对照见 `docs/unity-probe/pipeline-cutover.md` §14.3；Unity 探针数据 `docs/unity-probe/embers-alive.json`。

#### 7.19.4 ④ holy rune / mesh 满屏线框（机位根因）

- 逐层 solo 排除 meshBounds / startSize / lengthScale（含负值）/ scalingMode / alignment；根因是转换器兜底近机位 `[0,2.2,6]` fov45，而 legacy/Unity cam46 为 `[15.4109,5.9866,48.8013]` fov46，远机位世界尺寸被近机位放大成满屏线框。
- 修复：`mergeLegacyCamera`（`src/core/unityLibrary.ts:101-120`，调用 `:167-169`）只读 legacy vfx camera 元信息合并进转换 doc；转换器保持纯函数，未用 meshScale 手调。
- solo bbox：Holy_AOE .500/.500→.219/.225；rune 空白→.219/.225；Shield .334/.109→.226/.048。全幅 holy cover .429→.107（Unity .0679），构图居中收敛。

#### 7.19.5 九 preset 前后对比与验收

- 判定：往 Unity 靠近 6 件（csb、holy、spear、deathice、curse，mini_shock 混合偏靠近）；混合 2 件（embers、mini_shock）；变亮变满 / 待参考 2 件（simple_flames、vortex，无 Unity 参考帧）。明细三列指标表见 `pipeline-cutover.md` §14.5。
- 验收：`vue-tsc --noEmit` exit 0；`npm run build` ✓ **221 modules**；`qa-trace` 1834 行，一致 1712 / 派生 100 / 无出处 **22**（motion.spread ×11 + brightness ×11）/ 差异 0；holy、csb `qa-seed-state` TOTAL 0；1024² 8 帧 holy diffPx 0、csb diffPx 0（maxDiff 1）。
- 禁动清单遵守：未改 `engine.ts`、`main.ts`、`textures.ts`（另一进程 WIP）、QA 脚本、`src/components/**`、`effects/*.vfx.json`、`unity-api/*.json`；未调参、未造系数、未整体降 alpha。

### 7.20 第二十九轮：10 个编号后缀 slug dump 入库 + manifest 显式映射（2026-11-27）

#### 7.20.1 入库与映射

- 上一轮 §11.2 跳过的 10 个 slug（`melee_hit_467`、`slash_468`、`aura_472`、`aura_506`、`curse_508`、`curse_debuff_509`、`slash_513`、`character_body_fx_662`、`curse_666`、`curse_debuff_667`）管线解析不到 api 返回 null；根因是 slug↔文件名/GUID 索引对不上（prefab 名带 `N)` 前缀、同名跨包重复、manifest slug 带 `_467` 编号后缀），非缺资产。
- 10 份 rich dump 以 `<slug>.json` 新增 `public/unity-presets/unity-api/`（既有 673 个 api json 字节零改动）；`unity-api/manifest.json` 补 10 条 `canonical.{file,guid,prefab,systemCount,nonParticle}` 显式映射，按 GUID 索引命中。git 深比对：entries 669→679，既有 **669 条目 0 mutate / 0 missing**，新增恰为这 10 个 slug；api 文件 673→683；effects manifest 669 条未动。
- 离线转换器跑通 10 份 dump，`doc.objects` 与系统数 1:1（12/12/11/12/17/5/10/7/15/6）。

#### 7.20.2 加载与基线指标

- 运行时 `loadUnityPreset` 10 个全部不再 null：objects = 系统数，runtime 1:1，首帧存活 72/154/23/56/183/4/117/14/150/5，`busy` 回落、无 JS 异常。
- 1024² 全幅 8 帧基线（cover/meanLum/peak 等）见 `pipeline-cutover.md` §14.8.3 与 `.vfx/tmp/r29-reg/metrics.json`。这 10 个 preset 无 Unity 参考帧，**只记基线快照、不做方向判定**；`simple_flames`、`vortex` 继续挂账，未为凑结论改渲染。

#### 7.20.3 验收

- `vue-tsc --noEmit` exit 0；`npm run build` ✓ **221 modules**；`qa-trace` 1834 行，一致 1712 / 派生 100 / 无出处 **22** / 差异 0；holy、csb `qa-seed-state` TOTAL 0；1024² 8 帧 holy diffPx 0、csb diffPx 0（maxDiff 1）。
- 可比对 preset：**659 → 669**（effects manifest 669 条全覆盖）。
- 未改 src、未改既有 api 数值；本轮产物仅 10 份新 dump + manifest 增量映射 + 探针/帧图证据（`.vfx/tmp/r29-*`）。
