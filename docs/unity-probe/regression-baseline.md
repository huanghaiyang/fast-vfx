# ③ 回归基线：5 个抽样 preset · Unity 参考帧 vs 我方同机位对照（2026-11-27）

> 本轮只做回归基线取证：为此前只有我方新基线、无 Unity 参考帧的 5 个抽样 preset 补
> Unity 帧（auto + cam46 各 8 帧，1024²）并抓我方同机位对照，量化「size 反序区间归正 +
> Stretched 长轴倍率接线」语义统一后相对 Unity 真值的偏差方向与量级。
>
> **硬边界（本轮遵守）**：未改 `D:\sgames\fast-vfx\src\` 任何代码；未改 effects / unity-api 数值；
> 未 commit；我方抓帧端口 **5277**（5275 / 5276 被另两条线占用）；产物全部落 D 盘 `docs/`。

---

## 0. 结论速览（`aoe_spear_sword_blue` 优先项前置）

**先回答优先项：`aoe_spear_sword_blue`（mesh / Stretched 类，276 层、36 个反序 size 实例、
127 个 Stretched 层，lengthScale 含 −2 负镜像，是语义统一影响面最大的样本）。**

- 对 **cam46 固定机位**真值 L1（7 指标绝对偏差之和）= **2.6767（偏大）**；对 **auto 自动取景**
  真值 L1 = **0.3891（接近）**。两个机位口径不可混用。
- cam46 偏差主项是 **取景 / 世界尺度**：cover 我方 0.4925 vs Unity 0.0021，bboxW 1.000 vs 0.0859，
  bboxH 1.000 vs 0.1484（我方满屏，真值固定远机位只见中心小簇）；而 **peak 0.9472 vs 0.9500 已接近**。
- **根因已定位（相机钳位，非 size 反序 / Stretched 接线问题）**：我方 `OrbitControls.maxDistance = 60`
  把该 preset 编写机位距离 **110.73** 钳到 60（沿原方向缩放）。运行时探针回读：doc.camera
  `[32.8141, 19.6885, 103.9113]` → 实际相机位 `[17.78, 10.668, 56.303]`，距离 ≈60，
  target / fov 正确；Unity cam46 按完整编写距离渲，只见中心小簇。auto 取景下（Unity 自动框定整团边界）
  我方 cover / bbox / peak 均接近真值，**没有证据表明 size 反序归正或 Stretched 接线把该 preset 改坏**。
- **判定**：spear 的 cam46 大偏差**不能单独归罪于 size 反序 / Stretched 语义**；需在解除（或探针绕过）
  maxDistance 钳位后，同机位同取景重抓复核，再下 Stretched 长轴 / 反序 size 的结论。在该受控复核完成前，
  **spear 的语义好坏维持「不可判定」**。
- **连带影响**：spear 之外其余 4 个 preset 的偏差方向（偏暗 / 偏稀 / 偏窄）与 spear 的满屏铺开特征
  不构成同一连带签名；当前证据不支持把 spear 的取景钳位问题与其他 preset 的偏暗 / 峰值不足互相归因。

**其余 4 个 preset 一句话结论（当前我方 vs Unity 真值；「统一前后是否缩小」见 §2 限制说明）：**

| preset | 类别 | cam46 L1 | auto L1 | 判定（当前偏差方向） |
| --- | --- | --- | --- | --- |
| `embers` | force / velocityOL | 1.6647（偏大） | 1.7611（偏大） | 我方偏稀、偏暗、横向铺开不足；cover 0.0002 vs 0.0072，maskMean 0.102 vs 0.325，peak 0.351 vs 0.919，bboxW 0.106 vs 0.861 |
| `deathice_tripleconefrezing` | trail | 0.6508（中等） | 1.8983（偏大） | cover / bbox 接近；我方掩膜内偏暗、峰值不足（maskMean 0.071 vs 0.182，peak 0.335 vs 0.820） |
| `aoe_spear_sword_blue` | mesh / Stretched（优先） | 2.6767（偏大） | 0.3891（接近） | cam46 偏差主项=相机距离钳位；auto 接近；语义好坏不可判定（待受控复核） |
| `mini_shock_nova_buff` | flipbook（TAS 顶替） | 0.8371（中等） | 0.7740（中等） | cover 接近（0.192 vs 0.206）；我方 maskMean 略亮、peak 略低，bbox 略宽偏高；5 个 full 里覆盖度最接近真值 |
| `curse_debuff` | 普通 sprite | 1.0675（偏大） | 1.9824（偏大） | 我方全幅低于背景容差阈值，cover/maskMean/peak/bbox 全 0；暗色符文是否渲染过暗 vs 阈值现象，本轮未定性 |

> L1 分级口径：**<0.5 接近；0.5–1.0 中等偏差；>1.0 偏大**。L1 = 7 指标（meanLum, bright60,
> cover, maskMean, peak, bboxW, bboxH）绝对偏差之和。

---

## 1. 本轮取证口径

### 1.1 机位与采样

| slug | prefab（不含扩展名） | cam46 pos | target | fov | 时长 s | 实例 / 层 |
| --- | --- | --- | --- | --- | --- | --- |
| `embers` | `Embers`（red） | 0.6106, 0.3664, 1.9337 | 0,0,0 | 46 | 5.01 | 2 |
| `deathice_tripleconefrezing` | `DeathIce_TripleConeFrezing` | 16.1653, 10.4272, 52.5202 | 0,0.728,1.33 | 46 | 6.61 | 91 |
| `aoe_spear_sword_blue` | `4) AoE Spear_sword Blue` | 32.8141, 19.6885, 103.9113 | 0,0,0 | 46 | 11.51 | 276 |
| `mini_shock_nova_buff` | `10) Mini Shock Nova Buff`（Simple 基色） | 6.8713, 4.1228, 21.7591 | 0,0,0 | 46 | 5.01 | 8 |
| `curse_debuff` | `5) Curse Debuff` | 5.3354, 4.8913, 16.8956 | 0,1.69,0 | 46 | 10.01 | 5 |

- Unity 侧：沿用工程内既有 Editor 入口 `Assets/Editor/BatchRenderVFX.cs`（`VFXBatchRenderer.RenderAll`），
  参数 `-vfxFrames 8 -vfxRes 1024`；auto 走脚本自动取景（fov40），cam46 取 vfx.json `doc.camera`。
- 我方侧：就绪轮询版抓帧 `docs/unity-probe/regression-capture.mjs`（载入后轮询对象数达标且 `!busy`，
  最长 20s，失败重试一次；预热三帧 0 / 0.35 / 0.7，隐藏 `.topbar/.timeline/.panel.left/.panel.right/
  .toast/.vp-overlay`，显式 `renderFrame(t)`，方形 1024²）；**URL 显式带 `?seed=1234`**，端口 5277。
- 指标口径（复用 `tools/qa-lum.py` / `tools/qa-bbox.py` / `tools/qa-perframe.py` 同口径）：
  背景 BG=(0.02,0.02,0.03) 容差 12；亮度阈值 60；cover=非背景占比；maskMean=掩膜内亮度均值；
  peak=最亮像素归一化；bboxW/H=非背景外接框占画幅。聚合：meanLum/bright60/cover/maskMean/peak 取 8 帧均值，
  bboxW/H 取 8 帧最大包络。

### 1.2 我方 solo 层（子串匹配；命中数）

| slug | solo 层名 | 命中数 | 窗口内状态 |
| --- | --- | --- | --- |
| `embers` | `Flecks_Shiny_Additive` | 1 | 与 full 同帧；另一层在采样窗口内不可见 |
| `deathice_tripleconefrezing` | `trail_SHINY_1` | 3 | 窗口内空帧（全 0） |
| `aoe_spear_sword_blue` | `Lightning_Sword_thingy_dark_fres_alpha` | 17 | 仅暗色针状条纹，很暗 |
| `mini_shock_nova_buff` | `FuzzAdd_Soft` | 1 | 橙色光晕球，可见 |
| `curse_debuff` | `DefaultHDParticleMaterial` | 1 | 窗口内空帧（全 0） |

> Unity 侧本轮**未渲 solo 参考帧**，solo 偏差无法对 Unity 真值计算（见 §2）。

---

## 2. 判定限制（必须先读，勿强行下结论）

1. **「统一前后 L1 偏差是否缩小」对这 5 个 preset 不可计算。** 全盘扫描 PNG / 目录确认：不存在
   改动前（size 反序 / Stretched 语义统一之前）我方抓帧存档；`tmp-r21/reg/` 已是统一后首次基线，
   r18 及更早仅有 holy 帧。因此本轮只能给出 **当前 ours vs Unity 真值偏差** + **与 r21 同侧重复性对照**，
   不能回答「统一后偏差比统一前缩小 / 放大多少」。
2. **solo 偏差不可对 Unity 计算**：Unity 本轮只渲 full 双机位，未渲 solo 参考帧。
3. **TAS 类不可外推**：全库 vfx 扫描无 `tasFps` / `timeMode` / `autoK` 实例；`mini_shock_nova_buff`
   是 flipbook 顶替项，其结论不能推广到 TAS 行为。
4. **curse 全 0 未定性**：我方暗色符文整幅低于背景容差阈值，指标全 0 是「渲染过暗」还是
   「阈值 / 贴图未透出」，本轮未做逐像素定性。
5. **并发改动干扰**：另一条线正在改 `src/core/engine.ts`、`quarksBridge.ts`、`store.ts`（工作区 M 状态），
   本轮我方抓帧跑在当前工作树 src 上；同侧两轮（r21 → 本轮）的漂移可能混入并发编辑，不能记到本轮回归账上。

---

## 3. 逐 preset 指标三列表

> 每表主三列：**Unity cam46 / Unity auto / Ours full**；右侧附 Ours solo 与 r21（统一后首次基线，
> 仅 cover/maskMean/peak/bboxW/bboxH，无 meanLum/bright60）。数值单位同 §1.1。原始逐帧指标见
> `docs/unity-probe/regression-baseline.json`。

### 3.1 `embers`（force / velocityOL，2 层；0 反序 / 1 Stretched）

| 指标 | Unity cam46 | Unity auto | Ours full | Ours solo | r21 full |
| --- | ---: | ---: | ---: | ---: | ---: |
| meanLum | 0.0227 | 0.0210 | 0.0362 | 0.0362 | n/a |
| bright60 | 0.0037 | 0.0008 | 0.0000 | 0.0000 | n/a |
| cover | 0.0072 | 0.0018 | 0.0002 | 0.0002 | 0.0010 |
| maskMean | 0.3253 | 0.3058 | 0.1017 | 0.1017 | 0.1363 |
| peak | 0.9187 | 0.9278 | 0.3513 | 0.3513 | 0.4042 |
| bboxW | 0.8613 | 0.9883 | 0.1064 | 0.1064 | 0.920 |
| bboxH | 0.4766 | 0.4629 | 0.3818 | 0.3818 | 0.779 |

- L1（vs cam46）= **1.6647**；L1（vs auto）= **1.7611**。
- 偏差方向：我方颗粒过稀（cover 远低于真值）、掩膜内偏暗（maskMean 0.102 vs 0.325）、峰值不足
  （peak 0.351 vs 0.919）、横向铺开明显不足（bboxW 0.106 vs 0.861）。meanLum 我方反而偏高，
  与掩膜内偏暗并存，提示背景底噪 / 叠加幅度口径有差。
- 同侧重复性：对比 r21 full，本轮 cover 0.0002 vs 0.0010、maskMean 0.102 vs 0.136、peak 0.351 vs 0.404，
  峰值 / 掩膜亮度同侧也在走低；bboxW 从 0.920 收窄到 0.106，两轮取景 / 铺开差异大，需复核。
- **判定**：当前偏差偏大，但无改动前存档，**无法判定是否为语义统一引入的回归**；既有缺口形态
  （偏暗 / 峰值低 / 横向窄）与 holy 侧已记录的颜色链、位置 / 铺开链缺口同型，不能单独归到 size/Stretched。

### 3.2 `deathice_tripleconefrezing`（trail，91 层；21 反序 / 12 Stretched）

| 指标 | Unity cam46 | Unity auto | Ours full | Ours solo | r21 full |
| --- | ---: | ---: | ---: | ---: | ---: |
| meanLum | 0.0207 | 0.0252 | 0.0362 | 0.0362 | n/a |
| bright60 | 0.0003 | 0.0066 | 0.0000 | 0.0000 | n/a |
| cover | 0.0018 | 0.0231 | 0.0024 | 0.0000 | 0.0017 |
| maskMean | 0.1817 | 0.1854 | 0.0705 | 0.0000 | 0.0656 |
| peak | 0.8195 | 0.9036 | 0.3354 | 0.0000 | 0.2904 |
| bboxW | 0.2754 | 0.8115 | 0.2441 | 0.0000 | 0.244 |
| bboxH | 0.0830 | 0.7002 | 0.0908 | 0.0000 | 0.124 |

- L1（vs cam46）= **0.6508**；L1（vs auto）= **1.8983**。
- cam46 下 cover 接近（0.0024 vs 0.0018）、bbox 接近（W 0.244 vs 0.275，H 0.091 vs 0.083）；
  缺口集中在掩膜内亮度 / 峰值：maskMean 0.071 vs 0.182，peak 0.335 vs 0.820（我方偏暗、峰值低）。
- auto 口径偏差大：Unity auto 把三锥冰刃扇面拉满（bboxW 0.812 / bboxH 0.700），我方铺开明显更窄。
- 同侧重复性：bboxW 0.244 vs r21 0.244 稳定；peak 0.335 vs 0.290 略升；maskMean 0.071 vs 0.066 接近。
- **判定**：cam46 中等偏差，主缺口为亮度 / 峰值（颜色 / 强度链嫌疑），铺开包络基本对位；
  **无法判定是否统一前后回归**。solo（trail_SHINY_1）窗口空帧，不参与判定。

### 3.3 `aoe_spear_sword_blue`（mesh / Stretched，276 层；36 反序 / 127 Stretched，优先项）

| 指标 | Unity cam46 | Unity auto | Ours full | Ours solo | r21 full |
| --- | ---: | ---: | ---: | ---: | ---: |
| meanLum | 0.0213 | 0.1956 | 0.1246 | 0.0358 | n/a |
| bright60 | 0.0013 | 0.2886 | 0.1601 | 0.0000 | n/a |
| cover | 0.0021 | 0.4742 | 0.4925 | 0.0003 | 0.4981 |
| maskMean | 0.4307 | 0.3934 | 0.2749 | 0.0127 | 0.2671 |
| peak | 0.9500 | 1.0000 | 0.9472 | 0.0161 | 0.9653 |
| bboxW | 0.0859 | 1.0000 | 1.0000 | 0.2256 | 1.000 |
| bboxH | 0.1484 | 1.0000 | 1.0000 | 0.1680 | 1.000 |

- L1（vs cam46）= **2.6767**；L1（vs auto）= **0.3891**。
- **cam46 偏差拆解**：cover 0.4925 vs 0.0021（+0.490）、bboxW 1.000 vs 0.0859（+0.914）、
  bboxH 1.000 vs 0.1484（+0.852）三项取景 / 尺度偏差贡献了 L1 的绝大部分；peak 0.9472 vs 0.9500
  仅差 0.0027，已接近；maskMean 0.275 vs 0.431、meanLum 0.125 vs 0.021 次之。
- **auto 口径**：cover 0.4925 vs 0.4742（差 0.018）、bboxW/H 1.0/1.0 对位、peak 0.947 vs 1.000，
  L1 仅 0.389，属接近。
- **根因（相机距离钳位，运行时探针实证）**：
  - 编写机位距离 |doc.camera.position| = 110.73；我方 `controls.maxDistance = 60`（`src/core/engine.ts:132`），
    OrbitControls 在 `update()` 时把距离钳到 60。探针回读：doc.camera `[32.8141,19.6885,103.9113]`，
    实际相机位 `[17.78,10.668,56.303]`（距离 ≈60），target `[0,0,0]`、fov 46 正确；
    3s 后位置不收敛，确认是钳位而非阻尼未到。
  - 其余 4 个 preset 编写距离均 <60（embers 2.06 / deathice 55.93 / nova 23.19 / curse 18.38），
    不触发钳位；仅 spear 超界。
  - Unity cam46 按完整编写距离渲染，固定远机位只见画面中下偏中心一小簇蓝色发光簇；我方被钳近后
    看到满屏剑刃竞技场，故 cover/bbox 大幅偏大。
- **solo（17 层 `Lightning_Sword_thingy_dark_fres_alpha`）**：cover 0.0003、maskMean 0.0127、
  peak 0.0161，仅暗色针状条纹；Unity solo 未渲，无法对照。
- 同侧重复性：full 与 r21 基本稳定（cover 0.493 vs 0.498、maskMean 0.275 vs 0.267、peak 0.947 vs 0.965、
  bbox 1.0/1.0），说明我方满屏包络在两轮之间可复现。
- **判定（专项结论，详见 §4）**：cam46 大偏差的可归因主项是**相机钳位 / 取景**，不是 size 反序归正或
  Stretched 长轴接线；在解除钳位的受控复核完成前，**spear 的语义好坏不可判定**。

### 3.4 `mini_shock_nova_buff`（flipbook，8 层；1 反序 / 0 Stretched；TAS 顶替项）

| 指标 | Unity cam46 | Unity auto | Ours full | Ours solo | r21 full |
| --- | ---: | ---: | ---: | ---: | ---: |
| meanLum | 0.0680 | 0.1572 | 0.1070 | 0.0583 | n/a |
| bright60 | 0.0860 | 0.2540 | 0.1091 | 0.0346 | n/a |
| cover | 0.2058 | 0.5925 | 0.1920 | 0.0664 | 0.2201 |
| maskMean | 0.2460 | 0.2471 | 0.3142 | 0.3202 | 0.3125 |
| peak | 0.9968 | 0.9998 | 0.9003 | 0.8535 | 0.9003 |
| bboxW | 0.6934 | 1.0000 | 1.0000 | 0.3193 | 1.000 |
| bboxH | 0.4277 | 0.7295 | 0.7178 | 0.3203 | 0.718 |

- L1（vs cam46）= **0.8371**；L1（vs auto）= **0.7740**。
- 覆盖度最接近真值：cover 0.192 vs 0.206（cam46）；maskMean 0.314 vs 0.246（我方略亮）；
  peak 0.900 vs 0.997（略低）；bboxW/H 我方比 cam46 真值略宽偏高。
- 同侧重复性：与 r21 full 几乎一致（cover 0.192 vs 0.220、maskMean 0.314 vs 0.313、peak 0.900 vs 0.900、
  bboxH 0.718 vs 0.718）。solo（FuzzAdd_Soft）橙色光晕球，cover 0.066、peak 0.854，可见。
- **判定**：中等偏差，覆盖 / 轮廓对位良好，剩余为亮度幅度与轮廓宽高的小幅出入；**无法判定是否统一前后回归**；
  结论仅限 flipbook，不外推 TAS。

### 3.5 `curse_debuff`（普通 sprite，5 层；0 反序 / 0 Stretched，干净样本）

| 指标 | Unity cam46 | Unity auto | Ours full | Ours solo | r21 full |
| --- | ---: | ---: | ---: | ---: | ---: |
| meanLum | 0.0215 | 0.0285 | 0.0348 | 0.0362 | n/a |
| bright60 | 0.0007 | 0.0031 | 0.0000 | 0.0000 | n/a |
| cover | 0.0127 | 0.1179 | 0.0000 | 0.0000 | 0.0060 |
| maskMean | 0.0972 | 0.0762 | 0.0000 | 0.0000 | 0.1199 |
| peak | 0.6664 | 0.4401 | 0.0000 | 0.0000 | 0.2549 |
| bboxW | 0.1318 | 0.8389 | 0.0000 | 0.0000 | 0.138 |
| bboxH | 0.1455 | 0.5000 | 0.0000 | 0.0000 | 0.128 |

- L1（vs cam46）= **1.0675**；L1（vs auto）= **1.9824**。
- 我方 full 整幅低于背景容差 12，cover/maskMean/peak/bbox 全 0；Unity cam46 真值 cover 0.0127、
  maskMean 0.097、peak 0.666、bbox 0.132×0.146（暗色符文圆环可见）。meanLum 0.0348 略高于真值，
  提示背景底噪 / 阈值口径可能叠加。
- 同侧漂移：r21 full 尚有 cover 0.0060、maskMean 0.120、peak 0.255、bbox 0.138×0.128；本轮我方符文
  落到阈值以下。两轮差异是渲染变暗、贴图 / alpha 未透出，还是阈值 / 载入时机现象，**本轮未定性**。
- **判定**：偏大偏差且当前**不可判定根因**；该 preset 无反序 / 无 Stretched，理论上不受本轮两类语义改动
  影响，其全 0 更可能是渲染链（贴图 / alpha / 颜色幅度）或取证时机问题，需单独逐像素复核。

---

## 4. 优先项 `aoe_spear_sword_blue` 专项结论

1. **样本规模**：276 实例；36 个反序 size 实例（mode3 且 min>max）；127 个 Stretched 层，
   lengthScale 分布 {1:51, 2:45, 3:9, −2:22}（含负镜像），spin.stretch 全 0。是本轮语义统一影响面最大样本。
2. **双机位结论分离**：
   - cam46（固定远机位真值）：L1 2.6767 偏大，但偏差 80% 以上来自 cover / bboxW / bboxH 三项取景尺度；
     peak 已对位（0.947 vs 0.950）。
   - auto（自动取景真值）：L1 0.3891 接近，cover / bbox / peak 均对位。
3. **已定位的可归因根因**：我方 OrbitControls `maxDistance=60` 钳位（engine.ts:132），把 110.73 的
   编写机位压到 60；探针实证相机位被等比缩放到 `[17.78,10.668,56.303]`，target / fov 正确。
   该问题属预览相机钳位，与 size 反序归正、Stretched 长轴倍率接线是两条独立链路。
4. **尚不能下的结论**：不能据 cam46 偏差判定 36 个反序 size 或 127 个 Stretched 层接线错误；
   不能判定负镜像 lengthScale(−2) 在我方落地是否正确——solo 仅暗色暗条纹，且无 Unity solo 参照。
5. **下一步受控复核建议（不在本轮执行，不改 src）**：
   - 在探针 / 预览层临时解除 maxDistance 钳位（或探针内直接设置相机到完整编写位），重抓 spear cam46，
     对比同取景下 cover / bbox / maskMean / peak 是否收敛；
   - 补 Unity spear solo 参考帧（17 层 `Lightning_Sword_thingy_dark_fres_alpha`），再对 solo 偏差；
   - 复核通过后，再评估反序 size 区间采样与 Stretched 长轴倍率在该样本上的方向。
6. **连带性**：spear 的满屏铺开是钳位造成的取景放大；embers / deathice / curse 的偏暗偏稀、
   nova 的小幅宽高出入，与该钳位无共同证据链，不视为 spear 问题的连带表现。

---

## 5. 无法判定 / 待补清单

| 项 | 状态 | 原因 / 缺口 |
| --- | --- | --- |
| 5 preset 统一前后 L1 是否缩小 | **不可判定** | 无改动前我方抓帧存档；r21 已是统一后首次基线 |
| solo 对 Unity 偏差 | **不可计算** | Unity 本轮未渲 solo 参考帧 |
| spear 反序 size / Stretched 接线好坏 | **不可判定（待受控复核）** | cam46 偏差被相机距离钳位混杂；需解除钳位同取景重抓 + Unity solo 参照 |
| curse 全 0 根因 | **不可判定** | 渲染过暗 vs 阈值 / 贴图 alpha 未透出，未做逐像素定性；同侧 r21 尚有微弱可见 |
| TAS 类行为 | **不可外推** | 库内无 tasFps/timeMode/autoK 实例，nova 为 flipbook 顶替 |
| deathice / curse solo 空帧 | 窗口现象，不判回归 | 所选主层在 5.0s 采样窗口内未发射或被 clip |
| 同侧 r21→本轮漂移（embers 收窄、curse 掉阈值） | 待核 | 工作树有另一条线并发改 src，漂移归因需隔离并发改动后复测 |

---

## 6. 复跑命令与证据路径

### 6.1 复跑顺序（工程未持锁前提下）

```powershell
# 0) 前置核验：无工程锁、无残留批处理编辑器
Test-Path 'D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile'   # 应为 False
Get-Process Tuanjie -ErrorAction SilentlyContinue                    # 仅余 Hub 启动器，无批处理 Tuanjie.exe

