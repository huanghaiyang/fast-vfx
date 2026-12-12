import {Uniform, MeshStandardMaterial, ShaderMaterial, MeshPhysicalMaterial} from 'three';
import {Vector2, Matrix3} from 'quarks.core';
import {applySoftParticles, applyUberfx} from './uberfxMaterial';
import particle_frag from './shaders/particle_frag.glsl';
import particle_vert from './shaders/particle_vert.glsl';
import local_particle_vert from './shaders/local_particle_vert.glsl';
import local_particle_physics_vert from './shaders/local_particle_physics_vert.glsl';
import stretched_bb_particle_vert from './shaders/stretched_bb_particle_vert.glsl';
import {getMaterialUVChannelName} from './util/ThreeUtil';
import type {VFXBatchSettings} from './BaseBatchedRenderer';
import {RenderMode} from './VFXBatch';
import {BaseSpriteBatch} from './BaseSpriteBatch';
import {ParticleMeshPhysicsMaterial, ParticleMeshStandardMaterial} from './materials/ParticleMaterials';

/**
 * r100f：判定主贴图是否「被当遮罩用」——近似灰度，且 alpha ≈ 亮度。
 *
 * 背景：`tile_fragment` 的非通道分支原本是 `diffuseColor *= texelColor`，对彩色贴图正确
 * （颜色本就来自贴图）；但 UberFX 里大量主体贴图是**灰度高斯遮罩**，同时被乘进 rgb 与 a
 * ⇒ 最终亮度 ∝ 遮罩²，而 Unity 真值 ∝ 遮罩¹（idx4 径向剖面单变量实测 ±7%，见 ROADMAP §8.r100f）。
 *
 * 只抽样 8×8，成本可忽略；拿不到像素（图未就绪、类型不认识）一律返回 false ⇒ 保持旧行为。
 */
const _maskLike = new WeakMap<object, boolean>();
function isMaskLikeTexture(tex: any): boolean {
    if (!tex || typeof tex !== 'object') return false;
    const cached = _maskLike.get(tex);
    if (cached !== undefined) return cached;

    const img: any = tex.image ?? tex.source?.data;
    if (!img) return false;

    let w = 0;
    let h = 0;
    let data: any = null;
    try {
        if (img.data && img.width && img.height) {
            // DataTexture / ImageData 之类：直接读
            w = img.width;
            h = img.height;
            data = img.data;
        } else if (
            typeof document !== 'undefined' &&
            (img.naturalWidth || img.width) &&
            (img.naturalHeight || img.height)
        ) {
            const n = 8;
            const cv = document.createElement('canvas');
            cv.width = n;
            cv.height = n;
            const c2d = cv.getContext('2d');
            if (!c2d) return false;
            c2d.drawImage(img, 0, 0, n, n);
            data = c2d.getImageData(0, 0, n, n).data;
            w = n;
            h = n;
        }
    } catch {
        return false;
    }
    if (!data || !w || !h) return false;
    if (data.length !== w * h * 4) return false;

    let gray = true;
    let alphaLum = true;
    let hasAlpha = false;
    for (let i = 0; i + 3 < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b)) > 10) {
            gray = false;
            break;
        }
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (a > 8) {
            hasAlpha = true;
            if (Math.abs(a - lum) > 12) {
                alphaLum = false;
                break;
            }
        }
    }

    const res = gray && alphaLum && hasAlpha;
    _maskLike.set(tex, res);
    return res;
}


/**
 * A VFX batch that render sprites in a batch.
 * (WebGLRenderer / GLSL implementation, buffers and CPU fill are shared in {@link BaseSpriteBatch})
 */
export class SpriteBatch extends BaseSpriteBatch {
    constructor(settings: VFXBatchSettings) {
        super(settings);
        this.setupBuffers();
        this.rebuildMaterial();
        // TODO: implement boundingVolume
    }

