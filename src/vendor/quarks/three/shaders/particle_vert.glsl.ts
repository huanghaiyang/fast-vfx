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

#ifdef BB_PIVOT
    // Unity 的 m_Pivot：0.5 是中心，0 是左下角。四边形按 pivot 相对粒子中心展开，
    // 这样火焰/烟柱可以把「底边」钉在发射点上，而不是以中心为锚点上下各溢出一半。
    uniform vec2 uPivot;
#endif

// r63 VertexOffset：DetailNoise × channel → billboard quad 顶点在屏幕空间 XY 上的偏移量。
// 复用 UBERFX_DETAIL 设置的同一张 DetailNoise、同一套 UV 变换（DetailPan/ST/Off/Time）。
// 默认 [1,0,0,0]，143 材质非默认（~15 preset：waterdrill/necrorain 等）。
// HLSL L1050 左右：voAmt = dot(DetailNoise.rgba, _DetailVertexOffsetChannel) → quad 顶点偏移。
#ifdef UBERFX_VO
    uniform sampler2D uDetailMap;
    uniform vec2 uDetailPan;
    uniform vec2 uDetailST;
    uniform vec2 uDetailOff;
    uniform float uDetailTime;
    uniform vec4 uVertexOffsetCh;
#endif

void main() {
	
    vec2 alignedPosition = position.xy * size.xy;
#ifdef BB_PIVOT
    alignedPosition += (vec2(0.5) - uPivot) * size.xy;
#endif

#ifdef UBERFX_VO
    // VertexOffset：从 DetailNoise 采样通道掩码 × 噪声 → quad 顶点在屏幕空间 XY 上的偏移量。
    // Unity HLSL L1050 左右等价：
    //   voAmt = dot(DetailNoise.rgba, _DetailVertexOffsetChannel)
    //   worldPos += tangent × voAmt（切线方向；对 billboard ≈ 屏幕 XY）
    // offset 幅度按粒子 size 缩放：voAmt ∈ [0,1]，乘以 size.xy 让大粒子偏移更大。
    vec2 voUv = ( vUv + uDetailPan * uDetailTime ) * uDetailST + uDetailOff;
    float voAmt = dot( texture2D( uDetailMap, voUv ).rgba, uVertexOffsetCh );
    alignedPosition += voAmt * size.xy;
#endif
    
    vec2 rotatedPosition;
    rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
    rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
#ifdef HORIZONTAL
    vec4 mvPosition = modelMatrix * vec4( offset, 1.0 );
    mvPosition.x += rotatedPosition.x;
    mvPosition.z -= rotatedPosition.y;
    mvPosition = viewMatrix * mvPosition;
#elif defined(VERTICAL)
    vec4 mvPosition = modelMatrix * vec4( offset, 1.0 );
    mvPosition.y += rotatedPosition.y;
    mvPosition = viewMatrix * mvPosition;
    mvPosition.x += rotatedPosition.x;
#else
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    mvPosition.xy += rotatedPosition;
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
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 );
		if ( isPerspective ) computedSize *= - mvPosition.z;
	#endif
 */
