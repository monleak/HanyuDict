#Requires -Version 5.1
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

function Fail([string]$Message) {
  Write-Host ""
  Write-Host "[Loi] $Message" -ForegroundColor Red
  exit 1
}

function Need-Command([string]$Name, [string]$Hint) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    Fail $Hint
  }
}

Write-Host ""
Write-Host "============================================"
Write-Host "  HanyuDict - ZIP va bo cai WebView2 offline"
Write-Host "============================================"
Write-Host ""

Need-Command "node" "Chua cai Node.js 20+: https://nodejs.org/"
Need-Command "npm" "Khong tim thay npm."
Need-Command "rustc" "Chua cai Rust: https://rustup.rs/"
Need-Command "cargo" "Khong tim thay cargo (cai Rust roi mo lai cua so lenh)."

Write-Host "Node:  $(node -v)"
Write-Host "npm:   $(npm -v)"
Write-Host "Rust:  $(rustc --version)"
Write-Host ""

function Get-Python {
  if (Get-Command python -ErrorAction SilentlyContinue) { return "python" }
  if (Get-Command py -ErrorAction SilentlyContinue) { return "py" }
  return $null
}

function Invoke-Python([string]$Py, [string[]]$PyArgs) {
  if (-not $PyArgs -or $PyArgs.Count -eq 0) {
    Fail "Loi goi Python: thieu duong dan script."
  }
  if ($Py -eq "py") { & py -3 @PyArgs } else { & python @PyArgs }
}

function Ensure-Zhconv([string]$Py) {
  if ($Py -eq "py") {
    & py -3 -c "import zhconv" 2>$null | Out-Null
  } else {
    & python -c "import zhconv" 2>$null | Out-Null
  }
  if ($LASTEXITCODE -eq 0) { return }
  Write-Host "      Cai goi zhconv..."
  Invoke-Python $Py @("-m", "pip", "install", "zhconv")
  if ($LASTEXITCODE -ne 0) { Fail "Khong cai duoc zhconv. Chay: pip install zhconv" }
}

function Get-ExpectedCoreVersion {
  $script = Join-Path $PSScriptRoot "data\scripts\build_core.py"
  $line = Select-String -Path $script -Pattern '^CORE_VERSION\s*=\s*"([^"]+)"' | Select-Object -First 1
  if ($line) { return $line.Matches[0].Groups[1].Value }
  return $null
}

function Get-SqliteMeta([string]$DbPath, [string]$Py) {
  $probe = Join-Path $PSScriptRoot "data\scripts\core_meta.py"
  $out = Invoke-Python $Py @($probe, $DbPath)
  if ($LASTEXITCODE -ne 0) { return $null }
  $lines = @($out | ForEach-Object { "$_".Trim() } | Where-Object { $_ -ne "" })
  if ($lines.Count -lt 2) { return $null }
  return @{ Version = $lines[0]; EnVi = [int]$lines[1] }
}

$core = Join-Path $PSScriptRoot "src-tauri\resources\core.sqlite"
$needDict = -not (Test-Path $core)
$py = Get-Python
$expectedVer = Get-ExpectedCoreVersion
if (-not $needDict) {
  if (-not $py) {
    Write-Host "[1/5] Da co core.sqlite nhung khong kiem tra duoc phien ban (thieu Python)."
  } else {
    $meta = Get-SqliteMeta $core $py
    if (-not $meta) {
      $needDict = $true
      Write-Host "[1/5] core.sqlite khong doc duoc - se build lai."
    } elseif ($expectedVer -and $meta.Version -ne $expectedVer) {
      $needDict = $true
      Write-Host "[1/5] core.sqlite phien ban $($meta.Version) (can $expectedVer) - se build lai."
    } elseif ($meta.EnVi -lt 1) {
      $needDict = $true
      Write-Host "[1/5] core.sqlite thieu goi Anh-Viet - se build lai."
    } else {
      Write-Host "[1/5] Da co core.sqlite (v$($meta.Version), co Anh-Viet) - bo qua buoc tu dien."
    }
  }
}

if ($needDict) {
  Write-Host "[1/5] Dang build core.sqlite (CVDICT + Anh-Viet)..."
  if (-not $py) {
    Fail "Can Python 3.10+ de tao core.sqlite, hoac chay: python data\scripts\build_core.py"
  }
  $cvdict = Join-Path $PSScriptRoot "data\raw\CVDICT.u8"
  if (-not (Test-Path $cvdict)) {
    Fail "Thieu data\raw\CVDICT.u8. Tai CVDICT roi dat vao data\raw\. Xem README.md"
  }
  $enVi = Join-Path $PSScriptRoot "data\scripts\en_vi_entries.py"
  if (-not (Test-Path $enVi)) {
    Fail "Thieu data\scripts\en_vi_entries.py (du lieu Anh-Viet)."
  }
  Ensure-Zhconv $py
  Invoke-Python $py @((Join-Path $PSScriptRoot "data\scripts\build_core.py"))
  if ($LASTEXITCODE -ne 0) { Fail "Build tu dien loi that bai." }
}

