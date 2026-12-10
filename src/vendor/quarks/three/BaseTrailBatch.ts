import {
    BufferAttribute,
    BufferGeometry,
    DynamicDrawUsage,
    InterleavedBuffer,
    InterleavedBufferAttribute,
    Object3D,
} from 'three';
import {Quaternion, RecordState, TrailParticle, Vector3} from 'quarks.core';
import type {VFXBatchSettings} from './BaseBatchedRenderer';
import {VFXBatch} from './VFXBatch';
import {TRAIL_VERTEX_LAYOUT} from './BatchLayouts';

/** 线性采样一条长度 N 的寿命表（与 BaseSpriteBatch 的 Custom1 采样同口径）。 */
function sampleTable(table: Float32Array, t: number): number {
    const n = table.length - 1;
    if (n <= 0) return table[0] ?? 0;
    const x = (t <= 0 ? 0 : t >= 1 ? 1 : t) * n;
    const i = x >= n ? n - 1 : x | 0;
    const f = x - i;
    return table[i] + (table[i + 1] - table[i]) * f;
}

/** 桥接层烘焙的逐点拖尾形状（Unity TrailModule：widthOverTrail / colorOverTrail）。 */
export interface TrailShapeLut {
    /** 宽度倍率，t=0 头部（最新点）→ t=1 尾部（最旧点）。 */
    width?: number[];
    /** RGBA 颜色倍率，stride 4，t 方向同 width。 */
    color?: number[];
    /** Unity TrailModule.sizeAffectsWidth（默认 true）。false 时宽度基数为 1。 */
    sizeAffectsWidth?: boolean;
    /** Unity TrailModule.inheritParticleColor（默认 true）。false 时基色为白。 */
    inheritColor?: boolean;
}

/** 线性插值采样定长 LUT（count = 采样点数，t 夹到 0..1）。 */
function lutSample(lut: number[], count: number, t: number): number {
    if (count <= 0) return 1;
    if (count === 1) return lut[0];
    const x = (t < 0 ? 0 : t > 1 ? 1 : t) * (count - 1);
    const i0 = x | 0;
    if (i0 >= count - 1) return lut[count - 1];
    const a = lut[i0];
    return a + (lut[i0 + 1] - a) * (x - i0);
}

/**
 * Renderer-agnostic trail batch.
 *
 * Builds the trail ribbon geometry on the CPU into one interleaved vertex buffer
 * (position, previous, next, side, width, uv, color) and an index buffer. 16 bit indices are used
 * while the vertex capacity allows it, which halves index upload bandwidth for typical scenes.
 * Concrete subclasses only build the material: {@link TrailBatch} (WebGL / GLSL) and
 * `WebGPUTrailBatch` (WebGPU / TSL).
 */
export abstract class BaseTrailBatch extends VFXBatch {
    declare geometry: BufferGeometry;

    /** Interleaved per-vertex buffer. */
    vertexBuffer!: InterleavedBuffer;
    /** Index buffer (Uint16Array or Uint32Array depending on capacity). */
    indexBuffer!: BufferAttribute;

    protected constructor(settings: VFXBatchSettings) {
        super(settings);
        this.maxParticles = 10000;
    }

    setupBuffers(): void {
        if (this.geometry) this.geometry.dispose();
        this.geometry = new BufferGeometry();
        // three defaults to an infinite draw range; draw nothing until the first update() fills the buffers
        this.geometry.setDrawRange(0, 0);

        const vertexCapacity = this.maxParticles * 2;
        const indexArray =
            vertexCapacity <= 65536 ? new Uint16Array(this.maxParticles * 6) : new Uint32Array(this.maxParticles * 6);
        this.indexBuffer = new BufferAttribute(indexArray, 1);
        this.indexBuffer.setUsage(DynamicDrawUsage);
        this.geometry.setIndex(this.indexBuffer);

        const layout = TRAIL_VERTEX_LAYOUT;
        this.vertexBuffer = new InterleavedBuffer(new Float32Array(vertexCapacity * layout.stride), layout.stride);
        this.vertexBuffer.setUsage(DynamicDrawUsage);
        for (const attribute of layout.attributes) {
            this.geometry.setAttribute(
                attribute.name,
                new InterleavedBufferAttribute(this.vertexBuffer, attribute.itemSize, attribute.offset)
            );
        }
    }

