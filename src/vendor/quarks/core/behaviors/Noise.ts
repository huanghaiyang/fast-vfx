import {Behavior} from './Behavior';
import {Particle} from '../Particle';
import {Quaternion, Vector3} from '../math';
import SimplexNoise from '../util/SimplexNoise';
import {ConstantValue, FunctionValueGenerator, ValueGenerator, ValueGeneratorFromJSON} from '../functions';
import {randomInt} from '../util/MathUtil';
import { combinedSeed } from '../../../../core/rng';

const generators: Array<SimplexNoise> = [];
const tempV = new Vector3();
const tempQ = new Quaternion();

/**
 * Apply noise to particles.
 */
export class Noise implements Behavior {
    type = 'Noise';
    duration = 0;

    /** 多倍频迭代数（Unity noise.octaveCount） */
    octaveCount = 1;
    /** 倍频振幅衰减（Unity noise.octaveMultiplier） */
    octaveMultiplier = 0.5;
    /** 倍频频率倍率（Unity noise.octaveScale） */
    octaveScale = 2;
    /** 随生命期衰减噪声强度（Unity noise.damping） */
    damping = true;
    /** 噪声坐标滚动速度（Unity noise.scrollSpeed，标量口径） */
    scrollSpeed = 0;
    /** 行为内累计时间（滚动坐标用） */
    elapsed = 0;

    constructor(
        public frequency: FunctionValueGenerator | ValueGenerator,
        public power: FunctionValueGenerator | ValueGenerator,
        public positionAmount: FunctionValueGenerator | ValueGenerator = new ConstantValue(1),
        public rotationAmount: FunctionValueGenerator | ValueGenerator = new ConstantValue(0)
    ) {
        if (generators.length === 0) {
            // 排列表必须种子化：默认构造走 Math.random，跨进程不可复现。
            const base = combinedSeed('quarks-noise-generators') ?? 0;
            for (let i = 0; i < 100; i++) {
                generators.push(new SimplexNoise((base + i * 1013904223) >>> 0));
            }
        }
    }

    initialize(particle: Particle): void {
        (particle as any).lastPosNoise = new Vector3();
        if (typeof particle.rotation === 'number') {
            (particle as any).lastRotNoise = 0;
        } else {
            (particle as any).lastRotNoise = new Quaternion();
        }
        (particle as any).generatorIndex = [randomInt(0, 100), randomInt(0, 100), randomInt(0, 100), randomInt(0, 100)];
        this.positionAmount.startGen(particle.memory);
        this.rotationAmount.startGen(particle.memory);
        this.frequency.startGen(particle.memory);
        this.power.startGen(particle.memory);
    }

    update(particle: Particle, delta: number): void {
        const t01 = particle.age / particle.life;
        let frequency = this.frequency.genValue(particle.memory, t01);
        let power = this.power.genValue(particle.memory, t01);
        let positionAmount = this.positionAmount.genValue(particle.memory, t01);
        let rotationAmount = this.rotationAmount.genValue(particle.memory, t01);
        // Damping：噪声强度随生命期淡出（Unity damping 开关）。
        if (this.damping) power *= Math.max(0, 1 - t01);
        if (positionAmount > 0 && (particle as any).lastPosNoise !== undefined) {
            particle.position.sub((particle as any).lastPosNoise);
            const octaves = Math.max(1, Math.min(6, Math.round(this.octaveCount)));
            let amp = 1;
            let nx = 0;
            let ny = 0;
            let nz = 0;
            let norm = 0;
            for (let o = 0; o < octaves; o++) {
                const y = particle.age * frequency * (this.octaveScale ** o) + this.elapsed * this.scrollSpeed;
                nx += generators[(particle as any).generatorIndex[0]].noise2D(o * 1.7, y) * amp;
                ny += generators[(particle as any).generatorIndex[1]].noise2D(o * 2.3, y) * amp;
                nz += generators[(particle as any).generatorIndex[2]].noise2D(o * 3.1, y) * amp;
                norm += amp;
                amp *= this.octaveMultiplier;
            }
            nx /= norm; ny /= norm; nz /= norm;
            tempV.set(nx * power * positionAmount, ny * power * positionAmount, nz * power * positionAmount);
            particle.position.add(tempV);
            (particle as any).lastPosNoise.copy(tempV);
        }

        if (rotationAmount > 0 && (particle as any).lastRotNoise !== undefined) {
            if (typeof particle.rotation === 'number') {
                particle.rotation -= (particle as any).lastRotNoise;
                particle.rotation +=
                    generators[(particle as any).generatorIndex[3]].noise2D(0, particle.age * frequency) *
                    Math.PI *
                    power *
                    rotationAmount;
            } else {
                ((particle as any).lastRotNoise as Quaternion).invert();
                (particle.rotation as Quaternion).multiply((particle as any).lastRotNoise);
                tempQ
                    .set(
                        generators[(particle as any).generatorIndex[0]].noise2D(0, particle.age * frequency) *
                            power *
                            rotationAmount,
                        generators[(particle as any).generatorIndex[1]].noise2D(0, particle.age * frequency) *
                            power *
                            rotationAmount,
                        generators[(particle as any).generatorIndex[2]].noise2D(0, particle.age * frequency) *
                            power *
                            rotationAmount,
                        generators[(particle as any).generatorIndex[3]].noise2D(0, particle.age * frequency) *
                            power *
                            rotationAmount
                    )
                    .normalize();
                (particle.rotation as Quaternion).multiply(tempQ);
                (particle as any).lastRotNoise.copy(tempQ);
            }
        }
    }

    toJSON(): any {
        return {
            type: this.type,
            frequency: this.frequency.toJSON(),
            power: this.power.toJSON(),
            positionAmount: this.positionAmount.toJSON(),
            rotationAmount: this.rotationAmount.toJSON(),
        };
    }

    frameUpdate(delta: number): void {
        this.duration += delta;
        // 世界时钟只在帧级推进一次；update() 是逐粒子调用的，在那里累加会把速率放大到「粒子数」倍。
        this.elapsed += delta;
    }

    static fromJSON(json: any): Behavior {
        return new Noise(
            ValueGeneratorFromJSON(json.frequency),
            ValueGeneratorFromJSON(json.power),
            ValueGeneratorFromJSON(json.positionAmount),
            ValueGeneratorFromJSON(json.rotationAmount)
        );
    }

    clone(): Behavior {
        return new Noise(
            this.frequency.clone(),
            this.power.clone(),
            this.positionAmount.clone(),
            this.rotationAmount.clone()
        );
    }

    /** restart/seek 重放时清掉行为内累计时钟；否则二次 renderFrame 重放后 elapsed 残留增长，噪声坐标偏移导致同帧不幂等。 */
    reset(): void {
        this.elapsed = 0;
        this.duration = 0;
    }
}
