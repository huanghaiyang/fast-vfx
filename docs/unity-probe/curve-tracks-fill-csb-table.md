## 1. Smoke_loop_flipbook_thingy_Clean_alpha_soft

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | TwoConstants | random | api | - | - | - | - | const=1 min=0.5 max=1 |
| startSize | Constant | constant | api | - | - | - | - | const=1.5 min=0 max=1.5 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1.5 min=0 max=1.5 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startColor | Color | constant | api | - | - | - | - | const=[0.538003,0.576765,0.584906,0.062745] min=[0,0,0,0] max=[0.538003,0.576765,0.584906,0.062745] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=15 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=15 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=15 min=0 max=15 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 3 |  |
| rotOL | TwoConstants | random | api | - | - | - | - | const=-0.785398 min=0.785398 max=-0.785398 |
| rotationOL.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | TwoConstants | random | api | - | - | - | - | const=-0.785398 min=0.785398 max=-0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | TwoConstants | random | api | - | - | - | - | const=0.5 min=1 max=0.5 |
| velocityOL.speedModifier | Curve | minmax | api | - | 2 | - | - |  |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | TwoConstants | random | api | - | - | - | - | const=0.9999 min=0 max=0.9999 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 2. 1) Character Speed Buff Loop

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| startSize | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| startSpeed | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 2 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 3. Radial_Flare2_add

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | TwoConstants | random | api | - | - | - | - | const=0.3 min=0.2 max=0.3 |
| startSize | TwoConstants | random | api | - | - | - | - | const=0.03 min=0.02 max=0.03 |
| startSize.x | TwoConstants | random | api | - | - | - | - | const=0.03 min=0.02 max=0.03 |
| startSize.y | TwoConstants | random | api | - | - | - | - | const=1 min=1 max=1 |
| startSize.z | TwoConstants | random | api | - | - | - | - | const=1 min=1 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[0.401255,0.542169,0.669811,1] min=[0,0,0,0] max=[0.401255,0.542169,0.669811,1] |
| startSpeed | TwoConstants | random | api | - | - | - | - | const=0 min=1 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=-0.6 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=-0.6 min=0 max=-0.6 |
| rate | Constant | constant | api | - | - | - | - | const=50 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=50 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=50 min=0 max=50 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |  |
| rotOL | TwoConstants | random | api | - | - | - | - | const=-0.785398 min=0.785398 max=-0.785398 |
| rotationOL.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | TwoConstants | random | api | - | - | - | - | const=-0.785398 min=0.785398 max=-0.785398 |
| velocityOL.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | TwoConstants | random | api | - | - | - | - | const=10 min=-10 max=10 |
| velocityOL.orbitalZ | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| velocityOL.speedModifier | Curve | minmax | api | - | 2 | - | - |  |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=0.5 min=0 max=0.5 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=0.5 min=0 max=0.5 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=1 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0.3 min=0 max=0.3 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.startFrame | TwoConstants | random | api | - | - | - | - | const=0.9999 min=0 max=0.9999 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 4. DefaultHDParticleMaterial

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| startSize | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| startSpeed | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 2 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 5. Wind_Blade_Pickbook_Add

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=0.5 min=0 max=0.5 |
| startSize | TwoConstants | random | api | - | - | - | - | const=2 min=1.5 max=2 |
| startSize.x | TwoConstants | random | api | - | - | - | - | const=2 min=1.5 max=2 |
| startSize.y | TwoConstants | random | api | - | - | - | - | const=1 min=1 max=1 |
| startSize.z | TwoConstants | random | api | - | - | - | - | const=1 min=1 max=1 |
| startRotation | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.x | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.y | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.z | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startColor | Color | constant | api | - | - | - | - | const=[0.150454,0.386418,0.462264,0.921569] min=[0,0,0,0] max=[0.150454,0.386418,0.462264,0.921569] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=-5.235988 min=0 max=-5.235988 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=-5.235988 min=0 max=-5.235988 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | TwoConstants | random | api | - | - | - | - | const=0.9999 min=0 max=0.9999 |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 6. DefaultHDParticleMaterial

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| startSize | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| startSpeed | Constant | constant | api | - | - | - | - | const=5 min=0 max=5 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 2 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 7. 1

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=0.0001 min=0 max=0.0001 |
| startSize | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=10 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 2 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 8. CS_Trail_Wind_soft

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=0.5 min=0 max=0.5 |
| startSize | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.y | Constant | constant | api | - | - | - | - | const=0.2 min=0 max=0.2 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.x | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.y | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startRotation.z | TwoConstants | random | api | - | - | - | - | const=6.283185 min=0 max=6.283185 |
| startColor | Color | constant | api | - | - | - | - | const=[0.372686,0.495116,0.632075,1] min=[0,0,0,0] max=[0.372686,0.495116,0.632075,1] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=15 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=15 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=15 min=0 max=15 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |  |
| rotOL | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | TwoConstants | random | api | - | - | - | - | const=-0.698132 min=-4.363323 max=-0.698132 |
| rotationOL.z | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Curve | minmax | api | - | 2 | - | - |  |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 9. Desat_Ice_Shockwave_wide_add_Soft_1

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize | TwoConstants | random | api | - | - | - | - | const=2 min=1.5 max=2 |
| startSize.x | TwoConstants | random | api | - | - | - | - | const=2 min=1.5 max=2 |
| startSize.y | TwoConstants | random | api | - | - | - | - | const=2 min=3 max=2 |
| startSize.z | TwoConstants | random | api | - | - | - | - | const=0.8 min=0.8 max=0.8 |
| startRotation | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | TwoConstants | random | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[0.452118,0.670662,0.754717,0.466667] min=[0,0,0,0] max=[0.452118,0.670662,0.754717,0.466667] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=4 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=4 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=4 min=0 max=4 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 5 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 3 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=4.712389 min=0 max=4.712389 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=4.712389 min=0 max=4.712389 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=25 min=0 max=25 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | TwoConstants | random | api | - | - | - | - | const=0.9999 min=0 max=0.9999 |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |

