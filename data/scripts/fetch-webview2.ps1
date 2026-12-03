# Download Microsoft WebView2 Fixed Version (x64) once on the build PC.
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$OutDir = Join-Path $Root "src-tauri\WebView2Runtime"
$CacheDir = Join-Path $Root "src-tauri\webview2-cache"
$Marker = Join-Path $OutDir "msedgewebview2.exe"

if (Test-Path $Marker) {
  Write-Host "WebView2 runtime already present: $OutDir"
  exit 0
}

New-Item -ItemType Directory -Force -Path $CacheDir | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Write-Host "Looking up latest WebView2 Fixed Version (x64)..."
$headers = @{
  "User-Agent" = "HanyuDict-build"
  "Accept"     = "application/vnd.github+json"
}
if ($env:GITHUB_TOKEN) {
  $headers["Authorization"] = "Bearer $env:GITHUB_TOKEN"
}
$release = Invoke-RestMethod -Uri "https://api.github.com/repos/westinyang/WebView2RuntimeArchive/releases/latest" -Headers $headers
$asset = $release.assets | Where-Object { $_.name -like "Microsoft.WebView2.FixedVersionRuntime.*.x64.cab" } | Select-Object -First 1
if (-not $asset) {
  throw "Could not find an x64 Fixed Version CAB in the latest WebView2 archive release."
}

$cabPath = Join-Path $CacheDir $asset.name
if (-not (Test-Path $cabPath) -or (Get-Item $cabPath).Length -lt 1MB) {
  $mb = [math]::Round($asset.size / 1MB)
  Write-Host "Downloading $($asset.name) ($mb MB). Build PC needs internet this once..."
  $ProgressPreference = "SilentlyContinue"
  $useBits = -not $env:GITHUB_ACTIONS -and (Get-Command Start-BitsTransfer -ErrorAction SilentlyContinue)
  if ($useBits) {
    try {
      Start-BitsTransfer -Source $asset.browser_download_url -Destination $cabPath -ErrorAction Stop
    } catch {
      Write-Host "BITS failed, using Invoke-WebRequest."
      Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $cabPath -UseBasicParsing
    }
  } else {
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $cabPath -UseBasicParsing
  }
}

$extract = Join-Path $CacheDir "extract"
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
New-Item -ItemType Directory -Force -Path $extract | Out-Null
Write-Host "Extracting CAB..."
& expand.exe $cabPath -F:* $extract | Out-Null
if ($LASTEXITCODE -ne 0) { throw "expand.exe failed" }

$runtimeExe = Get-ChildItem $extract -Recurse -Filter "msedgewebview2.exe" | Select-Object -First 1
if (-not $runtimeExe) { throw "msedgewebview2.exe not found after extracting the CAB." }

$src = $runtimeExe.DirectoryName
if (Test-Path $OutDir) { Remove-Item $OutDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Write-Host "Copying runtime to $OutDir"
Copy-Item -Path (Join-Path $src "*") -Destination $OutDir -Recurse -Force
Remove-Item $extract -Recurse -Force -ErrorAction SilentlyContinue

if (-not (Test-Path $Marker)) { throw "WebView2 runtime copy failed." }
Write-Host "WebView2 runtime ready."