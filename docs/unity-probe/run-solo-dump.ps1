# ③b solo 回归 · DumpSystems 刷新（只读 prefab 资产；不改 src / 不改数值 / 不 commit）
# 对 5 个回归 preset 重新导出系统语义（name/renderMode/lengthScale/velocityScale/meshBounds...），
# 与本地 unity-api 提取产物对账；输出 staging 目录，证据不入库。
# 复跑：pwsh docs/unity-probe/run-solo-dump.ps1
$ErrorActionPreference = 'Continue'

$unity = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj  = 'D:\unity-editor\projects\VFXRef'
$lock  = Join-Path $proj 'Temp\TuanjieLockfile'
$out   = 'D:\sgames\fast-vfx\docs\unity-probe\solo-dump'
$logDir = 'D:\sgames\fast-vfx\docs\unity-probe\logs'
New-Item -ItemType Directory -Force $out, $logDir | Out-Null

$names = @(
  'Embers',
  'DeathIce_TripleConeFrezing',
  '4) AoE Spear_sword Blue',
  '10) Mini Shock Nova Buff',
  '5) Curse Debuff',
  'Holy_Buff_Crystals_AoE'
)
$list = ($names -join ',')

if (Test-Path $lock) { throw "工程锁残留（$lock），中止" }

$argList = @(
  '-batchmode', '-quit',
  "-projectPath", $proj,
  '-executeMethod', 'VFXBatchRenderer.DumpSystems',
  "-vfxDump", $out,
  "-vfxOnly", $list,
  '-logFile', (Join-Path $logDir 'solo-dump.log')
)

Write-Host "==> DumpSystems 5 prefabs -> $out"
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
$jsons = @(Get-ChildItem $out -Filter '*.json' -ErrorAction SilentlyContinue)
Write-Host "exit=$code elapsed=$([math]::Round($sw.Elapsed.TotalSeconds,1))s json=$($jsons.Count) lockAfter=$lockAfter residual=$($procs.Id -join ',')"
if ($lockAfter -or $procs) { throw "锁/进程残留" }
