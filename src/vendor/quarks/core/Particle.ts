import {Matrix4, Quaternion, Vector3, Vector4} from './math';
import {EmissionState} from './IParticleSystem';
import {LinkedList} from './util/LinkedList';
import {GeneratorMemory} from './functions';

export interface IParticle {
    /**
     * Position of the particle.
     * @type {Vector3}
     */
    position: Vector3;
    /**
     * Velocity of the particle.
     * @type {Vector3}
     */
    velocity: Vector3;
    /**
     * Age of the particle.
     * @type {number}
     */
    age: number;
    /**
     * Life duration of the particle.
     * @type {number}
     */
    life: number;
    /**
     * Size of the particle.
     * @type {Vector3}
     */
    size: Vector3;
    /**
     * Rotation of the particle.
     * @type {number | Quaternion}
     */
    rotation?: number | Quaternion;
    /**
     * UV tile index.
     * @type {number}
     */
    uvTile: number;
    /**
     * Color of the particle.
     * @type {Vector4}
     */
    color: Vector4;
    /**
     * the memory of the particle.
     */
    memory: GeneratorMemory;
    /**
     * Indicates if the particle has died.
     * @type {boolean}
     */
    get died(): boolean;
}

export interface Particle extends IParticle {
    /**
     * Speed modifier of the particle.
     * @type {number}
     */
    speedModifier: number;
    /**
     * Emission state of the particle.
     * @type {EmissionState}
     */
    emissionState?: EmissionState;
    /**
     * Parent matrix for transformation.
     * @type {Matrix4}
     */
    parentMatrix?: Matrix4;
    /**
     * Initial speed of the particle.
     * @type {number}
     */
    startSpeed: number;
    /**
     * Initial color of the particle.
     * @type {Vector4}
     */
    startColor: Vector4;
    /**
     * Initial size of the particle.
     * @type {Vector3}
     */
    startSize: Vector3;

    reset(): void;
}

/**
 * Particle implementation for node-based particle systems.
 */
export class NodeParticle implements IParticle {
    /**
     * Position of the particle.
     * @type {Vector3}
     */
    position: Vector3 = new Vector3();
    /**
     * Velocity of the particle.
     * @type {Vector3}
     */
    velocity: Vector3 = new Vector3();
    /**
     * Age of the particle.
     * @type {number}
     */
    age = 0;
    /**
     * Life duration of the particle.
     * @type {number}
     */
    life = 1;
    /**
     * Size of the particle.
     * @type {Vector3}
     */
    size : Vector3 = new Vector3();
    /**
     * Angular velocity of the particle.
     * @type {number | Quaternion}
     */
    angularVelocity?: number | Quaternion;
    /**
     * Rotation of the particle.
     * @type {number | Quaternion}
     */
    rotation: number | Quaternion = 0;
    /**
     * Color of the particle.
     * @type {Vector4}
     */
    color: Vector4 = new Vector4(1, 1, 1, 1);
    /**
     * UV tile index.
     * @type {number}
     */
    uvTile = 0;

    /**
     * Indicates if the particle has died.
     * @type {boolean}
     */
    get died() {
        return this.age >= this.life;
    }

    /**
     * Resets the particle properties to initial values.
     */
    reset() {
        this.memory.length = 0;
        this.position.set(0, 0, 0);
        this.velocity.set(0, 0, 0);
        this.age = 0;
        this.life = 1;
        this.size.set(1, 1, 1);
        this.rotation = 0;
        this.color.set(1, 1, 1, 1);
        this.uvTile = 0;
    }

    memory = [];
}

/**
 * Particle implementation for sprite-based particle.
 */
export class SpriteParticle implements Particle {
    /**
     * Parent matrix for transformation.
     * @type {Matrix4}
     */
    parentMatrix?: Matrix4;
    /**
     * Initial speed of the particle.
     * @type {number}
     */
    startSpeed = 0;
    /**
     * Initial color of the particle.
     * @type {Vector4}
     */
    startColor: Vector4 = new Vector4();
    /**
     * Initial size of the particle.
     * @type {Vector3}
     */
    startSize: Vector3 = new Vector3(1, 1, 1);
    /**
     * Position of the particle.
     * @type {Vector3}
     */
    position: Vector3 = new Vector3();
    /**
     * Velocity of the particle.
     * @type {Vector3}
     */
    velocity: Vector3 = new Vector3();
    /**
     * Age of the particle.
     * @type {number}
     */
    age = 0;
    /**
     * Life duration of the particle.
     * @type {number}
     */
    life = 1;
    /**
     * Size of the particle.
     * @type {Vector3}
     */
    size = new Vector3(1, 1, 1);
    /**
     * Speed modifier of the particle.
     * @type {number}
     */
    speedModifier = 1;
    // extra properties
    /**
     * Angular velocity of the particle.
     * @type {number | Quaternion}
     */
    angularVelocity?: number | Quaternion;
    // GPU properties
    /**
     * Rotation of the particle.
     * @type {number | Quaternion}
     */
    rotation: number | Quaternion = 0;
    /**
     * Color of the particle.
     * @type {Vector4}
     */
    color: Vector4 = new Vector4();
    /**
     * UV tile index.
     * @type {number}
     */
    uvTile = 0;