    expandBuffers(target: number): void {
        while (target >= this.maxParticles) {
            this.maxParticles *= 2;
        }
        this.setupBuffers();
    }

    vector_: Vector3 = new Vector3();
    vector2_: Vector3 = new Vector3();
    vector3_: Vector3 = new Vector3();
    quaternion_: Quaternion = new Quaternion();

    update() {
        let index = 0;
        let triangles = 0;

        let particleCount = 0;
        const visibleSystems = this.collectVisibleSystems();
        for (let s = 0; s < visibleSystems.length; s++) {
            const system = visibleSystems[s];
            for (let j = 0; j < system.particleNum; j++) {
                particleCount += (system.particles[j] as TrailParticle).previous.length * 2;
            }
        }
        if (particleCount > this.maxParticles) {
            this.expandBuffers(particleCount);
        }

        const layout = TRAIL_VERTEX_LAYOUT;
        const stride = layout.stride;
        const oPosition = layout.position;
        const oPrevious = layout.previous;
        const oNext = layout.next;
        const oSide = layout.side;
        const oWidth = layout.width;
        const oUv = layout.uv;
        const oColor = layout.color;
        const oCustom1 = layout.custom1;
        const array = this.vertexBuffer.array as Float32Array;
        const indices = this.indexBuffer.array as Uint16Array | Uint32Array;

        const uTileCount = this.settings.uTileCount;
        const vTileCount = this.settings.vTileCount;
        const tileWidth = 1 / uTileCount;
        const tileHeight = 1 / vTileCount;

        // Unity TrailModule 的逐点语义（桥接层按真值轨烘焙成 LUT，见 quarksBridge 的
        // trailsGate 段）：宽度沿长度按 widthOverTrail 倍率变化，颜色沿长度按 colorOverTrail
        // 渐变。t=0 在头部（最新点，贴着粒子），t=1 在尾部（最旧点）——Unity 的求值方向。
        // 没有烘焙数据时行为与旧版完全一致（倍率恒 1、宽度取粒子尺寸、颜色取粒子色）。
        const trailShape = (this.settings.material as any)?.userData?.trailShape as TrailShapeLut | undefined;
        const shapeW = trailShape?.width && trailShape.width.length > 1 ? trailShape.width : null;
        const shapeWn = shapeW ? shapeW.length : 0;
        const shapeC = trailShape?.color && trailShape.color.length >= 8 ? trailShape.color : null;
        const shapeCn = shapeC ? shapeC.length / 4 : 0;
        const widthFromSize = !(trailShape && trailShape.sizeAffectsWidth === false);
        const inheritColor = !(trailShape && trailShape.inheritColor === false);
        // Unity TrailModule.textureScale（Stretch 模式下乘在 uv 上；缺省 1,1）。
        const ts = trailShape && (trailShape as any).textureScale
        const texScaleU = ts && Number.isFinite(ts[0]) ? ts[0] : 1
        const texScaleV = ts && Number.isFinite(ts[1]) ? ts[1] : 1

        for (let s = 0; s < visibleSystems.length; s++) {
            const system = visibleSystems[s];
            const emitter = system.emitter as unknown as Object3D;
            if (emitter.updateMatrixWorld) {
                emitter.updateWorldMatrix(true, false);
                emitter.updateMatrixWorld(true);
            }
            const rotation = this.quaternion_;
            const translation = this.vector2_;
            const scale = this.vector3_;
            system.emitter.matrixWorld.decompose(translation, rotation, scale);
            const objectScale = (Math.abs(scale.x) + Math.abs(scale.y) + Math.abs(scale.z)) / 3;

            const worldSpace = system.worldSpace;
            const emitterMatrix = system.emitter.matrixWorld.elements;
            const particles = system.particles;
            const particleNum = system.particleNum;

            for (let j = 0; j < particleNum; j++) {
                const particle = particles[j] as TrailParticle;
                const col = particle.uvTile % vTileCount;
                const row = Math.floor(particle.uvTile / vTileCount + 0.001);
                const e = worldSpace ? null : particle.parentMatrix ? particle.parentMatrix.elements : emitterMatrix;
                const widthScale = worldSpace || particle.parentMatrix ? 1 : objectScale;
                const trailLength = particle.previous.length;
                // r135：Custom1（Unity uv0.zw）逐粒子取自系统级寿命表（与精灵批次同源）。
                // 整条 ribbon 共用发射粒子的值：Unity 的 Custom1 在该材质是 TwoConstants
                // （逐粒子常量），沿长度不变化，所以逐点同一值是正确语义，不是近似。
                const c1 = (system as unknown as {uberfxCustom1?: {xTable: Float32Array; yTable: Float32Array}})
                    .uberfxCustom1;
                let c1x = 0;
                let c1y = 0;
                if (c1) {
                    const lifeT = particle.life > 1e-4 ? particle.age / particle.life : 0;
                    c1x = sampleTable(c1.xTable, lifeT);
                    c1y = sampleTable(c1.yTable, lifeT);
                }

                const iter = particle.previous.values();
                let curIter = iter.next();
                let previous: RecordState = curIter.value as RecordState;
                let current: RecordState = previous;
                if (!curIter.done) curIter = iter.next();
                let next: RecordState;
                if (curIter.value !== undefined) {
                    next = curIter.value;
                } else {
                    next = current;
                }
                for (let i = 0; i < trailLength; i++, index += 2) {
                    const b0 = index * stride;
                    const b1 = b0 + stride;

                    writePoint(array, b0 + oPosition, b1 + oPosition, current.position, e);
                    writePoint(array, b0 + oPrevious, b1 + oPrevious, previous.position, e);
                    writePoint(array, b0 + oNext, b1 + oNext, next.position, e);

                    array[b0 + oSide] = 1;
                    array[b1 + oSide] = -1;

                    // 沿拖尾归一化位置：i=0 是最旧点（尾部），i=trailLength-1 是最新点（头部）。
                    const tt = trailLength > 1 ? (trailLength - 1 - i) / (trailLength - 1) : 0;
                    const widthMul = shapeW ? lutSample(shapeW, shapeWn, tt) : 1;
                    const width = (widthFromSize ? current.size : 1) * widthScale * widthMul;
                    array[b0 + oWidth] = width;
                    array[b1 + oWidth] = width;

                    // 沿拖尾 uv：Unity TrailModule.textureMode=Stretch 时，
                    //   uv.x = 归一化长度 × textureScale.x（0 → 头部，1 → 尾部），
                    //   uv.y = 横向 0/1 × textureScale.y。
                    // 真值来自 UvProbe：idx4 `textureScale=[2,2]` 时探针 A(=uv0.x) 在 u>1 段被 saturate 成 1，
                    // 实测 min 0.043 / mean 0.801 —— 若按 0..1 铺开不会出现这种「贴 1 饱和」的分布。
                    // 不乘这个 scale 会与 Unity 采样域差 2×（再叠主体 ST 0.5 就正好差一半）。
                    let u = (i / trailLength + col) * tileWidth;
                    let v0 = (vTileCount - row - 1) * tileHeight;
                    let v1 = (vTileCount - row) * tileHeight;
                    if (texScaleU !== 1 || texScaleV !== 1) {
                        u *= texScaleU;
                        v0 *= texScaleV;
                        v1 *= texScaleV;
                    }
                    array[b0 + oUv] = u;
                    array[b0 + oUv + 1] = v0;
                    array[b1 + oUv] = u;
                    array[b1 + oUv + 1] = v1;

                    const color = current.color;
                    // colorOverTrail：沿长度叠乘的 RGBA 倍率（无烘焙数据时恒 1）
                    let mr = 1;
                    let mg = 1;
                    let mb = 1;
                    let ma = 1;
                    if (shapeC) {
                        const x = (tt < 0 ? 0 : tt > 1 ? 1 : tt) * (shapeCn - 1);
                        const i0 = x | 0;
                        const last = i0 >= shapeCn - 1;
                        const i1 = last ? shapeCn - 1 : i0 + 1;
                        const f = last ? 0 : x - i0;
                        const o0 = i0 * 4;
                        const o1 = i1 * 4;
                        mr = shapeC[o0] + (shapeC[o1] - shapeC[o0]) * f;
                        mg = shapeC[o0 + 1] + (shapeC[o1 + 1] - shapeC[o0 + 1]) * f;
                        mb = shapeC[o0 + 2] + (shapeC[o1 + 2] - shapeC[o0 + 2]) * f;
                        ma = shapeC[o0 + 3] + (shapeC[o1 + 3] - shapeC[o0 + 3]) * f;
                    }
                    // inheritParticleColor=false 时拖尾不继承粒子色，基色为白（Unity 语义）
                    const r = (inheritColor ? color.x : 1) * mr;
                    const g = (inheritColor ? color.y : 1) * mg;
                    const b = (inheritColor ? color.z : 1) * mb;
                    const a = (inheritColor ? color.w : 1) * ma;
                    array[b0 + oColor] = r;
                    array[b0 + oColor + 1] = g;
                    array[b0 + oColor + 2] = b;
                    array[b0 + oColor + 3] = a;
                    array[b1 + oColor] = r;
                    array[b1 + oColor + 1] = g;
                    array[b1 + oColor + 2] = b;
                    array[b1 + oColor + 3] = a;

                    array[b0 + oCustom1] = c1x;
                    array[b0 + oCustom1 + 1] = c1y;
                    array[b1 + oCustom1] = c1x;
                    array[b1 + oCustom1 + 1] = c1y;

                    if (i + 1 < trailLength) {
                        const t = triangles * 3;
                        indices[t] = index;
                        indices[t + 1] = index + 1;
                        indices[t + 2] = index + 2;
                        indices[t + 3] = index + 2;
                        indices[t + 4] = index + 1;
                        indices[t + 5] = index + 3;
                        triangles += 2;
                    }
                    previous = current;
                    current = next;
                    if (!curIter.done) {
                        curIter = iter.next();
                        if (curIter.value !== undefined) {
                            next = curIter.value;
                        }
                    }
                }
            }
        }

        this.vertexBuffer.clearUpdateRanges();
        this.vertexBuffer.addUpdateRange(0, index * stride);
        this.vertexBuffer.needsUpdate = true;

        this.indexBuffer.clearUpdateRanges();
        this.indexBuffer.addUpdateRange(0, triangles * 3);
        this.indexBuffer.needsUpdate = true;

        this.geometry.setDrawRange(0, triangles * 3);
    }

    dispose() {
        this.geometry.dispose();
    }
}

/**
 * Writes the (optionally transformed) point into two consecutive vertices (both ribbon sides).
 */
function writePoint(
    array: Float32Array,
    o0: number,
    o1: number,
    p: {x: number; y: number; z: number},
    e: ArrayLike<number> | null
) {
    let x = p.x,
        y = p.y,
        z = p.z;
    if (e !== null) {
        const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
        const tx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
        const ty = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
        const tz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
        x = tx;
        y = ty;
        z = tz;
    }
    array[o0] = x;
    array[o0 + 1] = y;
    array[o0 + 2] = z;
    array[o1] = x;
    array[o1 + 1] = y;
    array[o1 + 2] = z;
}
