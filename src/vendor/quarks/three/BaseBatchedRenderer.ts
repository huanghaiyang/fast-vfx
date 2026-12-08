import {BufferGeometry, Layers, Material, Object3D, Texture} from 'three';
import {IParticleSystem} from 'quarks.core';
import {VFXBatch, RenderMode, StoredBatchSettings} from './VFXBatch';
import type {ParticleSystem} from './ParticleSystem';

/**
 * the settings for rendering a batch of VFX system.
 */
export interface VFXBatchSettings {
    /**
     * Geometry for instancing.
     * @type {BufferGeometry}
     */
    instancingGeometry: BufferGeometry;
    /**
     * Material for rendering.
     * @type {Material}
     */
    material: Material;
    /**
     * Number of horizontal tiles in the texture.
     * @type {number}
     */
    uTileCount: number;
    /**
     * Number of vertical tiles in the texture.
     * @type {number}
     */
    vTileCount: number;
    /**
     * Whether to blend tiles.
     * @type {boolean}
     */
    blendTiles: boolean;
    /**
     * Enable soft particles.
     * @type {boolean}
     */
    softParticles: boolean;
    /**
     * Near fade distance for soft particles.
     * @type {number}
     */
    softNearFade: number;
    /**
     * Far fade distance for soft particles.
     * @type {number}
     */
    softFarFade: number;
    /**
     * Render mode.
     * @type {RenderMode}
     */
    renderMode: RenderMode;
    /**
     * Render order.
     * @type {number}
     */
    renderOrder: number;
    /**
     * layers control visibility of the object.
     * @type {Layers}
     * @see {@link https://threejs.org/docs/index.html#api/en/core/Layers | Official Documentation}
     * @see {@link https://github.com/mrdoob/three.js/blob/master/src/core/Layers.js | Source}
     */
    layers: Layers;
    /**
     * r79 / P2-8：StretchedBillBoard 的渲染判速口径。true = 该系统发射初速全 0，
     * 长轴固定按「零速分支（本地 -Z）」处理，不吃 velocityOL 叠加出来的速度
     * （Unity QuadProbe 实证：holy idx4 velocityOL 使速度 0.011，Unity 仍画零速 quad）。
     */
    stretchZeroSpeed?: boolean;
    /**
     * r113：拉伸 quad 的逐层落位（单位＝长轴长度倍数）。Unity 几何侧表给每层一个值，
     * 不同层绝不能并批，否则后者的 uStretchAnchor 会覆盖前者。
     */
    stretchAnchor?: number;
    /**
     * r114：拉伸长轴的符号（1 = 沿 normalize(velocity)，-1 = 沿 -normalize(velocity)）。
     * Unity 把拉伸 quad 画在粒子**身后**（arpg_arcane_aura idx5/6 的 -vfxQuadDump 真值：
     * 速度 -Y、quad 向上长），但历史上用 +velocity 标定过的层（有 startSpeed 的）保持原样，
     * 所以符号逐层下发、参与并批签名比较。
     */
    stretchAxisSign?: number;
}

/**
 * 把 userData.uberfx 压成可比较的签名字符串（贴图按 uuid 比较引用）。
 */
function uberfxSig(u: any): string {
    if (!u) return ''
    const t = (v: any) => (v && v.uuid ? 'tex:' + v.uuid : v)
    const o: any = {}
    for (const k of Object.keys(u).sort()) {
        const v = u[k]
        o[k] = Array.isArray(v) ? v.map(t) : t(v)
    }
    return JSON.stringify(o)
}

/**
 * Renderer-agnostic part of the batch renderer.
 *
 * It keeps references of all particle systems and rendering batches and batches all particle
 * systems that share the same rendering pipeline into a single {@link VFXBatch}.
 * Subclasses decide which concrete batch implementation (WebGL `ShaderMaterial` based, or
 * WebGPU / TSL `NodeMaterial` based) is created for a given set of settings.
 *
 * @see BatchedRenderer for the WebGLRenderer implementation
 * @see `three.quarks/webgpu` for the WebGPURenderer implementation
 */
export abstract class BaseBatchedRenderer extends Object3D {
    /**
     * Batches for rendering.
     * @type {Array<VFXBatch>}
     */
    batches: Array<VFXBatch> = [];
    /**
     * Map of systems to batch indices.
     * @type {Map<IParticleSystem, number>}
     */
    systemToBatchIndex: Map<IParticleSystem, number> = new Map<IParticleSystem, number>();
    type = 'BatchedRenderer';

    /**
     * Depth texture.
     * @type {Texture | null}
     */
    depthTexture: Texture | null = null;

