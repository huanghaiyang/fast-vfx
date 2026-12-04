# 全量重导 unity-api/*.json（曲线/渐变完整轨道 schema）。
# 复用工程内 Assets/Editor/BatchRenderVFX.cs 的 VFXBatchRenderer.DumpSystems。
#
# 用法：
#   pwsh tools/unity-ref/dump-all-curves.ps1                 # 全量，分批
#   pwsh tools/unity-ref/dump-all-curves.ps1 -ChunkSize 15
#   pwsh tools/unity-ref/dump-all-curves.ps1 -Resume         # 已有 json 的 prefab 跳过
#   pwsh tools/unity-ref/dump-all-curves.ps1 -Only "Simple_Flames,ARPG_Arcane_Aura"
#
# 进度清单：docs/unity-probe/dump-progress.json
param(
  [int]$ChunkSize = 10,
  [int]$From = 0,
  [int]$To = 999,
  [switch]$Resume,
  [string]$Only = "",
  [string]$Out = "D:\sgames\fast-vfx\public\unity-presets\unity-api",
  # slug 冲突保留清单：默认已清空（4 个冲突 slug 已按 §10 收尾重导，不再用旧备份覆盖）；
  # 仅在需要回到旧基线时显式传 -KeepSlugs。
  [string[]]$KeepSlugs = @()
)

$BackupDir = 'D:\sgames\fast-vfx\docs\unity-probe\backup-api-pre-curvefix'

$exe = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj = 'D:\unity-editor\projects\VFXRef'
$progressPath = 'D:\sgames\fast-vfx\docs\unity-probe\dump-progress.json'

# 1) 占用检查：工程编辑器进程（不含 hub 启动器）
$busy = Get-Process -Name Tuanjie -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -like '*\Editor\Tuanjie.exe' }
if ($busy) {
  Write-Error "工程被编辑器进程占用：$($busy.Id -join ',')，请先关闭后再跑。"
  exit 1
}
$lock = Join-Path $proj 'Temp\UnityLockfile'
if (Test-Path $lock) { Remove-Item $lock -Force -ErrorAction SilentlyContinue }

function Slug([string]$s) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) {
    if ([char]::IsLetterOrDigit($ch)) { [void]$sb.Append([char]::ToLowerInvariant($ch)) }
    elseif ($sb.Length -gt 0 -and $sb[$sb.Length - 1] -ne '_') { [void]$sb.Append('_') }
  }
  return $sb.ToString().Trim('_')
}

# 2) prefab 清单（与 DumpSystems 同口径：Assets 下 t:Prefab，按文件名去重）
$names = Get-ChildItem (Join-Path $proj 'Assets') -Recurse -Filter '*.prefab' |
  ForEach-Object { $_.BaseName } | Sort-Object -Unique
if ($Only) { $names = $names | Where-Object { $Only -split ',' -contains $_ } }

$expected = foreach ($n in $names) { [pscustomobject]@{ name = $n; slug = (Slug $n) } }
$expected = $expected | Where-Object { $KeepSlugs -notcontains $_.slug }
$total = $expected.Count
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$failed = New-Object System.Collections.Generic.List[string]
$skipped = 0
$done = 0
$chunks = [Math]::Ceiling($total / $ChunkSize)

$progress = [ordered]@{
  startedAt = (Get-Date).ToString('s')
  total = $total
  chunkSize = $ChunkSize
  chunks = $chunks
  done = 0
  skipped = 0
  failed = @()
  finishedAt = $null
}
$progress | ConvertTo-Json | Set-Content $progressPath -Encoding utf8

for ($c = 0; $c -lt $chunks; $c++) {
  if ($c -lt $From) { continue }
  if ($c -gt [Math]::Min($To, $chunks - 1)) { break }
  $slice = $expected[($c * $ChunkSize)..([Math]::Min(($c + 1) * $ChunkSize - 1, $total - 1))]

  if ($Resume) {
    $remain = @()
    foreach ($e in $slice) {
      if (Test-Path (Join-Path $Out ($e.slug + '.json'))) { $skipped++ } else { $remain += $e }
    }
    $slice = $remain
  }
  if ($slice.Count -eq 0) { Write-Output "== chunk $c/$chunks 全部已存在，跳过"; continue }

  $list = ($slice | ForEach-Object { $_.name }) -join ','
  Write-Output "== chunk $c/$chunks ($($slice.Count) prefabs)"
  $log = "D:\unity-editor\dump-chunk$c.log"
  & $exe -batchmode -quit -projectPath $proj `
    -executeMethod VFXBatchRenderer.DumpSystems `
    -vfxDump $Out -vfxOnly $list `
    -logFile $log 2>&1 | Out-Null
  $code = $LASTEXITCODE

  foreach ($e in $slice) {
    if (Test-Path (Join-Path $Out ($e.slug + '.json'))) { $done++ }
    else { $failed.Add($e.name); Write-Output "  缺失: $($e.name)" }
  }
  Write-Output "  exit=$code 累计完成=$done 失败=$($failed.Count)"

  $progress.done = $done
  $progress.skipped = $skipped
  $progress.failed = $failed.ToArray()
  $progress | ConvertTo-Json | Set-Content $progressPath -Encoding utf8
}

# 冲突 slug：从旧备份恢复，保证旧值零漂移
$kept = @()
foreach ($k in $KeepSlugs) {
  $src = Join-Path $BackupDir ($k + '.json')
  $dst = Join-Path $Out ($k + '.json')
  if (Test-Path $src) { Copy-Item $src $dst -Force; $kept += $k }
}

$progress.finishedAt = (Get-Date).ToString('s')
$progress.failed = $failed.ToArray()
$progress.keptSlugs = $kept
$progress | ConvertTo-Json | Set-Content $progressPath -Encoding utf8
Write-Output "完成：done=$done skipped=$skipped failed=$($failed.Count) kept=$($kept.Count) / total=$total"
