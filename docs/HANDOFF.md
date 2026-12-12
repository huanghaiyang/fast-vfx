# FastVFX 复刻工程 · 交接文档
  `EXTRA_QUERY="legacyDetailColor=1"` 跑 legacy；再 `py -3 tools/qa-grid200-compare.py --unity docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset --ours <dir> --times docs/unity-ref/silver_shootingstar_solo_grid200/times.json --out <cmp>`。
- **复跑命令**（A/B）：`$env:TIMES="0.2,0.4,...,6"; $env:EXPECTED_OBJECTS="14"; $env:BASE_URL="http://127.0.0.1:5273/"; $env:SOLO_INDEX="12"; node docs/unity-probe/regression-capture.mjs silver_shootingstar tmp-r58/silver/product_idx12`；
> **【r100 当前指针 · 必读】** 承接 r99g：**颜色/峰值/掩膜均值已全等 Unity，残差是「各向异性尺度 1.13×/1.10× + 质心 (+24,+18)px」**（详见 `ROADMAP.md §8.r100`）。⚠️ **本条已被下方【r100d 当前指针】取代：⑤ 的 0.155/0.189 与 ⑧ 的第②步（用 `_MainAlphaChannel=0:0:0:0` 平坦化）均已作废，尺度/四角一律以 r100d 为准。**
> ① **口径事故（r99f 立）**：`VFXBatchRenderer` 带 `-vfxSoloIndex` 时会渲两次——solo 帧进 **`<out>/idxNN_<层名>/`**，另有一张全层合成图。r97 起被当"idx4 真值"的 `holy_trail_00.png` 实际是 **18 系统 / 49 粒子**合成图（`[CNT]` 探针铁证）。**已加固**：solo 时合成图改写 `<out>/_composite/`。
> ② **真·单层 A/B（t=0.3，bg=0，1024²，seed=1234）**：Unity `peak=0.1622 / maskMean=0.0750 / 峰值像素 (24,41,85)`；我方 `peak=0.1622 / maskMean=0.0749 / 峰值像素 (24,41,85)` ⇒ 颜色链路已对。
> ③ **残差新定性（r100，用 `.qa-p29\shape.py` 阈值扫描）**：thr 2→56 六档上 **B/A 恒定**（宽 1.12–1.14、高 1.09–1.10），H/W Unity 1.15–1.20 vs 我方 1.12–1.15 ⇒ **形状一致、纯各向异性尺度差**。r84/r95 的"Unity 外圈柔尾、我方缺失"判读**作废**（旧口径：合成图 + 非纯黑背景 + 未归一尺度）。已排除相机混差（用 Unity 确切机位重抓，读数逐字相同）。
> ④ **构造层差异（r100 新证）**：我方 `stretched_bb_particle_vert.glsl.ts` 零速时 `longAxis = normalize(normalMatrix×(0,0,-1))` ≈ 视空间 Z，`shortDir = cross(viewDir, longAxis)` **退化**进 helper 分支（短轴落视空间 −X）⇒ 法线沿视线、长度轴指向屏幕深处；Unity baked quad 法线 `(0.86,0.51,0)` 与视线夹角 ~107°（即 r99e「整颗背面」）⇒ 两侧 quad 构造**结构性不同**。这解释了为何改长度、改 `spriteSizeCal`、改 `aoZoom` 都不动形状。
> ⑤ **Unity 四角坐标系不可信**：`c0..c3` 的 z 在粒子后方 24.13–44.47（p0 z=10.64），按假定相机投影 `bw 0.155 / bh 0.189` 与画面 0.115/0.134 差 26%/29% ⇒ **尺寸可信、坐标系不可信**；当真值用必须同时 dump `renderer.transform`。
> ⑥ **工具缺口 42 已修（r100b）**：`?dbgUv=1`、`?dbgConst=1` 之前对 idx4 **静默无效**（诊断块整批在 `#ifdef UBERFX_CHANNEL` 内，而 `applyUberfx` 在 `uf.channel` 为空时提前 return ⇒ define 不进 program）。现已在 `uberfxMaterial.ts` 补注入、在 `tile_fragment.glsl.ts` 的 channel 门控外补兜底块；验证脚本 `.qa-p29/qa-mat.mjs`（dump 材质 defines）。**教训：GLSL 模板串注释里禁止写反引号**（本轮又踩了一次，Vite 直接挂）。
> ⑦ **抓帧必带 `?bg=0`**：默认背景 `(5,5,8)` 会把 `meanLum` 抬到 0.02，直接毁 A/B。
> ⑧ **下一步（判据已定，别跳步）**：① 给 Stretch 链补 `DEBUG_CONST`，量我方完整 quad 足迹；② Unity 用 `-vfxMatProp "_MainAlphaChannel=0:0:0:0"` 把 alpha 强制成 1（整片平坦），量 Unity 完整 quad 足迹；③ 比值仍 1.13/1.10 ⇒ 改 quad 几何构造（按 ④）；比值≈1.0 ⇒ 查 uv 域映射。**拿到足迹前不改默认、不采纳任何系数（§9.3）。**
> ⑨ **台账**：`pipeline-cutover.md §14.62` 的 `(1+uv0.z)` 段落已加撤回标记（`[VSTRM]` 证明 idx4 无 uv0.zw 供给 + 该读数来自合成图），与 §8.r99c 一致。
> ⑪ **r100b 新读数（我方）**：完整 quad 足迹（`?dbgConst=1`）= **0.3555 × 0.3789**（364×388 px，H/W 1.066，实心）；可见 alpha 只占 quad **26%/27%**，而 Unity 侧（按其 quad 0.155×0.189）占 **74%/71%** ⇒ 残差 = 「quad 大小」×「uv 域占比」，不是单一尺度。
> ⑫ **`?dbgUv=1` 实测我方 uv 各向异性**：可见区内 `vUv.x` 跨度 0.968 / `vUv.y` 跨度 0.863，每像素 uv 密度 **u/v = 1.37** ⇒ 先查 u、v 为什么按不同边长铺（`size3D` 的 u/v 来源），这是"我方更宽更方"的直接嫌疑。
> ⑬ **缺口 43（新）**：Unity 侧无法平坦化取 quad 足迹——`_MainAlphaChannel=0:0:0:0` 得 alpha=0 全黑；`[QUAD]` 的 `c0..c3` 是**相对粒子偏移**（不是世界角点），`[PXEDGE]` 又比同帧可见 bbox 小，自相矛盾。要拿 Unity 足迹必须扩 `QuadProbe` dump 世界矩阵 + 逐顶点世界坐标。
> ⑩ **P1-5/P1-7 真值口径已复核**：`silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset` 单层 `cover 0.00844 / bboxW 0.3288` 与旧账 `0.00834 / 0.32874` 吻合 ⇒ **历史真值取自正确单层，不是 r99f 那类事故，无需重取**。
> **【r100f 当前指针 · 必读（最新）】** HEAD=`fade5f6`。**缺口 45 机制已定案：主贴图遮罩被重复乘进颜色**（详见 `ROADMAP.md §8.r100f`）。
> ⓐ **缺口 47 已闭合**：`?dbgTexA` 用 define 或 uniform、只要注入点在 `uberfxMaterial.ts` 的 `applyUberfx()` 里就**永远不生效**——真正被绘制的是 `SpriteBatch.ts` 里 `new ShaderMaterial({...})` 新建的材质实例。**新诊断 uniform 一律加在 `SpriteBatch.ts` 的 `uStretchAnchor` 之后**（现有三处：`uStretchAnchor` / `uDbgTexA` / `uNoColorMask`）。
> ⓑ **遮罩铺开度**：`?stretchAnchor=0.663&dbgTexA=1` ⇒ 主体贴图 alpha 在 quad 上 `0.108×0.142`（quad 的 **52%/58%**），峰值 0.996，r=80 仍有值 ⇒ **遮罩比 Unity 可见区更宽**，问题不在遮罩尺寸、不在 uv 域。
> ⓒ **缺口 45 定案**：非通道分支 `diffuseColor *= texelColor` 把灰度遮罩**同时乘进 rgb 与 alpha** ⇒ 我方最终亮度 ∝ 遮罩²，Unity ∝ 遮罩¹（归一化后 Unity 最终曲线与我方**遮罩**曲线几乎重合）。判据：比值表 r=0…65 从 `0.180` 单调塌到 `0.018`。
> ⓓ **验证开关 `?noColorMask=1`（默认关）**：idx4 t=0.3 ⇒ `peak 0.1624`(U 0.1622) / `maskMean 0.0792`(0.0750) / `cover 0.0062`(0.0058) / bbox `0.082×0.107`(U 0.081×0.095)；`shape.py` B/A 从 `0.676/0.764` → **`0.919/1.032`**；**径向剖面 r=0…50 与 Unity 逐点差 ≤7%**（基线 r=50 只有 0.23×）。
> ⓔ **仍未翻默认**：着色语义改动需跨 preset A/B 不变差。下一步唯一主线：在 `embers` / `aoe_spear_sword_blue` / `silver idx12` 上跑同开关 A/B（这三处 ref 是旧目录格式、无 `byIndex`，先确认其时间与索引）⇒ 全部不变差才翻默认，并保留 `?legacyColorMask=1` 回退 + 重跑门禁。
> ⓔ′ **已采纳（`97eaef7`）**：`SpriteBatch.ts` 加 CPU 侧贴图判定（8×8 抽样：rgb 三通道差 ≤10、alpha 与亮度差 ≤12、存在 a>8）⇒ `uMaskNoColor=1`；着色器改为「alpha 永远乘 texel.a、rgb 只在非遮罩贴图时乘」。缺失该 uniform 的 `trail_frag` 路路取 0 ⇒ 自动保持旧行为。**零回归已验**：silver idx12 30/30 帧逐位相同；holy_trail idx17/idx18 逐位相同；回退 `?legacyColorMask=1` 在 idx4 逐位复现旧读数。新默认 idx4 = `0.0062 / 0.0792 / 0.1624 / 0.082×0.107`（Unity `0.0058 / 0.0750 / 0.1622 / 0.081×0.095`），B/A `0.919/1.032`。门禁：`vue-tsc` 0、`qa-trace` diffs 0、`vite build` ✓。残余：idx4 bbox **高度偏大 12.6%**；缺口 44（锚点默认）未动。
> ⓕ **纪律**：默认路径读数逐位不变（`cover 0.0074 / maskMean 0.0749 / peak 0.1622 / bbox 0.093×0.104`），`vue-tsc` exit 0。**新开关必须先证明"自己是活的"**（拿一个必然改变输出的参照，如 `?alphaPow=2`），否则会像缺口 47 那样白测一轮。
> **【r100i 当前指针 · 必读（最新）】**本轮无产品代码改动，但把几何链路彻底钉死了：
> ⓐ **新缺口 49（投影脚本 x 镜像）**：`.qa-p29\proj-quad.py` 算出的 Unity quad `x ∈ [515.6,730.0]` 是**错的**——Unity 真值内容在 `x 413..488`，整个在投影 quad 之外。x 取反后 `x ∈ [294.0,508.4]`、`y ∈ [338.2,587.3]`、中心 `(401.2,462.7)`。**真正的 Unity quad 屏幕位置 = x 294..508 / y 338..587**，想象时用这组。
> ⓑ **锚点已闭合到「尺寸+落位」**：`?stretchAnchor=0.663&dbgConst=1` 我方实心 quad `x 294..507 (w=214) / y 338..586 (h=249)`、质心 `(400.5,462.0)`；对 Unity 镜像后的 `214.4 / 249.1 / (401.2,462.7)` ⇒ **尺寸≤0.2%、落位≤1.2px**。
> ⓒ **残余差已定性为「沿长轴」**：`.qa-p29\axis.py`（新）拿实心 quad 做基准做长/短轴投影——Unity `长轴 0.364 / 短轴 0.554`，我方 `0.428 / 0.515` ⇒ **长轴 +17.5%、短轴 −7.0%**。bbox 的 +12.6% 高度差几乎全来自沿长轴伸出，不是整体偏大。下一步查长轴方向的 uv→alpha 剖面（近/远端哪一端收尾慢），别再调遮罩尺寸。
> ⓓ **新缺口 50（A/B 必须 `?bg=0`）**：同一帧缺省背景时 `cover 0.0085 / maskMean 0.0860 / peak 0.1829 / bbox 0.097×0.125`，带 `bg=0` 才复现 r100f 的 `0.0062/0.0792/0.1624/0.082×0.107`。Unity 批渲用 `-vfxBg 0,0,0`，**我方对照必须带 `?bg=0`**，否则读数 1.15–1.3× 虚高。
> ⓔ **现状**：`stretchAnchor` 默认仍 0（产品路径未动）；看板 25 ✅ / 3 待办；新建工具 `.qa-p29\axis.py`、`.qa-p29\proj-quad2.py`、`.qa-p29\bbox3.py`。
> **【r100h 当前指针 · 必读（最新）】** HEAD=`5cc45ca`/`704d1bb`（r100g）。本轮无代码改动，三条硬结论：
> Ⓒ **缺口 48（新）**：`silver idx12 Clair_Coaster_Offset` 是 `mode=Mesh` 布局层，`QuadProbe` 在 `t=0…2.0` 全部采样点都拿到 `particles=0 verts=0 boundsSize=(0,0,0)` ⇒ 可见内容**不由粒子 quad 产生**，现有探针结构性测不到。**P1-5/P1-7 冻结**，先补 Mesh/Trail 几何探针（缺口 48）再谈调参；日志 `.qa-p28\logs\qp-silver-count2.log`。
> Ⓣ **缺口 44 假设被否**：`Holy_Trail.prefab` 全量拉了 `m_LocalPosition`（`0` 为主，另有 `2.57/-1.01/4.04/-11.88/11.65`）与 18 个 ParticleSystem 的 `m_Position`（全 `{0,0,0}`）⇒ **quad 起点不等于发射器几何量**，`idx5/idx6` 的 `0` 只是恰合默认零。剩下唯一可试判据：`k = p0 − 出生位置`（速度积分位移），需在 Unity 侧改 `startSpeed`/`velocityOL` 做对照才能定性。
> Ⓤ **产品路径未动**：`stretchAnchor` 默认仍 0；idx4 新默认读数（r100f 采纳后）=`meanLum 0.0006 / cover 0.0062 / maskMean 0.0792 / peak 0.1624 / bbox 0.082×0.107`（Unity `0.0006/0.0058/0.0750/0.1622/0.081×0.095`）。
> **【r100d 当前指针 · 必读】** 承接 r100：残差已从"尺度"收敛到"贴图内容域"，**几何锚点已实证闭合**（详见 `ROADMAP.md §8.r100d`）。
> ⓐ **Unity quad 世界四角（权威）**：`[QUADW]` 的 `w0..w3` 按 fov46 / 方形 1024² / cam `9.0909,5.4545,32.8277`→target `0,0,4.04` 重投影 = `0.2094×0.2433`，**H/W 1.162**（`.qa-p29\proj-quad.py` 可复算）。**⑤ 里的 0.155/0.189 是算错，已作废。**
> ⓑ **锚点开关（默认关）**：`?stretchAnchor=<f>`（`stretched_bb_particle_vert.glsl.ts` 的 `uStretchAnchor` + `SpriteBatch.ts` 装配）。`0.663` 时我方完整 quad 足迹 = **0.2090×0.2432 / H/W 1.164**，对 Unity 四角差 0.2%/0.04% ⇒ 锚点这条闭合，**但 0.663 ≈ 2/3 的参数来源未解（缺口 44），暂不设默认**。
> ⓒ **着色不变**：同一 A/B 下 `peak 0.1622`、`maskMean 0.0751`（Unity 0.0750）不变 ⇒ 锚点只换落位不改 alpha。**注意 `qa-perframe` 的 `maskMean` 是 mask 内均值，缩放天然不变，不能判尺度**（纠正 ②"全等"的适用范围）。
> ⓓ **剩余唯一差（缺口 45）**：quad 矩形对齐后，可见内容仍小 —— 我方 `57×74px`（占 quad 26.6%/29.7%）vs Unity `83×97px`（38.7%/39.0%），线度 1.46×/1.31×，形态上我方细斜斑、Unity 圆斑（内容 H/W 1.30 vs 1.17）。两侧 quad/uv（`[UV0]` 与 `?dbgUv` 均 0…1）/图集同源都一致 ⇒ **只可能落在贴图内容域**（tile 内容、`mapTransform`、alpha 窗口），与拉伸几何无关。
> ⓔ **时间无关**：t=0.1/0.3/0.6 四角逐位相同（`[SIZEOL] enabled=False`，尺寸恒 8/20.34）⇒ 锚点不是时间或尺寸的函数，本系统只能得到一个比值，不能靠"换时刻验证比例"。
> ⓕ **下一步（唯一路径）**：解缺口 45 —— 先把我方 idx4 实际采到的 tile 内容 dump 出来（atlas cell 像素），与 Unity `mainTex` 64×64 逐像素/逐包络对比；再查 `mapTransform`/alpha 窗口是否把圆斑剪成了细斜条。**45 解掉之前不动 `applyUnityStretch`、不开 `stretchAnchor` 默认。**
> ⓖ **回归**：默认路径读数逐位不变（`cover 0.0074 / maskMean 0.0749 / peak 0.1622 / bbox 0.093×0.104`），`vue-tsc` exit 0。
> ⓗ **r100e 收敛（缺口 45）**：主体贴图本体是**纯径向高斯**（64×64 极坐标平均 `r=0:255/6:198/12:126/18:62/22:28/26:0.9/30:0`，内容直径应铺到 quad 约 **80%**），而实测只占 **26%–30%** ⇒ 差 2.7×，不是贴图小。径向剖面同口径：Unity `75/62/45/30/20/15/13` vs 我方 `71/49/29/21/15/None/None` ⇒ **同一峰值、更陡的尾部**（我方 48px 归零、Unity 到 60px），蓝占比两侧恒 0.57。
> ⓘ **工具缺口 46/47（新）**：`?dbgAlpha / ?dbgNoDissolve / ?erosionW / ?dbgNoAo / ?noAlphaOv` 的 define/uniform 全在 `applyUberfx()` 的 `if (!uf) return;` 之后 ⇒ 对无通道层（idx4）静默无效（实测八档逐位相同）；新加的 `?dbgTexA=1`（画主体 alpha）define 已注入 9 个材质但块不执行，原因未定位。
> ⓙ **下一步**：先让 `dbgTexA` 生效拿到"遮罩铺开度"；铺开度≈80% ⇒ 变窄在 alpha 之后（先解 46 才能单变量）；≈30% ⇒ 是 `vUv`/`mapTransform`/图集裁切。产品路径仍未改动，`stretchAnchor` 默认 0。
> **110 个存在同名桶压缩的 preset** 的 Custom1 注入结果发生变化（详见 §14.25.6）。在 r45 之后
> 重建的新基线中，这批 preset 的像素帧部分失效，需在新 Custom1 基线下重新逐层取证；不含同名桶
> 的 preset 配对结果不变、逐像素不变。另：旧侧表「正常产表 `is_effective()` 过滤」与
> `--verify` 全量口径不一致的隐患已消除（两者现同源、683/683 侧表 `idx` 连续从 0 起）。
>
> ⚠️ **r47 基线影响面警告（第三次全库级）**：相机手性转换同样改变**所有 Unity preset** 的
> 画面水平位置。继 r45（RNG）、r46（Custom1 配对）之后，tmp-r38~r46 的像素级基线帧在
> 「手性」口径上再次失效；`?legacyCameraHandedness=1` 已建立修复前精确对照（legacy 组
> `meanDiffPx 62846.8` 与 r46 基线逐位吻合）。后续逐层验收必须在
> **新 RNG + 新 Custom1 + 新手性三基线**下重新取证（详见 §14.26.6、缺口 30）。
> 不含非零 X 物体的 preset（如 `holy_trail`）位置已精确闭合。
>
> ⚠️ **r48 影响面警告（第四次全库级，性质不同）**：depth prepass 修复影响
> **所有启用 `SOFT_PARTICLES` 的 preset**（全库 8472 层 kw 开且 `f_SoftFadeFactor>0`），
> 凡场景含编辑器辅助对象者，软粒子中心 fade 都会被修正。与 r45（RNG）/ r46（Custom1 配对）/
> r47（相机手性）**性质不同**：前三次改的是 Unity 语义口径，r48 改的是
> **Web 渲染链自身 bug**（辅助几何污染深度），不改变 Unity 真值口径；但含 soft 层 preset
> 的 r47 及更早像素基线在该口径下同样失效，需在新基线下重新逐层取证（详见 §14.27.6）。

## 1. 项目定位与目标

- 一句话：FastVFX 是浏览器端特效播放器（Vue3 + Three.js + three.quarks），把 Unity 包 `Super Realistic ARPG FX Bundle` 的 **679 个粒子特效** 在 WebGL 里复刻出来。
- 目标不是"看起来像"，是 **Unity 语义正确**：Unity Prefab 上每个 ParticleSystem 模块的字段值、贴图、混合模式、对齐方式、生命周期曲线，都要在网页里同值同律地生效。
- 可见性验收标准：同一 preset、同一机位、同一帧号、同一 seed，Unity 出图与网页出图逐帧可比，指标（meanLum / cover / bboxW / bboxH / peak / maskMean）同档。
- 数据规模：`public/unity-presets/unity-api/` 679 条 manifest 映射、684 个 json（679 preset + manifest + 4 个 `__guid8` 同名冲突备份）；`public/unity-presets/customdata/` 683 个 CustomData 侧表（离线 YAML 解析，14472 个有效系统 / 22MB）；`public/unity-presets/meshes/` 171 个索引网格（310 个 bin / 48MB）；`public/unity-presets/textures/` 1882 个贴图文件；旧路径 `public/unity-presets/effects/` 818 个 `*.vfx.json` 仅留作对照。
- 像素真值覆盖：`docs/unity-ref` 11 套（8 套老 + r41 新增 `holy_trail` / `silver_shootingstar` / `rock_pulsing_wall` / `blood_cross_explosions`），其中 3 套另带逐层 solo 帧。
- 当前档位：9 个主 preset 无一敢称「已同构」——最接近的 `character_speed_buff_loop` 在 r40 补上 Custom1 后 meanLum 0.0755 vs Unity 0.0768（此前低 31%）、peak 0.958 vs 1.000，但 cover 0.396 vs 0.294 偏满；其余 8 个方向已对、幅度未闭合。`simple_flames` / `vortex` 的 Unity 参考帧已补齐（r30），判定均为偏暗 / 幅度不足，不再是「不可判」。逐条数字与账本见 §7，缺口见 §8。
- 交付形态：本地 dev server（端口 5275）可点选任意 preset 播放；右侧 `ParticleInspector` 面板可逐层看 Unity 属性与关键帧。

## 2. 硬约束（先读，违反等于白干）

1. **动效唯一真值来源 = `public/unity-presets/unity-api/*.json` 原始 dump + 内存级转换**（`src/core/unityDocFromApi.ts` 纯函数）。禁止运行时再读 `public/unity-presets/effects/*.vfx.json`；该路径只允许通过 URL 参数 `?legacyEffects=1` 做诊断对照。
   - 唯一例外（r40）：`public/unity-presets/customdata/<slug>.json` 是**离线解析同一份 prefab YAML** 得到的
     CustomData 侧表，用于补 dump 缺的 `customData` 块（缺口 15）。它不是新真值，是同一资产的另一条解析通路，
     已对 8 个有 Unity 真值的 preset 逐系统对账 **414/414 全等**（`pipeline-cutover.md` §14.19）。
     `unityLibrary.mergeCustomData` **只补缺**：dump 自带该字段时整份不掺侧表。
2. **不许手改任何真值数据**：`public/unity-presets/unity-api/*.json`、`public/unity-presets/effects/*.vfx.json`、meshes、textures 一律零字节改动。要改行为就改转换器/消费侧代码，不许改数据凑结果。
3. **每层参数必须字段级可追溯**：每个值要么来自 api dump，要么能写明从 api 派生的规则；`tools/qa-trace.mjs` 的「无出处」计数是硬门禁（当前 22，只允许 `motion.spread` ×11 + `brightness` ×11 这两类已知派生项）。
4. **贴图缺图禁止回退近似图**：缺图就报错、就卡住，不许用相似贴图顶替；`alphaUsage=2` 的灰度贴图按 Rec.709 在内存派生 alpha，不写盘，白名单 `GRAY_DERIVE_EXCLUDE`（当前只有 `GhostTrail_Clamped2`）。
   - 唯一例外（r41）：`Piloto Studio/PBR FX` / `PBR Simple` 材质的 albedo 本来就不在 `_MainTex`，而在 `texSlots._BaseColorMap`（327 个材质）。读它是**同一材质的真值槽**，不是「相似图顶替」；此前只读 `mainTex`/`tex` 导致整层被画成白色不透明面片（见 §14.20）。
5. **不许用亮度凑数**：不许抬 brightness / 曝光 / toneMapping / 加额外 additive 层去"靠近"参考图。达不到就明确写"卡在第 N 项"，写进 §8。
6. **不许拿"Unity 没导出"当结论**：api dump 缺字段就去 Unity 侧补探针（§6 有批渲命令），不许把未实现标成"数据不全"。
7. **跨进程像素验收必须显式带 `?seed=1234`**：QA 脚本已默认追加，但手拼 URL 时漏掉会得到十万级 diffPx 的假回退。唯一例外：确认可复现性时故意换第二个 seed 做对照。
8. **`docs/**/*.png`、`docs/**/*.log`、`docs/unity-ref/`、`docs/unity-probe/*/` 不入 git**：参考帧与对照条带是本地证据，勿 add。`docs/*.md`（含本文档）正常入库。

## 3. 架构与关键文件

### 3.1 核心源码

| 文件 | 路径 | 职责 | 关键行/入口 |
| --- | --- | --- | --- |
| unityLibrary.ts | `src/core/unityLibrary.ts` | 预设换源与去重加载：默认 fetch `unity-api/<slug>.json` 后走内存转换；`?legacyEffects=1` 才回旧 `effects/*.vfx.json`；内存文档缓存 + 进行中 Promise 去重；从 legacy vfx 只读合并相机机位；从离线 YAML 侧表只读补 `customData`（r40，`?legacyCustomData=1` 可关）。 | `fetchUnityEffect` 134；`docCache` 51；`inflight` 53；`resolveApiFile` 122-131；`mergeCustomData`；`apiRawToRuntimeDoc` 调用 162；`mergeLegacyCamera` 101-120；`LEGACY_EFFECTS` 36-39 |
| unityDocFromApi.ts | `src/core/unityDocFromApi.ts` | api raw → runtime doc 纯函数转换器：无写盘/无网络/无 Date/无 Math.random/无全局状态，同一输入两次调用深比较相等；内置约 90 轨的 MinMaxCurve/MinMaxGradient 描述符表。 | `apiRawToRuntimeDoc` 1020；轨道描述符表 180-251；size3D 785-789；startColor 799-806；bursts 区间 733-738；align/lengthScale 894-898；clip 965；alphaOverride/detail 槽 935-949；`render.hidden` + `mat.texSlot`/`_BaseColorMap` 兜底 r41 |
| quarksBridge.ts | `src/core/quarksBridge.ts` | three.quarks 系统构建桥：形状发射器、曲线/渐变生成器、对齐、trails、burst、材质混合与 Mesh 几何装配；按系统分流 RNG 流。 | `buildQuarksSystem` 757；`BurstCountGen` 65-87；`startColorGen` 231-251；`emitterOf` 392；`poseEmitter` 494；`alignEmitter` 590；trails 门控 867-892；behaviors 装配 938；Mesh 几何 1583-1602；`noDraw`（RenderMode.None 不入批次）r41；`horizontalDecal`（Local/World 无网格 Billboard→HorizontalBillBoard，`?legacyLocalDecal=1` 可 A/B）r42 |
| engine.ts | `src/core/engine.ts` | 渲染循环、相机/控制器、贴图空间与预热：WebGLRenderer/PerspectiveCamera 装配，rAF 主循环，preset raw gamma 色彩口径切换，批量贴图上传与着色器编译预热。 | `FXEngine` 64；renderer 111；camera 123；`setUnityPreset` 195-217；`warmupAsync` 902；`loop` 935；quarks 系统构建调用 778；`qsNoDraw` 跳过 `addSystem` r41 |
| particles.ts | `src/core/particles.ts` | 自研 WebGL 实例化渲染后端（旧路径/回退）：instanced 贴片与实体几何、自定义 ShaderMaterial 顶点属性；quarks 为当前主后端，本类仅在切回自研路径时使用。 | `ParticleSystem` 181；`meshBoundsMaxAxis` 173-179 |
| unityMeshes.ts | `src/core/unityMeshes.ts` | 包内 FBX 紧凑二进制网格解析：索引加载、buffer 解析归一化、原生包围盒尺度、薄轴坐标系置换修正。 | `loadMeshIndex` 30；`getMesh` 58；`parseMeshBuffer` 100；`meshNativeSpan` 165；`alignMeshAxis` 192 |
| curves.ts | `src/core/curves.ts` | 轨道/曲线求值工具：tracks 索引、live 轨取值、MinMaxCurve 采样、标量/布尔/数组/渐变求值。 | `trackMap` 19；`liveTrack` 32；`evalMinMax` 137；`scalarNum` 99；`scalarBool` 105；`evalGradient` 256 |
| textures.ts | `src/core/textures.ts` | 贴图缓存与灰度派生 alpha：贴图索引、预载解码、缓存复用；`alphaUsage=2`（`alphaSource=gray`）在内存按 Rec.709 亮度派生 A 通道，白名单跳过未审计贴图。 | `getTexture` 1034；`GRAY_DERIVE_EXCLUDE` 928；`indexMarksGray` 954-958；`deriveGrayAlpha` 964-980；`preloadImage` 987 |
| store.ts | `src/core/store.ts` | 全局响应式状态：文档/引擎注册、历史 undo/redo、贴图与模型资产台账、序列化与自动保存。 | `S` 13；`registerEngine` 48；`pushHistory` 73；`undo` 89；`redo` 96；`addTexture` 436；`serialize` 565 |
| types.ts | `src/core/types.ts` | 全部文档类型定义：发射/运动/自旋/渲染/轨道/Trails/贴图/模型资产等接口与枚举。 | `ParticleTrailsConfig` 291-310；`ParticleDoc` 312；`EffectDoc` 476；`ShapeKind` 31 |
| rng.ts | `src/core/rng.ts` | seed 化分流 RNG：mulberry32 确定性 PRNG、FNV-1a 字符串 hash、按系统 key 的独立流、全局 seed 安装/卸载。 | `installSeededRandom` 48；`setStream` 68；`resetStream` 75；`rnd` 81；`combinedSeed` 93；`mulberry32` 22；`hashString` 34 |
| ParticleInspector.vue | `src/components/ParticleInspector.vue` | 右侧 Unity 属性面板：按模块分组只读展示 api 真值与标注，关键帧表（burst 行、sizeOL 键、colorLife 色/alpha 键、rotOL 键）与分组轨道块。 | Unity 属性头 233；burst 行 406；sizeOL 键 493；colorLife 色键/alpha 键 538/548；rotOL 键 586；`TrackBlock` 分组 443/506/558/598/634 |

### 3.2 工具脚本

#### 在用脚本（离线建库 / 审计 / 性能基准可复跑）

| 脚本 | 用途（一句） | 现状 |
| --- | --- | --- |
| `tools/unity-yaml-dump.py` | 解析解包后包里的 prefab/.mat YAML 文本，扁平化为中性 `unity-dump.json`（GameObject/Transform/ParticleSystem/Renderer/材质贴图链/子发射接线）。 | 在用 |
| `tools/unity-dump-merge.mjs` | 合并 `unity-yaml-dump.py` 分片输出（`--of=N --shard=i`）为单个 `unity-dump.json`。 | 在用 |
| `tools/unity-library.mjs` | 由 dump 建编辑器内置特效库：manifest 清单、effects 工程文件、共享贴图去重拷贝与汇总报告。 | 在用 |
| `tools/unity-apply-api.mjs` | 用 ParticleSystem API 真值离线覆盖粒子参数（身份/位姿/模块开关/形状/尺寸/颜色/burst/轨道），支持 `--only=<slug>` 单预设复跑。 | 在用 |
| `tools/unity-materials.py` | 从包内抽 UberFXSG 材质参数（颜色渐变/混合/贴图平铺滚动/裁剪），输出 `materials.json`。 | 在用 |
| `tools/unity-prefab-mats.py` | 建立 prefab → 每个粒子系统 GameObject 所用材质 guid 的映射，输出 `prefab-mats.json`。 | 在用 |
| `tools/unity-mesh-names.mjs` | 按 prefab YAML 里 `ParticleSystemRenderer.m_Mesh` 的 guid 反查包内 FBX 真名，回填 `unity-api` 的 `render.mesh`/`render.meshGuid`。 | 在用 |
| `tools/unity-meshes.mjs` | 从包内提取 FBX 网格，转成前端可直接加载的紧凑二进制并写进 `public/unity-presets/meshes`。 | 在用 |
| `tools/unity-mesh-asset.py` | 解 Unity YAML Mesh 资产（`*.asset`）：`%TAG !u!` + 自定义 Loader、`m_Channels` 下标即 channel 号、`_typelessdata` interleaved 解码，产物与 FBX 通路同格式。无 Unity 时的兜底。 | 在用（r39） |
| `tools/merge-unity-mesh-export.py` | 把 `VFXRef/Assets/Editor/MeshExport.cs` 的产物按网格名合并进 `meshes/index.json`（含 `byGuid`），内置 `Quad` 由它合成。 | 在用（r39） |
| `tools/unity-customdata-yaml.py` | 离线解 prefab YAML 的 `CustomDataModule`，产出与 `DumpSystems` 同构的 `customData` 侧表 `public/unity-presets/customdata/<slug>.json`；`--verify` 对 8 个有 Unity 真值的 preset 逐系统对账（414/414）。 | 在用（r40） |
| `tools/unity-texture-meta.mjs` | 把 textures-index 里的 Unity 导入设置（sRGB/法线/wrap）写进各预设贴图条目元数据，不碰粒子与材质参数。 | 在用 |
| `tools/unity-visibility.py` | 抽取 prefab 的 `GameObject.m_IsActive` 与 `ParticleSystemRenderer.m_Enabled`，关闭态系统不参与渲染。 | 在用 |
| `tools/unity-sync-textures.py` | 把 Unity 包内贴图原始字节同步到前端库，解析 `alphaUsage`/`alphaSource`，FromGrayScale 按 Rec.709 口径对账。 | 在用 |
| `tools/unity-tracks-build.mjs` | 把 rich MinMaxCurve/MinMaxGradient 原始轨道（minCurve/maxCurve、gradient 双组键、moduleEnabled）翻译为 effects `tracks` 数组，是转换器轨道契约来源。 | 在用 |
| `tools/unity-tracks-verify.mjs` | tracks 落地核验：单预设逐系统打表，并核对 api 曲线/渐变轨在 effects tracks 中零缺失。 | 在用 |
| `tools/unity-tracks-stats.mjs` | 全库 tracks 落地统计：source/kind 分布、export-missing 分解、未配对 api 与 legacy 清单。 | 在用 |
| `tools/unity-curve-audit.mjs` | 全库曲线/渐变轨道量化只读审计（mode、双轨 keys 数、wrap、渐变完整键），不写 effects、不改 src。 | 在用 |
| `tools/unity-probe-targets.mjs` | 全库复杂度打分与真值齐全度复核：扫描 `unity-api/*.json` 统计指标并按权重选型，不改渲染数值。 | 在用 |
| `tools/audit-cutover-diff.mjs` | 字段级审计新管线（api raw dump → 内存转换器）与旧磁盘 `effects/*.vfx.json` 的切换差异。 | 在用 |
| `tools/purge-fake-params.mjs` | 清理 effects 中无 Unity api 出处的手工数（不做反向调好看回填），口径与 `qa-trace.mjs` 一致，幂等可复跑。 | 在用 |
| `tools/qa-trace.mjs` | 新口径字段级溯源审计：把 runtime doc 每个数值追到 api dump 具体路径，追不到标「无出处」，每轮复跑。 | 在用 |
| `tools/perf/cdp.mjs` | 轻量 CDP 连接层：起 headless Chrome、连 WebSocket，提供 `send`/`evalJs`，供其余 perf 脚本复用。 | 在用 |
| `tools/perf/measure.mjs` | 性能基准采集：CDP + Performance API，按 runs 多次载入 preset 并输出 JSON 指标。 | 在用 |
| `tools/perf/phase.mjs` | 分阶段耗时归因：复刻 `loadUnityPreset` 各阶段分别计时。 | 在用 |
| `tools/perf/preset-stats.mjs` | 离线统计 effects 规模（对象数/粒子数/唯一贴图/字节/网格引用/轨道关键帧），用于挑选大中小基准 preset。 | 在用 |
| `tools/perf/report.mjs` | 生成 before/after 对比表（中位数 + 原始值）并输出到控制台。 | 在用 |
| `tools/perf/reuse.mjs` | 同页二次载入同一 preset：统计新增网络请求与耗时，验证缓存复用。 | 在用 |
| `tools/perf/summarize.mjs` | 汇总 `measure.mjs` 产出的 JSON：5 次原始值 + 中位数，输出表格化文本。 | 在用 |
| `tools/perf/tex-dims.mjs` | 离线读取 preset 引用贴图的 PNG IHDR 尺寸与磁盘字节，列出最大 topN。 | 在用 |
| `tools/perf/trace.mjs` | CDP tracing 归因：载入 preset 采集 timeline trace，按事件类型汇总自耗时并列出 >16ms 长任务。 | 在用 |
| `tools/perf/measure-gray-derive.mjs` | 灰度派生 alpha（Rec.709）耗时与等价性测量：单张中位数、8 张并发 wall time，结果写 `perf/results`。 | 在用 |
| `tools/unity-ref/dump-all.ps1` | 调 Unity 编辑器按分片批量全量重导 `unity-api/*.json`（复用 `BatchRenderVFX.DumpSystems`）。 | 在用 |
| `tools/unity-ref/dump-all-curves.ps1` | 全量重导曲线/渐变完整轨道 schema 的 `unity-api/*.json`，走工程内 Editor 渲染脚本。 | 在用 |
| `tools/unity-ref/audit-api-curves.mjs` | 扫描 `unity-api/*.json`，逐系统逐曲线字段统计 mode/keys 数/wrap/渐变完整键并汇总覆盖率。 | 在用 |
| `tools/unity-ref/full-audit.mjs` | 全量审计：旧字段零漂移比对（排除 slug 冲突清单）+ 曲线/渐变 schema 覆盖率统计。 | 在用 |
| `tools/unity-ref/compare-api-drift.mjs` | 旧目录 vs 新目录 `unity-api/*.json` 零漂移递归比对：旧文件存在的键缺键或不一致即记漂移，新增键忽略。 | 在用 |
| `tools/unity-ref/check-legacy-canonical.mjs` | 核对 4 个冲突 slug 的备份侧旧值在新 rich 重导文件中零漂移。 | 在用 |
| `tools/unity-ref/deploy-legacy.mjs` | 收尾 5 个 legacy api 文件：冲突 prefab 的 canonical 侧重导为 plain `<slug>.json`，另一侧落地 `<slug>__<guid8>.json`。 | 在用 |
| `tools/unity-ref/slug-collisions.mjs` | 枚举 prefab slug 冲突（与 `BatchRenderVFX.Slug` 同规则）。 | 在用 |
| `tools/unity-ref/report-curve-table.mjs` | 生成单个 api json 的逐系统逐曲线字段 mode/keys 数 markdown 表。 | 在用 |

| `tools/qa-doc.mjs` | 运行时诊断：打印每个 quarks 批次的 uAlphaMap 实际绑定（uniform 是否存在 / value 是不是 Texture / 尺寸），排查贴图槽没绑上。 | 在用 |
| `tools/qa-square.mjs` | 方形画布抓帧：视口强制 size×size 后逐帧截图，与 Unity 方形参考同口径比像素/亮度；默认 1024²、seed 1234，第 8 个参数传层名子串做包含匹配（solo）。 | 在用 |
| `tools/qa-count.mjs` | 运行时诊断：逐系统统计实时粒子数与可见性，判断"发不出来"还是"发出来偏暗/偏稀"。 | 在用 |
| `tools/qa-mat.mjs` | 运行时诊断：打印 quarks 每批次真实渲染参数（defines / 混合 src-dst / uniform / 贴图 / 所属系统）。 | 在用 |
| `tools/qa-cam.mjs` | 运行时诊断：打印引擎相机实际姿态、target / fov，并把世界点投影成屏幕像素，排查取景偏差与截断。 | 在用 |
| `tools/qa-frames.mjs` | 单会话循环抓某 preset 多张关键帧（默认自动追加 ?seed=1234，--seed <n> 可覆盖）。 | 在用 |
| `tools/qa-seed-state.mjs` | 跨进程确定性验收：两独立 Chrome 逐帧比每系统数量/位置/速度/年龄/颜色哈希，要求 TOTAL system-frame diffs=0。 | 在用 |
| `tools/qa-seed-frames.mjs` | 跨进程确定性验收：两独立 Chrome 逐帧比亮度数组，要求 diffPx=0。 | 在用 |
| `tools/qa-lum.py` | 离线指标：按 Rec.709 统计 meanLum / bright60 等亮度口径（对照与回归脚本的指标来源）。 | 在用 |
| `tools/qa-bbox.py` | 离线指标：非背景掩膜的 bbox 占比、peak、掩膜内均值（对照与回归脚本的指标来源）。 | 在用 |
| `tools/qa-perframe.py` | 离线逐帧指标：按 qa-lum / qa-bbox 口径逐帧输出 meanLum / bright60 / cover / maskMean / peak / bbox。 | 在用 |
| `tools/cmp-sheet.py` | 像素对照拼图：把 Unity 参考帧目录与我方帧目录并排贴成一张对照条带，肉眼复核用。 | 在用 |
#### 历史一次性脚本（早期轮次探针/补丁/逆向，留档不复跑）

| 脚本 | 用途（一句） | 现状 |
| --- | --- | --- |
| `tools/fix-mesh-names.mjs` | 一次性清洗：去掉 mesh 值里 pkg pathname 第二行 `\n00` 混入与残留 `.fbx` 后缀。 | 历史一次性 |
| `tools/patch-alpha-ch.mjs` | 早期补丁：把 `c_MainAlphaChannel` 缺字段补进 effects `mat.alphaCh`（加法不覆盖手值）。 | 历史一次性 |
| `tools/patch-csbl-alpha.mjs` | 早期补丁：给色带 `colorOL.grad.a` 补 alpha 关键帧，修烟雾/Fuzz 低透明度层变实心块。 | 历史一次性 |
| `tools/patch-csbl-bright.mjs` | 早期补丁：逐层亮度配平，压暗默认粒子白斑层、提亮网格丝带层。 | 历史一次性 |
| `tools/patch-csbl-color.mjs` | 早期补丁：改为 startColor 染色 + colorOL alpha，纠正 ramp 误染火焰橙。 | 历史一次性 |
| `tools/patch-csbl-mat.mjs` | 早期补丁：HDR ramp 峰值归一 + 混合模式回填，修裸渲染整层烧白。 | 历史一次性 |
| `tools/patch-from-inspect.mjs` | 早期补丁：把编辑器读到的真实模块开关写回特效 JSON，补 emission/colorOL 等 `enabled` 残留。 | 历史一次性 |
| `tools/patch-mesh-scale.mjs` | 早期补丁：把 api `renderer.lengthScale` 写回 effects `render.meshScale`；现由 `meshBounds + lengthScale` 驱动。 | 历史一次性 |
| `tools/keyframe-sheet.py` | 早期 PIL 脚本：把一串关键帧 PNG 拼成对照条带。 | 历史一次性 |
| `tools/proj-probe.py` | 早期固定机位的轮廓/亮度像素探针。 | 历史一次性 |
| `tools/tmp-tex.py` | 早期批量读取贴图并打印通道信息的临时脚本。 | 历史一次性 |
| `tools/qa-ab.mjs` | 早期 A/B：同文档先 preset(raw gamma) 后编辑口径各渲 8 帧比对。 | 历史一次性 |
| `tools/qa-aov.mjs` | 早期诊断：打印每个 quarks 批次 `uAlphaMap` 实际绑定（uniform/Texture/尺寸）。 | 历史一次性 |
| `tools/qa-batch.mjs` | 早期诊断：检查 quarks 批渲染器每个 batch 的材质/贴图/define。 | 历史一次性 |
| `tools/qa-batchvis.mjs` | 早期诊断：逐个 quarks batch 单独可见并截图，判断某批次是否画出东西。 | 历史一次性 |
| `tools/qa-box.mjs` | 早期诊断：载入预设后打印各系统粒子数与坐标包围盒。 | 历史一次性 |
| `tools/qa-calib.mjs` | 早期标定：FastVFX 侧渲 1×1 纯白 quad 方形画布截图。 | 历史一次性 |
| `tools/qa-capture-r8.mjs` | 第八轮采集：seed=1234、1024²、doc.camera 机位，全幅 8 帧 + 6 层 solo 各 8 帧。 | 历史一次性 |
| `tools/qa-capture-r9.mjs` | 第九轮采集：在 r8 基础上采样前停 rAF，避免实时步进污染 seek 帧。 | 历史一次性 |
| `tools/qa-capture.mjs` | 早期无头 Chrome + CDP 验收：跑 PNG 序列/WebM 成片确认产出文件。 | 历史一次性 |
| `tools/qa-clusters.py` | 早期连通域分析：统计掩膜内亮斑个数、平均/最大面积、单帧铺幅。 | 历史一次性 |
| `tools/qa-console-probe.mjs` | 早期控制台异常探针：载入固定 preset 收集运行时报错。 | 历史一次性 |
| `tools/qa-core-pixels.py` | 早期探针：取 solo 最亮像素及 3×3 邻域 RGB，逐帧算 Unity/我方通道比值。 | 历史一次性 |
| `tools/qa-diff-inspect.py` | 早期诊断：定位 seed 偶发差帧的差异像素数/最大 delta/空间包络/是否贴边。 | 历史一次性 |
| `tools/qa-eval.mjs` | 早期调试工具：无头 Chrome 里执行任意表达式。 | 历史一次性 |
| `tools/qa-evidence-ab.mjs` | 早期证据 A/B：同会话同机位先抓 AFTER，再运行时摘除新 behavior 作 BEFORE 近似逐帧比亮度。 | 历史一次性 |
| `tools/qa-evidence-dump.mjs` | 早期证据转储：模块开关 + 相关真值轨数值，不改 effects 文件。 | 历史一次性 |
| `tools/qa-evidence.mjs` | 早期验收采集：5275 载入指定 preset（seed=1234），全幅 + 四层 solo 各 8 帧。 | 历史一次性 |
| `tools/qa-flare-layout.py` | 早期 flare 亮像素布局分析：核心 blob vs 十字划痕。 | 历史一次性 |
| `tools/qa-idem-inspect.mjs` | 早期状态快照比对：同进程同 t 两次 `renderFrame` 前后内部状态（计数/alive/轨迹长/位置哈希/行为时钟）。 | 历史一次性 |
| `tools/qa-layer-ab.mjs` | 早期逐层 A/B 回归：同会话先 AFTER 再摘 behavior 作 BEFORE，逐层算 peak/bbox/meanLum/brightFrac。 | 历史一次性 |
| `tools/qa-mat2.mjs` | 早期诊断：打印批次材质 defines 与关键 uniform 实际值。 | 历史一次性 |
| `tools/qa-panel-r11.mjs` | R11 面板验收：浏览器内按契约构临时 tracks fixture，逐层展开统计轨道表/缺失红字/关闭灰显/异常并截图。 | 历史一次性 |
| `tools/qa-panel-r12.mjs` | R12 面板验收：同 R11 口径的轨道表与异常统计截图。 | 历史一次性 |
| `tools/qa-panel.mjs` | 早期面板探针：逐一切换 11 层收集渲染异常/api 标注数/关闭徽标数并截图。 | 历史一次性 |
| `tools/qa-peak-pixels.py` | 早期探针：采样参考帧 vs 我方帧最亮像素 RGB/亮度。 | 历史一次性 |
| `tools/qa-probe-compare.mjs` | 早期比对：r10 前后两份逐系统属性 JSON 差异。 | 历史一次性 |
| `tools/qa-probe-r10.mjs` | 第十轮 A 线探针：三层运行时色链/尺寸链/贴图通道均值/mesh 几何包围盒。 | 历史一次性 |
| `tools/qa-probe-r12.mjs` | 第十二轮 C 线探针：两层逐粒子位置/尺寸/色/龄期/速度 + 屏幕投影与两两重叠。 | 历史一次性 |
| `tools/qa-probe.mjs` | 早期探针：打印某系统在 quarks 里的材质 define/uniform。 | 历史一次性 |
| `tools/qa-probe2.mjs` | 早期运行时探针：逐系统在 t=0.2/0.5/0.9 采样 currentColor/currentSize/startColor/startSize/behaviors。 | 历史一次性 |
| `tools/qa-r11-states.mjs` | 早期三态验证：export-missing 红字/off 灰显/legacy 回退，TwoCurves/TwoGradients 双轨并排。 | 历史一次性 |
| `tools/qa-render-idempotent.mjs` | 早期幂等复现：同进程同 t 连续 N 次 `renderFrame`，读回画布哈希 + 存 PNG 比对 diffPx。 | 历史一次性 |
| `tools/qa-runtime-scan.mjs` | 早期扫描：manifest 实际加载 effects 的模块开关与真值轨非空情况，列候选清单。 | 历史一次性 |
| `tools/qa-sameframe.mjs` | 早期同帧双抓：区分同进程重绘/截图不确定与跨进程 GPU 微差。 | 历史一次性 |
| `tools/qa-seed.mjs` | 早期 seed 可复现验收：同 seed 逐像素一致、异 seed 明显不同、不传 seed 仍随机。 | 历史一次性 |
| `tools/qa-shot.mjs` | 早期无头 Chrome 截图：先执行一段 JS 再截整页长图。 | 历史一次性 |
| `tools/qa-smoke.mjs` | 早期冒烟测试：逐个载入全部预设检查关键字段/粒子存活/无运行时报错。 | 历史一次性 |
| `tools/qa-solo.mjs` | 早期逐系统单独渲染一张，定位某系统画出画面里的哪个形状。 | 历史一次性 |
| `tools/qa-strip-r15.py` | 第十五轮对照条带：上排 Unity cam46 参考、下排我方抓帧，8 帧并排。 | 历史一次性 |
| `tools/qa-strip-r16.py` | 第十六轮对照条带：位置链修复后 ours16 抓帧，8 帧并排。 | 历史一次性 |
| `tools/qa-strip-r8.py` | 第八轮对照条带：上排 Unity cam46 参考、下排 1024² 抓帧，8 帧并排。 | 历史一次性 |
| `tools/qa-strip-r9.py` | 第九轮对照条带：上排 Unity 参考、下排 R9 1024² 抓帧，8 帧并排。 | 历史一次性 |
| `tools/qa-tex-flare.py` | 早期贴图深挖：flare 贴图位深/模式、全图与中心 32×32 的 max/mean/高分位覆盖、亮核定位。 | 历史一次性 |
| `tools/qa-tex-inspect.py` | 早期贴图通道检查：模式、各 band 均值/中心像素/峰值/覆盖率。 | 历史一次性 |
| `tools/qa-trace-legacy.mjs` | 旧口径溯源审计：把 effects 每个数值追到旧版 api JSON 路径（已被 `qa-trace.mjs` 取代）。 | 历史一次性 |
| `tools/sg-dump.mjs` | 早期逆向：解析 UberFXSG.shadergraph，把 Disolve 相关节点及上下游连起来。 | 历史一次性 |
| `tools/sg-node-full.mjs` | 早期逆向：完整打印 ShaderGraph 某节点对象字段（不裁剪）。 | 历史一次性 |
| `tools/sg-nodes.mjs` | 早期逆向：按类型/名字打印 ShaderGraph 节点字段（Remap/Smoothstep/Multiply 常量与槽位）。 | 历史一次性 |
| `tools/sg-slots.mjs` | 早期逆向：解析节点槽位默认值并配合边还原 Remap/Smoothstep 公式常量。 | 历史一次性 |
| `tools/sg-trace.mjs` | 早期逆向：逐段解析拼合的 ShaderGraph JSON，从 `_Disolve_Fade_Range` 顺流打印整条抠形计算链。 | 历史一次性 |
| `tools/unity-alpha-override.py` | 早期扫描：查 `.mat` 里 `_AlphaOverride` 贴图槽与 `_AlphaOverrideChannel`。 | 历史一次性 |
| `tools/unity-attach-mats.mjs` | 早期建库：把 Unity 材质参数挂到特效对象 JSON 并把颜色渐变烘焙进 gradient。 | 历史一次性 |
| `tools/unity-bake-color.mjs` | 早期烘焙：按 `final(t)=startColor×colorOverLifetime` 重算生命期颜色渐变。 | 历史一次性 |
| `tools/unity-builtin-probe.mjs` | 早期盘点：全量统计 unity-api 预设里的 Unity 内置贴图引用。 | 历史一次性 |
| `tools/unity-convert.mjs` | 旧版 dump → FastVFX 工程转换器（被离线 `unity-apply-api.mjs` + 内存转换器取代）。 | 历史一次性 |
| `tools/unity-dump.py` | 旧版 UnityPy 二进制序列化 dump（被 YAML 解析的 `unity-yaml-dump.py` 取代）。 | 历史一次性 |
| `tools/unity-probe-layers-api.mjs` | 早期按 GameObject 名聚合 api 真值，输出实例发射窗口字段。 | 历史一次性 |
| `tools/unity-probe-layers.mjs` | 早期按系统名聚合复杂度，输出 solo 优先层 Top N。 | 历史一次性 |
| `tools/unity-probe-metrics.mjs` | 早期汇总我方抓帧指标（qa-lum + qa-bbox）写入 metrics.json。 | 历史一次性 |
| `tools/unity-probe-ours16-metrics.mjs` | 第十六轮位置链修复后我方 8 帧指标汇总。 | 历史一次性 |
| `tools/unity-probe-ours5-metrics.mjs` | 第十五轮我方对齐时间基重抓后的 8 帧指标汇总。 | 历史一次性 |
| `tools/unity-probe-unity-metrics.mjs` | 第十五轮 Unity 参考帧指标汇总。 | 历史一次性 |
| `tools/unity-startcolor.py` | 早期补漏：dump 漏掉的 `ParticleSystem.main.startColor` 主模块颜色。 | 历史一次性 |
| `tools/unity-sync-masks.py` | 早期 mask 生成（已废弃）：现只对 alpha-override.json 真正当 `_AlphaOverride` 的贴图生成 mask。 | 历史一次性 |
| `tools/unity-sync-textures.mjs` | 早期贴图同步（已废弃）：现直接拷贝包内原始字节，见 `unity-sync-textures.py`。 | 历史一次性 |
| `tools/unity-tracks.mjs` | 早期轨道补全：把 AnimationCurve 完整键与 Gradient 双组键补进 dump（契约后移入 `unity-tracks-build.mjs`）。 | 历史一次性 |
| `tools/unity-tracks-coverage-table.mjs` | 早期字段覆盖表：每 track 描述符 × api 存在数 × 示例 preset 数 × effects 落地数。 | 历史一次性 |
| `tools/unity-tracks-dump-table.mjs` | 早期单 preset 逐系统逐 track 打 markdown 表。 | 历史一次性 |
| `tools/unity-tracks-layers.mjs` | 早期示例 preset 逐层 tracks 条数与 source/kind 分布汇总。 | 历史一次性 |
| `tools/unity-tracks-report-assemble.mjs` | 早期把模板与覆盖表拼成 tracks 报告。 | 历史一次性 |
| `tools/unity-tracks-report-table.mjs` | 早期按 coverage.json 生成 tracks 统计表。 | 历史一次性 |
| `tools/perf/debug-load.mjs` | 早期载入调试：CDP 起 Chrome 观察指定 preset 载入过程。 | 历史一次性 |
| `tools/perf/debug2.mjs` | 早期载入调试的第二段临时脚本。 | 历史一次性 |
| `tools/perf/reconcile-gray.py` | 早期离线对账：index `alphaSource=gray` vs pkg meta `alphaUsage=2`，烘焙 A vs Rec.709 重算 A（验收后可删）。 | 历史一次性 |
| `tools/unity-ref/ab-postfx-compare.py` | 早期后处理 A/B：postfx=0/1 两组 solo 帧逐帧统计峰值/亮度/高亮占比。 | 历史一次性 |
| `tools/unity-ref/ab-postfx-render.ps1` | 早期后处理 A/B 渲染：同 solo 系统分别 `-postfx 0/1` 渲 8 帧再对比；编辑器占用时阻塞退出。 | 历史一次性 |
| `tools/unity-ref/grab-burst.ps1` | 早期调 Unity 编辑器抓取 burst 参考帧到 `D:\unity-editor\pkg`。 | 历史一次性 |
| `tools/unity-ref/postfx-scan-peaks.py` | 早期扫描 Unity 参考帧：峰值 RGB/纯白高亮占比/bright>60 占比。 | 历史一次性 |
| `tools/unity-ref/snapshot-overlap.mjs` | 早期复核：屏幕空间精灵两两覆盖圆重叠、alpha 叠加、近白核心占比。 | 历史一次性 |

## 4. 数据管线（文字版）

- 离线解包：`.unitypackage` 按 tar.gz 解开为 `.vfx/pkg` 下按 guid 命名的目录（包内 `asset`/`pathname`，3018 个 guid 目录）。
- YAML 扁平化：`tools/unity-yaml-dump.py` 解析 prefab/.mat YAML 文本，`tools/unity-dump-merge.mjs` 合并分片，得到中性 `unity-dump.json`。
- 建库落盘：`tools/unity-library.mjs` 经旧 `tools/unity-convert.mjs` 产出 `public/unity-presets` 清单与贴图；当前真值层由 Unity 侧 `BatchRenderVFX.DumpSystems` 重导到 `public/unity-presets/unity-api/` 下的各 slug json。
- api raw 结构：每个系统含 `modules`（模块开关）、`shape`、`startColor/colorOL/sizeOL/rotOL/velocityOL/forceOL/limitVelocityOL/noise/trails/textureSheetAnimation` 等曲线与渐变轨、`bursts` 区间、`mats` 材质槽、`render.meshBounds` 原生包围盒；全库 679 条 manifest，684 个 json = 679 + `manifest.json` + 4 个带 `__guid8` 后缀的冲突文件。
- 运行时内存转换：`src/core/unityDocFromApi.ts` 的 `apiRawToRuntimeDoc` 纯函数把 api raw 转成 runtime doc（无写盘/无网络/无 Date/无 Math.random/无全局状态，同输入两次深比较相等），不读 `effects/*.vfx.json` 作输入或兜底。
- quarks 后端：`src/core/quarksBridge.ts` 的 `buildQuarksSystem` 消费 runtime doc，装配形状发射器、曲线/渐变生成器、对齐、trails、burst 与材质。
- 贴图链路：`tools/unity-sync-textures.py` 同步包内贴图原始字节；`alphaUsage=2`（index `alphaSource=gray`）在运行时内存按 Rec.709（`A=round(0.2126R+0.7152G+0.0722B)`，RGB 不动）派生 alpha，白名单 `GRAY_DERIVE_EXCLUDE` 跳过 `GhostTrail_Clamped2`；命中 34、实际派生 33。
- 网格链路：`tools/unity-mesh-names.mjs` 回填 mesh 名；`tools/patch-mesh-scale.mjs` 为历史一次性；现由 `render.meshBounds` + `render.lengthScale` 驱动实例几何缩放与拉伸（`transformedMesh`/`meshBoundsMaxAxis`）。
- 遗留对照：`public/unity-presets/effects/` 下的 `.vfx.json` 已不在运行时链路里，只作 `?legacyEffects=1` 同帧像素对照诊断，默认路径不触碰 `effects/`。

## 5. 已实现语义清单

| 语义 | Unity 出处（字段/模块名） | 代码位置(file:line) | 状态 |
| --- | --- | --- | --- |
| Shape 枚举：cone / hemisphere / circle / ring(Donut) / singleSidedEdge / rectangle / box / sphere | ShapeModule.shape | `src/core/quarksBridge.ts:419-453` | 已实现 |
| Shape position（出生位置平移） | ShapeModule.position（`shapePosition`） | `src/core/quarksBridge.ts:496,508,512` | 已实现 |
| Shape rotation（欧拉角，度 → 弧度） | ShapeModule.rotation（`shapeRotation`） | `src/core/quarksBridge.ts:497,501-507` | 已实现 |
| Shape scale（椭球/扁平盘缩放，Box/Rect 为完整尺寸） | ShapeModule.scale（`shapeScale`） | `src/core/quarksBridge.ts:411,462-487` | 已实现 |
| Shape arc（方位角扇区，度 0..360） | ShapeModule.arc / spread | `src/core/quarksBridge.ts:409-410` | 已实现 |
| Shape thickness（radiusThickness：1 填体积 / 0 仅表面） | ShapeModule.radiusThickness | `src/core/quarksBridge.ts:406-407,373-374` | 已实现 |
| Size 四 mode：Constant / Curve / TwoCurves / TwoConstants | MainModule.size.mode（sizeX/min/max） | `src/core/quarksBridge.ts:916-936`；`src/core/unityDocFromApi.ts:780-784` | 已实现 |
| Size over Lifetime（keys × mult 生命期尺寸曲线） | SizeModule.sizeOL（keys/mult） | `src/core/quarksBridge.ts:950-960` | 已实现 |
| Size 3D（sizeY/sizeZ 独立轴 + 网格轴置换） | MainModule.size3D / sizeY / sizeZ | `src/core/quarksBridge.ts:925-936`；`src/core/unityDocFromApi.ts:785-789` | 已实现 |
| startColor 四 mode：Color / Gradient / TwoColors / TwoGradients / RandomColor | MainModule.startColor（MinMaxGradient.mode） | `src/core/quarksBridge.ts:231-251`；`src/core/unityDocFromApi.ts:799-806` | 已实现 |
| Color over Life 渐变（色键 + alpha 键双轨） | ColorModule.colorOverLifetime（`colorLife.c` / `colorLife.a`） | `src/core/quarksBridge.ts:941-943,253-297`；`src/core/unityDocFromApi.ts:817-825` | 已实现 |
| HDR 三色带 ramp（White/Mid/Last 峰值提亮） | Material `c_WhiteColor`/`c_MidColor`/`c_LastColor`，`userRamp` | `src/core/unityDocFromApi.ts:963`；`src/core/quarksBridge.ts:287-293` | 部分 |
| 材质 RGB 细节链（`_DetailMultiplyChannel`/`_DetailAdditiveChannel`，与 `_DetailNoise` 同源） | Material `c_DetailMultiplyChannel`/`c_DetailAdditiveChannel`，HLSL L914-953 | `src/core/unityDocFromApi.ts`（`mat.detailMul/detailAdd`）；`src/vendor/quarks/three/uberfxMaterial.ts`（`UBERFX_DETAIL`）；`shaders/chunks/tile_fragment.glsl.ts` | 已实现（r58；`_USERAMP` 材质不启用） |
| **Uber Cubemap** 颜色/alpha 槽（shader=`Piloto Studio/Uber Cubemap` 的材质） | Material `texSlots._Cubemap`（颜色） / `texSlots._AlphaOverride`（alpha，绕过 keyword 门控） | `src/core/unityDocFromApi.ts`（isUberCubemap + cubemapSlot + useAlphaOv 恒 True） | 已实现（r59；65 材质 / 38 preset；silver idx6 solo 30/30 改善、cyanPx 30 帧 1,714,632→18；`?legacyCubemap=1` 回退） |
| **`_USERAMP` 三色带**（Last/Mid/White + 两个中点 + 去饱和） | Shader keyword `_USERAMP`（142 材质 / 1302 系统）；色带 `c_LastColor`/`c_MidColor`/`c_WhiteColor`；中点/去饱和来自 `.mat` YAML → `ramp-mid.json` 侧表 | `tools/unity-materials.py`（侧表生成）→ `src/core/unityLibrary.ts`（`mergeRampMid`）→ `unityDocFromApi.ts`（rampOn/rampLast/rampMid/rampWhite/rampMidPos/rampMidPos1/desat）→ `quarksBridge.ts` → `uberfxMaterial.ts`（`UBERFX_RAMP`）→ `tile_fragment.glsl.ts` | 已实现（r60；holy 2/2 变化时刻改善、mini 5/8 改善 0 变差；`?legacyUserRamp=1` 回退） |
| startRotation（导出弧度→角度，运行时角度→弧度） | MainModule.startRotation.min / max | `src/core/unityDocFromApi.ts:792-795`；`src/core/quarksBridge.ts:1523-1526` | 已实现 |
| Rotation over Lifetime（rad/s 三轴轨迹，×dt 积分） | RotationModule.rotationOL.x / y / z | `src/core/quarksBridge.ts:967-977,1185-1215` | 部分 |
| VelocityOL 三轴 x / y / z | VelocityModule.velocityOL.x / y / z | `src/core/quarksBridge.ts:1006-1008,1034-1036` | 已实现 |
| VelocityOL radial（沿位置径向向外） | VelocityModule.velocityOL.radial | `src/core/quarksBridge.ts:1009,1037-1045` | 已实现 |
| VelocityOL orbitalX / orbitalY / orbitalZ + speedModifier | VelocityModule.velocityOL.orbitalX/Y/Z、speedModifier | `src/core/quarksBridge.ts:1010-1013,1047-1055` | 部分 |
| ForceOL 三轴 + space / randomized 随机方向 | ForceModule.forceOL.x/y/z、space、randomized | `src/core/quarksBridge.ts:1074-1122` | 部分 |
| LimitVelocityOL 总限速 / 逐轴 limitX/Y/Z + separateAxes | LimitVelocityModule.limitVelocityOL.limit(.x/.y/.z)、separateAxes | `src/core/quarksBridge.ts:1129-1155` | 已实现 |
| LimitVelocityOL dampen（限速区内朝限速平滑衰减） | LimitVelocityModule.limitVelocityOL.dampen | `src/core/quarksBridge.ts:1135-1136,1162-1165` | 已实现 |
| LimitVelocityOL drag × particleSize / particleVelocity | LimitVelocityModule.drag、multiplyDragByParticleSize/Velocity | `src/core/quarksBridge.ts:1134,1138-1139,1166-1170` | 已实现 |
| BySpeed speedRange（Size / Color / Rotation BySpeed 归一化区间） | sizeBySpeed / colorBySpeed / rotationBySpeed.range | `src/core/quarksBridge.ts:1275-1281` | 已实现 |
| Noise strength / frequency / scrollSpeed / damping / octave 系 | NoiseModule.noise.strength/frequency/scrollSpeed/damping/octaveCount/octaveMultiplier/octaveScale | `src/core/quarksBridge.ts:1235-1248,1249-1267` | 部分 |
| TextureSheetAnimation 帧推进（frameOverTime/startFrame/cols/rows/cycleCount/rowMode/rowIndex/fps/speedRange） | TextureSheetAnimation.frameOverTime/startFrame/numTilesX/numTilesY/cycleCount/rowMode/rowIndex/fps/speedRange | `src/core/quarksBridge.ts:1436-1483` | 已实现 |
| Trails 配置块（enabled/mode/ratio/ribbonCount/textureMode/worldSpace/inheritParticleColor/minVertexDistance/textureScale 等） | TrailsModule.trails | `src/core/types.ts:291-310`；`src/core/quarksBridge.ts:867-885,1567-1581` | 部分 |
| Trails 4 轨：lifetime / widthOverTrail / colorOverTrail / colorOverLifetime | TrailsModule.trails.lifetime/widthOverTrail/colorOverTrail/colorOverLifetime | `src/core/quarksBridge.ts`（trailsGate 段烘焙 LUT）；`src/vendor/quarks/three/BaseTrailBatch.ts`（逐点求值） | 部分（r37：lifetime + widthOverTrail + colorOverTrail 已接；colorOverLifetime 未接 —— r41 查明**像素判据缺失**：静态批渲里拖尾层 `startSpeed=0`、solo 8/8 帧全空，见 §14.20） |
| Trails 逐点宽度/颜色倍率（沿长度 t=0 头部→t=1 尾部） | TrailsModule.widthOverTrail（倍率，实测 0.14–8）/ colorOverTrail（RGBA 渐变） | `src/core/quarksBridge.ts`（33 点 LUT → `material.userData.trailShape`）；`BaseTrailBatch.update` | 已实现（r37，256/275 系统；逐尾随机模式 19 个未接，见缺口 12） |
| Render Mode = None（渲染器不绘粒子本体） | ParticleSystemRenderer.renderMode（=5）；API `renderMode` → dump `render.mode` | `src/core/unityDocFromApi.ts`（`render.hidden = mode===5`）；`src/core/quarksBridge.ts`（`noDraw`）；`src/core/engine.ts`（`qsNoDraw` 跳过 `addSystem`） | 已实现（r41；626 层，其中 170 层真发粒子，此前全被画成贴片） |
| PBR FX 系材质 albedo 槽（`_BaseColorMap`） | Material.texSlots._BaseColorMap（`Piloto Studio/PBR FX` 323 + `PBR Simple` 4） | `src/core/unityDocFromApi.ts`（`mainSlot` 兜底 + `mat.texSlot` 留痕） | 已实现（r41；327 层 / 65 preset；`_Emission`/`_Normal`/`_Occlusion` 光照链仍未消费） |
| Trails sizeAffectsWidth / inheritParticleColor（宽度基数、颜色基数开关） | TrailsModule.sizeAffectsWidth / inheritParticleColor | 同上 | 已实现（r37；45 层 width 基数取 1、68 层基色取白） |
| Burst 区间 countMin/countMax + mode constant / cycles / interval | EmissionModule.bursts[].count.min/max、mode、cycles | `src/core/unityDocFromApi.ts:733-738`；`src/core/quarksBridge.ts:1369-1400` | 已实现 |
| Burst deterministic（seed 流随机槽，生命期内固定不随帧重取） | BurstCountGen / 分流 `rnd()` | `src/core/quarksBridge.ts:65-87,1379-1383`；`src/core/rng.ts:81` | 已实现 |
| Alignment View(0) / World(1) / Local(2) / Facing(3) / Velocity(4) | Renderer RenderAlignment（ParticleSystemRenderSpace） | `src/core/quarksBridge.ts:527-531,548-588,590-600,1500-1514` | 已实现 |
| Local/World Billboard 水平贴片（贴片铺本地 XZ 平面、法线 ±Y，不朝相机） | `ParticleSystemRenderer.BakeMesh(cam,true)` 逐层真值 + RenderAlignment Local/World | `src/core/quarksBridge.ts`（`horizontalDecal` → `Q.RenderMode.HorizontalBillBoard`，`?legacyLocalDecal=1` 可 A/B）；`particle_vert.glsl.ts` 的 HORIZONTAL 分支 | 已实现（r42，无真实网格的 1125 层；带真实网格的 Local 层仍走 r31 的 Mesh 路径） |
| alphaOverride 槽位（`_USEALPHAOVERRIDE` keyword 命中才绑定） | Material alphaOverride / alphaTex / `_USEALPHAOVERRIDE` | `src/core/unityDocFromApi.ts:943-949,979` | 已实现 |
| alphaOverride 滚动 `_AlphaOverridePanning`（`uv0 + panning×time`，keyword 门控） | Material `_AlphaOverridePanning`（导出 `alphaOverridePan`） | `src/core/unityDocFromApi.ts:971`；`src/core/quarksBridge.ts:788-795`；`vendor/quarks/three/uberfxMaterial.ts`；`tile_fragment.glsl.ts:34-45`；`engine.ts:889` | 已实现（r35；r36 面片/拖尾共用装配后两条通路都消费） |
| detail 槽位（DetailNoise 扭曲噪声图 / DetailMask） | Material detailNoise / detailMask | `src/core/unityDocFromApi.ts:935-940,957-959` | 已实现 |
| alpha-test clip（`_ALPHATEST` 裁剪阈值） | Material `f_AlphaClip` / `f_Alpha_Clip_Threshold` | `src/core/unityDocFromApi.ts:965`；`src/core/quarksBridge.ts:810` | 已实现 |
| Custom1.x 亮度乘子（`表面RGB × (uv0.z + 1)`） | Custom Data 模块 Custom1.x + Material 主色链（HLSL L967-970） | `src/core/unityDocFromApi.ts`（`custom1Component`）；`src/core/quarksBridge.ts`（`bakeCustom1`）；`src/vendor/quarks/three/BatchLayouts.ts`（`custom1` 实例属性）；`tile_fragment.glsl.ts` | 已实现（r38 面片/网格/拉伸；r40 全库 14472 个系统有真值 —— dump 自带 8 个 preset + 离线 YAML 侧表补齐其余；拖尾批次仍缺，见缺口 13） |
| Custom1.y erosion 阈值驱动（`remap(uv0.w − 1)`） | Custom Data 模块 Custom1.y（HLSL L993-1019） | 同上；`tile_fragment.glsl.ts` 的 `UBERFX_DISSOLVE` 块 | 已实现（r38 公式；r40 全库真值覆盖同上行） |
| Custom Data 模块取值（Custom1 四分量生成方式） | ParticlesModule `customData`：`GetMode` / `GetVectorComponentCount` / `GetVector`（含主曲线 `curve`）；离线等价通路 = prefab YAML 的 `CustomDataModule` | `VFXRef/Assets/Editor/BatchRenderVFX.cs`（`customData` 块 + `CdCurve`）；`tools/unity-customdata-yaml.py` + `src/core/unityLibrary.ts`（`mergeCustomData`） | 已实现（r38 dump 通路；r40 侧表通路覆盖全库、对账 414/414） |
| Gamma / NoToneMapping 口径（preset raw gamma 链路：无 tonemap、无颜色分级、曝光 1.0） | Renderer toneMapping / outputColorSpace / ColorManagement | `src/core/engine.ts:119,195-217,785`；`src/core/quarksBridge.ts:812` | 已实现 |
| seed 化 RNG 与 stream key（`?seed=<n>`，按系统 id/name/goPath 分流独立流） | 全局 seed / `setStream(key)` | `src/core/rng.ts:48,68,81,93`；`src/core/quarksBridge.ts:760-761,1551-1556` | 已实现 |


**表里 7 项「部分」的边界（别当成全接）**：

- HDR 三色带 ramp：只按材质 `c_WhiteColor`/`c_MidColor`/`c_LastColor` 做峰值提亮，Unity UberFXSG 渐变中间段未逐段拟合，所以全幅 peak 仍显著低于 Unity（holy peak .3412 vs Unity .9409，见 §7）。
- Rotation / VelocityOL orbital / ForceOL / Noise：主链路（三轴、rad-s 积分、radial、space、randomized、strength/frequency/scroll/damping/octave）已接，但各自的子开关（分离轴、重映射、随机双端、轴心定义等）没有逐字段全覆盖，接手时按该行 file:line 打开核对，不要按表名假设已接完。
- Trails：r37 后 `widthOverTrail` / `colorOverTrail` / `sizeAffectsWidth` / `inheritParticleColor` 已接
  （275 个启用拖尾系统中 256 个走新语义，178 个非中性宽度、45 个 `sizeAffectsWidth=false`、68 个 `inheritParticleColor=false`）。
  仍未接：逐尾随机模式（`TwoConstants`/`TwoCurves`/`TwoColors`/`TwoGradients`，19 个系统）、`trails.colorOverLifetime`（逐点 age 渐变）、
  `ribbonCount>1`、`minVertexDistance`、`textureScale`、`dieWithParticles`、`sizeAffectsLifetime`，详见缺口 12。
- Custom Data（r38 / r40）：面片/网格/拉伸三类批次已接 `custom1`，**拖尾批次未接**（`BaseTrailBatch` 不写该属性、`trail_frag` 也不消费），
  所以拖尾层仍缺 `×(x+1)`；另 `TwoConstants` 取中值、曲线按线性插值。r40 起全库 14472 个系统（81.6%）有 Custom1 真值：
  dump 自带 8 个 preset，其余走 `public/unity-presets/customdata/` 离线侧表（prefab YAML 解析，对账 414/414），
  `?legacyCustomData=1` 可关掉侧表做 A/B。详见 §14.17 / §14.19 与缺口 13 / 15 / 18。

## 6. 验证方式（可复制命令）

> 口径：除 Unity 批渲外，以下命令在 `D:\sgames\fast-vfx` 下执行；前端探针脚本默认连 `http://127.0.0.1:5273/`，传 URL 即可换端口。跨进程像素/状态比对必须显式带 `?seed=1234`（qa-square / qa-seed-state / qa-seed-frames 默认自动追加，`--seed <n>` 可覆盖）。

### 6.1 类型检查与构建

什么时候用：每次改完 `src/` 后跑，确认无类型错误、产物可打包；看 `EXIT=0` 与模块数。

```powershell
cd D:\sgames\fast-vfx
npm run typecheck
```

什么时候用：发版前或确认构建链路未坏；看末尾 `✓ 221 modules transformed` 与 `EXIT=0`。

```powershell
cd D:\sgames\fast-vfx
npm run build
```

### 6.2 前端运行时探针（需先起 dev server，见 6.7）

什么时候用：怀疑某层贴图槽没绑上、uniform 不是 Texture；看每个 quarks batch 的 `uAlphaMap` 绑定是否存在、value 是否 Texture、尺寸多少。

```powershell
# 用法: node tools/qa-doc.mjs <url> <presetId>
node tools/qa-doc.mjs http://127.0.0.1:5275/ character_speed_buff_loop
```

什么时候用：逐层隔离某一层、核对单层帧图；第 8 个参数传层名子串做包含匹配（不是精确匹配）；帧落到 `<outDir>`，逐帧 PNG 与 Unity 方形参考帧同口径对比。默认 1024²、8 帧、seed 1234。

```powershell
# 用法: node tools/qa-square.mjs <url> <presetId> <outDir> <frames> [size] [span] [soloName] [--seed <n>]
node tools/qa-square.mjs http://127.0.0.1:5275/ character_speed_buff_loop .vfx/tmp/qa-csb 8 1024
node tools/qa-square.mjs http://127.0.0.1:5275/ holy_buff_crystals_aoe .vfx/tmp/qa-holy 8 1024 10.01 "FuzzAlpha_Soft"
```

什么时候用：核对每个系统实时粒子数与可见性，判断是"发不出来"还是"发出来偏暗/偏稀"；看逐系统 `n=存活数` 与可见标志。第 4 个参数为可选时间点（默认 t=2）。

```powershell
# 用法: node tools/qa-count.mjs <url> <presetId> [t]
node tools/qa-count.mjs http://127.0.0.1:5275/ embers 2
```

什么时候用：核对 batch 真实渲染参数（defines、混合 src/dst、uniform 值、贴图、所属系统），排查混合模式误判或通道取错。

```powershell
# 用法: node tools/qa-mat.mjs <url> <presetId> [t]
node tools/qa-mat.mjs http://127.0.0.1:5275/ aoe_spear_sword_blue 2
```

什么时候用：核对引擎相机实际姿态、target / fov，并把几个世界点投影成屏幕像素；排查大件被机位截断或取景偏差。

```powershell
# 用法: node tools/qa-cam.mjs <url> <presetId>
node tools/qa-cam.mjs http://127.0.0.1:5275/ aoe_spear_sword_blue
```

### 6.3 离线字段溯源审计

什么时候用：改完转换器或桥接层后跑，确认 runtime doc 字段可溯源到 api raw、无新增值不同；看 JSON 行 `rows / counts.一致 / counts.派生 / counts.无出处 / diffs`，`diffs` 必须为 0。默认样本 `character_speed_buff_loop`，结果写 `docs/unity-trace-csb.md`。r40 起它与运行时同源读 `customdata/<slug>.json` 侧表（否则 custom1 会被误判无出处），并额外审计 8 类 Custom1 取值。

```powershell
cd D:\sgames\fast-vfx
node tools/qa-trace.mjs
# 可选: node tools/qa-trace.mjs public/unity-presets/unity-api/<slug>.json docs/unity-trace-<slug>.md
```

什么时候用：怀疑 CustomData 侧表与 Unity 真值对不上、或重跑整库侧表前后需要回归。`--verify` 拿 8 个有 Unity 真值的 preset 逐系统对账，必须 `systems=414 match=414 diff=0 miss=0`；不带 `--verify` 时按 slug 写 `public/unity-presets/customdata/<slug>.json`（约 3.5 分钟，8 进程）。

```powershell
cd D:\sgames\fast-vfx
py -3 tools/unity-customdata-yaml.py .vfx/pkg tmp-cd --only=embers,simple_flames,vortex,deathice_tripleconefrezing,10_mini_shock_nova_buff,4_aoe_spear_sword_blue,5_curse_debuff,curse_debuff --verify
py -3 tools/unity-customdata-yaml.py .vfx/pkg public/unity-presets/customdata
```

什么时候用：需要「补 Custom1 之前 / 之后」的同帧对照（侧表默认开）。`legacyCustomData=1` 只关侧表，dump 自带真值仍生效，所以对已重导的 8 个 preset 无差别。

```powershell
# A/B 抓同一 preset：after 默认，before 关侧表
$env:BASE_URL='http://127.0.0.1:5275/'; node docs/unity-probe/regression-capture.mjs character_speed_buff_loop .vfx/tmp/r40/csb-after
$env:EXTRA_QUERY='legacyCustomData=1'; node docs/unity-probe/regression-capture.mjs character_speed_buff_loop .vfx/tmp/r40/csb-before
```

### 6.4 seed 确定性复核（跨进程双 Chrome）

什么时候用：怀疑随机流绑定粒子身份不牢、两次独立运行输出不一致；`qa-seed-state` 比每系统每帧数量/位置/速度/年龄/颜色哈希，`qa-seed-frames` 逐帧比亮度数组。两个 preset 均要求 `TOTAL system-frame diffs=0`、`diffPx=0`。

```powershell
# 用法: node tools/qa-seed-state.mjs [seed] [baseUrl] [presetId] [span]
node tools/qa-seed-state.mjs 1234 http://127.0.0.1:5275/ character_speed_buff_loop 1
node tools/qa-seed-state.mjs 1234 http://127.0.0.1:5275/ holy_buff_crystals_aoe 10

# 用法: node tools/qa-seed-frames.mjs [seed] [size] [baseUrl] [presetId]
node tools/qa-seed-frames.mjs 1234 1024 http://127.0.0.1:5275/ character_speed_buff_loop
node tools/qa-seed-frames.mjs 1234 1024 http://127.0.0.1:5275/ holy_buff_crystals_aoe
```

### 6.5 像素对照拼图

什么时候用：把 Unity 参考帧目录与我方帧目录并排贴成一张 512 单元拼图做肉眼复核；参数依次为输出 PNG、Unity 目录、我方目录、帧数。

```powershell
# 用法: python tools/cmp-sheet.py <out.png> <unityDir> <fxDir> <count>
python tools/cmp-sheet.py .vfx/tmp/cmp-embers.png docs/unity-ref/embers_cam46 docs/unity-probe/regression-ours/embers-full 8
```

### 6.6 Unity 侧批渲（参考帧取证）

前置惯例：先杀遗留批处理编辑器、删工程锁，再启动渲染；锁文件 `D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile` 存在或有残留 `Tuanjie.exe`（Hub 启动器 PID 常驻除外）时必须先清，否则新批渲阻塞。

```powershell
# 1) 清残留：杀掉批处理 Tuanjie.exe（不要杀 Hub 启动器常驻进程），删工程锁
Get-Process Tuanjie -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'Tuanjie' } | Stop-Process -Force
Remove-Item 'D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile' -ErrorAction SilentlyContinue
Test-Path 'D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile'   # 应为 False
```

什么时候用：批量重取 5 个抽样 preset 的全幅参考帧（auto 自动取景 fov40 + cam46 固定机位，各 8 帧 1024²）；已有 8 帧的目录自动 skip；脚本内已封装锁/进程 120s 双条件轮询。

```powershell
cd D:\sgames\fast-vfx
pwsh docs/unity-probe/run-unity-baseline.ps1
```

什么时候用：批量补 solo 逐层参考帧；每个选层独立一次 batchmode，`-vfxSolo` 按 GameObject 名精确匹配（含空格层名整串传参）；帧落 `<vfxOut>/<san>/<san>/<san>_00..07.png`。

```powershell
cd D:\sgames\fast-vfx
pwsh docs/unity-probe/run-solo-render.ps1
```

单次 batchmode 调用范式（脚本内已封装，手动复跑时照此传参）：

```powershell
$unity = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj  = 'D:\unity-editor\projects\VFXRef'
& $unity -batchmode -quit -projectPath $proj `
  -executeMethod VFXBatchRenderer.RenderAll `
  -vfxOut 'D:\sgames\fast-vfx\docs\unity-ref\embers_cam46' `
  -vfxOnly 'Embers' -vfxSolo 'Flecks_Shiny_Additive' `
  -vfxFrames 8 -vfxRes 1024 `
  -vfxCam '0.6106,0.3664,1.9337' -vfxTarget '0,0,0' -vfxFov 46 `
  -logFile 'D:\sgames\fast-vfx\docs\unity-probe\logs\embers_cam46.log'
```

### 6.7 前端 dev server 与页面调试钩子

什么时候用：本地起前端做探针抓帧；默认端口被占用时显式指定 5275。

```powershell
cd D:\sgames\fast-vfx
npm run dev -- --port 5275
```

页面运行时调试全局：引擎实例挂在 `window.__fastvfx_engine`，store 挂在 `window.__fastvfx_store`；qa 脚本即通过这两个钩子 `initUnityLibrary()` / `loadUnityPreset(<slug>)` 载入 preset。浏览器控制台可直接读 `window.__fastvfx_engine` 核对相机/场景对象。

## 7. 当前状态与账本索引

> 口径：9 个抽样 preset，8 帧 1024²、seed 1234；关键数字列序 `new / legacy / Unity`（r28 新管线内存转换口径，legacy 为 `?legacyEffects=1` 旧 effects 文件），指标为 meanLum / cover / bboxW；无 Unity 参考帧记 `–`。数字以 `docs/unity-probe/pipeline-cutover.md` §13.2 / §14.5 与最新探针 JSON 为准 (r29)。

| preset | 档位 | 关键数字（meanLum / cover / bboxW，new/legacy/Unity） | 账本位置 |
|---|---|---|---|
| `character_speed_buff_loop` | 部分同构（9 个里最接近） | meanLum .0532/.0488/.0768；cover .3098/.2472/.2939；bboxW .6693/.7046/.6281 | `docs/replica-progress.md` §7.19；`docs/unity-probe/pipeline-cutover.md` §13.2；`docs/unity-trace-csb.md` |
| `holy_buff_crystals_aoe` | 部分同构 | meanLum .0523/.0402/.0343；cover .107/.0566/.0679；bboxW .4259/.3756/.5602 | `docs/unity-probe/pipeline-cutover.md` §12、§14.4、§14.5；`docs/replica-progress.md` §7.19；`docs/unity-probe/holy_buff_crystals_aoe-r0.md` |
| `aoe_spear_sword_blue` | 部分同构 | meanLum .0365/.0529/.0213；cover .0047/.1136/.0022；bboxW .0799/.4046/.0775 | `docs/unity-probe/regression-baseline.md` §3.3、§8、§9；`docs/unity-probe/regression-solo.md` §3.3；`docs/unity-probe/pipeline-cutover.md` §12 |
| `simple_flames` | 部分同构（r30 判偏暗偏窄） | meanLum .0495/.0424/.1386；cover .1231/.0608/.3870；bboxW .4805/.8406/1.0000（Unity 为 cam46） | `docs/unity-probe/regression-baseline.md` §10；`docs/unity-probe/pipeline-cutover.md` §14.9 |
| `embers` | 部分同构 | meanLum .0362/.0362/.0227；cover .0006/.0002/.0072；bboxW .1388/.0616/.7474 | `docs/unity-probe/embers-alive.md` / `embers-alive.json`；`docs/unity-probe/regression-baseline.md` §3.1；`docs/unity-probe/pipeline-cutover.md` §14.3 |
| `deathice_tripleconefrezing` | 部分同构 | meanLum .0359/.0362/.0207；cover .0013/.0008/.0018；bboxW .1696/.1837/.2275 | `docs/unity-probe/regression-baseline.md` §3.2；`docs/unity-probe/regression-solo.md` §3.2 |
| `mini_shock_nova_buff` | 部分同构 | meanLum .0417/.107/.068；cover .0536/.192/.2057；bboxW .9696/.5034/.6546 | `docs/unity-probe/regression-baseline.md` §3.4；`docs/unity-probe/regression-solo.md` §3.4 |
| `curse_debuff` | 部分同构 | meanLum .0359/.0361/.0215；cover .0059/.0067/.0127；bboxW .1195/.1195/.1251 | `docs/unity-probe/regression-baseline.md` §3.5；`docs/unity-probe/regression-solo.md` §3.5 |
| `vortex` | 部分同构（r30 判幅度不足） | meanLum .0353/.0379/.0233；cover .0032/.0287/.0121；bboxW .2959/.2533/.2695（Unity 为 cam46） | `docs/unity-probe/regression-baseline.md` §10；`docs/unity-probe/pipeline-cutover.md` §14.9 |

> **r38 更新（2026-11-28）**：`× (Custom1.x + 1)` 与 Custom1.y 驱动的 erosion 接通后，
> 7 个回归 preset 的 peak / maskMean 大幅收敛（1024²、8 帧、seed 1234、cam46 参考帧）：
> embers peak .457→**.927**（Unity .919）、maskMean .150→**.333**（.325）；
> simple_flames peak .392→**.913**（.904）；mini_shock peak .613→**.966**（.997）；
> curse_debuff peak .194→**.446**（.666）、cover .0021→.0112（.0127）。
> 仍未闭合：deathice（拖尾层无 Custom1，见缺口 13）、vortex（4 层 mesh 资产缺失，见缺口 14）、
> aoe/mini_shock 的 maskMean 与 simple_flames 的 cover。逐项数字与取证链见 `pipeline-cutover.md` §14.17。
>
> **r39 更新（2026-11-28）**：28 个缺失网格全部补齐（143→171 个索引，947 个此前静默不建的 mesh 层现在能建）。
> vortex peak **0.178→0.635**（Unity 0.814）、maskMean 0.095→0.298（0.260）、cover 0.0044→0.0113（0.0121）；
> 其余 7 个 preset 指标**逐位不变**（说明只补了缺失层，没有扰动已标定层）。详见 §14.18。
> 下表 r28 数字保留作历史基线，最新以 §14.17 为准。
>
> **r40 更新（2026-11-28）**：Custom1 语义从「8 个 preset」扩到**全库 14472 个系统**（81.6%），
> 靠 prefab YAML 离线侧表补 dump 的 `customData` 缺失（缺口 15，未做整库 Unity 重导），对账 414/414。
> `character_speed_buff_loop` meanLum **0.0463→0.0755**（Unity 0.0768，此前账本记「低 31%」）、
> peak **0.4003→0.9582**（1.0000）；`melee_hit` peak 0.0806→0.1973（0.1791）。
> 已重导的 8 个 preset 逐像素不变（`embers` 关/开侧表 diffPx=0）。详见 §14.19。
>
> **r41 更新（2026-11-28）**：拔掉两条「Unity 根本不画、我们却在画」的根因 —— ① `RenderMode.None(5)` 未消费（全库 626 层，其中 **170 层真发粒子**，此前全画成贴片）；② `PBR FX` 系材质的 albedo 在 `texSlots._BaseColorMap`（**327 层 / 65 preset**），此前 `textureId` 为空 → 整层白面片。`rock_pulsing_wall`（新补 Unity 参考帧）指标从 meanLum .0583 / maskMean .5537 / peak 1.000 落到 **.0306 / .1972 / .7542**（Unity .0338 / .1738 / .7148）；`embers`、`deathice` 这两处无此类层的 preset **逐像素不变**。拖尾语义（§10 原第 1 项）本轮查明**像素判据缺失**（静态批渲里拖尾长度为零，Unity solo 8/8 全空），改判为「不实现，先补可验证的测试 prefab」。详见 §14.20。

> **r42 更新（2026-11-28）**：用 Unity `BakeMesh` 真值证明 `RenderAlignment=Local/World` 的
> Billboard 贴片铺在 XZ 水平面（连 `localRot=[0,0,0]` 也一样），把无真实网格的 1125 层
> 从「正对相机 BillBoard」改走 `HorizontalBillBoard`。`rock_pulsing_wall` 的白色硬边横条
> （idx16 Unity cover 0 / peak .0205，ours 原 .0179 / 1.0000）变成贴地暗细带；
> 全幅 meanLum .0306→.0272（Unity .0338）、maskMean .1971→.1306（.1738）。
> 回归门禁：embers 逐像素不变（diffPx=0）、blood_cross 七指标不变、vortex peak .635→.730（Unity .814）
> 与 maskMean / meanLum 改善但 bboxH .083→.116（.086）变差。逐层取证另定位 3 个新缺口（23/24/25），
> 详见 `pipeline-cutover.md` §14.21。
>
> 判定口径：**9 个回归 preset 至今没有一个敢称「已同构」**（r41 起另有 4 个新参考 preset：`holy_trail` / `silver_shootingstar` / `rock_pulsing_wall` / `blood_cross_explosions`，除 `rock_pulsing_wall` 外都还差得远）。`character_speed_buff_loop` 最接近（r40 补 Custom1 后 meanLum 0.0755 vs Unity 0.0768、cover 0.3962 vs 0.2939、bboxW 0.661 vs 0.6281），但 cover/maskMean 仍偏满偏暗，故记部分同构。其余 6 个是"方向已对、幅度未闭合"；`vortex` 与 `simple_flames` 的 Unity 参考帧已在 r30 补齐，方向也不再挂账（均偏暗 / 幅度不足）。逐层判定比整幅判定更可用，见 `docs/unity-probe/regression-solo.md`（5 preset、28 层、224 帧 Unity solo 参考；r30 另补 holy 3 层 24 帧）。

## 8. 已知缺口

| # | 缺口 | 卡在哪（可核验的技术点） | 优先级 | 是否需要 Unity 侧新增探针 |
|---|---|---|---|---|
| 1 | StarDust clip 残留（`Simple_StarDust_Noise`） | 我方 solo 8 帧 maskMean 0.2583（非零帧 0.3445），目标 ≤0.02 未达标；批次布局（`BatchLayouts.ts` f32/half 两套）实例属性仅 offset/rotation/size/uvTile/color(/velocity)，无 age/seed 槽，erosion 阈值由 age（`UV.a−1`）驱动的律在 chunk 层无法闭合；目标 RT MSAA / coverage 级真值尚未取。候选 B（`_ALPHATOMASK_ON` dither）已排除：探针 `_AlphaToMask=0`；候选 D（edge feather）已排除：HLSL 主链无羽化 | 高 | 是：需 Unity 侧取目标 RT/MSAA coverage 级参考真值与 age 通道真值 |
| 2 | ~~颜色幅度消费链未定位到具体乘数~~（r38 已闭合） | 结论：偏差点是 **Custom1.x** —— 这些粒子渲染器启用 `Custom1XYZW` 而无 UV2，Unity 把 Custom1 绑到 `TEXCOORD0.zw`，材质再 `×(uv0.z + 1)`（HLSL L967-970）；`Flecks_Shiny_Additive` 的 c0 是 `Curve×25`，所以 Unity 是过曝白、我方只有一半亮度。逐层回读见 `pipeline-cutover.md` §14.17；取证工具 `VFXRef/Assets/Editor/CustomDataProbe.cs` | 已闭合（r38） | 否：已取到逐粒子 custom1 真值 |
| 3 | gow peak 待复核（`mat_GOW_Flare_Cross_Add`） | r33 已接通 `_USESOFTALPHA` 软粒子链（`quarksBridge` 按 kw+`f_SoftFadeFactor` 真值装配，`engine` 加独立深度 prepass + setDepthTexture；全库 8472 层 keyword 开且 sf>0）；无遮挡场景 fade=1、回归 delta 0，故不解释 gow peak 差。startColor 双端随机四 mode 已修（`quarksBridge.ts:111-251`）待多 seed 复核；历史存档 gow peak U/O=0.9492/0.6959（1.364×），maskMean U/O≈2.172；贴图 A 取值域与并发粒子数 parity 未回读闭合 | 中 | 否：软粒子已接；剩余 peak 归贴图/并发 parity |
| 4 | glow 多 seed 复核（`Add_Glow 1`） | burst 常量取值规则（countConstant=1，24 实例 × 1 次 burst × 1 粒）当前为单种子、单遍 8 帧观测；探针未回读 burst 内部随机数序列；需多 seed 统计坐实常量模式取值，排除约一半取 0 的 50% 丢发回归 | 中 | 否：我方多 seed 复跑即可 |
| 5 | **soft fade 链路已接通，公式口径仍非 Unity 真值（r49/P0-3 修订 r10 旧描述）** | r33 已按 kw + `f_SoftFadeFactor` 装配 `softParticles`（`quarksBridge.ts:1854` `softFade>0 && useSoftAlpha`），`engine.ts:974` 加独立 depth prepass 并 `setDepthTexture(rt.depthTexture)`；r48 修掉 prepass 把编辑器辅助 picker 球写进深度、使软粒子中心 fade 被压成黑椭圆洞（`?legacyDepthPrepass=1` 回退，§14.27）。旧记「`softParticles:false` 保持、未假接 / 无 depth prepass」已不成立。**残余**：vendor `soft_fragment.glsl.ts` 把线性化场景深度与未线性化 `-mvPosition.z` 相减，两侧空间不一致，不是 Unity HLSL L639-654 的「两侧同为 `_ZBufferParams` 线性眼深度、`fade=clamp((sceneDepth-eyeZ)/max(_SoftFadeFactor,1e-4),0,1)`」口径；全库 `kind==='model'` 对象数 0，无遮挡语料可标定 | 中 | 否：链路已通；缺的是按 Unity 公式重写 soft chunk + 补带遮挡体语料 |
| 6 | perf 二阶段未达标（已暂停） | 二阶段 shader 预热 / 贴图批量上传后，安静窗口大件 loaded 5039.4→3496.3ms（1.44×）、首帧 5796.6→3925.5ms（1.48×），整页仅 1.05×；二阶段 orchestration 窗口另测 7998.5→7557.5ms（同为 1.05×，−5.5%），两个窗口结论一致。仍未达 2× / 首帧 <1.5s；大件首帧卡在渲染侧 281 系统首渲染 shader 编译与贴图/缓冲 GPU 上传。测量脚本 `tools/perf/`，台账 `docs/perf/optimization.md` | 中 | 否 |
| 7 | `simple_flames` / `vortex` 幅度不足（参考帧已补，方向已判） | r30 已补 auto+cam46 各 8 帧并落判定：simple_flames cover .1231 vs Unity .3870、peak .2283 vs .9040、bboxW .4805 vs 1.0000，目视色相也不一致（黄绿烟羽 vs 红色火焰片）；vortex cam46 bboxW .2959 vs .2695 同档，但 bboxH .0557 vs .1094、peak .2892 vs .8137。r34 已修 TAS 归一化相位→帧索引语义（cover 仍 .0814/.0011，未改善），故缺口仍为颜色/幅度消费链，未定位乘数 | 高 | 否：参考帧已补；剩余同缺口 2 的逐层探针 |
| 8 | holy rune 三层 solo（r31 几何已闭合，亮度未闭合） | r30 高度 8.2–8.7× 过大；r31 在 `quarksBridge.ts` 修 Local/World 对齐不再走 BillBoard（改 Mesh + 真实网格 + 原生薄轴 + 半宽尺寸 + Billboard 下不套 lengthScale），8 帧聚合 bright W .4690/.4480、H .0460/.0520（L1 .7227→.3546），blue W .4770/.4830、H .0530/.0550（L1 .9095→.4847）；peak .1776/.1765 vs Unity .4334/.5563 仍偏暗，归缺口 2 | 中 | 否：几何已闭合；剩余颜色幅度链 |
| 9 | TwoColors 采样律未在 Unity 源码复核；mode 3 样本库 0 例 | 当前 TwoColors（mode 2）按单 scalar 整体 lerp 实现（vendor `ColorRange.ts:18-27` 同范式），Unity 是单 scalar 还是逐通道独立未在本机源码复核；mode 3 TwoGradients（随机选渐变 + 取样 t）在本批 9 样本库 0 例，实现未经运行时验证；注释留痕 `quarksBridge.ts:155-156` | 中 | 是：需 Unity 源码 / 探针复核 MinMaxGradient 各 mode 采样律 |
| 10 | Unity 批渲脚本的 Windows PowerShell 5.1 兼容 | `run-solo-render.ps1` 中日志正则原为中文 UTF-8 字面量，PS 5.1 按 ANSI 读取时破坏引号、解析失败（原始 HEAD 版本同样失败，须用 PS7/`pwsh`）；已改为 .NET `\uXXXX` 转义，匹配语义不变；冷启动等待窗口 120s→600s（启动器先返回，编辑器子进程仍在初始化，早退会带走子进程） | 中 | 否：脚本层已修 |
| 11 | ~~Trail 渲染通道不消费 UberFXSG 材质语义~~（r36 已闭合） | 已把 uberfx 装配抽成 `vendor/quarks/three/uberfxMaterial.ts`（define/uniform 一套），SpriteBatch 与 TrailBatch 共用；`trail_frag` 走 `tile_fragment` + 共享 `uberfx_pars_fragment`，`trail_vert` 接 `soft_*` 块。全库 393 个 Trail 系统中 190 个 `_USEALPHAOVERRIDE`、191 个 `_USESOFTALPHA` 现在生效。验证：blood_cross 13/13 trail batch 带 UBERFX+CHANNEL+ALPHAMAP，13/13 软粒子持有效 depthTexture；主回归里 vortex 拖尾通道掩码生效（peak .2874→.2277），deathice 指标不变 | 中 | 否：已实现 |
| 12 | Trails 剩余未接项（r37 之后） | **逐尾随机模式整链未接**：`widthOverTrail` 的 TwoConstants/TwoCurves（19 层）、`colorOverTrail` 的 TwoColors/TwoGradients 在 Unity 里是每条拖尾抽随机槽整条共用，vendor `TrailParticle` 无该槽；中点取样实测使 vortex bboxW .1943→.5225（Unity .2695）、peak .2277→.1291，故按"不造系数"退回旧行为。另未接：`trails.colorOverLifetime`（逐点 age 渐变）、`ribbonCount>1`、`minVertexDistance`、`textureScale`、`dieWithParticles`、`sizeAffectsLifetime`；`inheritParticleColor=false` 的基色应为"白 × 材质 `_Color`"，拖尾 shader 无材质色通道，暂按白。**r41 改判：这些项目前没有像素判据**——抽查的拖尾层全是 `startSpeed=0` + `rate=0`（粒子钉在发射点），静态批渲里丝带长度为零，Unity solo 与我们的 solo 都是 8/8 帧全空（`deathice.trail_SHINY_1`、`silver_shootingstar.Clair_Trail_Glowy` / `_Flat_Glowwy`、`holy_trail.FuzzAdd`×3）。要验证得先做「移动发射器」的 Unity 测试 prefab | 中→低（判据缺失，不是实现缺失） | 否：需先补 Unity 侧移动发射器测试 prefab，否则任何改动都无法验收 |
| 13 | 拖尾批次无 Custom1（`×(x+1)` 与 erosion 都不生效） | `BaseTrailBatch` 的实例布局只有 offset/rotation/size/uvTile/color，不写 `custom1`；`trail_frag` 也没有 `vCustom1` 消费点。实测 `deathice_tripleconefrezing` 的 `trail_SHINY_1` 等层 peak .188 vs Unity .820，与该缺口一致。补法同 r38 面片路径：布局加 vec2 → 桥接挂 LUT → `trail_frag` 乘 `(x+1)` 并复用 erosion 公式 | 中 | **前提待复核（r39）**：`deathice` 的 4 个 `trail_SHINY*` 层 `customData.enabled=false`，即 Unity 侧这些拖尾本来就没有 Custom1；「deathice peak .188/.820 压在这条上」不成立。接通仍是正确性补丁（别的 preset 可能有带 Custom1 的拖尾），但不能指望它修 deathice |
| 14 | ~~vortex 四层整层缺失~~（r39 已闭合，且影响面扩到全库） | 根因不是「vortex 一家缺资产」：`render.mesh` 共 148 个名字，索引只有 143 个，缺 28 个名字、被 **947 个系统**引用（`CaracolSphere` 430、`RadialUV_WithPoles` 140、`Cylinder.001` 73…）。三条根因：①`tools/unity-meshes.mjs` 只处理 `.fbx`，而这批里有 14 个是独立 Unity Mesh 资产 `*.asset`；②同名不同网格（`Cylinder.001` 的 `.asset` 与 FBX 子网格形状差 8 倍），必须按 `render.meshGuid` 反查；③`Quad` 是内置图元、guid 全 0，只能合成。已补 `VFXRef/Assets/Editor/MeshExport.cs`（Unity 权威导出）、`tools/unity-mesh-asset.py`（YAML 兜底）、`tools/merge-unity-mesh-export.py`（合并索引），索引 143→171、缺失 28→0。vortex peak .178→.635、其余 7 preset 逐位不变，见 §14.18 | 已闭合（r39） | 是：27 个网格的 verts/span 与 dump `meshBounds` 完全对齐 |
| 15 | ~~全库 api dump 未带 `customData`~~（r40 语义侧闭合，dump 侧仍缺） | r38 只重导了 8 个文件，其余 676 个的 dump 无该字段。r40 改走**离线 YAML 侧表**：`tools/unity-customdata-yaml.py` 解 prefab 的 `CustomDataModule` → `public/unity-presets/customdata/<slug>.json`（683 文件 / 22MB / 14472 个有效系统），运行时 `mergeCustomData` 只补缺。对齐证据：8 个有 Unity 真值的 preset 逐系统对账 **414/414 全等**；`embers` 关/开侧表 8 帧 diffPx=0。`character_speed_buff_loop` meanLum 0.0463→0.0755（Unity 0.0768）。仍留：想用「dump 自带」这一条通路覆盖全库仍需整库重跑 `DumpSystems`（343MB），但语义上已不缺 | 已闭合（语义，r40） | 否：侧表已覆盖，dump 重导降级为可选项 |
| 16 | ~~抓帧脚本只认硬编码的 8 个 preset~~（r39 已闭合） | `regression-capture.mjs` 的 `EXPECTED` 表写死 8 个 slug 的对象数，表外 preset 一律判「对象数不符」中止（`sunder` / `rock_cluster_explosions` 等都无法抓帧）。已加 `EXPECTED_OBJECTS=<n>` 环境变量覆盖 | 已闭合（r39） | 是：`rock_cluster_explosions` 用 `EXPECTED_OBJECTS=46` 抓到 8 帧 |
| 17 | 参考帧覆盖仍窄（r41 起 11 套，缺口收敛中） | 原有 embers / simple_flames / deathice / mini_shock / aoe_spear / curse / vortex / holy 八套；r41 补了 `holy_trail`（全幅 8 + `FuzzAdd` solo 8）、`silver_shootingstar`（全幅 8 + 2 层拖尾 solo 8）、`rock_pulsing_wall`（8）、`blood_cross_explosions`（8）。仍缺 667 个 preset 的像素真值；剩下的 26 个网格只能静态核对 bounds | 中 | 否：脚本已有（`run-unity-baseline.ps1` 或直接调 `VFXBatchRenderer.RenderAll`），单 preset 约 45~60s |
| 18 | `_Disolve_Fade_Range` 未进链路（erosion 窗口恒按 `[-0.25,1]`） | 它是**材质**参数：`.mat` YAML 里 1300 个材质有真值，1206 个是 `[-0.25,1]`，另 94 个是 `-1 / -0.6 / -0.45 / -0.1 / 0 …`。运行时只吃 api dump 的 `mats` 块，而该块没有这个字段（`unityDocFromApi.ts:1028` 读的 `f_Disolve_Fade_Range` 永远 undefined），r40 的离线侧表也补不上——侧表按 prefab+系统配对，缺 mat guid 映射。修法：`BatchRenderVFX` 的材质导出加一行 `f_Disolve_Fade_Range`（Unity 侧一处小改，重导 8 个文件即可验证，不必整库） | 中 | 是：dump 侧补字段（一行） |
| 21 | PBR FX 材质的光照/自发光链未消费（albedo 已接） | r41 把 `_BaseColorMap` 接成主贴图后，`rock_pulsing_wall` 的白矩形消失、指标落进 Unity 10% 内（meanLum .0306 vs .0338、peak .754 vs .715），但颜色偏灰：`_Emission`（323 个材质都有）、`_Normal`、`_OcclusionRoughtMetal` 一个都没进链路；`Piloto Studio/PBR FX` 是受光 shader（URP Lit 系），我们按无光照贴片画。影响 327 层 / 65 preset，其中 `blood_cross_explosions` 56 层、`demobase` 38 层 | 中 | 是：dump 已有 `texSlots`，缺的是消费侧（emission × 强度、法线扰动），且要先定「要不要跑一条 PBR 光照路径」 |
| 22 | 新补参考帧的 4 个 preset 复刻度差（**r46 已坐实并修掉 `holy_trail` 的颜色语义硬错；幅度/形状残余转缺口 29**） | `holy_trail` cover .129 vs Unity .025、`silver_shootingstar` .280 vs .023、`blood_cross_explosions` .0134 vs .0052（meanLum 反而相同 .0210）、`rock_pulsing_wall` .0419 vs .0535（这条最好）。逐层 solo（512²，带画布裁剪）把 `holy_trail` 的超量定位到 `_Soft` 贴片层：`FuzzAdd_Soft`(size 8) 单层 cover **0.0989**、`FuzzAdd_Soft`(size 9.34) 0.0401，两层就超过 Unity 整帧的 5 倍。贴图修复前后这两个 preset 指标**逐位不变**，与 albedo 槽无关 | 高（影响 4/11 参考 preset 的可判性） | 否：先判「soft 层的 alpha/尺寸口径」——`_USESOFTALPHA` 关掉时是否仍按软粒子衰减、size 8 的贴片在 Unity 里为何几乎看不见 |
| 23 | flipbook 图集未裁切（r42 逐层归因新增；**r44 已坐实并修掉点阵根因，残余转入缺口 27**） | `rock_pulsing_wall` idx08/20 `Smoke_loop_flipbook_thingy_Clean_alpha_soft`：Unity 是柔和暗烟带（bboxW .412/.461、bboxH .072/.102、peak .09），ours 是**整张 3×3 图集的网格/深棕放射花瓣**（隐藏 8,20 后花瓣消失）。运行时 `UV_TILE` define、`tileCount=[3,3]`、`uvTile` 整数值三者齐备（`tools/qa-tile-value.mjs`），但摘掉 `UV_TILE` 画面不变 → 主体贴图仍按整张图集 UV 采样。**r44 结论**：主体 tile 链本身没错，真正的错误是 `_AlphaOverride` 用 `vRawUv`（整图 0..1）采样，而 Unity `uberfxsg.hlsl` L809/L822/L1039 里 `_MainTex`/`_DetailNoise`/`_AlphaOverride` **共用已被 TAS 裁到单格的 `IN.uv0`**，于是整张 5×5 alpha 图集被采进 alpha 形成规则点阵（t=4.4 worst）。改默认 `aoUv = vUv` + `?legacyAlphaUv=1` 回退后点阵消失（A/B 坐实），全 25 时刻 score/diffPx 单调改善、worstAt 4.4→1.6。残余：idx08/20 花瓣形状归位与尾段残留 → 缺口 27 | 高（形状硬错，且影响所有启用 TAS 的烟层；2699 层 / 565 preset） | **点阵根因已闭合（r44）**；残余否：逐层真值与 200ms 网格已就位，缺的是 Unity 侧逐时刻 solo 判据 |
| 24 | StretchedBillBoard 零速语义（r42 逐层归因新增） | `rock_pulsing_wall` idx19 Unity cover .0553 / bboxW .514 vs ours .0134 / .172（少画 4×）；idx21 Unity .0221 / .430 vs ours .0030 / .088（少画 7×）。`QuadProbe` 证实这些层 `vel=(0,0,0)` 时 Unity 贴片仍是 3D 倾斜四边形（idx19 t=1.875 长轴 (0,6.54,3.78)、38 粒、bounds 11.4×8.1×6.4），而 `stretched_bb_particle_vert.glsl.ts` 以 `velocity.xyz` 为长轴，零速时 `vlength=0` / `cross` 退化。`holy_trail` idx4/5 同源（Unity 零速长轴沿本地 -Z 20.34），是缺口 22 的一部分根因 | 高（火焰/烟带幅度，影响 ≥2 个参考 preset） | 否：`QuadProbe` 真值已取到，缺的是 vendor shader 的零速 fallback 方向建模 |
| 25 | Mesh 石块层朝向/尺寸（r42 逐层归因新增） | 隐藏 `rock_pulsing_wall` idx3/6/11 后竖直灰石块消失。Unity idx11 cover .0078 / bboxW .445 / bboxH .059（水平细亮带、peak .9748），ours .0022 / .031 / .102（竖直块、peak .2928）。这几层是 `mode=4 Mesh` + `align=4 Velocity` + `mesh=SM_Rock_08`，`transformedMesh` 的薄轴/尺寸链疑似仍不对 | 中 | 否：逐层真值已就位 |
| 26 | Quarks 侧 Stretch 粒子 velocity 与 Unity `vel=(0,0,0)` 口径差（r43 集成期新发现） | `tools/qa-r43-define-probe.mjs` 按 `InterleavedBufferAttribute.data.stride/offset` 读到 rpw 5 个 StretchedBillBoard 批次 `velocity.xyz` 模长 **0.001~0.0038**（`speedFactor=0.001` 缩放后），而 Unity `QuadProbe` 报 `vel=(0,0,0)`。`eps=1e-5` 时零速 fallback 永不触发、define 成死代码（4 个 preset A/B 逐像素零差）；按尺度抬到 `5e-3` 后才生效，但这是兜底不是根因修复 | 高 | 否：先查 shape / `velocityOverLifetime` 为何给 `startSpeed=0` 的层注入速度，以及 Unity StretchedBillBoard 的长度是否本就不含速度项 |
| 27 | ~~尾段粒子寿命/发射结束时刻比 Unity 晚约 0.6s~~（**r44 提出，r45 证伪并闭合**） | r44 记成「寿命/发射结束晚 0.6s」。**r45 用 Unity `DumpParticles` 粒子级真值证伪**：Unity idx20 在 t=4.4 **仍有 9 个粒子存活**（`alive=9`、`colorMeanA=0.0924`）、t=4.6 有 5 个、t=4.8 有 1 个、**t=5.0 才归零**，与我方归零时刻一致；画面空帧来自粒子数少 + alpha 已淡到阈值下。**真根因**：`rng.ts` 的 `setStream` 每次调用都把流复位到序列开头，而 `stepQuarks` 在**每个 1/30 模拟帧**都调它 → 每帧 spawn 的粒子从同一批随机数取起 → `startLife`（`IntervalValue(1,2)`，`indexCount=1`）的随机槽只有 `0.9842/0.7025` 两值，life 退化成 **1.70/1.98、均值 1.825**（应为 1.5），稳态粒子数系统性高 ~20%（90 vs Unity 76）。**修复**：新增 `switchStream`（只切 `currentKey`、不覆盖流），重放起点仍由 `restart` 包层的 `resetStream` 复位；A/B `?legacyRngStream=1` 回退。**验证**：寿命恢复 `1.00..2.00`/均值 1.536/10 桶；逐时刻粒子数几乎逐点贴合 Unity；`emptyMismatchTicks [4.4,4.6]→[]`、`meanIoU .3424→.4214`、t=4.4 `score .6957→.0005`；两次独立会话 `diffPx=0` | 高（语义级根因，影响全库 10680 个含随机区间的系统） | **已闭合（r45）**，见 `pipeline-cutover.md` §14.24。残余为新基线下的形状/幅度校准 → 缺口 28 |
| 28 | **r45 RNG 基线重置**：旧像素级验收基线全部失效，形状/幅度参数需在正确随机分布下重新校准（r45 新增） | `switchStream` 是全局随机序列修正，不是局部补丁：全库 17728 系统中 10680 个含 `MinMaxCurve mode>=2`，所有 Quarks 层的 `startLife`/`startSpeed`/`startSize`/`startColor`/`startTileIndex` 重新洗牌。实证：`embers` 同会话 A/B（product vs `legacyRngStream=1`）8 帧 diffPx 合计 **39347**；rpw `meanDiffPx 142559→151285`、`oursMeanLum .0289→.0275`、前中段 t=2.8~3.8 score 略升；尾段与 IoU 显著改善。**tmp-r38 ~ tmp-r44 的所有像素级基线帧作废**，此前在退化随机上凑出的形状/幅度（缺口 22/23/24/25）不再可信 | 高（阻断后续一切像素级验收，必须先做） | 否：先在新 RNG 基线下重抓全部参考 preset 的 200ms 帧与逐层 solo 真值，再按 §9.3 逐层重新取证。**禁止回退 r45 语义修复、禁止加拟合系数去讨好 `meanDiffPx`** |
| 29 | **`holy_trail` idx17 `_Soft` 幅度残余（r46 新增由缺口 22 拆分；r47 闭合「位置镜像」、r48 闭合「中心黑椭圆洞」）** | **r47 形态诊断推翻「结构性超量」旧判**：所谓 `meanDiffPx ~62800` 恒定，主因是 Unity 左手系 → three 右手系缺手性转换导致**画面整体水平镜像**（`centroidDx +0.096~+0.101`、`centroidDy≈0`），不是别的偏满层。相机 X 取反后 `centroidDx→-0.0005~+0.0033`、`meanIoU 0.2452→0.7737`、`meanDiffPx 62846.8→47141.8`、30/30 时刻改善（§14.26）。**r48 已闭合「中心黑椭圆洞」**：不是 shader alpha 口径，而是 `renderDepthPrepass()` 的 `scene.overrideMaterial` 把编辑器辅助 picker 球写进深度，软粒子中心 fade 被压暗；隐藏辅助容器后 product 与关断 `SOFT_PARTICLES` 逐位一致（`diffPx(>12)=0`）。200ms 同刻 `worstScore 0.13368→0.11596`、`meanAbsDLum 0.00369→0.00251`、`|dLum|` 30/30 改善、core ROI 30/30 更贴近 Unity，`bboxIoU` 零变化 / 质心 ≤0.0029；`legacy` 组与 r47 基线逐位吻合。**残余**：idx17 幅度仍偏暗偏小（r46 修复后 peak **0.159** / cover **0.0039** / bboxW **0.076** vs Unity **0.352 / 0.0145 / 0.136**；core ROI mean 仅为 Unity 的 **0.745/0.559/0.829** @t=2.0/3.4/6.0），早期 3 时刻 `score` 因 `maskMean` 分项略变差（+0.00193/+0.00466/+0.01652，同期 `dLum`/`dCover` 均改善）。全幅 `meanDiffPx` 仍 47141.8（`>0` 计数口径，不代表幅度闭合）。idx17 材质 `Default-Particle` / `f_SoftFadeFactor=1` / `c_AlphaOverrideChannel=[1,0,0,0]`，归软粒子 fade / 内置贴图 alpha / size / detailNoise 口径，**不是手性问题**。**r49 / P1-1 参数级归因**（`pipeline-cutover.md §14.28`、`ROADMAP.md`）：`tools/qa-r49-size-probe.mjs` 逐条排除 sizeOL 误挂（`modules.sizeOverLifetime=false` + 运行时 `behaviors=["ColorOverLife"]` 无 SizeOverLife）、startSize 缩放（运行时 `9.34` = api `9.34`）、`fadeIn/fadeOut`（只在自研 Sprite 路径 `particles.ts:1472` 与手写 preset 消费，api 无此字段、quarks 不读）、colorOL alpha（`grad.a` 为 `[alpha,time]`、lifeT≈0.483 平台期=1）、soft fade（r48 已证 fade=1 等价关断）、位置手性（`cx=0.4514` 与 Unity 逐位一致）、自定义边缘羽化（补 `UBERFX_NO_FEATHER` 给 7 个 batch 后 A/B 逐像素零变化）。幅度残余收敛到**材质-贴图-混合的 alpha 幅度链**（t=2.0 solo vs Unity 8 帧量级参照、非同刻：`bboxW 0.727×` / `cover 0.530×` / `peak 0.649×` / `maskMean 0.750×`）。**判据阻塞**：现有 `byIndex/idx17_FuzzAdd_Soft/` 8 帧是 r44 前「8 帧均值/相位」旧口径、无 `-vfxTimes` 无绝对时刻，不能做 200ms 同刻验收 → 新增 `ROADMAP.md` P5-5 先补 Unity 200ms solo 真值与 `Default-Particle` alpha 采样真值；按 §9.3 在此之前不造系数、不改 alpha 链。**r50 已补 P5-5 的 Unity 200ms solo 30 帧、r51 已闭合幅度链（§14.31 / ROADMAP P1-1 ✅）**：根因不是 gamma / colorSpace（`map.colorSpace=""` 且 `base`≡`lin` 逐位一致）、不是 ChannelPicker、不是软粒子 fade / 羽化、不是 quad 尺寸（纯白贴图 `bboxW 0.31055` = Web 理论 quad `0.31064` = Unity BakeMesh 四角 `0.30953`），而是 `createImageBitmap` 默认 `premultiplyAlpha:'default'` 把 `Default-Particle` 严格灰度图（`RGB≈A`，md5 `5e0783e107780e1b643652acffb541b3`）的 RGB 预乘 A；WebGL 上传 `ImageBitmap` 时忽略 `UNPACK_PREMULTIPLY_ALPHA_WEBGL`、只认 bitmap 自身 `alphaMode`，Unity `Texture2D` 采样则**不预乘** ⇒ additive `SrcAlpha/One` 下 Web `delta ∝ A³`、`'none'` / Unity `delta ∝ A²`，可见圆小 **1.26×**（理论 `bboxW/quad 0.5156` = Unity `0.5143`，Web `0.4057`）。决定性 A/B：`orig/default/premultiply` 逐位一致（`bboxW 0.12598 / gt12 12697`），仅 `'none'` 命中 Unity（`0.15918 / cover 0.01988 / peak 0.18893 / gt12 0 / 径向 L2 0.000635`）。修复＝`src/core/textures.ts` 产品路径显式 `premultiplyAlpha:'none'` + `?legacyBitmapPremul=1` 回退，属**全库级解码上传语义对齐**、非 idx17 特例。200ms 同刻：solo `meanIoU 0.6597→0.9172`、`meanAbsDLum 0.00082→0.00025`、`oursMeanLum 0.02177→0.02262`（Unity 0.02252）、`firstDivergeAt 0.2→3.0`、26/30 改善；全幅 `meanIoU 0.7756→0.8908`、`meanDiffPx 47142.2→44177.6`、24/30 改善；`core` 比值 `0.56~0.83× → 1.0049×`（meanLum）/ `1.0297×`（cover）；early-3 `maskMean` 比值 `0.901/0.968/0.968 → 0.925/1.005/1.005` → **P1-1 DoD 全满足、P1-3 顺带收敛**；A/B legacy 与修复前基线 **30/30 逐位吻合**（`diffPx(>0)=0 / (>12)=0 / maxDelta=0`）；门禁 `vue-tsc 0` / `qa-trace 1905 行 diffs 0` / `vite build ✓223 modules` 全绿。**残余（→ 新增 P1-4）**：solo 4/30、全幅 6/30 变差时刻**全部**落在 Unity 整数秒 state A，Web 在 t≥3.0 仍保持 state B（`U_peak 0.18893` vs `O_peak 0.35145`；t=1.0/2.0 同为 state A 时 `score=0.00020`），属 r50 已登记的周期二值态/相位漂移、与本次修复无关（修复前错误的 `A³` 小圆恰好更贴近 state A）；全幅 worst t=4.0 另叠加其它层残余，不扩面、不隐藏层凑视觉、**不回退修复、不造系数** | 高（`holy_trail` 视觉验收：幅度链已闭合，余 **P1-4** 时序相位 / **P1-2** silver 三类偏差） | 否：P1-2 在 r50 新 200ms solo 真值上做同刻修复；P1-4 待 **P5-7** 决策（先排除 Unity 随机种子假周期）后复核；按 §9.3 不硬压 alpha、不造系数、不为 IoU 做特例回退 |
| 30 | **全量世界坐标手性转换未完成（r47 新增）** | r47 只转了相机 `position[0]/target[0]`。全库 17728 系统中 **3938 个（22.2%）`worldPos.x/localPos.x ≠ 0`**、818 个 vfx 中 668 个相机 x≠0、33 个 target.x≠0；物体/发射器 X、旋转欧拉角、`velocityOL`/`shape` 的 x 分量、mesh 顶点均未转。数学上「只转相机」对 x=0 场景精确，对 x≠0 场景仍有 `1.906·p.x` 量级残余 —— 实证 rpw 5 时刻 A/B 净改善 +3.82%，但 **t=0.2 有 1/5 时刻轻微变差**（`diffPx 178708→181433` +1.5%、`IoU 0.3106→0.2920`）。完整转换需逐字段（旋转/速度/shape/mesh）Unity 真值取证 | 高（影响全库 22.2% 系统的位置语义） | 是：需 Unity 侧补「非零 X 物体 + 旋转」的 solo/QuadProbe 真值，判欧拉角与速度分量的镜像规则；**按 §9.3 不凭猜测扩面、不造系数** |
| 31 | **非 UberFXSG shader 的材质槽未实现（r49 第二轮 / P1-2 新增；归 `ROADMAP.md P3-1`）** | `silver_shootingstar` idx6 `Clair_Smoke_Galaxy` 材质是 `Piloto Studio/Uber Cubemap`：`tex=null` / `mainTex=null`，颜色源在 `texSlots._Cubemap=Cubemap_Galaxy_Orange`，alpha 源在 `alphaOverride=tex_WispySmoke01_8x8`，`kw` 只有 `_USESOFTALPHA*`（**无** `_USEALPHAOVERRIDE`）。**全 `src/` 0 处 `Cubemap` 消费端**；`unityDocFromApi.ts:963` 对无 `tex`/`mainTex`/`_BaseColorMap` 的材质得到 `textureId=''`，`:1004` 的 `useAlphaOv` 又因缺 keyword 不绑 `alphaTexId` → 无贴图无遮罩的 quad 被 `startColor=[0.655,0.851,0.815]` 铺满，渲染成 **56618 像素的硬边青色方块**（Unity 8 帧无此形状）。全库扫描 684 份 api dump / 16282 材质：`Uber Cubemap` **65 材质 / 38 preset**、`Uber Matcap` 42 材质、**657 材质无 `mainTex`/`tex`**；主 shader 分布 `UberFXSG 15583` / `PBR FX 323` / `Piloto Warp 261` / `Uber Cubemap 65` / `Uber Matcap 42`。这是「未实现」不是可调系数，cubemap 反射采样需 shader 侧消费端 | 中（影响 38 preset 的材质形状语义） | **✅ 大部分闭合（r59）**：`_Cubemap` 颜色槽 + `_AlphaOverride`（绕过 keyword 门控）已消费，silver idx6 solo 30/30 改善、`meanAbsDLum 0.04376→0.00049`、`cyanPx 30f 1,714,632→18`、`?legacyCubemap=1` 回退（§14.39）。残余 `Uber Matcap` 42 材质（mainTex 正常、无真正 Matcap 槽）转 P3-1 |
| 32 | **`alphaIsTransparency` 贴图的有效 alpha 语义未消费（r52 新增 / P1-2 idx10；✅ 本轮已闭合）** | Unity `TextureImporter` 在 `alphaIsTransparency=1` 且源图 A 通道无形状时按 **Rec.709 灰度重建 A**；导出端 `tools/unity-sync-textures.py:151-156` 对同一类贴图另存 `<name>_mask.png`（`amax-amin<=8` 时把亮度搬进 A），但 `public/unity-presets/textures-index.json` 大量条目**漏标** `alphaSource:'gray'`（781 张中 597 张 `A 恒定 + RGB 有形状`，仅 34 张已标）。产品把 `A=255` 的原始 PNG 直接上传，additive `SrcAlpha/One` 下 `delta = A×RGB = RGB`，Unity 是 `lum(RGB)×RGB` ⇒ 可见区域偏大 `1.62×`。实证：`silver_shootingstar` idx10 `StarFlare_1.png` A 恒 255、`_mask.png` 的 A 为灰度 `corr(lum,A)=0.9997`；运行时贴图 A/B `base bboxW 0.79004` / `gray 0.46777` / `mask 0.46875` / Unity `0.46582`。**修复**：`src/core/textures.ts` 按导出端同一判据（`aMax-aMin<=8 && rgbMax-rgbMin>8`）在解码后一次性把亮度写进 A（`deriveGrayAlpha`），收窄到 `alphaIsTransparency=true` 的 83 张、不波及 597 张；`?legacyAlphaFromGray=1` 回退。200ms idx10 `meanAbsDLum 0.03526→0.00185`、`worstScore 1.09405→0.15082`、20/30 改善 0 变差，A/B legacy 4×30/30 逐位吻合、门禁全绿（`pipeline-cutover.md §14.32`）。**残余**：idx12 亮度/面积 16×（P1-5）、idx6 `Uber Cubemap`（P3-1 / 缺口 31）与 full 空帧错配 17 ticks 均不属本缺口 | 中（全库 83 张贴图的可见 alpha 轮廓；影响 38+ preset 的星芒/噪声层形状） | 否：语义来源为 Unity `alphaIsTransparency` + 导出端 `_mask.png` 规则，判据为 r50 已补的 200ms solo 真值；**按 §9.3 不写拟合系数、不写盘、不改索引、不擅自扩到 597 张** |
| 33 | **原生 Mesh + Local/World 的 `meshBounds` 运行时真值几何未消费（r53 新增 / P1-5；✅ 尺寸链已闭合，亮度/颜色/位置残余转 P1-7）** | `silver_shootingstar` idx12 `Clair_Coaster_Offset` 是 `RenderMode.Mesh` + `align=Local(2)` + `pivot=[-0.5,0,0.88]` + `lengthScale=2` + 真实网格 `Soulercoaster_Twirl_Volumetric`。Unity 探针 `meshBounds` = `size [1.183869,1.209144,1.365735]` / `min [-0.576601,-0.537663,-0.103124]` / `max [0.607268,0.671481,1.262611]` 是**已含 pivot 锚点的运行时包围盒**。bin 几何按 `u=1.365735` 缩放后 X/Y 已逐位吻合，只有 Z 差 `+1.2018`＝`pivot.z(0.88) × meshBounds.z(1.365735)`（决定性算术，非拟合）。旧实现三处重复计数：`quarksBridge.ts:1903` 把 pivot 写成 `[pivot[0],pivot[1],0]` **丢弃 `pivot.z`**；`transformedMesh()` 用 `(pv-0.5)` 三轴归一化平移（沿 X 推走 `-1.3657`、沿 Y `-0.6829`）；`nativeMeshDecal` 豁免只锁 `align=Velocity`，漏了 `Local/World`，于是 `lengthScale=2` 又沿 Z 拉 2 倍。Mesh 顶点着色器是 `local_particle_vert.glsl.ts`（`size` 直接乘进 `mat4`），粒子 dump 显示 11 个粒子位置全部重合 `(0,1,0)`、`size 0.479~0.966` ⇒ bboxW 2.5× 不是粒子分布/startSize。三轮运行时 A/B：贴图/遮罩 9 变体证明颜色链已消费（`instance color` 恒 `[0.75,1,0.994,0.881]`）、`cyanColor` 改 buffer 不上传（`diffPx=0`、变体作废）、`aoR`/`aoMask` 只降亮度不改形状；几何剥离 9 变体证明 `geoUnity` 的 bbox 跨度逐项等于 `meshBounds.size`；Unity 真值几何 9 变体证明 `geoCorrect` 把大 S 飘带收敛为紧凑线圈。**修复**：`alignedToUnityBounds()` 按 `size` 逐轴缩放 + 平移到 `min`，不叠 `lengthScale` / 归一化 pivot 平移；收窄到「原生 Mesh + Local/World + 完整 `meshBounds` + `pivot.z≠0`」的 **103 层**（全库 `Mesh+Local/World` 2874 层，其余保持 r42 行为）；`?legacyMeshLocalBounds=1` 精确回退。200ms `r53fix-product` vs `r53fix-legacy`：idx12 **30/30 改善 0 变差**（`meanDiffPx 187882.7→55678.3`、`meanAbsDLum 0.05292→0.01642`、`worstScore 1.51515→0.69796`、`O/U cover 16.328×→4.399×`、`bboxW 2.504×→0.767×`、`bboxH 1.873×→0.982×`、`meanLum 3.305×→1.715×`）；full 30/30 改善（`meanDiffPx 382527.4→311379.1`）；idx06/idx10 **30/30 逐位不变**；A/B legacy 4×30/30 逐位吻合；门禁 `vue-tsc 0` / `qa-trace 1905 行 diffs 0` / `vite build ✓223 modules`。**残余（→ P1-7）**：`cyanPx U 1411 / O 0`、`peak≈1.0` 白饱和、`cover` 仍 4.399×、**`meanIoU 0.2225→0.1836` 退化**（屏幕位置偏移）、线圈朝向为横向 S 圈而非 Unity 圆环、Unity 尾段空帧而 Web 仍非空；视觉 `tmp-r53/r53-verify-sheet.png` 坐实形状从「3~4 条大 S 亮飘带」收敛为「单个紧凑螺旋线圈」但仍偏亮偏白偏左。按 §9.3 不用 `brightness`/`alphaGamma`/拟合系数凑视觉、不扩面到 2874 层、不隐藏层 | 中（103 层原生 Mesh 几何锚点；silver idx12 尺寸链已闭合，余亮度/颜色/位置/时序） | 否：尺寸链判据为 Unity `meshBounds` 真值 + r50 200ms solo；P1-7 需逐层定位 `_AlphaOverride` `ChannelPickerAdd 3L` 饱和 / 顶点色与亮度乘子 / mesh 朝向 / 发射时序真值 |
| 34 | **silver idx12 Unity UberFXSG 输出链 / 色彩空间 / ×7 饱和判据缺失（r54 新增 / P1-7 → P5-8；⛔ 阻塞）** | r54 在 r53 已修正的几何基线上做 12 变体运行时 A/B：遮罩 `aoR`/`aoMask`、主贴图 `mapMask`/`mapWhite`、混合 `additive` 只把 `cover` 在 2.97~4.08× 间小幅移动，形状与 `cyanPx=0` 不变 ⇒ `ChannelPickerAdd 3L` 饱和 / 主贴图 alpha / 混合模式均非主因；`gradientOf()` 走 `colorLife` 分支直接 `return Q.Gradient`，**不读 `brightness`** ⇒ 兜底 1.4 假设推翻。像素判据：Unity `meanRGB=[74,86,88]` / `all>240 frac=0` / `lum p99=0.833` / `cyanPx 2786` vs Web `[152,152,153]` / `0.08` / `0.988` / `0`。Unity 硬判据 `docs/unity-probe/custom1-streams-silver.json`（新建 `Assets/Editor/Custom1StreamProbe.cs` 读 `GetActiveVertexStreams`）实证 idx12 `streams=[Position,Normal,Color,UV,Custom1XYZW]`、`c1x=Constant 6 / mult=1`，HLSL L960-970 `×(IN.uv0[2]+1)` ⇒ **×7 是 Unity 真值、不能删**（`noCustom1` 让 `cyanPx` 回来但属删真值，不采信）；`shape=Sphere radius=0.0001` / `rate=5` / `lifetime 1~6` ⇒ 11 粒子重合是真值（`oneParticle` 指标最优但等于砍真值）；`startRotation=TwoConstants[6.283185,0]` 已正确消费（10 个粒子四元数角度 23°~275°），形状差异属 RNG / P5-7。**剩余矛盾**：Unity 在 ×7 下零饱和像素，与 Web 输出链不等价，需 Unity 侧 Surface 输出 / 色彩空间 / blend / 光照探针判据。`rotX`/`rotY` 的 `bboxIoU` 提升是 bbox 覆盖放大（`bboxW 1.65~1.73×`），按「必须看视觉形状」不采信。r54 **`src/` 零改动**、门禁全绿 | 中（silver idx12 `cyanPx` / 白饱和 / `meanIoU` 退化的最终判据） | **是**：需 Unity 侧 `UberFXSG` Surface 输出链与 RT 色彩空间真值；按 §9.3 不删 Custom1 真值、不砍粒子、不写 `brightness`/`alphaGamma`/拟合系数凑视觉 |
| 35 | **`emission.maxParticles`（活跃粒子数上限）未消费（r55 新增 / P2-2 前置；✅ 本轮已闭合）** | `unityDocFromApi` 把 `s.maxParticles` 写进 `doc.emission`，但 `engine.ts:809` 调 `buildQuarksSystem` 不传 `opts.maxParticles`，`quarksBridge.ts:2030` 写的 `rendererSettings.maxParticle` 在 vendor 里是死字段，`ParticleSystem.spawn()` 无上限（buffer 容量自动翻倍）。Unity `maxPS=20` 的 rpw idx21 Web 模拟出 72~122 粒，cover 过冲 4× 主因之一。修复：`engine.ts` 传 `maxParticles` + `?legacyMaxParticles=1` 回退；`ParticleSystem.spawn()` 按 `rendererSettings.maxParticle` 截断（达上限不发新粒子、不清存活粒子，未写时不截断）。全库 120 presets / 604 层 `maxPS<1000` 命中。200ms A/B：rpw idx19/idx21 8/8、full 25/25 逐位，holy 30/30 净影响零、silver 30/30 逐位不变；idx21 粒子 72→20、cover 4.07×→3.25×。见 §14.35 | 高（所有 `maxParticles<1000` 的层） | 否：Unity api dump 已有真值 |
| 36 | **非 ramp 材质的 `_Desaturate`（主体通道拾取去饱和）未消费（r60 新增 / P3-1；✅ r61 已解决）** | HLSL L866-870 先在主体贴图通道拾取后做 `S = Saturation(pick, 1 - _Desaturate)`，该 S 同时喂 **ramp 三色带的 t** 与**非 ramp 的 detail 基色**。r58 曾按「全库 `_Desaturate` 恒 0」略过，r60 全库扫描推翻：**431 个非 ramp 材质 `_Desaturate>0`**（ramp 142 材质另有 42 个非 0，已在 r60 消费）。修复：`materials.json` 侧表按材质名 merge（`mergeNonRampDesat`）+ `UBERFX_DESAT` define + shader 通道拾取后 `mix(vec3(lum), chRGB, 1-ds)`。`?legacyDesat=1` 回退。静态验证全链闭合。见 §14.41 | 中（431 材质颜色饱和度） | ✅ 已解决 |
| 37 | ~~idx17 `u≈0.1` 区间幅度残余（r76 新增 / P1-8）~~ **✅ r77 闭合** | **根因**：`settleAgeState()` 只改 JS 粒子对象上的 color/size，实例属性却由 `BaseSpriteBatch.update()` 在渲染前 `collectVisibleSystems()` 一次性写进 `instanceBuffer`，`seekQuarks` 结算后没让 batch 重写 ⇒ 落点帧画的是滞后一个步长的 alpha（t=0.2 的 u=0.1 被画成 u=0.0833=0.848，0.1889×0.848≈0.160 与实测 0.1637 吻合）；修法＝settle 后逐 batch `update()`（只重建 buffer，不推进模拟）。`sizeOL` 嫌疑撤销（Unity 30 帧 `bboxW` 在 u=0.1→0.9 恒定 0.162/0.187 ⇒ 运行时未套 sizeOL，我方 size 恒 9.34 本来就对）。`?spriteSizeCal=1` 下 30 帧七项指标与真值逐帧全等，默认 0.77 只剩几何 ×0.77（→ 缺口 38）。**原始记录**：P1-4 闭合后整数秒与新生帧的**可见粒子数**已与 Unity 一致（state A 1 粒 / state B 2 粒，peak 0.1886 vs 0.18893），但首帧 `t=0.2` 单粒子 peak 仍 0.1637（Unity 0.18893，−13%）、各新生帧（`u≈0.1`）0.3318（0.35145，−5.6%）；逐帧粒子快照 `size` 恒 `7.192`，Unity `startSize 9.34`。`alpha` 链已排除（`settleAgeState` 后实测 1.0），下一嫌疑是 `sizeOL`（Unity `keys [[0,0,0],[1,1,1]]` + `curveMultiplier 1`）是否被 `size3D=false` 旁路。判据齐备：`docs/unity-ref/holy_trail_solo_seedcheck/`（30 帧 + times）+ `docs/unity-probe/particles-holy-seedcheck/holy_trail-particles.json` + `.qa-r76/holy-web-solo-fix/web-particles.json` | 高（已闭合） | 否：判据已闭合 |
| 38 | **`SPRITE_SIZE_CAL=0.77` 是全库拟合系数（r77 新增 / P2-7）** | r68 把 `quarksBridge.ts:260` 的 `SPRITE_SIZE_CAL` 默认成 `0.77`，作用于**所有**粒子系统 startSize 三轴。r77 用 idx17 solo 30 帧做决定性对照：`?spriteSizeCal=1` 时七项指标与 Unity 逐帧全等（state A `peak 0.1889 / cover 0.0206 / bboxW 0.162`、state B `0.3515 / 0.0271 / 0.187`），默认 0.77 时几何精确等比 ×0.77（0.162×0.77=0.1247）⇒ 对该 billboard 层系数是纯误差。r57 的原始依据（rpw idx08/20 cover×1.48 / bboxH×1.27）是**翻页 TAS 层**，且同轮已自证 `idx15 FuzzAlpha`（非翻页）base 偏小、乘 0.77 更差；r57 后续归因指向 `_AlphaOverride` 遮罩通道强度而非尺寸 | 中（全库 sprite 层几何） | 否：需按层类抽样 Unity 同刻 solo 帧（翻页 / billboard / mesh 各 2–3 个）后二选一——删系数或收窄到翻页层；**不得只凭一层翻默认、不得新增拟合系数** |
| 39 | **holy_trail 层内超量：idx4 `FuzzAdd_Soft`（Stretch + size3D）/ idx18 flipbook smoke（r78 新增 / P2-8）** | 同机位同 seed、`?spriteSizeCal=1`、t=1.0 逐层 solo：`idx4` cover **0.0983** / bbox **0.311×0.437** / peak 0.3493 vs Unity **0.0117–0.0145** / **0.115×0.134** / 0.3490（同 `Default-Particle` 贴图、同 startSize 8、peak 相同 ⇒ 面积差在 quad 尺寸而非 alpha）；`idx18` cover 0.0389 / bbox 0.271×0.276（Unity 粒子级 24 粒 size 3.70 a 0.318）；`idx17` 0.0206 **= Unity**，其余 16 层 ≤0.0075。doc：idx4 `render.mode=1(Stretch) align=View velocityScale=0 lengthScale=1 size3D=true sizeY=20.34`，idx17 `mode=0 size3D=false`。屏高换算 ≈19.4 世界单位（≈sizeY）、宽 ≈13.8，Unity 约 5–6 单位近方形；`?legacySoftSize=1` 更差（0.212×0.538）已排除。idx4 单层占我方全幅 holy cover 一半以上 ⇒ 这就是 `SPRITE_SIZE_CAL=0.77` "看起来有用"的原因。备注：在 0.02255 单位/像素（cam 9.0909,5.4545,32.8277 → 0,0,4.04, fov46, 1024²）下换算 | 高（holy 全幅首要误差源 + 阻塞 P2-7） | 否：`docs/unity-ref/holy_trail_solo_cam46/byIndex/idx04_FuzzAdd_Soft/`（8 帧）+ `particles-holy-seedcheck` 已够；下一步是 idx4 单层 30 帧四元组（粒子数 / size / quad / alpha）对照。**r79 已定性（§14.45）**：真值＝**居中小圆斑**（bbox 0.116×0.136、质心 (451,475)，相机把发射器 (0,0,10.64) 投到 (414,567) 与真值同区 ⇒ 相机/落位无误）；我方＝**朝相机拉 20.34 单位的 edge-on 斜楔**（0.315×0.448、质心 (111,754)、下缘出画）。候选② sizeOL 撤销（Unity 8 帧 size 恒 8、bbox 只随亮度 0.115→0.128 脉冲）；候选③ `_AlphaOverride` 撤销（该层 `alphaOverride=null`、两侧 peak 0.349/0.3493 一致）；候选① 坐实到字段：**`velocityOL`（z `constant 0 / max 0.11`）使我方速度 `vel=[0,0,0.011]`、`lenScale=0`**，`0.011 > ZERO_SPEED_EPS(1e-4)` ⇒ 真拉伸分支、长轴 `+Z` 朝相机、长度 `sizeY×lengthScale=20.34`。反向验证：`?legacyZeroSpeedStretch=1` 该层确实变化（diff bbox (0,326)–(626,1024)、maxdiff 85）。已落默认关闭 `?zeroSpeedQuad=1`（零速→居中 `position.xy*size.x`），默认渲染逐位不变；**未设默认**，缺「Unity 方形 quad 真实边长」判据 ⇒ 下一步用 `-vfxMatProp` 换纯白贴图出剪影 |
| 40 | **原生 `particles.ts` 实例化路径与 quarks 双路并存，且原生侧实例数据是坏的（r79 新增）** | Unity 导入层对同一系统**同时**建 `rt.qs`（quarks 合批 `VFXBatch`）与 `rt.particle`（`src/core/particles.ts` 自研实例化：4 顶点 `ShaderMaterial`，属性 `iPos/iVel/iColor/iSize/iRot/iStretch/iSeed/iProg/iTile`，uniform `uAlign/uFlat/uLocal/uVertical/uAspect/uTime/uAxis`）。受控实验（`cap-ab.mjs`，同刻同机位 idx4）：**隐藏原生 mesh 与「两条都画」像素完全一致**（cover 1.6286 一致到 4 位）⇒ 当前可见像素全部来自 quarks，原生不贡献。但原生实例数据是坏的：idx4 与 idx17 的 `iPos[0..2]` 读出 **NaN**（其余槽 0），`iSize` 系统性 ×0.7303（idx4 `5.8424 = 8×0.7303`、idx17 `6.821 = 9.34×0.7303`）。两条隐患：① 谁按「双通道叠加」去调 quarks 就会被 NaN/0.73 带偏（r79 一度因此误判「改错 shader」）；② 那 221 顶点 `MeshBasicMaterial` 的 trail mesh 与 4 顶点 ShaderMaterial 的归属需一并厘清。注意 `Array.from(Float32Array)` 的 NaN 经 `JSON.stringify` 变 `null`，看到 null 先怀疑 NaN | 中（不贡献像素，但污染归因） | 否：`?zeroSpeedQuad`/`cap-ab.mjs` 已在 `.qa-p28/`；修法二选一——原生路径对 `kind==='particles'` 停建并删代码，或补齐 `iPos` 计算并明确「谁负责画」 |

> **r43 对缺口 22/23/24/25 的状态更新**（详见 `pipeline-cutover.md` §14.22）：
> - **22 主目标达成、残余未闭合**：C 路发现 `RENDER_MODE[1]='billboard'` 字符串导致 **2826 个 Stretch 层被分流成普通 BillBoard**（`size3D` 的 `startSizeY` 被 `particle_vert` 当成 quad 屏幕高度），改读 `render.unityMode` 后 `holy_trail` cover `.1268→.0400`（Unity .0246）、bboxH `.556→.229`（.180），视觉从「蓝竖柱 + 带黑点花环」回到单个白光球。但 `silver_shootingstar` 命中 0 层、超量仍在（.2760 vs .0223），holy idx17 约 2× 面积 + 5× 亮度，需 Unity 侧软粒子 fade / `Default-Particle` 内置贴图 alpha 真值（§9.3 禁止硬压 alpha）。
> - **23 部分改善**：tile 裁切链改为 uniform 值驱动 + `?legacyTileAtlas=1` 回退，`diffPx` 860973 证明生效，但 rpw 深棕放射花瓣**仍未消失**，判据层 idx08/20 未归位。
> - **24 部分改善**：零速 fallback 已建模（长轴本地 -Z、长边 `size.y*lengthScale`、短边 `size.x`），eps 修正后 rpw cover 过冲 `.0822→.0521`（Unity .0535）、大橙火焰消失；但 rpw idx19/21 逐层幅度未复核，velocity 口径差另立缺口 26。
> - **25 已改未验**：`align=Velocity` 的 Mesh 层改走「+Y 长轴对齐速度」、不套 `lengthScale` 沿 Z 拉伸（162 层 / 73 preset），`mesh` 开关 diffPx 111111，形状未逐层复核，建议 Unity 侧补 `QuadProbe -vfxSoloIndex 3,6,11`。
> - **A/B 纪律**：`?legacyTileAtlas=1` 自身对非图集层引入 embers 57065 / vortex 113431 diffPx；「4 开关全回退」与 r42-AFTER 有 455308 diffPx（A 路无开关的 feather 等价性改写，七指标差 ≤0.001）。逐项归因一律以 **base vs 真实 r42 基线帧** 为准；产品路径 `base` 在 embers / vortex 与 r42 基线 **逐像素 diffPx=0**。
>
> **r46 对缺口 22 / 28 的状态更新**（详见 `pipeline-cutover.md` §14.25）：
> - **22 主根因坐实并修掉**：灰白亮晕不是「soft 层 alpha/尺寸口径」，而是**全库级 Custom1 配对语义错误** —— 离线侧表 `is_effective()` 过滤丢下标（`holy_trail` 19→12 条），消费侧 `mergeCustomData` 用出现序同名桶 + `Math.min(i, cand.length-1)` clamp，把 `FuzzAdd_Soft` 的 `x=250` 静默复用给 idx7/idx17（Unity 全量真值这两条本应 `enabled=false / x=0`）。暗蓝 `×(250+1)` → clamp 成灰白。同会话 A/B 坐实因果：A peak **0.9538** 灰白 `[243,243,246]` / B（清零 xTable）peak **0.1592** 暗蓝 `[23,38,118]` / diffPx **42906**。全库 **110 个 preset** 存在同名桶压缩。
> - **修复**：数据侧全量 + `idx` 重跑 683 侧表（17343 系统、683/683 `idx` 连续）；消费侧按 `idx` 精确配对、结构性可信时不逐条 name 硬校验（9 条 YAML/dump 字面差异）、旧格式去掉 clamp；`?legacyCustomPair=1` 精确回退；`tools/qa-trace.mjs` 门禁同源。
> - **验证**：19/19 系统 idx 端到端参数全等；200ms **30/30 时刻** diffPx 与 score 全部改善（`meanDiffPx 75008.8→62846.8`、`worstScore .22806→.13998`、`meanAbsDLum .00898→.00368`）；legacy `75008.8` 与 r45 基线「≈75009 恒定」逐位吻合 → 改善来自语义修复而非拟合系数。`vue-tsc` 0 / qa-trace 1905 行 diffs 0 / `--verify` **414/414** / build ✓223 modules。
> - **影响面（缺口 28 追加）**：Custom1 配对是全库级修正，110 个含同名桶压缩的 preset 在新 Custom1 基线下像素变化，其 r45 之后重建的基线部分失效，需重新逐层取证；不含同名桶的 preset 逐像素不变。幅度/形状残余 → **缺口 29**。数据侧另登记 4 处异常（未自行修复）：`demobase`（侧表 0 / api 365）、`arpg_poison_arrow_rain_with_cast`（17/37）条数不等、`sm_chest_wooden_e_withcoins` 空、`5_epic_red`/`blood_curse` 共 9 条 name 字面差异。

## 9. 踩坑与死路清单

### 9.1 slug / ID 配对

- prefab 名带编号前缀（`4_aoe_spear_sword_blue`、`1_character_speed_buff_loop`）→ 按 effect id 直配 api dump 判空，10 个编号后缀 preset 被误判无 dump → 解析规则先 direct 命中、再 strip `^\d+_` 序号前缀；r29 已补 10 份 dump 并在 manifest 按 GUID 显式映射，不再靠前缀猜测。
- solo 选层用 `o.name === soloName` 精确匹配 → 传 `Smoke_loop`、`Shockwave` 这类前缀子串时整篇被隐藏，渲出 16KB 空图，旧"这层是空的"结论全部作废 → 已改包含匹配（`indexOf >= 0`），单层诊断才可用。

### 9.2 QA 比对与确定性

- 比对 URL 缺 `?seed=` → RNG 未隔离，跨进程出现十万级 `diffPx`，曾被误归为 SwiftShader/GL 上下文既有偏差 → 跨进程比对必须显式 `?seed=1234`；qa-square / qa-seed-state / qa-seed-frames 默认追加 seed，缺 seed 的 stash 对照不能作为环境偏差证据。
- 给网格加 cm→m 的 0.01 缩放 → `parseMeshBuffer` 早已按包围盒把网格归一到 1 单位，再乘 0.01 丝带直接消失 → 已回滚；包围盒缺失按 1，不猜 0.01 系数。

### 9.3 颜色与 alpha

- `alphaGamma=3` 直接压暗贴图 alpha → 丝带噪声纹理本就偏暗，gamma 一抬整层塌下去 → 回滚到 1。
- 用 `brightness` 手调凑亮度 → quarks 渲染路径根本不读 `doc.brightness`，此前 0.22 / 2.0 / 3.2 / 7 等补丁完全没生效 → `brightness` 全部归 1 中性值；亮度只能来自 api HDR 颜色 / 材质色带或场景级 bloom，不用手调亮度补。
- 贴图选择正则写成 `/distort|noise/` → 把本来就是主贴图的 `Tx_Noise_35` / `Tx_Noise_31` 网格层误当扭曲图丢掉，替换成纯白实心壳 → 已改成只排除 `distort`。

### 9.4 几何与缩放

- `gravity` 标量直接 `.some()` 判空 → Unity gravity 是标量 number，`gravity.some is not a function` 抛 TypeError 打断整批构建，表现为前几层建好、后 4~7 层全空 → 先归一成 `[x,y,z]`，标量按 `[0,-g,0]` 处理。
- `lossyScale` 双乘 → lossyScale 已写进 `object.scale`，`buildQuarksSystem` 里又乘一次，实际尺寸 ×4（2×2）→ 去掉重复乘，白斑缩小一半后画面结构才第一次对上 Unity。

### 9.5 相机

- 相机钳位 `maxDistance=60` → `aoe_spear_sword_blue` 编写机位距离 110.73 被 OrbitControls 钳到 ≈60，target/fov 正确但大件被截成满屏竞技场 → `applyCamera()` 按编写机位到 target 的距离 `authoredDist` 自适应放大 `maxDistance=Math.max(60, authoredDist)`，不把 60 写死调大。

### 9.6 性能与磁盘

- C 盘 ENOSPC（`system_error=28`）→ 命令脚本临时文件写不进、shell 不可用，门禁无法复跑 → 先释放 C 盘空间，再补跑 typecheck / build / qa-trace。
- Unity 编辑器占工程 → 遗留挂起批处理 `Tuanjie.exe` 与 `D:\unity-editor\projects\VFXRef\Temp\TuanjieLockfile` 残留，新批渲阻塞或锁残留报错 → 跑批渲前先杀残留进程、删锁文件；启动器先返回但编辑器子进程可能仍在冷启动，退出后须按 600s 双条件轮询确认无进程、无锁再收尾（120s 早退会误判残留并带死子进程）。

## 10. 下一步建议（前 3 件）

> **【r99 当前指针】** **idx4 白核改判：BaseColor 侧被证明不可能到 255，白色只能来自「同一像素被画约 2.4 次」**（详见 `ROADMAP §8.r99`）。
> ① 先证明材质夹具有效：`-vfxMatProp "_MainTextureChannel=0:0:0:0"` → 整帧全黑；因此四条 `_FRESNEL=1 / _USERAMP=1 / _USESOFTALPHA=0 / _USEALPHAOVERRIDE=1` 的「零变化」是真的零影响——这些是残留死 float，分支由 keyword 控制。新增 `-vfxMatKw "+K,-K"` 到 `BatchRenderVFX`。
> ② 三条排除已结案：Ramping（`_WhiteColor/_MidColor/_LastColor` 改绿零变化）、uv0.z 乘子（解码后中位 0、p95 2.98 ⇒ `×(uv0.z+1)=1`）、detail 加色（通道改 `1:1:1:1` 会撑大 bbox 说明接线活着，但默认 `(0,0,0,0)` 贡献为零）。
> ③ 顶点色真值：vColor 中位 `(0.086,0.157,0.53)`，R/B=0.16、G/B=0.30 **恰好等于 Unity 最暗带色比** ⇒ 暗部是本色、亮部才被抬白；而 BaseColor=白tex×vColor ⇒ 单次绘制上限 0.53，**到不了 255**。
> ④ 决定性读数：同帧 `_DstBlend=10`（alpha 混合）后 meanLum .0048→.0020、peak 1.0→0.635、bbox 不动 ⇒ 同一像素被画 **≈2.4 次**（`cam.Render()` 只调一次，L1593）；逐通道增益 R9.5/G6.3/B3.9 随通道值递减＝叠层+8bit 截断的签名。
> ⑤ **白核结案（r99b，推翻 r98 的"向白混合"）**：`_SrcBlend=1`（忽略 alpha 直接加色）后 quad 内部**整片 255**，而基线同点仅 (35,52,101) ⇒ fragment 颜色本身远大于 1，白核是 **8bit LDR 截断**。
> ⑥ **r99b 已撤回（见 r99c）**：`[VSTRM]` 实测 idx4 顶点流只有 `Position,Normal,Color,UV`，**没有 stream 给 uv0.zw 供数** ⇒ uv0.z 在管线里是 0，r99.9 的 0/2.94/≥50 是换调试材质后的伪值。`(1+uv0.z)` 不是缺口。
> ⑦ **保留的两条硬事实**：① `-vfxBg "0.0157..."`（0–1 浮点）角落读数正好 4 ⇒ 单帧清屏，**排除 RT 累积**；② `_SrcBlend=1` 后 quad 内部整片 255、最外缘仅 `(0.067,0.114,0.31)` ⇒ **fragment 颜色内部 >1 且随位置强变化**，alpha 只负责形状。
> ⑧ **下一刀**：给 `UvProbe.shader` 加"采样主贴图"档（`_ProbeCh>10`）并在批渲器换材质时拷贝 `_MainTex`，先确认 Default-Particle 的 RGB 中心是否为 1.0；剩余候选是 erosion（`_Disolve_Fade_Range=(-0.25,1,0,0)`）与 pre-exposition。
> ⑨ **r99d 二次自纠（必须读）**：`Lows/Middles/Highs` 的 override ref 就是 **`_LastColor`/`_MidColor`/`_WhiteColor`**，ramp **是活的**；r99.2 判"关"是因为只看了亮度聚合。RGB 复查核心：基线 (199,225,255) → `_WhiteColor`=绿 (188,217,255)、`_MidColor`=绿 (196,222,255)、`_LastColor`=绿 (200,226,255)。
> ⑩ **`_DstBlend=0`（Src=One/Dst=Zero）可隔离单次 draw 的颜色**：核心 `(221,138,22)` **暖橙**、边缘 `(13,24,82)` 蓝 ⇒ 白核 = **ramp 暖色（中心）+ 蓝色底色（外圈）加法叠加**，不是 HDR 倍率也不是向白插值。
> ⑪ **方法学（全局）**：`qa-perframe.py` 只有亮度/覆盖类指标，**色相变化会隐形**；凡"零变化"判据必须复查核心像素 RGB。r99.1 那四档"逐位相同"是亮度层面的，色相未复核。
> ⑫ **下一步**：查清同一层里为何同时出现 ramp 暖色与非 ramp 蓝（候选：`IsFrontFace` 双面两分支被不同三角取到 / 两次绘制），并在 `tile_fragment.glsl.ts` 补三段色带。
> **【r96 历史指针】** **t=0.2「偏窄」结案：单 seed 噪声，不是语义缺口**（详见 `ROADMAP §8.r96`）。
> ① seed 扫描（1/7/42/2026 + 旧 1234）在 t=0.2：cover .0037–.0065、bbox .074–.101；**Unity .0059/.098/.094 落在带内**，`seed=42` 逐项复现。
> ② 因此 r93.3/r94.8/r95.x 的「年轻粒子段偏窄」全部降级为噪声；已排除的六条（贴图/mip/uv/格号/quad/遮罩窗口）不必回滚，但也不再作为修复目标。
> ③ t=0.8（19 片）seed 带仍 ±15%，maskMean 系统偏高 ~+8% ⇒ 真残余是「整层略亮」，不是形状。
> ④ **新纪律**：单帧 A/B 不许用单 seed 定语义——先跑 3–4 个 seed 看极差；Unity 在带内＝噪声不修，出带且同向＝才算缺口。
> ⑤ 下一刀回到 P2-8 的实体项：idx4 `FuzzAdd_Soft`（mode=1 Stretch、size3D=true、sizeY=20.34）单层 cover 0.0983 vs Unity 0.012–0.015，超量 7×，它才是阻塞 P2-7（`spriteSizeCal=1.0`）的那一项。
> **【r95 历史指针】** 遮罩窗口尺度扫描（aoZoom）与 quad 缩放退化，均不采纳；Unity CO alpha 三键 (0.002,0)(0.098,1)(1,0) 与我方 preset 的 (值,时间) 存法一致，桥接读法已核对无误。
> **【r94 历史指针】** Unity `_AlphaOverride` 已证同源（2048/DXT1/12 mip/sRGB/ST 1,1），`[PXEDGE]` 证 `quadEdge == curSize`。
> **【r93 历史指针】** **遮罩五条全排除，缺口落在「遮罩 uv 窗口尺度」**（详见 `pipeline-cutover.md §14.60` + `ROADMAP §8.r94`）。
> ① Unity `_AlphaOverride` 已导出（`AlphaTexDump.cs`）：2048/DXT1/**12 级 mip**/sRGB/ST(1,1)/meanR .2214，与我方 4096 图集同源 ⇒ 不是「另有一张图」。
> ② mip 排除（BOX 降到 105/140/70，外缘 0.797→0.79）、`?aoMips=1` 在 t=0.2 零变化；uv 变换排除（真实/调试路径 72×63 逐像素同级）；25 格内容占比 0.390–0.422 也排除。
> ③ `QuadProbe` 新增 `[PXEDGE]`：`quadEdge == curSize`（3.576 / 4.491），**没有 1.2 倍四边形因子**；`depth=35.42 fov=46`。
> ④ 量化：`?spriteSizeCal=1.22` 让 t=0.2 逐项贴住 Unity（.0059/.0029/.0042/.090），但 t=0.8 超标（cover .0119 vs .0085）⇒ 不是恒定缩放，**未采纳**。
> ⑤ 下一刀：fragment 加 `?aoZoom=<f>` 单变量扫 1.00/1.15/1.25/1.35（t=0.2 与 t=0.8 同时看），并 dump Unity 顶点 `TEXCOORD0/1` 跨度确认 alpha map 吃哪路 uv。
> **【r93 历史指针】** **自纠：径向剖面工具是硬编码的，r91/r92 的「外圈」结论作废**（详见 `pipeline-cutover.md §14.59` + `ROADMAP §8.r93`）。
> ① `.qa-p28\radial.py` 把两图路径写死、忽略 argv ⇒ 之前所有「Unity 245/143/80/48/20 vs 我方 231/161/62/20/13」都是同一对旧图。
> ② 新工具 `.qa-p29\radial2.py` 重测（黑底、同机位、1024²）：
> t=0.8 Unity `255/254/240/150/67/26/14/12` vs 我方 `255/249/242/192/74/20/15/—` ⇒ **径向其实很贴**，
> 中段偏高 10~28%、r≥60 齐平，「外圈衰减过陡」撤回。
> ③ t=0.2 才是真缺口：Unity `232/222/171/85/39/18` vs 我方 `230/212/127/39/13/—`（r=30 只有 46%）。
> 而该帧我方 quad 112~137 px、可见仅 76 px（0.60 quad），Unity quad 98~125 px、可见 100 px（0.80 quad），
> vColor.a 与遮罩格子都一致 ⇒ 下一轮查「遮罩在 quad 里的相对尺寸」，用 `?dbgAoTex` + `?alphaGate` 在 t=0.2 上分离。
> **【r91 历史指针】** **idx18 第十轮：发射进位口径 floor vs ceil**（详见 `pipeline-cutover.md §14.57` + `ROADMAP §8.r91`）。
> ① 先排掉最平凡解释：新探针 `[MAIN]` 证 `startDelay=0`、`rate=25 Constant`、`duration=2`、`loop`、`prewarm=False`。
> ② 实测粒子数 Unity 1/4/14/19/24（t=0.04/0.2/0.6/0.8/1.0），我方 ceil 口径 1/5/15/20/25；
> t=0.82 Unity 20 片、年龄 0.02…0.78 ⇒ 最老一片出生于 0.04，相位整整晚一个 1/rate（不是边界抖动）。
> ③ 根因：`ParticleSystem.emit()` 用 `Math.ceil(waitEmiting)`，累加过 0 就生；Unity 是累加到 1 才生。
> 改 floor 后我方 **0/4/14/19/24**，与 Unity 逐点一致。回退 `?legacyEmitCeil=1`；另有 `?subSteps=<1..8>` 实验开关。
> ④ 全幅 t=1.6 A/B：Unity `.0287/.0097/.0277/.3167/.187`，r88 口径 `.0298/.0121/.0302/.3276/.196`，
> r90+r91 `.0283/.0106/.0302/.2780/.196` ⇒ meanLum/bright60 更近，cover 不变，maskMean 变差（如实登记）。
> **下一轮入口**：单层外圈衰减过陡（r=60 处 Unity 峰值 48 / 我方 20，Unity 延伸到 r≈100 我方 85 就断），
> 且与 r89 的「中半径偏高」方向相反 ⇒ 查遮罩/软边形状，不是整体增益。
> **【r90 历史指针】** **idx18 第九轮：sizeOL 是三次 Hermite，不是折线**（详见 `pipeline-cutover.md §14.56` + `ROADMAP §8.r90`）。
> ① Unity 新探针 `[SIZEOL]` 用 `Evaluate` 直接给 21 点真值；`[PARTS]` 补 `st/sl/rl`。
> 键是 `(0,0.579544,outT=0)`、`(1,1,inT=1)`，按 Hermite 展开 `0.159t³+0.2615t²+0.5795`，
> t=0.5→0.6648、t=0.75→0.7937，**与 Unity 21 点逐点相同** ⇒ 切线一直在 dump 里，是我方丢了。
> ② 根因：`quarksBridge` 的 sizeOL 映射只取 `(t,v)`，`CurveFn` 段内线性插值 ⇒ t=0.75 给 0.8949（+12.7%），
> 右尾把尺寸拖到 6.08（Unity 最大 4.491）。
> ③ 修法：`CurveFn` 支持 `{inT,outT}`，两端切线都在时走三次 Hermite（`dx` 缩放回时间域），
> 切线随 `mult` 同比缩放；无切线仍线性（派生曲线逐字节不变）。回退开关 **`?legacyLinearCurve=1`**。
> ④ 结果：逐实例 mean size 4.200→**3.764**（Unity 3.423）、max 5.587→5.394；
> 七指标 Unity `.0056/.0070/.0091/.6055/1.0/.116/.113` vs 我方 `.0051/.0067/.0083/.6062/.975/.111/.109`
> ⇒ 面积从 **1.22× 偏大翻到 0.91× 略小**，bbox 1.13×→0.96×，maskMean 回到 1.000。
> **下一轮入口**：① **20 片 vs 19 片**——Unity 年龄集合 0.04…0.76，我方 0.04…0.80，我方 t=0 多生一片
> （Unity 是「第一个 interval 结束后才生第一片」）。动 emitter 影响全特效，要单独立 ID + 多特效 A/B；
> ② 中半径 alpha 偏高 +30%（r=40 处 .586 vs .449）；③ G 通道低 9%。
> **【r89 历史指针】** **idx18 第八轮：双背景解方程 + 相机手性，一次打掉两个悬案**（详见 `pipeline-cutover.md §14.55` + `ROADMAP §8.r89`）。
> ① **Unity 的 uv0.z = 8.039**（`-vfxUvProbe 1 -vfxUvCh 1 -vfxUvScale 0.1`，A=205/25.5），与我方 custom1.x 8.03 一致
> ⇒ ×9.03 是真语义，r88 的「增益作用对象可能不对」**证伪**。
> ② **双背景解方程**（新开关：Unity `-vfxBg`、我方 `?bg=`）：一层渲黑底+白底，`a = 1−(L1−L0)`；
> 判据「ONE 解释下 src>1 像素 0 个、NORMAL 解释下 370 个」⇒ Unity 是 **One + 非预乘**。
> 核心 src 双方 ≈(0.72,0.87,1.00) **都不是纯白** ⇒ 颜色链没错，r88 的「平白盘」是比较口径错觉。
> ③ **横向质心 102 px 真因 = 相机手性**：Unity 19 片全在 (0,0,-1.01)，Unity 投影 x=458.0，我方 562.0（Y 一致）
> ⇒ 左手系机位在 three.js 里渲成水平镜像。cam x 取反后我方 **458.2**（差 0.2 px）。
> 已在 `qa-layer-shot.mjs` / `qa-solo-grid.mjs` 里对 `--cam/--target` 的 x 取反（`--camNoMirror` 回旧口径）。
> **⚠ r82–r88 的 A/B 全是镜像着比的**：cover/meanLum/peak 不受影响，涉及左右不对称或质心的结论要按镜像重读。
> ④ 同黑底口径：Unity .0056/.0070/.0091/.6055/1.0/.116/.113 vs 我方 .0067/.0088/.0111/.5933/.977/.131/.128
> —— cover 1.22×、bbox 1.13×、meanLum 1.20×，maskMean 反而略低。
> **下一轮入口**：① 中半径 alpha 偏高 +30%（r=40 处 .586 vs .449）；② G 通道低 9%；③ 20 片 vs 19 片差一片。
> **【r88 历史指针】** **idx18 第七轮：颜色链逐级探针命中「白盘」真因 = `×(Custom1.x+1)` = ×9.03**（详见 `pipeline-cutover.md §14.54` + `ROADMAP §8.r88`）。
> 一句话：**片元里早就没有蓝了** —— `vColor`(61,71,113) 与 Unity 逐字节相同，但乘上 Custom1.x+1 后 p50 直接 (236,255,255)，
> 整片被顶成白盘。r85「更大更暗」、r86「蓝占比补不回来」到这里全部收敛。
> 三条硬读数：① 单片遮罩能量 **0.2260 vs 源格 0.214~0.225 = 1.03**，**「遮罩胖 1.35×」撤回**（bbox 归一的假象）；
> ② `?dbgConst=0.2 → 51` 第三次确认输出恒等；批次 15 材质 `SrcAlpha/OneMinusSrcAlpha, premul=false`（真 Normal）；
> ③ 新探针 `?dbgStage=0..6` 可逐级读出 vColor / ×chRGB / ×(c1+1) / texel / chRGB / chA / c1。
> 三种组合的客观指标：默认 maskMean .573（平白盘）· `noC1Gain` peak .163（无白核）· `noC1Gain+One` peak 1.0 但 bboxW .238 vs Unity .142。
> **下一轮入口**：查 HLSL 里 uv0.z 那一行的上下文条件（是否在某个 define / picker 分支内，作用对象是 rgb 还是 alpha），
> 大概率增益不该无条件乘在 rgb 上，否则颜色必然被削平。
> **【r87 历史指针】** **idx18 第六轮：真单片隔离成功 + Unity 逐粒子真值 + r86.4 的混合结论被推翻**（详见 `pipeline-cutover.md §14.53` + `ROADMAP §8.r87`）。
> 一句话：**Unity 中心是 (255,255,255)，源色只有 (61,72,113) ⇒ NormalBlending 叠不出 255，`_SrcBlend=1` 是真 One + 非预乘色**。
> r86 因为「ONE+lin 平均 (189,209,246) ≫ Unity (53,62,90)」否决了 One，**那个否决错了**——把一个因子当成了两个。
> 三条新事实：① 新开关 `?alphaGate=<f>` 首次真正隔离单片（`dbgAlpha/dbgUv` 也废不掉它）；
> ② `QuadProbe` 新增 `GetCurrentColor` 拿到 Unity 逐粒子真值：n=19、色恒 (61,72,113)、alpha 42→153 每片 +7、
> size 2.63~4.49、`quadEdge=4.491` = 最大 size（⇒ 贴片 1:1，r83 的 CAL=1.0 正确）；
> ③ `?aoMips=1` 在真单片尺度第四次零贡献（8 158 vs 8 197），r85 的「mip 修碎片」实为多片叠加假象，mip 结案。
> 两条已被证伪：统一放大尺寸（`spriteSizeCal=1.35` 单层拟合到 R=133/px=23 136/能量 1.50M，但全幅 cover `.0384` vs `.0211` 崩）；
> 压 alpha 曲线（`alphaPow` 只变暗不变白）。
> **下一轮入口**：我方单片遮罩剖面比源格胖 1.35 倍（r=0.5 时 155 vs 源 101），查 `tileTransform` 裁切范围是否格内子区域
>（若只裁 0.74 格，遮罩正好被放大 1/0.74），以及 `UBERFX_AOST` 的 ST=1.2/0.8 是否该在此生效。
> **【r86 历史指针】** **idx18 第五轮：色相结案，缺口改成「外延面积」**（详见 `pipeline-cutover.md §14.52` + `ROADMAP §8.r86`）。
> 一句话：**蓝占比偏低不是 ramp、不是主贴图，是顶点色被当线性用**。逐实例实读证明 `color=(0.241,0.280,0.443)`、
> `custom1=(8.03,1.30~1.60)`、`uvTile` 全整数——五个输入都没错；但 Unity 画面 B/R≈3.2 = 该三元组 ^2.2 的 3.53，
> 按原值只有 1.84，我方单层实测 1.14。`?linVertCol=1` 后整条亮度台阶逐桶落到 Unity 上
>（(11.4,13.7,29.4)/(26.5,34.2,82.1) vs Unity (9.0,12.1,28.8)/(23.3,33.7,77.6)），蓝占比 0.355→0.601。
> **但默认不能翻**：全幅 holy_trail 三帧 meanLum 从 .0243/.0282/.0298（Unity .0241/.0268/.0287）掉到
> .0215/.0229/.0237、bright60 首帧归零 ⇒ 只作归因开关。`?blendOne=1`（真 One 因子）过曝到 (253,255,255)，
> 证伪「Unity 靠叠加出白核」，现有 (1,10)→NormalBlending 映射正确。
> **下一轮入口**：残余缺口已重新定量为**纯外延**——最暗桶颜色与 Unity 逐通道相同，但像素数 3 711 vs 14 805、
> 总覆盖 12 679 vs 26 776，且 `?aoMips=1` 第三次零贡献 ⇒ 去量**单片遮罩的归一化半径**（`?dbgAoCell=18&dbgAoTex`
> 的烟团半径 ÷ quad 边长，对比 Unity 单片覆盖），判定是遮罩映射缩放还是粒子尺寸。
>
> **【r85 历史指针】** **idx18 第四轮：先纠测量方法，再判 mip**（详见 `pipeline-cutover.md §14.51` + `ROADMAP §8.r85`）。
> 一句话：**`?maxParts=1` 不是「一片」**——solo idx18 的 `Smoke_loop_flipbook_thingy_alpha_soft` 有 **16 个 batch**，
> 限片是按系统计数、且 `?dbgAlpha/&dbgUv` 把 alpha 写成 1 会**废掉限片门控**，所以那些「单片」读数是多片并集。
> ⇒ **「0.0899 vs 0.2140 ⇒ 0.422×、与 2.37× 同比例」这条结论撤回**。
> 新工具 `tools/qa-layer-shot.mjs --batch 15` 做真单层 A/B（t=0.8）：我方 cover 0.0127 / bboxW 0.137 / 亮区均值 0.5022，
> Unity 0.0189 / 0.153 / 0.2737 ⇒ 缺口是「**我方更大更暗**」：核不饱和、蓝环缺失，不是面积小。
> `?dbgConst=0.5 → 127` 证明输出变换**恒等**；`?dbgAoTex&dbgAoCell=18` 证明「4096² 图集无 mip、缩比 4.3×」确实走样
>（碎片 2 585 px → 13 797 px 实心烟团），但合成路径上 `?aoMips=1` 逐项不变（0.0127 vs 0.0127）⇒ 默认仍关。
> 下一轮判据：在 `--batch 15` 单层上量径向剖面 + 蓝占比，判定「核不饱和」属颜色链（ramp/detail/×(c1.x+1)）还是 alpha 峰值；
> **AO 定案前不得调任何 α 系数**。新增诊断：`?dbgConst/ ?dbgAoTex/ ?dbgAoCell/ ?dbgTileIdx/ ?aoMips/ ?softOff`。
>
> **【r84 历史指针】** **idx18 第五轮：AO 遮罩的 mip / 派生贴图**（详见 `pipeline-cutover.md §14.50` + `ROADMAP §8.r84.8`）。
> 一句话：侵蚀线已关闭（公式对、Unity Custom1.y 1.53 ≈ 我方 1.56、贡献 ≤5%），
> 缺口在 `_AlphaOverride`：关 AO 让 cover 从 0.0126 涨到 0.0362（t=0.8，+187%），Unity 夹在中间。
> 已排除：图集格（Unity uv0 每片跨 1/5 格、25 格 R 均值 0.213–0.230 极均匀）、uv1（恒 0，说明 uv0.zw 就是 Custom1）。
> `?dbgAlpha=1` 三联对照：我方遮罩是高频斑驳、Unity 平滑 ⇒ 下一步验 `preloadImage` 灰度派生贴图是否真的吃了 mip
>（§8.2 的全局 mip 实验很可能没覆盖派生 canvas）。**AO 定案前不得调任何 α 系数。**
> 已否决出口：`?legacyAlphaUv=1`（形态错）、`?legacyTileAtlas=1`（无影响）、mip+2048（无收益，已回退）。
> 新增诊断开关：`?erosionW=<f>`（默认 -1＝按 Custom1.y，产品路径逐字节不变）。
>
> **【r83 历史指针】** **P2-7 已关闭；指针转 idx18 第三轮：alpha 填充率（逐像素强度）**（详见 `pipeline-cutover.md §14.49`）。
> 一句话：`SPRITE_SIZE_CAL` 默认改 **1.0**（`?spriteSizeCal=0.77` 回退）。翻默认的判据是全幅抽样 A/B：
> `1.0` 在 holy / rpw 的 cover、bright60、bbox 上全面不差于 0.77，holy 三帧 cover 与 Unity 差 ≤11%
> （0.77 差 30–50%）；默认路径与 `?spriteSizeCal=1` **逐字节相同**（commit `f8ce7c8`）。
>
> **下一步 3 件**：① **idx18 alpha 强度**：我方 quad 比 Unity 大 1.23×、可见轮廓却更小，且 `?dbgAlpha`
> 证 puff 顶到 quad 边 ⇒ 不是几何问题，去量逐像素 alpha（COL alpha 我方 0.16–0.34 vs doc 曲线 ~0.05、
> AO 遮罩阈值、`f_SrcBlend=5/f_DstBlend=10` 下的 20 张叠加强度曲线）；② **质心 ±0.05 镜像**：优先验证
> 我方 tile 是否应做列翻转（Unity TAS 的 `rowMode=Random` + `frameOverTime` 曲线在 5×5 全格均匀分布，
> 质心却偏左 ⇒ 疑似图集左右方向与 Unity 相反）；③ 别再试的两个出口：`?legacyAlphaUv=1`（按形态否决，
> 5×5 花瓣阵列）、`?legacyTileAtlas=1`（对质心与 cover 均无影响）。全幅下一步可顺手做 holy 30 帧全幅
> 汇总，确认翻默认在整条时间轴上都不劣化（本轮只取 3 帧）。
>
> **【r82 历史指针】** **idx18 flipbook smoke：alpha 填充率 / tile uv 对位**（详见 `pipeline-cutover.md §14.48`）。
> 一句话：r82 把 r81 的「alpha 掩码全 0」假设证伪（doc 真值 `c_DetailDisolveChannel=[1,0,0,0]`，与我方一致），
> 并把真正的最大偏差修掉——**VertexOffset 被我方写成「屏幕 XY × size 位移」，HLSL 是 `scale×pick.z` 沿法线（深度）**，
> 导出端无 Custom2 ⇒ 恒 0，Unity 侧同样惰性。修后 idx18 与 `?legacyVertexOffset=1` 逐项相同，
> silver/blood 两预设 default≡legacy **逐字节相同**，门禁三件套全绿（commit `b96a1a8`）。
>
> 同时 `QuadProbe.cs` 加 `[PARTS]` 逐粒子 dump，闭合 r81 最大几何疑问：4/19/25 粒**全部重合在 (0,0,−1.01)**、
> `size`＝quad 边长，Unity bbox 0.187 ＝ `4.491×1.414`（旋转 quad 的 AABB）⇒ **不是散开、不是 Unity bounds pad**。
>
> 修后残余：cover 0.0059/0.0117/0.0129（Unity 0.0211–0.0325 ＝ **0.40×**），但我方 quad 反而**大 1.23×**
> （t=0.8：3.414–5.458 vs Unity 2.631–4.491），可见轮廓只占 quad 的 0.77。
>
> **下一步 3 件**：① dump 我方 `vUv` 的 tileTransform 与 Unity TAS `frameOverTime` 对表，先解释
> t=0.8 质心 **+0.10 帧宽（≈3 世界单位）** 的横向偏移；② 查 alpha 在 quad 内的填充率（`?legacyAlphaUv=1`
> 已试：指标像了但形态变 5×5 花瓣阵列，**按形态否决**，别再走）；③ 热核饱和：Unity 中心 (255,255,255)
> 硬饱和、我方最亮 (247,247,254) 且整片灰白，叠加 20 张仍不饱和。
> 三条都不许用全局系数兜（§9.3）。
>
> **【r80 历史指针】** **P2-8 主项闭合，只剩 idx18 flipbook smoke**（详见 `pipeline-cutover.md §14.46`）。
> 一句话：Unity 的 Stretch quad **本身就是 20.342×8、沿世界 −Z 落在粒子后方**（QuadProbe `BakeMesh` 直读），
> 差别只在**长轴方向**——我方 `velocityOL` 让它有 0.011 速度，`normalize` 后翻成 +Z 朝相机被透视放大；
> 修法是「判速只认发射初速」（`stretchZeroSpeed`，默认开 / `?legacyStretchVelocity=1` 回退），
> idx4 cover 0.1006→0.0147、peak 0.3490 与 Unity 同值，holy 全幅 0.0568/0.1047/0.1388→0.0176/0.0317/0.0511。
>
> **下一步 3 件**：① **idx18 flipbook smoke**（cal=1 下 cover 0.0165/0.0446/0.0568，已≈整帧超量；
> 先 `QuadProbe` 同法读该层的 quad 与 UV 窗口，再判图集裁切还是 `_AlphaOverride` 强度，不动全局系数）；
> ② **P2-7 翻默认复核**（阻塞已解：`?spriteSizeCal=1` vs 0.77 全预设 30 帧 A/B，用于判断能否删系数）；
> ③ 缺口 40（原生路径 `iPos=NaN`、`iSize` ×0.7303）单独清，避免污染后续归因。
>
> **【r79 历史指针】** **P2-8 根因链闭环，差最后一条判据**（详见 `pipeline-cutover.md §14.45`）。
> 一句话：idx4 的偏差不是尺寸系数，而是**速度口径**——`velocityOL`（z∈[0,0.11]）让我方速度 0.011 非零，
> `vlength > ZERO_SPEED_EPS` 走真拉伸分支，长轴 `normalize(0,0,0.011)=+Z`（相机在 z=32.8，即**朝相机**），
> 长度 `size.y × lengthScale = 20.34` ⇒ 从粒子位置向相机堆 20 单位的 edge-on 斜楔，近端透视放大，
> 于是 bbox 0.315×0.448、质心拽到 (111,754)、下缘出画；Unity 渲染侧按零速处理，画成居中方形小斑。
> 已排除：相机/机位（(0,0,10.64)→(414,567) 与真值 (451,475) 同区）、sizeOL（Unity size 恒 8）、
> `_AlphaOverride`（该层 null，peak 两侧 0.349 一致）。已落默认关闭实验开关 `?zeroSpeedQuad=1`。
> **下一步 3 件**：① **Unity 量 quad 剪影**（`BatchRenderVFX` 已有 `-vfxMatProp`，把 idx4 主贴图换纯白渲一帧，
> 白区即真实 quad 边长）——这是把 `ZERO_SPEED_QUAD` 设默认前的唯一缺项，**不猜系数**；
> ② 判「Unity Stretch 判速用渲染速度还是积分速度」（dump velocity=0 而位移 0.011，二者矛盾，修法比改 quad 更贴语义）；
> **【r80 更新 · P2-8 主项已闭合】** 上述 ① ② 都已闭合：QuadProbe 证明 Unity 的 quad 就是 20.342×8、
> 沿世界 −Z 落在粒子后方（所以「方形 quad」和「尺寸偏大」都不成立，`?zeroSpeedQuad` 已删），
> 且 Unity 的 Stretch 判速**只认发射初速**（不消费 `velocityOL`）——② 的答案就是「按 startSpeed 判」。
> 已按此落 `stretchZeroSpeed` 全链路（默认开，`?legacyStretchVelocity=1` 回退），idx4 cover 0.1006→0.0147、
> peak 0.3490 与 Unity 同值；holy 全幅 0.0176/0.0317/0.0511；rpw idx19 0.0630→0.0519；
> vortex/silver/blood 三预设逐项零变化。**只剩 idx18 flipbook smoke**，③ 缺口 40 仍待清。
>
> **【r78 历史指针】** **P2-7 层类抽样完成，0.77 无层类依据**（详见 `pipeline-cutover.md §14.44`）。
> 一句话：给 `qa-solo-grid.mjs` 补 `--cam/--target/--fov`（对齐 Unity `-vfxCam`）后，同机位同 seed 抽四组：
> billboard（holy idx17 cal=1 七指标全等、silver idx10 bbox 0.82×）、翻页 TAS（rpw idx20 bboxW 0.90–0.94×）、
> mesh（silver idx12 受 P1-7 逐帧方差干扰，作废）⇒ **cal=1 一律更近，没有一类支持 0.77**。
> 全幅反证：rpw 侧 cal=1 cover 0.0876（Unity 0.1617）明显优于 0.77 的 0.0609；holy 侧 cal=1 反而更大，
> 原因是 **idx4 `FuzzAdd_Soft` 单层 cover 0.0983（Unity 0.0117–0.0145）、idx18 flipbook 0.0389** ⇒
> 0.77 一直在替这两层擦屁股。故默认值**维持 0.77**，登记 **P2-8**（当前指针）并让 P2-7 等它。
> **下一步 3 件**：① **P2-8** idx4 单层 30 帧「粒子数 / size / quad 尺寸 / alpha」四元组对照，
> 判长度轴（`sizeY=20.34`）还是 sizeOL 生效差异；② P2-8 闭合后回做 **P2-7**（预期 holy/rpw 同时支持 1.0）；
> ③ **P1-5/P1-7** silver idx12（Unity bboxW 逐帧 0.076→0.475 抖动，我方恒 ≈0.24，属形状/方差语义）。
>
> **【r77 历史指针】** **P1-8 ✅ 闭合**（详见 `pipeline-cutover.md §14.43`）。
> 一句话：r76 剩的「u≈0.1 偏暗 / size 7.192」是两件事 ——
> ① 偏暗＝`settleAgeState()` 只改 JS 粒子对象，而实例属性由 `BaseSpriteBatch.update()` 在渲染前
> 一次性写进 `instanceBuffer`，`seekQuarks` 结算后没让 batch 重写，落点帧画的是滞后一步的 alpha
> （t=0.2 的 0.848）；修法＝settle 后逐 batch `update()`（只重建 buffer，不推进模拟）。
> ② `size 7.192`＝`SPRITE_SIZE_CAL=0.77`（r68 默认化），与 sizeOL 无关 —— Unity 30 帧 `bboxW`
> 在 u=0.1→0.9 恒定即证明运行时未套 sizeOL。
> 决定性 A/B：`?spriteSizeCal=1` 下 idx17 solo **30 帧七项指标与真值逐帧全等**；默认 0.77 时几何精确 ×0.77。
> **下一步 3 件**：① **P2-7**（r77 新登记）按层类抽样（翻页 TAS / billboard / mesh）判 1.30× 归属，
> 二选一「删系数」或「收窄到翻页层」，**不得只凭一层翻默认**；② **P1-5/P1-7** silver idx12；
> ③ **P3-1 子项**。回归提醒：`seek` 语义与 batch 重写只影响定位路径（预览拖时间轴 / PNG 序列导出），
> 播放路径未动；旧像素基线可用 `?seek=legacy` 复现。
>
> **【r76 历史指针】** **P1-4 ✅ 闭合**（idx17 整数秒 `state A/B` 相位），详见 `pipeline-cutover.md §14.42`。
> 结论先行：所谓「周期二值态」就是**可见粒子数 1 vs 2** —— Unity `duration=1 + looping + burst@0 + life=2`
> 每秒整点再发一颗，整数秒时新生粒子 `u=0`、老粒子到 `life` 上限，两颗都 alpha 0，只剩中间那颗。
> Web 差在两处 seek 语义：① quarks wrap 判据 `time > duration` 在 `emit()` 末尾自增 ⇒ burst 晚 1/30s；
> ② `update()` 先跑 behaviors 后 `age += delta` ⇒ 落点帧颜色滞后一步、将死粒子仍以 0.53 alpha 绘制。
> 修法：`ParticleSystem.wrapEmissionAtBoundary()` + `settleAgeState()` + `seekQuarks` 边界分段，`?seek=legacy` 回退。
> A/B：state 判错帧 4→0、与真值不符帧 10/30→6/30；整数秒 peak 0.1886（U 0.18893）、非整数秒 0.3515（U 0.35145）。
> **下一步 3 件**：① **P1-8**（r76 新登记）idx17 `u≈0.1` 残差 + `size 7.192 vs 9.34`，先拿 `sizeOL` 是否被
> `size3D=false` 旁路的判据，**不动 alpha 链**；② **P1-5/P1-7** silver idx12 亮度/面积/朝向；
> ③ **P3-1 子项**（PBR `_Emission`/`_Normal`/`_OcclusionRoughtMetal`、`_Disolve_Fade_Range`、`Uber Matcap`）。
> 注意：`seek` 语义改动对全库 preview / PNG 序列导出同样生效 —— 任何旧像素基线须用 `?seek=legacy` 复现。
> 回归抽查已做：vortex 9 帧 exact≡legacy（零影响）、holy_buff 6 帧差 ≤3.6%。
>
> **【r60 当前指针】** **P3-1 部分完成**（r59 Uber Cubemap、r60 `_USERAMP` 三色带已接通，详见 §14/§15）。
> 下一步继续 **P3-1**：PBR `_Emission`/`_Normal`/`_OcclusionRoughtMetal`、
> `_Disolve_Fade_Range`（需 dump 补一行）、`Uber Matcap`（42 材质），
> 以及 r60 新登记缺口 36（非 ramp 材质 `_Desaturate` 433 个）。
> P5-8 ⛔ 阻塞、P1-4 待判据、P5-7 待用户决策均不变。
>
> **【r59 当前指针】** **P3-1 部分完成**（Uber Cubemap 颜色/alpha 槽已接通，详见 §14）。
> 下一步继续 **P3-1**：`_USERAMP` 三色带、PBR `_Emission`/`_Normal`/`_OcclusionRoughtMetal`、
> `_Disolve_Fade_Range`（需 dump 补一行）、`Uber Matcap`（42 材质，mainTex 正常或另有 Matcap 槽）。
> P5-8 ⛔ 阻塞、P1-4 待判据、P5-7 待用户决策均不变。
>
> **【r53 当前指针】** `docs/ROADMAP.md` 是逐项推进的唯一入口。**r51 已闭合 P1-1**
> （`holy` idx17 alpha 幅度链）：逐层取证 + 决定性 A/B 坐实
> `createImageBitmap` 默认 `premultiplyAlpha:'default'` 把灰度图 RGB 预乘 A，
> WebGL 上传 `ImageBitmap` 只认 bitmap 自身 `alphaMode`，additive 下 `delta ∝ A³`
> （Unity 不预乘 ⇒ `A²`），可见圆小 1.26×；`src/core/textures.ts` 改 `'none'` +
> `?legacyBitmapPremul=1`；200ms solo 26/30、全幅 24/30 改善，A/B legacy **30/30 逐位吻合**，
> 门禁全绿（详见 `pipeline-cutover.md §14.31` / `ROADMAP.md §8`）。
> **r52 在 P1-2 内闭合 idx10 一类**：`StarFlare_1.png` 源 A 恒 255、
> `alphaIsTransparency=true` ⇒ Unity 有效 alpha 来自 RGB 灰度（与导出端
> `tools/unity-sync-textures.py` 的 `<name>_mask.png` 规则同源，索引**漏标** `alphaSource:'gray'`）；
> 决定性贴图 A/B：`base bboxW 0.79004` / `gray 0.46777` / `mask 0.46875` / Unity `0.46582`。
> 修复＝`textures.ts` 加运行时灰度派生（收窄到 83 张 `alphaIsTransparency=true` 贴图）+ 
> `?legacyAlphaFromGray=1`；200ms idx10 `meanAbsDLum 0.03526→0.00185`、
> `worstScore 1.09405→0.15082`、`meanIoU 0.5867→0.6831`、20/30 改善 0 变差，
> `oursMeanLum 0.07487→0.04043`(U 0.03961)；A/B legacy **4 组 × 30/30 逐位吻合**、
> 12 份 `times.json` 同刻 PASS、门禁全绿（详见 `§14.32` / `ROADMAP.md §8`）。
> **P1-2 整体未闭合（🟡 部分完成）**：视觉验收坐实 idx6 青色硬边方块（0/30 变化、
> `cyanPx` 恒 57154 → 归 **P3-1** / 缺口 31）、idx12 明亮白色宽带（15 改善/15 变差、
> `O/U cover 16.3×` 未动 → 新增 **P1-5**）、FULL 整体形状仍与 Unity 细十字星芒差异巨大；
> full 空帧错配 17 ticks 前后不变，按 r50 §7.5「Unity FULL 与 solo 共享随机流、活动窗口
> 不可互推」，全幅 `emptyMismatchTicks` **不能单独判定 Web 时序错**，逐层 solo 才是验收依据。
> **r53 已完成 P1-5 的尺寸链闭合**：三轮运行时 A/B + Unity `meshBounds` 静态真值
> （`needZ 1.2018 = pivot.z(0.88) × meshBounds.z(1.365735)`，非拟合系数）坐实
> `quarksBridge.ts:1903` 丢弃 `pivot.z` + `transformedMesh` 三轴 pivot 平移 +
> `lengthScale=2` 沿 Z 拉伸三处重复计数；`alignedToUnityBounds()` 按 `size` 逐轴缩放 +
> 平移到 `min`，收窄 103 层 + `?legacyMeshLocalBounds=1`；200ms idx12 **30/30 改善 0 变差**
> （`meanDiffPx 187883→55678`、`bboxW 2.504×→0.767×`、`bboxH 1.873×→0.982×`）、
> full 30/30 改善、idx06/idx10 逐位不变、A/B legacy 4×30/30 逐位吻合、门禁全绿
> （详见 `pipeline-cutover.md §14.33` / `ROADMAP.md §8.3`）。
> **P1-5 只标 🟡 部分完成**：视觉从「3~4 条大 S 亮飘带」收敛为「单个紧凑螺旋线圈」，
> 但 `cyanPx` 恒 0、`peak≈1.0` 白饱和、`cover` 仍 4.399×、`meanIoU 0.2225→0.1836` 退化
> （屏幕位置偏移）、朝向与尾段时序仍有差 ⇒ 残余单列 **P1-7**。
> **【r55 当前指针】** 保留 **P2-2**（StretchedBillBoard 零速语义 + Quarks velocity 口径差）。
> **r55 已完成取证 + 前置缺口 35 闭合**：5 个 Stretch 批次锁定 b4=idx19 / b6=idx21；
> 速度 `0.0008~0.0028` 全 <5e-3（`speedFactor=0.001` 打包污染），来源 `velocityOL` / `startSpeed`；
> r42「少画 4×/7×」在 r54 基线下反转为**多画**（idx19 1.75× / idx21 4.07×）；
> 新缺口 35 = `maxParticles` 未消费（idx21 Unity ≤20 粒 vs Web 72~122 粒）。
> 修复：`engine.ts` 传 `doc.emission.maxParticles` + `?legacyMaxParticles=1` 回退；
> `ParticleSystem.spawn()` 按上限截断（120 presets / 604 层命中）。200ms A/B 全绿：
> rpw idx19/idx21 各 8/8、full 25/25 逐位；holy 30/30 净影响零；silver 30/30 逐位不变；
> idx21 粒子 72→20、cover 4.07×→3.25×、t=0.625 9.80×→6.11×；门禁全绿。
> **P2-2 本体（去掉 `eps=5e-3`、按 Unity「长度=`size×lengthScale`、速度只定方向」重构 shader
> 公式）未做**，残余 idx19 1.75× / idx21 3.25× cover 属贴图 alpha 面积链（详见 `§14.35` / `ROADMAP.md §8.5`）。
> **下一步＝P2-2 本体（r56）**；P1-4 待判据、P5-7 待用户拍板、P5-8 ⛔ 阻塞。
> **P1-4 待判据**：idx17 整数秒 state A/B 相位漂移（solo 4/30、全幅 6/30 变差时刻
> 全部落在 Unity state A，`U_peak 0.18893` vs `O_peak 0.35145`），与 r51 修复无关、
> **不回退修复、不造系数**，待 **P5-7** 决策后复核。
> **P5-7 待决策**：Unity 批渲 `BatchRenderVFX.cs` 未设 `randomSeed`
> （`useAutoRandomSeed` 默认 true），跨运行不可逐位复现（新 holy 全幅 30 帧 vs r44 基线
> 30/30 像素不同、`diffPx>12` 累计 135956、maxDelta 134）；固定 `seed=1234` 属「改真值源」、
> 会让所有既有基线失效，按 §9.3 不擅自执行。
>
> **【r56 当前指针】** **P2-2 已闭合**，**P3-3 / P3-4 字段级排查完成**（无代码改动，全结论）。
> **r56 P2-2 本体**：`quarksBridge.ts` 传 `speedFactor: 0 → 1`（关 `BaseSpriteBatch` 的 `0.001` 兜底，
> `?legacyZeroSpeedStretch=1` 回退）；`stretched_bb_particle_vert.glsl` 重写 `applyUnityStretch()`
> ——方向 = `normalize(velocity)`，长度 = `size.y × lengthFactor`（与速度大小**完全无关**），
> `ZERO_SPEED_EPS` 5e-3→1e-4。决定性取证：velocity 模长 Legacy 0.0008~0.0028 → Product 0.6~2.8（1000× 翻转）。
> 像素验收（纯 Node PNG 解析）：idx19 8 帧均值 cover/unity 3.196× → **1.986×**（↓38%，各时刻稳定 ↓31-34%）；
> idx21 略退化 10%（5.203 vs 4.722，属贴图 alpha 面积链，r55 已归因）。
> **r56 追加**：arcMode=3（BurstSpread）修复——`[Random,Loop,PingPong][3]` 越界回退 Random，
> 改为 `arcMode <= 3 ? arcMode : Random`，全库 1341 个预设受益（vendor `EmitterMode.Burst=3` 已存在）。
> **P3-3 / P3-4 字段扫描**（4 个脚本扫全库 2194 JSON，结论见 ROADMAP §8.6）：
> ✅ orbitalX/Y/Z 已接通（公式正确，数据全零=Unity 默认）、TwoColors/cycleCount 已接通；
> ⛔ velocityScale 真阻塞（api 0 命中 + Shader 无对应模式）；
> noise.remap / colorBySpeed / tas.timeMode=Speed / uvChannelMask 全部 0 命中或全零（死数据，不需接）；
> `_Disolve_Fade_Range`（缺口 18）/ `_Emission`（缺口 21）api dump 侧缺字段，需 Unity 重导（P5-3）。
> **下一步**：① idx19/idx21 残余 cover（贴图 alpha 面积链）逐帧判据；② P3-1 材质通道（等 Unity 补字段）；
> ③ P2-1 idx08/20 flipbook（先确认 solo 帧是否存在）。P1-4/P2-3/P2-4/P3-2 仍判据缺失。
>
> r38 闭合「颜色幅度消费链」（Custom1.x），r39 闭合「vortex/全库 mesh 缺失」（缺口 14），
> r40 用离线 YAML 侧表把 Custom1 语义铺到全库（缺口 15 语义闭合），
> r41 拔掉两条「多画」根因（RenderMode.None、PBR FX albedo 槽）并把拖尾语义改判为「判据缺失」，
> r42 用 Unity `BakeMesh` 真值修正 Local/World Billboard 的水平贴片语义（白硬横条消失），
> 见 `pipeline-cutover.md` §14.17–§14.21。**口径：语义优先，整库重导 dump 不急**（用户 r40 指示）。
> **r43 用 4 个并行子 agent 把 4 条修复同时推进并统一 A/B 验收**（`pipeline-cutover.md` §14.22）：
> `RenderMode=Stretch` 分流丢失已修（缺口 22 主目标 `holy_trail` 大幅收敛）、tile 裁切链健壮化、
> 零速 fallback 按实测速度尺度生效、Mesh+Velocity 长轴对齐速度已接。
> **但 rpw 视觉仍有 3 处硬伤（深棕放射花瓣 / 竖直灰石块 / 白细横条 + 残余黑圆），不以指标接近验收。**
> **r44 按用户「每 200ms 精确比对」指示把验收换成绝对时间网格逐时刻同刻比对**（`pipeline-cutover.md` §14.23）：
> 双边共用一份 `times.json`，逐时刻 `Simulate(t,true,true)` / `seek(t)`；据此坐实并修掉
> `_AlphaOverride` 的 UV 语义（Unity HLSL 三张贴图共用已裁到单格的 `IN.uv0`，我方却用整图
> `vRawUv` 采进 5×5 图集 → 规则点阵）。A/B 坐实点阵消失、embers 同会话逐像素零回归、
> rpw 全 25 时刻 score/diffPx 单调改善（worstAt 4.4→1.6、meanDiffPx 148897→142559）。
> **200ms 网格新暴露的缺口 27 已在 r45 闭合，但结论与 r44 的猜测完全不同**：
> Unity `DumpParticles` 粒子级真值证明 t=4.4 仍有 9 个粒子、t=5.0 才归零，
> 不存在「寿命晚 0.6s」；真根因是 `stepQuarks` **每个模拟帧**调 `setStream` 把 RNG 流
> 复位到序列开头，`startLife` 退化成 1.70/1.98 两值 → 粒子数高 20%。改为 `switchStream`
> （重放起点仍由 `restart` 的 `resetStream` 复位）后，`emptyMismatchTicks→[]`、
> `meanIoU .3424→.4214`、逐时刻粒子数贴合 Unity、seed 复现 `diffPx=0`（§14.24）。
> **代价（缺口 28）**：RNG 全局洗牌，tmp-r38~r44 所有像素级基线作废，前中段 `meanDiffPx`
> 略升（142559→151285）。按 §9.3 **不回退、不加拟合系数讨好指标**。
> **r46 已在「新 RNG 基线」下启动逐层取证并修掉一条全库级语义错误**（`pipeline-cutover.md` §14.25）：
> `holy_trail` 的时不变结构性超量不是 soft alpha/尺寸口径，而是 **CustomData 侧表「同名桶 clamp」**
> 把 `x=250` 错配给 idx17（Unity 真值 `enabled=false/x=0`）→ 暗蓝 `×(250+1)` clamp 成灰白大晕。
> 数据侧全量 + `idx` 重跑 683 侧表、消费侧按 `idx` 精确配对、门禁 `qa-trace.mjs` 同源，
> `?legacyCustomPair=1` 精确回退。200ms **30/30 时刻**改善（`meanDiffPx 75008.8→62846.8`、
> `worstScore .22806→.13998`、`meanAbsDLum .00898→.00368`），19/19 系统 idx 端到端参数全等；
> legacy `75008.8` 与 r45 基线逐位吻合 → 改善来自语义修复而非拟合。typecheck 0 / qa-trace
> diffs 0 / `--verify` 414/414 / build ✓223。**颜色语义硬错已闭合，但 idx17 幅度仍偏暗偏小、
> 中心黑椭圆仍在、全幅 `meanDiffPx` 仍恒定 ~62800 → 新增缺口 29**。
> **代价（r46）**：Custom1 配对同属全库级修正，**110 个含同名桶压缩的 preset** 基线部分失效
> （§14.25.6），需在新 Custom1 基线下重新逐层取证；不含同名桶的 preset 逐像素不变。
> **r47 形态诊断推翻「~62800 结构性超量」旧判**（`pipeline-cutover.md` §14.26）：主因不是
> 幅度/偏满层，而是 **Unity 左手系 → three 右手系缺手性转换，画面整体水平镜像**
> （`centroidDx +0.096~+0.101` 恒定、`centroidDy≈0`；Unity/three 的 `right` 向量恰好反号）。
> `mergeLegacyCamera` 对相机/目标 X 取反 + `?legacyCameraHandedness=1` 回退；
> 200ms **30/30 时刻** diffPx 与 IoU 同时改善（`meanDiffPx 62846.8→47141.8`、
> `meanIoU 0.2452→0.7737`、`centroidDx→-0.0005~+0.0033`），而 `meanAbsDLum 0.00368→0.00369`、
> `oursMeanLum 0.02432→0.02431` 几乎不变 → 纯位置语义修复、未动亮度幅度。
> legacy 组与 r46 基线逐位吻合。rpw 5 时刻回归净改善 +3.82%（1/5 时刻轻微变差，见缺口 30）。
> typecheck 0 / qa-trace diffs 0 / build ✓223。**位置主因已闭合；idx17 幅度偏小与中心黑椭圆仍在**
> （→ 缺口 29 残余），**全量世界坐标手性转换未完成**（→ 新增缺口 30）。
> **代价（r47）**：第三次全库级基线变更，所有 Unity preset 画面水平位置改变；后续逐层验收
> 必须在**新 RNG + 新 Custom1 + 新手性三基线**下重新取证（§14.26.6）。
> **r48 已闭合缺口 29 的「中心黑椭圆洞」**（`pipeline-cutover.md` §14.27）：根因不是 shader
> alpha 口径，而是 `renderDepthPrepass()` 的 `scene.overrideMaterial` 把编辑器辅助 picker 球
> 写进深度、使软粒子中心 fade 被压暗；隐藏辅助容器 + `?legacyDepthPrepass=1` 回退后，
> 200ms 同刻 `worstScore 0.13368→0.11596`、`meanAbsDLum 0.00369→0.00251`、
> `|dLum|` **30/30** 改善、core ROI **30/30** 更贴近 Unity，`bboxIoU` 零变化 / 质心 ≤0.0029
> （纯幅度修复、未动形状位置）；`legacy` 组与 r47 基线逐位吻合，typecheck 0 / qa-trace diffs 0 / build ✓223。
> **残余**：idx17 幅度仍偏暗偏小（core mean 仅 Unity 的 0.56~0.83 倍）、早期 3 时刻 `score`
> 因 `maskMean` 分项略变差，如实挂账、不回退、不调 `brightness` / `alphaGamma` / 拟合系数。
> **代价（r48）**：第四次全库级影响面 —— 所有启用 `SOFT_PARTICLES` 的 preset（8472 层）
> 软粒子中心 fade 口径改变，但性质是 Web 渲染链 bug 修复、不改 Unity 真值口径。
> **r49 建立研发 Roadmap 并启动逐项推进**（`docs/ROADMAP.md`、`pipeline-cutover.md §14.28`）：
> 把全部缺口整理成 P0~P5 六 Phase、逐项 ID（类别 / 依赖 / 是否需 Unity 真值 / DoD / 影响面 / 状态栏），
> 定义逐项推进协议 7 条（200ms 三表同刻、A/B 回退且 legacy 与旧基线逐位吻合、逐层取证、
> 门禁全绿、三处落账、残余如实登记、状态回填），规则「一次只推进一个 ID，完成或明确阻塞后移到下一项」。
> **P0-3 已完成**：修订本文件缺口 5 与 `unity-semantics-map.md §14.3` 的 soft fade 过时描述（改为 r33 接通 + r48 修 depth prepass）。
> **P1-1 已归因、判据阻塞**：`tools/qa-r49-size-probe.mjs` 排除 7 条假设（sizeOL / startSize / fadeIn·fadeOut /
> colorOL alpha / soft fade / 手性 / 羽化），把幅度残余收敛到材质-贴图-混合的 alpha 链；
> 现有 Unity idx17 solo 8 帧无绝对时刻、不能做 200ms 同刻验收 → 新增 P5-5 补真值。
> 当前指针移到 **P1-2** 或 **P5-5 / P5-2**；按 §9.3 不造系数、不改 alpha 链。
> 本轮 `src/` 零改动，沿用 r48 全绿门禁。
> 下一轮按下列顺序（先在三基线下重建判据，再收形状，最后看幅度）：
>
> 1. **缺口 29 残余（r46 新增 / r47、r48 收窄 / r50 补判据 / **r51 幅度链已闭合**）**：
>    位置（r47）、中心黑椭圆洞（r48）、**alpha 幅度链（r51）** 均已闭合。r51 用 5 步可复跑探针
>    （colorSpace 证伪 → 纯白 quad 分离几何 → `RGB=α^p` 传递函数扫描 → 运行时 `ImageBitmap`
>    dump → `premultiplyAlpha` 决定性 A/B）坐实根因在**解码上传环节**而非 shader / gamma /
>    软粒子 fade / 尺寸；`textures.ts` 改 `'none'` 后 200ms solo `meanIoU 0.6597→0.9172`、
>    `core` 比值收敛到 `~1.00×`、early-3 `maskMean` 分项改善、门禁全绿
>    （`pipeline-cutover.md §14.31`）。**剩余＝P1-4 时序相位**：Unity 整数秒 state A 时
>    Web 保持 state B，4/30 solo + 6/30 全幅变差；全幅 worst t=4.0 另叠加其它层残余。
>    按 §9.3 **不硬压 alpha、不造系数、不为 IoU 做特例回退、不隐藏层凑视觉**；
>    P1-4 待 **P5-7** 决策（先排除 Unity 随机种子造成的假周期）后复核，**不因 4 个时刻
>    变差回退 r51 语义修复**（修复前错误的 `A³` 小圆只是「误打误撞」贴近 state A）。
> 2. **缺口 30：全量世界坐标手性转换（r47 新增，与缺口 28 剩余部分合并）**：r47 只转了相机 X；
>    全库 22.2% 系统 `x≠0`，物体/发射器 X、旋转欧拉角、`velocityOL`/`shape` 的 x 分量、mesh 顶点
>    均未转。需 Unity 侧补「非零 X 物体 + 旋转」的 solo/QuadProbe 真值，逐字段坐实镜像规则后再改，
>    **不凭猜测扩面**。其余参考 preset 也需在**产品路径**下用 `qa-grid200.mjs` 重抓 200ms 帧与逐层
>    solo 真值，复核缺口 23/24/25/26。**禁止引用任何 r45 之前、含同名桶压缩 preset 在 r46 之前、
>    以及 r47 手性修复之前的像素级基线或「零回归」结论**。
> 3. **Quarks velocity 与 Unity `vel=(0,0,0)` 口径差（缺口 26）**：用 `qa-r43-define-probe.mjs`
>    逐层读 `velocity.xyz` 与 api dump 的 `startSpeed` / `velocityOL` / `shape.radius`，查清为什么
>    Unity 零速层在 Quarks 里有 1~3 单位速度；再判 `5e-3` 是否该换成语义判据
>    （Unity StretchedBillBoard 长度 = `size * lengthScale`，速度只定方向，Quarks 把速度也写进长度项）。
> 4. **flipbook 花瓣仍未归位（缺口 23 残余）**：点阵与尾段时序根因均已闭合，但 idx08/20
>    仍是整格花瓣；查 `uvTile` 帧索引 / 图集内容，以及 `vRawUv` 与 `vUv` 在 UBERFX 三处
>    （distort / dissolve / fresnel）是否该用不同 uv（r44 已确认 `_AlphaOverride` 该用 `vUv`）。
> 5. **Mesh 石块朝向未验证（缺口 25）**：Unity 侧补 `QuadProbe -vfxSoloIndex 3,6,11` 取 BakeMesh
>    四角与四元数，坐实「+Y 长轴对齐速度」；再看 idx11 是否真从竖直块变水平细带。
> 6. **Stretch 逐层幅度复核（缺口 24 残余）**：rpw idx19/21、holy idx4/5 的 Unity/ours solo 七指标
>    重新对齐，判 eps 修正是否只改善全幅而没改善判据层。
> 7. **`silver_shootingstar` `_Soft` 残余（缺口 22 剩余；r49 第二轮 / P1-2 逐层归因完成）**：
>    旧账 `.2760 vs .0223` 是 **r43 旧「8 帧均值/相位」口径**（`pipeline-cutover.md §14.22`），
>    r45/RNG、r46/Custom1、r47/手性、r48/depth prepass 四次全库级修正后已按
>    `ROADMAP.md P0-1` 标废。当前三基线 + r48 下重抓：我方 t=2.0 全幅
>    `cover 0.52545 / meanLum 0.19661`，Unity 全幅 8 帧 `cover max 0.06800`
>    （U01~03 仅细十字星芒、U04~07 全空；全程无白色扭曲带 / 青色方块 / 大放射光晕）
>    —— **量级参照、非同刻**（Unity `index.json` 无 `-vfxTimes` / 无绝对时刻）。
>    逐层 A/B 坐实 cover 超量 = idx10 `StarFlareImpact1_soft` **0.344（65%）** +
>    idx12 `Clair_Coaster_Offset` **0.129（25%）**；去 6/10/12 三层后 `0.05230` 落入 Unity 量级
>    —— **这是运行时隐藏的归因证据，不是修复；§9.3 禁止靠关层凑视觉**。
>    idx6 `Clair_Smoke_Galaxy` 独占 56618 青色像素，根因是
>    **`Piloto Studio/Uber Cubemap` shader 未实现**（`texSlots._Cubemap` 全 `src/` 0 消费端、
>    kw 无 `_USEALPHAOVERRIDE` 故 `unityDocFromApi.ts:1004` 不绑 `alphaTexId` →
>    无贴图无遮罩的 quad 被 `startColor=[0.655,0.851,0.815]` 铺满成硬边方块），
>    全库 **65 材质 / 38 preset**（另有 `Uber Matcap` 42 材质）→ 归 `ROADMAP.md P3-1` / 新缺口 31。
>    **r46 复验 ✅ 通过且排除该假设**：product vs `legacyCustomPair=1` 的 14 层 Custom1 表逐位一致，
>    5 个变体逐像素 `diffPx(>0)=0`；同名层（`mat_GOW_Dot_Clip`×3 / `Clair_Shards`×2）曲线值
>    恰好同为 35 故 clamp 无差异 → 残余不是 Custom1 配对。**r41 正向验证**：4 层
>    `renderMode=None` 我方全空、Unity solo 2 个 None 层 **16/16 帧全空**。
>    **判据阻塞**：idx10/idx12 该不该画、画多大须补 Unity 200ms 逐层 solo 真值 →
>    新增 `ROADMAP.md P5-6`（`-vfxSoloIndex 6,10,12 -vfxTimes 0.2..6.0`）；
>    按 §9.3 不硬压 alpha、不造系数、不改 `src/`。详见 `pipeline-cutover.md §14.29`。
> 8. **`_Disolve_Fade_Range` 进链路（缺口 18）**：94 个材质不是缺省 `[-0.25,1]`，erosion 窗口整体偏移。
>    Unity 侧加一行 `f_Disolve_Fade_Range` + 重导 8 个文件，不需要整库重导。
> 9. **PBR FX 光照/自发光链（缺口 21）**：327 层 / 65 preset 有 albedo 但没 `_Emission`/`_Normal`/
>    `_Occlusion`，颜色偏灰；`blood_cross_explosions`（56 层）已有参考帧可判。先定「是否跑一条受光路径」再动代码。
> 10. **拖尾语义（缺口 12/13）暂缓**：静态批渲里拖尾长度为零（`startSpeed=0` + `rate=0`），
>    Unity 与我们的 solo 都是 8/8 全空。先做 Unity 侧「移动发射器 + 拖尾」测试 prefab，否则改了也无法验收。

1. **补齐缺失 Unity 参考帧并落方向判定（已完成）**
   - 做什么：为 `simple_flames`、`vortex` 补全幅 auto + cam46 各 8 帧 1024²；顺带补 holy 三层 rune（`Holy_AOE_Cbuff_rune_bright_Add` / `Holy_AOE_CBuff_rune_blue_Add` / `Holy_AOE_Strike_Cbuff_dark_Alpha`）solo cam46 帧；按既有口径聚合七指标与 L1。
   - 证据入口：`docs/unity-probe/run-unity-baseline.ps1`、`docs/unity-probe/run-solo-render.ps1`、`docs/unity-probe/regression-capture.mjs`、`docs/unity-probe/regression-metrics.py`、`docs/unity-probe/regression-solo-metrics.py`；台账 `docs/unity-probe/regression-baseline.md`、`regression-solo.md`。
   - 完成判定：两 preset 在 `regression-baseline.json` 有双机位指标、三层 solo 帧入 `docs/unity-ref/holy_buff_crystals_aoe_solo_cam46/`，`simple_flames` / `vortex` 的偏满偏暗方向在账本落判定，不再挂"不可判"。

2. ~~**定位颜色幅度消费链的具体偏差点（embers / mini_shock 样本）**~~（r38 已闭合，结论见 §14.17）
   - 做什么：以 embers `Flecks_Shiny_Additive` 与 mini_shock `FuzzAdd_Soft` 为样本，逐层回读并发存活数、colorOL RGB/alpha 挂载与消费、贴图通道覆盖率与叠加层数，定位 maskMean / peak 偏低落在哪一个乘数或通道；未定位前不抬 rate、不降 alpha、不造系数。
   - 证据入口：`tools/qa-count.mjs`、`tools/qa-mat.mjs`、`tools/qa-doc.mjs`；台账 `docs/unity-probe/embers-alive.md`、`docs/unity-probe/gow-intensity.md`、`docs/unity-probe/regression-baseline.md` §3.1 / §3.4。
   - 完成判定：两个样本各给出可溯源到 api 字段或材质通道的偏差点（或明确归到 soft fade / HDR-bloom 口径缺口），并在 `pipeline-cutover.md` §14.7 遗留项更新结论。

3. **复核 gow / glow 颜色链与 startColor 随机散布（多 seed）**
   - 做什么：多 seed 复跑 gow `mat_GOW_Flare_Cross_Add` 与 `Add_Glow 1`，回读并发存活数、peak 与 alpha 散布；`_USESOFTALPHA` 软粒子链已在 r33 接通（`pipeline-cutover.md` §14.12，无需再查），聚焦 burst 常量取值规则在统计层面是否坐实；核对 TwoColors 单 scalar 与逐通道独立两种口径在样本上的差异。
   - 证据入口：`tools/qa-seed-state.mjs`、`tools/qa-seed-frames.mjs`、`tools/qa-count.mjs`；台账 `docs/unity-probe/gow-intensity.md`、`docs/unity-probe/glow-burst.md` / `glow-burst-probe.json`、`docs/unity-probe/pipeline-cutover.md` §14.2。
   - 完成判定：两样本多 seed 存活数 / alpha 散布与 Unity 探针闭合，或定位到具体未接 shader 项；mode 2 采样律与 mode 3 零样本状态在账本标注清楚。

## 11. 环境与依赖

- Unity 编辑器：`D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`（团结引擎 2022.3.62t18）；工程 `D:\unity-editor\projects\VFXRef`；URP 包 `com.unity.render-pipelines.universal` 14.2.0-t1（见工程 `D:\unity-editor\projects\VFXRef\Packages\manifest.json`）。
- 原始特效包：`.vfx/Super Realistic ARPG FX Bundle - 600 Unique VFX.unitypackage`（约 1.14 GB，工程内唯一 unitypackage）。
- 运行时：Node.js v22.23.2，npm 10.9.8。
- 前端依赖（`package.json` 声明 + `node_modules` 实测版本）：
  - 运行时：`three` 0.187.0、`three.quarks` 0.18.0、`vue` 3.5.46、`jszip` ^3.10.1。
  - 开发：`vite` 7.3.8（^7.1.12）、`typescript` 5.9.3、`vue-tsc` 3.3.14（^3.1.1）、`@vitejs/plugin-vue` ^6.0.1、`@types/three` ^0.187.0、`@types/node` ^26.6.6。
- 本地开发服务：`npm run dev -- --port 5275`（vite dev server；5273/5276/5277 为历史探针端口，复跑前先确认占用）。

## 12. r57 追加（P2-1 残余 / StretchedBillBoard）

- **修了什么**
  - `src/vendor/quarks/three/SpriteBatch.ts`：`RenderMode.StretchedBillBoard` 分支此前**单独成支且漏调 `applyUberfx`**，6 个 Stretch 层（rock_pulsing_wall idx07/09/10/19/21/22）的通道掩码 / `_AlphaOverride` / `_DetailNoise` / Custom1 全不生效。现已接入，开关 `?stretchedUberfx=1`（**默认关**，默认路径与 r56 逐字节相同）。
  - `tile_fragment` / `uberfx_pars_fragment` / `uberfxMaterial`：侵蚀（`_DetailDisolveChannel`）采样补上 `_DetailNoise` 槽 ST/OF。HLSL L822-830 为 `(uv0 + pan·t) × ST + OF`，旧实现漏了 ST（本材质 [1.7,3]）。
- **归因脚手架（默认关，纯 A/B）**：`?dbgNoAo=1` 不装配 `_AlphaOverride`；`?dbgNoDissolve=1` 不装配侵蚀；`?dbgAlpha` 仍可把 chA 画成灰度。
- **idx19 结论（8 帧 dev>5，Unity=1.00）**：base 0.52× / 去侵蚀 0.76× / 去 AO 1.10× / 两者都去 1.59×。单项都解释不了，且去掉任一项都会过冲 → 残余主因不在遮罩链，而在「粒子尺寸/幅度」口径（P4-1）。`_DetailNoise` ST 修复只改图案不改面积。
- **不要做的事**：不要在未定 sprite 尺寸口径前用遮罩系数硬凑 idx19 的 0.52×；`?stretchedUberfx=1` 不要默认打开。
- **复跑命令**：`Get-Process chrome | Stop-Process -Force` 后
  `$env:TIMES="0.625,1.25,1.875,2.5,3.125,3.75,4.375,5.0"; $env:EXPECTED_OBJECTS="24"; $env:BASE_URL="http://127.0.0.1:5273/"; $env:SOLO_INDEX="19"; $env:EXTRA_QUERY="stretchedUberfx=1&dbgNoAo=1"; node docs/unity-probe/regression-capture.mjs rock_pulsing_wall tmp-r57/xxx`
  然后 `node tmp-r57/cmp-attr.mjs`。
- **门禁**：vue-tsc 0 / qa-trace diffs 0 / vite build ✓。

## 13. r58 追加（P3-1 子项：UberFXSG RGB 细节链）

- **修了什么**：Unity `docs/uberfxsg.hlsl` L914-953 的 `_DetailMultiplyChannel` / `_DetailAdditiveChannel`
  此前完全没有消费端（`src` 0 命中），主体 RGB 只做了 `ChannelPicker` 掩码。现按真值接通：
  - `mulTerm = (Σmask>0) ? noise.rgba×mask : 1`；`addTerm = luma(noise.rgba×mask)`；
    `rgb = base × mulTerm + addTerm`，随后仍走 `× VertexColor × (uv0.z+1)`。
  - 噪声采样与扰动/侵蚀同源：`(uv0 + pan·t) × _DetailNoise_ST + OF`（L825-830）。
  - `_MultiplyNoiseDesaturation` / `_Desaturate` 全库恒 0 ⇒ 两侧 Saturation 退化为恒等/luma。
  - `_USERAMP` 材质在 Unity 里被三色带整段替换（L954-958），ramp 未实现 ⇒ 不启用 detail 链。
- **改动的文件**：`src/core/unityDocFromApi.ts`（导出 `detailMul/detailAdd`）、
  `src/core/quarksBridge.ts`（`uberfxOf` + `userData.detailMap`）、
  `src/vendor/quarks/three/uberfxMaterial.ts`（`UBERFX_DETAIL` + 7 uniform + `?legacyDetailColor=1`）、
  `shaders/chunks/uberfx_pars_fragment.glsl.ts`、`shaders/chunks/tile_fragment.glsl.ts`、
  `src/core/engine.ts`（`uDetailTime`）。面片层与 TrailBatch 共用同一装配。
- **影响面**：16282 材质中 3368 个有非零 mul（562 preset）、1957 个有非零 add（411 preset）；
  属全库级语义修正，`legacyDetailColor=1` 可完整回退（define 不注入 ⇒ 预处理与 r57 同源）。
- **验收（200ms 同刻）**：silver idx12 solo **30/30 改善 0 变差**——
  `meanAbsDLum 0.01643→0.01108`、`meanDiffPx 55678→52623`、`worstScore 0.7166→0.6545`、
  `oursMeanLum 0.03939→0.03404`（U 0.02296）、`peak mean 0.983→0.905`（U 0.739）、
  `satFrac 0.00184→0.000545`（U≈0）。silver full 轻微改善；vortex 8 帧 meanLum 5/8 改善、
  `meanAbsDLum 0.00113→0.00066`，**但 3/8 时刻 score 微增**（t=1.875/3.75/4.375，diffPx 基本不变）；
  blood 8 帧近乎中性。
- **仍然没变**：idx12 `cyanPx` 恒 0（P1-7 / P5-8 ⛔ 阻塞）；`_USERAMP` 色带、
  PBR `_Emission/_Normal`、`_Disolve_Fade_Range` 均未做 ⇒ **P3-1 只标 🟡 部分完成**。
- **下一步指针**：保留 **P3-1**（`_USERAMP` 色带 1302 材质、PBR `_Emission/_Normal`、
  `_Disolve_Fade_Range` 需 dump 补一行、`Uber Matcap` 42 材质）。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。

## 14. r59 追加（P3-1 子项：Uber Cubemap 颜色/alpha 槽接通）

- **修了什么**：shader=`Piloto Studio/Uber Cubemap` 的 65 材质 / 38 preset 此前 **0 消费端**
  （`tex/mainTex` 空、`_USEALPHAOVERRIDE` keyword 61/65 不命中）。现接通：
  - 颜色从 `texSlots._Cubemap` 取（mainSlot 优先 cubemapSlot，shader 名检测）；
  - Alpha 始终绑定 `texSlots._AlphaOverride`（绕过 keyword 门控，61/65 无 keyword 也生效）；
  - `_Cubemap` 槽无 ST/OF（identity 即可，已有基础路径）。
- **改动的文件**：仅 `src/core/unityDocFromApi.ts`——
  材质过滤扩到 `shader`、`isUberCubemap` 检测、`cubemapSlot` mainSlot 覆盖、
  `useAlphaOv = kw || isUberCubemap`、aoSlot 加 `_AlphaOverride` fallback、
  `texSlot` 枚举加 `'_Cubemap'`。**无 GLSL / 材质装配变更**。
- **回退开关**：`?legacyCubemap=1`（默认开）。legacy 走 cubemapSlot=null、useAlphaOv=False。
- **验收（200ms 同刻）**：
  - **idx6 solo 30/30 改善 0 变差**（决定性）：
    | 指标 | Legacy | Product | Unity | Δ |
    |---|---|---|---|---|
    | meanAbsDLum | 0.04376 | **0.00049** | — | ↓ 89× |
    | oursMeanLum | 0.06408 | **0.02080** | 0.02032 | +2.4%（was +215%） |
    | worstScore | 0.650 | **0.298** | — | ↓ 54% |
    | cyanPx 30f 合计 | **1,714,632** | **18** | ~1,700 | ✅ 消除 |
  - silver full：`meanAbsDLum 0.06445→0.02553`、`oursMeanLum 0.08934→0.05042`。
- **残余**：`_USERAMP` 色带（1302）、PBR `_Emission/_Normal`（323）、
  `_Disolve_Fade_Range`（需 dump）、`Uber Matcap`（42）。idx12 `cyanPx`（P1-7/P5-8）不变。
  P3-1 仍 🟡 部分完成。缺口 31（Uber Cubemap）闭合。
- **门禁**：`vue-tsc` 0 / `qa-trace` 1905 行 `diffs 0` / `vite build` ✓223 modules。
- **复跑命令**（A/B）：`$env:TIMES="0.2,0.4,...,6"; $env:EXPECTED_OBJECTS="14"; $env:BASE_URL="http://127.0.0.1:5273/"; $env:SOLO_INDEX="12"; node docs/unity-probe/regression-capture.mjs silver_shootingstar tmp-r58/silver/product_idx12`；
  `EXTRA_QUERY="legacyDetailColor=1"` 跑 legacy；再 `py -3 tools/qa-grid200-compare.py --unity docs/unity-ref/silver_shootingstar_solo_grid200/idx12_Clair_Coaster_Offset --ours <dir> --times docs/unity-ref/silver_shootingstar_solo_grid200/times.json --out <cmp>`。
> **【r101 当前指针 · 必读（最新）】** P2-8 的残余**机制已定量闭合、但未采纳**：不是 uv 域、不是几何、不是颜色，而是「主贴图沿长轴/横向的采样尺度」。
> ⓐ **uv 域两侧一致**：Unity `[UV0] idx=4` 四角 uv = 0..1，我方 `?dbgUv=1` 实测也是 0..1；内容在 uv 空间是 `(0.5,0.5)` 半径≈0.27 的圆盘（`.qa-p29\uvmap.py`）。
> ⓑ **新开关（默认关）** `?uvScaleU=<f>` / `?uvScaleV=<f>`（`tile_fragment` 在 `texture2D(map,mapUv)` 前绕 0.5 缩放；`uniform float uUvScaleU/uUvScaleV` 在 pars 声明；装配在 `SpriteBatch.ts` Stretch 分支 `uMaskNoColor` 之后）。缺失该 uniform 的 billboard/trail 路取 0 ⇒ 逐位旧行为。
> ⓒ **轴向归属已验**：`uvScaleV` 动高度（长轴）、`uvScaleU` 动宽度（横向）；`uvScaleV=1.475` ⇒ `0.071×0.076`、`uvScaleU=1.475` ⇒ `0.069×0.104`（baseline `0.082×0.107`）。
> ⓓ **最佳拟合对** `uvScaleV=1.227&uvScaleU=0.906` ⇒ `bbox 0.080×0.091 / cover 0.0056 / maskMean 0.0791 / peak 0.1622`（Unity `0.081×0.095 / 0.0058 / 0.0750 / 0.1622`），长轴 `0.350`(U 0.364)/短轴 `0.570`(U 0.554) ⇒ **四项差 ≤4.5%**。
> ⓔ **不采纳的理由**：这对系数推不出闭式（对比 `4.94`/`2.54`/`0.514` 都不符），按 §9.3 只登记为机制证据。默认仍 `uv 0..1 双轴等尺度 + stretchAnchor=0`，默认帧与 r100i 基准 **SHA256 相同**。门禁 `vue-tsc` 0、`npm run build` ✓。
> ⓕ **下一步**：给这对系数找闭式（候选：`size3D` 保形铺 uv、UberFXSG 第四组 uv 变换、`lengthScale` 与 `size` 的 uv 增量差）。推得出才采纳，推不出就保持现状。

> **【r103 当前指针 · 必读（最新）】** 先把尺子修准，再判 uv：Unity `uv0.x = 我方 + 0.523`（斜率 1.000），但**把平移搬进采样器会变差**，实现被否；残余改成"quad 内 uv 落点"。
> ⓐ **缺口 53（尺子）**：`qa-layer-shot` 的 `timesJson` 必须传真实 `.json` 路径；内联 `{"times":[0.3]}` 会让 `size=NaN` ⇒ 窗口回落 800×600、画布 0 尺寸、全灰帧、时间退回 0.8。预设载入后 `__fastvfx_engine` 过期，必须 `__fastvfx_getEngine()`。工具已改为"覆盖 clientWidth/clientHeight 钉死方形 + `renderFrame()` 后 `toDataURL()` 取缓冲"；默认帧读数与 r100i 基准逐项一致（`0.1624/0.0062/0.0792/0.082×0.107`）。
> ⓑ **缺口 51 撤销**：Unity uv 探针通道开关是 `-vfxUvCh`（0=w 1=z 2=x 3=y）+ `-vfxUvScale`，`-vfxMatProp` 对探针无效属用法错。`ch=2/3, scale=1` 两帧 alpha 256 级、覆盖 58424 px，真值可用。
> ⓒ **拟合（剔饱和，n=15521）**：`u: unity = 0.9996*ours + 0.5230`；`v: unity = 1.0000*ours + 0.0000` ⇒ **只差 u 方向 0.523 平移**，不是尺度。
> ⓓ **实现被否**：新诊断开关 `?uvOffsetU/uvOffsetV`（`tile_fragment` 里 `fract(mapUv+offset)`，默认 0）在 `0.523` 下 `peak 0.1276 / cover 0.0053 / maskMean 0.0672 / bbox 138×140`（baseline `0.1624 / 0.0062 / 0.0792 / 78×102`）⇒ 圆盘被 fract 切成两半。默认帧仍与基准同读数。
> ⓔ **残余重定位**：整片 quad 仍对齐（我方 uv 覆盖 `294..504/338..586` vs Unity `294..508/338..587`），但内容质心 Unity `(450.2,474.7)` / 我方 `(379.9,439.3)`；折到 quad uv 是 `(0.74,0.55)` vs `(0.41,0.41)`。两侧峰值相同 ⇒ 同一张中心高斯被摆在 quad 的不同 uv 位置（**新缺口 54**）。
> ⓕ **下一步**：查 Unity 主贴图这一格在图集里是否偏心（我方 `qa-tex` dump 是 512×512 质心 (0.508,0.508) 的居中图）。若原始格子偏心 ⇒ 定位到桥接层的 uvTile 居中归一（缺口 40 同族）。**在拿到该证据前不再改采样器。**

> **【r103 追加 · 两个新缺口，别急着调参】** uv 探针多倍量程仍截断（缺口 55），quad 尺寸口径互相矛盾（缺口 56）。
> ⓖ **缺口 55**：`-vfxUvScale 0.5`（量程 2）与 `0.25`（量程 4）各渲 u/v，quad 内仍大片读满 255 ⇒ Unity 的 uv0 在该区 ≥4，像素探针拿不到完整场。需要**逐顶点 dump**（新 `UvVertexProbe`，把每片 quad 四角的 uv0.xy 打进日志）。`.qa-p29\uvplane.py` 的平面拟合是剔饱和后**有偏**结果，只能证明"非 0..1 域"。
> ⓗ **缺口 56**：修好工具后重测我方实心 quad —— `anchor=0.663` 得 `213×248`（`x294..507/y338..586`）、`anchor=0` 得 `363×387`（`x343..706/y351..738`）；Unity 探针帧 R=1 的真实光栅覆盖是 `317×345`（`x331..648/y348..693`）。**两个 anchor 都不等于 Unity**，`anchor=0.663` 偏小 1.49×。r100d/r100i 的 `[QUADW]` 投影（`proj-quad2.py` → `214×249`）与 Unity 光栅差 1.48× ⇒ 投影口径（y 翻转 / aspect）有问题，**"尺寸+落位 ≤1.2px"降级为待复核**。
> ⓘ **顺序**：先补 ①真实投影矩阵（用探针帧 R=1 覆盖多边形反推，和 `proj-quad2.py` 逐角比）②逐顶点 uv dump；两者完成前**不改任何采样/几何参数**，也不再动 `stretchAnchor` 默认值。


> **【r104 当前指针 · 尺子结案，别再拿投影当几何】** 缺口 56 结案：`[PXEDGE]` 自报 `aspect=1.333`、`pxPerUnit 3.045 × depth 37.14 ≈ 113 px` ⇒ `WorldToScreenPoint` 用的是 batchmode 里 ≈128×96 的 4:3 虚拟屏，`s0..s3` 不是 1024 方屏像素；`proj-quad2.py` 的 `214×249` 也不该当 Unity 光栅真值。**我方渲染本身没错**：`anchor=0.663` 实心 quad 四角/面积/四边与 `[QUADW]` 方形投影逐项一致（`26538 vs 26872`、`131/258/131/171 vs 132/172/132/260`）。
> ⓐ **Unity 权威几何（光栅 R=1）**：四角 `(432,348)/(648,385)/(474,693)/(331,528)`、面积 `57686`、边长 `219/354/218/206`、短长比 `0.582`。
> ⓑ **anchor 扫描**：`a=0` 面积 74754（比 0.655）；`a=0.100` 面积 61897（0.581）；`a=0.235` 面积 49166（0.595）；`a=0.663` 面积 26538（0.508）。⇒ Unity ≈ **`a=0.10` 再缩 0.96**；默认 `0.663` 比 Unity 小 2.17× 面积，是**误标定**。
> ⓒ **内容侧**：`a=0.235 & uvScale=1.4` 得 `bbox 75×90` 中心 `(434,469)`，Unity `76×89` 中心 `(450,475)`；`peak/cover/maskMean/bbox` = `0.1624/0.0056/0.0793/0.079×0.095` vs `0.1622/0.0058/0.0750/0.081×0.095`（±3%）。残余只剩质心 `(-16,-6)` px。
> ⓓ **别急着写死**：`0.10/0.96/1.4` 都是拟合数，三者不正交。先做 ①`BatchRenderVFX` 里用 `projectionMatrix + RT 宽高` 自算 RT 口径四角（钉死尺子）②对 4 个 anchor 解 (anchor, 尺寸) 二元最小二乘 ③质心 `(-16,-6)` 单独归因。完成前 `stretchAnchor` 默认**保持 0.663**。


> **【r105 当前指针 · r104.3–.5 已撤回】** 尺子钉死：`-vfxQuadDump 1`（`BatchRenderVFX.cs`，用 `projectionMatrix*worldToCameraMatrix` 自算 RT 像素 + 逐顶点 uv0）。idx4 quad = `v0(380.9,587.3) v1(294,487.7) v2(378.2,338.2) v3(508.4,360.9)`、`uv0=(0,1)/(1,1)/(1,0)/(0,0)`，**与 `proj-quad2.py` 方形投影逐位相同、与我方 `anchor=0.663` 对齐 ≤1.5 px**。
> ⓐ **撤回**：探针帧 R=1 的 `317×345`（面积 57686）是 UvProbe 换材质的伪影，不是 quad；"Unity≈anchor 0.10""0.663 误标定"全部作废，`stretchAnchor` 默认 0.663 **不动**。
> ⓑ **缺口 55 结案**：Unity uv0 就是 `0..1`。像素探针多倍量程读满 255 是探针自身问题。
> ⓒ **残余收窄**：峰值 Unity `(448,474)` 折 quad uv ≈ `(0.00,0.50)`（= `v0–v3` 边中点 `(444,474)`），我方 `(378,436)` ≈ 中心 `(0.5,0.5)` ⇒ 只有 **u 半格平移**，与 r103 的 `+0.523` 同源；v 无偏。
> ⓓ **偏心不在贴图**：`.qa-p29\unitex.py`（.meta guid 链路，不进 Unity）解析出 idx4 用的 `FuzzAdd_Soft.mat` 其 `_MainTexture` guid `0000000000000000f000000000000000` = **Unity 内置 64×64 径向图**；同工程外部贴图 alpha 质心全是 `(0.500,0.500)` 级。⇒ 偏移发生在采样映射，不在资产。
> ⓔ **坑**：`[RTQ]` 里加 `Graphics.Blit` 导贴图会让 Unity 在 batchmode 卡死（log 停 87658 字节），已强杀清 lockfile。batchmode 禁 Blit/ReadPixels。
> ⓕ **下一步**：① `[RTQ]` 再打 `mesh.uv2 / colors32 / tangents`，看半格偏移是否来自第二套 uv 或顶点打包；② 干净则做单参数 `?uvShiftU`（`mapUv.u += shift`，采样器本身就是 repeat，**不要 fract**）只验 `0.5` 一个值；③ 判据固定为峰值位置 `(448,474)` 与 `bbox 76×89`，不再用 quad 覆盖面积（会被伪影污染）。


> **【r106 当前指针 · 顶点流干净，嫌疑转到侵蚀/溶解】**
> ⓐ `[RTQ]` 已扩成全属性：idx4 的 `uv0` 就是 `0..1`、**无 uv2、无切线**、`colors32` 四角同为 `(49,85,176,126)` ⇒ 顶点侧不可能造成 u 半格平移。
> ⓑ 嫌疑落到片元侧侵蚀：`_DISABLEEROSION=0`、`_DetailDisolveChannel=(0,0,1,0)`、`_Disolve_Fade_Range=(-0.25,1,0,0)`。它能把居中高斯只留一侧，把质心从 quad 中心 `(390,443)` 推到实测 `(451,475)`。
> ⓒ **下一步**：Unity 加 `-vfxMatProp "_DISABLEEROSION=1"` 渲同一帧看质心是否回中；回了 ⇒ 侵蚀口径问题；没回 ⇒ 才动采样 uv（且用 `repeat`，别用 `fract`）。我方对照先证 `?dbgNoDissolve=1` 在 idx4 上是不是活的（缺口 46）。
> ⓓ 已提交台账：`cc80a2b`（r105）、本轮 r106。


> **【r107 当前指针 · 侵蚀否证，残余是 u 轴镜像 + 半格】**
> ⓐ `-vfxMatProp "_DISABLEEROSION=1"` 与默认帧 **SHA256 完全相同**（`7B13BA96…`，峰值/质心/n 逐项一致）⇒ t=0.3 没有侵蚀在起作用，**侵蚀假设撤回**。
> ⓑ **双线性反演**（梯形不能仿射解；`P(0.5,0.5)=(390.4,443.5)`）：Unity 峰值 `(448,473)` → uv `(-0.019,0.490)`、质心 `(-0.052,0.491)`；我方峰值 `(378,436)` → `(0.616,0.498)`、质心 `(0.579,0.507)`。⇒ **v 完全对齐，u 差 ≈0.6**；Unity 内容正好落在 quad 的 u=0 边中点 `(444.6,474.1)`。
> ⓒ **u 轴是镜像的**：同一世界点 `(378,338)` Unity 是 `(1,0)`、我方 `(0,0)`；`(508,361)` 反过来；`(381,587)` Unity `(0,1)`、我方 `(1,1)` ⇒ `u_unity = 1 - u_ours`。高斯对称所以镜像不产生位移，但 u 上还差半格。
> ⓓ **我方自己也不在中心**（质心 uv 0.58）⇒ 必须先用 `?dbgUv=1` 读"blob 中心处我方的真实 uv"，分清是 uv 场偏了（`quarksBridge` uvTile）还是贴图采偏了（`tile_fragment`）。
> ⓔ **下一步**：① `?dbgUv=1` 读中心 uv；② 对齐 u 轴镜像（改 uv 分配顺序，画面不变但符号会正）；③ 平移只能用 `repeat`，`fract` 已证会切两半。

【r108 当前指针】
ⓐ 结论：残余只剩一条 —— Unity 内容在 quad 的 u≈0 边（uv `-0.013`）、我方在正射影中心（`0.515`），差 0.507 个 tile；v 两边都是 0.49，完全对齐。
ⓑ r107.3「u 轴镜像」**已撤回**：`?dbgUv` 帧四角 uv 与 `[RTQ]` 四角 uv 逐位相同（`(378,338)=(1,0)`、`(507,361)=(0,0)`、`(294,487)=(1,1)`、`(380,586)=(0,1)`），取向一致。
ⓒ 反演口径改用 homography：`uv(0.5,0.5)->(379.3,437.3)`（双线性近似的 `(390.4,443.5)` 偏 13px，别再用了）。
ⓓ 贴图定案：`Default-Particle 64x64 RGBA32 wrap=Repeat off=(0,0) scale=(1,1)` ⇒ 位移不出在贴图 transform、也不出在资产偏心。
ⓔ `?uvOffsetU=-0.5` 实测 `peak (574,544) / cover 0.0159 / bbox 0.244x0.229`：fract 切两瓣，产品路径否。
ⓕ 下一步唯一实验（决定性）：Unity `-vfxMatProp "_USESOFTALPHA=0"` 渲 idx4 t=0.3，看是否出现第二瓣 ⇒ 验 H9（`u'=fract(u+0.5)` 被软边压掉一半）。命令模板仍按 r105 那条，只多一个 `-vfxMatProp`，输出到 `.qa-p28/r108-softoff`、日志 `.qa-p28/logs/r108-softoff.log`；`_composite` 与 `idx04_*/` 都要看。

【r108 追加 · 开工前先读】
ⓖ `_USESOFTALPHA=0` + `-_USESOFTALPHA` 实测：log 报"已覆盖"，但单层帧 SHA 与默认帧**逐字节相同** ⇒ 与 r107.1 的 `_DISABLEEROSION=1` 同一种现象。**r107.1 侵蚀否证降级为"无证据"**，不要再当结论用。
ⓗ 活性判据（下一步先做这个，一次一个属性）：`-vfxMatProp "_Alpha_Clip_Threshold=0.999"` 应把 quad 裁空。若 SHA 仍相同 ⇒ 覆盖路径打错材质实例，必须先修 batcher（找真正被绘制的那个 Material），否则所有 MatProp 实验全部作废。
ⓘ 用法坑：`-vfxMatProp` **不接受逗号多值**（塞多个会什么都不渲，只落 index.json/times.json）。一次一个属性、多次跑。

【r109 当前指针 · 先读这段再动手】
ⓐ 基准换了：**Unity 真 quad = 317x345，四角 (432,348)/(648,385)/(474,693)/(331,528)**。出处 `.qa-p28/r109-quadtex`（`-vfxMatTex 1` 分区色块帧）非黑 bbox `331..648 / 348..693`。r103 的 UvProbe R=1 与 r104 的 raster 四角都是同一组数 ⇒ 三方一致，不要再怀疑。
ⓑ `[RTQ]`/`[QUADW]` 的 214x249 **作废**：它与我方 `anchor=0.663` 的 213x248 重合，是循环标定。缺口 56 重开，几何基准只能用光栅尺寸（分区色块帧 / UvProbe 覆盖帧）。
ⓒ 内容落点真相：用真 quad homography 反演 —— Unity `(0.504,0.491)`（正中）、我方 `(1.034,0.499)`（大 quad 的 u=1 边）。两边都在各自 quad 正中 ⇒ **uv/采样链路完全正确，别再加 offset/scale**。`uvScaleU/V`、`uvOffsetU/V`、`uMaskNoColor` 之后的任何 uv 改动都不采纳。
ⓓ MatProp 覆盖已证明是活的：`-vfxMatProp "_MainTextureChannel=0:0:0:0"` ⇒ 整帧黑（SHA `2736C1B4...`）。向量写法必须 `k=r:g:b:a`，一次一个，别用逗号。
ⓔ H9 作废（软边压不掉第二瓣）；r107.1 侵蚀否证恢复有效。
ⓕ 下一步：拿我方 `?dbgConst=1&bg=0` + `?stretchAnchor=` 扫（0.0/0.1/0.235 的面积为 74754/61897/49166，真值 57686），**匹配四角而不是只配面积**，然后一次性改默认几何。

【r110 当前指针】
ⓐ P2-8 尾项 idx4 已采纳：`uStretchAnchor` 零速默认 **0.15**、`uUvScaleU/V` 掩码贴图默认 **1.5**，回退 `?legacyStretchAnchor=1` / `?legacyUvScale=1`。默认帧 SHA `C921E48B82BC2952060114ACFE6F6A9735CAA642804651A7FAD4E1A5AF672139`，与 `?stretchAnchor=0.15&uvScaleU=1.50&uvScaleV=1.50` 逐字节相同。
ⓑ 验收表见 §8.r110.4：cover 0.0056（U 0.0058）、bbox 0.079×0.093（U 0.081×0.095）、peak/meanLum 逐位相同、峰值 (444,476) vs (448,473)。残余只有 maskMean 高 6%。
ⓒ **未验证项**：idx5/idx6 同族层被一并收窄（idx5 bbox 0.060×0.055→0.037×0.035），但 `byIndex/idx05` 没有 t=0.3 真值，没做同刻 A/B。下一步若要确认，先抓 idx5/idx6 的同刻 Unity solo 帧（`-vfxSoloIndex 5/6 -vfxTimes 0.3`）。
ⓓ 几何基准永远用光栅尺寸（分区色块 `-vfxMatTex 1` 或 UvProbe 覆盖帧），`[RTQ]`/`[QUADW]` 作废（缺口 56 结案）。

【r111 当前指针】
ⓐ r110 的"全局翻默认"（anchor 0.15 + uv 1.5）**已撤销**：idx5 同刻真值 cover 0.0024 / bbox 0.058×0.053，我方 uv=1 时 0.0026 / 0.060×0.056（近乎全等），翻默认后缩成 0.0010 / 0.037×0.034。
ⓑ 现状默认：`uStretchAnchor` = **0.663**、`uUvScaleU/V` = **0**（关闭）。idx4 默认帧 cover 0.0062 / bbox 0.082×0.107 / peak 0.1624；`vue-tsc` 绿。
ⓒ 关键新事实：**锚点与 uv 足迹逐层不同**。idx4（content/quad 26%）要 0.663 + 1.5；idx5（47%）要 0 + 1.0。任何单一常数必在一侧变差。
ⓓ 新工具链（逐层求值的标准流程）：`-vfxSoloIndex N -vfxTimes 0.3 -vfxMatTex 1` → 量 quad 四角；同层再跑一次去掉 `-vfxMatTex` → 量内容 bbox；两者相除得该层 `uvFootprint`，`[QUADW]` 的 offset/L 得 `anchor`。
ⓔ idx5 已入账（可复用）：`.qa-p28/r111-u5c/idx05_FuzzAdd_Soft/idx05_FuzzAdd_Soft_00.png`（内容）、`.qa-p28/r111-u5/idx05_*/idx05_*_00.png`（quad 足迹 L(388,486) R(512,482) T(426,419) B(474,550)），日志 `r111-u5.log` / `r111-u5c.log`。
ⓕ P2-8 仍 🟡：idx4 指标贴合但 quad 213×248 ≠ Unity 317×345，内容被裁，质心偏 (18,17)px。

【r112 当前指针】
ⓐ 兼容开关已清空：全库不再有 `?legacy*`，同类语义 A/B（`stretchedUberfx` / `blendOne` / `spriteSizeCal`）一并删除，保留的是已确定的语义。
ⓑ 零行为变化验收：idx4 t=0.3 默认帧 SHA `DF30925FA917` 与清理前逐位相同；idx5 `cover 0.0015 / bbox 0.044×0.045` 不变；silver idx12 / rpw idx21 冒烟正常。
ⓒ 门禁：`vue-tsc` 0、`qa-trace` diffs=0、`vite build` 通过（1525.98 → 1519.80 kB）。
ⓓ 若后续要 A/B 某个语义，做法是加回**有明确默认的**开关（缺失=当前语义），不要复活「默认关、新语义靠 URL 打开」的补丁形态。
ⓔ P2-8 仍 🟡（idx4 quad 几何 213×248 vs Unity 317×345，逐层锚点未落表；idx5 缺 1.35× 尺寸未查）。

## 【r113 当前指针】

ⓐ **本轮做了什么**：把 StretchedBillBoard 的 quad 锚点从「全局常数 0.663」改成「逐层几何侧表」。
锚点不是全局参数（r111 已证 idx4 需 0.663、idx5 需 0），所以删掉唯一分支、直接实现数据驱动语义：

- 侧表 `public/unity-presets/stretch-geometry.json`：`presets.<slug>.systems[{idx,name,anchor,evidence}]`，
  只登记**已量过**的层，另列 `unmeasured` 清单。
- `unityLibrary.mergeStretchGeometry(apiRaw, apiFile)`：一次 fetch + 缓存，按 **idx 精确配对**，
  名字不符跳过（holy_trail 有 4 个同名 `FuzzAdd_Soft`）；未登记层不加字段。
- 透传链：`unityDocFromApi.convertSystem` → `ParticleDoc.stretchAnchor`（`types.ts`）→ `quarksBridge`
  → `ParticleSystem.rendererSettings` → `VFXBatch.StoredBatchSettings` → `SpriteBatch`
  （`this.settings` 才是建材质读的那份，漏 `VFXBatch` 那一行就恒回退）。
- `BaseBatchedRenderer` 的批合并签名加了 `stretchAnchor`（不同锚点不能并批，否则后者 uniform 覆盖前者）。
- `SpriteBatch`：`anchor = settings.stretchAnchor ?? 0.663`；`?stretchAnchor=` 保留为诊断覆盖。

ⓑ **验收（已跑）**：idx4 帧 RGB SHA1 `4DDA7BE17857` 与 `r112-def4`/`r112b-def4` **逐位相同**；
idx5 `cover 0.0015 / bbox 0.044×0.045` → **`0.0026 / 0.060×0.055`**（Unity `0.0024 / 0.058×0.053`，
`peak 0.1519`/`maskMean 0.0709` 不变 = 只动几何）；未登记层 rpw idx21 SHA1 `76DB481D33AF` 与基线逐位相同；
`vue-tsc` 0、`qa-trace` `diffs=0`、`vite build` 通过（1519.95 kB）。

ⓒ **怎么续**：表还缺 8 层（holy idx6/7/9/10/11/19/21/22 全在 `unmeasured`）。下一轮按「每层一张
`-vfxMatTex 1` 分区色块帧 → 量 Unity 真 quad 四角 → 投影该粒子世界位到屏幕 → `anchor = (quad中心−粒子投影)/L`
反解」逐层落表，再扩到 rpw / silver 的 stretch 层。**不许**用 A/B 指标反推锚点（那是拟合），只能拿几何量。

ⓓ **别碰**：`uvScale`（r110 的 1.5）没进表——idx4 与 idx5 的内容/quad 比不同（26% vs 47%），
套 1.5 会把 idx5 打回 0.0010。采样足迹要单独立 `uvFootprint` 字段后再等 A/B。

## 【r114 当前指针】arpg_arcane_aura：真值 quad 直取 + 三处根因修复

ⓐ **换了取证手段**：给 Unity 加 `-vfxQuadDump 1`，逐系统打出 quad 屏幕四角与 `quadEdge`（日志 `.qa-p28\logs\qd5-aaura.log`），
不再只看 cover/bbox。合成帧只判整体。

ⓑ **修了三处**（均已默认生效、无 URL 开关）：
1. Stretch 长轴 = **粒子当前速度的反向**（`uStretchAxisSign` 逐层下发，只对「startSpeed 全 0 + velocityOL」组取 -1）；
2. `stretchZeroSpeed` 门收窄为「startSpeed 全 0 **且没有** velocityOL」（r79 只看 startSpeed 是错的）；
3. Mesh 层补 **3D 初始旋转**（`has3DStartRotation`，aura idx8 的 `startRotationX=90°` 让 XY 盘躺平）。

ⓒ **验收**：合成 cover `0.1422/0.1536/0.1625/0.1502` vs Unity `0.1401/0.1476/0.1612/0.1495`；idx8 正圆→扁环
`0.315×0.092`（Unity `0.254×0.082`）；idx3 与 Unity solo 完全一致（0.405×0.405 / maskMean 0.0717 vs 0.0718）；
holy idx4/5、rpw idx21 无退化（rpw 反而更贴 Unity）；`vue-tsc` 0、`qa-trace` diffs=0、`vite build` 1521.82 kB。

ⓓ **下一步（按证据走）**：
- idx5 长度偏高 1.4×（我方 3.49 世界单位 vs Unity quad 长 2.586）：用「同层只改 sizeY 再量 quad」的单变量实验定
  `sizeY`/`lossyScale` 谁进长度；**不要**用系数压。
- 合成整体暗 25% + idx5 偏暖黄：查材质 ramp（`_MidColor/_WhiteColor`）与 `colorOL` 的复利口径，用 Unity
  `-vfxMatTex`/`[RTQ] col` 的顶点色已经拿到（idx5 `(255,244,181)`、idx6 `(23,4,166)`）作锚。
- `stretchAxisSign` 需抽样复核其余 Stretch 层（2826 层），方法同本轮：quad 四角 + 粒子投影。

ⓔ **别碰**：不要为了 cover 更接近而调 size/alpha 系数（§9.3）；不要再走「把 nativeAxisBounds 传 null」那条路
（已实测无效，正圆根因是漏 3D 旋转）。

## 【r115 当前指针】size3D 逐轴曲线 + 逐粒子真值工具

ⓐ 新增 Unity 侧 `-vfxPartDump 1`（`BatchRenderVFX.cs` `DumpParticles`），逐粒子打
`[RTP] n=.. | pN age=.. size=.. start=.. vel=.. pos=..`。判「拉伸长度是否随寿命/逐粒随机」必须有这个，
`BakeMesh` 只给一片合并 quad，判不出。

ⓑ 修：`size3D` 的 Y/Z 原来是 `ConstantValue(sizeYmax)`（恒上界），api 其实逐轴导出 mode。
现保留 `sizeYT/sizeZT` 并走 `axisSizeGen`（TwoConstants→IntervalValue）。idx6 cover 0.0283→0.0427（Unity 0.0408），合成 cover 与 Unity 差 ≤4%。

ⓒ 结论更正：idx5 的 bboxH 早期偏大（0.342 vs 0.233）**不是**长度口径错，而是随机抽样
（Unity t=0.4 只有 2 粒、sizeY≈1.08；我方 2 粒≈1.42）；t=3.6 两侧收敛 0.341 vs 0.329。
**不要再动** size 的乘数。

ⓓ 下一步：合成 `maskMean` 仍低 ~20%，已排除颜色（`[RTQ] col` 与粒子色逐点对齐、colorOL 的 age/life 口径正确）
⇒ 查 alpha 梯度与贴图填充率（idx5 `a` 键 `[[0,0],[0.956687,0.102937],[1,0.717647],[0,1]]` 的 [alpha,t] 解析、
`_AlphaOverride` 遮罩强度）。判据用 `-vfxMatTex 1` 分区色块帧的填充率，不再看整体亮度。

## 【r116 当前指针】

**提交**：见本轮 commit（Stretch 层按 `_USERAMP` 装配 UberFXSG 色带 + `UBERFX` define 归位）。

**已改文件**
- `src/vendor/quarks/three/SpriteBatch.ts`：`RenderMode.StretchedBillBoard` 分支新增
  `const uf = this.settings.material.userData?.uberfx; if (uf && uf.rampOn === true) applyUberfx(defines, uniforms, uf);`
  注释里带同机位 A/B 表（哪些层该装、哪些层装了会压暗）。
- `src/vendor/quarks/three/uberfxMaterial.ts`：`defines['UBERFX']` 从函数首行移到 `if (!uf) return;` 之后。

**验收数据（同机位 cam 0,4,12 / target 0,1.5,0 / fov 46）**
- 合成 cover：`0.1436/0.1548/0.1618/0.1500` vs Unity `0.1401/0.1476/0.1612/0.1494`（±5% 内）。
- 合成 maskMean：`0.1278/0.1360/0.1717/0.1489` vs Unity `0.1462/0.1930/0.2105/0.1967`（−13%~−18%，比 r115 好 5~11%）。
- idx5 solo：cover `0.0109→0.0363`、maskMean `0.1264→0.1304`、peak `0.5369→1.0`、颜色深蓝→**品红羽**（Unity solo 同观感）。
- 回归（逐位回到 r115 基线）：rpw idx19 `0.4549`、idx21 `0.0458`、holy idx4 `0.0216`、idx5 `0.0203`。

**产物**：Unity 真值 `.qa-p28\r116-aura-all\`（t=0.4/2.4 合成，0.1462/0.2105）；
我方 `.qa-p28\r116-k-full\`（合成四时刻）、`r116-k-aura5\`（idx5 solo）、`r116-s5quad\`（`?dbgConst=1` 全 quad 足迹）；
基线对照 `.qa-p28\r116-base-*`（stash 后同机位）、`.qa-p28\r116-with-*`（无条件装配）；
差分脚本 `.qa-p28\_diff_grid.py`（8×8 网格 ±亮度）。

**下一步（按证据走，别再从 alpha 下手）**
1. 8×8 差分的形态是「顶部 +7 / 中部 −26」，属**亮区位置差**而非强度差：查三色带沿寿命轴的插值位置
   （`rampMidPos` / `rampMidPos1`，api 里对应 `_MidColor` 的分位）是否与 Unity 一致。
2. idx5 全 quad 足迹 0.182×0.356 vs Unity 176×244 px（1.5× 高度差）仍是 `sizeY` 随机抽样，**size 乘数不要动**。
3. 缺口 46 未闭合部分：`c_MainTextureChannel` / `c_MainAlphaChannel` 的 swizzle 语义（Unity 侧 0.5 权重到底是
   「选通道」还是「乘权重」）未标定，标定后再考虑把非 ramp 层一起接上 UberFXSG。
4. 台账续写前先 Read `docs\ROADMAP.md` 末尾（现 `### 8.r116`）与本文件。

**常用**：dev 端口 5273（HMR 偶尔失效，改 vendor/GLSL 后建议重启 dev 再抓帧——本轮就踩到「量到的是旧模块」）；
`node tools/qa-layer-shot.mjs` 单层、`node tools/qa-solo-grid.mjs` 合成；统计 `py tools\qa-perframe.py <dir>`。

## 【r117 当前指针】

**本轮做了什么**：把 UberFXSG 色带的两个中点真值打通到 Web 端。

1. 证伪 r116 留下的假设「色带沿寿命轴插值位置错」——ramp 输入是贴图 RGB 的饱和度，与寿命无关。
2. 找到真正的错：`_MiddlePointPos`/`_MiddlePointPos1` **不是** shadergraph 默认的 0.5/0.5，
   `ARPG_Arcane_Trail_02_M.mat` 是 `-0.056 / 0.552`，而 `unity-api` dump 的 `m_Floats` 白名单没导出它们，
   Web 端一直按 0.5/0.5 算 → `t0` 外插到 -0.30（Unity 只到 -0.061）→ 色带被外插成 1.3Mid-0.3Last → peak 恒 1.0。
3. 撤回上一轮那个「Lerp 端点写反」的错误判断：HLSL L806/L807 证明 `_Property_4528=Last`、`_Property_bfa9=Mid`，
   L896 是 Lerp(Last, Mid, t0)，我方 mix(Last, Mid, t0) 本来就对。代码里补了出处注释。

**改了哪些文件**
- `D:\unity-editor\projects\VFXRef\Assets\Editor\BatchRenderVFX.cs`：`m_Floats` 白名单 +4 项
  （`_MiddlePointPos`、`_MiddlePointPos1`、`_Desaturate`、`_MultiplyNoiseDesaturation`）。
  重导命令：`Tuanjie.exe -batchmode -quit -projectPath D:\unity-editor\projects\VFXRef
  -executeMethod VFXBatchRenderer.DumpSystems -vfxOnly ARPG_Arcane_Aura
  -vfxDump D:\sgames\fast-vfx\public\unity-presets\unity-api -logFile <绝对路径>`（约 4 分钟）。
- `public/unity-presets/unity-api/arpg_arcane_aura.json`：重新生成，idx5/idx7 现带 `f_MiddlePointPos=-0.056`、
  `f_MiddlePointPos1=0.552`。TS 链路（`unityDocFromApi.ts:1068-1070` → `quarksBridge.ts:1039-1041` → `uRampMidPos/1`）早已就位，未改。
- `src/vendor/quarks/three/shaders/chunks/tile_fragment.glsl.ts`：只补注释，逻辑零改动。

**验收（同机位 0,4,12 → 0,1.5,0，fov46，1024；我方 `.qa-p28\r117-full`）**
- 合成 meanLum 与 Unity 已拉平：`0.0389/0.0383`（t=0.4，+1.6%）、`0.0523/0.0512`（t=2.4，+2.1%）。
- 但空间分布仍偏：cover `0.1770 vs 0.1401`（+26%），maskMean `0.1232 vs 0.1462`（−15.7%）。
- idx8（Mesh）maskMean/peak 与 Unity 逐位相同（`0.1307/0.4359` vs `0.1317/0.4359`），只是 bbox 大 1.24×。
- idx7 maskMean 仍高 34%（`0.2313 vs 0.1730`）、idx5 高 18%（`0.1336 vs 0.1134`）。

**下一轮入口（按证据优先级）**
1. **Mesh 层几何尺度 1.24×**：idx7/idx8 的 maskMean 与 peak 都对、只有足迹偏大 ⇒ 纯尺度问题。
   链路 `unityMeshes`（归一化到 max-span=1）→ `transformedMesh(raw, meshBoundsMaxAxis(), lengthScale, pivot3, nativeAxisBounds)`。
   idx8 `meshBounds.size=[2,2,0]`（原生 span 200 ⇒ FBX 导入 0.01 后正好 2，说明 api 已是运行时口径）；idx7 `[2.358,2.369,0.053]`。
   1.24 既不是 2× 也不是 0.5×，需要新的 Unity 侧硬证据，优先 `-vfxQuadDump`/`-vfxPartDump`，
   **不要再靠 `-vfxMatTex`（idx8 只吐一个 66×25px debug 块）**。
2. idx7/idx5 残余亮度（+34%/+18%）：mp 真值化后仍偏高，下一步查 `_DetailMultiplyChannel`（`[0,0,0,0]` ⇒
   HLSL L926-936 的 Branch 落到 float3(1,1,1) 再乘 Saturation）与我方 `UBERFX_DETAIL` 门控是否一致。
3. 合成 cover 偏大 26%：主要在 idx5/idx7，等 1. 解决后重测。

**常用命令**
- 抓我方合成：`node tools/qa-solo-grid.mjs http://127.0.0.1:5273/ arpg_arcane_aura <outDir> <times.json> 1024`
  （**不要传 soloIndex**；`qa-layer-shot` 的 -1/0 会把所有对象隐藏 → 全黑）。
- 抓我方单层：`node tools/qa-layer-shot.mjs <url> arpg_arcane_aura <idx> <outDir> .qa-p28\t-aaura.json 1024 --cam "0,4,12" --target "0,1.5,0" --fov 46`
- 统计：`py tools\qa-perframe.py <dir>`；Unity 真值：`.qa-p28\r116-aura-all`、`.qa-p28\r117-solo7`、`.qa-p28\r117-solo2`、`.qa-p28\r114-aaura-solo\idx08_Radial_Noise`。
- 改 vendor/GLSL 后必跑：`npx vue-tsc --noEmit`、`node tools/qa-trace.mjs`、`npx vite build`。
- 老坑：GLSL 模板串注释里**不许出现反引号**（本轮踩了两次，报 TS1005 且截断模板）。

## 【r118 当前指针】

**本轮结论（重要更正）**：r117 记下的「Mesh 层几何放大 1.24×」是**错的**，已用 Unity 逐粒子真值推翻。

- 真值来源：`Tuanjie.exe -executeMethod VFXBatchRenderer.RenderAll -vfxOnly ARPG_Arcane_Aura
  -vfxSoloIndex 8 -vfxPartDump 1 -vfxTimes 0.4 ...`，输出打在 log 的 `[RTP]` 行：
  `[RTP] t=0.4 sys=Radial_Noise mode=Mesh n=1 | p0 age=0.38/3 size=2.2 start=2.2 vel=0,0,0 pos=0,0,0`
- 我方世界尺寸 = 归一化 span 1 × meshBoundsMaxAxis 2 × size 2.2 = 4.4；Unity = 原生 span 2 × size 2.2 = 4.4，**逐项相等**。
- 之前看到的 bboxW `0.315 vs 0.254` 是**阈值型指标的假象**：bbox/cover 对边缘微光敏感，会随边缘软硬漂 ±30%。
- 换用累积半径后（`.qa-p28\_radprof8.py`，40 环能量剖面）：质心 (510.7,518.9) vs (511.0,516.0)、
  **r90 完全相同 0.7875**、r50 我方 0.5375 vs 0.5625、能量密度 19.0 vs 18.6（+2.2%）。形状/尺度/亮度全部对上。

**判据纪律（新增，务必遵守）**
1. 判断尺度只能用累积半径（r50/r90）或 Unity `[RTP]` 的 `size/start`，**不要再用 bboxW/bboxH 比尺度**。
2. Unity 逐粒子真值入口是 `-vfxPartDump 1`（log 里 `[RTP]` 行）；`-vfxMatTex 1` 对 idx8 只吐 66×25px debug 块，不可用。
3. `?dbgConst=1` 的全 quad 足迹含双面/透视，不能直接和可见环 bbox 比。

**未闭合**
- idx8 我方比 Unity 稍软稍亮（能量密度 +2.2%、r50 内收 4.7%）：查 `Tx_Noise_29` 的 mip/各向异性 +
  `_USEUVOFFSET` 下 `st=[5,3] / of=[0,1.3]` 的 wrap 方式（Unity `GetTransformedUV` 交给 sampler 重复，我方 `fract` 折回），
  以及 `_DistortionIntensity=0.2`。
- 合成 cover 偏大 26% 的主因是 idx5 竖直羽高 1.5×（`sizeY` TwoConstants 逐粒抽样，r115 明令不动 size 乘数）与边缘软硬，不是尺度。
- idx7 maskMean 仍高 34%（0.2313 vs 0.1730），mp 真值化后未收敛，待查 `_DetailMultiplyChannel=[0,0,0,0]` 下 HLSL L926-936 的 Branch 落到 `float3(1,1,1)` 再乘 Saturation 的语义。

**HEAD**：`94b3bf7`(r117)。本轮只改文档，未改代码；门禁沿用 r117 结果（vue-tsc 通过 / qa-trace diffs 0 / vite build 1522.64 kB）。

## 【r119 当前指针】

**本轮做了什么（代码 2 文件）**
- `src/core/unityDocFromApi.ts`：`s.sizeOLAxes` 存在时把 `separateAxes` 带进 `base.sizeOL`（原来只带标量 `keys`）。
- `src/core/quarksBridge.ts`：`separateAxes` 为真且三轴有 live 轨时，改挂 `Q.SizeOverLife(Q.Vector3Function(三轴 TrackCurveGen))`；
  其余层仍走标量路径，行为不变。
- Unity 侧 `BatchRenderVFX.cs`（不在本仓库）：`[RTP]` 行新增 `s3=`（`GetCurrentSize3D`），否则 size3D 系统的标量 `size` 只是 X 轴，判不出竖直羽长。

**为什么改（真值）**
`[RTP] t=0.4 Aura_Vertical p0 s3=0.598,1.076,1 / p1 s3=0.757,0.993,1`；`t=1.2` 五粒 y = 1.138/1.05/1.043/1.202/0.952。
Unity 逐轴独立 + 逐轴 SizeOL（X 1→0.812、Y 0.596→0.852→1、Z 1）。我方此前用 X 曲线同乘三轴：
Y 拿 0.96（应 0.88）、Z 拿 0.975（应 1.0），且 Y 的「短→长」被换成「长→短」。

**验收（同机位）**
- idx5 solo bbox 高 0.350→**0.290**（Unity 0.232）；合成 t=0.4 cover 0.1770→**0.1409**（Unity **0.1401**，−0.6%）。
- 代价：合成 t=0.4 meanLum 0.0389→0.0338（Unity 0.0383）、maskMean 0.1232→0.1142（Unity 0.1462）。
  面积对齐了，亮度/白热度还差 ⇒ 残余能量不在几何侧。
- 库级 A/B（stash 前后，`1_common_white` / `1_lightning_nova` 合成 t=0.4/1.5）：meanLum −2.5%~+0.6%、cover ≤1%，无系统性劣化。
  注意影响面：全库 `sizeOLAxes.separateAxes=true` 共 **2015 层**（1861 层 X≠Y）。

**门禁**：`npx vue-tsc --noEmit` 通过 / `node tools/qa-trace.mjs` diffs 0（1905 行，一致 1779 派生 104 无出处 22）/ `npx vite build` 通过（1,522.93 kB）。

**未闭合（按证据，不臆断）**
1. 合成 maskMean 低 22%（t=0.4 0.1142 vs 0.1462；t=2.4 0.1330 vs 0.2105）＋ meanLum 低 12%/24%：cover 已对齐，
   说明我方「铺得一样大但更暗」。首要嫌疑是缺口 46：`c_MainTextureChannel` / `c_MainAlphaChannel`
   0.5 权重到底是「选通道」还是「乘权重」；其次是 ramp 的 S（贴图饱和度）分布与 `White/Mid/Last` 端点。
2. idx5 solo maskMean 仍高 18%（0.1330 vs 0.1130）、bbox 宽 0.155 vs 0.107：宽度差属贴图 alpha 覆盖宽度，
   不是 quad 宽度（quad 1.21~1.55 vs Unity 1.434）。
3. idx7 maskMean 高 34%（0.2313 vs 0.1730）未收敛，待查 `_DetailMultiplyChannel=[0,0,0,0]` 下 HLSL L926-936 的 Branch。

**抓帧工具现状（重要）**：`tools/qa-layer-shot.mjs` 在本机当前布局下 `画布 {w:0,h:0}`、`toDataURL` 返回 `data:,`。
本轮用 `.qa-p28\_shot.mjs` 代替：覆盖 canvas/父节点 clientWidth+Height → `e.resize()`（composer/bloom/depthTarget 一起改）
→ 同栈 `renderFrame(t)` + `toDataURL`。后续抓帧直接用它（`node .qa-p28/_shot.mjs <url> <presetId> <idx|-1> "<t1,t2>" <outDir>`）。

**HEAD**：`a144b7a`(r118) → 本轮提交（r119，代码 2 文件 + 台账 2 文件）。


## 【r120 当前指针】

**本轮改了什么**：只改一处口径 —— Mesh 层的网格基准尺寸不能用 `bounds.worldSize`（`= size × lossyScale`），
因为 `unityDocFromApi` 已把 `doc.transform.scale` 设成 lossyScale 并由 `object.scale` 承担节点缩放，再用
worldSize 会**二次乘 lossyScale**。三处同口径改为本地 `bounds.size`：
`quarksBridge.ts:779-785 meshBoundsMaxAxis`、`particles.ts:175-181 meshBoundsMaxAxis`、`quarksBridge.ts:2280 boundsSize`
（后者供 `alignMeshAxis` 轴置换）。idx7/idx8 bbox 比值 1.204/1.24 与 lossyScale=1.2 闭合，是这条的直接证据。

**验收**：idx7 bbox 0.254×0.084→**0.221×0.070**（Unity 0.211×0.066）；idx8 bbox 0.315×0.092→**0.262×0.076**
（Unity 0.254×0.082）、maskMean 0.1308 vs Unity 0.1317。合成 t=0.4 cover **0.1409 vs 0.1401**、bbox
**0.429×0.411 vs 0.433×0.410**；t=2.4 cover **0.1619 vs 0.1612**、bbox **0.471×0.439 vs 0.479×0.437**。
⇒ 几何侧已收敛到 ±1%，**残余全是能量侧**：合成 maskMean 0.1060 vs 0.1462（−27%）、0.1447 vs 0.2105（−31%）。
库级 A/B（`1_common_white` / `rock_pulsing_wall`）：meanLum −3.3%~+7.0%、cover −2.0%~+4.6%，双向、无层消失。

**下一步唯一主线（已有定案依据，别再猜）**：**主体贴图的 `_MainTex_ST` 与 panning 我方从未实现**。
- Unity 真值：`GetTransformedUV(uv)=uv*ST.xy+ST.zw`（core RP `Texture.hlsl`）；`uberfxsg.hlsl:851-862`
  主体 uv = `TilingAndOffset(uv0, 1, _MainTexturePanning×time)` 再过 `GetTransformedUV` ⇒
  **样本 uv = (uv0 + pan·t) × ST + OF**，采样器用贴图自身 wrap（Clamp）。
- 我方缺口：`tile_fragment.glsl.ts` 主体（L26 `mapUv = vUv` / L62 `texture2D`）没做 ST/OF/pan；
  `st/of` 被接到 `tex.repeat/offset`（走 `vMapUv`/`mapTransform`，主体不读）；`pan` 与
  `uDistortTime/uDetailTime/uAlphaOvTime/uDisolveTime` 全库无更新点（恒 0，panning 不动）。
  对照：AlphaOverride / DetailNoise / Dissolve 三条我方**已**按该公式实现，只有主体缺 —— 同语义漏实现。
- 预期收益：idx4（`st 0.5/0.5  pan -0.5,0`，白热环 maskMean 差 8.3×）、idx7（`st[1,1.5] of[0,-0.25]`）、
  idx9（`st[4,4]`）。做完先单变量 A/B（arpg 三层 solo + 两个回归 preset）再谈库级。

**idx4 = 合成图里那条白热等离子环**（本轮已用 `-vfxSoloIndex 4,9,10` 拿到真值）：
Unity t=2.4 maskMean **0.5783** / peak **1.0** / bbox **0.199×0.195**；我方 maskMean 0.0697 / peak 0.4631 / bbox 0.413×0.270。
已排除「ramp 没接」（`.qa-p28\_probe4.mjs` 证明拖尾材质 define 含 `UBERFX_RAMP`、`midPos=0.5/midPos1=0.5` 正确）、
已排除「`[RTP] vel=0` 是 bug」（idx4 `startSpeed=0` + `velocityOL` 全 0，位移全来自 NoiseModule，Unity 的
`GetCurrentVelocity` 本就不含 noise）。

**门禁**：vue-tsc 通过 / qa-trace diffs 0 / vite build 通过。**HEAD**：`c2e3920`(r119) → 本轮 r120（代码 2 文件 + 台账 2 文件）。


## 【r121 当前指针】

本轮只做了一件事：**主体贴图 uv 的 Unity 公式落地 + A/B**，结论是「公式对、但还差拖尾 uv 轴序，故不提交」。

- 代码（在 `stash@{0}`，`r121-wip: 主体贴图 uv=(uv0+pan*t)*ST+OF`）：
  `tile_fragment.glsl.ts` 加 `UBERFX_MAINUV` 分支——
  `mapUv = ( mapUv + uMainPan * uUberfxTime ) * uMainST + uMainOff`（`uberfxsg.hlsl` L849-857）；
  `uberfxMaterial.ts` 装配 `uMainST/uMainOff/uMainPan/uUberfxTime`；
  `quarksBridge.ts` 透传 `mainST/mainOff/mainPan`；`engine.ts` 的 `syncUberfxTime` 补 `uUberfxTime`
  并在**实时播放循环**里也调用（原来只有 `renderFrame` 会同步）。
- A/B：合成 t=0.4 **bright60 0.0173 → 0.0233，与 Unity 0.0233 精确相等**、maskMean 0.1060 → 0.1231；
  但 t=2.4 maskMean 0.1447 → 0.1292、idx4 peak 0.4631 → 0.2101（更差）⇒ 按纪律不提交。
- 新真值：`-vfxTexWrap 1` 打 `[TEXW]`，本预设 8 个材质里 **7 个 `_MainTex` 都是 Repeat/Bilinear**，
  唯一例外是 idx10 的 `FX_Ring_Runes_02_T` = **Clamp**。⇒ 我方 `needRepeat` 一律 Repeat 基本正确，
  只有 idx10 主体要 Clamp。（`Tx_SmokeTrail_06_Clamped` 名字带 Clamped 但导入是 Repeat，别按名字判。）
- 下一步（唯一主线）：**量拖尾 uv0 真值**（`UvProbe` 通道 + `-vfxPartDump`），确认 u/v 各沿宽还是长、
  v 从头部还是尾部起算、`pan=(-0.5,0)` 滚的是哪条轴；对齐后再把 stash 里的主体 uv 公式一起打开做 A/B。
  `Trail73.png` 实测 512×256、四象限 mean 35.8/51.2/65.4/43.4、max 225~242 —— 四块都亮，
  `ST=[0.5,0.5]` 只采 1/4 不该让 peak 掉一半，所以退化不是「采到暗区」，而是轴向/翻转错位。

**HEAD**：`c2e3920`(r119) → `577288b`(r120) → `f1ab9a5`(docs r121)。


## 【r122 当前指针】

**这轮拿到的是「拖尾 uv 真值」，不是代码**：Unity 拖尾的 uv0.x 根本**不是均匀 0→1**。

- 仪器升级（`BatchRenderVFX.cs`，不在本仓库）：`-vfxUvProbe 1` 现在**同时换 `trailMaterial`**
  （之前只换 `sharedMaterials`，而拖尾材质是独立槽 ⇒ 探针图里根本没有拖尾，谁都没法判轴向）；
  并新增 `[TRAILPROBE]`：`Trails ratio=1.00 minVertexDist=0.000 textureMode=Stretch worldSpace=False
  alignment=View sizeAffectsWidth=True renderMode=None`。
- 解码真值（`.qa-p28\_uvprobe_decode2.py`，R>128 为覆盖标记，A/255 = uv0.x）：覆盖 31782 px、
  bbox x394~617/y470~679（≈0.218×0.204）、**uv0.x min 0.043 / max 1.0 / mean 0.801**、
  按半径分箱极差 0.401、按角度分箱极差 0.525。⇒ 可见区域 u 几乎贴 1，只有起头一小段到 0.04。
- 我方 `u = i/trailLength`（均匀铺开）与它**分布不同**，所以「翻转」只能赢一半：
  - 只加 ST/pan（r121）：t=0.4 bright60 **0.0233 与 Unity 精确相等**，但 t=2.4/idx4 变差
  - 再加 u 翻转（r122）：idx4 **peak 首次打到 Unity 的 1.0**、maskMean 0.0697→0.1715、t=2.4 合成回升，
    但 t=0.4 bright60 掉到 0.0149
- 两个变体都在 stash：`stash@{1}` = r121（仅 ST/pan）、`stash@{0}` = r122（ST/pan + u 翻转）。
  工作区干净，HEAD 只多两个 docs 提交。

**下一步唯一主线**：把拖尾 uv0.x 改成 Unity 那种**非均匀**参数化（按点龄/寿命累计，而不是点序号/点数），
再用 `-vfxUvProbe -vfxUvCh 3` 取 uv0.y 确认宽度方向值域；两者同构后再打开 ST/pan 一起 A/B。
`idx4` 目标值仍是 maskMean 0.5783 / peak 1.0 / bbox 0.199×0.195。

**HEAD**：`577288b`(r120) → `f1ab9a5`+`8fda4f7`(docs r121) → `c8ee53b`(docs r122)。

## 【r123 当前指针】

- 本轮修掉拖尾三点根因（详见 ROADMAP `### 8.r123`）：**textureScale 乘进 uv**、**轨道速度由欧拉积分改精确旋转**、
  **轨道圆心改回发射器局部原点**。一并在 `BaseTrailBatch` 保留 `trailShape.textureScale`（缺省 [1,1]）。
- 关键真值：`Trails.textureScale=[2,2]`；`velocityOL.orbitalY/Z` 的 `curveMultiplier=10`（此前「全 0」的结论作废）；
  `Trail73.png` alpha 全 255（排除贴图 alpha 偏暗）。
- 实测：idx4 拖尾中心线 bbox 3.74×2.89×3.56 → **2.06×1.86×2.01**（Unity ≈2.04），peak 0.4631 → **1.0000**，
  屏幕 bbox 0.413×0.270 → **0.247×0.248**（Unity 0.199×0.195）。
- 仍差：idx4 maskMean 0.1525 vs 0.5783（环偏暗，覆盖面积约 2× 于 Unity）。ramp 已确认接通，
  下一步查**顶点色 alpha × 混合方程**（Unity Blend 不在 preset 里）与拖尾点采样密度（每条约 25 段 → 折线感）。
- 门禁：`vue-tsc` / `qa-trace`（1905 行、无 diff）/ `vite build` 全过。库级 A/B 双向（cw −2.2%/+1.6%、
  rpw −4.0%/−6.1% meanLum，cover +0.3%/+13%），无层消失。

**HEAD**：`577288b`(r120) → docs(r121/r122) → 本提交(r123)。

## 【r124 当前指针】

- HEAD `1c56ea3`（r123 已提交）；本轮只取证 + 文档，**渲染路径未改**，工作树仅 docs 变更。
- 已排除的两个假设：Unity 混合 `_SrcBlend=5/_DstBlend=1` 与我方 204/201 等价；Unity 工程 Gamma
  （`m_ActiveColorSpace: 0`）与我方 preset raw-gamma 口径一致。
- 新确认真值：idx4 `Trails` 的 `ratio=1.00`、`minVertexDistance=0.000`（其余系统 0.2）、
  `sizeAffectsWidth=True`、`textureMode=Stretch`、`alignment=View`、`renderMode=None`。
- 未提交实验：拔掉 `Q.WidthOverLength`（widthOverTrail 被应用两次）——idx4 cover 0.0398→0.0135、
  maskMean 0.1525→0.2013，但合成 maskMean 0.1388→0.1317、rpw t=1.5 +19% 且无 Unity 真值，
  已回退。结论：真值宽度介于两者之间，需 Unity 侧量出 ribbon 全宽再定。
- 主线仍是 idx4 环「偏暗 + 分成数条细带」：每像素能量 Unity 0.0116 / r123 0.0061 / r124 0.0027。
- 复现：`.qa-p28\r124-s4`、`r124-full`、`r124-AB-cw`、`r124-AB-rpw`；径向剖面脚本 `.qa-p28\_radial4.py`
  （Unity 中心 ≈(514.6,534.3) vs 我方 ≈(511.7,519.9)，Unity r16–56 mean≈0.45 饱和、我方 0.13）。

### 8.r125 拖尾 uv 值域真值闭环（textureScale=2 成立）

`-vfxUvProbe 1 -vfxUvCh 2 -vfxUvScale 0.4`（0.4× 缩放避免 A 通道 8bit 饱和）解出 Unity idx4
t=2.4 拖尾 **uv0.x：min 0.000 / p10 0.314 / mean 1.031 / p90 1.716 / max 2.000**（覆盖像素 32042）。
值域明确是 **0..2**，r123 的 `textureScale` 乘进 uv 成立；此前「max=1.0 饱和」只是探针 A 通道截断造成的假象。
反证：临时去掉 textureScale（uv 落回 0..1）后 t=0.3 maskMean 0.1432→0.0905、peak 0.871→0.4949 变暗，
但 t=2.4 反而 0.1525→0.3193——说明它改的是「采样到贴图哪一段」，不是亮度杠杆，不提交，已回退。

同轮运行时探针（`.qa-p28\_probe_shape.mjs`）拿到我方 idx4 拖尾实际口径：
20000 顶点、顶点色 alpha min 0 / max 1 / mean 0.021、R max 0.48；材质 `uGammaSpace=1`、
`uRampWhite=[3.482,3.141,0.806]`、`uRampMid=[9.734,6.422,3.211]`、`uRampLast=0`、
`midPos=midPos1=0.5`、`desat=0`；defines 含 `UBERFX`、`UBERFX_RAMP`、`UBERFX_NO_FEATHER`，
且场景里拖尾渲染材质的 `userData.trailShape` 为空（宽度/颜色 LUT 挂在桥接层原始材质上，几何层读取侧生效）。

## 【r127 当前指针】

- HEAD `4b19b67`：`src/core/engine.ts` 装种（默认 20261210，`?seed=<n>` 换序列）；`BaseTrailBatch.ts` 回滚到
  `if (texScaleU !== 1 || texScaleV !== 1)`（r126 那次 `if` 收窄对 idx4 是 no-op）。
- **A/B 前置条件**：任何像素对比前先验证同 t 连拍两帧一致（`_shot.mjs` 传 `"2.4,2.4"` 看两张指标是否同）。
  单系统 solo 的面积/均值随种子波动极大（idx4 t=2.4 cover 0.0017~0.0615），单帧不可作结论。
- 未闭合差异（需多时间点包络才有意义）：idx4 拖尾能量、合成 maskMean（Unity t=0.4 0.1462 / t=2.4 0.2105）、
  idx7/idx5 偏亮 +17~18%、idx9 bbox 偏扁、idx10 t=0.4 应为贴边细条。
- Unity `uv0.y` max=1.500 来源仍未解释（试过 0..1.5，指标更差，已回退）。

## 【r136 当前指针】（覆盖 r127 指针）

- HEAD `1c19a82`（docs r136）← `1387e6d`（fix r135）。
- **r135 是本轮唯一关键修复**：拖尾批次补 `custom1` 顶点流（`BatchLayouts.TRAIL_VERTEX_LAYOUT` stride 17→19 +
  `BaseTrailBatch` 逐粒子按寿命采样 `system.uberfxCustom1`）。真值：Unity 拖尾 `uv0.z = Custom1.x ∈ [10,30]`（均值 20.6），
  着色器 `RGB × (uv0.z+1)` ⇒ Unity 是 ×11~×31，我方此前恒 ×1。修后 solo idx4 maskMean 0.1144 → 0.6168（Unity 0.5845）。
- **诊断资产**：`Assets/Debug/UvProbe.shader` 的 `_ProbeCh 4..7` 就是顶点色 RGBA 探针（`-vfxUvProbe 1 -vfxUvCh 4`，
  数值走 A、`-vfxUvScale` 必须够小，0.25/0.08 都会封顶）。真值读数：顶点色 R mean 0.131、Custom1.x mean 20.6。
- **t=0 帧不是差异**：Unity 采集脚本 `Simulate(t)` 后还 `Play()`，落盘前多跑约 0.2s；对齐请从 t≥0.2 起比。
- **回归**：`holy_trail` 三条 Trails `customData=null`，加不加本修逐位相同。
- **下一步主线**：solo idx4 cover 仍偏大 1.4×（0.0315 vs 0.0200，maskMean 已同量级）⇒ 查亮区面积/拖尾宽度；
  合成 meanLum 仍低 10~20%（bright60 已 96% 贴合）⇒ 逐层找其余层的亮度缺口（idx5/7/9/10）。

## 【r137 当前指针】（覆盖 r136 指针）

- HEAD `262e773`（fix r137，含 ROADMAP 8.r137 与本文件 r137 指针）；改动文件只有 `src/components/TimelinePanel.vue`。
- **本修**：Unity 预设载入后时间轴空白 ⇒ rows 改为按 `doc.objects` 生成（有轨道逐条真行、无轨道给一行
  「（无关键帧）」占位 + 虚线泳道，占位行可点选、选中后即可 `addKeyframe` 并就地转成真轨道）。
  根因是 `unityDocFromApi.ts` 的顶层 `EffectDoc.tracks = []`（粒子级曲线挂在 `ParticleDoc.tracks`），
  `TimelinePanel` 只读顶层 tracks ⇒ 一行不出。
- **验证口径**：`node .qa-p28\_probe_tracks3.mjs`（Unity 预设：11 行 / 11 泳道 / 点行打帧变「缩放」）、
  `node .qa-p28\_probe_tracks4.mjs`（原生「烈焰」：4 对象 4 轨道 ⇒ 7 行，3 条占位），截图 `.qa-p28\r136-timeline.png`。
- **未做（有意）**：Unity 的粒子级曲线没有上提到顶层时间轴（只做「对象级」占位行）；若要编辑粒子级曲线轨，需另立一段。
- **下一步主线（承接 r136）**：solo idx4 cover 偏大 1.4×、合成 meanLum 低 10~20%（逐层 idx5/7/9/10）；
  另：`TRAIL_POINT_LAYOUT`（WebGPU 拖尾）尚未加 `custom1`，WebGPU 下拖尾亮度可能与 WebGL 不一致。


## 【r138 当前指针】（覆盖 r137 指针）

- HEAD `cda60c0`（r138 全部 UI 改动）。本轮=用户四条 UI 诉求（Unity 属性独立 tab / 时间轴显示 Unity 真曲线 / label 中文 / 「Unity 侧关闭」澄清），
  改动文件：`src/core/unityLabels.ts`(新)、`src/components/Inspector.vue`、`ParticleInspector.vue`、`TimelinePanel.vue`、`src/styles.css`、`src/core/store.ts`。
- 关键机制：`S.inspTab` 控制属性页签；`unityModuleRows(p)` 把 89 条描述符折成模块级行（只收 `trackKeyCount>0` 且
  `modules[module]!==false` 的轨），刻度＝寿命进度 0→1，不是文档时间。
- 「Unity 未启用」= Unity 里模块关；渲染侧门控在 `quarksBridge`（`modOn`；shape=false→PointEmitter），转换器不再重复门控。
- 验证脚本：`.qa-p28/_probe_ui1.mjs`（页签 + 时间轴行数 + 文案断言）、`_probe_ui2.mjs`（截图）。截图 `r138-unitytab*.png`。
- 未做（有意）：Unity 曲线只读，不能在时间轴上拖改（要改成可编辑得先定义「寿命进度 ↔ 文档时间」的映射语义）；
  粒子级曲线没有上提到 `doc.tracks`，顶层时间轴仍是编辑层。
- 下一步主线不变：solo idx4 cover 偏大 1.4×、合成 meanLum 低 10~20%（逐层 idx5/7/9/10）；
  另 `TRAIL_POINT_LAYOUT`（WebGPU 拖尾）尚未同步 `custom1`。


## 【r139 当前指针】（覆盖 r138 指针）

- 本轮：拖尾长度按「秒」改造（`TrailParticle.lengthSec` / `RecordState.ageAt` / `TrailSettings.trailLengthSec` / 桥接 `trailLengthSec = trailLifeSec`）。
  语义正确但对 `arpg_arcane_aura` **零画面变化**（寿命 1s ⇒ 采样点 12~21，从未触及旧 60 上限）。
- 重要纠正：r139 早期「宽度 LUT 改了画面不变」是**探针假象**——`renderFrame(同 t)` 短路不重跑 batch；
  按 t 递进重放后宽度 LUT / `lineWidth` / 颜色 LUT 全部生效，且必须改 `e.quarks.batches[i].settings.material`（不是 `qs.rendererSettings.material`）。
- 残差定位更新：solo idx4 差异**随年龄增长**（t=0.6 ≈1.06×、t=2.4 ≈1.6~2×），粒子数量/尺寸已对齐 ⇒
  下一步查 `velocityOverLifetime`（拖尾粒子位置/速度 dump 目前拿不到，velocity 恒 0）。
- 下一步：① 给拖尾层取速度真值（`ParticleSystem.GetParticles` 不返回 trail 速度，需换手段，例如按多时间点位置差分）；② 合成整帧 meanLum 低 10~20%（逐层 idx5/7/9/10）；③ `TRAIL_POINT_LAYOUT`（WebGPU）尚未同步 `custom1`。


## 【r140 当前指针】（覆盖 r139 指针）

- 本轮：**噪声时间轴口径纠正** —— Unity `noise.frequency` 是空间频率（`simplex(pos×freq + t×scroll)`），
  桥接此前把 `freq`(0.5) 当时间频率用 ⇒ 时间演化 5× 于 Unity 的 `scrollSpeed`(0.1) 口径，拖尾弧长随年龄膨胀。
  改成时间轴只吃 `noise.scrollSpeed`、`nz.scrollSpeed=0`；空间差异由随机 generatorIndex 承担（建模缺口，已登记）。
- 同一轮修掉 `Noise.elapsed` 在 `update()`（逐粒子）里累加的真 bug → 移到 `frameUpdate()`（帧级）。
- 结果：solo idx4 t=2.4 cover 0.0315 → **0.0244**（Unity 0.0200），bright60 0.0241 → **0.0206**（Unity 0.0141），
  t=0.6 0.0181 → 0.0155（Unity 0.0172）；合成整帧 t=0.6 各指标与 Unity 差 ≤6%。
- 改动文件：`src/core/quarksBridge.ts`（Noise 分支）、`src/vendor/quarks/core/behaviors/Noise.ts`。
- 下一步：① t=2.4 仍亮 46% / maskMean 0.734 vs 0.585 → 查拖尾顶点叠加与 alpha 累积（宽度×颜色×叠加次序），
  不是噪声；② 合成 meanLum 仍低 5~10%，逐层 idx5/7/9/10 继续；③ `TRAIL_POINT_LAYOUT`（WebGPU）尚未同步 `custom1`。
- 探针备忘：① 单帧统计必须「一个时间点一个会话」（同会话多帧带残留）；② 探针必须 `await sleep(3000)`
  再 `loadUnityPreset`，否则启动期 `loadAbort` 会把载入打断后再回读默认 demo；③ 读轨迹类对象属性要直接取值，
  `JSON.stringify` 对带 getter 的轨迹对象会得到 `{}`。


## 【r141 当前指针】（覆盖 r140 指针）

- 本轮结论：solo idx4 t=2.4 的残差**不是结构 bug**——噪声侧已在 r140 收口，本轮把 bloom / 混合模式 /
  「custom1 未被消费」三条全部排除（后者是探针假象：chunk 里的 `vCustom1` 不在未展开的 `fragmentShader` 串里）。
- 口径纠错：`.qa-p28\r121-uni-texw\times.json` 是 **t=0.4**，不是 r140 记录里的 t=0.6。
  按 t=0.4 重对合成：cover 0.1409 vs 0.1401、bbox 0.429×0.411 vs 0.433×0.410 已对齐，
  maskMean 0.1127 vs 0.1463（−23%）、bright60 0.0180 vs 0.0238（−24%）→ **合成偏暗**，
  与 solo 偏亮方向相反 ⇒ 残差在其它层（idx5/7/10），不能靠单层系数修。
- solo 曲线（我方/Unity）：0.2 0.0040/0.0043、0.4 0.0060/0.0103、0.6 0.0155/0.0172、2.4 0.0244/0.0200；
  Unity 自身 1.0~2.4 cover 在 .0150~.0200 非单调波动 ⇒ 2.4 的 +22% 含采样相位噪声。
- 粒子级：我方 span `(1.402,1.312,0.954)` vs Unity `(1.561,1.761,1.411)/1.2=(1.30,1.47,1.18)`，
  差异来自 `Noise.generatorIndex` 随机场（建模缺口）。拖尾采样点我方 2~30、Unity 12~21（口径不同，不影响覆盖）。
- 代码改动只有一处**注释纠错**：`quarksBridge.ts` `uberfxOf()` 的 `_USERAMP` 注释与 api 真值矛盾，已改对
  （本 preset 确实走 ramp 开启分支，`unityDocFromApi` 用 `/_USERAMP/.test(m.kw)` 判定）。
- **阻塞**：团结引擎批渲现在启动即静默退出（`-logFile` 0 字节、`EXIT=0`），授权客户端被我清理后掉线。
  需用户在团结 Hub 重新登录；在那之前只能用已落盘真值（solo 七时间点 / 合成 t=0.4 / 粒子 dump）。
- 下一步：① 用户重登团结后补 **t=2.4 合成真值**（本轮唯一缺口）；② 合成偏暗按层查 idx5/7/10（各层单独 solo 对比）；
  ③ `TRAIL_POINT_LAYOUT`（WebGPU）仍缺 `custom1`（未同步）。
- 探针备忘（沿用）：一帧一会话；`sleep(3000)` 后再 `loadUnityPreset`；读 `InterleavedBufferAttribute` 走 `attr.data.array`；
  `renderFrame(同 t)` 会短路，消融必须递进 t。


### 【r141 指针 · 补充（异步建系统空层已修）】

- 真 bug（本轮唯一行为改动）：`engine.ts` 里 Mesh 系统走 `onMeshReady(...)` 异步重建，
  回调**没置 `dirty`** ⇒ 静止态下那次 seek 之后建好的层永远是空帧（`Ground_Noise`/`Radial_Noise`
  是 burst-only，`rate=0` 只有 `burst@0`），要等用户再动时间轴才出现。已改为重建后 `this.dirty = true`。
- 曾试过 `pendingReplay`（播放态也重放）**已撤**：`seek()` reset 所有系统，播放中会整团闪一次。
- 回归：合成 t=0.6 与 r140 逐像素一致（`r141-full2-t06` vs `r140-full` 直方图逐项相同）；
  11 层 settle 后全部就位（Ground_Noise 3 / Radial_Noise 1，与 Unity dump 同数）。
- 抓帧口径已改：`_shot.mjs` 在 `renderFrame` 前轮询「所有非隐藏粒子 runtime 都已有 `qs`」。
- **合成 t=0.4 偏暗 23% 不是缺层**，是逐层亮度差；Unity 侧那团大烟体更亮。
- 仍阻塞：团结引擎批渲启动即静默退出（授权掉线），需要用户在团结 Hub 重新登录后补 t=2.4 合成真值。

## 【r142 当前指针】（覆盖 r141 指针）

- **已修并提交**：透明批次画序改为 Unity 语义（`engine.ts` 新增 `updateBatchOrder()`，
  按包围盒中心到相机距离从远到近逐帧排序，`renderFrame`/`loop` 各调一次）。
  旧的硬编码「加色先画(0) / alpha 后画(1)」已删 —— 那是为 holy_trail 单个现象调出来的，
  对 arpg 正好反向：alpha 烟层晚画把加色弧线压暗，这正是"合成偏暗 23%"的真因。
- 数字（t=0.4）：旧 `0.0336/0.0180/0.1127` → 新 `0.0380/0.0261/0.1438`，Unity `0.0383/0.0238/0.1463`；
  cover 0.1409（Unity 0.1401）、bbox 0.429×0.411（Unity 0.433×0.410）两侧本来就没差。
- 回归 holy_trail（前后同会话同 seed）：t=0.6 `0.0626→0.0627`、t=2.0 `0.0617→0.0618`，
  maskMean 各 +0.008/+0.009 ⇒ 换规则不伤其它 preset。
- **已排除**：逐层粒子级（count/sizeMean/colorMean）在 t=0.6 已全对齐，亮度差不在粒子状态；
  idx3 `Fuzz_Dark` 材质无 `_USERAMP`/无通道掩码、`(5,10)` 普通 alpha，solo 本身就暗（peak 0.2021）。
- **下一轮（r143）**：叠图 `r142-full-diff-t04.png` 剩下的两条结构差 ——
  ① 我方中段一条 Unity 没有的横向亮带；② 上部烟团 Unity 更亮更大。查方向：逐层
  `transform`（position/scale/rotation）× Unity dump 的 `posSize`、以及 idx4 弧线是否来自
  发射器随时间旋转（我方 `transform` 目前只有静态 TRS）。
- 仍阻塞：团结引擎批渲启动即静默退出（授权掉线），t=2.4 合成真值与逐层 solo 真值补不了，
  需用户重新登录团结 Hub。缺真值的这段时间按"已有 t=0.4 / 0.6 真值 + 内部一致性"推进。

### 【r143 结论（覆盖上一条 r143 进度）】

- **上轮的「宽度曲线没接上」是错误判断，已撤**：`_probe_trail_shape.mjs` 读的是批次自身
  `material.userData`，而 `TrailBatch.rebuildMaterial()` 会 `new ShaderMaterial`、不继承 userData。
  改读 `batch.settings.material` 后：`trailShape` 存在，LUT 33 点，`head 0.398 / max 1.532`，
  等于 `0.26×1.531885` ⇒ `widthOverTrail` 与 `curveMultiplier` **都已接上**。
- 拖尾层已到「同分布」：t=0.6 双方 9 颗、到发射器中心距离 0.70~0.72（ShapeSphere radius 0.7）、
  size 0.276 vs 0.275、发射器位置 0.84（= 0.7×1.2 父级缩放）全部一致；
  只有方位角分布不同（我方 x span 0.996≈90°，Unity 1.589≈180°）⇒ 随机流实现差异，不是建模错误。
- 因此 `TrailBatch` / `trailsGate` 本轮不动。solo 笔画 8.2 vs 12.4px 是**重叠量**差，不是宽度公式差。
- **下一轮方向**：合成叠图上半部 Unity 烟团更亮更大 → 查 `Fuzz_Dark` / `Fuzz_Dark_Ground` 的
  颜色-透明度语义（这两层 kw 无通道掩码，我方 `alphaCh` 走默认 `saturate(r+g+b)`，
  Unity 简单粒子 shader 取 `texel.a`）。静态推演，等 Unity 批渲恢复再取真值。
- 环境：C 盘已清（16.9 GB 空闲），dev server 已在跑（5273）。

### 【r144 结论（覆盖上一条 r143 进度）】
- **假设否掉**：`Fuzz_Dark` / `Fuzz_Dark_Ground` 的 alpha 语义不是缺陷。两层材质在
  `unity-api/arpg_arcane_aura.json` 里**都显式带通道**（idx2 `c_MainAlphaChannel [1,1,1,0]`、
  idx3 `[0,0,0,1]`），我方 `saturate(dot(texel.rgba,uAlphaCh))` 与 Unity `SG_ChannelPickerAdd`
  同构 ⇒ **不动 `alphaCh`**。
- **逐层消融量化**（`_probe_hide.mjs` 一次会话一帧 hide=k，t=0.4，seed 20261210，12 张；
  `_ablate144.py` 按 128² 块算）：Unity 更亮块质量 75.99 vs 我方更亮 68.12，整帧均值
  0.0384 vs 0.0379 ⇒ **合成已不偏暗**（r142 前 −23%）。差额是「同一层换位置」：Trails 的
  `Pearson(C,D) = −0.47`（相位差），Fuzz_Dark +0.225 但自身覆盖区一半是 surplus；
  最小二乘强度倍数在 −1.6~+0.9 乱跳、符号不一致 ⇒ **没有可调系数收得掉的公共残差**。
- **本轮零代码改动**，只加快诊脚手架 `.qa-p28\_probe_hide.mjs` / `_ablate144.py`（未跟踪）。
- **下一步唯一有意义的路**：拿 Unity 逐层 solo 真值（批渲仍因团结授权静默退出不可用，
  需用户在团结 Hub 重新登录）把「相位差」与「形状/贴图差」分开；否则继续调参＝造指标。
- 门禁全绿：`vue-tsc` 0；`qa-trace` 1905 行（一致 1779 / 派生 104 / 无出处 22 / diffs 0）；
  `vite build` 成功 `dist/assets/index-DCC_6ESy.js` 1,534.75 kB。

### 【r147 结论（覆盖上一条 r144 进度）】
- 团结授权恢复后，批渲**必须** `cmd.exe /c` 同步执行才稳定出图；已拿到第一批 **逐层 solo 真值**
  `.qa-p28\r147-uni-solo\`（9 层 × t=0.4/0.6 + `_composite`）与同口径我方帧 `.qa-p28\r147-ours\`。
- 逐层数字见 `docs\ROADMAP.md` 8.r147 表：**Fuzz_Dark（idx3）已像素级一致**（area 0.0873 vs 0.0872、
  bbox 0.332×0.334 vs 0.332×0.333、peak 0.175 相同）⇒ 之前「大烟偏暗」方向本来就是错的。
- **已修**：`Runes(idx9)` 的 `ConeVolume(angle=0)` 是**沿轴圆柱**，我方只在圆盘上撒点 ⇒ 压成 0.046 高薄片。
  `quarksBridge.ts case 'cone'` 现在在 `length>0 && coneAngle==0` 时补 `p.position.z = -rnd()*coneLen`，
  其余 cone（`Ground_Noise angle=25`）不动。修后 bbox 130px 高贴住 Unity 140px、peak 相同。
- **仍开**：Runes 面积只有 Unity 1/4（图集/alphaOverride 方向）；`Ring_Runes(idx10)` 我方多画整圈符文
  （area 2×、peak 0.968 vs 0.599）；`Ground_Noise(idx7)` +23%/+38%；`Aura_Vertical_Back(idx6)` 偏亮 ~50%；
  `Aura_Vertical(idx5)` 偏宽 50%（2 颗粒子，疑相位）；`Trails(idx4)` t=0.4 偏弱 2×（相位）。
- 合成：t=0.4 lum 0.0379 vs Unity 0.0381（几乎完全对齐）；t=0.6 +5%。`holy_trail` 回归逐位相同。
- 门禁全绿：`vue-tsc` 0；`qa-trace` 1905 行 diffs 0；`vite build` 成功。

### 【r148 结论（覆盖上一条 r147 进度）】
- **新真值工具**：团结批渲 `-vfxQuadDump 1` 给出每层 quad 的四角屏幕像素（`[RTQ]` 行），
  实测 ARPG idx10 Ring_Runes（Billboard）的 quad 四角几乎共线、idx2 的 quad 是梯形 ⇒
  **Unity 的 Billboard 也吃 3D 初始旋转**（idx2 X 定值 90°，idx10 X/Y/Z 随机 0..2π），
  idx9 Runes（X/Y=0）只吃 2D roll。我方 billboard 顶点路只吃 2D，故 idx10 画成整圈符文。
- **试过 SVD 压扁（已回滚）**：画布侧把四元数投影成 2×2 再拆 roll+size 压扁，idx10 的 area/add
  确实与 Unity 相等，但 idx2（X=90°）被压成 `size.y=0` 整层消失 —— 正交 2×2 模型无法表达
  「平面含视线方向时的透视消失带」；合成 lum 0.0379 → 0.0368，指标反而更差。
- **下一轮正解**：billboard 顶点路带逐粒子四元数（`BatchLayouts` 加 `rotationQ` vec4 +
  `BaseSpriteBatch` 写四元数 + `particle_vert.glsl.ts` 用 `q_view = q_cam·q_particle·q_cam⁻¹`
  旋转后再投影 + WebGPU 镜像）。计划已写进 ROADMAP 8.r148。
- 本轮净代码改动为零；r147 的 Runes 圆柱化修复已提交（`49b854b`）。
- 门禁全绿：`vue-tsc` 0；`qa-trace` 1905 行 diffs 0。
### 【r149 结论】Billboard 3D 初始旋转已落地（像素级形态对上）

- **一句话**：Unity 的 Billboard 面片先朝相机、再被逐粒子四元数转走；我方把四元数送进
  顶点着色器后，idx10 从「整圈符文 168×168」变成「近乎共线细条 23×163」（Unity 22×156）。
- **真凶三条**（下一轮别重踩）：
  1. `particle.rotation` 在 spawn 后会被 `alignEmitter`（`identity()` + `camQ×roll`）和
     `emitterShape.initialize` 连覆盖两次 ⇒ 必须缓存 `__unityStartQ`，写入端读缓存。
  2. 顶点旋转公式必须是 `v + 2(w·(q×v) + q×(q×v))`；写成 `cross(q, cross(q,v)+w·v)` 会缩放顶点。
  3. Unity `Quaternion.Euler` 复合是 `qY·qX·qZ`（先 Z、再 X、最后 Y），不是 three 的 'ZXY'；
     实测 'ZXY' 只能压到 65px 宽，真值 22px。
- **诊断旋钮**：`?dbgQRot=x,y,z`（Unity 角度）把某层起始旋转钉成常量，用来和 `[RTP] rot3`
  对拍；随机层两边抽签角度不同，只有钉死才可比。
- **数字**（t=0.4 solo）：idx10 我方 23×163/peak 0.925 vs Unity 22×156/0.599；
  idx2 我方 0.0338/375×121 vs Unity 0.0356/383×124；合成 `0.0386/0.0327/0.0870`
  vs Unity `0.0373/0.0337/0.0863`。
- **未收口**：idx10 高度差 7px（size/lossyScale 1.2 口径）、peak 偏亮 0.93 vs 0.60；
  WebGPU 镜像（billboard rotationQ）未同步，本轮只覆盖 WebGL。
- **门禁全绿**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。
- **改动清单**：`BatchLayouts.ts`、`BaseSpriteBatch.ts`、`ParticleSystem.ts`、
  `shaders/particle_vert.glsl.ts`、`SpriteBatch.ts`、`core/quarksBridge.ts`；
  `D:\unity-editor\...\BatchRenderVFX.cs` 的 `rot3` dump 未提交（非 git 仓库）。

### 【r150 结论】
- **idx9 Runes 面积 -76% 的真因不是 tile/UV 映射，是遮罩图集没有 mip。** `[RTQ]` 真值证明
  Unity 侧 quad 0.195 世界单位 / 19.6px、uv0=(0.5,0.75) 恰好落在 4×4 第 3 列第 4 行；我方
  `size=0.173`、`uvTile=2`、vUv 落在单格、quad 15–17px，口径全对。
- **修复**：`uberfxMaterial.ts` 装配 `UBERFX_ALPHAMAP` 时按 Unity 导入（`enableMipMap 1`）
  恒开 mipmap；诊断旋钮反转成 `?aoNoMips=1`。
- **数字**（t=0.4）：idx9 solo 面积 0.00025→0.00084（Unity 0.0010，-16%），mean 0.03159 vs
  0.03175；合成 0.08697 vs Unity 0.0863；holy_trail 基线 ±0.0001 无回归。
- **下一步**：idx9 剩余 16% 面积与 bbox 差需要逐粒子钉死（seed/起始角）才能再收；接着
  修 idx07 Ground_Noise +33% 面积 / peak 0.92 vs 0.61、idx05 宽度 159 vs 105。
- **门禁全绿**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。
- **改动清单**：`src\vendor\quarks\three\uberfxMaterial.ts`（单文件）。

### 【r151/r152 结论】Mesh 顶点流真值 + 贴图采样器口径（逐轴 wrap / mipmap）收掉 idx7 的「平顶」

- **一句话**：idx7 Ground_Noise 从「整盘平顶噪声」变成 Unity 的「宽带环 + 大暗心」，
  面积 +33% → **-10%**；同轮把 r151 的网格装载撞名 bug 修掉，idx8 回到 Unity 原尺寸。
- **r151（Mesh 顶点流）**：Unity `MeshDump.cs` 导 fmt=2 网格 bin（12 字节头；pos→normal→uv0→[uv2]→[color]
  →indices；顶点色 4×float），25 张带顶点色、7 张带 uv2。`RingOutward_Closer` 的顶点 alpha 按 uv.v
  分带（0 / 0.502 / 1 / 1 / 0.502 / 0），我方此前不吃顶点色 ⇒ 环带边缘全亮。
  着色器加 `UBERFX_MESHCOLOR`（乘顶点色）+ `UBERFX_UV1OFFSET`（uv2 进 vUv），`meshColor/meshUv2`
  用独立属性名避开 three 内置 `color`。首版按 16 字节头解析导致全黑，实际 12 字节。
- **r152（采样器口径）三件**：
  1. **逐轴 wrap**（真因）：Unity `wrapU`/`wrapV` 独立，`Tx_SmokeTrail_06_Clamped` 是 Repeat×**Clamp**；
     主贴图 ST v∈[-0.25,1.25] 被夹边 ⇒ Unity 大暗心。我方单值 wrap 两轴 Repeat ⇒ v 绕回图内中间亮度。
     `textures-index.json` 升 version 2（772 张逐轴 + filterMode + enableMipMap；33 张两轴不同），
     `getTexture` 逐轴设 `wrapS/wrapT`，`quarksBridge` 的 ST 克隆不再强行 Repeat。
  2. **mipmap/filterMode**：650/772 张 Unity 有 mip，我方一律关 ⇒ 高频噪声拉伸后成硬边碎块
     （idx7 环上的「亮短划」）。改为按 index 给 `generateMipmaps/minFilter/magFilter`；`?noMips=1` 反向旋钮。
  3. **sRGB 仍只做诊断**：`?aoLin=1`、`?texSRGB=1` 两个方向都过冲（aoLin 让 idx7 mean 5.341→5.268，
     texSRGB 让 idx8 面积 0.0172→0.0052 vs Unity 0.0131），全局解码口径未定，不转默认。
- **装载 bug（必须记住）**：`_install_meshes.py` 按**名字**匹配会撞同名的不同 mesh
  （`UV_Distorted_PolarCords` 有 PolarCord 497 顶点 / PolarCord_InOut 1842 顶点两个 guid），
  曾把 InOut 的 bin 换成 497 顶点版本，idx8 脚印 292×92 → 489×159。现在按 **bin 文件名（含 guid 后缀）**
  匹配，身份按 guid 唯一。
- **数字**（t=0.4，1024²，seed 锁定）：idx7 `0.00819 / 203×60 / 0.721` vs Unity `0.00914 / 218×71 / 0.634`，
  mean `5.380/5.344/8.383` vs `5.341/5.304/8.348`；idx2 `0.03988/407×130` vs `0.04124/412×134`；
  idx8 `0.0129/292×92` vs `0.01311/293×95`；**合成面积 0.12817 vs 0.12724（+0.7%）**、
  bbox 407×401 vs 418×397、mean `9.583/8.139/21.93` vs `9.505/8.599/22.01`；
  holy_trail 基线 ±0.02 无回归。
- **下一步**：① idx4 Trails 面积 -34%、idx5 宽 88 vs 110、idx6 peak 0.242 vs 0.174、
  idx9 -18%、idx10 形态（我方横椭圆 163×93 vs Unity 竖细带 22×156）；② sRGB 采样口径要单独一轮定稿
  （先用 sRGB 解码后的 mip 生成 + 输出链路一致性做单变量，再判默认）；③ WebGPU 镜像补
  rotationQ / meshColor / meshUv2。
- **门禁全绿**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。
- **改动清单**：`src\core\unityMeshes.ts`、`BaseSpriteBatch.ts`、`particle_vert.glsl.ts`、`SpriteBatch.ts`、
  `quarksBridge.ts`、`uberfxMaterial.ts`、`tile_fragment.glsl.ts`、`types.ts`、`unityDocFromApi.ts`、
  `textures.ts`、`engine.ts`（`?texSRGB` 旋钮）、`public\unity-presets\textures-index.json`、
  `public\unity-presets\meshes\*`（144 个 fmt=2 + index）。

### 【r229 结论】Stretch 层 UberFX 装配门控（已提交）

- **根因**：`SpriteBatch.ts` StretchedBillBoard 分支的装配条件是 `uf.rampOn===true`；idx6
  `Aura_Vertical_Back` 的 kw 只有 `_USEALPHAOVERRIDE,_USEUVOFFSET`、`_USERAMP=0` ⇒ 整层**没装配**
  uberfx 片元链（无遮罩乘、无 detail 乘），核心按原贴图直出 ⇒ 过曝 2.1× 且丢竖向条纹。
- **修复**：门控改数据判据 `uf && (rampOn || alphaOv 任一维非零 || detail 掩码任一维非零)`；
  保留 r116 的教训（无条件装配会砍掉 holy idx4 / rock_pulsing_wall idx19/21 的 cover）。
- **收益**：idx6 核心 `(33.7/10.8/195.3)` vs Unity `(38.6/10.6/216.9)`（原 `81.9/18.5/251.0`）；
  整层 mean `5.38/5.07/10.63` vs `5.68/5.10/12.58`（原 `6.22/5.20/13.34`）。
- **新残差**：面积 `0.01942` vs `0.03366`（−42%）、bbox `123×261` vs `187×263`；合成 mean 由
  `9.583/8.139/21.93` 降到 `8.87/8.01/20.87`（Unity `9.51/8.60/22.01`）⇒ 从「过曝」变「过压」。
- **已排除（别重跑）**：`?erosionW=1` 完全无变化（侵蚀对本层不生效）；`?mainOffU=0.94`（≈Unity `c1.z`）
  只让面积 0.01942→0.02000 ⇒ **不是缺 `uv0+IN.uv1.xy`**。`IN.uv1.xy` = Shuriken 的 `Custom1.z/.w`
  （四分量打包：x,y→uv0.zw、z,w→uv1.xy），idx6 `c1.z` 是逐粒子 `TwoConstants 0..1` 随机相位，
  我方 billboard 路径尚无这条流（仅 Mesh 模式吃 `meshUv2`）。
- **下一步**（按性价比）：① 先量「Unity 宽度 187 / 我方 123」的几何来源：`[RTQ] quadEdge=(2.642,2.048)`
  的哪一轴进屏幕宽，逐粒子 size.x 与我方 `size` 逐项对数；② alpha 链顺序核对 HLSL L1030-1060
  （`_AlphaOverride`→detail 乘→dissolve 的书写顺序是否被我方重排）；③ `custom1.zw` 流补齐（需扩
  `BatchLayouts` 的 `custom1` 到 itemSize 4，牵动 5 张表 + WebGPU 镜像，单独一轮）。
- **其余层无回归**：idx2 `0.03988/407×130`、idx3 `0.11787/395×397`、idx4 `0.00718/166×138`、
  idx5 `0.01482/88×264/0.826`、idx7 `0.00819/203×60/0.721`、idx9 `0.00075/105×133`、idx10 `0.00154/163×93`。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。

### 【r240 / r241 结论】Custom1 四分量落地 + 拉伸 UV 换轴否定（已提交）

- **做了什么（r240，真语义）**：`_USEUVOFFSET` 的 `IN.uv1.xy` = Shuriken `Custom1.z/.w`。把 `custom1`
  从 vec2 扩到 vec4：`BatchLayouts.ts` itemSize 2→4、float32 `stride 18→20`、半精度 `10→12 / 14→16`；
  `BaseSpriteBatch.ts` 新增 `custom1Phase_`（同粒子终身固定随机相位）并写 `z/w`；`tile_pars_vertex/fragment`
  → vec4；stretch 顶点 `vUv += vCustom1.zw`；mesh 顶点 `vUv += meshUv2 + vec2(z,w)`；
  `quarksBridge.bakeCustom1` 返回 `zRange/wRange`、`uberfxOf` 出 `uv1Offset`；`uberfxMaterial` 打 define。
- **收益**：idx6 `0.01942→0.02089`（Unity `0.03366`，仅 +7.6%）；**idx5 `0.01482→0.01794`（Unity `0.01740`，
  面积基本对齐）**，peak `0.826→0.796`；合成 mean `8.87/8.01/20.87 → 8.9231/8.0252/21.0916`（Unity `9.51/8.60/22.01`）。
- **两条否定（别重跑）**：
  ① **相位不是面积成因**：`#if 1` / `?uv1=1` 强制开与正常逐像素相同；`DEBUG_UV` 直出 `vCustom1.zw`
  证明数据非零且逐粒子随机 ⇒ 「五条色带相位错开」立论被否。
  ② **拉伸 UV 换轴也否**：`vUv = vUv.yx` 单变量给出 idx6 `0.02605/204×247/span 177px`（看着像对），
  但写死成产品后 idx6 `219×158`、idx5 `158×160` ⇒ 内容由「窄高」变「宽扁」，而 Unity 两轴都宽高
  ⇒ 换轴把长轴上的铺法一起转了，不是 Unity 语义。**已整体回退，含 `?stretchFlipUv` 旋钮**，回退后
  idx6 与 r240 逐项相同（`0.02089/118×269/0.161`）。
- **CURRENT 状态**：idx6 残差停在 `118×269 vs Unity 187×263`，几何（`?dbgConst` 222×269）反而比 Unity
  205×253 大 ⇒ 差在「横向 alpha 衰减削掉两侧」，可见/几何 55% vs 91%。
- **唯一下一步**：`?dbgAlpha=1`（chA 灰度）+ `?dbgAoTex`（遮罩 texel）做**同列横向剖面**，判「`TX_Trail_01`
  的 `.a` 横向本来就窄」还是「`chA × aoTex` 多乘一次」，再决定改采样还是改乘链。禁碰相位 / 换轴 / roll。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓（r240+r241 一起跑的）。
- **坑（会复发）**：shader 是 TS 模板字符串，**注释里出现反引号会让 esbuild 直挂**（现象：`_shot.mjs`
  抛 `Cannot destructure property 'A'`、`window.__fastvfx_store` undefined）⇒ 注释里写 `?knob=1` 不要加反引号。


### 【r242 结论】相位确定性修复 + 拉伸 uv 轴向源码定论（已提交）

- **必须记住的一条工程纪律**：任何新加的 per-particle 随机都**不能**用 `Math.random()`。
  r240 的 Custom1.z 相位就是用它，导致同一 URL 两次出帧不同（r241 两次换轴 bbox 一个 `204×247`、
  一个 `219×158`，把结论带偏）。已改成「第 N 个被首见粒子 → 固定整数哈希」，**两次跑逐像素相同**
  （`0.02094 / 119×269 / 0.162`）。以后凡是要做像素级 A/B，先确认确定性。
- **拉伸 quad 轴向（源码级，永久关闭这个假设）**：Unity `[RTQ]` idx6 四角
  `uv0=(1,1)/uv1=(0,1)/uv2=(0,0)/uv3=(1,0)` 与屏幕位置对应 ⇒ **uv.y 铺宽度、uv.x 铺长度**，
  与 quarks `PlaneGeometry` 一致 ⇒ 我方 uv 没有转置。换轴（`vUv.yx`）实测
  `0.02227 / 218×158`（Unity `0.03366 / 187×263`），把「窄高」变「宽扁」⇒ 维持不换轴，
  `?stretchFlipUv=1` 只留作诊断旋钮（默认关）。
- **贴图已排除**：`TX_Trail_01` RGB 只沿 v 有亮带（v≈0.5，A 全 255）；我方 png 与 Unity tga 剖面逐列一致。
- **CURRENT 待办（按证据排序）**：
  ① **发射数**：idx6 我方 runtime `n=18`，Unity `[RTP]` `n=5`（duration 1 + rate 1/s + burst t=0 count 5）。
     我方 `bursts` 在 runtime emitter 上是空的 ⇒ burst 没进 quarks，rate 却把粒子堆到 18；
     先查 `quarksBridge` 的 `emissionBursts` 是否真的传进 quarks 的 `Emitter.emissionBursts`，
     以及 shot 脚本注入的时间步进是否与 Unity 的 `t=0.4` 同口径（我方粒子 `age=1.08` > Unity `0.38`，
     这一条本身就说明**时间口径不一致**，优先级最高）。
  ② **尺寸分布**：我方 `sx 0.748~1.3`、`size3D=false`；Unity `size` 是 `TwoConstants(1,0.8)` ⇒ `0.8~1.0`、
     `sizeY` `1~1.5`、`size3D=true`。`sizeAxisPerm` 与 `sizeXGen/sizeYGen` 的区间要按 api 重新对一遍。
  ③ 上面两条落定后，再回来看 idx6 的 `118 vs 187` 宽度差是否自然收敛。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。
- **新脚本**：`.qa-p28\_probe255.mjs`（逐粒子位置/size/emitter rate+bursts 探针，可复用）、
  `.qa-p28\_axis254.py`（uv 轴向粗测，已被 `[RTQ]` 直接取代，可弃用）。


### 【r263 结论】uv1 偏移作用域修正 + idx6 亮度/宽度差的排除清单（已提交）

- **唯一产品改动**：`UBERFX_UV1OFFSET` 的 uv1 偏移只在**主贴图采样**处加（`tile_fragment.glsl.ts` 的 `mapUv += vCustom1.zw`），
  顶点端 `vUv` 恢复纯 uv0（`stretched_bb_particle_vert.glsl.ts` 删掉 `vUv += vCustom1.zw`）。
  依据 `docs\uberfxsg.hlsl`：L844-850 只把偏移加进主贴图 uv，`_DetailNoise`(L822-830) 与 `_AlphaOverride`(L1039) 用纯 `IN.uv0`。
- **效果**：idx6 t=0.4 `0.04169/404..604/sum 3619` → `0.04041/404..605/sum 3668`（Unity `0.0523/397..626/5519`）。
  指标几乎不动 ⇒ **证明「逐粒子相位把 AO 错开」不是那 1.5× 暗差的成因**；改动保留是因为语义正确、无回归（idx5 0.01847 未变）。
- **已排除（单变量实测，勿重跑）**：主贴图 u 相位（`?uvOffsetU` 0.25/0.5/0.75）、v 相位（`?uvOffsetV` 0.35/0.65/0.83）、
  mip（`?noMips=1`）、v 采样窗缩放（`?uvScaleV=1.2`）。加法型总量对 uv 相位不敏感 ⇒ 亮度差不可能来自 uv 相位。
- **当前两个未闭合项（下一轮按此打）**：
  ① **detail 乘子**：无 detail `sum 8057872`（= Unity 的 1.43×）、带 detail `3718596`（= 0.66×），
     而 mask 0.15×噪声均值 0.485 = 0.073 两侧公式一致 ⇒ 实测强度与公式不符，需要在两侧逐像素取中间量定位。
  ② **逐粒子 roll**：Unity `[RTP]` 五颗粒子 `rot3 z` 各不相同（41.66/358.94/10.4/23.9°），可见 union 229 > 单 quad 200.8；
     r236 的「这批 Stretch 不吃 startRotation」结论要重开（当时把长轴一起转了才炸）。
- **另一类差异（本轮确认，不再是假设）**：`?uvOffsetU=0.25` 等相位改动会把 bbox 从 404..605 推到 402..620
  ⇒ 宽度差里有一部分来自**采样窗口**，不是纯几何。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。台账：ROADMAP §8.r263。

### 【r264 结论】idx6 取证边界收紧 + roll/Fresnel 双双否定（已提交，无产品改动）

- **判读口径修正**：两侧背景统一是 `(5,5,8)`，旧的 `max>8` 阈值把背景算作可见像素（`>=8` 与 `>8` 差一点就全中）。
  本轮统一 `thr>12` 起扫：Unity 225/204/184/134/105（12/20/40/80/140），我方 164/133/117/88/77，比值恒定 ~0.65；
  高度 388..657 vs 391..657 几乎相同 ⇒ 差别是**水平结构**，不是整体缩放。
- **roll 否定**：`?stretchRoll=1`（只转基向量、长度与锚点沿转后长轴，面积不变）→ thr40 宽 247、thr12 宽 347、
  `sum 3984→2703`、纵向越界 699 ⇒ Unity 的 stretch quad **不**吃 startRotation。r236 结论保持，旋钮已删。
- **Fresnel 否定**：idx6 真值 `_FresnelColor=(1,1,1,1)`、`_Tint_Fresnel=0`、`_Invert=0`、Power/Scale=1 ⇒ 目标纯白、
  权重 `saturate(fresnel)`，而朝视点的 quad `fresnel≈0`、Unity 实测也未白化 ⇒ 该项对 idx6 恒等，不实现。
- **下一轮的硬前置（不是新假设，是工具缺口）**：必须拿到 Unity 侧**主贴图 texel 采样图**。
  `UvProbe.shader` 已加模式 12（`-vfxUvCh 12`，按 `_ProbeST` 采样、逐渲染器独立材质），
  但 `-vfxSolo 1` 输出只有空 `_composite`、不带 solo 又多层混叠 ⇒ 先把「探针只落目标层 + solo 出图」修通再取真值。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。台账：ROADMAP §9.r264。
- **不要再重跑**：roll、Fresnel、uv 相位（u/v 各三档）、mip、v 窗缩放、detail 装配真值（probe264 已证明 uniform 与 Unity JSON 逐项一致）。

### 【r265 结论】Unity texel 探针可用；「ST 转置」被图否掉（无产品改动）

- **拿到 Unity 侧主贴图采样真值**：`UvProbe.shader` 模式 12（`-vfxUvCh 12`，`_ProbeST` 用材质自己的 `_MainTex_ST`，
  逐渲染器独立材质，`.qa-p28\r265-uni-tex`）。Unity 亮带核心 ≈0.37×quad 宽，我方 `?dbgStage=3` ≈0.75× ⇒
  Unity 宽度轴有效窗 ≈1.7、我方 ≈0.83。
- **试过并否决**：Stretch 路径把 ST/OF/pan 的 x/y 转置。idx6 thr40 宽 117→182（Unity 184）看着「对上了」，
  但 `.qa-p28\r265-sbs.png` 显示是**两根并排柱子**（1.7 窗口 + Repeat 把亮带复制了）⇒ 宽度对上属假象。已回退。
  顺带 idx5 也过宽（96→158 vs Unity 119）⇒ 反证转置不是 Unity 语义。
- **复合均值 `(9.24,8.16,21.76)` vs Unity `(9.51,8.60,22.00)`（差 <3%）** ⇒ 均值指标对 idx6 这类局部差几乎不敏感，
  后续判定统一用「阈值扫描 bbox + 逐列剖面」，不用全帧均值。
- **下一轮第一个实验（很便宜）**：Unity `-vfxUvCh 2`（uv0.x）探针图，看渐变方向 —— 决定「Unity 网格 uv.x 是宽度还是长轴」。
  若是宽度 ⇒ 正解是几何层转置 uv（PlaneGeometry uv.x/y 互换），不是转 ST；若是长轴 ⇒ 回亮度链继续找 1.5× 乘子。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。台账：ROADMAP §10.r265。

- **addendum（判别实验已完成）**：Unity `-vfxUvCh 2` 探针（`.qa-p28\r265-uni-uvx`）里 uv0.x 沿**竖直**单调变化、
  沿水平恒定 ⇒ Unity 网格 uv.x = 长轴，与我方相同。**「uv 轴转置」整条线作废**，宽度/亮度差回到「采样值」：
  我方 texel 亮带整段饱和到 255（贴图自身最大 250），占比 0.75 vs Unity 0.37 ⇒ 下一步比同像素 texel 数值，
  查我方采样是否被多乘一次（离屏缓冲 sRGB 编码 / 值被抬过 1.0）。

### 【r266 结论】cage「不显示」= 导入机位在 1045 单位外 + far 硬编码 500（不是数据/渲染缺失）

- **根因**：`effects/arpg_arcane_cage.vfx.json` 的 camera 是 Unity demo 场景现场相机
  `(-309.72,185.83,980.79) → (0,0,0)`，距 1045；引擎 `PerspectiveCamera` far 硬编码 500 ⇒ 全部裁掉 ⇒ 纯黑。
  Unity 侧用同一机位批渲同样纯黑（`.qa-p28\r266-uni-authored`），换 `0,4,12` 才有画面（`.qa-p28\r266-uni-near`）
  ⇒ 机位本身是错的，我方渲染没丢层。
- **改动**：`applyCamera` 近/远裁面按机位距离自适应（`far = max(500, 4×dist)`、`near = max(0.05, dist/2000)`）；
  新增 `Engine.frameEffect()`（`loadUnityPreset` 预热后调用）用**实测像素覆盖率**做机位自愈：
  `<6%` 判失明 → 8× 逐级拉近 → 平方反比校到 ≈25% → 写回 `doc.camera.position`，完毕把时间轴还原。
  ≥6% 的机位不动（aura 实测逐字未变）。
- **口径**：判据只有两个实测量（覆盖率、机位距离），不含任何预设专属常数；覆盖率阈值 12 与既有台账一致。
- **复现**：`node .qa-p28\_probe266.mjs "<url>" arpg_arcane_cage .qa-p28\r266-fix4`（默认态截帧，现为完整画面）；
  `node .qa-p28\_probe266e.mjs "<url>" <preset>` 观察 BEFORE/AFTER 机位是否被改写。
- **残差（下一轮若继续）**：① 我方整体比 Unity 暗且略小（t=0.33 并排 `.qa-p28\r266-sbs.png`）；
  ② `Fuzz_Warp`（`Piloto Studio/Piloto Warp`）未支持，该层不可见；③ 7 层 `rendererEnabled=false` 属 Unity 本意，不要“修”成可见。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。台账：ROADMAP §10.r266。

### 【r267】视角自适应 + XYZ 轴指示器；cage 残差复核为「机位差」而非渲染差

- **新功能**：视口 `⤢ 自适应`（`F` 键，`Engine.autoFitView()`）按实测像素的**竖直包围盒**框住内容并居中，
  改机位进撤销栈；右上角 **XYZ 指示器**（X 红 / Y 绿 / Z 蓝）随相机旋转，数据源 `camera.matrixWorld`。
- **迭代记录（别再走回头路）**：面积覆盖率拟合会被「贴地蓝雾」拖成越拉越近的死循环（`.qa-p28\r267-ui2` 贴到 dist 5.4）；
  宽高双约束的包围盒拟合会越退越远（dist 5.3→39.5）。竖直包围盒 + 单轮 2× 限幅才稳。
- **cage 残差结论**：同机位（`0,4,12`/`0,1.5,0`/fov46）同刻（t=0.33）逐项比对：
  cover `0.5549 vs 0.5592`、meanLum `60.78 vs 57.86`、meanMax `101.18 vs 102.31` ⇒ **差 <5%，已闭合**；
  r266 并排里的「略小略淡」来自机位距离（16.3 vs 12），不是渲染。复核脚本 `.qa-p28\_cmp267.py`。
- **未支持材质**：`Fuzz_Warp` = `Piloto Studio/Piloto Warp`（抓屏折射），黑底贡献≈0，不做伪实现。
- **门禁**：vue-tsc 0 / qa-trace 1905 行 diffs 0 / vite build ✓。台账：ROADMAP §10.r267。


### 【r268】「自适应」误报「看不到内容」修掉：取样=整段时长 × 当前视线，稀薄内容走几何兜底

- **根因**：①`autoFitView` 只量当前帧 + 一个固定 `tProbe`，内容出现晚的预设（`arpg_arcane_embers` 亮点在 t≈4.17s / 5.01s）
  两处都是 0 ⇒ 误报；②相机在背面或内容稀薄到不足一像素；③`frameEffect` 失败时相机被留在探针位置（dist≈0.47），
  且 `lastCameraKey` 让 `applyCamera` 跳过 ⇒ 视口空、接着点「自适应」必读 0。
- **修法**：`findContent()` 扫「时刻 × 方向」（当前时刻 + 时长均匀 5 点；先只走当前朝向，全空才换备选视线）；
  稀薄内容按 8× 逐级拉近（3 级、每级 3 个时刻）；仍读不到像素则用 `worldContentBox()` 几何包围盒兜底；
  包围盒改用**亮核 th=64**（低阈值会被贴地薄雾把框撑到出画，cage 会退到 dist 29）；量测完 `lastCameraKey=''` 复位机位。
- **验证**：`_probe268b/268c/268k`；cage 侧视机位保留（✅），aura 方向不变（✅），embers/scythe_slash/waterhit_big 均可自适应。
- **门禁**：vue-tsc 0 / qa-trace diffs 0 / vite build ✓。台账：ROADMAP §10.r268。

### 【r269】Unity 属性页 Stretch 语义修正

- **改了什么**：`RENDER_MODE[1] = 'stretch'`（`src/core/unityDocFromApi.ts`）；`renderModeOf()` 增加 `mode === 'stretch' && size3D` 分支 + 注释更新（`src/core/quarksBridge.ts`）；`ParticleDoc.render.mode` 类型加 `'stretch'`（`src/core/types.ts`）；属性面板「渲染模式 / Unity 渲染模式」两行改中文、下拉补「拉伸贴片」（`src/components/ParticleInspector.vue`，新增 `modeLabel() / unityModeLabel()`）。
- **为什么只有面板语义**：`size3D=false` 的 1556 个 Stretch 层若改走 StretchedBillBoard，单层亮度统计漂 ~2% 且无 Unity 真值可校（`1_character_speed_buff` idx2，该层 run-to-run 自带随机），故路由保持原判定，`render.mode` 只负责表达 Unity 语义。
- **量到的边界**：全库 17728 个 system、3036 个 size3D，`size` 与 `sizeX` 完全一致（差 0）⇒ 之前怀疑「converter 丢 startSizeX」不成立；idx6 宽度残差（宽 0.74×）另有来源。
- **验证口径**：`_shot.mjs` 同机位 1024 出帧 + `_diff269.py`（anaconda python）逐像素比：aura idx6 / cage t=0.4,1.1 / holy t=1.2 全部 `diff_px=0`；`_probe269g.mjs` 读 UI 文案。三件套全绿。
- **下一轮待办**：idx6 宽度残差仍无可信「我方单粒子 quad 世界足迹」取数途径（`?dbgConst/?dbgUv` 已清、`_probe269c` 读的是单位 quad）。可考虑给 solo 渲出一份「常数色 + 无贴图」的诊断渲染开关（纯诊断旋钮），先量准我方 quad，再谈短轴系数。

### 【r270】idx6 宽度残差：量清「几何 vs 亮度剖面」（无产品改动）

- **结论**：高度四个阈值下都对得上（269/271 … 231/246）；宽度低阈值 0.89×、亮核 0.70× ⇒ 残差在**宽度方向的亮度剖面**，不是整体几何小一圈。
- **新证**：`[RTQ] quadEdge` 分量顺序 = (长度, 宽度)；Unity idx6 `(2.642,2.048)` 与 `lossyScale=2.4`、`sizeX 0.8~1`、`sizeY 1~1.5` 完全自洽（1.10 / 0.853），屏幕长宽比 1.23 亦自洽；Runes 交叉校准同口径。
- **否掉**：`sizeCurve` 不是渲染输入（回填 `sizeOL` 后逐像素 diff=0），已回退，只在 `unityDocFromApi.ts` 留注记。
- **已纠正的误判**：CPU 路径 `iSize` 单实例读数 ≠ 渲染尺寸（随机抽样 + 非渲染路径）。
- **工具**：`.qa-p28\_sweep270.py`（阈值扫描）；`.qa-p28\_probe269j.mjs` / `_probe269k.mjs`（批次属性读取，已确认读的是 CPU 路径，不要再拿来当几何真值）。
- **下一轮**：查宽度轴贴图采样（uvScale/offset、mip、alphaOvST），验收仍用阈值扫描。

【r271】idx6 宽度残差改成「5 时刻同机位」系统量测，判定为系统性偏差而非相位噪声：
宽度比稳定 0.73~0.75、半宽比 0.59~0.62、能量比 0.61~0.62，高度比 0.99（长度轴对齐）。
否定两条：①`_MainTex_ST=(1.7,0.83)` 通路是活的（改成 [3,3] 出现三峰、[1,1] 更窄），当前值已是最优；
②关 `_AlphaOverride` 只 +10% 能量、宽度不动。方法学：改 doc 字段必须销毁并重建 quarks 系统，
否则读数完全不变——r270「sizeCurve 回填 diff=0」因此不成立。下一步查 quad 内 alpha/RGB 的横向落点
（uv1 偏移 / `_DetailNoise` 乘性 / 通道码 5 映射），不碰任何整体缩放。

【r272】idx6 宽度来源：逐粒子直读 + 颜色掩码单变量（无渲染改动，仅台账）
- 我方 5 粒 `pos=(0,-0.022,0)` / `size=(0.856~0.916, 1.05~1.17, 1)` / `vel=(0,-0.017,0)`，与 Unity
  `[RTP]`（`size 0.816~0.96`、`s3.y 1.017~1.174`）同量级 ⇒ 几何与尺寸不是差异源；我方 `rot=null`，
  Unity 每粒有 `rot3.z`（10°~359°），但 `[RTQ]` 四角轴对齐 ⇒ 暂不作为成因。
- 宽度只被「主贴图 RGB 当颜色掩码」压住：`?noColorMask=1` 让 x 跨度 172→210（Unity 221），剖面由窄钟形
  变宽平，但能量 3.45M→16.1M（Unity 5.55M）⇒ 需要的是「更宽的 alpha 落点 + 更低的整体增益」，
  不是把颜色掩码整个撤掉。
- 内容/quad 占比：我方 0.80 / Unity 0.98；能量比 Unity/我方 = 1.61；x 172 vs 221、y 269 vs 271。
- `?noAlphaOv` 在代码里**不存在**（vendor 全目录无此字符串），r271 的 +10% 是噪声，该结论作废。
- STRETCH 批次材质 defines 含 `UBERFX_MAINUV/CHANNEL/ALPHAMAP/DISTORT/DETAIL/VO`，`renderMode=1` ⇒
  `_MainTex_ST=(1.7,0.83)` 链已编译；`?uvOffsetU=0.5` 能改画面 ⇒ `tile_fragment` 在用。
- 否掉：运行时改 sampler wrap（diff=0）、运行时把 `uMainST` 改 (1,1)（diff=0）、`?aoZoom=0.74`（宽度不动）。
- 下一步：直读 `program.getUniforms()` 的 `uMainST`/`mapUv` 实际值（JS 侧 `material.uniforms` 读空，
  口径不可靠），再拆 `_DetailMultiplyChannel=0.15` 与 `c_AlphaOverrideChannel=(5,0,0,0)`。

【r273】wrap 新证：我方 Clamp vs Unity repeat（无产品改动，仅复测 + 台账）
- `rt.qs.rendererSettings.material.map`：`wrap=(1000,1000)`、`repeat=[1.7,0.83]`、512×512；
  索引 `TX_Trail_01` = `wrapU/wrapV "repeat"`、Unity `.tga.meta` = `wrapU:0/wrapV:0`（0=Repeat）
  ⇒ 采样器口径错。同帧只改 wrap 为 Repeat：x 跨度 172→142，剖面从窄钟形变宽平（但整柱实心），
  与 Unity 的软柱仍有差距 ⇒ 只是部分成因。
- `tex.repeat` 在 Stretch 上是死参数（1.7→1 逐列剖面零变化）⇒ ST 只走 `uMainST`，不存在双施加。
- 对照图 `.qa-p28\r273-panels.png`。下一步：把 preset 贴图 wrap 落到索引真值，再查 quad 内 alpha 落点。

【r274】wrap 常量读反的纠正（无产品改动，仅台账）
- `RepeatWrapping=1000` / `ClampToEdgeWrapping=1001`；运行时 `map.wrap=(1000,1000)` ⇒ 我方**本来就是 Repeat**，
  与索引 `wrapU/wrapV "repeat"`、Unity `.tga.meta wrapU:0` 一致 ⇒ r273「把 Repeat 当 Clamp」结论作废，
  r273 那张 A/B 的「Repeat 栏」实际是 Clamp（142 px、实心柱才是 Clamp 态）。
- `[TEXW]` 临时日志（`?dbgTexW=1`）读数后已删除；`getTexture` 的 clampU/clampV 推导正确，不必改。
- ST 生效复证：`uvScale=[1,1]` 重建 132× vs 基线 172× ⇒ 残差仍在 quad 内 alpha 落点。
- 下一入口：`uAlphaOv` 是否被转成「只用 A」而非 Unity 的 `(5,0,0,0)` 通道点乘（预期把钟形剖面变平带）。

【r275】四变体 A/B：AO 空转、ST 不改包络（无产品改动）
- 新增 `_shot275.mjs`（单会话、seeded、固定机位、`readPixels` 导出，1024×1024；变体走 deleteSystem+sync 重建）。
- base w=270 / `uvScale=[1,1]` 271 / `[3,3]` 272（`uf.mainST` 已确认 = [3,3]，传播成立）⇒ **ST 不是横向包络来源**。
- `alphaTexId=null` 与 base **逐像素相同** ⇒ `_AlphaOverride` 在本层空转（`saturate(5×R)` ≈ 1），AO 不再列为成因。
- quad 世界宽自证一致：Unity `quadEdge` 宽 2.048 ≈ 我方 `size.x 0.85 × group.scale 2.4`。
- 变体帧 `.qa-p28\r275-variants\`。下一步：直出 `texelColor.rgb` 的单变量帧，定位是 uv.x 映射还是 `chRGB` 之后的链。

【r276】纯诊断 `?dbgTexRgb=1`：贴图铺满 quad，收窄在采样之后（默认行为不变，diff=0）
- 新增 `uDbgTexRgb`（`SpriteBatch.ts:400` / `uberfxMaterial.ts:113` 装配，`tile_fragment:369` 直出 `texelColor.rgb*0.35`、a=1）。
- base 横向 32 段两端归零；`dbgTexRgb` 32 段全非零、右肩长 ⇒ uv 映射没问题，问题在采样后的乘法链。
- 否掉旧猜想：`UBERFX_NO_FEATHER` 在本层（gammaSpace）恒注入 ⇒ 贴边淡出不在链上；`?feather=` 单变量逐像素不变，已回退该改动。

【r280】跨特效切换第一轮：抽样扫描 57 个 preset（19 group × 3），并用团结批渲取了 `ARPG_Paladin_Empower` 真值。
修掉视角自适应的三处硬故障（取样时刻偏前密、拉近阶梯加下限、拟合结果加相对自检并在不过关时还原原机位；`frameEffect` 同步）。
回归：cage/aura/embers 三个的 fit 均正常，poison 不再出现「自适应后贴脸全黑」。
paladin 剩余差异已定位到 Mesh 层姿态（竖直白墙 vs 地面环）与网格跨度（span 2 vs Unity 的 1）：下一步从 `alignMeshAxis` + `parseMeshBuffer` 的归一化口径入手，用 `?dbgMeshFlat` 一类单变量开关做 A/B。
台账细节见 ROADMAP §10.r280。
