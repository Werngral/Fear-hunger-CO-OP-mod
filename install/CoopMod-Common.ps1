# Общие функции установщика CoopMod.
# Подключается через ". "$PSScriptRoot\CoopMod-Common.ps1"".

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

function Fail([string]$Text) {
    Write-Host ''
    Write-Host $Text -ForegroundColor Red
    exit 1
}

function Test-GameDir([string]$Dir) {
    if ([string]::IsNullOrWhiteSpace($Dir)) { return $false }
    return (Test-Path (Join-Path $Dir 'Game.exe')) -and
           (Test-Path (Join-Path $Dir 'www\js\plugins.js'))
}

function Get-SteamRoots {
    $roots = @()
    $keys = @(
        'HKCU:\Software\Valve\Steam',
        'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam',
        'HKLM:\SOFTWARE\Valve\Steam'
    )
    foreach ($key in $keys) {
        try {
            $item = Get-ItemProperty -Path $key -ErrorAction Stop
            if ($item.SteamPath) { $roots += $item.SteamPath }
            if ($item.InstallPath) { $roots += $item.InstallPath }
        } catch { }
    }
    return $roots
}

function Get-SteamLibraries {
    $libs = @()
    foreach ($root in (Get-SteamRoots)) {
        $root = $root -replace '/', '\'
        if ($libs -notcontains $root) { $libs += $root }

        $vdf = Join-Path $root 'steamapps\libraryfolders.vdf'
        if (-not (Test-Path $vdf)) { continue }
        $text = Get-Content $vdf -Raw -ErrorAction SilentlyContinue
        if (-not $text) { continue }

        # Новый формат: "path"  "D:\\SteamLibrary"
        foreach ($m in [regex]::Matches($text, '"path"\s+"((?:[^"\\]|\\.)*)"')) {
            $p = $m.Groups[1].Value -replace '\\\\', '\'
            if ($p -and ($libs -notcontains $p)) { $libs += $p }
        }
        # Старый формат: "1"  "D:\\SteamLibrary"
        foreach ($m in [regex]::Matches($text, '"(\d+)"\s+"((?:[^"\\]|\\.)*)"')) {
            $p = $m.Groups[2].Value -replace '\\\\', '\'
            if ($p -match '^[A-Za-z]:' -and ($libs -notcontains $p)) { $libs += $p }
        }
    }
    return $libs
}