# 1) Unity 参考帧（auto + cam46 各 8 帧 1024²；已有 8 帧的目录自动跳过）
pwsh docs/unity-probe/run-unity-baseline.ps1

# 2) 我方 dev 服务（端口 5277；另两条线占 5275/5276）
npx vite --port 5277 --strictPort --host 127.0.0.1

# 3) 我方抓帧（full + solo，URL 内置 ?seed=1234）
pwsh docs/unity-probe/run-ours-baseline.ps1

# 4) 指标聚合（读参考帧 + 我方帧 + r21 基线，写 JSON）
python docs/unity-probe/regression-metrics.py
```

单 preset 我方抓帧：

```powershell
node docs/unity-probe/regression-capture.mjs <slug> <outDir> [soloLayerSubstring]
# 例：node docs/unity-probe/regression-capture.mjs aoe_spear_sword_blue docs/unity-probe/regression-ours/aoe_spear_sword_blue-full
```

### 6.2 产物 / 证据路径

| 内容 | 路径 |
| --- | --- |
| Unity 参考帧（gitignored 证据，10 目录 × 8 PNG + index.json） | `docs/unity-ref/<slug>_auto/`、`docs/unity-ref/<slug>_cam46/` |
| 我方对照帧（10 目录 × 8 PNG） | `docs/unity-probe/regression-ours/<slug>-full/`、`<slug>-solo/` |
| 原始指标 JSON（54 KB，<1 MB，已入库目录） | `docs/unity-probe/regression-baseline.json` |
| Unity 各次运行 exitCode / 耗时 / 锁 / 残留记录 | `docs/unity-probe/regression-unity-runs.json` |
| 指标聚合脚本 | `docs/unity-probe/regression-metrics.py` |
| 我方抓帧脚本（就绪轮询版） | `docs/unity-probe/regression-capture.mjs` |
| Unity 批渲驱动 / 我方批量驱动 | `docs/unity-probe/run-unity-baseline.ps1`、`docs/unity-probe/run-ours-baseline.ps1` |
| 诊断探针（载入校验 / 相机回读） | `docs/unity-probe/probe-load-check.mjs`、`docs/unity-probe/probe-camera.mjs` |
| 历史基线对照 | `docs/unity-probe/holy_buff_crystals_aoe-r0.md` §11；`docs/replica-progress.md` §7.9 |

### 6.3 历史基线参照（r21，统一后首次基线；我方 O21，5276 dev，seed1234，1024²）

见 §3 各表 r21 列；原文 `holy_buff_crystals_aoe-r0.md` §11 表（cover / maskMean / peak / bboxW / bboxH）。
r21 无 meanLum / bright60 历史值，故这两项本轮无同侧对照。

---

## 7. 环境干净度核验（本轮结束时）

- **工程锁**：`D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile` 不存在（False）。
- **Unity 进程**：无批处理残留 `Tuanjie.exe`；仅余 Hub 启动器 `tuanjie.exe`（PID 48592）常驻，
  不持工程锁；Licensing Client 已随编辑器退出回收。
- **我方 dev 服务**：5277 vite 后台任务已停止；本轮探针 headless Chrome 临时 profile（`fvx_cam_*`）已清理；
  TEMP 下其余 `fvx_*` 目录属历史会话 / 另一条线，未动。
- **代码 / 提交**：本轮未改 `src/`、未改 effects/unity-api 数值；无新增 commit。工作区 `src/core/engine.ts`、
  `quarksBridge.ts`、`store.ts` 的 M 状态为另一条线并发改动，本轮只读未写。
- **帧完整性**：20 个证据目录（Unity 10 + 我方 10）各 8 张 PNG，计数已核验齐全。

---

## 8. 相机钳位修复后 spear 复测（2026-11-27）

### 8.1 根因（回归线定位的真 bug）

`engine.ts` 构造器 `OrbitControls.maxDistance=60`；`applyCamera` 把 `camera.position` 设为 `doc.camera.position` 后调用
`controls.update()`，update 内部按 spherical 半径把距离钳回 `[minDistance, maxDistance]` 并回写相机位。
`aoe_spear_sword_blue` 编写机位 `[32.8141,19.6885,103.9113]`、target `[0,0,0]`，距离 **110.734**，被钳到 ≈60
（旧探针实测 `[17.78,10.668,56.303]`），target/fov 正确、3s 不收敛。其余 4 个抽样 preset 编写距离均 <60，不触发。

### 8.2 修法（file:line 与方案依据）

- 改动：`src/core/engine.ts:1057-1068` `applyCamera()`。
- 做法：在 `controls.update()` 之前，按编写机位到 target 的距离 `authoredDist = hypot(pos−target)`，
  令 `controls.maxDistance = Math.max(60, authoredDist)`；`minDistance` 保持 0.5 不变。
- 方案依据（不把 60 直接调大）：
  1. **程序化机位优先于交互限制**：`doc.camera` 是 Unity 编写机位，必须完整还原；OrbitControls 的距离上下界本应只约束用户拖拽/滚轮交互，不应回写预设机位。
  2. **自适应而非固定放大**：`maxDistance` 跟随当前 preset 编写距离；距离 <60 的 preset 自适应值回落 60，交互上界与旧版完全一致，不受本次改动影响。
  3. 未改 `minDistance`、polar 角限制、target/fov 链路；未改粒子模拟与片元语义。

### 8.3 相机回读探针（5 preset，载入后实际位 vs 编写位）

| preset | docDist | actualDist | maxDistance | 实际 camPos | 判定 |
| --- | --- | --- | --- | --- | --- |
| aoe_spear_sword_blue | 110.734 | **110.734** | 110.734 | [32.814,19.689,103.911] | 钳位解除，机位精确还原 |
| embers | 2.061 | 2.061 | 60 | [0.611,0.366,1.934] | 不受影响 |
| deathice_tripleconefrezing | 54.551 | 54.551 | 60 | [16.165,10.427,52.520] | 不受影响 |
| mini_shock_nova_buff | 23.188 | 23.188 | 60 | [6.871,4.123,21.759] | 不受影响 |
| curse_debuff | 18.005 | 18.005 | 60 | [5.335,4.891,16.896] | 不受影响 |

后 4 个 preset 实际距离 == 编写距离、`maxDistance` 仍为 60，机位行为与旧版一致（1 帧级相机回读核对，等效抓帧确认）。

### 8.4 spear cam46 全幅 8 帧复测（1024² seed1234 span11.51，口径同 §2）

| 指标 | Unity cam46 | 旧我方 O21（钳位中） | 新我方 O22（修复后） | 新 \|diff\| |
| --- | --- | --- | --- | --- |
| meanLum | 0.0213 | 0.1246 | 0.0617 | 0.0404 |
| bright60 | 0.0013 | 0.1601 | 0.0463 | 0.0450 |
| cover | 0.0021 | 0.4925 | 0.1436 | 0.1415 |
| maskMean | 0.4307 | 0.2749 | 0.2759 | 0.1548 |
| peak | 0.9500 | 0.9472 | 0.9497 | 0.0003 |
| bboxW | 0.0859 | 1.0000 | 0.7275 | 0.6416 |
| bboxH | 0.1484 | 1.0000 | 0.6729 | 0.5244 |

**L1（7 指标绝对偏差和）：2.6767 → 1.5480**。cover / bboxW / bboxH 随机位拉远明显收窄，方向正确；
peak 与 maskMean 两侧基本持平。

### 8.5 残留归因（非本次钳位问题）

修复后 bboxW 0.7275 / bboxH 0.6729 仍显著宽于 Unity 0.0859 / 0.1484，cover 0.1436 vs 0.0021；
相机距离已与编写值一致（探针实证 110.734），该残留归到既有的 mesh/Stretched 世界散布与反序尺寸缺口
（见 §4.2、r0 §9.3），不再记为相机钳位问题。本轮证据目录：`.vfx/tmp/r22/spear-full/`；探针 `.vfx/tmp/r22-cam-probe.mjs`。

## 9. spear Mesh 尺寸链：`Lightning_Sword_thingy_dark_fres_alpha`（2026-11-27）

### 9.1 现象纠正与放大比

cam46 下所有可见 Stretch 层 solo bboxW ≤0.072（Beam ls1 0.072/0.077、Flecks_Shiny ls2/3 0.062/0.080、Pan ls−2 0.058/0.145、vs 全 0）；
单层放大全部落在 Mesh 层 thingy（`SM_KingSwordMagic_ColorA`，guid `6397869b9df420d418528337ecdfbdf3`，17 实例，renderMode Mesh=4，align Local=2，lengthScale=1.5，velocityScale/cameraVelocityScale=0）：

| 口径 | bboxW | bboxH |
| --- | --- | --- |
| Unity solo（`solo-dump/4_aoe_spear_sword_blue.json` 对应参考帧） | 0.054 | 0.027 |
| 我方 solo（r22/spear-full 历史有效帧） | 0.226 | 0.168 |
| 比值 | **4.18× W** | **6.22× H** |

全幅 1.0 里超出单层的约 4.4× 来自多实例世界摆位散布 + 已修的相机钳位（§7.11），不归罪 size 反序 / Stretch 接线。

### 9.2 三环排查：bounds 尺度 / size 求值 / 缩放模式

**① bounds 尺度——排除。** Unity 运行时 meshBounds（dump `render.meshBounds`）size `[0.086322, 1.825161, 0.418108]`，center `[0.000028, 0.620349, −0.000006]`；
我方 mesh bin（`public/unity-presets/meshes/index.json`，file `sm_kingswordmagic_colora_639786.bin`，10218 verts / 3406 tris）bbox min/max `[-4.319,−29.223,−20.906] / [4.313,153.293,20.905]`，三轴 span `[8.632, 182.516, 41.811]`；
三轴与 Unity bounds 之比均 ≈100.0，轴比例完全吻合 → bounds 尺度/比例无差异。
归一化与恢复链：`parseMeshBuffer` 按最大轴归一到 1（`unityMeshes.ts:151-154`）；flushInst 均匀缩放 = 粒子 size × boundsAxis（meshBounds 最大轴，`particles.ts:530,538`），世界轴 = `size × boundsAxis × 归一化 span[k] = nativeSpan[k] × size`，**无 boundsAxis 双重缩放**。

**② 缩放模式——排除。** 真值 `scalingMode=0`（Scale），`lossyScale=[1,1,1]`，`size3D=false`，align Local=2；无 Hierarchy/Renderer/Shape 倍率。
src 全库已不消费 legacy 手工 `meshScale`（仅注释引用：`particles.ts:529`、`quarksBridge.ts:483`、`unityMeshes.ts:156`）；`transformedMesh` 的 `clone.scale(uniform,uniform,uniform×ls)` 属 Quarks instancingGeometry 旧路径，未被本 InstancedMesh 使用。

**③ size 求值环——定位到此环（数据层 stale sizeBase）。**

- Unity 真值（dump + `unity-api/4_aoe_spear_sword_blue.json`）：startSize constant=**0.5**（sizeX 0.5 / sizeY 1 / sizeZ 1），sizeOL mult=1，曲线键 `[[0,0,11.65663,11.65663],[0.125594,1,0,0]]`；lifetime 3，delay 3.4。
- 我方 effects vfx 条目：`sizeBase=3`（`effects/aoe_spear_sword_blue.vfx.json:11694`，首个 thingy 实例；17 实例同 stale），bridge 只读 `doc.sizeBase`（`quarksBridge.ts:633`），doc 内无 api startSize 留痕字段可纠。
- 比值核验：3 / 0.5 = **6.0×**，与 H 比 6.22× 吻合；W 比 4.18× 含长轴投影/姿态分量。

### 9.3 根因与修复路径

- **根因**：converter 旧版把 legacy `meshScale×2` 烘焙进 `sizeBase`；当前 converter 已废弃 meshScale 倍率并 `delete` 该字段（`tools/unity-apply-api.mjs:506-507`），sizeBase 按 api `size.max` 写入（`tools/unity-apply-api.mjs:279-285`）。spear effects vfx 是旧版残留、未重跑再生。对照 holy vfx（fresh）：gow sizeBase 8=api 8、glow 6.28=api 6.28、StarDust 1.5=api 1.5，sizeBase 与 api 一致。
- **同 stale 的其他 Mesh 层**：Shockwave ring api 0.7 / vfx 1、Hex api 1.69 / vfx 6.5、Shockwave api 1.5 / vfx 6.5；billboard 层（如 Lightning_sword_Shockwave_add 3.12=vfx 3.12）一致，未 stale。
- **src 侧无需改**：尺寸链（bounds 归一 → boundsAxis 恢复 → 粒子 size × 轴比例 → lengthScale 长轴）复核无双重缩放、无遗留 meshScale 消费。本轮边界 src-only，未在 src 硬编码 0.5（禁令：不调参、不造系数），未重跑 converter 覆盖 effects。
- **修复路径**：`node tools/unity-apply-api.mjs --only=aoe_spear_sword_blue` 再生 effects vfx，thingy sizeBase 3→0.5（6.0× 校正）；再生后复测 thingy solo bbox 目标 **0.054×0.027 ±0.02**。

### 9.4 本轮复测采样说明

`.vfx/tmp/r24-thingy/` 8 帧全空：thingy delay 3.4 / life 3，qa-square span11.51 八步长未覆盖发射窗；历史有效帧在 `.vfx/tmp/r22/spear-full/`，Unity 参考帧 `docs/unity-ref/aoe_spear_sword_blue_cam46/`。运行时 thingy 探针（`.vfx/tmp/r24-spear-probe.mjs`）残留粒子 `size=[3,3,3]`（dead 粒子 age 3.033/life 3.004、6.733/life 6.709）。

### 9.5 第二十三轮：转换器重生成尝试、指标异常与回退判定（2026-11-27）

**再生动作（从 api 真值再生，未手改数值）**：`node tools/unity-apply-api.mjs public/unity-presets --only=4_aoe_spear_sword_blue`。再生统计：276 systems、sized 276、textures 530、scaled 276、tracks 24564、alphaTex 137；sizeBase 113/276 处变化；`mat` / `colorLife` / `tracks` 276 处属 schema 补齐（旧文件本就缺这些键），非颜色改写。thingy 再生后 sizeBase：0.5×6、0.6×6、1.4×1、0.51×4（旧版 17 实例同 stale=3）。

**全幅 8 帧对比**（1024² seed1234 span11.51 cam46，`qa-perframe.py` 同口径；再生版 `.vfx/tmp/r23-spear-full/`，旧备份版 `.vfx/tmp/r23-spear-old/`）：

| 帧 | 00 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 旧版 cover | 0.0444 | 0.1168 | 0.2213 | 0.2476 | 0.1615 | 0.0229 | 0.0945 | 0.0000 |
| 再生版 cover | 0.8177 | 0.8177 | 0.7947 | 0.8150 | 0.9128 | 0.9208 | 0.6468 | 0.0000 |
| 旧版 bboxW | 0.236 | 0.392 | 0.554 | 0.702 | 0.504 | 0.342 | 0.490 | 0.017 |
| 再生版 bboxW | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.000 |
| 旧版 bboxH | 0.246 | 0.403 | 0.564 | 0.653 | 0.516 | 0.306 | 0.464 | 0.009 |
| 再生版 bboxH | 0.995 | 0.974 | 1.000 | 0.974 | 1.000 | 1.000 | 0.850 | 0.000 |

再生版 cover 0.647–0.921、bboxW 全 1.000；旧版 cover 0.023–0.248、bboxW ≤0.702（r22 基线 cover 0.1436、bboxW 0.7275）。**再生导致全幅指标异常暴涨，未达 thingy 收敛目标。**

**分层定位（再生版 solo）**：

| 层 | solo cover | bboxW×bboxH | meanLum / peak | 判定 |
| --- | --- | --- | --- | --- |
| **FuzzAlpha** | **0.8971** | 1.000 × 0.974 | 0.1200 / 0.3786 | cover 暴涨主源，blend=1 NormalBlend |
| Beam_Fire_Bg_Add | 0.05–0.16 | — | — | 次要 |
| Flecks_Shiny | ≈0 | 宽 bbox 但极暗 | — | 非主源 |

**FuzzAlpha 新旧字段差异**（旧备份 → 再生）：burstCount 30→1；lifetime 6/6.01→6；shape cone radius 0.1→1；motion speed 5→0；sizeBase 1.12→2；render textureId `tex_glow`→`tex_u_default_particle`；gradient `#358dd4` a 0.1059 → 黑色 alpha ramp 0.4078→1→0.9438→0；colorLife RGB `[0,0,0]`、alpha ramp；startColor min 巨大负值 / max 白；render mode billboard→horizontal；mat=Default-Particle。