    /**
     * Indicates if the particle has died.
     * @type {boolean}
     */
    get died() {
        return this.age >= this.life;
    }

    reset() {
        this.memory.length = 0;
    }

    memory = [];
}

export class RecordState {
    /**
     * Creates a new record state.
     * @param {Vector3} position - The position of the particle.
     * @param {number} size - The size of the particle.
     * @param {Vector4} color - The color of the particle.
     * @param {number} ageAt - 该采样点记录时的粒子年龄（秒），供按秒裁剪使用。
     */
    constructor(
        public position: Vector3,
        public size: number,
        public color: Vector4,
        public ageAt = 0
    ) {}
}

/**
 * Particle implementation for trail-based particles.
 */
export class TrailParticle implements Particle {
    /**
     * Parent matrix for transformation.
     * @type {Matrix4}
     */
    parentMatrix?: Matrix4;
    /**
     * Initial speed of the particle.
     * @type {number}
     */
    startSpeed = 0;
    /**
     * Initial color of the particle.
     * @type {Vector4}
     */
    startColor: Vector4 = new Vector4();
    /**
     * Initial size of the particle.
     * @type {Vector3}
     */
    startSize: Vector3 = new Vector3(1,1,1);
    /**
     * Position of the particle.
     * @type {Vector3}
     */
    position: Vector3 = new Vector3();
    /**
     * Local position of the particle.
     * @type {Vector3}
     */
    localPosition?: Vector3;
    /**
     * Velocity of the particle.
     * @type {Vector3}
     */
    velocity: Vector3 = new Vector3();
    /**
     * Age of the particle.
     * @type {number}
     */
    age = 0;
    /**
     * Life duration of the particle.
     * @type {number}
     */
    life = 1;
    /**
     * Size of the particle.
     * @type {Vector3}
     */
    size = new Vector3(1,1,1);
    /**
     * Length of the trail.
     * @type {number}
     */
    length = 100;
    /**
     * Captured at spawn: the base (unscaled) trail length. Used by
     * TrailSettings.sizeAffectsLifetime to recompute `length` every frame as
     * `baseLength * (particle.size.y / particle.startSize.y)`.
     * @type {number}
     */
    baseLength = 100;
    /**
     * Unity TrailModule.time（秒）。>0 时拖尾按「年龄差 > trailLengthSec」裁剪采样点，
     * 与 Unity 的秒语义一致；此时 `length`（样本数）不再作为上限，只保留一个硬上限
     * 防止极小步长下无界增长。0 表示退回旧的样本数口径。
     * @type {number}
     */
    lengthSec = 0;
    /**
     * 出生时记录的 trailLengthSec 基值，供 sizeAffectsLifetime 逐帧比例缩放。
     * @type {number}
     */
    baseLengthSec = 0;
    /**
     * Speed modifier of the particle.
     * @type {number}
     */
    speedModifier = 1;

    // GPU properties
    /**
     * Color of the particle.
     * @type {Vector4}
     */
    color: Vector4 = new Vector4();
    /**
     * Previous states of the particle.
     * @type {LinkedList<RecordState>}
     */
    previous: LinkedList<RecordState> = new LinkedList<RecordState>();
    /**
     * UV tile index.
     * @type {number}
     */
    uvTile = 0;

    /**
     * Updates the particle state.
     */
    update() {
        if (this.age <= this.life) {
            this.previous.push(new RecordState(this.position.clone(), this.size.x, this.color.clone(), this.age));
        } else {
            if (this.previous.length > 0) {
                this.previous.dequeue();
            }
        }
        if (this.lengthSec > 0) {
            // Unity TrailModule.time 是秒：最旧采样点只要「当前年龄 - 记录年龄」超过
            // trailLengthSec 就出队。这样拖尾的世界长度 = 速度 × 秒数，与模拟步长无关
            // （旧的样本数口径在 1/30 快进时会变成 2 秒，导致拖尾长度翻倍）。
            while (this.previous.length > 1) {
                const head = this.previous.front();
                if (!head || this.age - head.ageAt <= this.lengthSec) break;
                this.previous.dequeue();
            }
            // 硬上限：拖动时间轴时步长很小时避免无界增长（1s @1/240 = 240 点，留足余量）。
            while (this.previous.length > 1024) {
                this.previous.dequeue();
            }
        } else {
            while (this.previous.length > this.length) {
                this.previous.dequeue();
            }
        }
    }

    /**
     * Indicates if the particle has died.
     * @type {boolean}
     */
    get died() {
        return this.age >= this.life;
    }

    /**
     * Resets the particle properties and clears the previous states.
     */
    reset() {
        this.memory.length = 0;
        this.previous.clear();
    }

    memory = [];
}
