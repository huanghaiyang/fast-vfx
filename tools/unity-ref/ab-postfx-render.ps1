# A/B 后处理渲染：同一 #2 solo 系统分别在 -postfx 0 / 1 下渲 8 帧，再用 ab-postfx-compare.py 对比。
# 占用规则：交互式编辑器（*\Editor\Tuanjie.exe）占着工程时直接阻塞退出（exit 2），
# 不杀进程、不跑脏数据；把阻塞状态写进 ab/ab-status.json，待编辑器释放后重跑本脚本。
#
# 用法：
#   pwsh tools/unity-ref/ab-postfx-render.ps1
#   pwsh tools/unity-ref/ab-postfx-render.ps1 -Solo "Radial_Flare2_add" -Frames 8
param(
    [string]$Solo = "Radial_Flare2_add",
    [int]$Frames = 8
)

$ErrorActionPreference = 'Stop'
$exe  = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj = 'D:\unity-editor\projects\VFXRef'
$base = 'D:\sgames\fast-vfx\docs\unity-probe\ab'
$repo = 'D:\sgames\fast-vfx'

New-Item -ItemType Directory -Force $base | Out-Null

# 1) 占用检查：只认 Editor 路径下的 Tuanjie.exe；hub 启动器不算
$busy = Get-Process -Name Tuanjie -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like '*\Editor\Tuanjie.exe' }

if ($busy) {
    $pids = ($busy.Id | ForEach-Object { $_.ToString() }) -join ','
    $blocked = [ordered]@{
        status      = 'blocked'
        reason      = 'editor occupied project (ProjectAlreadyOpenInAnotherInstance)'
        pids        = $pids
        solo        = $Solo
        frames      = $Frames
        note        = '待交互式编辑器释放工程后重跑本脚本；未执行任何 batchmode 渲染，无脏数据。'
    }
    $blocked | ConvertTo-Json | Set-Content (Join-Path $base 'ab-status.json') -Encoding utf8
    Write-Output "BLOCKED: editor PID $pids occupied project; render skipped. See ab/ab-status.json"
    exit 2
}

# 2) 两分支渲染：postfx 0 = 参考帧批渲条件；postfx 1 = 运行时 Volume(Bloom+ACES+ColorAdjustments)
foreach ($post in 0, 1) {
    $out = Join-Path $base "postfx$post"
    New-Item -ItemType Directory -Force $out | Out-Null
    Write-Output "== rendering postfx=$post solo=$Solo frames=$Frames -> $out"
    & $exe -batchmode -quit -projectPath $proj `
        -executeMethod VFXBatchRenderer.RenderAll `
        -vfxOut $out -vfxSolo $Solo -vfxFrames $Frames -vfxRes 1024 `
        -postfx $post `
        -logFile "D:\unity-editor\ab-postfx$post.log"
    Write-Output "postfx$post exit=$LASTEXITCODE"
    # 备注：改 .cs 后首轮 batchmode 可能只做编译/domain reload 而丢弃 executeMethod；
    # 若日志里没有 [VFXRef] 完成记录，释放后重跑一次本脚本即可。
}

# 3) 对比统计
$cmpOut = Join-Path $base 'postfx-ab.json'
& python (Join-Path $repo 'tools\unity-ref\ab-postfx-compare.py') `
    (Join-Path $base 'postfx0') (Join-Path $base 'postfx1') $cmpOut