## 10. FuzzAlpha

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| startSize | Constant | constant | api | - | - | - | - | const=6 min=0 max=6 |
| startSize.x | Constant | constant | api | - | - | - | - | const=6 min=0 max=6 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[0.380392,0.486275,0.564706,0.176471] min=[0,0,0,0] max=[0.380392,0.486275,0.564706,0.176471] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |

## 11. FuzzAlpha_Soft

| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |
|---|---|---|---|---|---|---|---|---|
| lifetime | Constant | constant | api | - | - | - | - | const=10 min=0 max=10 |
| startSize | Constant | constant | api | - | - | - | - | const=3 min=0 max=3 |
| startSize.x | Constant | constant | api | - | - | - | - | const=3 min=0 max=3 |
| startSize.y | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startSize.z | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| startRotation | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startRotation.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| startColor | Color | constant | api | - | - | - | - | const=[0.381809,0.484851,0.566038,0.176471] min=[0,0,0,0] max=[0.381809,0.484851,0.566038,0.176471] |
| startSpeed | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| gravity | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| gravityCurve | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rate | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateMultiplier | Constant | constant | api | - | - | - | - | const=0 min=null max=null |
| rateOverTime | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rateOverDistance | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| sizeOL | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeOLAxes.z | Curve | minmax | api | - | 2 | - | - |  |
| colorOL | Gradient | gradient | api | - | - | 2 | 4 |  |
| rotOL | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| rotationOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationOL.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
| velocityOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetX | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetY | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.orbitalOffsetZ | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.radial | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| velocityOL.speedModifier | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| forceOL.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| forceOL.z | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.drag | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| limitVelocityOL.limitX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| limitVelocityOL.limitZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.lifetime | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.widthOverTrail | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| trails.colorOverTrail | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| trails.colorOverLifetime | Color | constant | api | - | - | - | - | const=[1,1,1,1] min=[0,0,0,0] max=[1,1,1,1] |
| noise.strength | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthX | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthY | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.strengthZ | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.frequency | Constant | constant | api | - | - | - | - | const=0.5 min=null max=null |
| noise.scroll | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.damping | Constant | constant | api | - | - | - | - | const=true min=null max=null |
| noise.remap | Curve | minmax | api | - | 2 | - | - |  |
| noise.positionAmount | Constant | constant | api | - | - | - | - | const=1 min=0 max=1 |
| noise.rotationAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| noise.sizeAmount | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| tas.frameOverTime | Curve | minmax | api | - | 2 | - | - |  |
| tas.startFrame | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| colorBySpeed | Gradient | gradient | api | - | - | 2 | 2 |  |
| sizeBySpeed | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.x | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.y | Curve | minmax | api | - | 2 | - | - |  |
| sizeBySpeed.z | Curve | minmax | api | - | 2 | - | - |  |
| rotationBySpeed.x | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.y | Constant | constant | api | - | - | - | - | const=0 min=0 max=0 |
| rotationBySpeed.z | Constant | constant | api | - | - | - | - | const=0.785398 min=0 max=0.785398 |
