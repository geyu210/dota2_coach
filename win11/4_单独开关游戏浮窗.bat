@echo off
chcp 65001 >nul
title Dota2 Coach - 启动游戏内透明浮窗
start "" powershell.exe -STA -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%~dp0overlay.ps1"
echo [成功] 已启动游戏内透明鼠标穿透浮窗（需先运行 2_启动语音教练.bat，且 Dota 2 设为无边框窗口）。
timeout /t 2 >nul
