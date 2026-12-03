$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$dir = Join-Path $root "public\ocr"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$dest = Join-Path $dir "chi_sim.traineddata"
$url = "https://github.com/tesseract-ocr/tessdata/raw/main/chi_sim.traineddata"
Write-Host "Tai chi_sim.traineddata..."
Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
$len = (Get-Item $dest).Length
if ($len -lt 1MB) {
    Remove-Item $dest -Force
    throw "File tai ve qua nho ($len byte). Co the la con tro Git LFS, khong phai model."
}

node (Join-Path $PSScriptRoot "copy-ocr-runtime.mjs")
Write-Host "Xong: $dest ($len byte)"
