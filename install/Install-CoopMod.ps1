param(
    [string]$GameDir = '',
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'CoopMod-Common.ps1')

$modSource = Find-ModSource
if (-not $modSource) {
    Fail "Не найден CoopMod.js рядом с установщиком.`nРаспакуйте архив целиком и запустите Install-CoopMod.bat из его папки."
}

$game = Select-GameDir -GameDir $GameDir -Yes:$Yes
Install-CoopMod -GameDir $game -ModSource $modSource
