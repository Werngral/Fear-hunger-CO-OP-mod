param(
    [string]$Version = '0.3.0'
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    Write-Host "Версия должна быть в виде 0.3.0, а не '$Version'." -ForegroundColor Red
    exit 1
}

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$stage = Join-Path $dist "fh-coop-v$Version"
$zip = Join-Path $dist "fh-coop-v$Version.zip"

$files = @(
    @{ From = 'CoopMod.js';                  To = 'CoopMod.js' },
    @{ From = 'README.md';                   To = 'README.md' },
    @{ From = 'README.en.md';                To = 'README.en.md' },
    @{ From = 'LICENSE';                     To = 'LICENSE' },
    @{ From = 'CHANGELOG.md';                To = 'CHANGELOG.md' },
    @{ From = 'install\CoopMod-Common.ps1';  To = 'CoopMod-Common.ps1' },
    @{ From = 'install\Install-CoopMod.ps1'; To = 'Install-CoopMod.ps1' },
    @{ From = 'install\Install-CoopMod.bat'; To = 'Install-CoopMod.bat' },
    @{ From = 'install\Uninstall-CoopMod.ps1'; To = 'Uninstall-CoopMod.ps1' },
    @{ From = 'install\Uninstall-CoopMod.bat'; To = 'Uninstall-CoopMod.bat' }
)

foreach ($f in $files) {
    $path = Join-Path $root $f.From
    if (-not (Test-Path $path)) {
        Write-Host "Не найден файл: $path" -ForegroundColor Red
        exit 1
    }
}

$header = Get-Content (Join-Path $root 'CoopMod.js') -TotalCount 12 -Encoding UTF8
$versionLine = $header | Where-Object { $_ -match '@plugindesc' } | Select-Object -First 1
if ($versionLine -and $versionLine -notmatch "v$([regex]::Escape($Version))\b") {
    Write-Host "Внимание: в CoopMod.js указана другая версия, чем $Version." -ForegroundColor Yellow
}

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

foreach ($f in $files) {
    Copy-Item (Join-Path $root $f.From) (Join-Path $stage $f.To) -Force
}

if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal

$hash = (Get-FileHash $zip -Algorithm SHA256).Hash
$hashFile = $zip + '.sha256'
Set-Content -Path $hashFile -Value ("{0}  {1}" -f $hash, (Split-Path -Leaf $zip)) -Encoding ASCII

$sizeKb = [math]::Round((Get-Item $zip).Length / 1KB, 1)
Write-Host ''
Write-Host 'Релиз собран:' -ForegroundColor Green
Write-Host "  $zip ($sizeKb KB)"
Write-Host "  SHA-256: $hash"
Write-Host "  $hashFile"
Write-Host ''
Write-Host 'Прикрепите .zip и .zip.sha256 к релизу на GitHub.'
