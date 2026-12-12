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

// r149：Billboard 的逐粒子 3D 初始旋转（四元数，相机基解释）。billboard 布局恒带这个属性，
// 布局外的层（拖尾等用别的 shader）不声明；uBBRot3D 是逐层的 gating（0 = 只吃 2D roll）。
attribute vec4 rotationQ;
uniform float uBBRot3D;

// r151：Unity Mesh 渲染模式的逐顶点真值。
//   meshColor = 网格顶点色（Unity 烘焙把环形/径向遮罩烘在 alpha 上；
//               RingOutward_Closer 的 alpha 是 0(外圈)→0.5→1→0.5(内圈)），
//               最终顶点色 = 网格色 × 粒子色，丢掉它整盘会被画成全亮；
//   meshUv2   = 第二套 UV（UberFXSG 在 _USEUVOFFSET 下把 IN.uv1.xy 加进主贴图 UV）。
#ifdef UBERFX_MESHCOLOR
    attribute vec4 meshColor;
#endif
#ifdef UBERFX_UV1OFFSET
    attribute vec2 meshUv2;
#endif

#ifdef BB_PIVOT
    // Unity 的 m_Pivot：0.5 是中心，0 是左下角。四边形按 pivot 相对粒子中心展开，
    // 这样火焰/烟柱可以把「底边」钉在发射点上，而不是以中心为锚点上下各溢出一半。
    uniform vec2 uPivot;
#endif

// r63 VertexOffset：DetailNoise × channel → billboard 顶点偏移。
// r82 修正：原实现是 alignedPosition += voAmt * size.xy（屏幕 XY 位移、幅度最高一个整片），
// 与 Unity 完全不是一回事 —— HLSL docs/uberfxsg.hlsl L737-779 的 VertexDescriptionFunction：
//   pick  = ChannelPickerClamped(DetailNoise, _DetailVertexOffsetChannel)  // 逐分量乘掩码
//   scale = IN.uv1.z                                                       // Custom2.z 流
//   position += (scale * pick.rgb) * ObjectSpaceNormal
// billboard 四边面 ObjectSpaceNormal=(0,0,1)，逐分量相乘后只剩 z：位移 = scale × pick.z，
// 沿法线（深度）推动，**不改变屏幕足迹**。导出端没有 Custom2 流 ⇒ scale=0 ⇒ 位移恒 0；
// 掩码只有 R 时 pick.z 也恒 0。旧实现的屏幕位移把 idx18 拉成 2.2× 的环状雾块（r82 A/B）。
#ifdef UBERFX_VO
    uniform sampler2D uDetailMap;
    uniform vec2 uDetailPan;
    uniform vec2 uDetailST;
    uniform vec2 uDetailOff;
    uniform float uDetailTime;
    uniform vec4 uVertexOffsetCh;
    uniform float uVertexOffsetZ;
#endif

void main() {
	
    vec2 alignedPosition = position.xy * size.xy;
#ifdef BB_PIVOT
    alignedPosition += (vec2(0.5) - uPivot) * size.xy;
#endif

#ifdef UBERFX_VO
    // 只算位移标量，具体加到哪一轴见下方 mvPosition 组装（沿法线 = 视空间 Z）。
    vec2 voUv = ( vUv + uDetailPan * uDetailTime ) * uDetailST + uDetailOff;
    vec4 voPick = texture2D( uDetailMap, voUv ) * uVertexOffsetCh;
    float voDepth = uVertexOffsetZ * voPick.z;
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
    // r149：billboard 四边面在视空间是 z=0 的平面。Unity 的 3D 初始旋转把整个面片转走，
    // 逐角点带上 z 位移，透视投影后自然得到梯形/消失带（idx2 定值 90°、idx10 随机三轴）。
    // 旋转轴取面片自身的相机对齐基，所以在视空间直接转，不再做世界→视的共轭。
    if ( uBBRot3D > 0.5 && dot( rotationQ, rotationQ ) > 1e-6 ) {
        // v' = v + 2·( w·(q×v) + q×(q×v) )，q 已归一化（w 分量与 xyz 同取一半角）
        vec3 qv = rotationQ.xyz;
        vec3 p = vec3( rotatedPosition, 0.0 );
        p = p + 2.0 * ( rotationQ.w * cross( qv, p ) + cross( qv, cross( qv, p ) ) );
        mvPosition.xyz += p;
    } else {
        mvPosition.xy += rotatedPosition;
    }
#endif

#ifdef UBERFX_VO
    // 沿 object normal（billboard 面片在视空间即 +Z）推动，等价 HLSL 的
    // position += (scale * pick.rgb) * ObjectSpaceNormal。深度位移，不改屏幕足迹。
    mvPosition.z += voDepth;
#endif

	vColor = color;
#ifdef UBERFX_MESHCOLOR
	// Unity 粒子顶点色 = 网格顶点色 × 粒子色（UberFXSG 的 color 顶点流即这个乘积）。
	vColor *= meshColor;
#endif

	gl_Position = projectionMatrix * mvPosition;

	#include <logdepthbuf_vertex>

	#include <clipping_planes_vertex>

	#include <tile_vertex>
	// r151：_USEUVOFFSET —— HLSL 主贴图 UV = uv0 + IN.uv1.xy (+ 扰动)。
	// Unity 的 IN.uv1 在 Mesh 模式下是粒子网格 TEXCOORD1（BakeMesh 的 uv2）。
#ifdef UBERFX_UV1OFFSET
	// r240：billboard 没有 UV2 流时 IN.uv1.xy 就是 Custom1.z/.w（逐粒子随机相位）；
	// mesh 模式由 meshUv2 提供第二套 UV，二者取和（没有对应数据的属性由 WebGL 给 0）。
	vUv += meshUv2 + vec2( vCustom1.z, vCustom1.w );
#endif
	#include <soft_vertex>
}
`;
/*
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 );
		if ( isPerspective ) computedSize *= - mvPosition.z;
	#endif
 */