**受影响层与根因判断**：异常不是尺寸链（thingy sizeBase 校正方向正确），而是转换器在 emission / shape / motion / colorLife / 默认贴图回退上的映射偏差——api 材质 mainTexGuid 为零时回退 `tex_u_default_particle`（白/灰默认面片），NormalBlend 下整屏面片参与覆盖统计；旧版手工数据绑 `tex_glow` 软光斑。在转换器映射补齐前，再生数据不可用于运行时。

**回退动作**：

- 运行时 `effects/aoe_spear_sword_blue.vfx.json` 已恢复再生前备份（`.vfx/tmp/r23-spear-vfx-before.json`，字节一致）；thingy stale `sizeBase=3` 随回退保留，本轮未闭环。
- 转换器写出的 `4_aoe_spear_sword_blue.vfx.json` 前缀副本 `git checkout` 回 HEAD，未带入再生内容。
- 未改其他 preset 掩盖；未在 src 硬编码 0.5。

**待办**：先修转换器映射（默认贴图回退、emission burst/shape radius/motion speed/colorLife 与 api 的对应），再重跑 `--only=aoe_spear_sword_blue` 再生；再生后复测 thingy solo bbox 目标 **0.054×0.027 ±0.02**（8 步长采样窗不覆盖 delay 3.4/life 3 发射窗，需另取覆盖窗帧或历史有效帧口径）。

