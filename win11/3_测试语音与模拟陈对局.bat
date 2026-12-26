@echo off
chcp 65001 >nul
title Dota2 Coach - 测试语音与陈模拟对局
cd /d "%~dp0.."

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:41234/api/test-voice' -TimeoutSec 4; Write-Host '[成功] 已向正在运行的语音教练发送测试语音！' -ForegroundColor Green } catch { Write-Host '[提示] 语音教练尚未运行，正在直接测试 Windows 11 本地语音...' -ForegroundColor Yellow; $p = Join-Path '%~dp0..' 'assets\经验符马上刷新，请注意！.wav'; if (Test-Path $p) { (New-Object System.Media.SoundPlayer $p).PlaySync() }; Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $v = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'zh*' } | Select-Object -First 1; if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; $s.Speak('大圣你好，知微语音教练测试正常，陈的前十五分钟节奏已就绪') }"

echo.
set /p RUNSIM="是否顺便演练一局【陈 00:00 -> 15:05 + 买绿杖 + 闲钱】快速模拟？(Y/N，默认Y): "
if /I "%RUNSIM%"=="N" goto :eof

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:41234/api/simulate' -ContentType 'application/json' -Body '{\"preset\":\"chen\"}' -TimeoutSec 5 | Out-Null; Write-Host '[成功] 正在网页和电脑后台演练陈的模拟对局，请听语音并查看仪表盘！' -ForegroundColor Cyan } catch { Write-Host '[提示] 请先双击运行 2_启动语音教练.bat，再运行模拟演练。' -ForegroundColor Yellow }"
pause
