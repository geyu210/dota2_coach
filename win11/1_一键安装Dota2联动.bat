@echo off
chcp 65001 >nul
title Dota2 Coach - 安装 Dota 2 官方 GSI 联动
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install_gsi.ps1"
pause