---

## 10. 补帧轮：`simple_flames` / `vortex` 方向判定（2026-11-27）

> 本轮补齐此前 §5 挂账的两条「缺 Unity 参考帧」。口径同 §1.1：8 帧 1024²、seed 1234、
> BG=(0.02,0.02,0.03) 容差 12、bbox 取 8 帧最大包络。只做取证与判定，**未改 `src/` /
> effects / unity-api 数值**。脚本 `run-unity-baseline.ps1` 新增两 preset，冷启动等待窗口
> 由 120s 放宽到 600s（Unity 启动器先返回、编辑器子进程仍在初始化）。

### 10.1 新增机位（来自 `effects/<slug>.vfx.json` 的 `doc.camera`）

| slug | prefab | cam46 pos | target | fov | 时长 s | 实例 |
| --- | --- | --- | --- | --- | ---: | ---: |
| `simple_flames` | `Simple_Flames` | 0.916, 0.5696, 2.9005 | 0, 0.02, 0 | 46 | 5.01 | 4 |
| `vortex` | `Vortex` | 16.507, 10.6402, 52.2723 | 0, 0.736, 0 | 46 | 10.11 | 23 |

### 10.2 cam46 同机位指标（Unity vs 我方新管线）

| 指标 | sf Unity | sf Ours | vx Unity | vx Ours |
| --- | ---: | ---: | ---: | ---: |
| meanLum | 0.1386 | 0.0495 | 0.0233 | 0.0353 |
| bright60 | 0.2170 | 0.0389 | 0.0054 | 0.0000 |
| cover | 0.3870 | 0.1231 | 0.0121 | 0.0032 |
| maskMean | 0.2817 | 0.1386 | 0.2602 | 0.0989 |
| peak | 0.9040 | 0.2283 | 0.8137 | 0.2892 |
| bboxW | 1.0000 | 0.4805 | 0.2695 | 0.2959 |
| bboxH | 0.9668 | 0.5947 | 0.1094 | 0.0557 |
| **L1（cam46）** | — | **2.2414** | — | **0.7921** |
| **L1（auto）** | — | **1.4138** | — | **2.2843** |

