$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$dir = Join-Path $root "public\ocr"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$base = "https://cdn.jsdelivr.net/gh/bent2685/ocr-web@v0.1.1/models"
$files = @(
    @{ Name = "ppocrv5_det.onnx"; Min = 2MB },
    @{ Name = "ppocrv5_rec.onnx"; Min = 8MB },
    @{ Name = "ppocrv5_dict.txt"; Min = 20KB }
)

function Save-Model($name, $min) {
    $dest = Join-Path $dir $name
    if ((Test-Path $dest) -and ((Get-Item $dest).Length -ge $min)) {
        Write-Host "Co san $name"
        return
    }
    $url = "$base/$name"
    Write-Host "Tai $name..."
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
    $len = (Get-Item $dest).Length
    if ($len -lt $min) {
        Remove-Item $dest -Force
        throw "File tai ve qua nho ($name, $len byte)."
    }
    $fs = [System.IO.File]::OpenRead($dest)
    $buf = New-Object byte[] 16
    [void]$fs.Read($buf, 0, 16)
    $fs.Close()
    $head = [System.Text.Encoding]::ASCII.GetString($buf)
    if ($head.StartsWith("version")) {
        Remove-Item $dest -Force
        throw "$name la con tro Git LFS, khong phai model."
    }
    Write-Host "Xong: $dest ($len byte)"
}

foreach ($file in $files) {
    Save-Model $file.Name $file.Min
}

foreach ($old in @("chi_sim.traineddata", "worker.min.js")) {
    $path = Join-Path $dir $old
    if (Test-Path $path) { Remove-Item $path -Force }
}
Get-ChildItem $dir -Filter "tesseract-core*" -ErrorAction SilentlyContinue | Remove-Item -Force
Write-Host "Xong PP-OCRv5."
