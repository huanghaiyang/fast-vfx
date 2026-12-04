# Unity 参考图批量渲染

目标：把 `Super Realistic ARPG FX Bundle` 里每套特效用 **Unity 自己**渲染成 PNG，作为 FastVFX 复刻的比对基准。

## 环境（本机已就绪，团结引擎 2022.3.62t18）

| 项 | 状态 |
| --- | --- |
| 编辑器 | `D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe`（团结引擎，已激活 license） |
| 参考工程 | `D:\unity-editor\projects\VFXRef`（Built-in → 已切 URP） |
| 资产包 | 已导入，`Assets/Piloto Studio/...`，673 个 prefab |
| 渲染管线 | URP `14.2.0-t1`（来自编辑器内置包 `Editor/Data/Resources/PackageManager/BuiltInPackages`） |
| 依赖 burst | `1.8.9` 已落地到 `Packages/com.unity.burst`（本地 `file:` 包） |
| 脚本 | `Assets/Editor/BatchRenderVFX.cs` |

### 为什么 URP 要这样装

`UberFXSG` 是 **Shader Graph**（`Assets/Piloto Studio/Shaders_Reforged/UberFXSG.shadergraph`），只能在 URP / HDRP 下生成 shader；Built-in 管线下所有材质都是品红。

- 公网 registry（`packages.unity.com` / `packages.tuanjie.cn`）只暴露到 URP 9.x，拉不到 14.x；
- 团结引擎**自带** `com.unity.render-pipelines.universal@14.2.0-t1` 在内置包目录里，直接写进 manifest 即可命中；
- 它依赖 `com.unity.burst@1.8.9`，而 burst 走 registry 下载时会在解压阶段报 `ENOTEMPTY`（Windows 目录冲突）→ 手动从 `https://packages.tuanjie.cn/com.unity.burst/-/com.unity.burst-1.8.9.tgz` 下 353 MB，`tar -xzf` 解到 `Packages/com.unity.burst`，manifest 写 `"com.unity.burst": "file:com.unity.burst"`，并删掉包里的 `Tests`（缺 test-framework 会编译报错）。

当前 `Packages/manifest.json` 关键两行：

```json
"com.unity.burst": "file:com.unity.burst",
"com.unity.render-pipelines.universal": "14.2.0-t1"
```

## 跑法

```powershell
& "D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe" -batchmode -projectPath D:\unity-editor\projects\VFXRef `
    -executeMethod VFXBatchRenderer.RenderAll `
    -vfxOut D:\sgames\fast-vfx\docs\unity-ref `
    -vfxOnly "ARPG_Arcane__Explotion_Cone" `
    -logFile D:\unity-editor\render.log
```

- 不加 `-vfxOnly` 就是全量（673 个 prefab × 3 帧）。
- `-batchmode` 且不加 `-nographics`：粒子/后处理需要真实图形设备。
- 首次运行会自动创建 URP Asset 并写入 GraphicsSettings（`EnsureURP()`）。

## 输出

- `docs/unity-ref/<slug>_a.png`（35% 寿命）、`_b.png`（65%）、`_c.png`（100%）
- `docs/unity-ref/index.json`：prefab 路径、slug、粒子系统数、三张图文件名
- slug 与 `public/unity-presets/effects/<id>.vfx.json` 的 id 对应（prefab 名去前缀小写化），可以直接配对

## 已解决 / 待解决

- 已解决：工程创建、1.09 GB 包导入、URP 切换、UberFXSG 在 URP 下正常出图、批渲染 + 自动取景 + PNG 输出。
- 已解决（2026-11-25）：
  - **品红真因**：prefab 里大量 `ParticleSystemRenderer` 的 `m_Materials` 是空的 → Built-in 下会用内置默认粒子材质（白色柔光），URP 下该内置材质不存在 → 整片品红。脚本已给空材质补等效的 URP 粒子材质（径向柔光 + 加色）。
  - **后几帧全黑真因**：原来 `Simulate()` 的时间基是 `duration + lifetime`，超出粒子存活窗口 → 空场景。现在按 `max(duration, lifetime*0.5)` 均匀采样 N 帧。
  - **取景**：改为读 Simulate 后的真实粒子位置/尺寸，取 85 分位距离定半径（地面大贴片不再把画面拉远）。
- 待解决：单帧 8~12 s，673 × 10 帧全量约 20 小时，需要并行。

