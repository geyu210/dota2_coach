#Requires -Version 5.1
$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfgTemplate = Join-Path $scriptDir "gamestate_integration_dota2_coach.cfg"

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Dota2 Coach - 一键排查为什么游戏里没收到消息" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check running dota2.exe path and launch options
Write-Host "[检查 1/4] 正在检查 Dota 2 进程、真实安装路径与启动项..." -ForegroundColor Yellow
$dotaProc = Get-CimInstance Win32_Process -Filter "Name='dota2.exe'" -ErrorAction SilentlyContinue | Select-Object -First 1

if (-not $dotaProc) {
    Write-Host "  [提示] 当前 Dota 2 没有运行。请先打开 Dota 2（进入主界面或斧王岛/人机）再跑一次本诊断更准。" -ForegroundColor Yellow
} else {
    Write-Host "  Dota 2 真实路径：$($dotaProc.ExecutablePath)" -ForegroundColor White
    $cmd = [string]$dotaProc.CommandLine
    if ($cmd -match "(?i)-gamestateintegration") {
        Write-Host "  [通过] 启动参数已包含 -gamestateintegration！" -ForegroundColor Green
    } else {
        Write-Host "  [发现问题!!] 当前运行的 Dota 2 没有带 -gamestateintegration 启动项！" -ForegroundColor Red
        Write-Host "  完整启动命令：$cmd" -ForegroundColor Gray
        Write-Host "  -> 解决办法：Steam 右键 Dota 2 -> 属性 -> 通用 -> 启动选项填入 -gamestateintegration，然后【完全退出并重启 Dota 2】！" -ForegroundColor Yellow
    }

    # Check matching cfg in the ACTUAL running Dota 2 folder
    $gameDir = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $dotaProc.ExecutablePath))
    $liveCfgDir = Join-Path $gameDir "dota\cfg\gamestate_integration"
    $liveCfgFile = Join-Path $liveCfgDir "gamestate_integration_dota2_coach.cfg"
    if (Test-Path -LiteralPath $liveCfgFile) {
        Write-Host "  [通过] 真实 Dota 2 目录中已存在配置文件：$liveCfgFile" -ForegroundColor Green
    } else {
        Write-Host "  [发现问题!!] 真实 Dota 2 目录里缺少配置文件（之前可能装到了别的盘的旧 Steam 目录）！" -ForegroundColor Red
        Write-Host "  缺少位置：$liveCfgFile" -ForegroundColor Yellow
        if (Test-Path -LiteralPath $cfgTemplate) {
            if (-not (Test-Path -LiteralPath $liveCfgDir)) {
                New-Item -ItemType Directory -Path $liveCfgDir -Force | Out-Null
            }
            $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
            $cfgText = [System.IO.File]::ReadAllText($cfgTemplate, [System.Text.Encoding]::UTF8)
            [System.IO.File]::WriteAllText($liveCfgFile, $cfgText, $utf8NoBom)
            Write-Host "  [已自动修复] 已把配置文件写入真实的 Dota 2 目录！请【重启一次 Dota 2】即可生效！" -ForegroundColor Green
        }
    }
}

Write-Host ""
Write-Host "[检查 2/4] 扫描 Steam 全部游戏库与本机所有盘符的配置文件..." -ForegroundColor Yellow
$candidateRoots = New-Object System.Collections.Generic.List[string]
foreach ($reg in @(
    @{ Path = "HKCU:\Software\Valve\Steam"; Name = "SteamPath" },
    @{ Path = "HKLM:\SOFTWARE\WOW6432Node\Valve\Steam"; Name = "InstallPath" },
    @{ Path = "HKLM:\SOFTWARE\Valve\Steam"; Name = "InstallPath" }
)) {
    try {
        if (Test-Path $reg.Path) {
            $val = (Get-ItemProperty -Path $reg.Path -Name $reg.Name -ErrorAction SilentlyContinue).($reg.Name)
            if ($val) {
                $norm = $val -replace "/", "\"
                if ((Test-Path -LiteralPath $norm) -and (-not $candidateRoots.Contains($norm))) {
                    $candidateRoots.Add($norm)
                }
                $vdf = [System.IO.Path]::Combine($norm, "steamapps\libraryfolders.vdf")
                if (Test-Path -LiteralPath $vdf) {
                    $vdfText = Get-Content -LiteralPath $vdf -Raw -Encoding UTF8
                    foreach ($m in [regex]::Matches($vdfText, '"path"\s+"([^"]+)"')) {
                        $lib = $m.Groups[1].Value -replace "\\\\", "\"
                        if ((Test-Path -LiteralPath $lib) -and (-not $candidateRoots.Contains($lib))) {
                            $candidateRoots.Add($lib)
                        }
                    }
                }
            }
        }
    } catch {}
}

