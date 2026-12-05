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
    mvPosition.xyz += (position.x + 0.5) * longAxis * (size.y * lengthFactor);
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
    if (vlength < ZERO_SPEED_EPS) {
#ifdef ZERO_SPEED_QUAD
        // r79 / P2-8 实验分支（默认关闭，?zeroSpeedQuad=1 才注入）：
        // Unity 真值（holy idx4，cam46）此处是居中方形小斑；旧实现把 20.34 的长度堆成 edge-on
        // 斜楔 —— 实测 bbox 0.315×0.448、质心 (111,754) 出画。此分支改为边长 size.x 的居中 quad，
        // 待 quad 剪影探针量出 Unity 真实边长后再定默认值（见 ROADMAP §8.r79 下一步）。
        mvPosition.xy += position.xy * size.x;
#else
        applyUnityStretch(mvPosition, vec3(0.0, 0.0, -1.0), lengthFactor);
#endif
    } else {
        vec3 longAxisWorld = normalize(velocity.xyz);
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
    if (vlength < ZERO_SPEED_EPS) {
#ifdef ZERO_SPEED_QUAD
        // r79 / P2-8 实验分支（默认关闭，?zeroSpeedQuad=1 才注入）：
        // Unity 真值（holy idx4，cam46）此处是居中方形小斑；旧实现把 20.34 的长度堆成 edge-on
        // 斜楔 —— 实测 bbox 0.315×0.448、质心 (111,754) 出画。此分支改为边长 size.x 的居中 quad，
        // 待 quad 剪影探针量出 Unity 真实边长后再定默认值（见 ROADMAP §8.r79 下一步）。
        mvPosition.xy += position.xy * size.x;
#else
        applyUnityStretch(mvPosition, vec3(0.0, 0.0, -1.0), lengthFactor);
#endif
    } else {
        vec3 longAxisWorld = normalize(velocity.xyz);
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