    rebuildMaterial() {
        this.layers.mask = this.settings.layers.mask;

        const uniforms: {[a: string]: Uniform} = {};
        const defines: {[b: string]: string} = {};

        if (
            this.settings.material.type !== 'MeshStandardMaterial' &&
            this.settings.material.type !== 'MeshPhysicalMaterial'
        ) {
            uniforms['map'] = new Uniform((this.settings.material as any).map);
        }

        if ((this.settings.material as any).alphaTest) {
            defines['USE_ALPHATEST'] = '';
            uniforms['alphaTest'] = new Uniform((this.settings.material as any).alphaTest);
        }

        defines['USE_UV'] = '';
        const uTileCount = this.settings.uTileCount;
        const vTileCount = this.settings.vTileCount;

        // 缺口 23：图集裁切恒按真实 tileCount 生效（整张图集是 r42 的 bug，不再保留回退路径）。

        // UV_TILE 仍按原条件注入（particle_frag 的 fragment tileCount 声明、运行时探针
        // 都还引用它），但已不再是裁切门控：裁切改由下面恒装配的 tileCount uniform 值驱动。
        if (uTileCount > 1 || vTileCount > 1) {
            defines['UV_TILE'] = '';
        }
        // tileCount 无条件装配，值即真实分块数。这样「是否裁切」不再依赖 UV_TILE define
        // 是否真正编进 program（r42 根因：define / tileCount / uvTile 三者齐备却仍整张图集）：
        //   - 图集层：quarksBridge 下发 (cols,rows)，如 (3,3) → 缩到单格；
        //   - 非图集层 / Trail：uTile=vTile=1（quarksBridge.ts:1644-1645）→ (1,1) → 单位阵，
        //     vUv = uv，逐像素不变（embers / vortex / blood_cross_explosions 等）。
        // 未装配 tileCount 的批次（TrailBatch 走自己的 rebuildMaterial）由 shader 内
        // max(tileCount, vec2(1.0)) 兜底成 (1,1)，同样逐像素不变。
        const tcX = Math.max(1, uTileCount || 1);
        const tcY = Math.max(1, vTileCount || 1);
        uniforms['tileCount'] = new Uniform(new Vector2(tcX, tcY));

        // Unity m_Pivot（0..1，0.5 为居中）：把四边形相对粒子中心的锚点挪一挪。
        // 只在真的非居中时下发 define，避免给全库 819 套特效多编译一个分支。
        const pivot = (this.settings as any).pivot as [number, number] | undefined;
        if (pivot && (Math.abs(pivot[0] - 0.5) > 1e-4 || Math.abs(pivot[1] - 0.5) > 1e-4)) {
            defines['BB_PIVOT'] = '';
            uniforms['uPivot'] = new Uniform(new Vector2(pivot[0], pivot[1]));
        }

        if (
            (this.settings.material as any).defines &&
            (this.settings.material as any).defines['USE_COLOR_AS_ALPHA'] !== undefined
        ) {
            defines['USE_COLOR_AS_ALPHA'] = '';
        }

        if ((this.settings.material as any).normalMap) {
            defines['USE_NORMALMAP'] = '';
            defines['NORMALMAP_UV'] = getMaterialUVChannelName((this.settings.material as any).normalMap.channel);
            uniforms['normalMapTransform'] = new Uniform(
                new Matrix3().copy((this.settings.material as any).normalMap.matrix)
            );
        }

        if ((this.settings.material as any).map) {
            defines['USE_MAP'] = '';
            if (this.settings.blendTiles) defines['TILE_BLEND'] = '';
            defines['MAP_UV'] = getMaterialUVChannelName((this.settings.material as any).map.channel);
            uniforms['mapTransform'] = new Uniform(new Matrix3().copy((this.settings.material as any).map.matrix));
        }
        defines['USE_COLOR_ALPHA'] = '';
        // 调试开关：?dbgAlpha=1 时直接把 UBERFX_CHANNEL 算出的 alpha 画成灰度
        if (typeof location !== 'undefined' && /(?:^|[?&])dbgAlpha/.test(location.search)) {
            defines['DEBUG_ALPHA'] = '';
        }
        // r85 标定：?dbgConst=<v> 输出常数色，用来量「着色器写出 → PNG 读回」的变换
        if (typeof location !== 'undefined') {
            const mc = /(?:^|[?&])dbgConst=([0-9.]+)(?:[&#]|$)/.exec(location.search)
            if (mc) {
                defines['DEBUG_CONST'] = ''
                uniforms['uDbgConst'] = new Uniform(parseFloat(mc[1]))
            }
            // r85：?dbgUv=1 输出 vUv（遮罩实际采样 uv）当颜色，直接读域范围
            if (/(?:^|[?&])dbgUv=1(?:[&#]|$)/.test(location.search)) defines['DEBUG_UV'] = ''
            // r85：?dbgAoTex=1 直接输出 _AlphaOverride 原始 texel，判定采样 vs 通道
            if (/(?:^|[?&])dbgAoTex=1(?:[&#]|$)/.test(location.search)) defines['DEBUG_AOTEX'] = ''
            // r85：?dbgAoCell=<0-24> 把遮罩采样钉到已知格 + 原始 uv0（绕开 uvTile 推导）
            const maoc = /(?:^|[?&])dbgAoCell=([0-9]+)(?:[&#]|$)/.exec(location.search)
            if (maoc) {
                defines['DEBUG_AO_CELL'] = ''
                uniforms['uDbgAoCell'] = new Uniform(parseFloat(maoc[1]))
            }
            // r85：?dbgTileIdx=1 把 vUv 反算成图集格号画成灰度
            if (/(?:^|[?&])dbgTileIdx=1(?:[&#]|$)/.test(location.search)) defines['DEBUG_TILE_IDX'] = ''
            // r86：?linVertCol=1 把粒子顶点色按 sRGB→linear 解码（Unity 侧传进来的是线性量）
            if (/(?:^|[?&])linVertCol=1(?:[&#]|$)/.test(location.search)) defines['UBERFX_LINVERTCOL'] = ''
            // r87：?alphaGate=<f> 只保留 vColor.a >= f 的片 → 真单片（idx18 t=0.8 用 0.61）
            const mag = /(?:^|[?&])alphaGate=([0-9.]+)(?:[&#]|$)/.exec(location.search)
            if (mag) {
                defines['UBERFX_ALPHA_GATE'] = ''
                uniforms['uAlphaGate'] = new Uniform(parseFloat(mag[1]))
                const hi = /(?:^|[?&])alphaGateHi=([0-9.]+)(?:[&#]|$)/.exec(location.search)
                uniforms['uAlphaGateHi'] = new Uniform(hi ? parseFloat(hi[1]) : 1.01)
            }
            // r87：?alphaPow=<p> 只改粒子 alpha 的分布形状
            const apw = /(?:^|[?&])alphaPow=([0-9.]+)(?:[&#]|$)/.exec(location.search)
            if (apw) {
                defines['UBERFX_ALPHA_POW'] = ''
                uniforms['uAlphaPow'] = new Uniform(parseFloat(apw[1]))
            }
            // r88：?dbgStage=<n> 把颜色链第 n 级的实际值直接画出来
            const stg = /(?:^|[?&])dbgStage=([0-9.]+)(?:[&#]|$)/.exec(location.search)
            if (stg) {
                defines['UBERFX_DEBUG_STAGE'] = ''
                uniforms['uDbgStage'] = new Uniform(parseFloat(stg[1]))
            }
            // r88：?noC1Gain=1 跳过 ×(Custom1.x+1) 增益
            if (/(?:^|[?&])noC1Gain=1(?:[&#]|$)/.test(location.search)) defines['UBERFX_NOC1GAIN'] = ''
        }

        // Unity 的 SrcAlpha+One：three 侧退化成 One+One，必须在片元里把 rgb 预乘 alpha，
        // 否则纹理的 alpha 形状完全不参与输出（火焰/烟雾会变成一团没有细节的雾）。
        if ((this.settings.material as any).userData?.premulAdd) defines['PREMUL_ADDITIVE'] = '';

        // r151：Mesh 渲染模式的逐顶点真值（桥接层按网格几何有没有对应属性打标）。
        //   meshColorOn → 顶点色乘网格顶点色（环形/径向遮罩烘在 alpha 里）
        //   meshUv1On   → _USEUVOFFSET：主贴图 UV 加第二套 UV
        if ((this.settings.material as any).userData?.meshColorOn) defines['UBERFX_MESHCOLOR'] = '';
        if ((this.settings.material as any).userData?.meshUv1On) defines['UBERFX_UV1OFFSET'] = '';

        // 软粒子（Unity _USESOFTALPHA）装配与 TrailBatch 共用同一份定义。
        const onBeforeRender = applySoftParticles(this.settings, defines, uniforms);

        // r149：Unity Billboard 的 startRotation3D（X/Y 非零）。桥接层把起始旋转写成四元数并在此打标，
        // 顶点着色器用 `rotationQ` 在视空间做真正的 3D 旋转；未打标的层继续走 float roll。
        // 用 uniform 而不是 define：同一 SpriteBatch 里各层 material 共享 program 缓存路径，
        // uniform 能在不改 program 的前提下逐层开关（define 需要重建 program，容易漏编译）。
        uniforms['uBBRot3D'] = new Uniform((this.settings.material as any).userData?.billboard3D ? 1 : 0);

        let needLights = false;
        if (
            this.settings.renderMode === RenderMode.BillBoard ||
            this.settings.renderMode === RenderMode.VerticalBillBoard ||
            this.settings.renderMode === RenderMode.HorizontalBillBoard ||
            this.settings.renderMode === RenderMode.Mesh
        ) {
            let vertexShader;
            let fragmentShader;
            if (this.settings.renderMode === RenderMode.Mesh) {
                if (
                    this.settings.material.type === 'MeshStandardMaterial' ||
                    this.settings.material.type === 'MeshPhysicalMaterial'
                ) {
                    defines['USE_COLOR'] = '';
                    vertexShader = local_particle_physics_vert;
                    fragmentShader = particle_frag; // unused: lit materials use ParticleMeshStandardMaterial
                    needLights = true;
                } else {
                    vertexShader = local_particle_vert;
                    fragmentShader = particle_frag;
                }
            } else {
                vertexShader = particle_vert;
                fragmentShader = particle_frag;
            }
            if (this.settings.renderMode === RenderMode.VerticalBillBoard) {
                defines['VERTICAL'] = '';
            } else if (this.settings.renderMode === RenderMode.HorizontalBillBoard) {
                defines['HORIZONTAL'] = '';
            }

            // Unity UberFXSG 语义：材质级 alpha、alpha clip、通道掩码、Fresnel、
            // _AlphaOverride 遮罩与 _DetailNoise 扰动/抠形。
            // 装配逻辑与 TrailBatch 共用（uberfxMaterial.ts），避免面片层和拖尾层语义分叉。
            applyUberfx(defines, uniforms, (this.settings.material as any).userData?.uberfx);

            let specialMats = false;
            if (this.settings.renderMode === RenderMode.Mesh) {
                //const mat = this.settings.material as MeshStandardMaterial;
                if (this.settings.material.type === 'MeshStandardMaterial') {
                    this.material = new ParticleMeshStandardMaterial({});
                    this.material.copy(this.settings.material as MeshStandardMaterial);
                    (this.material as any).uniforms = uniforms;
                    (this.material as any).defines = defines;
                    specialMats = true;
                } else if (this.settings.material.type === 'MeshPhysicalMaterial') {
                    this.material = new ParticleMeshPhysicsMaterial({});
                    this.material.copy(this.settings.material as MeshPhysicalMaterial);
                    (this.material as any).uniforms = uniforms;
                    (this.material as any).defines = defines;
                    specialMats = true;
                }
            }
            if (!specialMats) {
                this.material = new ShaderMaterial({
                    uniforms: uniforms,
                    defines: defines,
                    vertexShader: vertexShader,
                    fragmentShader: fragmentShader,
                    transparent: this.settings.material.transparent,
                    depthWrite: !this.settings.material.transparent,
                    blending: this.settings.material.blending,
                    blendDst: this.settings.material.blendDst,
                    blendSrc: this.settings.material.blendSrc,
                    blendEquation: this.settings.material.blendEquation,
                    premultipliedAlpha: this.settings.material.premultipliedAlpha,
                    side: this.settings.material.side,
                    alphaTest: this.settings.material.alphaTest,
                    depthTest: this.settings.material.depthTest,
                    lights: needLights,
                });
            }
        } else if (this.settings.renderMode === RenderMode.StretchedBillBoard) {
            uniforms['speedFactor'] = new Uniform(1.0);
            // r116：只对「色带真在 Unity 侧生效」的 Stretch 层装配 UberFXSG（`_USERAMP` 命中）。
            // 依据是逐层同机位 A/B（.qa-p28\r116-base-* / r116-with-*）：
            //   - arpg_arcane_aura idx5 kw 含 `_USERAMP`（White [5.207,0.565,5.171] / Mid [2.996,0,1.578]）
            //     不装配 ⇒ 只有 startColor 的暖黄→深蓝，Unity 合成里的白热/品红核心完全缺失；
            //     装配后 solo 由深蓝变品红羽、peak 0.54→1.0，与 Unity solo 观感一致。
            //   - rock_pulsing_wall idx19（kw 无 `_USERAMP`，但 c_MainTextureChannel=[0.5,0.5,0.5]、
            //     c_MainAlphaChannel=[1,0,0,0]）装配后 cover 0.455→0.312、颜色由橙火转黄绿；
            //     holy_trail idx4 cover 0.0216→0.0100。这两类层的通道掩码在我方被当成「权重」整体
            //     相乘，而 Unity 侧同层真值是 1.0 ⇒ 通道选择语义尚未标定，只按 ramp 需求装配。
            // 缺口 46 仍开着：`_MainTextureChannel` / `_MainAlphaChannel` 的 swizzle 语义未标定前，
            // 该分支不再无条件装配（r57 的 alpha 压 0.34× 与 r116 的 cover 压 0.54× 是同一处）。
            const uf = (this.settings.material as any).userData?.uberfx;
            // r229：装配条件从「只看 _USERAMP」改成「材质自身有没有 UberFXSG 语义」。
            // idx6 `Paladin_Aura_Vertical_02_M` 的 Unity 真值是
            //   `_AlphaOverrideChannel=[5,0,0,0]`（遮罩恒饱和）、`_DetailMultiplyChannel=[0.15,…]`、
            //   `_MainAlphaChannel=[0,0,0,1]`，但 kw 里没有 `_USERAMP` ⇒ r116 的 gate 直接不装配，
            //   结果整层退化成「贴图 × 顶点色」的裸 Stretch：Unity 的竖向噪声条纹、遮罩压边全丢，
            //   核心比 Unity 亮 2.1×（实测 r229）。判据改为逐材质数据：
            //   有 ramp / 有遮罩贴图（_USEALPHAOVERRIDE）/ detail 掩码非零 —— 这三种都是 Unity 侧
            //   确实在算的项，缺一个就会静默退化。
            const alphaOvOn = Array.isArray(uf?.alphaOv) && uf.alphaOv.some((v: any) => Math.abs(Number(v) || 0) > 1e-6);
            const detailOn = ((Array.isArray(uf?.detailMul) ? uf.detailMul : []) as any[])
                .concat(Array.isArray(uf?.detailAdd) ? uf.detailAdd : [])
                .some((v: any) => Math.abs(Number(v) || 0) > 1e-6);
            if (uf && (uf.rampOn === true || alphaOvOn || detailOn)) applyUberfx(defines, uniforms, uf);
            // r240 诊断（默认关）：`?aoNoST=1` 撤掉 _AlphaOverride 的 ST/OF，只留 uv0+panning，
            // 用来单变量判断 idx6 遮罩横向变窄是不是被 ST 推进了暗区。不进产品路径。
            if (typeof location !== 'undefined' && /(?:^|[?&])aoNoST=1(?:[&#]|$)/.test(location.search)) {
                defines['UBERFX_AONOST'] = '';
            }
            // r242 诊断（默认关）：?stretchFlipUv=1 把拉伸 quad 的 uv 换轴，配合 r242 的确定性相位
            // 重做 r241 的 A/B（r241 两次出帧 bbox 不同，差值里混了 Math.random 噪声）。
            if (typeof location !== 'undefined' && /(?:^|[?&])stretchFlipUv=1(?:[&#]|$)/.test(location.search)) {
                defines['UBERFX_FLIPUV'] = '';
            }
            // 缺口 24：恒定注入零速 Stretch fallback（stretched_bb_particle_vert.glsl.ts 的
            // ZERO_SPEED_STRETCH 分支）。只在本分支注入，其它 RenderMode 的 program 缓存键不受影响。
            defines['ZERO_SPEED_STRETCH'] = ''
            // r265 否定结论：把贴图 ST 的 x/y 转置在 Stretch 上**不是** Unity 语义 ——
            // 转置后 idx6 的 bbox 宽度确实从 117 涨到 183（≈Unity 184），但看图是
            // **两根并排的柱子**（v 窗口 1.7 > 1 且 Repeat，主贴图亮带被复制成两份）。
            // 所以「宽度差」的真实成因不是 ST 分量错位，已回退，未留开关。
            // r79 / P2-8 本体：渲染判速只认「发射初速」。Unity StretchedBillBoard 的长轴不是拿
            // quarks 的积分速度（含 Velocity-over-Lifetime 叠加）算的 —— QuadProbe 实证 holy idx4
            // velocityOL 让速度到 0.011，Unity 仍画零速 quad（长轴本地 -Z、长 20.342）。若继续吃
            // 积分速度，长轴会翻成 +Z（朝相机）并把 20.34 长度怼到近裁面，整层炸成出画斜楔。
            // stretchZeroSpeed 由 quarksBridge 按 startSpeed 是否全 0 下发（见 ParticleSystem.ts）。
            uniforms['uStretchZeroSpeed'] = new Uniform(
                (this.settings as any).stretchZeroSpeed ? 1 : 0
            );
            // r114：长轴符号（1 = +velocity，-1 = -velocity）。见 BaseBatchedRenderer 注释。
            uniforms['uStretchAxisSign'] = new Uniform(
                Number((this.settings as any).stretchAxisSign) < 0 ? -1 : 1
            );
            // r109：拉伸 quad 的锚点偏移（单位＝长度倍数）。
            // r109 重定基准：Unity 真机绘制的 idx4 quad 是 317x345（`-vfxMatTex 1` 分区色块帧实测非黑
            // bbox 331..648/348..693，与 UvProbe R=1 覆盖帧、r104 raster 四角三方一致）。r100d 依据的
            // `[QUADW]`/`[RTQ]`（214x249）其实是编辑器 BakeMesh 给的一份与我方 anchor=0.663 重合的 mesh
            // ⇒ 循环标定，作废（缺口 56 重开）。
            // r111：锚点与内容/quad 比例是**逐层**的（idx4 需要 0.663、idx5 需要 0），全局常数必在
            // 一侧变差。r113 起改成数据驱动：Unity 几何侧表 `unity-presets/geometry/stretch.json`
            // 按 `<presetId>#<idx>` 给每层的 `anchor`（quad 沿长轴相对粒子的落位，单位＝长度倍数），
            // 由 unityLibrary 在转换后挂到系统文档上；文档缺条目时回退 0.663（r100d/r100e 标定的
            // 旧常数，A/B 基线 cover 0.0062 / bbox 0.082x0.107），避免未测层行为漂移。
            // 诊断：?stretchAnchor=<f> 任意覆盖。
            {
                const anchorOverride =
                    typeof location !== 'undefined'
                        ? (/(?:^|[?&])stretchAnchor=(-?[0-9.]+)(?:[&#]|$)/.exec(location.search) || [])[1]
                        : undefined;
                const perLayer = Number((this.settings as any).stretchAnchor);
                let anchor = Number.isFinite(perLayer) ? perLayer : 0.663;
                if (anchorOverride !== undefined) anchor = Number(anchorOverride) || 0;
                uniforms['uStretchAnchor'] = new Uniform(anchor);
            }
            // r100f：?dbgTexA=1 画主体贴图 alpha 的开关。
            // r100e/r100f 实测：写在 uberfxMaterial 的 define 与 uniform 都到不了真正被绘制的这个
            // ShaderMaterial（define 虽进了 material.defines 但程序不重编译；uniform 则 key 不存在，
            // GL 取默认 0 ⇒ 两种实现都静默无效，缺口 47）。因此装配点必须在这里。
            uniforms['uDbgTexA'] = new Uniform(
                typeof location !== 'undefined' && /(?:^|[?&])dbgTexA=1(?:[&#]|$)/.test(location.search) ? 1 : 0
            );
            // r276 纯诊断：?dbgTexRgb=1 直出主贴图 RGB，用于把贴图铺开度与成品包络分开量。
            uniforms['uDbgTexRgb'] = new Uniform(
                typeof location !== 'undefined' && /(?:^|[?&])dbgTexRgb=1(?:[&#]|$)/.test(location.search) ? 1 : 0
            );

            // r100f：?noColorMask=1 —— 强制把主贴图遮罩从颜色里撤掉（单变量/调试用）。
            uniforms['uNoColorMask'] = new Uniform(
                typeof location !== 'undefined' && /(?:^|[?&])noColorMask=1(?:[&#]|$)/.test(location.search) ? 1 : 0
            );
            // r100f：uMaskColorMul —— 「主贴图 RGB 是否参与颜色乘法」。
            // 依据 r100f.3/r100f.4：idx4 的 64×64 灰度高斯主贴图被当遮罩用，`diffuseColor *= texelColor`
            // 把它同时乘进 rgb 与 a ⇒ 最终亮度 ∝ 遮罩²，而 Unity 真值是 ∝ 遮罩¹（径向剖面实测差 ≤7%）。
            // 但这条通用乘法对「彩色贴图」是对的（颜色本就来自贴图），所以按贴图内容判定：
            //   贴图近似灰度 且 alpha ≈ 亮度 ⇒ 判定为遮罩贴图 ⇒ 不乘 rgb（只乘 alpha）
            // 回退：?noColorMask=1 强制 0（单变量诊断用）。
            {
                const forceNoColorMask =
                    typeof location !== 'undefined' &&
                    /(?:^|[?&])noColorMask=1(?:[&#]|$)/.test(location.search);
                const mapTex = (this.settings.material as any)?.map;
                const isMask = !forceNoColorMask && isMaskLikeTexture(mapTex);
                uniforms['uMaskNoColor'] = new Uniform(isMask ? 1 : 0);
            }
            // r101：主贴图 uv 单轴绕中心缩放（0 = 关闭）。依据 r100i：两侧 uv 域同为 0..1，
            // 但沿长轴 Unity 的 alpha 占用 0.364、我方 0.537 ⇒ 差在沿长轴的采样尺度，
            // 用单参数开关量化，结论落定前不进产品路径。
            {
                // r111：r110 曾把"掩码贴图 uv 尺度 1.5"翻成默认，被 idx5 的同刻真值否掉：
                // idx5（同为 FuzzAdd_Soft 材质）Unity cover 0.0024 / bbox 0.058x0.053，
                // 我方 uv=1 时 0.0026 / 0.060x0.056（几乎全等），uv=1.5 后缩成 0.0010 / 0.037x0.034。
                // ⇒ 内容/quad 的比例是**逐层**的（idx4 39%、idx5 49%），不是贴图级约定，不能全局翻。
                // 故默认回到 0（关闭）。idx4 需要的组合仍可用 URL 复现：
                //   `?stretchAnchor=0.15&uvScaleU=1.5&uvScaleV=1.5`
                const num = (key: string) => {
                    if (typeof location === 'undefined') return 0;
                    const m = new RegExp(`(?:^|[?&])${key}=(-?[0-9.]+)(?:[&#]|$)`).exec(location.search);
                    const v = m ? parseFloat(m[1]) : 0;
                    return v > 0 ? v : 0;
                };
                uniforms['uUvScaleU'] = new Uniform(num('uvScaleU'));
                uniforms['uUvScaleV'] = new Uniform(num('uvScaleV'));
                // r103：uv 整体平移，允许负值（0 或缺省 = 关闭 ⇒ 逐位旧行为）
                const sgn = (key: string) => {
                    if (typeof location === 'undefined') return 0;
                    const m = new RegExp(`(?:^|[?&])${key}=(-?[0-9.]+)(?:[&#]|$)`).exec(location.search);
                    return m ? parseFloat(m[1]) : 0;
                };
                uniforms['uUvOffsetU'] = new Uniform(sgn('uvOffsetU'));
                uniforms['uUvOffsetV'] = new Uniform(sgn('uvOffsetV'));
            }
            this.material = new ShaderMaterial({
                uniforms: uniforms,
                defines: defines,
                vertexShader: stretched_bb_particle_vert,
                fragmentShader: particle_frag,
                transparent: this.settings.material.transparent,
                depthWrite: !this.settings.material.transparent,
                blending: this.settings.material.blending,
                blendDst: this.settings.material.blendDst,
                blendSrc: this.settings.material.blendSrc,
                blendEquation: this.settings.material.blendEquation,
                premultipliedAlpha: this.settings.material.premultipliedAlpha,
                side: this.settings.material.side,
                alphaTest: this.settings.material.alphaTest,
                depthTest: this.settings.material.depthTest,
            });
        } else {
            throw new Error('render mode unavailable');
        }
        if (this.material && onBeforeRender) {
            (this.material as any).onBeforeRender = onBeforeRender;
        }
    }
}
