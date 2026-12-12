import {
    DynamicDrawUsage,
    InstancedBufferGeometry,
    InstancedInterleavedBuffer,
    InterleavedBufferAttribute,
    Object3D,
} from 'three';
import {Vector3, Quaternion, Matrix3, SpriteParticle, StretchedBillBoardSettings} from 'quarks.core';
import type {VFXBatchSettings} from './BaseBatchedRenderer';
import {RenderMode, VFXBatch} from './VFXBatch';
import {getSpriteInstanceLayout, SpriteInstanceLayout} from './BatchLayouts';

type WritableArray = {[index: number]: number; length: number};

/**
 * r84 诊断（默认关）：`?maxParts=<N>` 只让前 N 片参与合成（其余粒子的 alpha 写 0）。
 * 用途：19 片叠在同一点时无法判断"单片 mask 是否偏弱"还是"叠加方程不同"，
 * 用 N=1/2/4/8/16/25 的饱和曲线把两者分开。产品路径（不传参）逐字节不变。
 */
const DBG_MAX_PARTS = ( () => {
    if ( typeof location === 'undefined' ) return -1;
    const m = /(?:^|[?&])maxParts=(\d+)(?:[&#]|$)/.exec( location.search );
    return m ? parseInt( m[ 1 ], 10 ) : -1;
} )();

/** 均匀采样表（t∈[0,1]）线性插值；表由桥接层按 Unity 曲线烘成，长度固定。 */
function sampleTable(table: Float32Array, t: number): number {
    const n = table.length - 1;
    if (n <= 0) return table[0] ?? 0;
    const x = (t <= 0 ? 0 : t >= 1 ? 1 : t) * n;
    const i = x >= n ? n - 1 : x | 0;
    const f = x - i;
    return table[i] + (table[i + 1] - table[i]) * f;
}

/**
 * Renderer-agnostic sprite / mesh batch.
 *
 * Owns the instanced geometry and fills the interleaved per-instance buffer(s) from the CPU particle simulation every
 * frame. The concrete subclasses only build the material: {@link SpriteBatch} (WebGL / GLSL) and `WebGPUSpriteBatch`
 * (WebGPU / TSL).
 *
 * The fill loop always writes the single float32 layout of the render mode, directly into the GPU buffer. Only the
 * optional half-float layout adds a second, table driven pass that repacks the values into its float32 and float16
 * buffers, so the default path keeps one tight loop over one typed array.
 */
export abstract class BaseSpriteBatch extends VFXBatch {
    declare geometry: InstancedBufferGeometry;

    /** Per-instance layout of this batch (what is uploaded). */
    layout: SpriteInstanceLayout;
    /** Interleaved per-instance buffers, one per {@link SpriteInstanceLayout.buffers} entry. */
    instanceBuffers: InstancedInterleavedBuffer[] = [];

    /** float32 scratch in the full layout, only used when `layout` is a split (half-float) layout */
    private scratch_: Float32Array | null = null;
    /** repack table: [dstBuffer, dstOffset, srcOffset, count] per attribute of the split layout */
    private repack_: Int32Array | null = null;

    /** r240：Custom1.z 的逐粒子随机相位缓存（同一粒子终身固定，见 fill 循环注释）。 */
    private custom1Phase_ = new WeakMap<object, number>();
    /** r242：相位取值的确定性序列号（代替 Math.random，保证同 seed 同 URL 逐像素可复现）。 */
    private phaseSeq_ = 0;

    /** The first (float32) per-instance buffer. */
    get instanceBuffer(): InstancedInterleavedBuffer {
        return this.instanceBuffers[0];
    }

    protected constructor(settings: VFXBatchSettings) {
        super(settings);
        this.maxParticles = 1000;
        this.layout = getSpriteInstanceLayout(settings.renderMode);
    }

    private get fullLayout(): SpriteInstanceLayout {
        return getSpriteInstanceLayout(this.settings.renderMode);
    }

    buildExpandableBuffers(): void {
        this.instanceBuffers = this.layout.buffers.map((bufferLayout) => {
            const length = this.maxParticles * bufferLayout.stride;
            const array = bufferLayout.half ? new (globalThis as any).Float16Array(length) : new Float32Array(length);
            const buffer = new InstancedInterleavedBuffer(array, bufferLayout.stride, 1);
            buffer.setUsage(DynamicDrawUsage);
            for (const attribute of bufferLayout.attributes) {
                this.geometry.setAttribute(
                    attribute.name,
                    new InterleavedBufferAttribute(buffer, attribute.itemSize, attribute.offset)
                );
            }
            return buffer;
        });

        const full = this.fullLayout;
        if (this.layout !== full) {
            this.scratch_ = new Float32Array(this.maxParticles * full.buffers[0].stride);
            const sources = full.buffers[0].attributes;
            const table: number[] = [];
            this.layout.buffers.forEach((bufferLayout, b) => {
                for (const attribute of bufferLayout.attributes) {
                    const source = sources.find((s) => s.name === attribute.name)!;
                    table.push(b, attribute.offset, source.offset, Math.min(attribute.itemSize, source.itemSize));
                }
            });
            this.repack_ = new Int32Array(table);
        } else {
            this.scratch_ = null;
            this.repack_ = null;
        }
    }

    setupBuffers(): void {
        if (this.geometry) this.geometry.dispose();
        this.geometry = new InstancedBufferGeometry();
        // three defaults to Infinity; draw nothing until the first update() fills the buffers
        this.geometry.instanceCount = 0;
        this.geometry.setIndex(this.settings.instancingGeometry.getIndex());
        if (this.settings.instancingGeometry.hasAttribute('normal')) {
            this.geometry.setAttribute('normal', this.settings.instancingGeometry.getAttribute('normal'));
        }
        this.geometry.setAttribute('position', this.settings.instancingGeometry.getAttribute('position'));
        if (this.settings.instancingGeometry.hasAttribute('uv')) {
            this.geometry.setAttribute('uv', this.settings.instancingGeometry.getAttribute('uv'));
        }
        // Unity Mesh 渲染模式的逐顶点真值：顶点色（含美术烘进去的环形/径向 alpha）
        // 与第二套 UV（_USEUVOFFSET 的偏移源）。用独立属性名避开 three 内置 color。
        if (this.settings.instancingGeometry.hasAttribute('meshColor')) {
            this.geometry.setAttribute('meshColor', this.settings.instancingGeometry.getAttribute('meshColor'));
        }
        if (this.settings.instancingGeometry.hasAttribute('meshUv2')) {
            this.geometry.setAttribute('meshUv2', this.settings.instancingGeometry.getAttribute('meshUv2'));
        }
        this.buildExpandableBuffers();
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
    quaternion2_: Quaternion = new Quaternion();
    quaternion3_: Quaternion = new Quaternion();
    rotationMat_: Matrix3 = new Matrix3();
    rotationMat2_: Matrix3 = new Matrix3();

    update() {
        const visibleSystems = this.collectVisibleSystems();

        let particleCount = 0;
        for (let s = 0; s < visibleSystems.length; s++) {
            particleCount += visibleSystems[s].particleNum;
        }
        if (particleCount > this.maxParticles) {
            this.expandBuffers(particleCount);
        }

        const full = this.fullLayout;
        const stride = full.buffers[0].stride;
        const oOffset = full.offset.offset;
        const oRotation = full.rotation.offset;
        const oSize = full.size.offset;
        const oUvTile = full.uvTile.offset;
        const oColor = full.color.offset;
        const oCustom1 = full.custom1.offset;
        const oVelocity = full.velocity ? full.velocity.offset : -1;
        const oRotationQ = full.rotationQ ? full.rotationQ.offset : -1;
        const isMesh = this.settings.renderMode === RenderMode.Mesh;
        const array = this.scratch_ ?? (this.instanceBuffers[0].array as Float32Array);

        let index = 0;
        for (let s = 0; s < visibleSystems.length; s++) {
            const system = visibleSystems[s];
            const emitter = system.emitter as unknown as Object3D;
            if (emitter.updateMatrixWorld) {
                emitter.updateWorldMatrix(true, false);
                emitter.updateMatrixWorld(true);
            }
            const particles = system.particles;
            const particleNum = system.particleNum;
            const rotation = this.quaternion2_;
            const translation = this.vector2_;
            const scale = this.vector3_;
            system.emitter.matrixWorld.decompose(translation, rotation, scale);
            this.rotationMat_.setFromMatrix4(system.emitter.matrixWorld);

            const worldSpace = system.worldSpace;
            const emitterMatrix = system.emitter.matrixWorld.elements;
            const scaleX = Math.abs(scale.x);
            const scaleY = Math.abs(scale.y);
            const scaleZ = Math.abs(scale.z);

            // Unity Custom Data 的 Custom1（UberFXSG 拿它当 uv0.zw）：
            // x 进颜色链 ×(x+1)，y 进 erosion 阈值 remap(y−1)。桥接层按归一化寿命烘好两条表，
            // 这里逐粒子线性采样。没有表的系统写 (0,0)，等价 Unity 未启用 Custom1 流的情形。
            const c1 = (system as unknown as {
                uberfxCustom1?: {xTable: Float32Array; yTable: Float32Array; zRange?: number[]; wRange?: number[]}
            }).uberfxCustom1;

            let speedFactor = 0;
            let lengthFactor = 0;
            if (oVelocity >= 0) {
                speedFactor = (system.rendererEmitterSettings as StretchedBillBoardSettings).speedFactor;
                if (speedFactor === 0) speedFactor = 0.001; // TODO: use an another buffer
                lengthFactor = (system.rendererEmitterSettings as StretchedBillBoardSettings).lengthFactor;
            }

            for (let j = 0; j < particleNum; j++, index++) {
                const particle = particles[j] as SpriteParticle;
                const base = index * stride;

                // rotation
                if (isMesh) {
                    let q: Quaternion;
                    if (worldSpace) {
                        q = particle.rotation as Quaternion;
                    } else {
                        let parentQ;
                        if (particle.parentMatrix) {
                            parentQ = this.quaternion3_.setFromRotationMatrix(particle.parentMatrix);
                        } else {
                            parentQ = rotation;
                        }
                        q = this.quaternion_;
                        q.copy(parentQ).multiply(particle.rotation as Quaternion);
                    }
                    array[base + oRotation] = q.x;
                    array[base + oRotation + 1] = q.y;
                    array[base + oRotation + 2] = q.z;
                    array[base + oRotation + 3] = q.w;
                } else {
                    // r149：Billboard 的 3D 初始旋转。Unity 会把「已经朝向相机的面片」再按粒子旋转
                    // 转走（旋转轴取面片自身的相机对齐基），所以这里只写四元数、roll 归零，
                    // 顶点着色器在视空间绕角点做真正的 3D 旋转（透视下自然得到梯形/消失带）。
                    const r = particle.rotation as unknown;
                    // r149：用 spawn 时缓存的 Unity startRotation 姿态 —— 形状发射器/对齐环节会
                    // 覆盖 particle.rotation，缓存的这一份才是 Unity 语义上的起始旋转。
                    const sq = (particle as any).__unityStartQ;
                    if (oRotationQ >= 0 && Array.isArray(sq)) {
                        array[base + oRotationQ] = sq[0];
                        array[base + oRotationQ + 1] = sq[1];
                        array[base + oRotationQ + 2] = sq[2];
                        array[base + oRotationQ + 3] = sq[3];
                        array[base + oRotation] = 0;
                    } else if (oRotationQ >= 0 && r instanceof Quaternion) {
                        array[base + oRotationQ] = r.x;
                        array[base + oRotationQ + 1] = r.y;
                        array[base + oRotationQ + 2] = r.z;
                        array[base + oRotationQ + 3] = r.w;
                        array[base + oRotation] = 0;
                    } else {
                        array[base + oRotation] = r as number;
                        if (oRotationQ >= 0) {
                            array[base + oRotationQ] = 0;
                            array[base + oRotationQ + 1] = 0;
                            array[base + oRotationQ + 2] = 0;
                            array[base + oRotationQ + 3] = 0;
                        }
                    }
                }

                // position & size
                const position = particle.position;
                const size = particle.size;
                if (worldSpace) {
                    array[base + oOffset] = position.x;
                    array[base + oOffset + 1] = position.y;
                    array[base + oOffset + 2] = position.z;
                    array[base + oSize] = size.x;
                    array[base + oSize + 1] = size.y;
                    array[base + oSize + 2] = size.z;
                } else {
                    const e = particle.parentMatrix ? particle.parentMatrix.elements : emitterMatrix;
                    const x = position.x,
                        y = position.y,
                        z = position.z;
                    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
                    array[base + oOffset] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
                    array[base + oOffset + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
                    array[base + oOffset + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
                    if (particle.parentMatrix) {
                        array[base + oSize] = size.x;
                        array[base + oSize + 1] = size.y;
                        array[base + oSize + 2] = size.z;
                    } else {
                        array[base + oSize] = size.x * scaleX;
                        array[base + oSize + 1] = size.y * scaleY;
                        array[base + oSize + 2] = size.z * scaleZ;
                    }
                }

                // color
                const color = particle.color;
                array[base + oColor] = color.x;
                array[base + oColor + 1] = color.y;
                array[base + oColor + 2] = color.z;
                array[base + oColor + 3] = color.w;
                // 诊断：限片（见文件头 DBG_MAX_PARTS），alpha 归零即不贡献像素
                if ( DBG_MAX_PARTS >= 0 && index >= DBG_MAX_PARTS ) array[base + oColor + 3] = 0;

                array[base + oUvTile] = particle.uvTile;

                // Custom1：按寿命归一化采样（age/life 已是 0~1）
                if (c1) {
                    const lifeT = particle.life > 1e-4 ? particle.age / particle.life : 0;
                    array[base + oCustom1] = sampleTable(c1.xTable, lifeT);
                    array[base + oCustom1 + 1] = sampleTable(c1.yTable, lifeT);
                } else {
                    array[base + oCustom1] = 0;
                    array[base + oCustom1 + 1] = 0;
                }
                // r240：Custom1.z / .w —— Unity Custom1XYZW 的后半段，走 uv1.xy，是 _USEUVOFFSET
                // 时叠到主贴图 UV 上的偏移。z 为 TwoConstants(min,max) 时它是**逐粒子随机常量**
                // （idx6 实测 0.939/0.503/0.398/0.361/0.481），所以这里按粒子对象缓存一次随机值：
                // 同一粒子在整条寿命里相位固定，不同粒子错开。
                {
                    const zr = c1 && Array.isArray(c1.zRange) ? c1.zRange : null;
                    let z = 0;
                    if (zr && Math.abs(Number(zr[1]) - Number(zr[0])) > 1e-6) {
                        const cached = this.custom1Phase_.get(particle as unknown as object);
                        if (cached === undefined) {
                            const lo = Number(zr[0]) || 0;
                            const hi = Number(zr[1]) || 0;
                            // r242：相位必须可复现 —— 模拟本身是 seed 锁定的，这里用「第 N 个被首见粒子」
                            // 过一个固定整数哈希取 0..1，而不是 Math.random()。否则每次刷新相位都变，
                            // 同一 URL 两次出帧不同，像素级 A/B 的差值里会混进这份噪声（r241 就吃到了：
                            // 同参数换轴两次得到 204×247 与 219×158 两个 bbox）。
                            this.phaseSeq_ += 1;
                            const h = ((Math.imul(this.phaseSeq_ + 1, 2654435761) >>> 8) % 10000) / 10000;
                            z = lo + h * (hi - lo);
                            this.custom1Phase_.set(particle as unknown as object, z);
                        } else {
                            z = cached;
                        }
                    } else if (zr) {
                        z = Number(zr[0]) || 0;
                    }
                    array[base + oCustom1 + 2] = z;
                    array[base + oCustom1 + 3] = c1 && Array.isArray(c1.wRange) ? Number(c1.wRange[0]) || 0 : 0;
                }

                // velocity (stretched billboards)
                if (oVelocity >= 0) {
                    let vec;
                    if (worldSpace) {
                        vec = particle.velocity;
                    } else {
                        vec = this.vector_;
                        if (particle.parentMatrix) {
                            this.rotationMat2_.setFromMatrix4(particle.parentMatrix);
                            vec.copy(particle.velocity).applyMatrix3(this.rotationMat2_);
                        } else {
                            vec.copy(particle.velocity).applyMatrix3(this.rotationMat_);
                        }
                    }
                    array[base + oVelocity] = vec.x * speedFactor;
                    array[base + oVelocity + 1] = vec.y * speedFactor;
                    array[base + oVelocity + 2] = vec.z * speedFactor;
                    array[base + oVelocity + 3] = lengthFactor;
                }
            }
        }
        this.geometry.instanceCount = index;

        if (this.repack_ !== null) this.repack(index, stride);

        if (index > 0) {
            // upload only the part of the buffers that is actually used this frame
            for (let b = 0; b < this.instanceBuffers.length; b++) {
                const buffer = this.instanceBuffers[b];
                buffer.clearUpdateRanges();
                buffer.addUpdateRange(0, index * this.layout.buffers[b].stride);
                buffer.needsUpdate = true;
            }
        }
    }

    /** Copies the float32 scratch (full layout) into the buffers of the split (half-float) layout. */
    private repack(count: number, sourceStride: number) {
        const source = this.scratch_!;
        const table = this.repack_!;
        const buffers = this.layout.buffers;
        for (let t = 0; t < table.length; t += 4) {
            const b = table[t];
            const target = this.instanceBuffers[b].array as WritableArray;
            const targetStride = buffers[b].stride;
            const dstOffset = table[t + 1];
            const srcOffset = table[t + 2];
            const n = table[t + 3];
            for (let i = 0; i < count; i++) {
                const d = i * targetStride + dstOffset;
                const s = i * sourceStride + srcOffset;
                for (let k = 0; k < n; k++) target[d + k] = source[s + k];
            }
        }
    }

    dispose() {
        this.geometry.dispose();
    }
}
