# Character Speed Buff Loop — 字段级溯源审计（新口径：runtime doc ↔ api raw）

- api raw: `public\unity-presets\unity-api\1_character_speed_buff_loop.json`（ParticleSystem 探针导出）
- runtime doc: `apiRawToRuntimeDoc(apiRaw, indexes)` 内存转换产出，未读 effects/*.vfx.json
- 对象数：11；api 系统数：11
- 状态统计：一致 1779 / 派生 104 / 无出处 22

> **一致** = api 同名字段数值相等（容差 1e-3）；**差异** = api 有字段但数值不等；**派生** = 转换器文档化公式换算；**无出处** = api/探针均无对应字段（前端 schema 遗留槽或中立默认值）。

## 1) Character Speed Buff Loop

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 0 | 0 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 5 | 5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 5 | 5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 5 | 5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | false | false | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 5 | 5 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 5 | 5 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 5 | 5 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | true | true | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 0.5 | 0.5 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## DefaultHDParticleMaterial

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 5 | 5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 5 | 5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 5 | 5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 5 | 5 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 5 | 5 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 5 | 5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 5 | 5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 5 | 5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 5 | 5 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 5 | 5 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## Radial_Flare2_add

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 50 | 50 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 0.2 | 0.2 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 0.3 | 0.3 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 10 | 10 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | sphere | Sphere | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 0.85 | 0.85 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [-90, 0, 0] | [-90, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 1 | 1 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | -0.6 | -0.6 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 0.03 | 0.03 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0.02 | 0.02 | `s.size(min)` | ✅ 一致 |  |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.4013, 0.5422, 0.6698, 1] | [0.4013, 0.5422, 0.6698, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.260639, 1,0.728725, 0,1] | [0,0, 1,0.260639, 1,0.728725, 0,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 1 | 1 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 3 | 3 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [1, 1] | [1, 1] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | Radial_Flare2_add | Radial_Flare2_add | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | flare1_flare2 | flare1_flare2 | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [0, 0, 0, 1] | [0, 0, 0, 1] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [2.4398, 2.4398, 2.4398] | [2.4398, 2.4398, 2.4398] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [2.1038, 1.0935, 0.6285] | [2.1038, 1.0935, 0.6285] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [0.7075, 0.0846, 0.1161] | [0.7075, 0.0846, 0.1161] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 0.33 | 0.33 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 1 | 1 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [0, 0] | [0, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_DISABLE_SSR_TRANSPARENT,_ENABLE_FOG_ON_TRANSPARENT,_NORMALMAP_TANGENT_SPACE,_TRANSPARENT_WRITES_MOTION_VEC | _SURFACE_TYPE_TRANSPARENT,_DISABLE_SSR_TRANSPARENT,_ENABLE_FOG_ON_TRANSPARENT,_NORMALMAP_TANGENT_SPACE,_TRANSPARENT_WRITES_MOTION_VEC | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [2.4398, 2.4398, 2.4398] | [2.4398, 2.4398, 2.4398] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | random/TwoConstants keys=0 src=api | mode=3 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | random/TwoConstants keys=0 src=api | mode=3 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | random/TwoConstants keys=0 src=api | mode=3 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | random/TwoConstants keys=0 src=api | mode=3 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | minmax/Curve keys=2 src=api | mode=1 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | random/TwoConstants keys=0 src=api | mode=3 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Curve | Curve | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 50 | 50 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 2 | 2 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Curve | Curve | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 2 | 2 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 2 | 2 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0.726, 0] | [0, 0.726, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0.726, 0] | [0, 0.726, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## FuzzAlpha

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 0 | 0 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 10 | 10 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 10 | 10 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 10 | 10 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 6 | 6 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.3804, 0.4863, 0.5647, 0.1765] | [0.3804, 0.4863, 0.5647, 0.1765] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.082216, 1,0.858503, 0,1] | [0,0, 1,0.082216, 1,0.858503, 0,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 2 | 2 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 25 | 25 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [1, 1] | [1, 1] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | FuzzAlpha | FuzzAlpha | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Default-Particle | Default-Particle | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [0, 0, 0, 1] | [0, 0, 0, 1] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [1, 0.4448, 0] | [1, 0.4448, 0] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [1, 0, 0] | [1, 0, 0] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 0 | 0 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 10 | 10 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [0, 0] | [0, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_DOUBLESIDED_ON | _SURFACE_TYPE_TRANSPARENT,_DOUBLESIDED_ON | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Constant | Constant | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 1 | 1 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 0 | 0 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Constant | Constant | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 1 | 1 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 0 | 0 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## FuzzAlpha_Soft

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 0 | 0 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 10 | 10 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 10 | 10 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 10 | 10 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 3 | 3 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.3818, 0.4849, 0.566, 0.1765] | [0.3818, 0.4849, 0.566, 0.1765] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.078019, 1,0.858503, 0,1] | [0,0, 1,0.078019, 1,0.858503, 0,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [1, 1] | [1, 1] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | FuzzAlpha_Soft | FuzzAlpha_Soft | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Default-Particle | Default-Particle | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [0, 0, 0, 1] | [0, 0, 0, 1] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [1, 0.4448, 0] | [1, 0.4448, 0] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [1, 0, 0] | [1, 0, 0] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 1 | 1 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 10 | 10 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [0, 0] | [0, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DOUBLESIDED_ON | _SURFACE_TYPE_TRANSPARENT,_USESOFTALPHA,_DOUBLESIDED_ON | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Constant | Constant | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 1 | 1 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 0 | 0 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Constant | Constant | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 1 | 1 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 0 | 0 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 1, 0] | [0, 1, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 1, 0] | [0, 1, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## 1

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 0.0001 | 0.0001 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 0.0001 | 0.0001 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 0.05 | 0.05 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | false | false | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 5 | 5 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | true | true | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 0.5 | 0.5 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## DefaultHDParticleMaterial

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 5 | 5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 5 | 5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 5 | 5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 5 | 5 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 5 | 5 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 5 | 5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 5 | 5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 5 | 5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | cone | Cone | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 1 | 1 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 5 | 5 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 5 | 5 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [1, 1, 1, 1] | [1, 1, 1, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [1,0, 1,1] | [1,0, 1,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 材质 | mat.name | — | — | `mat.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.texName | — | — | `mat.tex` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaTexId | — | — | `mat.alphaOverride.name` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.channel | — | — | `mat.c_MainTextureChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaCh | — | — | `mat.c_MainAlphaChannel` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.white | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.mid | — | — | `mat.c_MidColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.ramp.last | — | — | `mat.c_LastColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.softFade | 1 | — | `mat.f_SoftFadeFactor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendSrc | — | — | `mat.f_SrcBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.blendDst | — | — | `mat.f_DstBlend` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.pan | — | — | `mat.pan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.alphaOvPan | — | — | `mat.alphaOverridePan` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.kw |  | — | `mat.kw` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 材质 | mat.hdrWhite | — | — | `mat.c_WhiteColor` | 🔁 派生 | api 未挂材质 → 内置 Default-Particle 回退 |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | constant/Constant keys=0 src=api | mode=0 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | constant/Constant keys=0 src=api | mode=0 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | constant/Constant keys=0 src=api | mode=0 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | constant/Constant keys=0 src=api | mode=0 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| 变换 | transform.scale | [2, 2, 2] | [2, 2, 2] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## Wind_Blade_Pickbook_Add

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 10 | 10 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 0.5 | 0.5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 0.5 | 0.5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 10 | 10 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 2000000000 | 2000000000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | singleSidedEdge | SingleSidedEdge | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 0.0001 | 0.0001 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0.7, 0] | [0, 0.7, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 2 | 2 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 1.5 | 1.5 | `s.size(min)` | ✅ 一致 |  |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.1505, 0.3864, 0.4623, 0.9216] | [0.1505, 0.3864, 0.4623, 0.9216] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.19118, 1,0.694118, 0,1] | [0,0, 1,0.19118, 1,0.694118, 0,1] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 4 | 4 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 2 | 2 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | Local | Local | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | RingWind_Angled | RingWind_Angled | `s.render.mesh` | ✅ 一致 |  |
| 渲染 | meshGuid | 45c1c589d02312b4b9fdf2d8f0d5fd7b | 45c1c589d02312b4b9fdf2d8f0d5fd7b | `s.render.meshGuid` | ✅ 一致 |  |
| 渲染 | meshBounds.worldSize | [0.9478, 0.8862, 0.5912] | [0.9478, 0.8862, 0.5912] | `s.render.meshBounds.worldSize` | ✅ 一致 | 代码 meshBoundsMaxAxis 取最大轴 × 粒子 size |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1 | 1 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [0.5, 0.5] | [0.5, 0.5] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | Wind_floor_chunk_add_Soft | Wind_floor_chunk_add_Soft | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Tx_Noise_35 | Tx_Noise_35 | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | tex_u_gradient_quad02 | Gradient_Quad02 | `mat.alphaOverride.name` | ✅ 一致 | 链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [1, 0, 0, 0] | [1, 0, 0, 0] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [29.1681, 29.1681, 29.1681] | [29.1681, 29.1681, 29.1681] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [5.4806, 5.4806, 5.4806] | [5.4806, 5.4806, 5.4806] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 3 | 3 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 1 | 1 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [-1.5, 0] | [-1.5, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | random/TwoConstants keys=0 src=api | mode=3 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | random/TwoConstants keys=0 src=api | mode=3 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Constant | Constant | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 1 | 1 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 0 | 0 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Constant | Constant | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 1 | 1 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 0 | 0 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 0, 0] | [0, 0, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 0, 0] | [0, 0, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 360 | 360 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## Desat_Ice_Shockwave_wide_add_Soft_1

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 4 | 4 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 1 | 1 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 1 | 1 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 9 | 9 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | sphere | Sphere | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 0.2 | 0.2 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 0 | 0 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [0.1, 0.1, 0.2] | [0.1, 0.1, 0.2] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [90, 0, 0] | [90, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 2 | 2 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 1.5 | 1.5 | `s.size(min)` | ✅ 一致 |  |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.4521, 0.6707, 0.7547, 0.4667] | [0.4521, 0.6707, 0.7547, 0.4667] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.46717, 0,0.998062] | [0,0, 1,0.46717, 0,0.998062] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 4 | 4 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 3 | 3 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | UV_Distorted_PolarCords | UV_Distorted_PolarCords | `s.render.mesh` | ✅ 一致 |  |
| 渲染 | meshGuid | cd60a1c027a384f4c9395e289ae0d5de | cd60a1c027a384f4c9395e289ae0d5de | `s.render.meshGuid` | ✅ 一致 |  |
| 渲染 | meshBounds.worldSize | [2, 2, 0] | [2, 2, 0] | `s.render.meshBounds.worldSize` | ✅ 一致 | 代码 meshBoundsMaxAxis 取最大轴 × 粒子 size |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [1, 0.1] | [1, 0.1] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | SpeedBuff_Radial_disk_add_Soft | SpeedBuff_Radial_disk_add_Soft | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Tx_Noise_35 | Tx_Noise_35 | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | tex_u_gradient8_1 | Gradient8.1 | `mat.alphaOverride.name` | ✅ 一致 | 链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [1, 0, 0, 0] | [1, 0, 0, 0] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [29.1681, 29.1681, 29.1681] | [29.1681, 29.1681, 29.1681] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [5.4806, 5.4806, 5.4806] | [5.4806, 5.4806, 5.4806] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 3 | 3 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 1 | 1 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [0, 2] | [0, 2] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | random/TwoConstants keys=0 src=api | mode=3 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | random/TwoConstants keys=0 src=api | mode=3 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=5 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | constant/Constant keys=0 src=api | mode=0 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | random/TwoConstants keys=0 src=api | mode=3 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Curve | Curve | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 5 | 5 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 3 | 3 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Curve | Curve | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 2 | 2 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 3 | 3 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 1, 0] | [0, 1, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 1, 0] | [0, 1, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 0 | 0 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## CS_Trail_Wind_soft

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 15 | 15 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 0.5 | 0.5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 0.5 | 0.5 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 9.5 | 9.5 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | false | false | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | hemisphere | Hemisphere | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 0.0001 | 0.0001 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 40.07 | 40.07 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [90, 0, 0] | [90, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1 | 1 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | true | true | `s.size3D` | ✅ 一致 |  |
| 尺寸 | sizeY | 0.2 | 0.2 | `s.sizeY.max` | ✅ 一致 |  |
| 尺寸 | sizeZ | 1 | 1 | `s.sizeZ.max` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.3727, 0.4951, 0.6321, 1] | [0.3727, 0.4951, 0.6321, 1] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.042557, 0.903512,0.72163, 0,0.998062] | [0,0, 1,0.042557, 0.903512,0.72163, 0,0.998062] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 4 | 4 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 2 | 2 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | Local | Local | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 2 | 2 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | Spiral | Spiral | `s.render.mesh` | ✅ 一致 |  |
| 渲染 | meshGuid | e6a4803e0db00744eb1c2247886bbf3a | e6a4803e0db00744eb1c2247886bbf3a | `s.render.meshGuid` | ✅ 一致 |  |
| 渲染 | meshBounds.worldSize | [1.6005, 1.9872, 1.4357] | [1.6005, 1.9872, 1.4357] | `s.render.meshBounds.worldSize` | ✅ 一致 | 代码 meshBoundsMaxAxis 取最大轴 × 粒子 size |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 0.5 | 0.5 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [1, 0.2] | [1, 0.2] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | Wind_Stuff_something_idk_1_add_Soft 1 | Wind_Stuff_something_idk_1_add_Soft 1 | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Tx_Noise_31 | Tx_Noise_31 | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | tex_u_gradient_quad02_nomipmap | Gradient_Quad02_nomipmap | `mat.alphaOverride.name` | ✅ 一致 | 链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [1, 0, 0, 0] | [1, 0, 0, 0] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [29.1681, 29.1681, 29.1681] | [29.1681, 29.1681, 29.1681] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [5.4806, 5.4806, 5.4806] | [5.4806, 5.4806, 5.4806] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 3 | 3 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 1 | 1 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [-0.5, 0] | [-0.5, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA,_USEUVOFFSET,_DOUBLESIDED_ON | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 1, 1] | [1, 1, 1] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | constant/Constant keys=0 src=api | mode=0 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | random/TwoConstants keys=0 src=api | mode=3 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | minmax/Curve keys=2 src=api | mode=1 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | constant/Constant keys=0 src=api | mode=0 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Constant | Constant | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 1 | 1 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 0 | 0 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Constant | Constant | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 1 | 1 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 0 | 0 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 1, 0] | [0, 1, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 1, 0] | [0, 1, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 360 | 360 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## Smoke_loop_flipbook_thingy_Clean_alpha_soft

| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |
|---|---|---|---|---|---|---|
| 发射 | rate | 15 | 15 | `s.rateMultiplier` | ✅ 一致 | 转换器取 rateMultiplier |
| 发射 | lifetimeMin | 0.5 | 0.5 | `s.lifetime(min/max)` | ✅ 一致 | 常量曲线取 max |
| 发射 | lifetimeMax | 1 | 1 | `s.lifetime(max)` | ✅ 一致 |  |
| 发射 | delay | 0 | 0 | `s.delay.max` | ✅ 一致 |  |
| 发射 | duration | 9 | 9 | `s.duration` | ✅ 一致 |  |
| 发射 | loop | true | true | `s.looping` | ✅ 一致 |  |
| 发射 | burst | true | true | `s.bursts` | 🔁 派生 | 派生：bursts 非空 |
| 发射 | maxParticles | 1000 | 1000 | `s.maxParticles` | ✅ 一致 |  |
| 发射 | shape | sphere | Sphere | `s.shape.shapeTypeName` | 🔁 派生 | 派生：ShapeType 枚举 |
| 发射 | radius | 0.5 | 0.5 | `s.shape.radius` | ✅ 一致 |  |
| 发射 | coneAngle | 25 | 25 | `s.shape.angle` | ✅ 一致 |  |
| 发射 | arc | 360 | 360 | `s.shape.arc` | ✅ 一致 |  |
| 发射 | radiusThickness | 1 | 1 | `s.shape.radiusThickness` | ✅ 一致 |  |
| 发射 | shapeScale | [1, 1, 1] | [1, 1, 1] | `s.shape.scale` | ✅ 一致 |  |
| 发射 | shapePosition | [0, 0, 0] | [0, 0, 0] | `s.shape.position` | ✅ 一致 |  |
| 发射 | shapeRotation | [0, 0, 0] | [0, 0, 0] | `s.shape.rotation` | ✅ 一致 |  |
| 发射 | length | 5 | 5 | `s.shape.length` | ✅ 一致 |  |
| 发射 | donutRadius | 0.2 | 0.2 | `s.shape.donutRadius` | ✅ 一致 |  |
| 发射 | spread(=arc 别名) | 360 | 360 | `s.shape.arc` | 🔁 派生 | 派生：arc 别名挂到 emission.spread |
| 运动 | speedMin | 0 | 0 | `s.speed(min/max)` | ✅ 一致 | 常量曲线取 max |
| 运动 | speedMax | 0 | 0 | `s.speed(max)` | ✅ 一致 |  |
| 运动 | gravity | 0 | 0 | `s.gravity` | ✅ 一致 |  |
| 运动 | motion.spread | 18 | — | `—` | ❌ 无出处 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 尺寸 | sizeBase | 1.5 | 1.5 | `s.size(max)` | ✅ 一致 | 常量曲线取 max |
| 尺寸 | sizeMin | 0 | — | `s.size(min)` | 🔁 派生 | 常量曲线，min 不独立 |
| 尺寸 | size3D | false | false | `s.size3D` | ✅ 一致 |  |
| 颜色 | startColor.max | [0.538, 0.5768, 0.5849, 0.0627] | [0.538, 0.5768, 0.5849, 0.0627] | `s.startColor.max` | ✅ 一致 |  |
| 颜色 | colorOL.alpha | [0,0, 1,0.443259, 0,0.998062] | [0,0, 1,0.443259, 0,0.998062] | `s.colorOL.grad.a` | ✅ 一致 | 派生：colorOL alpha 轨道 |
| 颜色 | colorOL.color | [1,1,1,0, 1,1,1,1] | [1,1,1,0, 1,1,1,1] | `s.colorOL.grad.c` | ✅ 一致 | 派生：colorOL RGB 轨道 |
| 渲染 | unityMode | 0 | 0 | `s.render.mode` | ✅ 一致 |  |
| 渲染 | hidden | false | false | `s.render.mode` | ✅ 一致 | 派生：render.mode==5 → 不绘制本体 |
| 渲染 | align | 0 | 0 | `s.render.align` | ✅ 一致 | View0/World1/Local2/Facing3/Velocity4 |
| 渲染 | alignName | View | View | `s.render.alignmentName` | ✅ 一致 |  |
| 渲染 | sortingFudge | 0 | 0 | `s.render.sortingFudge` | ✅ 一致 |  |
| 渲染 | lengthScale | 1.5 | 1.5 | `s.render.lengthScale` | ✅ 一致 |  |
| 渲染 | velocityScale | 0 | 0 | `s.render.velocityScale` | ✅ 一致 |  |
| 渲染 | pivot | [0, 0, 0] | [0, 0, 0] | `s.render.pivot` | ✅ 一致 |  |
| 渲染 | mesh | — | — | `s.render.mesh` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | meshGuid | — | — | `s.render.meshGuid` | ✅ 一致 | 非网格层，api 为空 |
| 渲染 | minParticleSize | 0 | 0 | `s.render.minPS` | ✅ 一致 |  |
| 渲染 | maxParticleSize | 1000 | 1000 | `s.render.maxPS` | ✅ 一致 |  |
| 渲染 | normalDirection | 1 | 1 | `s.render.normalDirection` | ✅ 一致 |  |
| 渲染 | uvScale | [5, 5] | [5, 5] | `mat.st` | ✅ 一致 | 派生：材质 Tiling |
| 渲染 | uvOffset | [0, 0] | [0, 0] | `mat.of` | ✅ 一致 | 派生：材质 Offset |
| 材质 | mat.name | Smoke_loop_flipbook_thingy_Clean_alpha_soft | Smoke_loop_flipbook_thingy_Clean_alpha_soft | `mat.name` | ✅ 一致 |  |
| 材质 | mat.texName | Tx_Noise_18 | Tx_Noise_18 | `mat.tex` | ✅ 一致 |  |
| 材质 | mat.alphaTexId | tex_u_smoke_loop_thingy_alpha2025_05_30 | Smoke_loop_thingy_alpha2025-05-30 | `mat.alphaOverride.name` | ✅ 一致 | 链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv |
| 材质 | mat.channel | [1, 1, 1, 0] | [1, 1, 1, 0] | `mat.c_MainTextureChannel` | ✅ 一致 |  |
| 材质 | mat.alphaCh | [1, 1, 1, 1] | [1, 1, 1, 1] | `mat.c_MainAlphaChannel` | ✅ 一致 |  |
| 材质 | mat.ramp.white | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 材质 | mat.ramp.mid | [1, 0.4448, 0] | [1, 0.4448, 0] | `mat.c_MidColor` | ✅ 一致 |  |
| 材质 | mat.ramp.last | [1, 0, 0] | [1, 0, 0] | `mat.c_LastColor` | ✅ 一致 |  |
| 材质 | mat.softFade | 0.297 | 0.297 | `mat.f_SoftFadeFactor` | ✅ 一致 |  |
| 材质 | mat.blendSrc | 5 | 5 | `mat.f_SrcBlend` | ✅ 一致 |  |
| 材质 | mat.blendDst | 10 | 10 | `mat.f_DstBlend` | ✅ 一致 |  |
| 材质 | mat.pan | [0, 0] | [0, 0] | `mat.pan` | ✅ 一致 |  |
| 材质 | mat.alphaOvPan | [0, 0] | [0, 0] | `mat.alphaOverridePan` | ✅ 一致 |  |
| 材质 | mat.kw | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA | _SURFACE_TYPE_TRANSPARENT,_USEALPHAOVERRIDE,_USESOFTALPHA | `mat.kw` | ✅ 一致 |  |
| 材质 | mat.hdrWhite | [1, 0.895, 0] | [1, 0.895, 0] | `mat.c_WhiteColor` | ✅ 一致 |  |
| 轨道 | lifetime | random/TwoConstants keys=0 src=api | mode=3 | `s.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize | constant/Constant keys=0 src=api | mode=0 | `s.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.x | constant/Constant keys=0 src=api | mode=0 | `s.sizeX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.y | constant/Constant keys=0 src=api | mode=0 | `s.sizeY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSize.z | constant/Constant keys=0 src=api | mode=0 | `s.sizeZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotation` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.x | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.y | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startRotation.z | random/TwoConstants keys=0 src=api | mode=3 | `s.startRotationZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startColor | constant/Color keys=0 src=api | mode=0 | `s.startColor` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | startSpeed | constant/Constant keys=0 src=api | mode=0 | `s.speed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravity | constant/Constant keys=0 src=api | mode=- | `s.gravity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | gravityCurve | constant/Constant keys=0 src=api | mode=0 | `s.gravityCurve` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rate | constant/Constant keys=0 src=api | mode=- | `s.rate` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateMultiplier | constant/Constant keys=0 src=api | mode=- | `s.rateMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverTime | constant/Constant keys=0 src=api | mode=0 | `s.rateOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rateOverDistance | constant/Constant keys=0 src=api | mode=0 | `s.rateOverDistance` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOL | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeOLAxes.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeOLAxes.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorOL | gradient/Gradient keys=2 src=api | mode=1 | `s.colorOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotOL | random/TwoConstants keys=0 src=api | mode=3 | `s.rotOL` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.x | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.y | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationOL.z | random/TwoConstants keys=0 src=api | mode=3 | `s.rotationOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.x | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.y | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.z | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetX | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetY | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.orbitalOffsetZ | constant/Constant keys=0 src=api | mode=0 | `s.velocityOL.orbitalOffsetZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.radial | random/TwoConstants keys=0 src=api | mode=3 | `s.velocityOL.radial` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | velocityOL.speedModifier | minmax/Curve keys=2 src=api | mode=1 | `s.velocityOL.speedModifier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.x | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.y | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.z | constant/Constant keys=0 src=api | mode=0 | `s.forceOL.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.space | constant/Constant keys=0 src=api | mode=- | `s.forceOL.space` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | forceOL.randomized | constant/Constant keys=0 src=api | mode=- | `s.forceOL.randomized` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limit` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.drag | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.drag` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitX | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitY | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.limitZ | constant/Constant keys=0 src=api | mode=0 | `s.limitVelocityOL.limitZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.dampen | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.dampen` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.separateAxes | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.separateAxes` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleSize | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleSize` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | limitVelocityOL.multiplyDragByParticleVelocity | constant/Constant keys=0 src=api | mode=- | `s.limitVelocityOL.multiplyDragByParticleVelocity` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.lifetime | constant/Constant keys=0 src=api | mode=0 | `s.trails.lifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.widthOverTrail | constant/Constant keys=0 src=api | mode=0 | `s.trails.widthOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverTrail | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverTrail` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | trails.colorOverLifetime | constant/Color keys=0 src=api | mode=0 | `s.trails.colorOverLifetime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strength | constant/Constant keys=0 src=api | mode=0 | `s.noise.strength` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthX | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthY | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.strengthZ | constant/Constant keys=0 src=api | mode=0 | `s.noise.strengthZ` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.frequency | constant/Constant keys=0 src=api | mode=- | `s.noise.frequency` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.scrollSpeed | constant/Constant keys=0 src=api | mode=0 | `s.noise.scrollSpeed` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.damping | constant/Constant keys=0 src=api | mode=- | `s.noise.damping` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveCount | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveMultiplier | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveMultiplier` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.octaveScale | constant/Constant keys=0 src=api | mode=- | `s.noise.octaveScale` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.remap | minmax/Curve keys=2 src=api | mode=1 | `s.noise.remap` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.positionAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.positionAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.rotationAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.rotationAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | noise.sizeAmount | constant/Constant keys=0 src=api | mode=0 | `s.noise.sizeAmount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.frameOverTime | minmax/Curve keys=2 src=api | mode=1 | `s.textureSheetAnimation.frameOverTime` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.startFrame | random/TwoConstants keys=0 src=api | mode=3 | `s.textureSheetAnimation.startFrame` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.cycleCount | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.cycleCount` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowMode | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowMode` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.rowIndex | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.rowIndex` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesX | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesX` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.numTilesY | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.numTilesY` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.fps | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.fps` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | tas.speedRange | constant/Constant keys=0 src=api | mode=- | `s.textureSheetAnimation.speedRange` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed | gradient/Gradient keys=2 src=api | mode=1 | `s.colorBySpeed.color` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.size` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.x | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.y | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.z | minmax/Curve keys=2 src=api | mode=1 | `s.sizeBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.x | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.x` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.y | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.y` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.z | constant/Constant keys=0 src=api | mode=0 | `s.rotationBySpeed.z` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | sizeBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.sizeBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | colorBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.colorBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 轨道 | rotationBySpeed.range | constant/Constant keys=0 src=api | mode=- | `s.rotationBySpeed.range` | ✅ 一致 | tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient |
| 拖尾 | trails.enabled | false | false | `s.trails.enabled` | ✅ 一致 |  |
| 拖尾 | trails.mode | PerParticle | PerParticle | `s.trails.mode` | ✅ 一致 |  |
| 拖尾 | trails.ratio | 1 | 1 | `s.trails.ratio` | ✅ 一致 |  |
| 拖尾 | trails.ribbonCount | 1 | 1 | `s.trails.ribbonCount` | ✅ 一致 |  |
| 拖尾 | trails.minVertexDistance | 0.2 | 0.2 | `s.trails.minVertexDistance` | ✅ 一致 |  |
| 拖尾 | trails.textureMode | Stretch | Stretch | `s.trails.textureMode` | ✅ 一致 |  |
| 拖尾 | trails.textureScale | [1, 1] | [1, 1] | `s.trails.textureScale` | ✅ 一致 |  |
| 拖尾 | trails.worldSpace | false | false | `s.trails.worldSpace` | ✅ 一致 |  |
| 拖尾 | trails.dieWithParticles | true | true | `s.trails.dieWithParticles` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsWidth | true | true | `s.trails.sizeAffectsWidth` | ✅ 一致 |  |
| 拖尾 | trails.sizeAffectsLifetime | false | false | `s.trails.sizeAffectsLifetime` | ✅ 一致 |  |
| 拖尾 | trails.inheritParticleColor | true | true | `s.trails.inheritParticleColor` | ✅ 一致 |  |
| 拖尾 | trails.attachRibbonsToTransform | false | false | `s.trails.attachRibbonsToTransform` | ✅ 一致 |  |
| 拖尾 | trails.generateLightingData | false | false | `s.trails.generateLightingData` | ✅ 一致 |  |
| Custom1 | custom1.numComponents | 4 | 4 | `s.customData.comp1` | ✅ 一致 |  |
| Custom1 | custom1.x.mode | Constant | Constant | `s.customData.custom1[0].modeName` | ✅ 一致 |  |
| Custom1 | custom1.x.multiplier | 1 | 1 | `s.customData.custom1[0].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.x.keys | 0 | 0 | `s.customData.custom1[0].curve.keys` | ✅ 一致 |  |
| Custom1 | custom1.y.mode | Curve | Curve | `s.customData.custom1[1].modeName` | ✅ 一致 |  |
| Custom1 | custom1.y.multiplier | 2 | 2 | `s.customData.custom1[1].curveMultiplier` | ✅ 一致 |  |
| Custom1 | custom1.y.keys | 3 | 3 | `s.customData.custom1[1].curve.keys` | ✅ 一致 |  |
| 变换 | transform.scale | [1, 1, 1] | [1, 1, 1] | `s.lossyScale ?? s.localScale` | ✅ 一致 |  |
| 变换 | transform.position | [0, 1, 0] | [0, 1, 0] | `s.worldPos ?? s.localPos` | ✅ 一致 |  |
| 变换 | transform.rotation | [0, 0, 0] | [0, 0, 0] | `s.localRot` | ✅ 一致 |  |
| 变换 | unityWorldPos | [0, 1, 0] | [0, 1, 0] | `s.worldPos` | ✅ 一致 |  |
| 自转 | spin.angleMin | 0 | 0 | `s.startRotation.min` | ✅ 一致 | 派生：弧度 → 角度 |
| 自转 | spin.angleMax | 360 | 360 | `s.startRotation.max` | ✅ 一致 | 派生：弧度 → 角度 |
| 审计标记 | brightness | 1.4 | — | `—` | ❌ 无出处 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## 无出处字段汇总

| 对象 | 字段 | runtime 值 | 说明 |
|---|---|---|---|
| 1) Character Speed Buff Loop | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 1) Character Speed Buff Loop | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| DefaultHDParticleMaterial | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| DefaultHDParticleMaterial | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| Radial_Flare2_add | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| Radial_Flare2_add | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| FuzzAlpha | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| FuzzAlpha | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| FuzzAlpha_Soft | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| FuzzAlpha_Soft | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| 1 | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| 1 | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| DefaultHDParticleMaterial | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| DefaultHDParticleMaterial | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| Wind_Blade_Pickbook_Add | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| Wind_Blade_Pickbook_Add | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| Desat_Ice_Shockwave_wide_add_Soft_1 | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| Desat_Ice_Shockwave_wide_add_Soft_1 | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| CS_Trail_Wind_soft | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| CS_Trail_Wind_soft | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | motion.spread | 18 | api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径 |
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | brightness | 1.4 | Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数 |

## 旧版无出处记录改后去向

旧版（qa-trace-legacy.mjs，读磁盘 effects）共 **33** 条无出处：motion.spread ×11、brightness ×11、uvScale ×4、uvOffset ×4、render.meshScale ×3。

| 旧记录对象 | 旧字段 | 改后状态 | 改后溯源路径 / 原因 |
|---|---|---|---|
| Smoke_loop_flipbook_thingy_Clean_alpha_soft | motion.spread | 无出处（遗留槽） | runtime `motion.spread` 为前端默认 18；api 对应通道 `s.shape.arc` 已派生到 `emission.spread`，该槽未被消费 |
| 1) Character Speed Buff Loop | uvScale | 字段移除 | 新 runtime doc 不含 `render.uvScale`；api `mat.st` 缺失，转换器不留占位（旧版误标无出处的材质 Tiling 槽） |
| Wind_Blade_Pickbook_Add | render.meshScale | 字段移除 | 新 runtime doc 不含 `render.meshScale`；api 无 meshScale 通道，旧离线版参照 lengthScale × 包围盒的烘值不再生成 |
| FuzzAlpha_Soft | brightness | 无出处（中立默认） | Unity 无此字段；runtime `brightness` 保留前端默认值 1.4，不参与 api 溯源 |

- 消失（字段不在新 runtime doc）：uvScale ×4、uvOffset ×4、render.meshScale ×3，共 **11** 条。
- 保留无出处：motion.spread ×11（遗留口径槽）、brightness ×11（Unity 无对应字段），共 **22** 条；均无 api 字段可补，属前端 schema 层遗留，不在转换器字段翻译范围。
