export default /* glsl */ `
// 缺口 23：图集裁切改由「逐帧上传的 tileCount uniform」驱动，不再依赖 UV_TILE define
// 是否真正进入编译后的 program。r42 的现象（CPU 侧 define / tileCount / uvTile 三者齐备
// 却仍采到整张图集）正是 #ifdef UV_TILE 门控失效时 makeTileTransform 静默返回单位阵：
// define 走 WebGLProgram 编译 / 缓存路径，运行时探针只能读到 material.defines 这个 JS 对象，
// 读不到真正编进 program 的 define 集合；一旦该分支没生效，整条裁切链没有任何兜底地退化
// 成 vUv = uv，主体 texture2D(map, vUv) 就采到整张图集，且不报任何错。
// 现在 attribute / uniform 恒声明，是否裁切只看 uniform 值：
//   tileCount 至少一维 >1        → 按 1/cols、1/rows 缩到单格（启用 TAS 的图集层，
//                                  含 1×4 / 4×1 单轴序列帧，不能误判成不裁切）；
//   tileCount 两维都 <=1 或未装配(0) → 单位阵（非图集层 / Trail / legacy 开关），逐像素不变。
// uvTile 无条件声明与下面 custom1 的处理同理：未绑定的 attribute 由 WebGL 默认给 0。
attribute float uvTile;
uniform vec2 tileCount;

mat3 makeTileTransform(float tileIndex) {
    #ifdef LEGACY_TILE_ATLAS
    // A/B 回退：?legacyTileAtlas=1 命中时直接返回单位阵，复刻 r42 旧
    // 「#ifdef UV_TILE ... #else identity」的未裁切结果（整张图集）。
    // 与 SpriteBatch 侧钳到 (1,1) 的 tileCount 形成双保险：define 与 uniform
    // 任一路生效都退回旧行为，避免重编译/缓存异常导致 A/B 不生效。
    return mat3(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0);
    #else
    vec2 tc = max(tileCount, vec2(1.0));   // 防除零：未装配 tileCount 的批次其值为 0
    if (tc.x <= 1.0 && tc.y <= 1.0) {
        return mat3(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0);
    }
    float col = mod(tileIndex, tc.x);
    float row = (tc.y - floor(tileIndex / tc.x) - 1.0);
    return mat3(
        1.0 / tc.x, 0.0, 0.0,
        0.0, 1.0 / tc.y, 0.0,
        col / tc.x, row / tc.y, 1.0);
    #endif
}

#if defined( USE_UV ) || defined( USE_ANISOTROPY )

\tvarying vec2 vUv;
#ifdef TILE_BLEND
    varying vec2 vUvNext;
    varying float vUvBlend;
#endif

#endif

// 未变换的原始 UV0：_AlphaOverride 按 Unity HLSL L1039/L1048 直接用 IN.uv0 采样，
// 不经过 _MainTex 的 tiling/pan/翻转（见 color-chain.md §1.3）。
varying vec2 vRawUv;

// Unity Custom1 自定义顶点流（UberFXSG 里它就是 IN.uv0.zw，因为这些渲染器没有 UV2 流）：
// x → 颜色链 ×(x+1)（HLSL L967-970）；y → erosion 阈值 remap(y-1)（HLSL L1003-1019）。
attribute vec2 custom1;
varying vec2 vCustom1;
#ifdef USE_MAP

\tuniform mat3 mapTransform;
\tvarying vec2 vMapUv;
#ifdef TILE_BLEND
    varying vec2 vMapUvNext;
#endif

#endif
#ifdef USE_ALPHAMAP

\tuniform mat3 alphaMapTransform;
\tvarying vec2 vAlphaMapUv;

#endif
#ifdef USE_LIGHTMAP

\tuniform mat3 lightMapTransform;
\tvarying vec2 vLightMapUv;

#endif
#ifdef USE_AOMAP

\tuniform mat3 aoMapTransform;
\tvarying vec2 vAoMapUv;

#endif
#ifdef USE_BUMPMAP

\tuniform mat3 bumpMapTransform;
\tvarying vec2 vBumpMapUv;

#endif
#ifdef USE_NORMALMAP

\tuniform mat3 normalMapTransform;
\tvarying vec2 vNormalMapUv;

#endif
#ifdef USE_DISPLACEMENTMAP

\tuniform mat3 displacementMapTransform;
\tvarying vec2 vDisplacementMapUv;

#endif
#ifdef USE_EMISSIVEMAP

\tuniform mat3 emissiveMapTransform;
\tvarying vec2 vEmissiveMapUv;

#endif
#ifdef USE_METALNESSMAP

\tuniform mat3 metalnessMapTransform;
\tvarying vec2 vMetalnessMapUv;

#endif
#ifdef USE_ROUGHNESSMAP

\tuniform mat3 roughnessMapTransform;
\tvarying vec2 vRoughnessMapUv;

#endif
#ifdef USE_ANISOTROPYMAP

\tuniform mat3 anisotropyMapTransform;
\tvarying vec2 vAnisotropyMapUv;

#endif
#ifdef USE_CLEARCOATMAP

\tuniform mat3 clearcoatMapTransform;
\tvarying vec2 vClearcoatMapUv;

#endif
#ifdef USE_CLEARCOAT_NORMALMAP

\tuniform mat3 clearcoatNormalMapTransform;
\tvarying vec2 vClearcoatNormalMapUv;

#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP

\tuniform mat3 clearcoatRoughnessMapTransform;
\tvarying vec2 vClearcoatRoughnessMapUv;

#endif
#ifdef USE_SHEEN_COLORMAP

\tuniform mat3 sheenColorMapTransform;
\tvarying vec2 vSheenColorMapUv;

#endif
#ifdef USE_SHEEN_ROUGHNESSMAP

\tuniform mat3 sheenRoughnessMapTransform;
\tvarying vec2 vSheenRoughnessMapUv;

#endif
#ifdef USE_IRIDESCENCEMAP

\tuniform mat3 iridescenceMapTransform;
\tvarying vec2 vIridescenceMapUv;

#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP

\tuniform mat3 iridescenceThicknessMapTransform;
\tvarying vec2 vIridescenceThicknessMapUv;

#endif
#ifdef USE_SPECULARMAP

\tuniform mat3 specularMapTransform;
\tvarying vec2 vSpecularMapUv;

#endif
#ifdef USE_SPECULAR_COLORMAP

\tuniform mat3 specularColorMapTransform;
\tvarying vec2 vSpecularColorMapUv;

#endif
#ifdef USE_SPECULAR_INTENSITYMAP

\tuniform mat3 specularIntensityMapTransform;
\tvarying vec2 vSpecularIntensityMapUv;

#endif
#ifdef USE_TRANSMISSIONMAP

\tuniform mat3 transmissionMapTransform;
\tvarying vec2 vTransmissionMapUv;

#endif
#ifdef USE_THICKNESSMAP

\tuniform mat3 thicknessMapTransform;
\tvarying vec2 vThicknessMapUv;

#endif
`