### 10.3 方向判定

- **`simple_flames`：偏暗、偏窄、峰值严重不足。** cover 0.123 vs 0.387（32%）、bboxW 0.481 vs 1.000（48%）、
  peak 0.228 vs 0.904（25%）。目视参考帧是黄绿烟羽 + 稀疏火星，我方是红色火焰片 + 明显网格接缝；
  故除幅度外还存在色链/贴图形态差异。此前「比 r27 与 legacy 变满」只对同侧历史成立，对 Unity 真值不成立。
  具体乘数未定位，不抬亮度、不改数据，登记到 HANDOFF §8 缺口 2 同类项。
- **`vortex`：宽度同档，高度与亮度/峰值不足。** cam46 bboxW 0.296 vs 0.270（10% 内），
  但 bboxH 0.056 vs 0.109（51%）、peak 0.289 vs 0.814（36%）、cover 0.0032 vs 0.0121（27%）。
  auto 机位参考为满幅亮涡旋（bboxW 1.000 / peak 0.806），我方仍为窄暗条，L1 2.2843。
  此前「满幅宽板消失」不再待判，现明确为幅度不足；meanLum 我方反高于 Unity 是背景底噪所致，
  不能用来判亮度方向。
- **限制**：两 preset 的 solo 未渲 Unity 参考帧，逐层归因仍不可做；本节只判全幅方向。

### 10.4 证据路径

- Unity 参考：`docs/unity-ref/simple_flames_{auto,cam46}/`、`docs/unity-ref/vortex_{auto,cam46}/`（各 8 PNG）
- 我方帧：`docs/unity-probe/regression-ours/simple_flames-full/`、`vortex-full/`（各 8 PNG）
- 指标：`docs/unity-probe/regression-baseline.json` → `presets.<slug>.unity/.ours/.deviation_*`
- 渲染台账：`docs/unity-probe/regression-unity-runs.json`（14 runs：10 skip + 4 新渲）
