# ③b solo 回归 · Unity solo cam46 参考帧批渲（只读 prefab 资产；不改 src / 不改数值 / 不 commit）
# 每个选层独立一次 batchmode：-vfxSolo 按 GameObject 名精确匹配（含空格名整串传参）。
# 脚本内 solo 帧落盘：<vfxOut>/<sanitizedLayer>/<sanitizedLayer>/<sanitizedLayer>_00.png（双层嵌套）。
# 复跑：pwsh docs/unity-probe/run-solo-render.ps1
$ErrorActionPreference = 'Continue'

$unity  = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj   = 'D:\unity-editor\projects\VFXRef'
$lock   = Join-Path $proj 'Temp\TuanjieLockfile'
$root   = 'D:\sgames\fast-vfx\docs\unity-ref'
$logDir = 'D:\sgames\fast-vfx\docs\unity-probe\logs'
New-Item -ItemType Directory -Force $root, $logDir | Out-Null

$presets = @(
  @{ slug = 'embers'; prefab = 'Embers'; cam = '0.6106,0.3664,1.9337'; target = '0,0,0'; layers = @(
      'Embers', 'Flecks_Shiny_Additive') },
  @{ slug = 'deathice_tripleconefrezing'; prefab = 'DeathIce_TripleConeFrezing'; cam = '16.1653,10.4272,52.5202'; target = '0,0.728,1.33'; layers = @(
      'Fire_cone_Decal_dark_Alpha', 'Fire_cone_Decal_bright_Add',
      'Lightning_Strike_Shockwave_thin_add_1', 'Flecks_Clipped_Alpha 1',
      'Fire_Flames_Green_add_soft', 'trail_SHINY_1') },
  @{ slug = 'aoe_spear_sword_blue'; prefab = '4) AoE Spear_sword Blue'; cam = '32.8141,19.6885,103.9113'; target = '0,0,0'; layers = @(
      'Flare_simple_add_soft', 'Simple_StarDust_Noise_Desaturated_Add',
      'Hit_Holy2_Shockwave_add_soft', 'Lightning_big_shockwave_mom2_add', 'Hex_Aura_Lines_add_soft',
      'Flecks_Clipped_Alpha 1', 'Flecks_Shiny_Additive', 'Beam_Fire_Bg_Add',
      'Trail_Flame_blue_soft_alpha', 'Horizontal_Lightning_Pan_yellow_add_Soft',
      'Lightning_Sword_thingy_dark_fres_alpha') },
  @{ slug = 'mini_shock_nova_buff'; prefab = '10) Mini Shock Nova Buff'; cam = '6.8713,4.1228,21.7591'; target = '0,0,0'; layers = @(
      '10) Mini Shock Nova Buff', 'FuzzAdd_Soft', 'FuzzAlpha',
      'Lightning_sword_Shockwave_add', 'Horizontal_Lightning_Pan_yellow_add_Soft') },
  @{ slug = 'curse_debuff'; prefab = '5) Curse Debuff'; cam = '5.3354,4.8913,16.8956'; target = '0,1.69,0'; layers = @(
      'DefaultHDParticleMaterial', 'FuzzAlpha_Soft', 'Smoke_loop_flipbook_thingy_alpha_soft',
      'Mana_rune_curse_symbol_add_soft') },
  @{ slug = 'holy_buff_crystals_aoe'; prefab = 'Holy_Buff_Crystals_AoE'; cam = '15.4109,5.9866,48.8013'; target = '0,-3.26,0'; layers = @(
      'Holy_AOE_Cbuff_rune_bright_Add', 'Holy_AOE_CBuff_rune_blue_Add', 'Holy_AOE_Strike_Cbuff_dark_Alpha') }
)

function Sanitize([string]$s) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($c in $s.ToCharArray()) {
    if ([char]::IsLetterOrDigit($c) -or $c -eq '_' -or $c -eq '-') { [void]$sb.Append($c) } else { [void]$sb.Append('_') }
  }
  return $sb.ToString()
}

