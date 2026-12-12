export default /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

#include <tile_pars_vertex>
#include <soft_pars_vertex>

attribute vec3 offset;
attribute float rotation;
attribute vec3 size;
attribute vec4 velocity;

uniform float speedFactor;

#ifdef ZERO_SPEED_STRETCH
// r56 / P2-2 本体：完整 Unity StretchedBillBoard 语义。
//
// Unity Shuriken StretchedBillBoard 公式（r55 QuadProbe 取证）：
//   长度 = startSize.y * lengthScale  （与速度大小无关）
//   宽度 = startSize.x
//   方向 = normalize(velocity)  速度非零时沿运动方向
//   方向 = 本地 -Z  速度为零时（默认长轴）
//
// r43~r55 的 ZERO_SPEED_EPS=5e-3 是因为 BaseSpriteBatch 兜底 speedFactor=0.001
// 把真实速度压了千倍，才导致「看起来全是零速」。r56 把 speedFactor 改回 1（见
// quarksBridge.ts:1200），velocity.xyz 恢复真实值，故 EPS 改为 1e-4，判定真零速。
//
// 旧 vendor 公式（非 ZERO_SPEED_STRETCH 分支）错误：
//   viewVelocity * (1.0 + lengthFactor/vlength) * avgSize
// 把速度大小混入长度项 —— 速度越大拉伸越短、速度越小拉伸越长，与 Unity 完全反。
//
// 回退：?legacyStretchSemantics=1 时 ZERO_SPEED_STRETCH define 不注入（SpriteBatch.ts），
// 预处理裁掉下面整段，shader 退化为 r55 及之前的 vendor 原版，A/B 逐像素吻合。
#define ZERO_SPEED_EPS 1e-4

// r79 / P2-8 本体：Unity 的 StretchedBillBoard 长轴只认「发射初速（startSpeed）」，
// **不认 Velocity over Lifetime 叠加出来的速度**。实证（holy idx4，cam46）：
//   Unity QuadProbe vel=(0,0,0)、quad 长轴恰好世界 -Z、长 20.342（= sizeY×lengthScale）、
//   四角 z 全部在为粒子后方；我方 velocityOL（z: constant 0 / max 0.11）把速度抬到 0.011，
//   越过 EPS 后长轴翻成 +Z（朝相机）、20.34 长度顶到近裁面 → bbox 0.315×0.448、质心出画。
//   把渲染判速钉在 startSpeed 上（本层全 0）后，同机位同刻七项指标落到 Unity 区间：
//   cover 0.0147（U 0.0117–0.0145）/ bbox 0.131×0.146（U 0.115×0.136）/ peak 0.3490（U 0.3490）。
// uStretchZeroSpeed 由 SpriteBatch 按系统 startSpeed 装配（1 = 渲染侧按零速处理），
// ?legacyStretchVelocity=1 时为 0，回到 r78 之前「吃积分速度」的行为。
uniform float uStretchZeroSpeed;
// r100d / 缺口 43 实测：Unity 的拉伸 quad 并不以粒子为起点。QuadProbe [QUADW]（世界坐标）
// 给出 holy idx4 的四角相对粒子偏移 z ∈ [−13.49, −33.83]，而我方是 [0, −20.34] —— 两者长度
// 相同（20.342），只差一个沿长轴的 **−13.49 = 20.34 × 0.663** 锚点偏移。
// 这里把该偏移做成可调 uniform（默认 0 = 当前行为，只有 URL 带 stretchAnchor 参数时才非零），
// 用于单变量验证「锚点」是否是 Unity 与我们的唯一几何差，不做默认改动。
uniform float uStretchAnchor;
// r114：长轴符号（1 = +velocity，-1 = -velocity）。Unity 把拉伸 quad 画在粒子身后，
// 但只有「startSpeed=0 + velocityOL 提供速度」这类层能确证（arpg_arcane_aura idx5/6），
// 逐层下发，参与并批签名比较。
uniform float uStretchAxisSign;

