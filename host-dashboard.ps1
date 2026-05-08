$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node.exe).Source
$port = 8080

while (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
  $port++
}

Start-Process -FilePath $node -ArgumentList @("server.mjs", $port, "0.0.0.0") -WorkingDirectory $root -WindowStyle Hidden
Start-Sleep -Seconds 2

$addresses = ipconfig | Select-String -Pattern "IPv4 Address|IPv4" | ForEach-Object {
  ($_ -split ":")[-1].Trim()
} | Where-Object {
  $_ -and $_ -notlike "127.*" -and $_ -notlike "169.254.*"
}

Write-Host "PHQ Complaint Dashboard is running."
Write-Host "Open on this computer: http://localhost:$port/task-1/"
foreach ($address in $addresses) {
  Write-Host "Open from another computer on the same network: http://$address`:$port/task-1/"
}
Write-Host "If another computer cannot open it, allow Node.js through Windows Firewall for private networks."
