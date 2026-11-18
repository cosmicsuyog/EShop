$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$processes = @(Get-CimInstance Win32_Process)
$ids = [System.Collections.Generic.HashSet[int]]::new()
foreach ($process in $processes) {
  if ($process.Name -eq 'node.exe' -and $process.CommandLine -like "*$root*") { [void]$ids.Add($process.ProcessId) }
}
do {
  $before = $ids.Count
  foreach ($process in $processes) { if ($ids.Contains($process.ParentProcessId)) { [void]$ids.Add($process.ProcessId) } }
} while ($ids.Count -gt $before)
foreach ($processId in $ids) { Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue }
& "$PSScriptRoot/Invoke-LocalPrisma.ps1" validate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& mongosh 'mongodb://127.0.0.1:27018/eshop_development?replicaSet=eshop-dev' --quiet --file "$PSScriptRoot/Backfill-CartVariants.js"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& "$PSScriptRoot/Invoke-LocalPrisma.ps1" db push
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& "$PSScriptRoot/Invoke-LocalPrisma.ps1" generate
