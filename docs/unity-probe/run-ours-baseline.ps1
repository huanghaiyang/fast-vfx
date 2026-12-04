# ③ 回归基线 · 我方侧批量抓帧（5277，?seed=1234，1024²，8 帧；就绪轮询 + solo 命中校验）
# 不改 src / 不改数值 / 不 commit。证据落 docs/unity-probe/regression-ours/。
# 复跑：pwsh docs/unity-probe/run-ours-baseline.ps1
$ErrorActionPreference = 'Continue'
$root = 'D:\sgames\fast-vfx'
$base = Join-Path $root 'docs\unity-probe\regression-ours'
New-Item -ItemType Directory -Force $base | Out-Null

$presets = @(
  @{ slug = 'embers';                       solo = 'Flecks_Shiny_Additive' },
  @{ slug = 'deathice_tripleconefrezing';   solo = 'trail_SHINY_1' },
  @{ slug = 'aoe_spear_sword_blue';          solo = 'Lightning_Sword_thingy_dark_fres_alpha' },
  @{ slug = 'mini_shock_nova_buff';         solo = 'FuzzAdd_Soft' },
  @{ slug = 'curse_debuff';                 solo = 'DefaultHDParticleMaterial' },
  # 补帧轮：两 preset 只比全幅（Unity 未渲 solo）；holy 三层 rune 只比 solo。
  @{ slug = 'simple_flames';                solo = ''; modes = @('full') },
  @{ slug = 'vortex';                       solo = ''; modes = @('full') },
  @{ slug = 'holy_buff_crystals_aoe';       solo = 'Holy_AOE_Cbuff_rune_bright_Add'; modes = @('solo') },
  @{ slug = 'holy_buff_crystals_aoe';       solo = 'Holy_AOE_CBuff_rune_blue_Add'; modes = @('solo'); tag = '-rune-blue' },
  @{ slug = 'holy_buff_crystals_aoe';       solo = 'Holy_AOE_Strike_Cbuff_dark_Alpha'; modes = @('solo'); tag = '-rune-dark' }
)

$results = @()
foreach ($p in $presets) {
  $modes = if ($p.ContainsKey('modes')) { $p.modes } else { @('full', 'solo') }
  $tag = if ($p.ContainsKey('tag')) { $p.tag } else { '' }
  foreach ($mode in $modes) {
    $dir = Join-Path $base ("{0}-{1}{2}" -f $p.slug, $mode, $tag)
    New-Item -ItemType Directory -Force $dir | Out-Null
    $args = @('docs/unity-probe/regression-capture.mjs', $p.slug, $dir)
    if ($mode -eq 'solo' -and $p.solo) { $args += $p.solo }
    Write-Host "==> $($p.slug) [$mode] -> $dir"
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Push-Location $root
    node @args
    $code = $LASTEXITCODE
    Pop-Location
    $sw.Stop()
    $pngs = @(Get-ChildItem $dir -Filter '*.png' -ErrorAction SilentlyContinue)
    $results += [pscustomobject]@{
      slug = $p.slug; mode = $mode; solo = $(if ($mode -eq 'solo') { $p.solo } else { '' })
      exitCode = $code; elapsedSec = [math]::Round($sw.Elapsed.TotalSeconds, 1); pngCount = $pngs.Count; outDir = $dir
    }
    Write-Host "    exit=$code png=$($pngs.Count)"
  }
}

$results | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $base 'capture-runs.json') -Encoding utf8
Write-Host 'DONE'
