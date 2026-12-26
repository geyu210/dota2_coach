#Requires -Version 5.1
param(
    [string]$DotaPath = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Dota2 Coach - Windows 11 GSI 一键联动安装工具" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfgSource = Join-Path $scriptDir "gamestate_integration_dota2_coach.cfg"

if (-not (Test-Path $cfgSource)) {
    Write-Host "[错误] 找不到配置文件模板：$cfgSource" -ForegroundColor Red
    exit 1
}

function Find-SteamRoots {
    $roots = New-Object System.Collections.Generic.List[string]
    $regPaths = @(
        @{ Path = "HKCU:\Software\Valve\Steam"; Name = "SteamPath" },
        @{ Path = "HKLM:\SOFTWARE\WOW6432Node\Valve\Steam"; Name = "InstallPath" },
        @{ Path = "HKLM:\SOFTWARE\Valve\Steam"; Name = "InstallPath" }
    )

    foreach ($entry in $regPaths) {
        try {
            if (Test-Path $entry.Path) {
                $val = (Get-ItemProperty -Path $entry.Path -Name $entry.Name -ErrorAction SilentlyContinue).($entry.Name)
                if ($val) {
                    $normalized = $val -replace "/", "\"
                    if ((Test-Path $normalized) -and (-not $roots.Contains($normalized))) {
                        $roots.Add($normalized)
                    }
                }
            }
        } catch {}
    }

    foreach ($fallback in @(
        "C:\Program Files (x86)\Steam",
        "C:\Program Files\Steam",
        "D:\Steam",
        "D:\SteamLibrary",
        "E:\Steam",
        "E:\SteamLibrary",
        "F:\Steam",
        "F:\SteamLibrary"
    )) {
        if ((Test-Path $fallback) -and (-not $roots.Contains($fallback))) {
            $roots.Add($fallback)
        }
    }

    $libraries = New-Object System.Collections.Generic.List[string]
    foreach ($root in $roots) {
        if (-not $libraries.Contains($root)) {
            $libraries.Add($root)
        }
        $vdf = Join-Path $root "steamapps\libraryfolders.vdf"
        if (Test-Path $vdf) {
            try {
                $content = Get-Content -Path $vdf -Raw -Encoding UTF8
                $matches = [regex]::Matches($content, '"path"\s+"([^"]+)"')
                foreach ($m in $matches) {
                    $lib = $m.Groups[1].Value -replace "\\\\", "\"
                    if ((Test-Path $lib) -and (-not $libraries.Contains($lib))) {
                        $libraries.Add($lib)
                    }
                }
                $legacyMatches = [regex]::Matches($content, '"\d+"\s+"([A-Za-z]:[^"]+)"')
                foreach ($m in $legacyMatches) {
                    $lib = $m.Groups[1].Value -replace "\\\\", "\"
                    if ((Test-Path $lib) -and (-not $libraries.Contains($lib))) {
                        $libraries.Add($lib)
                    }
                }
            } catch {}
        }
    }

    return $libraries
}

function Resolve-AllDotaCfgDirs([string]$ManualPath) {
    $found = New-Object System.Collections.Generic.List[string]
    if ($ManualPath) {
        $trimmed = $ManualPath.Trim().Trim('"')
        $candidates = @(
            $trimmed,
            (Join-Path $trimmed "game\dota\cfg"),
            (Join-Path $trimmed "dota 2 beta\game\dota\cfg"),
            (Join-Path $trimmed "steamapps\common\dota 2 beta\game\dota\cfg")
        )
        foreach ($cand in $candidates) {
            if (Test-Path $cand) {
                if ($cand.EndsWith("gamestate_integration", [System.StringComparison]::OrdinalIgnoreCase)) {
                    if (-not $found.Contains($cand)) { $found.Add($cand) }
                } elseif ((Test-Path (Join-Path $cand "video.txt")) -or ((Split-Path -Leaf $cand) -eq "cfg")) {
                    $g = Join-Path $cand "gamestate_integration"
                    if (-not $found.Contains($g)) { $found.Add($g) }
                }
            }
        }
        return $found
    }

    # Priority 1: Check currently running dota2.exe exact path!
    try {
        $proc = Get-CimInstance Win32_Process -Filter "Name='dota2.exe'" -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($proc -and $proc.ExecutablePath) {
            # ...\dota 2 beta\game\bin\win64\dota2.exe -> ...\dota 2 beta\game\dota\cfg\gamestate_integration
            $gameDir = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $proc.ExecutablePath))
            $liveCfg = Join-Path $gameDir "dota\cfg"
            if (Test-Path $liveCfg) {
                $liveGsi = Join-Path $liveCfg "gamestate_integration"
                if (-not $found.Contains($liveGsi)) { $found.Add($liveGsi) }
            }
        }
    } catch {}

    # Priority 2: Check all Steam libraries across all EXISTING drives, preferring ones that actually have dota2.exe
    $libraries = Find-SteamRoots
    $existingRoots = Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { $_.Root }
    foreach ($root in $existingRoots) {
        foreach ($sub in @("SteamLibrary", "Steam", "Games\SteamLibrary", "Program Files (x86)\Steam", "Program Files\Steam")) {
            $p = [System.IO.Path]::Combine($root, $sub)
            if ((Test-Path -LiteralPath $p) -and (-not $libraries.Contains($p))) {
                $libraries.Add($p)
            }
        }
    }

    foreach ($lib in $libraries) {
        $dotaExe = Join-Path $lib "steamapps\common\dota 2 beta\game\bin\win64\dota2.exe"
        $cfgDir = Join-Path $lib "steamapps\common\dota 2 beta\game\dota\cfg"
        if ((Test-Path $dotaExe) -and (Test-Path $cfgDir)) {
            $gsiDir = Join-Path $cfgDir "gamestate_integration"
            if (-not $found.Contains($gsiDir)) { $found.Add($gsiDir) }
        }
    }

    # Fallback: any library with a cfg folder
    if ($found.Count -eq 0) {
        foreach ($lib in $libraries) {
            $cfgDir = Join-Path $lib "steamapps\common\dota 2 beta\game\dota\cfg"
            if (Test-Path $cfgDir) {
                $gsiDir = Join-Path $cfgDir "gamestate_integration"
                if (-not $found.Contains($gsiDir)) { $found.Add($gsiDir) }
            }
        }
    }

    return $found
}