    protected constructor() {
        super();
    }

    /**
     * Returns whether a batch created with settings `a` can also render a system with settings `b`.
     */
    protected static equals(a: StoredBatchSettings, b: VFXBatchSettings) {
        // userData.uberfx 里是每个系统各自的 UberFXSG 语义（通道/遮罩/剪裁/菲涅尔）。
        // 不同语义的系统绝不能并进同一个 batch，否则 uniform 会被最后一个系统覆盖。
        const ua = (a.material as any).userData?.uberfx
        const ub = (b.material as any).userData?.uberfx
        if (uberfxSig(ua) !== uberfxSig(ub)) return false
        return (
            a.material.side === b.material.side &&
            a.material.blending === b.material.blending &&
            a.material.blendSrc === b.material.blendSrc &&
            a.material.blendDst === b.material.blendDst &&
            a.material.blendEquation === b.material.blendEquation &&
            a.material.premultipliedAlpha === b.material.premultipliedAlpha &&
            a.material.transparent === b.material.transparent &&
            a.material.depthTest === b.material.depthTest &&
            a.material.type === b.material.type &&
            a.material.alphaTest === b.material.alphaTest &&
            (a.material as any).map === (b.material as any).map &&
            a.renderMode === b.renderMode &&
            a.blendTiles === b.blendTiles &&
            a.softParticles === b.softParticles &&
            a.softFarFade === b.softFarFade &&
            a.softNearFade === b.softNearFade &&
            a.uTileCount === b.uTileCount &&
            a.vTileCount === b.vTileCount &&
            // r79 / P2-8：判速口径是每个系统各自的 uniform，口径不同的系统绝不能并批，
            // 否则后一个系统的 uStretchZeroSpeed 会覆盖前一个（同 uberfx 签名那条注释）。
            (a.stretchZeroSpeed ?? false) === (b.stretchZeroSpeed ?? false) &&
            (a.stretchAnchor ?? 0.663) === (b.stretchAnchor ?? 0.663) &&
        (a.stretchAxisSign ?? 1) === (b.stretchAxisSign ?? 1) &&
            a.instancingGeometry === b.instancingGeometry &&
            a.renderOrder === b.renderOrder &&
            a.layers.mask === b.layers.mask
        );
    }

    /**
     * Creates the concrete batch that renders systems with the given settings.
     * @param settings
     */
    protected abstract createBatch(settings: VFXBatchSettings): VFXBatch;

    /**
     * Adds a particle system to a batch.
     * @param {IParticleSystem} system - The particle system to add.
     */
    addSystem(system: IParticleSystem) {
        (system as unknown as ParticleSystem)._renderer = this;
        const settings = (system as unknown as ParticleSystem).getRendererSettings();
        for (let i = 0; i < this.batches.length; i++) {
            if (BaseBatchedRenderer.equals(this.batches[i].settings, settings)) {
                this.batches[i].addSystem(system);
                this.systemToBatchIndex.set(system, i);
                return;
            }
        }
        const batch = this.createBatch(settings);
        if (this.depthTexture) {
            batch.applyDepthTexture(this.depthTexture);
        }
        batch.addSystem(system);
        this.batches.push(batch);
        this.systemToBatchIndex.set(system, this.batches.length - 1);
        this.add(batch);
    }

    /**
     * Deletes a particle system from its batch.
     * @param {IParticleSystem} system - The particle system to delete.
     */
    deleteSystem(system: IParticleSystem) {
        const batchIndex = this.systemToBatchIndex.get(system);
        if (batchIndex != undefined) {
            this.batches[batchIndex].removeSystem(system);
            this.systemToBatchIndex.delete(system);
        }
    }

    /**
     * Sets the depth texture for all batches. it will be used for soft particles.
     * @param {Texture | null} depthTexture - The depth texture to set.
     */
    setDepthTexture(depthTexture: Texture | null) {
        this.depthTexture = depthTexture;
        for (const batch of this.batches) {
            batch.applyDepthTexture(depthTexture);
        }
    }

    /**
     * Updates a particle system when the particle system has changed requires reloading.
     * @param {IParticleSystem} system - The particle system to update.
     */
    updateSystem(system: IParticleSystem) {
        this.deleteSystem(system);
        this.addSystem(system);
    }

    /**
     * Updates all batches.
     * @param {number} delta - The time delta for the update.
     */
    update(delta: number) {
        this.systemToBatchIndex.forEach((value, ps) => {
            (ps as any).update(delta);
        });
        for (let i = 0; i < this.batches.length; i++) {
            this.batches[i].update();
        }
    }
}
