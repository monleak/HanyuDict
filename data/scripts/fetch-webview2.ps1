# Download the WebView2 Evergreen Standalone Installer (x64).
# This is an offline machine installer. It is not embedded in the app.
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$CacheDir = Join-Path $Root "src-tauri\webview2-cache"
$FileName = "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
$Dest = Join-Path $CacheDir $FileName
$Url = "https://go.microsoft.com/fwlink/?linkid=2124701"
$MinBytes = 80MB
$MaxAgeDays = 30

New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null

if (Test-Path $Dest) {
  $item = Get-Item $Dest
  $ageDays = ((Get-Date) - $item.LastWriteTime).TotalDays
  if ($item.Length -ge $MinBytes -and $ageDays -lt $MaxAgeDays) {
    Write-Host "WebView2 offline installer already present: $Dest"
    exit 0
  }
  Write-Host "Cached installer is stale or too small. Downloading again..."
}

Write-Host "Downloading WebView2 Evergreen Standalone Installer (x64)..."
$tmp = "$Dest.download"
if (Test-Path $tmp) { Remove-Item $tmp -Force }
& curl.exe -fL --retry 3 -o $tmp $Url
if ($LASTEXITCODE -ne 0) { throw "Could not download the WebView2 offline installer." }

$len = (Get-Item $tmp).Length
if ($len -lt $MinBytes) {
  Remove-Item $tmp -Force
  throw "Downloaded file is too small ($len bytes). Expected the offline standalone installer, not the bootstrapper."
}

$fs = [System.IO.File]::OpenRead($tmp)
try {
  $b0 = $fs.ReadByte()
  $b1 = $fs.ReadByte()
} finally {
  $fs.Close()
}
if ($b0 -ne 0x4D -or $b1 -ne 0x5A) {
  Remove-Item $tmp -Force
  throw "Downloaded file is not a Windows executable."
}

if (Test-Path $Dest) { Remove-Item $Dest -Force }
Move-Item $tmp $Dest
$mb = [math]::Round($len / 1MB)
Write-Host "WebView2 offline installer ready ($mb MB)."
exit 0
