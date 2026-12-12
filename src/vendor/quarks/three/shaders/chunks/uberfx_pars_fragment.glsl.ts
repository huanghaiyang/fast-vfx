export default /* glsl */ `
// Unity UberFXSG 材质的全部 uniform 声明（面片层与拖尾层共用）。
// 装配侧见 uberfxMaterial.ts；两侧引用同一份声明，避免"define 开了但 uniform 没声明"的编译错误。
#ifdef UBERFX
uniform float uAlpha;
uniform float uClip;
uniform vec3 uFresnelColor;
uniform float uFresnelPower;
uniform float uFresnelScale;
// Unity IN.TimeParameters.x（播放时间）：由引擎逐帧灌入，panning 靠它推进。
uniform float uUberfxTime;
#endif
// 主体贴图 uv 变换（Unity GetTransformedUV）：( uv0 + 扰动偏移 + pan·t ) × _MainTex_ST + OF。
// ST/OF 非单位或 pan 非零时才编译进来（见 uberfxMaterial.ts r121）。
#ifdef UBERFX_MAINUV
uniform vec2 uMainST;
uniform vec2 uMainOff;
uniform vec2 uMainPan;
#endif
#ifdef UBERFX_CHANNEL
uniform vec4 uChannel;
uniform vec4 uAlphaCh;
#if defined( UBERFX_ALPHAOV ) || defined( UBERFX_ALPHAMAP )
uniform vec4 uAlphaOv;
#endif
#ifdef UBERFX_ALPHAMAP
uniform sampler2D uAlphaMap;
#endif
// r95 诊断：遮罩采样窗口绕格中心缩放（开关 aoZoom=<f>，默认不编译）。
#ifdef UBERFX_AOZOOM
uniform float uAoZoom;
#endif
#ifdef UBERFX_AOPAN
uniform vec2 uAlphaOvPan;
uniform float uAlphaOvTime;
#endif
// Unity _AlphaOverride 的 Tiling/Offset（材质贴图槽 ST）：HLSL 里 _AlphaOverride 走
// Texture2D 节点，uv = uv0 * ST + OF。只有 ST≠单位时才编译进来（本预设 idx07/19 = 1.2/0.8）。
#ifdef UBERFX_AOST
uniform vec2 uAlphaOvST;
uniform vec2 uAlphaOvOff;
#endif
// Unity 工程色彩空间开关：1 = Gamma（preset 隔离口径），0 = 普通编辑路径。
// 材质三色带（_LastColor/_MidColor/_WhiteColor）在 Gamma 下按 LinearToSRGB 口径转换；
// 本预设 _USERAMP 全 0，色带不参与采样，该标记目前只作口径门控，不改变直通算术。
uniform float uGammaSpace;
#endif
#ifdef UBERFX_RAMP
// Unity HLSL L871-901：_USERAMP 三色带（Last → Mid → White）。
// 两个中点与去饱和来自 .mat YAML（ramp-mid.json 侧表），色带常量在 Gamma 下先 LinearToSRGB。
uniform vec3 uRampLast;
uniform vec3 uRampMid;
uniform vec3 uRampWhite;
uniform float uRampMidPos;
uniform float uRampMidPos1;
uniform float uRampDesat;
// Unity 的 LinearToSRGB（lwrp/core 同式）：c <= 0.0031308 走线性段，否则走 1/2.4 幂段。
vec3 uberfxLin2srgb( vec3 c ) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055;
    return mix( lo, hi, step( vec3( 0.0031308 ), c ) );
}
#endif
#ifdef UBERFX_DESAT
// r61 缺口 36：非 ramp 材质的 _Desaturate（HLSL L866-870）。
// Unity 在主体贴图通道拾取后做一次 Saturate(color, 1 - _Desaturate)，
// 结果同时喂 ramp 权重（已在 UBERFX_RAMP 分支内自行 desat）和 detail 链基色。
// 这里给非 ramp 材质补同一行（ramp 材质跳过，避免重复 desat）。
uniform float uDesat;
#endif
#ifdef UBERFX_DISTORT
// Unity UberFXSG 的 _DetailNoise：一张噪声图，按 _DistortionIntensity 去扰动主体贴图的 UV。
// 之前这条链路完全没接，所以火焰永远是一团平滑的云，出不来那种细碎的火焰舌。
uniform sampler2D uDistortMap;
uniform float uDistortIntensity;
uniform vec4 uDistortMask;
uniform vec2 uDistortPan;
uniform vec2 uDistortST;
uniform vec2 uDistortOff;
uniform float uDistortTime;
#endif
#ifdef UBERFX_DISSOLVE
// Unity 的 _DetailDisolveChannel + _Disolve_Fade_Range：
// 用同一张噪声按范围做软阈值，把 alpha 挖出孔洞 —— 火焰的硬边/舌头就是这一步出的。
uniform sampler2D uDisolveMap;
uniform vec4 uDisolveCh;
uniform vec2 uDisolveRange;
uniform vec2 uDisolvePan;
uniform vec2 uDisolveST;
uniform vec2 uDisolveOff;
uniform float uDisolveTime;
// r84 诊断：负数 = 用 Custom1.y（产品路径），>=0 强制覆盖（只做反推，不进产品）。
uniform float uErosionW;
#endif
#ifdef DEBUG_CONST
// r85 标定：常数色输出，量「着色器写出 → PNG 读回」的变换。
uniform float uDbgConst;
#endif
#ifdef DEBUG_AO_CELL
uniform float uDbgAoCell;
#endif
#ifdef UBERFX_ALPHA_GATE
// r87：真单片隔离阈值（比 vColor.a，闸门在 tile_fragment 最前面）。
uniform float uAlphaGate;
uniform float uAlphaGateHi;
#endif
#ifdef UBERFX_DEBUG_STAGE
// r88：颜色链分阶段探针。
uniform float uDbgStage;
#endif
#ifdef UBERFX_ALPHA_POW
// r87：粒子 alpha 形状探针。
uniform float uAlphaPow;
#endif
#ifdef UBERFX_DETAIL
// Unity HLSL L914-953：_DetailMultiplyChannel / _DetailAdditiveChannel 作用于主体 RGB。
// 采样与扰动/侵蚀共用同一张 _DetailNoise，UV = (uv0 + pan·t) × ST + OF。
// L925: mulTerm = Saturation(noise × detailMul, 1 − _MultiplyNoiseDesaturation)
//   Saturation(c, t) = mix(lum(c), c, t)  lum 权重 0.2126729/0.7151522/0.0721750
// desat=0 → 恒等（直接乘）；desat=1 → luma 标量广播（B 通道不被 mask.b=0 卡死）
uniform sampler2D uDetailMap;
uniform vec4 uDetailMul;
uniform vec4 uDetailAdd;
uniform float uDetailMulDesat;
uniform vec2 uDetailPan;
uniform vec2 uDetailST;
uniform vec2 uDetailOff;
uniform float uDetailTime;
#endif

// r100f：?dbgTexA=1 的开关。这里刻意用「常声明的 uniform」而不是 define ——
// 实测 ?dbgTexA=1 的 define 确实写进了 material.defines（qa-mat 复核 9 个材质），
// 但程序没有被重编译，块不执行（缺口 47）；改成运行时 uniform 就绕开这条装配路径。
uniform float uDbgTexA;
// r276 纯诊断：?dbgTexRgb=1 直接输出主贴图采到的 RGB（不过通道/细节/粒子色/融合链），
// 用来把「quad 内贴图铺开度」与「成品包络」分开量；默认 0 ⇒ 行为不变。
uniform float uDbgTexRgb;
uniform float uNoColorMask;
uniform float uMaskNoColor;

// r101：主贴图 uv 单轴绕中心缩放（0 = 关闭）。只在 SpriteBatch 的 Stretch 分支装配，
// 其它路径缺失该 uniform ⇒ GL 取 0 ⇒ 行为与改动前逐位一致（刻意选的极性）。
uniform float uUvScaleU;
uniform float uUvScaleV;

// r103：主贴图 uv 整体平移（0 = 关闭）。依据 r102 的 UvProbe 顶点实测：
// Unity 的 uv0.x = 我方 uv.x + 0.523（斜率 1.000），uv0.y 两侧逐位一致 ⇒ 只差一个平移。
uniform float uUvOffsetU;
uniform float uUvOffsetV;`;
