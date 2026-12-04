param([int]$ChunkSize = 25, [int]$From = 0, [int]$To = 999)

$exe = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$proj = 'D:\unity-editor\projects\VFXRef'
$out = 'D:\sgames\fast-vfx\public\unity-presets\unity-api'

$names = Get-ChildItem (Join-Path $proj 'Assets') -Recurse -Filter '*.prefab' |
  ForEach-Object { $_.BaseName } | Sort-Object -Unique
$chunks = @()
for ($i = 0; $i -lt $names.Count; $i += $ChunkSize) {
  $chunks += , @($names[$i..([Math]::Min($i + $ChunkSize - 1, $names.Count - 1))])
}
Write-Output "prefabs=$($names.Count) chunks=$($chunks.Count)"

function Clear-Lock {
  Get-Process -Name Tuanjie -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like '*Editor\Tuanjie.exe' } |
    Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  $lock = Join-Path $proj 'Temp\UnityLockfile'
  if (Test-Path $lock) { Remove-Item $lock -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1
}

for ($c = $From; $c -lt [Math]::Min($To, $chunks.Count); $c++) {
  Clear-Lock
  $list = ($chunks[$c] -join ',')
  Write-Output "== chunk $c/$($chunks.Count) ($($chunks[$c].Count) prefabs)"
  & $exe -batchmode -quit -projectPath $proj `
    -executeMethod VFXBatchRenderer.DumpSystems `
    -vfxDump $out -vfxOnly $list `
    -logFile "D:\unity-editor\dump-chunk$c.log" 2>&1 | Out-Null
  $n = (Get-ChildItem $out -Filter '*.json' -ErrorAction SilentlyContinue).Count
  Write-Output "exit=$LASTEXITCODE total=$n"
}
