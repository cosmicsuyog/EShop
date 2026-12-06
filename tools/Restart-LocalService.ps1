param([Parameter(Mandatory=$true)][string]$Service)
$ErrorActionPreference = 'Stop'
if ($Service -notin @('product-service','auth-service','api-gateway')) { throw 'Unsupported service' }
$root = Split-Path -Parent $PSScriptRoot
$processes = @(Get-CimInstance Win32_Process)
$roots = @($processes | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like "*$root*nx.js*serve $Service*" })
$ids = [System.Collections.Generic.HashSet[int]]::new()
foreach ($process in $roots) { [void]$ids.Add($process.ProcessId) }
do {
  $before = $ids.Count
  foreach ($process in $processes) { if ($ids.Contains($process.ParentProcessId)) { [void]$ids.Add($process.ProcessId) } }
} while ($ids.Count -gt $before)
foreach ($processId in $ids) { Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue }
$env:NX_NO_CLOUD = 'true'
$env:NX_ISOLATE_PLUGINS = 'false'
Start-Process powershell -WindowStyle Hidden -WorkingDirectory $root -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"$root/tools/Invoke-LocalNx.ps1",'serve',$Service) -RedirectStandardOutput "$env:TEMP/eshop-$Service.out.log" -RedirectStandardError "$env:TEMP/eshop-$Service.err.log"
Write-Output "Restarted $Service"
