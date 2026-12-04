# Unity 还原样例 转换报告

- 粒子系统：3 个
- 贴图：2 张

## 全局限制

- 存在自定义 Shader，只能用内置加色/透明/正片叠底近似，外观需人工对照
- 存在 Mesh 渲染模式的粒子，几何换成内置图元近似

## 火焰

- ✅ Color over Lifetime → 生命内颜色渐变
- ✅ Velocity over Lifetime → velOverLife 三轴曲线
- ✅ Noise → 分层噪声（强度/频率/滚动/阻尼/倍频）
- ✕ 自定义 Shader「Particles/Additive」（只能用内置混合模式近似）

## 碎石

- ✅ Color over Lifetime → 生命内颜色渐变
- ✅ Sub Emitters → 「火星」(ground)
- ≈ Collision（Plane / World）→ 只保留地面高度与反弹系数，世界碰撞体不还原
- ≈ Mesh 渲染模式 → 实体几何 rock（Unity 自定义 mesh 不随参数走）
- ✕ Collision 的 Collider 引用、Lifetime Loss、Quality
- ✕ 自定义 Shader「Particles/Standard Unlit」（只能用内置混合模式近似）

## 火星

- ✅ Color over Lifetime → 生命内颜色渐变
- ✕ 自定义 Shader「Particles/Additive」（只能用内置混合模式近似）