$existingRoots = Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { $_.Root }
foreach ($root in $existingRoots) {
    foreach ($sub in @("Program Files (x86)\Steam", "Program Files\Steam", "Steam", "SteamLibrary", "Games\SteamLibrary")) {
        $cand = [System.IO.Path]::Combine($root, $sub)
        if ((Test-Path -LiteralPath $cand) -and (-not $candidateRoots.Contains($cand))) {
            $candidateRoots.Add($cand)
        }
    }
}

$foundAny = $false
foreach ($lib in $candidateRoots) {
    $dotaRoot = [System.IO.Path]::Combine($lib, "steamapps\common\dota 2 beta")
    if (Test-Path -LiteralPath $dotaRoot) {
        $hasExe = Test-Path -LiteralPath ([System.IO.Path]::Combine($dotaRoot, "game\bin\win64\dota2.exe"))
        $cfgFile = [System.IO.Path]::Combine($dotaRoot, "game\dota\cfg\gamestate_integration\gamestate_integration_dota2_coach.cfg")
        $hasCfg = Test-Path -LiteralPath $cfgFile
        $foundAny = $true
        $exeTag = if ($hasExe) { "有dota2.exe(真目录)" } else { "无exe(旧残留)" }
        $cfgTag = if ($hasCfg) { "已装cfg" } else { "未装cfg" }
        Write-Host ("  目录：{0}  [{1} | {2}]" -f $dotaRoot, $exeTag, $cfgTag) -ForegroundColor White
    }
}
if (-not $foundAny) {
    Write-Host "  未在常见 Steam 库路径发现 dota 2 beta 目录（打开 Dota 2 后再运行本脚本可直接锁定真实路径）。" -ForegroundColor Gray
}

Write-Host ""
Write-Host "[检查 3/4] 检查本地教练服务 http://127.0.0.1:41234/api/state ..." -ForegroundColor Yellow
try {
    $st = Invoke-RestMethod -Uri "http://127.0.0.1:41234/api/state" -TimeoutSec 3
    Write-Host "  [通过] 本地教练运行中！引擎=$($st.backend) | 收到GSI包数=$($st.gsiPacketCount)" -ForegroundColor Green
    Write-Host "  当前状态：gsiConnected=$($st.gsiConnected) | inMatch=$($st.inMatch) | gameState=$($st.gameState) | 时钟=$($st.clockText) | 英雄=$($st.heroName)" -ForegroundColor White
    if ([int]$st.gsiPacketCount -eq 0) {
        Write-Host "  [结论] 教练程序正常，但【从未收到 Dota 2 发来的数据包】——问题在上面检查 1（启动项未带 -gamestateintegration、装错盘、或未重启 Dota 2）。" -ForegroundColor Yellow
    } else {
        Write-Host "  [结论] Dota 2 已经成功把消息发给教练了！" -ForegroundColor Green
    }
} catch {
    Write-Host "  [发现问题!!] 教练服务 41234 端口未运行，请先双击 2_启动语音教练.bat。" -ForegroundColor Red
}

Write-Host ""
Write-Host "[检查 4/4] 检查 41234 端口占用情况..." -ForegroundColor Yellow
$net = netstat -ano | Select-String ":41234 "
if ($net) {
    $net | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
} else {
    Write-Host "  41234 端口当前无监听。" -ForegroundColor Gray
}

Write-Host ""
Write-Host "排查完毕！如果还有疑问，直接把上面这段输出截图发给知微即可。" -ForegroundColor Cyan
Write-Host ""