function Get-GameInstalls {
    $candidates = @(
        @{ Name = 'Fear & Hunger 2: Termina'; Folders = @('Fear & Hunger 2 Termina', 'Fear & Hunger 2: Termina') },
        @{ Name = 'Fear & Hunger';           Folders = @('Fear & Hunger') }
    )

    $found = @()
    foreach ($lib in (Get-SteamLibraries)) {
        foreach ($game in $candidates) {
            foreach ($folder in $game.Folders) {
                $dir = Join-Path $lib ("steamapps\common\" + $folder)
                if (Test-GameDir $dir) {
                    $found += [pscustomobject]@{ Name = $game.Name; Path = (Resolve-Path $dir).Path }
                }
            }
        }
    }

    $seen = @{}
    $unique = @()
    foreach ($g in $found) {
        $key = $g.Path.TrimEnd('\').ToLowerInvariant()
        if (-not $seen.ContainsKey($key)) {
            $seen[$key] = $true
            $unique += $g
        }
    }
    return $unique
}

function Select-GameDir([string]$GameDir, [switch]$Yes) {
    if ($GameDir) {
        $GameDir = $GameDir.Trim().Trim('"')
        if (-not (Test-GameDir $GameDir)) {
            Fail ("В папке не найдена игра:`n  {0}`nНужна папка, где лежат Game.exe и www\js\plugins.js." -f $GameDir)
        }
        return (Resolve-Path $GameDir).Path
    }

    $games = @(Get-GameInstalls)
    if ($games.Count -eq 0) {
        Write-Host 'Не удалось найти игру автоматически.'
        if ($Yes) { Fail 'Укажите папку игры через -GameDir.' }
        $answer = Read-Host 'Введите папку игры (где лежит Game.exe)'
        $answer = $answer.Trim().Trim('"')
        if (-not (Test-GameDir $answer)) {
            Fail 'В этой папке нет Game.exe и www\js\plugins.js. Проверьте путь.'
        }
        return (Resolve-Path $answer).Path
    }

    if ($games.Count -eq 1 -or $Yes) {
        return $games[0].Path
    }

    Write-Host ''
    Write-Host 'Найдены установки игры:'
    for ($i = 0; $i -lt $games.Count; $i++) {
        Write-Host ('  {0}) {1}' -f ($i + 1), $games[$i].Name)
        Write-Host ('     {0}' -f $games[$i].Path)
    }
    Write-Host ''
    $answer = Read-Host 'Введите номер или путь к папке игры (Enter — 1)'
    $answer = $answer.Trim().Trim('"')
    if (-not $answer) { return $games[0].Path }
    if ($answer -match '^\d+$') {
        $n = [int]$answer
        if ($n -ge 1 -and $n -le $games.Count) { return $games[$n - 1].Path }
        Fail 'Нет такого номера.'
    }
    if (-not (Test-GameDir $answer)) {
        Fail 'В этой папке нет Game.exe и www\js\plugins.js. Проверьте путь.'
    }
    return (Resolve-Path $answer).Path
}

function Find-ModSource {
    $dir = $PSScriptRoot
    $candidates = @(
        (Join-Path $dir 'CoopMod.js'),
        (Join-Path (Split-Path -Parent $dir) 'CoopMod.js'),
        (Join-Path (Split-Path -Parent (Split-Path -Parent $dir)) 'CoopMod.js')
    )
    foreach ($c in $candidates) {
        if (Test-Path $c) { return (Resolve-Path $c).Path }
    }
    return $null
}

function Assert-GameClosed {
    $proc = Get-Process -Name 'Game' -ErrorAction SilentlyContinue
    if ($proc) {
        Fail 'Игра запущена. Закройте Fear & Hunger и запустите установщик снова.'
    }
}

function Install-CoopMod([string]$GameDir, [string]$ModSource) {
    Assert-GameClosed

    $plugins = Join-Path $GameDir 'www\js\plugins.js'
    $pluginDir = Join-Path $GameDir 'www\js\plugins'
    $modDest = Join-Path $pluginDir 'CoopMod.js'

    if (-not (Test-Path $plugins)) {
        Fail ("Не найден файл:`n  {0}`nПохоже, это не папка игры." -f $plugins)
    }
    if (-not (Test-Path $pluginDir)) {
        New-Item -ItemType Directory -Path $pluginDir -Force | Out-Null
    }

    # Резервная копия plugins.js — только первая, до установки мода.
    $pluginsBak = $plugins + '.bak_coop'
    if (-not (Test-Path $pluginsBak)) {
        Copy-Item $plugins $pluginsBak -Force
    }

    # Резервная копия другого CoopMod.js.
    if (Test-Path $modDest) {
        $oldHash = (Get-FileHash $modDest -Algorithm SHA256).Hash
        $newHash = (Get-FileHash $ModSource -Algorithm SHA256).Hash
        if ($oldHash -ne $newHash) {
            $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
            Copy-Item $modDest ($modDest + '.bak-' + $stamp) -Force
            Write-Host ('Старый CoopMod.js сохранён: {0}.bak-{1}' -f $modDest, $stamp)
        }
    }
    Copy-Item $ModSource $modDest -Force

    # plugins.js: сохраняем кодировку и переводы, правим только строку CoopMod.
    $bytes = [IO.File]::ReadAllBytes($plugins)
    $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
    $text = [Text.Encoding]::UTF8.GetString($bytes)
    if ($hasBom -and $text.Length -gt 0 -and $text[0] -eq [char]0xFEFF) {
        $text = $text.Substring(1)
    }
    if (-not $text) { Fail 'Файл plugins.js пуст или не читается.' }

    $nl = if ($text -match "`r`n") { "`r`n" } else { "`n" }

    # Если порт уже меняли — сохраняем его.
    $port = '7777'
    $existing = [regex]::Match($text, '"name"\s*:\s*"CoopMod"[^\r\n]*?"Port"\s*:\s*"(\d+)"')
    if ($existing.Success) { $port = $existing.Groups[1].Value }

    $lines = $text -split "`r?`n"
    $kept = @()
    foreach ($line in $lines) {
        if ($line -match '"name"\s*:\s*"CoopMod"') { continue }
        $kept += $line
    }
    $text = $kept -join $nl

    $close = $text.LastIndexOf(']')
    if ($close -lt 0) { Fail 'В plugins.js не найден конец списка плагинов.' }

    $before = $text.Substring(0, $close).TrimEnd()
    $after = $text.Substring($close)
    $last = if ($before.Length -gt 0) { [string]$before[$before.Length - 1] } else { '' }
    if ($last -ne '[' -and $last -ne ',') { $before += ',' }

    $entry = '{"name":"CoopMod","status":true,"description":"Кооператив","parameters":{"Port":"' + $port + '"}}'
    $text = $before + $nl + $entry + $nl + $after

    $count = ([regex]::Matches($text, '"name"\s*:\s*"CoopMod"')).Count
    if ($count -ne 1) { Fail 'Не удалось корректно записать мод в plugins.js. Файл не изменён.' }

    $enc = New-Object System.Text.UTF8Encoding($hasBom)
    [IO.File]::WriteAllText($plugins, $text, $enc)

    Write-Host ''
    Write-Host 'Готово! Мод установлен.' -ForegroundColor Green
    Write-Host ('  Игра:      {0}' -f $GameDir)
    Write-Host ('  Мод:       {0}' -f $modDest)
    Write-Host ('  Порт:      {0}' -f $port)
    Write-Host ('  Копия:     {0}' -f $pluginsBak)
    Write-Host ''
    Write-Host 'Запустите игру — в главном меню появится пункт «Кооператив».'
}

function Uninstall-CoopMod([string]$GameDir) {
    Assert-GameClosed

    $plugins = Join-Path $GameDir 'www\js\plugins.js'
    $modDest = Join-Path $GameDir 'www\js\plugins\CoopMod.js'

    if (Test-Path $plugins) {
        $bytes = [IO.File]::ReadAllBytes($plugins)
        $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
        $text = [Text.Encoding]::UTF8.GetString($bytes)
        if ($hasBom -and $text.Length -gt 0 -and $text[0] -eq [char]0xFEFF) {
            $text = $text.Substring(1)
        }
        $nl = if ($text -match "`r`n") { "`r`n" } else { "`n" }
        $lines = $text -split "`r?`n"
        $kept = @()
        $changed = $false
        foreach ($line in $lines) {
            if ($line -match '"name"\s*:\s*"CoopMod"') { $changed = $true; continue }
            $kept += $line
        }
        if ($changed) {
            $enc = New-Object System.Text.UTF8Encoding($hasBom)
            [IO.File]::WriteAllText($plugins, ($kept -join $nl), $enc)
        }
    }

    if (Test-Path $modDest) {
        Remove-Item $modDest -Force
    }

    Write-Host ''
    Write-Host 'Мод удалён. Перевод и другие моды не тронуты.' -ForegroundColor Green
    Write-Host ('  Игра: {0}' -f $GameDir)
    Write-Host ''
    Write-Host 'Если нужно вернуть игру полностью, проверьте целостность файлов в Steam.'
}