$icon = Join-Path $PSScriptRoot "src-tauri\icons\icon.ico"
if (-not (Test-Path $icon)) {
  $png = Join-Path $PSScriptRoot "src\assets\hanyudict-icon.png"
  if (-not (Test-Path $png)) { Fail "Khong co file icon." }
  Write-Host "      Thieu icon - dang tao tu src\assets\hanyudict-icon.png"
  & npx.cmd tauri icon $png
  if ($LASTEXITCODE -ne 0) { Fail "Khong tao duoc icon." }
}

Write-Host "[2/5] Tai bo cai WebView2 offline (may build can mang lan nay)..."
$fetch = Join-Path $PSScriptRoot "data\scripts\fetch-webview2.ps1"
& powershell -NoProfile -ExecutionPolicy Bypass -File $fetch
if ($LASTEXITCODE -ne 0) { Fail "Khong tai duoc bo cai WebView2 offline." }
$wvName = "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
$wvSrc = Join-Path $PSScriptRoot "src-tauri\webview2-cache\$wvName"
if (-not (Test-Path $wvSrc)) { Fail "Thieu $wvName" }
if ((Get-Item $wvSrc).Length -lt 80MB) { Fail "Bo cai WebView2 qua nho, co the khong phai ban offline." }

Write-Host "[3/5] Cai dependency npm..."
& npm.cmd install
if ($LASTEXITCODE -ne 0) { Fail "npm install that bai." }

$ocr = Join-Path $PSScriptRoot "public\ocr\ppocrv5_rec.onnx"
$ocrOk = (Test-Path $ocr) -and ((Get-Item $ocr).Length -ge 8MB)
if (-not $ocrOk) {
  Write-Host "      Tai du lieu nhan dang chu..."
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "data\scripts\download_ocr.ps1")
  if ($LASTEXITCODE -ne 0) { Fail "Khong tai duoc du lieu nhan dang chu." }
}

Write-Host ""
Write-Host "[4/5] Build app..."
Write-Host ""
& npm.cmd run tauri -- build --no-bundle
if ($LASTEXITCODE -ne 0) {
  Fail "Build that bai. Thuong do thieu Visual Studio Build Tools (C++): https://visualstudio.microsoft.com/visual-cpp-build-tools/"
}

Write-Host ""
Write-Host "[5/5] Tao release\HanyuDict.zip ..."
$release = Join-Path $PSScriptRoot "release"
$stage = Join-Path $PSScriptRoot ".pack-stage"
$appDir = Join-Path $stage "HanyuDict"
$exeSrc = Join-Path $PSScriptRoot "src-tauri\target\release\hanyudict.exe"
if (-not (Test-Path $exeSrc)) { Fail "Khong thay src-tauri\target\release\hanyudict.exe" }

if (Test-Path $release) { Remove-Item $release -Recurse -Force }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $appDir "resources") | Out-Null
New-Item -ItemType Directory -Force -Path $release | Out-Null

Copy-Item $exeSrc (Join-Path $appDir "HanyuDict.exe") -Force
Copy-Item (Join-Path $PSScriptRoot "src-tauri\resources\*") (Join-Path $appDir "resources") -Force

foreach ($dll in @("vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll")) {
  $from = Join-Path $env:SystemRoot "System32\$dll"
  if (Test-Path $from) { Copy-Item $from $appDir -Force }
}

@(
  "HanyuDict"
  ""
  "1. Giai nen file zip ra o dia may hoac USB."
  "2. Mo thu muc HanyuDict roi chay HanyuDict.exe"
  ""
  "May dich can WebView2 Runtime (x64). Windows 11 thuong da co san."
  "Neu app khong mo duoc, chay file cai offline nam canh file zip:"
  "  MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
  "Cai mot lan, khong can mang. Roi mo lai HanyuDict.exe."
  ""
  "May dich: Windows 10/11 64-bit."
  "Khong chay tu duong mang UNC (\\server\share)."
) | Set-Content -Path (Join-Path $appDir "DOC-CHAY.txt") -Encoding UTF8

$zip = Join-Path $release "HanyuDict.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Write-Host "Dang nen ZIP..."
& tar.exe -a -c -f $zip -C $stage "HanyuDict"
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $zip)) { Fail "Khong tao duoc release\HanyuDict.zip" }

$wvDst = Join-Path $release $wvName
Copy-Item $wvSrc $wvDst -Force
if (-not (Test-Path $wvDst)) { Fail "Khong chep duoc bo cai WebView2 vao thu muc release." }

Remove-Item $stage -Recurse -Force

Write-Host ""
Write-Host "============================================"
Write-Host "  Xong."
Write-Host "============================================"
Write-Host ""
Write-Host "Copy hai file nay sang may kia (de canh nhau):"
Write-Host "  $zip"
Write-Host "  $wvDst"
Write-Host ""
Write-Host "May kia: giai nen zip, roi mo HanyuDict.exe"
Write-Host "Neu thieu WebView2, chay file cai offline o tren (khong can mang)."
Write-Host ""

if ($env:GITHUB_ACTIONS -eq "true") {
  Write-Host "GitHub Actions: khong mo Explorer."
} else {
  Start-Process explorer.exe -ArgumentList $release
}
exit 0