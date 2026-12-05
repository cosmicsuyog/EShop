$root = Split-Path -Parent $PSScriptRoot
$env:NX_NO_CLOUD = 'true'
$env:NX_ISOLATE_PLUGINS = 'false'
foreach ($entry in @(@('user-ui',3000), @('seller-ui',3001))) {
  $name = $entry[0]
  Start-Process powershell -WindowStyle Hidden -WorkingDirectory $root -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"$root/tools/Invoke-LocalNx.ps1",'dev',$name,"--port=$($entry[1])") -RedirectStandardOutput "$env:TEMP/eshop-$name.out.log" -RedirectStandardError "$env:TEMP/eshop-$name.err.log"
}