// Unity 方向（非零速）或本地 -Z 方向（零速）统一入口：
//   - longAxis: 拉伸方向（屏幕空间视图方向）
//   - 长度 = size.y * lengthFactor（lengthScale 带符号，负值镜像方向）
//   - 短轴 = 垂直于视线 × longAxis（面向相机），宽度 = size.x
void applyUnityStretch(inout vec4 mvPosition, vec3 longAxisWorld, float lengthFactor) {
    vec3 longAxis = normalize(normalMatrix * longAxisWorld);
    vec3 viewDir = normalize(-mvPosition.xyz);
    vec3 shortDir = cross(viewDir, longAxis);
    if (dot(shortDir, shortDir) < 1e-8) {
        vec3 helper = abs(longAxis.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        shortDir = cross(helper, longAxis);
    }
    shortDir = normalize(shortDir);
    mvPosition.xyz += position.y * shortDir * size.x;
    mvPosition.xyz += (position.x + 0.5 + uStretchAnchor) * longAxis * (size.y * lengthFactor);
}
#endif

void main() {
    float lengthFactor = velocity.w;
    float avgSize = (size.x + size.y) * 0.5;
#ifdef USE_SKEW
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    vec3 viewVelocity = normalMatrix * velocity.xyz;

    vec3 scaledPos = vec3(position.xy * size.xy, position.z);
    float vlength = length(viewVelocity);
#ifdef ZERO_SPEED_STRETCH
    // r56 Unity 语义：速度只定方向，长度 = size * lengthScale
    if (uStretchZeroSpeed > 0.5 || vlength < ZERO_SPEED_EPS) {
        // r114：零速分支只负责「长度不随速度缩放」，方向仍取速度反向（见下方注释）。
        vec3 zeroAxis = vlength < ZERO_SPEED_EPS
            ? vec3(0.0, 0.0, -1.0)
            : normalize(velocity.xyz) * uStretchAxisSign;
        applyUnityStretch(mvPosition, zeroAxis, lengthFactor);
    } else {
        // r114：Unity 的拉伸方向 = 粒子**当前速度的反向**（quad 画在粒子身后）。
        // arpg_arcane_aura idx5/6 的 -vfxQuadDump 真值：粒子速度 (0,-0.011,0)，
        // quad 是 1.434×2.586 的竖直条，底边贴粒子、向上长 ⇒ 长轴 +Y = -velocity。
        // 取反而非同向的理由：holy idx4 速度 +Z、真值长轴 -Z；两者同时成立只能取反。
        vec3 longAxisWorld = normalize(velocity.xyz) * uStretchAxisSign;
        applyUnityStretch(mvPosition, longAxisWorld, lengthFactor);
    }
#else
    vec3 projVelocity =  dot(scaledPos, viewVelocity) * viewVelocity / vlength;
    mvPosition.xyz += scaledPos + projVelocity * (speedFactor / avgSize + lengthFactor / vlength);
#endif
#else
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    vec3 viewVelocity = normalMatrix * velocity.xyz;
    float vlength = length(viewVelocity); 
#ifdef ZERO_SPEED_STRETCH
    // r56 Unity 语义：速度只定方向，长度 = size * lengthScale
    if (uStretchZeroSpeed > 0.5 || vlength < ZERO_SPEED_EPS) {
        applyUnityStretch(mvPosition, vec3(0.0, 0.0, -1.0), lengthFactor);
    } else {
        // r114：Unity 的拉伸方向 = 粒子**当前速度的反向**（quad 画在粒子身后）。
        // arpg_arcane_aura idx5/6 的 -vfxQuadDump 真值：粒子速度 (0,-0.011,0)，
        // quad 是 1.434×2.586 的竖直条，底边贴粒子、向上长 ⇒ 长轴 +Y = -velocity。
        // 取反而非同向的理由：holy idx4 速度 +Z、真值长轴 -Z；两者同时成立只能取反。
        vec3 longAxisWorld = normalize(velocity.xyz) * uStretchAxisSign;
        applyUnityStretch(mvPosition, longAxisWorld, lengthFactor);
    }
#else
    mvPosition.xyz += position.y * normalize(cross(mvPosition.xyz, viewVelocity)) * avgSize; // switch the cross to  match unity implementation
    mvPosition.xyz -= (position.x + 0.5) * viewVelocity * (1.0 + lengthFactor / vlength) * avgSize; // minus position.x to match unity implementation
#endif
#endif
	vColor = color;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <tile_vertex>
	// r242 诊断（默认关）：?stretchFlipUv=1 把 vUv 换轴，重做 r241 的 A/B（相位已改成确定性）。
	#ifdef UBERFX_FLIPUV
		vUv = vUv.yx;
	#endif
	// 实测 idx6 solo：不换轴 0.02089 / 118×269；换轴 0.02605 / 204×247，再跑一次 0.02254 / 219×158，
	// 而 Unity 是 0.03366 / 187×263 ⇒ 换轴把内容从「窄高」变成「宽扁」，方向不对，已回退（见 ROADMAP §8.r241）。
	// r240 → r263：Unity HLSL L860-880 —— _USEUVOFFSET 时主贴图 UV = uv0 + IN.uv1.xy。
	// r240 曾在这里直接把 vCustom1.zw 加到 vUv，但 vUv 同时被 _DetailNoise（L822-830 用纯 IN.uv0）
	// 和 _AlphaOverride（L1039 用纯 IN.uv0）复用 ⇒ 偏移被泄漏到遮罩与噪声上，5 片粒子的 alpha
	// 各按自己的相位错开，叠加后核心被摊薄（idx6 实测比 Unity 暗 2.25×、宽 62% vs 81%）。
	// r263 起偏移只在片元的「主贴图采样」处加（tile_fragment 的 UBERFX_UV1OFFSET 分支），
	// 顶点端保持纯 uv0。
	#include <soft_vertex>
}
`;
/*

    vec3 instancePos = vec3(position.xy * size, position.z);
    instancePos += dot(instancePos, viewVelocity) * viewVelocity * speedFactor;
    mvPosition.xyz += instancePos;

	vColor = color; //vec4(1, 1, 1, 1); //color; //length(viewVelocity) * 0.1

	#ifndef USE_SIZEATTENUATION
		bool isPerspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 );
		if ( isPerspective ) computedSize *= - mvPosition.z;
	#endif
 */
