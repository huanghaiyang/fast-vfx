import {Matrix3, Vector2} from 'quarks.core';
import {AdditiveBlending, ShaderMaterial, Uniform} from 'three';

import trail_frag from './shaders/trail_frag.glsl';
import trail_vert from './shaders/trail_vert.glsl';
import {RenderMode} from './VFXBatch';
import {applySoftParticles, applyUberfx} from './uberfxMaterial';
import {getMaterialUVChannelName} from './util/ThreeUtil';
import type {VFXBatchSettings} from './BaseBatchedRenderer';
import {BaseTrailBatch} from './BaseTrailBatch';

/**
 * A VFX batch that render trails in a batch.
 * (WebGLRenderer / GLSL implementation, buffers and CPU fill are shared in {@link BaseTrailBatch})
 */
export class TrailBatch extends BaseTrailBatch {
    constructor(settings: VFXBatchSettings) {
        super(settings);
        this.setupBuffers();
        this.rebuildMaterial();
        // TODO: implement boundingVolume
    }

    rebuildMaterial() {
        this.layers.mask = this.settings.layers.mask;

        const uniforms: {[a: string]: {value: any}} = {
            lineWidth: {value: 1},
            map: {value: null},
            useMap: {value: 0},
            alphaMap: {value: null},
            useAlphaMap: {value: 0},
            resolution: {value: new Vector2(1, 1)},
            sizeAttenuation: {value: 1},
            visibility: {value: 1},
            alphaTest: {value: 0},
            //repeat: {value: new Vector2(1, 1)},
        };
        const defines: {[b: string]: string} = {};

        defines['USE_UV'] = '';
        defines['USE_COLOR_ALPHA'] = '';

        if ((this.settings.material as any).map) {
            defines['USE_MAP'] = '';
            defines['MAP_UV'] = getMaterialUVChannelName((this.settings.material as any).map.channel);
            uniforms['map'] = new Uniform((this.settings.material as any).map);
            uniforms['mapTransform'] = new Uniform(new Matrix3().copy((this.settings.material as any).map.matrix));
        }

        if (
            (this.settings.material as any).defines &&
            (this.settings.material as any).defines['USE_COLOR_AS_ALPHA'] !== undefined
        ) {
            defines['USE_COLOR_AS_ALPHA'] = '';
        }

        // Unity 拖尾层材质与面片层同源：通道掩码、_AlphaOverride 抠形、材质 alpha、
        // 软粒子都走同一份装配。没有这一步，393 个 `_USEALPHAOVERRIDE` 拖尾层
        // 会退化成只有主体贴图 alpha 的实心条带（shape 完全不受遮罩控制）。
        const uf = (this.settings.material as any).userData?.uberfx;
        applyUberfx(defines, uniforms, uf);
        // r134 诊断（默认关）：?dbgStage=N 逐级隔离拖尾片元的颜色/alpha 乘法链，
        // 与 SpriteBatch 同一套语义（0=vColor 1=×chRGB 2=×C1增益 3=texel 4=chRGB 5=chA）。
        const stg = /(?:^|[?&])dbgStage=([0-9.]+)(?:[&#]|$)/.exec(typeof location !== 'undefined' ? location.search : '')
        if (stg) {
            defines['UBERFX_DEBUG_STAGE'] = ''
            uniforms['uDbgStage'] = new Uniform(parseFloat(stg[1]))
        }
        // 一旦羽化会把两端和边缘整圈削掉，必须关掉。
        defines['UBERFX_NO_FEATHER'] = '';

        const onBeforeRender = applySoftParticles(this.settings, defines, uniforms);

        if (this.settings.renderMode === RenderMode.Trail) {
            this.material = new ShaderMaterial({
                uniforms: uniforms,
                defines: defines,
                vertexShader: trail_vert,
                fragmentShader: trail_frag,
                transparent: this.settings.material.transparent,
                depthWrite: !this.settings.material.transparent,
                side: this.settings.material.side,
                blending: this.settings.material.blending || AdditiveBlending,
                blendDst: this.settings.material.blendDst,
                blendSrc: this.settings.material.blendSrc,
                blendEquation: this.settings.material.blendEquation,
                premultipliedAlpha: this.settings.material.premultipliedAlpha,
            });
            if (onBeforeRender) (this.material as any).onBeforeRender = onBeforeRender;
        } else {
            throw new Error('render mode unavailable');
        }
    }
}
