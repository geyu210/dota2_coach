@echo off
chcp 65001 >nul
title Dota2 Coach - 测试晓伊语音与陈模拟对局
cd /d "%~dp0.."

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:41234/api/test-voice' -TimeoutSec 4; Write-Host '[成功] 已通过正在运行的语音教练播报【晓伊】测试语音！请看右上角透明浮窗和网页。' -ForegroundColor Green } catch { Write-Host '[提示] 语音教练尚未启动，正在直接试听【晓伊】高清人声...' -ForegroundColor Yellow; $p = Join-Path '%~dp0..' 'assets\xiaoyi\xy_test_voice.wav'; if (Test-Path -LiteralPath $p) { (New-Object System.Media.SoundPlayer $p).PlaySync() } else { Write-Host '[错误] 找不到语音文件 assets\xiaoyi\xy_test_voice.wav' -ForegroundColor Red } }"

echo.
set /p RUNSIM="是否顺便演练一局【陈 00:05 -> 22:50 + 魔晶 + 绿杖 + 闲钱】模拟对局？(Y/N，默认Y): "
if /I "%RUNSIM%"=="N" goto :eof

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:41234/api/simulate' -ContentType 'application/json' -Body '{\"preset\":\"chen\"}' -TimeoutSec 5 | Out-Null; Write-Host '[成功] 正在演练陈的模拟对局！请听晓伊语音并观察屏幕右上角透明浮窗和网页。' -ForegroundColor Cyan } catch { Write-Host '[提示] 请先双击运行 2_启动语音教练.bat，再运行模拟演练。' -ForegroundColor Yellow }"
pause
