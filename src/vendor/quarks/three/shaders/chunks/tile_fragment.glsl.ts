export default /* glsl */ `
    // r87：真单片隔离。此处的 diffuseColor.a 仍是 vColor.a（逐粒子的 Color Over Lifetime alpha），
    // idx18 t=0.8 的 20 片 alpha 单调铺开在 0.159~0.615，所以 alphaGate=0.61 能只留下
    // alpha 最大的那一片 —— 这是 r85 的 maxParts / --inst 都做不到的（前者按系统内 index
    // 清零、后者挡不住同一 batch 的多次 draw）。
    #ifdef UBERFX_ALPHA_GATE
        if ( diffuseColor.a < uAlphaGate ) discard;
        // r88：闸门加窗。一个 batch 可能聚合多个系统（已知坑 ⑦），若别的系统的 alpha
        // 恰好也 >= lo，单片里就会混进它的白粒子 ⇒ 单窗口不够，必须 lo <= a <= hi。
        if ( diffuseColor.a > uAlphaGateHi ) discard;
    #endif
    // r87：?alphaPow=<p> —— 只改粒子 alpha 的分布形状（不改遮罩、不改色相），
    // 用来判断「白核 + 蓝尾」的落差是不是逐粒子 alpha 曲线太线性造成的。
    #ifdef UBERFX_ALPHA_POW
        diffuseColor.a = pow( max( diffuseColor.a, 0.0 ), uAlphaPow );
    #endif
    // r88：分阶段颜色探针。把颜色链每一级的实际值直接画出来（而不是靠成片反推）：
    // 0=vColor 1=×chRGB 2=×(Custom1.x+1) 3=texelColor 4=chRGB 5=chA 6=vCustom1.x/10。
    #ifdef UBERFX_DEBUG_STAGE
        vec3 stDbg0 = diffuseColor.rgb;
    #endif
    // 主体贴图：Unity 材质里 _MainTex 为空时等价于白色（不是黑色），
    // 所以这里先给白色，只有真的挂了贴图才采样。
    vec4 texelColor = vec4( 1.0 );
    #ifdef USE_MAP
        vec2 mapUv = vUv;
        // r263：_USEUVOFFSET 的 uv1 偏移只作用于**主体贴图**（Unity HLSL L844-850）。
        // _DetailNoise（L822-830）与 _AlphaOverride（L1039）都用纯 IN.uv0，所以这个偏移
        // 不能再加在顶点端的 vUv 上，否则逐粒子相位会把 alpha 遮罩错开、叠加后整体变暗。
        #ifdef UBERFX_UV1OFFSET
            mapUv += vCustom1.zw;
        #endif
        #ifdef UBERFX_DISTORT
            // _DetailNoise 扰动 UV（HLSL L821–850）：
            // 噪声 UV 先经 _DetailNoise_ST 平铺/偏移，再加 _DetailNoisePanning×时间；
            // picked = DetailNoise.rgb · _DetailDistortionChannel；offset = picked.xy × _DistortionIntensity；
            // mainUV = uv0 + offset（本预设 uv1 无真值，_USEUVOFFSET 的 uv1.rg 叠加不加）。
            vec2 nUv = mapUv * uDistortST + uDistortOff + uDistortPan * uDistortTime;
            vec4 nz = texture2D( uDistortMap, nUv );
            vec3 picked3 = nz.rgb * uDistortMask.rgb;
            vec2 off = picked3.xy * uDistortIntensity;
            mapUv = mapUv + off;
        #endif
        // _MainTex 空时 Unity 把 _AlphaOverride 当主体（前端 texelAlpha 路径）：
        // 这时 AO 的滚动要作用在主贴图 uv 上；有独立 ALPHAMAP 时走下方 aoUv 分支，避免重复叠加。
        #if defined( UBERFX_AOPAN ) && !defined( UBERFX_ALPHAMAP )
            // _MainTex 为空时 _AlphaOverride 顶替主体：Unity HLSL L1039 同样用 IN.uv0
            // （已含 TAS 单格裁切）+ 自己的 panning，不是未裁切的原始 uv。
            mapUv = vUv + uAlphaOvPan * uAlphaOvTime;
        #endif
        // r121：主体贴图 uv 的 ST/OF 与 panning（Unity docs/uberfxsg.hlsl L849-857）
        //   Add   = uv0 + 扰动偏移（_USEUVOFFSET 时再加 uv1.rg）
        //   TAS   = TilingAndOffset( Add, (1,1), _MainTexturePanning × IN.TimeParameters.x )
        //   采样  = GetTransformedUV( TAS ) = TAS × _MainTex_ST + OF
        // 也就是 mapUv 此刻已含 uv0+扰动偏移，这里补上 pan·t 与 ST/OF。
        #ifdef UBERFX_MAINUV
            mapUv = ( mapUv + uMainPan * uUberfxTime ) * uMainST + uMainOff;
        #endif
        // r101 单变量：主贴图 uv 沿单轴做「绕中心缩放」（0 = 关闭，缺省即关闭）。
        // 依据 r100i：两侧 uv 域同为 0..1（Unity [UV0] 四角 = (0,1)/(0,0)/(1,0)/(1,1)），
        // 但沿长轴 Unity 的 alpha 占用 0.364、我方 0.537 ⇒ 差异不在 uv 域，在沿长轴的采样尺度。
        // 该开关只用于把「尺度差」量化成单参数，结论落定前不进产品路径。
        if ( uUvScaleU > 0.0 ) {
            mapUv.x = 0.5 + ( mapUv.x - 0.5 ) * uUvScaleU;
        }
        if ( uUvScaleV > 0.0 ) {
            mapUv.y = 0.5 + ( mapUv.y - 0.5 ) * uUvScaleV;
        }
        // r103 单变量：主贴图 uv 整体平移（0 = 关闭，缺省即关闭）。
        // 依据 r102 顶点实测（UvProbe ch2/ch3）：Unity uv0.x = 我方 uv.x + 0.523，斜率 1.000；
        // uv0.y 两侧斜率为 1.000、截距 0 ⇒ 差异是纯平移，不是采样尺度。
        // 平移后按 fract 折回，避免采样越界被 clamp 成拉丝。
        if ( uUvOffsetU != 0.0 || uUvOffsetV != 0.0 ) {
            mapUv = fract( mapUv + vec2( uUvOffsetU, uUvOffsetV ) );
        }
        texelColor = texture2D( map, mapUv );
        #ifdef TILE_BLEND
            texelColor = mix( texelColor, texture2D( map, vUvNext ), vUvBlend );
        #endif
    #endif

    #ifdef UBERFX_CHANNEL
        // ---- Unity UberFXSG 通道真值（docs/uberfxsg.hlsl）----
        // RGB：_MainTextureChannel 走 ChannelPicker（HLSL L536），逐分量乘遮罩，不做求和/点乘：
        //   out.rgb = texel.rgb * mask.rgb（mask.a 不参与 RGB）。
        // Alpha：_MainAlphaChannel 走 ChannelPickerAdd（HLSL L702），saturate(dot(texel.rgba, mask))，
        // 标量广播。_AlphaOverrideChannel 同公式，作用在 _AlphaOverride 贴图上。
        // 旧补丁（uAlphaGamma 幂次、uChannelRgbMix 混合、uChannelPick 标量挑选、uChannelGain、
        // uAlphaFromTexel 特例）已移除；兼容字段在 uniform 层默认直通，不再参与算术。
        vec3 chRGB = texelColor.rgb * uChannel.rgb;
        float chA = saturate( dot( texelColor.rgba, uAlphaCh ) );
        #ifdef UBERFX_DESAT
            // r61 缺口 36：非 ramp 材质的 _Desaturate（HLSL L866-870）。
            // Saturation(c, t) = mix(lum(c), c, t)，t = 1 - _Desaturate。
            // desat=0 时退化恒等，desat=1 时完全灰度化。
            float chLum = dot( chRGB, vec3( 0.2126729, 0.7151522, 0.0721750 ) );
            chRGB = mix( vec3( chLum ), chRGB, 1.0 - uDesat );
        #endif
        #ifdef UBERFX_RAMP
            // ---- Unity _USERAMP 三色带（HLSL L866-901 / L954-958）----
            // S  = Saturation(主体 RGB, 1 - _Desaturate)（L866-870）
            // t1 = clamp(S - mp, 0, 1) / (1 - mp)                → Lerp(Mid, White, t1)（L871-883, L897-899）
            // t0 = S · (t1 - mp1) / (1 - mp)                     → Lerp(Last, Mid, t0)（L884-896）
            // C  = Lerp(A, B, S)（S 逐通道作为 t，L900-901）
            // C 整段替换主体 RGB；detail 链在 Unity 里被这段 #if 丢弃，不参与。
            // 工程 Gamma 时色带常量先 LinearToSRGB（L806/807/897）。
            vec3 rLast = uRampLast;
            vec3 rMid = uRampMid;
            vec3 rWhite = uRampWhite;
            if ( uGammaSpace > 0.5 ) {
                rLast = uberfxLin2srgb( rLast );
                rMid = uberfxLin2srgb( rMid );
                rWhite = uberfxLin2srgb( rWhite );
            }
            float rampLum = dot( chRGB, vec3( 0.2126729, 0.7151522, 0.0721750 ) );
            vec3 rampS = mix( vec3( rampLum ), chRGB, 1.0 - uRampDesat );
            float rampSpan = max( 1.0 - uRampMidPos, 1e-5 );
            vec3 rampT1 = clamp( rampS - uRampMidPos, 0.0, 1.0 ) / rampSpan;
            vec3 rampT0 = rampS * ( rampT1 - uRampMidPos1 ) / rampSpan;
            // 端点顺序核对 HLSL 原文 L896：Unity_Lerp_float3(_Property_4528.xyz<LastColor>, _Property_bfa9.xyz<MidColor>, t0)
            // → A 是 Lerp(Last, Mid, t0)，所以这里是 mix(Last, Mid, t0)，不要翻。
            // t0 可能为负（mp1>t1 时），Unity 的 Remap 是线性重映射不夹输出，Lerp 也外插，此处同样不夹。
            vec3 rampA = mix( rLast, rMid, rampT0 );
            vec3 rampB = mix( rMid, rWhite, rampT1 );
            chRGB = mix( rampA, rampB, rampS );
        #endif
        #ifdef UBERFX_DETAIL
            // Unity HLSL L914-953：细节乘/加链（_DetailMultiplyChannel / _DetailAdditiveChannel）。
            // 采样与扰动/侵蚀共用同一张 _DetailNoise，UV = (uv0 + pan·t) × ST + OF（L825-830）。
            // L925 mulTerm = Saturation(noise×mask, 1 − _MultiplyNoiseDesaturation)
            //   Saturation(c, t) = mix(lum(c), c, t)  lum 权重 0.2126729/0.7151522/0.0721750
            //   desat=0 → t=1 恒等（直接乘）；desat=1 → t=0 完全去饱和（luma 标量广播）
            // silver idx12 desat=1.0 / mask.b=0 → Unity mulTerm=luma 广播（B 通道不死）
            //   Web 旧版漏了 Saturation，直接乘 → mask.b=0 把 B 通道卡死 → cyanPx 恒 0
            vec2 detUv = ( vUv + uDetailPan * uDetailTime ) * uDetailST + uDetailOff;
            vec4 detSample = texture2D( uDetailMap, detUv );
            vec3 detMul = uDetailMul.rgb * detSample.rgb;
            vec3 detMulTerm;
            if ( uDetailMul.r + uDetailMul.g + uDetailMul.b + uDetailMul.a > 0.0 ) {
                float detMulLum = dot( detMul, vec3( 0.2126729, 0.7151522, 0.0721750 ) );
                detMulTerm = mix( vec3( detMulLum ), detMul, 1.0 - uDetailMulDesat );
            } else {
                detMulTerm = vec3( 1.0 );
            }
            vec3 detAddRaw = uDetailAdd.rgb * detSample.rgb;
            vec3 detAddTerm = vec3( dot( detAddRaw, vec3( 0.2126729, 0.7151522, 0.0721750 ) ) );
            chRGB = chRGB * detMulTerm + detAddTerm;
        #endif
        #ifdef UBERFX_ALPHAMAP
            // _AlphaOverride：Unity HLSL L809/L822/L1039 里 _MainTex / _DetailNoise /
            // _AlphaOverride 全部共用同一个 IN.uv0 —— Shuriken 的 TAS 已把它裁到图集单格。
            // 顶点端 vUv = tileTransform·uv 正是这个「裁切后 uv0」；vRawUv 是未裁切的整图
            // 0..1。r44 之前用它采样会把整张 5×5 alpha 图集一次采进来，形成规则点阵并拖到
            // 粒子寿命末尾（rock_pulsing_wall t=4.4 Unity 已空帧、我方仍有点阵残留）。
            // ChannelPickerAdd 取掩码通道后乘进主体 alpha；_AlphaOverridePanning
            // （HLSL L1034-1040）为 aoUV = uv0 + panning×时间，uv0 即 vUv。
            vec2 aoUv = vUv;
            // Unity _AlphaOverride 贴图槽 ST：uv = uv0 * ST + OF（材质里 1.2/0.8 + (-0.12,0.2)）。
            // 缺了它遮罩被按 1/1.2 缩小采样、四边裁不到，粒子会露出方形 quad 边。
            #ifdef UBERFX_AONOST
                // r240 诊断：把 _AlphaOverride 的 ST/OF 撤掉（只留 uv0 + panning），
                // 单变量判断「遮罩横向变窄」是不是 ST 把采样窗口推进了暗区。
                aoUv = vUv;
            #else
            #ifdef UBERFX_AOST
                aoUv = aoUv * uAlphaOvST + uAlphaOvOff;
            #endif
            #endif
            #ifdef DEBUG_AO_CELL
                // r85 诊断：把遮罩采样钉到「已知第 N 格 + 原始 uv0」，与 uvTile 推导出的
                // vUv 无关。若画面变成完整烟团 ⇒ 采样链没问题、问题在 uvTile→格子映射；
                // 若仍是碎片 ⇒ 问题在采样/过滤本身。
                float dbgCi = uDbgAoCell;
                vec2 dbgCell = vec2( mod( dbgCi, 5.0 ), 5.0 - floor( dbgCi / 5.0 ) - 1.0 ) / 5.0;
                aoUv = dbgCell + vRawUv * vec2( 0.2 );
            #endif
            #ifdef UBERFX_AOPAN
                aoUv += uAlphaOvPan * uAlphaOvTime;
            #endif
            // r95 诊断：绕「所在图集格中心」缩放遮罩窗口（开关 aoZoom=<f>）。
            // zoom>1 = 采样窗口变小 = 遮罩在 quad 里变大，用来单变量测 r94 剩下的那一条。
            #ifdef UBERFX_AOZOOM
                {
                    vec2 zc = floor( aoUv * 5.0 ) / 5.0 + 0.1;
                    aoUv = zc + ( aoUv - zc ) * uAoZoom;
                }
            #endif
            float aoTex = saturate( dot( texture2D( uAlphaMap, aoUv ).rgba, uAlphaOv ) );
            #ifdef UBERFX_AOLIN
                // r152：Unity 的 _AlphaOverride 按导入设置是 sRGB 贴图（.meta sRGBTexture 1），
                // 硬件采样器返回**线性化**后的值；我方裸采样拿到的是 8-bit sRGB 编码值。
                // 通道掩码 [1,1,1,0] 是对「三通道求和再 saturate」，解码前后差别极大
                // （sRGB 128 → 线性 0.216，求和 0.65 vs 未解码 1.5⇒1），整盘遮罩被顶满。
                // 这里按 Unity 采样口径做一次 sRGB→Linear，用于 A/B 单变量验证。
                vec4 aoRGBA = texture2D( uAlphaMap, aoUv );
                vec3 aoLin = pow( clamp( aoRGBA.rgb, 0.0, 1.0 ), vec3( 2.2 ) );
                aoTex = saturate( dot( vec4( aoLin, aoRGBA.a ), uAlphaOv ) );
            #endif
            chA *= aoTex;
            #ifdef DEBUG_AOTEX
            // r85：直接把 _AlphaOverride 的原始采样 texel 画出来（此时 diffuseColor.a 仍是
            // vColor.a，可直接用作 maxParts 限片门控），用来判定 0.09 vs 图集 0.213
            // 的差属于「采样错」还是「chA 通道/乘法错」。
            if ( diffuseColor.a < 0.002 ) discard;
            diffuseColor.rgb = texture2D( uAlphaMap, aoUv ).rgb;
            diffuseColor.a = 1.0;
            #endif
        #endif
        // r86：粒子顶点色的色彩空间。t=0.8 idx18 逐实例实读 color=(0.241,0.280,0.443)、
        // Custom1=(8.03,1.30~1.60)，与 Unity [CUSTOM] 真值逐项一致，所以输入没错；
        // 但 Unity 画面上「蓝/红」比 ≈3.2（低亮度段 (9,12,29)），等于该三元组 ^2.2 后的 3.53，
        // 而按原值当线性乘子只有 1.84 —— 我方单层实测 B/R 只有 1.14。
        // ?linVertCol=1 按 sRGB→linear 解码后，整条色调台阶直接落到 Unity 上：
        //   我方 (11.4,13.7,29.4) / (26.5,34.2,82.1) vs Unity (9.0,12.1,28.8) / (23.3,33.7,77.6)。
        // **但默认不能翻**：全幅 holy_trail 三帧 meanLum 会从 .0243/.0282/.0298（Unity
        // .0241/.0268/.0287）掉到 .0215/.0229/.0237，bright60 归零 ⇒ 只作 A/B 归因开关。
        #ifdef UBERFX_LINVERTCOL
            diffuseColor.rgb = pow( max( diffuseColor.rgb, vec3( 0.0 ) ), vec3( 2.2 ) );
        #endif
        diffuseColor.rgb *= chRGB;
        // r100f 单变量：主贴图（灰度高斯）被当遮罩乘进颜色后又乘进 alpha，结果亮度 ∝ 遮罩²，
        // 而 Unity 真值的径向剖面 与遮罩自身几乎重合（∝ 遮罩¹）。这里提供反向开关验证：
        // ?noColorMask=1 把 chRGB 从颜色里撤掉（等价 chRGB=1），只保留 alpha 侧的遮罩。
        if ( uNoColorMask > 0.5 ) {
            diffuseColor.rgb /= max( chRGB, vec3( 1e-4 ) );
        }
        #ifdef UBERFX_DEBUG_STAGE
            vec3 stDbg1 = diffuseColor.rgb;
        #endif
        // HLSL L960-970：表面 RGB × VertexColor.rgb（diffuseColor 初值就是 vColor）后，
        // 再 × (uv0.z + 1)。uv0.z 是粒子的 Custom1.x（渲染器启用 Custom1XYZW、没有 UV2 流），
        // 典型值是按寿命的曲线（Flecks 是 ×25 的衰减曲线）—— 这是「火星亮到过曝」的真正来源，
        // 缺了它整层只能出到 Unity 的一半亮度。
        diffuseColor.rgb *= ( vCustom1.x + 1.0 );
        // r88：?noC1Gain=1 跳过着色器里这条 ×(Custom1.x+1)。分阶段探针实测本层
        // vColor=(61,71,113) 正确、texel 均值 0.47，但 ×9.03 后 p50 直接到 (236,255,255)
        // —— 整片被这条乘子顶成白盘，这也解释了 r85~r86 一直看到的「我方更大更暗/更灰」。
        #ifdef UBERFX_NOC1GAIN
            diffuseColor.rgb /= ( vCustom1.x + 1.0 );
        #endif
        diffuseColor.a *= chA;
        #ifdef UBERFX_DEBUG_STAGE
            vec3 stDbg2 = diffuseColor.rgb;
            if ( uDbgStage < 0.5 ) diffuseColor.rgb = stDbg0;
            else if ( uDbgStage < 1.5 ) diffuseColor.rgb = stDbg1;
            else if ( uDbgStage < 2.5 ) diffuseColor.rgb = stDbg2;
            else if ( uDbgStage < 3.5 ) diffuseColor.rgb = texelColor.rgb;
            else if ( uDbgStage < 4.5 ) diffuseColor.rgb = chRGB;
            else if ( uDbgStage < 5.5 ) diffuseColor.rgb = vec3( chA );
            #ifdef UBERFX_RAMP
            else if ( uDbgStage < 6.5 ) diffuseColor.rgb = rampS;
            else if ( uDbgStage < 7.5 ) diffuseColor.rgb = vec3( rampLum );
            #endif
            else diffuseColor.rgb = vec3( vCustom1.x / 10.0 );
            diffuseColor.a = 1.0;
        #endif
        #ifdef DEBUG_ALPHA
        diffuseColor.rgb = vec3( chA );
        diffuseColor.a = 1.0;
        #endif
        #ifdef DEBUG_CONST
        diffuseColor.rgb = vec3( uDbgConst );
        diffuseColor.a = 1.0;
        #endif
        #ifdef DEBUG_UV
        // alpha≈0 的片（含 maxParts 限片）直接丢弃，只留下真正参与合成的 quad，
        // 再以不透明方式画出 vUv，便于像素级读出遮罩实际采样的 uv 域。
        if ( diffuseColor.a < 0.002 ) discard;
        diffuseColor.rgb = vec3( vUv, 0.0 );
        diffuseColor.a = 1.0;
        #endif
        #ifdef DEBUG_TILE_IDX
        // r85：把 vUv 反算成 5×5 图集格号（与 makeTileTransform 同口径）画成灰度，
        // 直接读出「这一片到底在采哪一格、有没有跨格」。
        if ( diffuseColor.a < 0.002 ) discard;
        float dbgCi = floor( vUv.x * 5.0 ) + ( 4.0 - floor( vUv.y * 5.0 ) ) * 5.0;
        diffuseColor.rgb = vec3( dbgCi / 24.0 );
        diffuseColor.a = 1.0;
        #endif
    #else
        #ifdef USE_MAP
            // r100f：主贴图当「遮罩」用时只乘 alpha，不重复乘 rgb。
            // 依据：idx4 的 64×64 灰度高斯贴图被 diffuseColor *= texelColor 同时乘进 rgb 与 a
            // ⇒ 亮度 ∝ 遮罩²，而 Unity 真值 ∝ 遮罩¹（径向剖面单变量实测 ±7%）。
            // uMaskNoColor 由 SpriteBatch 按贴图内容判定（灰度 + alpha≈亮度 ⇒ 1，其余 0 = 旧行为）。
            // 注意 trail_frag 也用本 chunk 且不装配该 uniform：缺失时 GL 取 0 ⇒ 自动保持旧行为。
            diffuseColor.a *= texelColor.a;
            if ( uMaskNoColor <= 0.5 ) {
                diffuseColor.rgb *= texelColor.rgb;
            }
            // 调试：?noColorMask=1 强制撤掉颜色侧遮罩（即使判定为彩色贴图）。
            if ( uNoColorMask > 0.5 && texelColor.a > 1e-4 ) {
                diffuseColor.rgb /= vec3( texelColor.a );
            }
        #endif
    #endif

    // 自定义贴片边缘羽化是 Unity 颜色链里没有的一步（color-chain.md §2.1 #6）；
    // unityPreset 路径由 SpriteBatch 打 UBERFX_NO_FEATHER 关掉，避免大网格/大贴片整圈被削。
    #ifndef UBERFX_NO_FEATHER
    #if defined( USE_MAP )
        // 缺口 23：格内局部 UV 恒等于「顶点端直通的原始 uv0」= vRawUv。
        //   vUv = tileTransform * uv = uv / tileCount + (col,row)/tileCount
        //   ⇒ fract( vUv * tileCount ) = fract( uv + (col,row) ) = uv = vRawUv
        // 非图集（单位阵）时 vUv = uv = vRawUv，同样成立。
        // 因此把旧的 !UV_TILE（min(vUv,1-vUv)）与 UV_TILE（fract(vUv*tileCount)）两支
        // 统一成 vRawUv：对非图集 preset 逐像素不变，对图集与旧正确分支逐像素等价，
        // 且彻底摆脱 UV_TILE define 与 fragment 端 tileCount uniform 的门控依赖
        // （后者声明在 particle_frag.glsl.ts 里受 #ifdef UV_TILE 限制，不改它就会编译失败）。
        float edgeX = min( vRawUv.x, 1.0 - vRawUv.x );
        float edgeY = min( vRawUv.y, 1.0 - vRawUv.y );
        // r276 复测：本层 defines 含 UBERFX_NO_FEATHER（uberfxMaterial.ts:197 在 gammaSpace 时注入），
        // 所以这条「贴边淡出」在 aura 上根本没编译进去 ⇒ 它不是 0.79 vs 0.98 的来源，带宽维持 0.11。
        diffuseColor.a *= smoothstep( 0.0, 0.11, min( edgeX, edgeY ) );
    #endif
    #endif

#ifdef UBERFX_DISSOLVE
    // _DetailDisolveChannel + _Disolve_Fade_Range：Unity HLSL L993-1019 的侵蚀掩码。
    //
    // 关键结构（旧实现是错的）：阈值不是静态范围，而是被逐粒子的 uv0.w 推着走的 ——
    //   t  = uv0.w − 1
    //   e0 = range.x + (range.y − range.x) · t
    //   e1 = e0 − range.x
    //   a *= saturate(smoothstep(e0, e1, noise))
    // uv0.w 是粒子的 Custom1.y（渲染器只有 Custom1XYZW 流，Custom1 落到 TEXCOORD0.zw），
    // 典型值域 0~2，于是 range=[−0.25,1] 时窗口从「不抠形」一路推到「整片抠掉」——
    // 这就是火舌/孔洞随寿命出现、而不是从头到尾恒定啃 alpha 的原因。
    // Unity HLSL L822-830：erosion 与扰动共用同一张 DetailNoise 采样，
    // UV = GetTransformedUV( TilingAndOffset(uv0, 1, pan·t) ) = (uv0 + pan·t) × ST + OF。
    // 旧实现漏了槽 ST（本材质 [1.7,3]），噪声频率被按 1/1.7×1/3 拉低，
    // 侵蚀窗口的落点与 Unity 完全对不上（大面积整块被留/被挖）。
    vec2 disolveUv = ( vUv + uDisolvePan * uDisolveTime ) * uDisolveST + uDisolveOff;
    float disolveNoise = dot( textureLod( uDisolveMap, disolveUv, 0.0 ).rgba, uDisolveCh );
    float dWy = uErosionW >= 0.0 ? uErosionW : vCustom1.y;
    float dT = dWy - 1.0;
    float dE0 = uDisolveRange.x + ( uDisolveRange.y - uDisolveRange.x ) * dT;
    float dE1 = dE0 - uDisolveRange.x;
    float dSpan = dE1 - dE0;
    // HLSL 的 smoothstep 允许 edge0 > edge1（分母为负，结果反向）；range.x==0 时退化成阶跃。
    float dM = abs( dSpan ) > 1e-5 ? clamp( ( disolveNoise - dE0 ) / dSpan, 0.0, 1.0 ) : step( dE0, disolveNoise );
    diffuseColor.a *= dM * dM * ( 3.0 - 2.0 * dM );
#endif

#ifdef UBERFX
    // 材质级强度（Unity 的 alpha 通道语义 + 软粒子衰减）
    diffuseColor.a *= uAlpha;

    #ifdef UBERFX_FRESNEL
        // 球壳型贴片：边缘亮、中心透，等价 UberFXSG 的 Fresnel
        float rr = clamp( length( vUv - vec2( 0.5 ) ) * 2.0, 0.0, 1.0 );
        float fr = pow( clamp( 1.0 - rr, 0.0, 1.0 ), max( 1.0, uFresnelPower ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uFresnelColor, fr * uFresnelScale );
        diffuseColor.a *= mix( 1.0, 1.35, fr );
    #endif

    #ifdef UBERFX_CLIP
        if ( diffuseColor.a < uClip ) discard;
    #endif
#endif

// r100f：?dbgTexA 的运行时分支（不靠 define，见 uberfx_pars_fragment 里的说明）。
// 画主体贴图 alpha 当灰度、alpha 置 1 ⇒ 读出的 bbox 就是「遮罩在本 quad 上的铺开度」。
if ( uDbgTexA > 0.5 ) {
    diffuseColor.rgb = vec3( texelColor.a );
    diffuseColor.a = 1.0;
}
// r276 纯诊断：?dbgTexRgb=1 直出主贴图 RGB，跳过后面全部乘法链。
// 与 uDbgTexA 同构（常声明 uniform 短路，避免 define 不重编译的坑）。
if ( uDbgTexRgb > 0.5 ) {
    diffuseColor.rgb = texelColor.rgb * 0.35;
    diffuseColor.a = 1.0;
}
// r100 工具缺口 42 兜底：上面那批 DEBUG_* 诊断块全部包在 UBERFX_CHANNEL 的 #ifdef 里，
// 而 applyUberfx 在 uf.channel 为空时会提前 return（UBERFX_CHANNEL 不注入）。
// 于是「材质没有 _MainTextureChannel」的层（如 holy idx4 FuzzAdd_Soft）即使带上了
// ?dbgConst=1 / ?dbgUv=1，整段诊断代码也会被预处理器裁掉，表现为「开关静默无效」。
// 这里在 channel 门控之外再放一份（只在未定义 UBERFX_CHANNEL 时生效，避免重复赋值）：
//   DEBUG_CONST -> rgb=常数、a=1 ⇒ 整颗 quad 不透明，量几何足迹
//   DEBUG_UV    -> 画 vUv、a=1 ⇒ 量贴图在 quad 上的归一化占比
// 注意：本文件是 GLSL 模板串，注释里禁止出现反引号（会把字符串提前终止）。
#if defined( DEBUG_CONST ) && !defined( UBERFX_CHANNEL )
    diffuseColor.rgb = vec3( uDbgConst );
    diffuseColor.a = 1.0;
#endif
#if defined( DEBUG_UV ) && !defined( UBERFX_CHANNEL )
    diffuseColor.rgb = vec3( vUv, 0.0 );
    diffuseColor.a = 1.0;
#endif
`
