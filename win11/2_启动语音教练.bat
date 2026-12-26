@echo off
chcp 65001 >nul
title Dota2 Coach - Win11 自动语音教练（晓伊语音 + 游戏浮窗）
cd /d "%~dp0.."

echo [Dota2 Coach] 正在启动游戏内透明鼠标穿透浮窗...
start "" powershell.exe -STA -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%~dp0overlay.ps1"

set "PYTHON_CMD="
py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>nul && set "PYTHON_CMD=py -3"
if not defined PYTHON_CMD (
    python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>nul && set "PYTHON_CMD=python"
)

if defined PYTHON_CMD (
    echo [Dota2 Coach] 正在使用 Python 引擎启动 Win11 自动语音教练（晓伊高清人声）...
    %PYTHON_CMD% "%~dp0coach_server.py" --open-browser
) else (
    echo [Dota2 Coach] 未检测到 Python 3，正在使用 Windows 11 原生 PowerShell 引擎启动（免安装，晓伊高清人声）...
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0coach_server.ps1" -OpenBrowser
)

if errorlevel 1 (
    echo.
    echo [提示] 程序已退出，按任意键关闭窗口。
    pause
)
