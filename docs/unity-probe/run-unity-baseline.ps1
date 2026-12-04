# ③ 回归基线 · Unity 侧批渲驱动（只读工程资产，不改 src / 不改数值 / 不 commit）
# 5 个抽样 preset，各渲 auto（自动取景 fov40）与 cam46（固定机位，参数取 vfx.json doc.camera）各 8 帧 1024²。
# 输出：docs/unity-ref/<slug>_auto/、docs/unity-ref/<slug>_cam46/（gitignored 证据）
# 复跑：pwsh docs/unity-probe/run-unity-baseline.ps1
$ErrorActionPreference = 'Continue'

$unity  = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj   = 'D:\unity-editor\projects\VFXRef'
$lock   = Join-Path $proj 'Temp\TuanjieLockfile'
$root   = 'D:\sgames\fast-vfx\docs\unity-ref'
$logDir = 'D:\sgames\fast-vfx\docs\unity-probe\logs'
New-Item -ItemType Directory -Force $logDir | Out-Null

# slug / prefab 文件名（不含扩展名）/ 固定机位 pos / target，参数取自 effects/<slug>.vfx.json doc.camera
$presets = @(
  @{ slug = 'embers';                       prefab = 'Embers';                       cam = '0.6106,0.3664,1.9337';   target = '0,0,0' },
  @{ slug = 'deathice_tripleconefrezing';   prefab = 'DeathIce_TripleConeFrezing'; cam = '16.1653,10.4272,52.5202'; target = '0,0.728,1.33' },
  @{ slug = 'aoe_spear_sword_blue';         prefab = '4) AoE Spear_sword Blue';    cam = '32.8141,19.6885,103.9113';target = '0,0,0' },
  @{ slug = 'mini_shock_nova_buff';         prefab = '10) Mini Shock Nova Buff';   cam = '6.8713,4.1228,21.7591';   target = '0,0,0' },
  @{ slug = 'curse_debuff';                 prefab = '5) Curse Debuff';            cam = '5.3354,4.8913,16.8956';   target = '0,1.69,0' },
  @{ slug = 'simple_flames';                prefab = 'Simple_Flames';              cam = '0.916,0.5696,2.9005';     target = '0,0.02,0' },
  @{ slug = 'vortex';                       prefab = 'Vortex';                     cam = '16.507,10.6402,52.2723';  target = '0,0.736,0' }
)

$runs = @()
foreach ($p in $presets) {
  foreach ($mode in @('auto', 'cam46')) {
    $dir = Join-Path $root ("{0}_{1}" -f $p.slug, $mode)
    New-Item -ItemType Directory -Force $dir | Out-Null
    $log = Join-Path $logDir ("{0}_{1}.log" -f $p.slug, $mode)

    $existing = @(Get-ChildItem $dir -Filter '*.png' -ErrorAction SilentlyContinue)
    if ($existing.Count -ge 8) {
      $runs += [pscustomobject]@{ slug = $p.slug; mode = $mode; prefab = $p.prefab; exitCode = 'skip'; elapsedSec = 0; lockAfter = (Test-Path $lock); residualTuanjie = ''; pngCount = $existing.Count; outDir = $dir; logFile = $log }
      Write-Host "==> $($p.slug) [$mode] 已有 $($existing.Count) 帧，跳过"
      continue
    }

    if (Test-Path $lock) { throw "工程锁残留（$lock），中止" }

    $argList = @(
      '-batchmode', '-quit',
      "-projectPath", $proj,
      '-executeMethod', 'VFXBatchRenderer.RenderAll',
      "-vfxOut", $dir,
      "-vfxOnly", $p.prefab,
      '-vfxFrames', '8',
      '-vfxRes', '1024',
      '-logFile', $log
    )
    if ($mode -eq 'cam46') {
      $argList += @('-vfxCam', $p.cam, '-vfxTarget', $p.target, '-vfxFov', '46')
    }

    Write-Host "==> $($p.slug) [$mode] -> $dir"
    $sw = [Diagnostics.Stopwatch]::StartNew()
    & $unity @argList
    $code = $LASTEXITCODE
    $sw.Stop()

    # 退出宽限：启动器返回后真实编辑器子进程可能仍在冷启动/收尾，双条件轮询最长 600s。
    $procs = @()
    $lockAfter = Test-Path $lock
    for ($w = 0; $w -lt 600; $w++) {
      Start-Sleep -Seconds 1
      $procs = @(Get-Process Tuanjie -ErrorAction SilentlyContinue |
        Where-Object { $_.Id -ne 48592 -and $_.ProcessName -eq 'Tuanjie' })
      $lockAfter = Test-Path $lock
      if (-not $procs -and -not $lockAfter) { break }
    }
    $pngs = @(Get-ChildItem $dir -Filter '*.png' -ErrorAction SilentlyContinue)

    $runs += [pscustomobject]@{
      slug       = $p.slug
      mode       = $mode
      prefab     = $p.prefab
      exitCode   = $code
      elapsedSec = [math]::Round($sw.Elapsed.TotalSeconds, 1)
      lockAfter  = $lockAfter
      residualTuanjie = ($procs | ForEach-Object Id) -join ','
      pngCount   = $pngs.Count
      outDir     = $dir
      logFile    = $log
    }
    Write-Host "    exit=$code  png=$($pngs.Count)  lockAfter=$lockAfter  residual=$($procs.Id -join ',')"

    if ($lockAfter -or $procs) { throw "锁/进程残留：$($p.slug) $mode" }
  }
}

$generated = Get-Date -Format 's'
$summary = [pscustomobject]@{ generated = $generated; runs = $runs }
$summary | ConvertTo-Json -Depth 5 | Set-Content 'D:\sgames\fast-vfx\docs\unity-probe\regression-unity-runs.json' -Encoding utf8
Write-Host 'DONE'
