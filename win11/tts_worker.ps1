#Requires -Version 5.1
param(
    [int]$Rate = 1,
    [int]$Volume = 100,
    [switch]$NoAck
)

$ErrorActionPreference = "SilentlyContinue"
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Speech

$synth = $null
try {
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $synth.Rate = [Math]::Max(-10, [Math]::Min(10, $Rate))
    $synth.Volume = [Math]::Max(0, [Math]::Min(100, $Volume))
    $zhVoice = $synth.GetInstalledVoices() |
        Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "zh*" } |
        Select-Object -First 1
    if ($zhVoice) {
        $synth.SelectVoice($zhVoice.VoiceInfo.Name)
    }
} catch {
    $synth = $null
}

$winrtSynth = $null
$winrtAwaitMethod = $null
$winrtStreamType = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Foundation.IAsyncOperation`1, Windows.Foundation, ContentType=WindowsRuntime]
    $null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
    $null = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
    $winrtStreamType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream]
    $asTaskMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() |
        Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.IsGenericMethod } |
        Select-Object -First 1
    if ($asTaskMethod) {
        $winrtAwaitMethod = $asTaskMethod.MakeGenericMethod($winrtStreamType)
        $candidate = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
        $oneCoreZh = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
            Where-Object { $_.Language -like "zh*" } |
            Select-Object -First 1
        if ($oneCoreZh) {
            $candidate.Voice = $oneCoreZh
            try {
                $candidate.Options.SpeakingRate = 1.08
            } catch {}
            $winrtSynth = $candidate
        }
    }
} catch {
    $winrtSynth = $null
}

function Play-WavFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) {
        return $false
    }
    try {
        $player = New-Object System.Media.SoundPlayer $Path
        $player.PlaySync()
        $player.Dispose()
        return $true
    } catch {
        return $false
    }
}

function Speak-Text([string]$Text) {
    if ([string]::IsNullOrWhiteSpace($Text)) {
        return
    }

    if ($winrtSynth -and $winrtAwaitMethod) {
        $tempPath = Join-Path $env:TEMP ("dota2_coach_tts_" + [Guid]::NewGuid().ToString("N") + ".wav")
        try {
            $op = $winrtSynth.SynthesizeTextToStreamAsync($Text)
            $task = $winrtAwaitMethod.Invoke($null, @($op))
            $task.Wait(10000) | Out-Null
            $stream = $task.Result
            $inStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
            $outStream = [System.IO.File]::Create($tempPath)
            $inStream.CopyTo($outStream)
            $outStream.Dispose()
            $inStream.Dispose()
            $stream.Dispose()
            Play-WavFile $tempPath | Out-Null
            return
        } catch {
            # Fall through to SAPI
        } finally {
            if (Test-Path -LiteralPath $tempPath) {
                Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue
            }
        }
    }

    if ($synth) {
        try {
            $synth.Speak($Text)
            return
        } catch {}
    }

    [Console]::Beep(740, 180)
    [Console]::Beep(540, 220)
}

Write-Output "READY"
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) {
        break
    }
    $trimmed = $line.Trim()
    if (-not $trimmed) {
        continue
    }
    if ($trimmed -eq "EXIT") {
        break
    }

    $sep = $trimmed.IndexOf("|")
    if ($sep -lt 0) {
        Speak-Text $trimmed
    } else {
        $cmd = $trimmed.Substring(0, $sep)
        $arg = $trimmed.Substring($sep + 1)
        if ($cmd -eq "WAV") {
            if (-not (Play-WavFile $arg)) {
                [Console]::Beep(740, 180)
            }
        } elseif ($cmd -eq "TTS") {
            Speak-Text $arg
        } elseif ($cmd -eq "BEEP") {
            [Console]::Beep(740, 180)
            [Console]::Beep(520, 200)
        }
    }
    if (-not $NoAck) {
        Write-Output "DONE"
        [Console]::Out.Flush()
    }
}

if ($synth) {
    $synth.Dispose()
}
