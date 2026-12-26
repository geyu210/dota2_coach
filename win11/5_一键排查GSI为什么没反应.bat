@echo off
chcp 65001 >nul
title Dota2 Coach - 一键排查 GSI 联动状态
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnose_gsi.ps1"
pause