function Get-HitCount([string]$log) {
  if (-not (Test-Path $log)) { return $null }
  # 用 .NET Unicode 转义写“命中/个”，兼容 Windows PowerShell 5.1 的 ANSI 读取
  $m = Select-String -Path $log -Pattern 'solo=.*\u547D\u4E2D (\d+) \u4E2A' | Select-Object -Last 1
  if ($m -and $m.Matches.Groups.Count -ge 2) { return [int]$m.Matches.Groups[1].Value }
  return $null
}

$runs = @()
foreach ($p in $presets) {
  foreach ($layer in $p.layers) {
    $san = Sanitize $layer
    $outDir = Join-Path $root ("{0}_solo_cam46/{1}" -f $p.slug, $san)
    $frameDir = Join-Path $outDir $san
    $existing = @(Get-ChildItem $frameDir -Filter '*.png' -ErrorAction SilentlyContinue)
    $log = Join-Path $logDir ("solo-{0}-{1}.log" -f $p.slug, $san)
    if ($existing.Count -ge 8) {
      $runs += [pscustomobject]@{ slug = $p.slug; layer = $layer; san = $san; exitCode = 'skip'; elapsedSec = 0; pngCount = $existing.Count; hitCount = (Get-HitCount $log); lockAfter = (Test-Path $lock); residual = ''; frameDir = $frameDir }
      Write-Host "==> $($p.slug) [$layer] 已有 $($existing.Count) 帧，跳过"
      continue
    }
    if (Test-Path $lock) { throw "工程锁残留（$lock），中止" }

    $argList = @(
      '-batchmode', '-quit',
      '-projectPath', $proj,
      '-executeMethod', 'VFXBatchRenderer.RenderAll',
      '-vfxOut', $outDir,
      '-vfxOnly', $p.prefab,
      '-vfxSolo', $layer,
      '-vfxFrames', '8',
      '-vfxRes', '1024',
      '-vfxCam', $p.cam, '-vfxTarget', $p.target, '-vfxFov', '46',
      '-logFile', $log
    )
    Write-Host "==> $($p.slug) [$layer] -> $frameDir"
    $sw = [Diagnostics.Stopwatch]::StartNew()
    & $unity @argList
    $code = $LASTEXITCODE
    $sw.Stop()

    $procs = @(); $lockAfter = Test-Path $lock
    for ($w = 0; $w -lt 600; $w++) {
      Start-Sleep -Seconds 1
      $procs = @(Get-Process Tuanjie -ErrorAction SilentlyContinue |
        Where-Object { $_.Id -ne 48592 -and $_.ProcessName -eq 'Tuanjie' })
      $lockAfter = Test-Path $lock
      if (-not $procs -and -not $lockAfter) { break }
    }
    $pngs = @(Get-ChildItem $frameDir -Filter '*.png' -ErrorAction SilentlyContinue)
    $hitCount = Get-HitCount $log
    $residual = ($procs | ForEach-Object Id) -join ','
    $runs += [pscustomobject]@{
      slug = $p.slug; layer = $layer; san = $san; exitCode = $code;
      elapsedSec = [math]::Round($sw.Elapsed.TotalSeconds, 1); pngCount = $pngs.Count;
      hitCount = $hitCount; lockAfter = $lockAfter; residual = $residual; frameDir = $frameDir
    }
    Write-Host "    exit=$code png=$($pngs.Count) hit=$hitCount lockAfter=$lockAfter residual=$($procs.Id -join ',')"
    if ($lockAfter -or $procs) { throw "锁/进程残留：$($p.slug) $layer" }
  }
}

$summary = [pscustomobject]@{ generated = (Get-Date -Format 's'); runs = $runs }
$summary | ConvertTo-Json -Depth 5 | Set-Content 'D:\sgames\fast-vfx\docs\unity-probe\regression-solo-runs.json' -Encoding utf8
Write-Host 'DONE'
