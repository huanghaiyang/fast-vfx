import {Mesh, ShaderMaterial, BufferGeometry, Material, Layers, Texture, Object3D} from 'three';
import type {VFXBatchSettings} from './BaseBatchedRenderer';
import {IParticleSystem} from 'quarks.core';

export interface StoredBatchSettings {
    // 5 component x,y,z,u,v
    instancingGeometry: BufferGeometry;
    material: Material;
    uTileCount: number;
    vTileCount: number;
    blendTiles: boolean;
    softParticles: boolean;
    softNearFade: number;
    softFarFade: number;
    renderMode: RenderMode;
    renderOrder: number;
    layers: Layers;
    /** r79 / P2-8：StretchedBillBoard 渲染判速口径（true = 发射初速全 0，固定零速分支）。 */
    stretchZeroSpeed?: boolean;
    /** r113：拉伸 quad 的逐层落位（长度倍数，Unity 几何侧表测得；缺省 0.663）。 */
    stretchAnchor?: number;
    /** r114：拉伸长轴符号（1 / -1） */
    stretchAxisSign?: number;
}
/**
 * Enum representing the render modes for particles.
 */
export enum RenderMode {
    /**
     * Renders particles as billboards facing the camera.
     */
    BillBoard = 0,
    /**
     * Renders particles as billboards that stretches towards the direction the particle is moving to.
     */
    StretchedBillBoard = 1,
    /**
     * Renders particles as meshes.
     */
    Mesh = 2,
    /**
     * Renders particles as trails.
     */
    Trail = 3,
    /**
     * Renders particles as horizontal billboards.
     */
    HorizontalBillBoard = 4,
    /**
     * Renders particles as vertical billboards.
     */
    VerticalBillBoard = 5,
}

/**
 * Base class for VFX batches.
 */
export abstract class VFXBatch extends Mesh {
    type = 'VFXBatch';
    systems: Set<IParticleSystem>;

    settings: StoredBatchSettings;
    protected maxParticles;

    protected constructor(settings: VFXBatchSettings) {
        super();
        this.maxParticles = 1000;
        this.systems = new Set<IParticleSystem>();
        const layers = new Layers();
        layers.mask = settings.layers.mask;
        const newMat = settings.material.clone();
        newMat.defines = {};
        Object.assign(newMat.defines, settings.material.defines);
        this.settings = {
            instancingGeometry: settings.instancingGeometry,
            renderMode: settings.renderMode,
            renderOrder: settings.renderOrder,
            material: newMat,
            uTileCount: settings.uTileCount,
            vTileCount: settings.vTileCount,
            blendTiles: settings.blendTiles,
            softParticles: settings.softParticles,
            softNearFade: settings.softNearFade,
            softFarFade: settings.softFarFade,
            // r79 / P2-8：判速口径必须随 settings 一起存下来 —— SpriteBatch 建材质时读的是
            // this.settings（StoredBatchSettings），漏这一行会让 uStretchZeroSpeed 恒 0。
            stretchZeroSpeed: settings.stretchZeroSpeed,
            // r113：逐层拉伸锚点同样必须随 settings 存下来（SpriteBatch 建材质时读 this.settings）。
            stretchAnchor: settings.stretchAnchor,
        stretchAxisSign: settings.stretchAxisSign,
            layers: layers,
        };
        this.frustumCulled = false;
        this.renderOrder = this.settings.renderOrder;
    }

    addSystem(system: IParticleSystem) {
        this.systems.add(system);
    }

    removeSystem(system: IParticleSystem) {
        this.systems.delete(system);
    }

    applyDepthTexture(depthTexture: Texture | null): void {
        const uniform = (this.material as ShaderMaterial).uniforms['depthTexture'];
        if (uniform) {
            if (uniform.value !== depthTexture) {
                uniform.value = depthTexture;
                (this.material as ShaderMaterial).needsUpdate = true;
            }
        }
    }

    getVisibleSystems(): IParticleSystem[] {
        return Array.from(this.systems).filter((system) => system.emitter.visible);
    }

    private visibleSystems_: IParticleSystem[] = [];

    /**
     * Same as {@link getVisibleSystems} but reuses an internal array to avoid a per-frame allocation.
     * The returned array is only valid until the next call.
     * @internal
     */
    protected collectVisibleSystems(): IParticleSystem[] {
        const result = this.visibleSystems_;
        result.length = 0;
        for (const system of this.systems) {
            if (system.emitter.visible) result.push(system);
        }
        return result;
    }

    abstract setupBuffers(): void;
    abstract expandBuffers(target: number): void;
    abstract rebuildMaterial(): void;
    abstract update(): void;
    abstract dispose(): void;

    /*
    clone() {
        let system = this.system.clone();
        return system.emitter as any;
    }*/
}
