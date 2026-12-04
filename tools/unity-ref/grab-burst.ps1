$exe = 'D:\unity-editor\editor\2022.3.62t18\Editor\Tuanjie.exe'
$out = 'D:\unity-editor\pkg'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$args = @('-batchmode','-quit','-projectPath','D:\unity-editor\projects\VFXRef','-logFile','D:\unity-editor\pkg4.log')
$p = Start-Process -FilePath $exe -ArgumentList $args -NoNewWindow -PassThru
$deadline = (Get-Date).AddMinutes(10)
$seen = @{}
while ((Get-Date) -lt $deadline) {
  if ($p.HasExited) { "editor exited: $($p.ExitCode)"; break }
  $tmps = Get-ChildItem 'C:\Users\huanh\AppData\Local\Tuanjie\cache\packages' -Directory -Filter '.tmp-*' -ErrorAction SilentlyContinue
  foreach ($t in $tmps) {
    $files = Get-ChildItem $t.FullName -Recurse -File -ErrorAction SilentlyContinue
    foreach ($f in $files) {
      if ($f.Name -like '*.tgz' -and $f.Length -gt 1000000 -and -not $seen.ContainsKey($f.Name)) {
        $seen[$f.Name] = 1
        $dest = Join-Path $out $f.Name
        try { Copy-Item $f.FullName $dest -Force; "grabbed $($f.Name) $([math]::Round($f.Length/1MB,1))MB" } catch { "copy failed $($f.Name)" }
      }
    }
  }
  Start-Sleep -Milliseconds 600
}
if (-not $p.HasExited) { $p.WaitForExit(60000) | Out-Null }
"done; grabbed=$($seen.Count)"
Get-ChildItem $out -Filter '*.tgz' | Select-Object Name,@{n='MB';e={[math]::Round($_.Length/1MB,1)}}
