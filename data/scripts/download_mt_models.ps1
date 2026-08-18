# Download quantized OPUS-MT models for offline transformers.js (pivot ZH↔VI via EN).
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not (Test-Path (Join-Path $root "package.json"))) {
  $root = (Get-Location).Path
}
$destRoot = Join-Path $root "public\models\Xenova"
$models = @(
  "opus-mt-zh-en",
  "opus-mt-en-vi",
  "opus-mt-vi-en",
  "opus-mt-en-zh"
)
$files = @(
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "generation_config.json",
  "onnx/encoder_model_quantized.onnx",
  "onnx/decoder_model_merged_quantized.onnx"
)
foreach ($m in $models) {
  foreach ($f in $files) {
    $url = "https://huggingface.co/Xenova/$m/resolve/main/$f"
    $out = Join-Path $destRoot (Join-Path $m $f)
    $dir = Split-Path $out -Parent
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    if ((Test-Path $out) -and ((Get-Item $out).Length -gt 1000)) {
      Write-Host "skip $m/$f"
      continue
    }
    Write-Host "get $m/$f"
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing
    Write-Host "  $((Get-Item $out).Length) bytes"
  }
}
Write-Host "done"
