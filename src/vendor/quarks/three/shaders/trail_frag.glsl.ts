export default /* glsl */ `

#include <common>
#include <tile_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
#include <soft_pars_fragment>

// ---- Unity UberFXSG 通道真值（与面片层共用同一份 uniform 声明）----
#include <uberfx_pars_fragment>

uniform sampler2D alphaMap;
uniform float useAlphaMap;
uniform float visibility;
uniform float alphaTest;

varying vec4 vColor;

void main() {
    #include <clipping_planes_fragment>
    #include <logdepthbuf_fragment>

    vec4 diffuseColor = vColor;

    // tile_fragment 负责：主体贴图采样、通道掩码、_AlphaOverride 抠形、扰动、软阈值抠洞。
    // 没挂主体贴图但带通道真值时也要进来（Unity 里 _MainTex 空 = 白色）。
    #if defined( UBERFX ) || defined( USE_MAP )
    #include <tile_fragment>
    #endif

    // 老路径的独立 alpha 贴图（非 unityPreset 的简易材质），保留原语义。
    if ( useAlphaMap == 1. ) diffuseColor.a *= texture2D( alphaMap, vUv ).a;
    if ( diffuseColor.a < alphaTest ) discard;

    #ifdef USE_COLOR_AS_ALPHA
    gl_FragColor = vec4( diffuseColor.rgb, diffuseColor.r );
    #else
    gl_FragColor = vec4( diffuseColor.rgb, diffuseColor.a );
    #endif

    #include <soft_fragment>

    #include <fog_fragment>
    #include <tonemapping_fragment>
}`;