$targetDirs = Resolve-AllDotaCfgDirs -ManualPath $DotaPath

if ($targetDirs.Count -eq 0) {
    Write-Host "[提示] 未自动找到 Dota 2 安装目录。" -ForegroundColor Yellow
    Write-Host "请把 Steam 里的 dota 2 beta 文件夹路径粘贴进来（例如 H:\SteamLibrary\steamapps\common\dota 2 beta）："
    $manualInput = Read-Host "Dota 2 目录"
    $targetDirs = Resolve-AllDotaCfgDirs -ManualPath $manualInput
}

if ($targetDirs.Count -eq 0) {
    Write-Host ""
    Write-Host "[失败] 依然无法定位 Dota 2 的 cfg 目录。" -ForegroundColor Red
    Write-Host "你也可以手动把下面这个文件："
    Write-Host "  $cfgSource" -ForegroundColor Yellow
    Write-Host "复制到："
    Write-Host "  <你的Dota2目录>\game\dota\cfg\gamestate_integration\" -ForegroundColor Yellow
    exit 1
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$cfgText = [System.IO.File]::ReadAllText($cfgSource, [System.Text.Encoding]::UTF8)

foreach ($targetDir in $targetDirs) {
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }
    $cfgDest = Join-Path $targetDir "gamestate_integration_dota2_coach.cfg"
    [System.IO.File]::WriteAllText($cfgDest, $cfgText, $utf8NoBom)
    Write-Host "[成功] 已写入官方 GSI 配置文件：" -ForegroundColor Green
    Write-Host "  $cfgDest" -ForegroundColor White
}
Write-Host ""

try {
    Set-Clipboard -Value "-gamestateintegration"
    Write-Host "[贴心提示] 已自动把启动项 -gamestateintegration 复制到剪贴板！" -ForegroundColor Green
} catch {}

Write-Host ""
Write-Host "最后只需在 Steam 里做一次设置（仅需做这一次）：" -ForegroundColor Yellow
Write-Host "  1. 打开 Steam，右键 Dota 2 -> 属性 -> 通用"
Write-Host "  2. 在【启动选项】里直接按 Ctrl+V 粘贴：-gamestateintegration"
Write-Host "  3. 如果 Dota 2 当前开着，重启一次游戏即可生效"
Write-Host ""
Write-Host "完成后，以后打游戏前双击【2_启动语音教练.bat】即可自动对时+后台报点！" -ForegroundColor Cyan
Write-Host ""
