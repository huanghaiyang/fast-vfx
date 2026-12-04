# 目标候选复杂度表（第十五轮选型）

- 扫描时间：2026-11-26T16:23:57.375Z
- 扫描文件：public/unity-presets/unity-api/*.json，共 674 个（主 preset 666，__guid8 副本 4）
- 已实现 shader 基线：Piloto Studio/UberFXSG；其余 shader 记为未实现风险。

## 权重

| 指标 | 权重 |
| --- | --- |
| mesh | 3 |
| trails | 2 |
| distortion | 2 |
| tas | 2 |
| sub | 2 |
| force | 1 |
| limitVel | 1 |
| velocity | 1 |
| mats | 1 |
| systems | 1 |

打分公式：`score = 3·mesh + 2·trails + 2·distortion + 2·tas + 2·sub + 1·force + 1·limitVel + 1·velocity + 1·mats + 1·systems`

## Top 8（按加权总分；仅主 preset，不含 __guid8 副本）

| # | slug | score | systems | mesh | trails | distort | TAS | sub | force | limitVel | velocity | mats | noise | size3D | bursts | shapeKinds | maxPart | dur(s) | 阻塞 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2_mana_cross_damage_area | 1453 | 419 | 108 | 25 | 118 | 107 | 5 | 0 | 2 | 151 | 47 | 27 | 34 | 400 | 5 | 510380 | 8 | 缺 mesh×1；未实现 shader：Piloto Studio/Uber Matcap |
| 2 | 4_aoe_spear_sword_blue | 1180 | 276 | 34 | 0 | 155 | 134 | 0 | 0 | 0 | 185 | 39 | 42 | 97 | 275 | 5 | 276000 | 6 | 缺 mesh×1；未实现 shader：Piloto Studio/Piloto Warp |
| 3 | 4_aoe_spear_sword_purple | 1180 | 276 | 34 | 0 | 155 | 134 | 0 | 0 | 0 | 185 | 39 | 42 | 97 | 275 | 5 | 276000 | 6 | 缺 mesh×1；未实现 shader：Piloto Studio/Piloto Warp |
| 4 | 4_aoe_spear_sword_thingy | 1180 | 276 | 34 | 0 | 155 | 134 | 0 | 0 | 0 | 185 | 39 | 42 | 97 | 275 | 5 | 276000 | 6 | 缺 mesh×1；未实现 shader：Piloto Studio/Piloto Warp |
| 5 | holy_buff_crystals_aoe | 1005 | 281 | 67 | 0 | 114 | 81 | 1 | 0 | 0 | 105 | 26 | 32 | 16 | 212 | 3 | 241400 | 5 | 无 |
| 6 | 5_rune_aoe_aftershock_blue | 841 | 230 | 25 | 0 | 112 | 90 | 0 | 0 | 0 | 106 | 26 | 25 | 8 | 228 | 4 | 230000 | 10 | 缺 mesh×1 |
| 7 | 5_rune_aoe_aftershock_purple | 841 | 230 | 25 | 0 | 112 | 90 | 0 | 0 | 0 | 106 | 26 | 25 | 8 | 228 | 4 | 230000 | 10 | 缺 mesh×1 |
| 8 | 5_rune_aoe_aftershock_stuff | 841 | 230 | 25 | 0 | 112 | 90 | 0 | 0 | 0 | 106 | 26 | 25 | 8 | 228 | 4 | 230000 | 10 | 缺 mesh×1 |

## Top 8 逐项真值复核

### 2_mana_cross_damage_area

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Mana theme pack/Complex/2) Mana Cross Damage Area.prefab`
- 指标：systems=419（active 259），mesh=108，非 Billboard=204，trails=25，distortion=118，velocity=151，force=0，limitVel=2，noise=27，TAS=107，sub=5，mats=47，size3D=34，bursts=400，shapeKinds=[Cone, Circle, SingleSidedEdge, Sphere, Hemisphere]，maxParticles=510380，duration=8s
- shader：Piloto Studio/UberFXSG；Piloto Studio/Uber Matcap
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - WaterSplash guid=05c5464ed84842839f98baac27941680 → index-miss
- 未实现 shader 风险：Piloto Studio/Uber Matcap（我方桥接仅消费 UberFXSG 语义）

### 4_aoe_spear_sword_blue

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Blue/4) AoE Spear_sword Blue.prefab`
- 指标：systems=276（active 276），mesh=34，非 Billboard=190，trails=0，distortion=155，velocity=185，force=0，limitVel=0，noise=42，TAS=134，sub=0，mats=39，size3D=97，bursts=275，shapeKinds=[Cone, Circle, Sphere, Box, Donut]，maxParticles=276000，duration=6s
- shader：Piloto Studio/UberFXSG；Piloto Studio/Piloto Warp
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss
- 未实现 shader 风险：Piloto Studio/Piloto Warp（我方桥接仅消费 UberFXSG 语义）

### 4_aoe_spear_sword_purple

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Purple/4) AoE Spear_sword Purple.prefab`
- 指标：systems=276（active 276），mesh=34，非 Billboard=190，trails=0，distortion=155，velocity=185，force=0，limitVel=0，noise=42，TAS=134，sub=0，mats=39，size3D=97，bursts=275，shapeKinds=[Cone, Circle, Sphere, Box, Donut]，maxParticles=276000，duration=6s
- shader：Piloto Studio/UberFXSG；Piloto Studio/Piloto Warp
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss
- 未实现 shader 风险：Piloto Studio/Piloto Warp（我方桥接仅消费 UberFXSG 语义）

### 4_aoe_spear_sword_thingy

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Complex/4) AoE Spear_sword Thingy.prefab`
- 指标：systems=276（active 276），mesh=34，非 Billboard=190，trails=0，distortion=155，velocity=185，force=0，limitVel=0，noise=42，TAS=134，sub=0，mats=39，size3D=97，bursts=275，shapeKinds=[Cone, Circle, Sphere, Box, Donut]，maxParticles=276000，duration=6s
- shader：Piloto Studio/UberFXSG；Piloto Studio/Piloto Warp
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss
- 未实现 shader 风险：Piloto Studio/Piloto Warp（我方桥接仅消费 UberFXSG 语义）

### holy_buff_crystals_aoe

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Demon VS Angels/Medium/Holy_Buff_Crystals_AoE.prefab`
- 指标：systems=281（active 281），mesh=67，非 Billboard=94，trails=0，distortion=114，velocity=105，force=0，limitVel=0，noise=32，TAS=81，sub=1，mats=26，size3D=16，bursts=212，shapeKinds=[Cone, Sphere, Circle]，maxParticles=241400，duration=5s
- shader：Piloto Studio/UberFXSG
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- mesh：全部命中（render.mesh / meshGuid 均有对应 .bin）

### 5_rune_aoe_aftershock_blue

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Blue/5) Rune AoE aftershock Blue.prefab`
- 指标：systems=230（active 230），mesh=25，非 Billboard=102，trails=0，distortion=112，velocity=106，force=0，limitVel=0，noise=25，TAS=90，sub=0，mats=26，size3D=8，bursts=228，shapeKinds=[Cone, Sphere, Circle, Box]，maxParticles=230000，duration=10s
- shader：Piloto Studio/UberFXSG
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss

### 5_rune_aoe_aftershock_purple

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Purple/5) Rune AoE aftershock Purple.prefab`
- 指标：systems=230（active 230），mesh=25，非 Billboard=102，trails=0，distortion=112，velocity=106，force=0，limitVel=0，noise=25，TAS=90，sub=0，mats=26，size3D=8，bursts=228，shapeKinds=[Cone, Sphere, Circle, Box]，maxParticles=230000，duration=10s
- shader：Piloto Studio/UberFXSG
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss

### 5_rune_aoe_aftershock_stuff

- prefab: `Assets/Piloto Studio/Super Realistic FX Bundle/ARPG Realistic Lightning Starter Kit/Complex/5) Rune AoE aftershock stuff.prefab`
- 指标：systems=230（active 230），mesh=25，非 Billboard=102，trails=0，distortion=112，velocity=106，force=0，limitVel=0，noise=25，TAS=90，sub=0，mats=26，size3D=8，bursts=228，shapeKinds=[Cone, Sphere, Circle, Box]，maxParticles=230000，duration=10s
- shader：Piloto Studio/UberFXSG
- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）
- 缺 mesh 1：
  - CaracolSphere guid=9e08354ff6e0441da48a85b5380f27da → index-miss
