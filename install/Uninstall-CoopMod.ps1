param(
    [string]$GameDir = '',
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'CoopMod-Common.ps1')

$game = Select-GameDir -GameDir $GameDir -Yes:$Yes
Uninstall-CoopMod -GameDir $game
