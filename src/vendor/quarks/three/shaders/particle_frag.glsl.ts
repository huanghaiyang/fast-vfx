export default /* glsl */ `

#include <common>
#include <color_pars_fragment>
#include <map_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
#include <alphatest_pars_fragment>

#include <tile_pars_fragment>
#include <soft_pars_fragment>

#ifdef UV_TILE
// 图集里每一格的局部坐标要用到分块数（顶点端已经声明过同名 uniform，片元要再声明一次）
uniform vec2 tileCount;
#endif

#include <uberfx_pars_fragment>

void main() {

    #include <clipping_planes_fragment>
    
    vec3 outgoingLight = vec3( 0.0 );
    vec4 diffuseColor = vColor;
    
    #include <logdepthbuf_fragment>
    
    #include <tile_fragment>
    #include <alphatest_fragment>

    outgoingLight = diffuseColor.rgb;
    
    #ifdef USE_COLOR_AS_ALPHA
    gl_FragColor = vec4( outgoingLight, diffuseColor.r );
    #else
    gl_FragColor = vec4( outgoingLight, diffuseColor.a );
    #endif
    
    #include <soft_fragment>
    // 加色口径：Unity 加色 = SrcAlpha×srcRGB + dst（src 5 / dst 1）。bridge 侧用
    // CustomBlending SrcAlpha/One，直通 alpha 贴图，α 只在混合时乘一次；PREMUL_ADDITIVE
    // 仅留给显式预乘路径，普通加色材质不会置位。注意 three AdditiveBlending 的 GL 因子
    // 随 material.premultipliedAlpha 切换（false=SrcAlpha/One，true=One/One），不要当成固定 One+One。
    #ifdef PREMUL_ADDITIVE
    gl_FragColor.rgb *= gl_FragColor.a;
    #endif
    #include <tonemapping_fragment>
}
`;
/*
    gl_FragColor = vec4(vUv.x, vUv.y, 1.0, 1.0);

    #ifdef USE_MAP
    vec4 texelColor = texture2D( map, vUv);
    diffuseColor *= texelColor;
    #endif

    outgoingLight = diffuseColor.rgb;

    gl_FragColor = vec4( outgoingLight, diffuseColor.a );
*/
