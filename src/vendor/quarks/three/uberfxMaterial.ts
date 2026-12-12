import {Color, LinearFilter, LinearMipmapLinearFilter, PerspectiveCamera, Scene, Uniform, Vector3 as ThreeVector3, Vector4 as ThreeVector4, WebGLRenderer} from 'three';
import {Vector2} from 'quarks.core';
import {uberfxTexGet} from './uberfxTex';

/**
 * Unity UberFXSG 语义的统一装配层。
 *
 * SpriteBatch（billboard / stretched / mesh）与 TrailBatch（拖尾）共用同一套 define + uniform，
 * 保证两条渲染路径对同一份材质真值给出同一结果：材质级 alpha、alpha clip、_MainTextureChannel、
 * _MainAlphaChannel、_AlphaOverride（含 _AlphaOverridePanning 滚动）、_DetailNoise 扰动/抠形。
 *
 * 任何语义新增都应落在这里，而不是只改其中一条路径 —— 否则同一材质在面片层和拖尾层会走形。
 */

export type UberfxDefines = Record<string, string>;
export type UberfxUniforms = Record<string, any>;

// r57 残余归因脚手架（默认关，纯 A/B，不改变产品路径）：
//   ?dbgNoAo=1         不装配 _AlphaOverride 遮罩（相当于 AO 恒为 1）
//   ?dbgNoDissolve=1   不装配侵蚀因子（相当于 Unity 的 _DISABLEEROSION）
// 用途：rock_pulsing_wall idx19 开启 stretchedUberfx 后 alpha 面积只有 Unity 的 0.52×，
// 用这两个开关把衰减量化到「AO 遮罩」或「侵蚀」其中一项，再谈修复。
const DBG_NO_AO =
    typeof location !== 'undefined' && /(?:^|[?&])dbgNoAo=1(?:[&#]|$)/.test(location.search);
const DBG_NO_DISSOLVE =
    typeof location !== 'undefined' && /(?:^|[?&])dbgNoDissolve=1(?:[&#]|$)/.test(location.search);
// r259 诊断（默认关）：`?dbgNoDetail=1` 不装配 detail 乘/加链（UBERFX_DETAIL）。
// 用途：idx6 的 chRGB 阶（dbgStage=4）亮度只有 raw texel 阶的 22%，需要单变量确认
// 「detail 乘 0.15 是否 Unity 真的生效」——Unity 该材质 kw 里没有 _USEDETAIL。
const DBG_NO_DETAIL =
    typeof location !== 'undefined' && /(?:^|[?&])dbgNoDetail=1(?:[&#]|$)/.test(location.search);

// r84 诊断（默认关）：`?erosionW=<f>` 强行覆盖侵蚀输入 uv0.w（= Custom1.y），
// 用来反推 Unity 里真正生效的窗口落点。负数表示不覆盖、按 Custom1.y 走。
// 只做诊断，不进产品路径；结论落定前不得据此改公式。
const DBG_EROSION_W = ( () => {
    if ( typeof location === 'undefined' ) return -1;
    const m = /(?:^|[?&])erosionW=(-?[0-9.]+)(?:[&#]|$)/.exec( location.search );
    return m ? parseFloat( m[ 1 ] ) : -1;
} )();

// r235 诊断（默认关）：`?mainOffU=<f>` 在主贴图 UV 上叠加一个 U 偏移，模拟 HLSL 里
// `_USEUVOFFSET` 的 `uv0 + IN.uv1.xy`（IN.uv1.xy = Custom1.z/Custom1.w；idx6 实测 c1.z≈0.94）。
// 用途单一：验证 idx6 面积/形态差是「缺 uv1 偏移」还是「alpha 链」。
const DBG_MAIN_OFF_U = ( () => {
    if ( typeof location === 'undefined' ) return 0;
    const m = /(?:^|[?&])mainOffU=(-?[0-9.]+)(?:[&#]|$)/.exec( location.search );
    return m ? parseFloat( m[ 1 ] ) : 0;
} )();

// r85 诊断（默认关）：`?dbgConst=<v>` 把片元 rgb 直接写成常数 v、alpha 写 1。
// 用途：一次性标定「着色器写出值 → PNG 读回值」的输出变换（恒等 / sRGB 编码 / 解码），
// 否则无法判断遮罩采样值 0.09 与图集 0.213 的差是采样错还是输出变换错。
const DBG_CONST = ( () => {
    if ( typeof location === 'undefined' ) return -1;
    const m = /(?:^|[?&])dbgConst=([0-9.]+)(?:[&#]|$)/.exec( location.search );
    return m ? parseFloat( m[ 1 ] ) : -1;
} )();

// r150：_AlphaOverride 图集按 Unity 导入设置（enableMipMap 1）恒开 mipmap。
// 依据：图集单格（如 Runes 的 Mana_Runes_fb 4×4）压进 15~20px 的 quad 时缩比数十倍，
// 无 mip 的 LinearFilter 只做 4 邻域点采 ⇒ 遮罩退化成稀疏碎片：arpg_arcane_aura idx9 solo
// t=0.4 遮罩面积只有 Unity 的 24%（0.00025 vs 0.0010），符文看起来是「碎点阵」而不是单个符文；
// 开 mip 后 0.00084（83%），字形连通度与 Unity 一致（.qa-p28\r171-ours vs \r189-mips vs
// \r147-uni-solo）。Unity 侧导入是 enableMipMap 1 + maxTextureSize 2048，mip 链里正好含 2048 级。
// `?aoNoMips=1` 保留为反向 A/B 旋钮（诊断用，不进产品语义）。
const AO_NO_MIPS = typeof location !== 'undefined' && /(?:^|[?&])aoNoMips=1(?:[&#]|$)/.test( location.search );

// r95 诊断（默认关）：`?aoZoom=<f>` 把 _AlphaOverride 的采样窗口绕「所在图集格中心」缩放。
// 用途单一：r94 已排除贴图/mip/uv 拼接/格号/quad 边长，剩下唯一自洽的解释是
// 「遮罩窗口相对 quad 的尺度」，这里把它做成单变量，同时看 t=0.2（偏窄）与 t=0.8（已接近）。
const AO_ZOOM = ( () => {
    if ( typeof location === 'undefined' ) return 0;
    const m = /(?:^|[?&])aoZoom=([0-9.]+)(?:[&#]|$)/.exec( location.search );
    return m ? parseFloat( m[ 1 ] ) : 0;
} )();

// Unity HLSL L914-953 的 RGB 细节链（_DetailMultiplyChannel / _DetailAdditiveChannel）
// 在全库范围内生效；`vertexOffsetCh` 是同一 detail 链的顶点位移通道。
// r60：Unity `_USERAMP` 三色带（HLSL L871-901 权重 + L954-958 整段替换主体 RGB），
// 全库 142 材质 / 1302 系统命中。
// r61 缺口 36：非 ramp 材质的 `_Desaturate`（HLSL L866-870）在通道拾取后 desat 一次；
// ramp 材质在 UBERFX_RAMP 分支内已自行 desat。

/** 材质级 alpha / clip / 通道掩码 / 扰动 / 抠形（不含软粒子，软粒子依赖渲染目标）。 */
export function applyUberfx(defines: UberfxDefines, uniforms: UberfxUniforms, uf: any): void {
    // r116：`UBERFX` 不是"本引擎的默认片元路径"，而是"这层确实用的是 UberFXSG"的开关 ——
    // 它把 alpha 从贴图原样 a 切成 c_MainAlphaChannel / c_AlphaOverrideChannel 通道选择。
    // 之前无条件置位，导致非 UberFXSG 材质（rock_pulsing_wall idx19 `FX_Paladin_Hit_Magic_M`
    // -31%、idx21 `FuzzAdd_Soft` -54%、holy idx4 -54%）的 alpha 被通道掩码压掉；
    // 同机位同参数 A/B 实测（.qa-p28\r116-base-* vs \r116-with-*）。改为只有拿到材质数据才置位。
    // r44：_AlphaOverride 采样用 tile 裁切后的 vUv（= Unity IN.uv0），不用整图 vRawUv。
    // SpriteBatch / TrailBatch 共用此装配层。
    // r100 / 工具缺口 42：`?dbgConst` / `?dbgUv` 原来只在 SpriteBatch.ts 里注入，uberfx 材质
    // （Stretch / Trail / 大部分层）走不到那条装配路径，之前对 idx4 用这两个开关是**静默无效**的
    // （出图与普通 alpha 版逐像素相同）。这里补同一套注入，用于量「quad 完整投影足迹」：
    //   DEBUG_CONST -> rgb=常数、a=1.0 ⇒ 整颗 quad 不透明，bbox 即几何足迹
    //   DEBUG_UV    -> 画 vUv（仍按 alpha 丢片），用于判「贴图在 quad 上占多少归一化面积」
    if (typeof location !== 'undefined') {
        const dbgConstMatch = /(?:^|[?&])dbgConst=([0-9.]+)(?:[&#]|$)/.exec(location.search);
        if (dbgConstMatch) {
            defines['DEBUG_CONST'] = '';
            uniforms['uDbgConst'] = new Uniform(parseFloat(dbgConstMatch[1]));
        }
        if (/(?:^|[?&])dbgUv=1(?:[&#]|$)/.test(location.search)) defines['DEBUG_UV'] = '';
        // r100f 缺口 45 诊断：?dbgTexA=1 把主体贴图的 alpha 通道当灰度画出来。
        // 这里改成「常声明 uniform + 运行时分支」：r100e 用 define 时它虽然进了 material.defines，
        // 但程序没重编译、块不执行（缺口 47）；而强制打开时块确实能画出遮罩 52%/58% 的铺开度。
        uniforms['uDbgTexA'] = new Uniform(
            /(?:^|[?&])dbgTexA=1(?:[&#]|$)/.test(location.search) ? 1 : 0
        );
        // r276 纯诊断：?dbgTexRgb=1 直出主贴图 RGB（非 Stretch 的 uberfx 路径同款开关）。
        uniforms['uDbgTexRgb'] = new Uniform(
            /(?:^|[?&])dbgTexRgb=1(?:[&#]|$)/.test(location.search) ? 1 : 0
        );

    }
    uniforms['uAlpha'] = new Uniform(uf?.alpha ?? 1);
    uniforms['uClip'] = new Uniform(uf?.clip ?? 0);
    uniforms['uFresnelColor'] = new Uniform(new Color(uf?.fresnelColor || 0xffffff));
    uniforms['uFresnelPower'] = new Uniform(uf?.fresnelPower ?? 1);
    uniforms['uFresnelScale'] = new Uniform(uf?.fresnelScale ?? 0);
    if (!uf) return;
    defines['UBERFX'] = '';

    if ((globalThis as any).__vfxDebugMat) {
        console.log(
            '[uberfx]',
            JSON.stringify({
                alphaMap: uf.alphaMap
                    ? typeof uf.alphaMap === 'string'
                        ? uf.alphaMap
                        : uf.alphaMap.uuid || 'tex'
                    : null,
                alphaOv: uf.alphaOv,
                channel: uf.channel,
                alphaCh: uf.alphaCh,
            })
        );
    }

    if (uf.fresnelScale > 0) defines['UBERFX_FRESNEL'] = '';
    if (uf.clip > 0) defines['UBERFX_CLIP'] = '';
    // r240：Unity `_USEUVOFFSET` —— 主贴图 UV = uv0 + IN.uv1.xy。billboard/stretch 渲染器没有
    // 独立 UV2 流，IN.uv1.xy 就是 Custom1 的 z/w（逐粒子随机相位），顶点端在 vUv 上叠加。
    if (uf.uv1Offset) defines['UBERFX_UV1OFFSET'] = '';

    // 播放时间（Unity `IN.TimeParameters.x`）：panning 全靠它推进，由引擎逐帧灌入。
    uniforms['uUberfxTime'] = new Uniform(0);

    // r121：主体贴图的 uv 变换（Unity docs/uberfxsg.hlsl L849-857）。
    //   uv = GetTransformedUV( TilingAndOffset( uv0 + 扰动偏移, 1, _MainTexturePanning × time ) )
    //      = ( uv0 + 扰动偏移 + pan·t ) × _MainTex_ST + OF
    // 此前我方主体采样只过 atlas 裁切：`st/of` 被接到了 `tex.repeat/offset`（落在 vMapUv/mapTransform
    // 路径，而主体读的是 mapUv），pan 也从未推进 ⇒ 非单位 ST 的材质一律采错区域
    // （Trail73 st=[0.5,0.5] 只该采左下 1/4、ARPG_Arcane_Trail_02_M st=[1,1.5] of=[0,-0.25]、
    //   Runes 的 st=[4,4]）。这是与 AlphaOverride/DetailNoise/Dissolve 同一套语义的漏实现。
    {
        const mst = Array.isArray(uf.mainST) ? uf.mainST : [1, 1];
        const mof = Array.isArray(uf.mainOff) ? uf.mainOff : [0, 0];
        const mpan = Array.isArray(uf.mainPan) ? uf.mainPan : [0, 0];
        const s0 = Number(mst[0]);
        const s1 = Number(mst[1]);
        const o0 = Number(mof[0]) || 0;
        const o1 = Number(mof[1]) || 0;
        const p0 = Number(mpan[0]) || 0;
        const p1 = Number(mpan[1]) || 0;
        const nonIdentity =
            Math.abs((Number.isFinite(s0) ? s0 : 1) - 1) > 1e-6 ||
            Math.abs((Number.isFinite(s1) ? s1 : 1) - 1) > 1e-6 ||
            Math.abs(o0) > 1e-6 ||
            Math.abs(o1) > 1e-6 ||
            Math.abs(p0) > 1e-6 ||
            Math.abs(p1) > 1e-6 ||
            Math.abs(DBG_MAIN_OFF_U) > 1e-6;
        if (nonIdentity) {
            defines['UBERFX_MAINUV'] = '';
            uniforms['uMainST'] = new Uniform(new Vector2(Number.isFinite(s0) ? s0 : 1, Number.isFinite(s1) ? s1 : 1));
            uniforms['uMainOff'] = new Uniform(new Vector2(o0 + DBG_MAIN_OFF_U, o1));
            uniforms['uMainPan'] = new Uniform(new Vector2(p0, p1));
        }
    }

    if (!uf.channel) return;

    defines['UBERFX_CHANNEL'] = '';
    const c = uf.channel;
    uniforms['uChannel'] = new Uniform(new ThreeVector4(c[0], c[1], c[2], c[3]));
    const a = uf.alphaCh || [0, 0, 0, 1];
    uniforms['uAlphaCh'] = new Uniform(new ThreeVector4(a[0], a[1], a[2], a[3]));
    // 兼容旧字段：旧补丁在片元层已移除，这里只保留默认直通值，不再参与算术。
    uniforms['uGammaSpace'] = new Uniform(uf.gammaSpace ? 1 : 0);
    // unityPreset 路径：关掉 Unity 链里不存在的自定义贴片边缘羽化。
    if (uf.gammaSpace) defines['UBERFX_NO_FEATHER'] = '';
    if (uf.alphaOv) {
        defines['UBERFX_ALPHAOV'] = '';
        const o = uf.alphaOv;
        uniforms['uAlphaOv'] = new Uniform(new ThreeVector4(o[0], o[1], o[2], o[3]));
    }
    // Unity _AlphaOverride 贴图槽 Tiling/Offset（uv0 * ST + OF），按真值启用。
    const aoST = uf.alphaOvST;
    if (Array.isArray(aoST) && aoST.length >= 2) {
        const of = Array.isArray(uf.alphaOvOff) ? uf.alphaOvOff : [0, 0];
        const nonIdentity =
            Math.abs(Number(aoST[0]) - 1) > 1e-6 || Math.abs(Number(aoST[1]) - 1) > 1e-6 ||
            Math.abs(Number(of[0]) || 0) > 1e-6 || Math.abs(Number(of[1]) || 0) > 1e-6;
        if (nonIdentity) {
            defines['UBERFX_AOST'] = '';
            uniforms['uAlphaOvST'] = new Uniform(new Vector2(Number(aoST[0]), Number(aoST[1])));
            uniforms['uAlphaOvOff'] = new Uniform(new Vector2(Number(of[0]) || 0, Number(of[1]) || 0));
        }
    }
    // Unity _AlphaOverridePanning：AO 遮罩 uv0 + time·panning 滚动。
    // 独立于 alphaMap 是否绑定：_MainTex 空时 Unity 把 AO 遮罩当主体用
    // （前端 texelAlpha 路径），这时 pan 应滚动主贴图 uv 而非第二张图。
    // pan 非零才开 define（绝大多数材质 pan=0，避免开销与视觉变化）。
    const aop = uf.alphaOvPan || [0, 0];
    if (Math.abs(aop[0] || 0) > 1e-6 || Math.abs(aop[1] || 0) > 1e-6) {
        defines['UBERFX_AOPAN'] = '';
        uniforms['uAlphaOvPan'] = new Uniform(new Vector2(aop[0] || 0, aop[1] || 0));
        uniforms['uAlphaOvTime'] = new Uniform(0);
    }
    if (uf.alphaMap && !DBG_NO_AO) {
        // 第二张贴图（Unity 的 _AlphaOverride）：轮廓/遮罩放在这张上
        defines['UBERFX_ALPHAMAP'] = '';
        const aoTex = uberfxTexGet(uf.alphaMap);
        // r150：按 Unity 导入设置（enableMipMap 1）给遮罩图集恒开 mipmap。
        // 无 mip 时图集单格压进十几像素的 quad 只会点采 4 个纹素 ⇒ 遮罩碎片化、面积只有 Unity 的 24%。
        if (!AO_NO_MIPS && aoTex && (aoTex as any).isTexture) {
            const tx = aoTex as any;
            tx.generateMipmaps = true;
            tx.minFilter = LinearMipmapLinearFilter;
            tx.magFilter = LinearFilter;
            tx.needsUpdate = true;
        }
        uniforms['uAlphaMap'] = new Uniform(aoTex);
        // r152 诊断：`?aoLin=1` 把 `_AlphaOverride` 的 RGB 先做 sRGB→Linear 再走通道求和，
        // 复刻 Unity sRGB 采样器的返回口径（缺口：整盘遮罩是否被未解码值顶满）。
        if (typeof location !== 'undefined' && /(?:^|[?&])aoLin=1(?:[&#]|$)/.test(location.search)) {
            defines['UBERFX_AOLIN'] = '';
        }
        if (!uniforms['uAlphaOv']) uniforms['uAlphaOv'] = new Uniform(new ThreeVector4(0, 0, 0, 1));
        // r95 诊断：遮罩窗口尺度单变量（默认关，`?aoZoom=<f>` 才编译进来）。
        if (AO_ZOOM > 0 && Math.abs(AO_ZOOM - 1) > 1e-4) {
            defines['UBERFX_AOZOOM'] = '';
            uniforms['uAoZoom'] = new Uniform(AO_ZOOM);
        }
    }
    // Unity 的 _DetailNoise + _DistortionIntensity：扰动主体 UV 出细碎纹理
    if (uf.distortMap && (uf.distortIntensity || 0) > 1e-4) {
        defines['UBERFX_DISTORT'] = '';
        uniforms['uDistortMap'] = new Uniform(uberfxTexGet(uf.distortMap));
        uniforms['uDistortIntensity'] = new Uniform(uf.distortIntensity);
        const dm = uf.distortMask || [1, 1, 0, 0];
        uniforms['uDistortMask'] = new Uniform(new ThreeVector4(dm[0], dm[1], dm[2], dm[3]));
        const dp = uf.distortPan || [0, 0];
        uniforms['uDistortPan'] = new Uniform(new Vector2(dp[0] || 0, dp[1] || 0));
        const dst = uf.distortST || [1, 1];
        uniforms['uDistortST'] = new Uniform(new Vector2(dst[0] || 1, dst[1] || 1));
        const doff = uf.distortOff || [0, 0];
        uniforms['uDistortOff'] = new Uniform(new Vector2(doff[0] || 0, doff[1] || 0));
        uniforms['uDistortTime'] = new Uniform(0);
    }
    // Unity 的 _DetailDisolveChannel + _Disolve_Fade_Range：用同一张 _DetailNoise
    // 做软阈值把 alpha 挖穿（火焰硬边火舌/孔洞的真正来源）
    if (uf.dissolveCh && uf.dissolveMap && !DBG_NO_DISSOLVE) {
        defines['UBERFX_DISSOLVE'] = '';
        uniforms['uDisolveMap'] = new Uniform(uberfxTexGet(uf.dissolveMap));
        const dc = uf.dissolveCh;
        uniforms['uDisolveCh'] = new Uniform(new ThreeVector4(dc[0], dc[1], dc[2], dc[3]));
        const dr = uf.dissolveRange || [-0.25, 1];
        uniforms['uDisolveRange'] = new Uniform(new Vector2(dr[0], dr[1]));
        const dp2 = uf.dissolvePan || uf.distortPan || [0, 0];
        uniforms['uDisolvePan'] = new Uniform(new Vector2(dp2[0] || 0, dp2[1] || 0));
        uniforms['uDisolveTime'] = new Uniform(0);
        // Unity HLSL L822-830：侵蚀与扰动共用同一个 `_DetailNoise` 采样，
        // UV = GetTransformedUV( TilingAndOffset(uv0, 1, pan*time) )，
        // 也就是 (uv0 + pan·t) * _DetailNoise_ST + _DetailNoise_OF。
        // 之前只加 pan、漏了槽 ST（本材质 [1.7,3]），噪声频率差 1.7×3 倍，
        // 侵蚀窗口落点全错 —— 这是 alpha 面积对不上的一个确定缺口。
        const dst2 = Array.isArray(uf.dissolveST) ? uf.dissolveST : uf.distortST;
        const doff2 = Array.isArray(uf.dissolveOff) ? uf.dissolveOff : uf.distortOff;
        uniforms['uDisolveST'] = new Uniform(new Vector2(dst2?.[0] ?? 1, dst2?.[1] ?? 1));
        uniforms['uDisolveOff'] = new Uniform(new Vector2(doff2?.[0] ?? 0, doff2?.[1] ?? 0));
        // 诊断旋钮（见文件头 DBG_EROSION_W）：默认 -1 = 按 Custom1.y。
        uniforms['uErosionW'] = new Uniform(DBG_EROSION_W);
    }
    // Unity HLSL L914-953：主体 RGB 在通道掩码之后再走「细节乘/加」链。
    //   mulTerm = (Σ_detailMul > 0) ? Saturation(noise×detailMul, 1 - _MultiplyNoiseDesaturation) : 1
    //   rgb     = base × mulTerm + Saturation(noise×detailAdd, 0)
    // 全库 16282 材质中 _MultiplyNoiseDesaturation / _Desaturate 恒为 0 ⇒ 乘链的 Saturation
    // 退化为恒等、加链退化为 luma 广播（0.2126729/0.7151522/0.0721750）。
    // `_USERAMP` 命中时 HLSL 用三色带整段替换该值，ramp 尚未实现 ⇒ detailColor=false 不启用。
    const dm = Array.isArray(uf.detailMul) ? uf.detailMul : null;
    const da = Array.isArray(uf.detailAdd) ? uf.detailAdd : null;
    const chSum = (a: number[]) => a.reduce((x, y) => x + (Number(y) || 0), 0);
    const hasDetail =
        (dm && Math.abs(chSum(dm)) > 1e-6) || (da && Math.abs(chSum(da)) > 1e-6);
    const voc = Array.isArray(uf.vertexOffsetCh) ? uf.vertexOffsetCh : null;
    const hasVertexOffset =
        voc && voc.some((v: number) => Math.abs(Number(v) || 0) > 0.001);
    if (uf.detailColor !== false && uf.detailMap && (hasDetail || hasVertexOffset) && !DBG_NO_DETAIL) {
        defines['UBERFX_DETAIL'] = '';
        uniforms['uDetailMap'] = new Uniform(uberfxTexGet(uf.detailMap));
        const dmv = dm || [0, 0, 0, 0];
        const dav = da || [0, 0, 0, 0];
        uniforms['uDetailMul'] = new Uniform(new ThreeVector4(dmv[0], dmv[1], dmv[2], dmv[3]));
        uniforms['uDetailAdd'] = new Uniform(new ThreeVector4(dav[0], dav[1], dav[2], dav[3]));
        // Unity HLSL L925: mulTerm = Saturation(noise×detailMul, 1 − _MultiplyNoiseDesaturation)。
        // silver idx12 desat=1 → 完全去饱和 → mulTerm = luma 标量广播（B 通道不被 mask.b=0 卡死）。
        // Web shader 里 mulTerm 直接乘没 Saturation，导致 cyanPx 恒 0（mask.b=0）。
        const mulDesat = Number(uf.detailMulDesat) || 0;
        uniforms['uDetailMulDesat'] = new Uniform(mulDesat);
        // 与扰动/侵蚀同一张 _DetailNoise 槽：panning / ST / OF 共用真值。
        const dpn = uf.distortPan || [0, 0];
        uniforms['uDetailPan'] = new Uniform(new Vector2(dpn[0] || 0, dpn[1] || 0));
        const dst = uf.distortST || [1, 1];
        uniforms['uDetailST'] = new Uniform(new Vector2(dst[0] || 1, dst[1] || 1));
        const doff = uf.distortOff || [0, 0];
        uniforms['uDetailOff'] = new Uniform(new Vector2(doff[0] || 0, doff[1] || 0));
        uniforms['uDetailTime'] = new Uniform(0);
        // VertexOffset：同一套 DetailNoise UV 变换，取通道掩码 × 噪声 → 顶点偏移。
        // 默认 [1,0,0,0] 取 R 通道，非默认 143 材质（~15 preset）。
        // r82：Unity 的真实公式见 docs/uberfxsg.hlsl L737-779（VertexDescriptionFunction）：
        //   pick = ChannelPickerClamped(DetailNoise, _DetailVertexOffsetChannel)   // 逐分量乘掩码
        //   scale = IN.uv1.z                                                        // Custom2.z 流
        //   position += (scale * pick.rgb) * ObjectSpaceNormal
        // 对 billboard 四边面 normal=(0,0,1)，逐分量相乘后只剩 z 分量：
        //   位移 = scale × pick.z，沿法线（深度方向），不改变屏幕足迹。
        // 导出端没有 Custom2 流（unity-api 里只有 custom1）⇒ scale=0 ⇒ 位移恒 0；
        // 掩码只含 R（本预设）时 pick.z 也是 0，双重为 0。uVertexOffsetZ 留作后续接 Custom2.z。
        if (hasVertexOffset) {
            defines['UBERFX_VO'] = '';
            uniforms['uVertexOffsetCh'] = new Uniform(new ThreeVector4(
                voc![0] || 0, voc![1] || 0, voc![2] || 0, voc![3] || 0));
            uniforms['uVertexOffsetZ'] = new Uniform(Number(uf.vertexOffsetZ) || 0);
        }
    }
    // Unity HLSL L871-901 / L954-958：`_USERAMP` 三色带整段替换主体 RGB。
    // 三个色带常量在 Gamma 工程里先按 LinearToSRGB 转换（L806/L807/L897），
    // 转换在片元侧做（uGammaSpace 门控），这里只下发原值。
    if (uf.rampOn && Array.isArray(uf.rampLast) && Array.isArray(uf.rampMid) && Array.isArray(uf.rampWhite)) {
        defines['UBERFX_RAMP'] = '';
        const l = uf.rampLast;
        const md = uf.rampMid;
        const w = uf.rampWhite;
        uniforms['uRampLast'] = new Uniform(new ThreeVector3(Number(l[0]) || 0, Number(l[1]) || 0, Number(l[2]) || 0));
        uniforms['uRampMid'] = new Uniform(new ThreeVector3(Number(md[0]) || 0, Number(md[1]) || 0, Number(md[2]) || 0));
        uniforms['uRampWhite'] = new Uniform(new ThreeVector3(Number(w[0]) || 0, Number(w[1]) || 0, Number(w[2]) || 0));
        uniforms['uRampMidPos'] = new Uniform(Number(uf.rampMidPos) || 0);
        uniforms['uRampMidPos1'] = new Uniform(Number(uf.rampMidPos1) || 0);
        uniforms['uRampDesat'] = new Uniform(Number(uf.desat) || 0);
    }
    // 缺口 36：非 ramp 材质的 `_Desaturate`（HLSL L866-870）。
    // ramp 材质在上面 UBERFX_RAMP 分支内已自行 desat ⇒ 跳过；
    // 非 ramp 且 desat > 0 的材质：加 UBERFX_DESAT define，shader 在通道拾取后 desat 一次。
    if (!uf.rampOn && Number(uf.desat) > 0.001) {
        defines['UBERFX_DESAT'] = '';
        uniforms['uDesat'] = new Uniform(Number(uf.desat));
    }
}

export interface SoftParticleSettings {
    softParticles?: boolean;
    softNearFade?: number;
    softFarFade?: number;
}

/**
 * 软粒子（Unity `_USESOFTALPHA`）：相机深度 fade 只乘进 alpha。
 * 返回的 onBeforeRender 负责把相机 near/far 灌进 projParams（linearize_depth 需要）。
 * 深度纹理由引擎的 depth prepass 逐帧写入，这里只占位绑定。
 */
export function applySoftParticles(
    settings: SoftParticleSettings,
    defines: UberfxDefines,
    uniforms: UberfxUniforms
): ((renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) => void) | undefined {
    if (!settings.softParticles) return undefined;
    defines['SOFT_PARTICLES'] = '';

    const nearFade = settings.softNearFade ?? 0;
    const invFadeDistance = 1.0 / ((settings.softFarFade ?? 1) - (settings.softNearFade ?? 0));

    uniforms['softParams'] = new Uniform(new Vector2(nearFade, invFadeDistance));
    uniforms['depthTexture'] = new Uniform(null);
    const projParams = (uniforms['projParams'] = new Uniform(new ThreeVector4()));

    return (_renderer: WebGLRenderer, _scene: Scene, camera: PerspectiveCamera) => {
        projParams.value.set(camera.near, camera.far, 0, 0);
    };
}
