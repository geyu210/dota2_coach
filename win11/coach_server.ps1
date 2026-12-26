#Requires -Version 5.1
param(
    [int]$Port = 41234,
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$rulesPath = Join-Path $repoRoot "coach-rules.json"
$settingsPath = Join-Path $scriptDir "coach_settings.json"
$ttsWorkerPath = Join-Path $scriptDir "tts_worker.ps1"

if (-not (Test-Path -LiteralPath $rulesPath)) {
    Write-Host "[错误] 找不到规则文件：$rulesPath" -ForegroundColor Red
    exit 1
}

$rules = Get-Content -LiteralPath $rulesPath -Raw -Encoding UTF8 | ConvertFrom-Json

$voiceFileMap = @{
    "builtin-control-group" = "assets\按 control 加 f1 编队.wav"
    "builtin-mid-ward"      = "assets\中路买假眼.wav"
    "builtin-rune-soon"     = "assets\中路神符快要刷新.wav"
    "builtin-rune-spawned"  = "assets\中路神符已经刷新.wav"
    "builtin-rune-six-soon" = "assets\中路六分钟神符马上刷新。.wav"
    "builtin-pull-camp"     = "assets\准备拉野。.wav"
    "builtin-pull-and-rune" = "assets\准备拉野！中路六分钟神符马上刷新。.wav"
    "builtin-lotus"         = "assets\莲花马上刷新.wav"
    "builtin-lotus-spawned" = "assets\莲花已经刷新.wav"
    "builtin-wisdom-soon"   = "assets\经验符马上刷新，请注意！.wav"
    "builtin-wisdom-spawned"= "assets\经验符已经刷新.wav"
    "builtin-bounty-soon"   = "assets\赏金符快刷新.wav"
}
if ($rules.voices) {
    foreach ($v in $rules.voices) {
        if ($v.id -and $v.url) {
            $voiceFileMap[[string]$v.id] = ([string]$v.url -replace "/", "\")
        }
    }
}

$heroNames = @{
    "npc_dota_hero_chen"         = "陈 (Chen)"
    "npc_dota_hero_omniknight"   = "全能骑士"
    "npc_dota_hero_sniper"       = "狙击手"
    "npc_dota_hero_earthshaker"  = "撼地者"
    "npc_dota_hero_storm_spirit" = "风暴之灵"
    "npc_dota_hero_ember_spirit" = "灰烬之灵"
    "npc_dota_hero_void_spirit"  = "虚无之灵"
    "npc_dota_hero_queenofpain"  = "痛苦女王"
    "npc_dota_hero_puck"         = "帕克"
    "npc_dota_hero_invoker"      = "祈求者"
    "npc_dota_hero_nevermore"    = "影魔"
    "npc_dota_hero_lina"         = "莉娜"
    "npc_dota_hero_witch_doctor" = "巫医"
    "npc_dota_hero_lion"         = "莱恩"
    "npc_dota_hero_ogre_magi"    = "食人魔魔法师"
}

$defaultCats = @{}
foreach ($cat in $rules.categories) {
    $defaultCats[$cat.id] = [bool]$cat.defaultEnabled
}

$settings = @{
    preset          = [string]$rules.defaultPreset
    categories      = $defaultCats
    autoDetectChen  = $true
    autoDetectMid   = $false
    pcAudioEnabled  = $true
    overlayEnabled  = $true
    overlayPosition = "top-right"
}

if (Test-Path -LiteralPath $settingsPath) {
    try {
        $saved = Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($saved.preset -and $rules.presets.PSObject.Properties[$saved.preset]) {
            $settings.preset = [string]$saved.preset
        }
        if ($saved.categories) {
            foreach ($prop in $saved.categories.PSObject.Properties) {
                if ($settings.categories.ContainsKey($prop.Name)) {
                    $settings.categories[$prop.Name] = [bool]$prop.Value
                }
            }
        }
        if ($null -ne $saved.autoDetectChen) { $settings.autoDetectChen = [bool]$saved.autoDetectChen }
        if ($null -ne $saved.autoDetectMid) { $settings.autoDetectMid = [bool]$saved.autoDetectMid }
        if ($null -ne $saved.pcAudioEnabled) { $settings.pcAudioEnabled = [bool]$saved.pcAudioEnabled }
        if ($null -ne $saved.overlayEnabled) { $settings.overlayEnabled = [bool]$saved.overlayEnabled }
        if ($saved.overlayPosition -in @("top-right", "top-left", "top-center")) { $settings.overlayPosition = [string]$saved.overlayPosition }
    } catch {}
}

function Save-Settings {
    try {
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        $json = $settings | ConvertTo-Json -Depth 6
        [System.IO.File]::WriteAllText($settingsPath, $json, $utf8NoBom)
    } catch {}
}

# Start background persistent TTS/WAV worker process
$script:ttsProc = $null
function Start-TtsWorker {
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = "powershell.exe"
        $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$ttsWorkerPath`" -NoAck"
        $psi.UseShellExecute = $false
        $psi.RedirectStandardInput = $true
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        $psi.CreateNoWindow = $true
        $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
        $proc = [System.Diagnostics.Process]::Start($psi)
        $ready = $proc.StandardOutput.ReadLine()
        if ($ready -eq "READY") {
            $script:ttsProc = $proc
        }
    } catch {
        $script:ttsProc = $null
    }
}

function Send-Audio([string]$SpeakText, [string]$VoiceId) {
    if (-not $settings.pcAudioEnabled) { return }
    if (-not $script:ttsProc -or $script:ttsProc.HasExited) {
        Start-TtsWorker
    }
    if (-not $script:ttsProc) { return }

    try {
        $cmd = ""
        if ($VoiceId -and $voiceFileMap.ContainsKey($VoiceId)) {
            $wavPath = Join-Path $repoRoot $voiceFileMap[$VoiceId]
            if (Test-Path -LiteralPath $wavPath) {
                $cmd = "WAV|$wavPath"
            }
        }
        if (-not $cmd -and $SpeakText) {
            $clean = ($SpeakText -replace "[\r\n]+", " ").Trim()
            $cmd = "TTS|$clean"
        }
        if ($cmd) {
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($cmd + "`n")
            $script:ttsProc.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
            $script:ttsProc.StandardInput.BaseStream.Flush()
        }
    } catch {}
}

function Format-Clock([int]$Seconds) {
    $sign = ""
    if ($Seconds -lt 0) { $sign = "-" }
    $abs = [Math]::Abs($Seconds)
    $h = [Math]::Floor($abs / 3600)
    $m = [Math]::Floor(($abs % 3600) / 60)
    $s = $abs % 60
    if ($h -gt 0) {
        return "{0}{1:00}:{2:00}:{3:00}" -f $sign, $h, $m, $s
    }
    return "{0}{1:00}:{2:00}" -f $sign, $m, $s
}

function Get-HeroDisplay([string]$HeroName) {
    if (-not $HeroName) { return "未进入英雄" }
    if ($heroNames.ContainsKey($HeroName)) { return $heroNames[$HeroName] }
    return ($HeroName -replace "^npc_dota_hero_", "" -replace "_", " ")
}

$state = @{
    connected            = $false
    gsiPacketCount       = 0
    lastLoggedGameState  = ""
    lastGsiAt            = [DateTime]::MinValue
    matchId              = ""
    gameState            = "IDLE"
    clockTime            = -90
    paused               = $false
    heroName             = ""
    heroLevel            = 0
    heroAlive            = $true
    hasShard             = $false
    gold                 = 0
    teamName             = ""
    activePreset         = $settings.preset
    manualOverride       = $false
    autoSwitchedHero     = ""
    firedSchedule        = New-Object System.Collections.Generic.HashSet[string]
    firedGsi             = New-Object System.Collections.Generic.HashSet[string]
    knownSaveItems       = New-Object System.Collections.Generic.HashSet[string]
    itemsInitialized     = $false
    shardAlertCount      = 0
    lastShardAlertClock  = -9999
    highGoldSinceClock   = $null
    lastUnspentGoldClock = -9999
    lastClockSeen        = $null
    matchSynced          = $false
    alertSeq             = 0
    recentAlerts         = New-Object System.Collections.ArrayList
    simQueue             = New-Object System.Collections.ArrayList
    nextSimAt            = [DateTime]::MinValue
    prevHeroHp           = $null
    prevHeroMaxHp        = $null
    prevHeroCc           = $false
    prevBloodslingerCd   = 0.0
    recentHpLosses       = New-Object System.Collections.ArrayList
    lastAttackAlertAt    = [DateTime]::MinValue
    lastStunAlertAt      = [DateTime]::MinValue
    lastCriticalAlertAt  = [DateTime]::MinValue
}

function Reset-MatchRuntime([string]$MatchId) {
    $state.matchId = $MatchId
    $state.manualOverride = $false
    $state.autoSwitchedHero = ""
    $state.activePreset = $settings.preset
    $state.firedSchedule.Clear()
    $state.firedGsi.Clear()
    $state.knownSaveItems.Clear()
    $state.itemsInitialized = $false
    $state.shardAlertCount = 0
    $state.lastShardAlertClock = -9999
    $state.highGoldSinceClock = $null
    $state.lastUnspentGoldClock = -9999
    $state.lastClockSeen = $null
    $state.matchSynced = $false
    $state.prevHeroHp = $null
    $state.prevHeroMaxHp = $null
    $state.prevHeroCc = $false
    $state.prevBloodslingerCd = 0.0
    $state.recentHpLosses.Clear()
    $state.lastAttackAlertAt = [DateTime]::MinValue
    $state.lastStunAlertAt = [DateTime]::MinValue
    $state.lastCriticalAlertAt = [DateTime]::MinValue
}

function Get-PresetReminders([string]$PresetName) {
    $p = $rules.presets.PSObject.Properties[$PresetName]
    if (-not $p) { $p = $rules.presets.PSObject.Properties["chen"] }
    return @($p.Value.reminders | Sort-Object -Property seconds)
}

function Mark-PastReminders([int]$ClockTime) {
    foreach ($item in (Get-PresetReminders $state.activePreset)) {
        if ([int]$item.seconds -lt ($ClockTime - 3)) {
            $k = "{0}|{1}|{2}" -f $state.activePreset, $item.seconds, $item.message
            $null = $state.firedSchedule.Add($k)
        }
    }
}

function Emit-Alert([string]$Message, [string]$SpeakText, [string]$Category, [string]$Tip, [string]$VoiceId, [string]$Source, [string]$Priority = "normal") {
    $state.alertSeq += 1
    $clockText = Format-Clock $state.clockTime
    $resolvedSpeak = if ($SpeakText) { $SpeakText } else { $Message }
    $alert = @{
        id        = $state.alertSeq
        at        = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        clock     = $state.clockTime
        clockText = $clockText
        category  = $Category
        message   = $Message
        speakText = $resolvedSpeak
        tip       = $Tip
        voiceId   = $VoiceId
        source    = $Source
        priority  = $Priority
    }
    $null = $state.recentAlerts.Insert(0, $alert)
    while ($state.recentAlerts.Count -gt 20) {
        $state.recentAlerts.RemoveAt($state.recentAlerts.Count - 1)
    }
    $color = if ($Priority -eq "urgent") { "Red" } else { "Yellow" }
    Write-Host ("[{0}] ({1}) {2}" -f $clockText, $Category, $Message) -ForegroundColor $color
    Send-Audio -SpeakText $alert.speakText -VoiceId $VoiceId
    return $alert
}

function Process-GsiPayload($Payload) {
    if ($null -eq $Payload) { return }
    $wasConnected = $state.connected
    $state.connected = $true
    $state.gsiPacketCount += 1
    $state.lastGsiAt = [DateTime]::UtcNow

    $map = $Payload.map
    if ($null -eq $map) {
        $state.gameState = "IDLE"
        if (-not $wasConnected) {
            Write-Host "[GSI 已连通] 收到 Dota 2 客户端心跳（当前在主界面）" -ForegroundColor Green
        }
        return
    }

    $gameState = [string]$map.game_state
    $matchId = if ($map.matchid) { [string]$map.matchid } else { [string]$map.match_id }
    $paused = [bool]$map.paused
    if ((-not $wasConnected) -or ($gameState -ne $state.lastLoggedGameState)) {
        $state.lastLoggedGameState = $gameState
        $hPrev = if ($Payload.hero -and $Payload.hero.name) { [string]$Payload.hero.name } else { "未选定" }
        $cPrev = if ($null -ne $map.clock_time) { Format-Clock ([int]$map.clock_time) } else { "--:--" }
        Write-Host ("[GSI 已连通] 状态={0} | 时间={1} | 英雄={2}" -f $gameState, $cPrev, $hPrev) -ForegroundColor Green
    }
    $state.gameState = $gameState
    $state.paused = $paused

    $activeStates = @("DOTA_GAMERULES_STATE_PRE_GAME", "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS")
    if ($activeStates -notcontains $gameState) {
        if ($matchId -and $matchId -ne $state.matchId) {
            Reset-MatchRuntime $matchId
        }
        return
    }
    if ($null -eq $map.clock_time) { return }

    $clockTime = [int]$map.clock_time
    $isNewMatch = $false
    if ($matchId -and $state.matchId -and $matchId -ne $state.matchId) {
        $isNewMatch = $true
    } elseif ($null -ne $state.lastClockSeen -and $clockTime -lt ($state.lastClockSeen - 45)) {
        $isNewMatch = $true
    }
    if ($isNewMatch) { Reset-MatchRuntime $matchId }
    if ($matchId -and -not $state.matchId) { $state.matchId = $matchId }

    $state.clockTime = $clockTime
    $state.lastClockSeen = $clockTime

    if ($Payload.player) {
        if ($null -ne $Payload.player.gold) { $state.gold = [int]$Payload.player.gold }
        if ($Payload.player.team_name) { $state.teamName = [string]$Payload.player.team_name }
    }
    if ($Payload.hero) {
        if ($Payload.hero.name) { $state.heroName = [string]$Payload.hero.name }
        if ($null -ne $Payload.hero.level) { $state.heroLevel = [int]$Payload.hero.level }
        if ($null -ne $Payload.hero.alive) { $state.heroAlive = [bool]$Payload.hero.alive }
        if ($null -ne $Payload.hero.aghanims_shard) {
            $state.hasShard = [bool]$Payload.hero.aghanims_shard
        } elseif ($null -ne $Payload.hero.aghanim_shard) {
            $state.hasShard = [bool]$Payload.hero.aghanim_shard
        }
    }

    # Auto-detect Chen
    if ($state.heroName -and (-not $state.manualOverride) -and $state.autoSwitchedHero -ne $state.heroName) {
        if ($settings.autoDetectChen -and $state.heroName -eq "npc_dota_hero_chen") {
            $state.autoSwitchedHero = $state.heroName
            $state.activePreset = "chen"
            if ($state.matchSynced) { Mark-PastReminders $clockTime }
            $null = Emit-Alert -Message "已识别英雄：陈 (Chen)，自动开启陈专属前15分钟节奏与魔晶提醒" `
                -SpeakText "已识别英雄陈，自动开启前十五分钟拉野、莲花、经验符与魔晶提醒。" `
                -Category "coach_core" -Tip "15分钟准时留1400买魔晶招远古怪" -VoiceId "xy-chen-detected" -Source "gsi_auto"
        }
    }

    if (-not $state.matchSynced) {
        $state.matchSynced = $true
        if ($clockTime -gt 10) { Mark-PastReminders $clockTime }
    }

    if ($paused) { return }

    # Scheduled reminders
    foreach ($item in (Get-PresetReminders $state.activePreset)) {
        $k = "{0}|{1}|{2}" -f $state.activePreset, $item.seconds, $item.message
        if ($state.firedSchedule.Contains($k)) { continue }
        $target = [int]$item.seconds
        if ($target -le $clockTime) {
            $null = $state.firedSchedule.Add($k)
            if (($clockTime - $target) -gt 18) { continue }
            $cat = [string]$item.category
            if ($settings.categories.ContainsKey($cat) -and (-not $settings.categories[$cat])) { continue }
            if ($item.skipIfHasShard -and $state.hasShard) { continue }
            $null = Emit-Alert -Message ([string]$item.message) -SpeakText ([string]$item.speakText) `
                -Category $cat -Tip ([string]$item.tip) -VoiceId ([string]$item.voiceId) -Source "schedule"
        }
    }

    # Extract items
    $mainItems = New-Object System.Collections.Generic.List[string]
    $allItems = New-Object System.Collections.Generic.List[string]
    if ($Payload.items) {
        foreach ($prop in $Payload.items.PSObject.Properties) {
            $slotVal = $prop.Value
            if ($slotVal -and $slotVal.name -and $slotVal.name -ne "empty") {
                $name = [string]$slotVal.name
                $allItems.Add($name)
                if ($prop.Name -like "slot*") { $mainItems.Add($name) }
            }
        }
    }

    # Real-time Hero Under Attack detection (strict burst >=20% in 0.6s OR enemy debuff + >=12% dmg, 12s cooldown)
    if ($settings.categories["hero_alert"] -and $Payload.hero) {
        $nowUtc = [DateTime]::UtcNow
        $bsCd = 0.0
        if ($Payload.items) {
            foreach ($prop in $Payload.items.PSObject.Properties) {
                if ($prop.Value -and $prop.Value.name -eq "item_bloodslinger" -and $null -ne $prop.Value.cooldown) {
                    $bsCd = [double]$prop.Value.cooldown
                }
            }
        }
        $bsJustCast = ($bsCd -gt 0.0) -and ($state.prevBloodslingerCd -le 0.0)
        $state.prevBloodslingerCd = $bsCd

        if (-not $state.heroAlive) {
            $state.prevHeroHp = $null
            $state.prevHeroMaxHp = $null
            $state.prevHeroCc = $false
            $state.recentHpLosses.Clear()
        } elseif ($null -ne $Payload.hero.health -and $null -ne $Payload.hero.max_health) {
            $currHp = [int]$Payload.hero.health
            $currMaxHp = [Math]::Max(1, [int]$Payload.hero.max_health)
            $hpPct = if ($null -ne $Payload.hero.health_percent) { [int]$Payload.hero.health_percent } else { [int][Math]::Round(($currHp / $currMaxHp) * 100) }
            $hasDebuff = ([bool]$Payload.hero.stunned) -or ([bool]$Payload.hero.hexed) -or ([bool]$Payload.hero.silenced) -or ([bool]$Payload.hero.muted) -or ([bool]$Payload.hero.disarmed) -or ([bool]$Payload.hero.break)

            if ($null -ne $state.prevHeroHp) {
                $drop = $state.prevHeroHp - $currHp
                $maxDrop = if ($null -ne $state.prevHeroMaxHp) { $state.prevHeroMaxHp - $currMaxHp } else { 0 }
                if ($maxDrop -gt 0 -and $drop -le ($maxDrop + 5)) { $drop = 0 }
                if ($bsJustCast -and $drop -ge 70 -and $drop -le 130 -and (-not $hasDebuff)) { $drop = 0 }
                if ($drop -gt 0) {
                    $null = $state.recentHpLosses.Add(@{ t = $nowUtc; d = $drop })
                }
            }
            $state.prevHeroHp = $currHp
            $state.prevHeroMaxHp = $currMaxHp
            $state.prevHeroCc = $hasDebuff

            $kept = New-Object System.Collections.ArrayList
            $burstLoss = 0
            $debuffLoss = 0
            foreach ($entry in $state.recentHpLosses) {
                $age = ($nowUtc - $entry.t).TotalSeconds
                if ($age -le 0.8) {
                    $null = $kept.Add($entry)
                    $debuffLoss += [int]$entry.d
                    if ($age -le 0.6) {
                        $burstLoss += [int]$entry.d
                    }
                }
            }
            $state.recentHpLosses = $kept

            if (($nowUtc - $state.lastAttackAlertAt).TotalSeconds -ge 12.0) {
                $burstThresh = [Math]::Max(150, [int][Math]::Floor($currMaxHp * 0.20))
                $debuffThresh = [Math]::Max(100, [int][Math]::Floor($currMaxHp * 0.12))
                $isBurst = $burstLoss -ge $burstThresh
                $isSkillGank = $hasDebuff -and ($debuffLoss -ge $debuffThresh)

                if ($isBurst -or $isSkillGank) {
                    $state.lastAttackAlertAt = $nowUtc
                    $state.recentHpLosses.Clear()
                    $lossShown = if ($isBurst) { $burstLoss } else { $debuffLoss }
                    $lossPct = [int][Math]::Round(($lossShown / $currMaxHp) * 100)
                    if ($hpPct -le 30) {
                        $null = Emit-Alert -Message "遭遇高爆发血量危险（$($hpPct)%，瞬掉 $($lossPct)%）！快交保命或大招" -SpeakText "血量危险，快交保命或大招！" `
                            -Category "hero_alert" -Tip "拍急救格或立刻交上帝之手" -VoiceId "xy-hero-critical" -Source "gsi_urgent" -Priority "urgent"
                    } elseif ($isSkillGank) {
                        $null = Emit-Alert -Message "中敌方技能被抓！血量 $($hpPct)%（瞬掉 $($lossPct)%）" -SpeakText "本体被控，快看英雄！" `
                            -Category "hero_alert" -Tip "立刻切回本体交保命装或拉扯" -VoiceId "xy-hero-stunned" -Source "gsi_urgent" -Priority "urgent"
                    } else {
                        $null = Emit-Alert -Message "本体遭遇高爆发！血量 $($hpPct)%（瞬掉 $($lossPct)%）" -SpeakText "英雄被打，快看本体！" `
                            -Category "hero_alert" -Tip "0.6秒内骤降超20%血量，立刻切回本体" -VoiceId "xy-hero-attacked" -Source "gsi_urgent" -Priority "urgent"
                    }
                }
            }
        }
    }

    # GSI Dynamic Rules
    if ($settings.categories["coach_core"]) {
        # 1. Newly purchased save item hotkey reminder
        $currentSaves = New-Object System.Collections.Generic.HashSet[string]
        foreach ($it in $allItems) {
            if ($rules.saveItems.PSObject.Properties[$it]) {
                $null = $currentSaves.Add($it)
            }
        }
        if (-not $state.itemsInitialized) {
            foreach ($s in $currentSaves) { $null = $state.knownSaveItems.Add($s) }
            $state.itemsInitialized = $true
        } else {
            foreach ($s in $currentSaves) {
                if (-not $state.knownSaveItems.Contains($s)) {
                    $null = $state.knownSaveItems.Add($s)
                    $rk = "save_item|$s"
                    if (-not $state.firedGsi.Contains($rk)) {
                        $null = $state.firedGsi.Add($rk)
                        $cn = [string]$rules.saveItems.PSObject.Properties[$s].Value
                        $saveVid = ""
                        if ($rules.saveItemVoices -and $rules.saveItemVoices.PSObject.Properties[$s]) {
                            $saveVid = [string]$rules.saveItemVoices.PSObject.Properties[$s].Value
                        }
                        $msg = "刚买出$($cn)，立刻放到最顺手的急救快捷键"
                        $null = Emit-Alert -Message $msg -SpeakText $msg -Category "coach_core" `
                            -Tip "固定急救格肌肉记忆，避免打团按漏保命装" -VoiceId $saveVid -Source "gsi_rule"
                    }
                }
            }
        }

        # 2. Magic stick check (1:35 - 4:00)
        if ((-not $state.firedGsi.Contains("magic_stick")) -and ($state.activePreset -in @("chen", "support")) -and $state.heroAlive -and $clockTime -ge 95 -and $clockTime -le 240 -and $state.gold -ge 200) {
            $hasStick = ($allItems -contains "item_magic_stick") -or ($allItems -contains "item_magic_wand") -or ($allItems -contains "item_holy_locket")
            $null = $state.firedGsi.Add("magic_stick")
            if (-not $hasStick) {
                $null = Emit-Alert -Message "对线换血频繁，记得补一个两百块魔棒" `
                    -SpeakText "对线换血频繁，记得补一个两百块魔棒。" -Category "coach_core" `
                    -Tip "200块魔棒对线容错率极高" -VoiceId "xy-gsi-magic-stick" -Source "gsi_rule"
            }
        }

        # 3. Chen 15:35 Shard follow-up alert (avoids double alert right after 14:55)
        if ($state.heroName -eq "npc_dota_hero_chen" -and (-not $state.hasShard) -and $state.heroAlive -and $clockTime -ge 935 -and $state.gold -ge 1400 -and $state.shardAlertCount -lt 2 -and ($clockTime - $state.lastShardAlertClock) -ge 50) {
            $state.shardAlertCount += 1
            $state.lastShardAlertClock = $clockTime
            $null = Emit-Alert -Message "15分钟已到且钱够1400，立刻买魔晶招远古怪！" `
                -SpeakText "钱够一千四了，立刻买魔晶招远古怪！" -Category "coach_core" `
                -Tip "黑龙和花岗岩傀儡是陈中期质变点" -VoiceId "xy-gsi-chen-shard" -Source "gsi_rule"
        }

        # 4. Bloodslinger sell after 22:00
        if ((-not $state.firedGsi.Contains("bloodslinger_sell")) -and ($state.activePreset -in @("chen", "support")) -and $clockTime -ge 1320 -and ($mainItems -contains "item_bloodslinger")) {
            $null = $state.firedGsi.Add("bloodslinger_sell")
            $null = Emit-Alert -Message "已过22分钟，考虑卖掉血腥榴弹腾格子并避免自伤" `
                -SpeakText "过了二十二分钟，记得卖掉血腥榴弹防自伤。" -Category "coach_core" `
                -Tip "后期收益低且易自伤" -VoiceId "xy-gsi-bloodslinger" -Source "gsi_rule"
        }

        # 5. Unspent gold > 2500
        if (($state.activePreset -in @("chen", "support")) -and $clockTime -ge 960 -and $state.heroAlive -and $state.gold -ge 2500) {
            if ($null -eq $state.highGoldSinceClock) { $state.highGoldSinceClock = $clockTime }
            if (($clockTime - $state.highGoldSinceClock) -ge 40 -and ($clockTime - $state.lastUnspentGoldClock) -ge 300) {
                $state.lastUnspentGoldClock = $clockTime
                $state.highGoldSinceClock = $null
                $msg = "兜里闲钱已有 $($state.gold) 块，记得及时买保命装或团队光环"
                $null = Emit-Alert -Message $msg -SpeakText "兜里闲钱超过两千五了，记得买保命装或团队光环。" `
                    -Category "coach_core" -Tip "优先换成大绿鞋、赤红甲、微光或永恒之盘" -VoiceId "xy-gsi-unspent-gold" -Source "gsi_rule"
            }
        } else {
            $state.highGoldSinceClock = $null
        }
    }
}

function Get-StateObject {
    $now = [DateTime]::UtcNow
    $gsiLive = $state.connected -and (($now - $state.lastGsiAt).TotalSeconds -lt 35)
    $inMatch = $gsiLive -and ($state.gameState -in @("DOTA_GAMERULES_STATE_PRE_GAME", "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS"))

    $upcoming = New-Object System.Collections.ArrayList
    foreach ($item in (Get-PresetReminders $state.activePreset)) {
        $cat = [string]$item.category
        if ($settings.categories.ContainsKey($cat) -and (-not $settings.categories[$cat])) { continue }
        $k = "{0}|{1}|{2}" -f $state.activePreset, $item.seconds, $item.message
        if ($state.firedSchedule.Contains($k)) { continue }
        $sec = [int]$item.seconds
        if ($sec -lt $state.clockTime) { continue }
        if ($item.skipIfHasShard -and $state.hasShard) { continue }
        $null = $upcoming.Add(@{
            seconds          = $sec
            timeText         = Format-Clock $sec
            countdownSeconds = [Math]::Max(0, $sec - $state.clockTime)
            category         = $cat
            message          = [string]$item.message
            tip              = [string]$item.tip
        })
        if ($upcoming.Count -ge 4) { break }
    }

    $upcomingOut = @()
    if ($upcoming.Count -gt 0) {
        $upcomingOut = @($upcoming.ToArray())
    }
    $alertsOut = @()
    if ($state.recentAlerts.Count -gt 0) {
        $alertsOut = @($state.recentAlerts | Select-Object -First 15)
    }

    $presetObj = $rules.presets.PSObject.Properties[$state.activePreset].Value
    return @{
        backend          = "powershell"
        serverTime       = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        gsiConnected     = $gsiLive
        gsiPacketCount   = $state.gsiPacketCount
        inMatch          = $inMatch
        simulationActive = ($state.simQueue.Count -gt 0)
        matchId          = $state.matchId
        gameState        = $state.gameState
        clockTime        = $state.clockTime
        clockText        = Format-Clock $state.clockTime
        paused           = $state.paused
        heroName         = $state.heroName
        heroDisplayName  = Get-HeroDisplay $state.heroName
        heroLevel        = $state.heroLevel
        heroAlive        = $state.heroAlive
        hasShard         = $state.hasShard
        gold             = $state.gold
        teamName         = $state.teamName
        activePreset     = $state.activePreset
        presetName       = [string]$presetObj.name
        settings         = $settings
        upcoming         = $upcomingOut
        recentAlerts     = $alertsOut
        alertSeq         = $state.alertSeq
    }
}

function Send-HttpResponse($Stream, [int]$StatusCode, [string]$StatusText, [string]$ContentType, [byte[]]$BodyBytes) {
    $header = "HTTP/1.1 $StatusCode $StatusText`r`n" +
              "Content-Type: $ContentType`r`n" +
              "Content-Length: $($BodyBytes.Length)`r`n" +
              "Cache-Control: no-store`r`n" +
              "Access-Control-Allow-Origin: *`r`n" +
              "Access-Control-Allow-Methods: GET, POST, OPTIONS`r`n" +
              "Access-Control-Allow-Headers: Content-Type`r`n" +
              "Connection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if ($BodyBytes.Length -gt 0) {
        $Stream.Write($BodyBytes, 0, $BodyBytes.Length)
    }
    $Stream.Flush()
}

function Get-MimeType([string]$Ext) {
    switch ($Ext.ToLowerInvariant()) {
        ".html" { return "text/html; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".json" { return "application/json; charset=utf-8" }
        ".svg"  { return "image/svg+xml" }
        ".wav"  { return "audio/wav" }
        default { return "application/octet-stream" }
    }
}

Start-TtsWorker

$ip = [System.Net.IPAddress]::Parse("127.0.0.1")
$listener = New-Object System.Net.Sockets.TcpListener($ip, $Port)
$listener.Start()

$url = "http://127.0.0.1:$Port/"
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Dota2 Coach - Win11 自动语音教练已启动 (PowerShell版)" -ForegroundColor Cyan
Write-Host "  本地仪表盘：$url" -ForegroundColor Green
Write-Host "  GSI 监听地址：http://127.0.0.1:$Port/gsi" -ForegroundColor White
Write-Host "  提示：本窗口保持打开即可后台自动报点（浏览器可随时关闭）" -ForegroundColor Yellow
Write-Host "  按 Ctrl+C 退出" -ForegroundColor Gray
Write-Host "====================================================" -ForegroundColor Cyan

if ($OpenBrowser) {
    try { Start-Process $url } catch {}
}

try {
    while ($true) {
        if ($state.simQueue.Count -gt 0 -and ([DateTime]::UtcNow -ge $state.nextSimAt)) {
            $nextPacket = $state.simQueue[0]
            $state.simQueue.RemoveAt(0)
            Process-GsiPayload $nextPacket
            $state.nextSimAt = [DateTime]::UtcNow.AddSeconds(3.2)
        }

        if (-not $listener.Pending()) {
            Start-Sleep -Milliseconds 25
            continue
        }

        $client = $listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 4000
            $client.SendTimeout = 4000
            $stream = $client.GetStream()
            $ms = New-Object System.IO.MemoryStream
            $buf = New-Object byte[] 8192

            $headerEnd = -1
            $contentLength = 0
            while ($true) {
                $read = $stream.Read($buf, 0, $buf.Length)
                if ($read -le 0) { break }
                $ms.Write($buf, 0, $read)
                $allBytes = $ms.ToArray()
                if ($headerEnd -lt 0) {
                    $asciiHead = [System.Text.Encoding]::ASCII.GetString($allBytes)
                    $idx = $asciiHead.IndexOf("`r`n`r`n")
                    if ($idx -ge 0) {
                        $headerEnd = $idx + 4
                        $headText = $asciiHead.Substring(0, $idx)
                        if ($headText -match "(?i)Content-Length:\s*(\d+)") {
                            $contentLength = [int]$Matches[1]
                        }
                    }
                }
                if ($headerEnd -ge 0 -and ($allBytes.Length -ge ($headerEnd + $contentLength))) {
                    break
                }
            }

            $allBytes = $ms.ToArray()
            $ms.Dispose()
            if ($headerEnd -lt 0) { continue }

            $headStr = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEnd - 4)
            $headLines = $headStr -split "`r`n"
            $reqParts = $headLines[0] -split " "
            if ($reqParts.Length -lt 2) { continue }

            $method = $reqParts[0].ToUpperInvariant()
            $rawTarget = $reqParts[1]
            $qIdx = $rawTarget.IndexOf("?")
            $pathOnly = if ($qIdx -ge 0) { $rawTarget.Substring(0, $qIdx) } else { $rawTarget }

            $bodyStr = ""
            if ($contentLength -gt 0 -and $allBytes.Length -ge ($headerEnd + $contentLength)) {
                $bodyStr = [System.Text.Encoding]::UTF8.GetString($allBytes, $headerEnd, $contentLength)
            }

            if ($method -eq "OPTIONS") {
                Send-HttpResponse $stream 204 "No Content" "text/plain" ([byte[]]@())
                continue
            }

            if ($method -eq "POST" -and ($pathOnly -eq "/gsi" -or $pathOnly -eq "/")) {
                if ($bodyStr) {
                    try {
                        $payload = $bodyStr | ConvertFrom-Json
                        Process-GsiPayload $payload
                    } catch {}
                }
                $respBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
                Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" $respBytes
                continue
            }

            if ($method -eq "GET" -and $pathOnly -eq "/api/state") {
                $json = (Get-StateObject) | ConvertTo-Json -Depth 8
                $respBytes = [System.Text.Encoding]::UTF8.GetBytes($json)
                Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" $respBytes
                continue
            }

            if ($method -eq "POST" -and $pathOnly -eq "/api/settings") {
                if ($bodyStr) {
                    try {
                        $patch = $bodyStr | ConvertFrom-Json
                        if ($patch.preset -and $rules.presets.PSObject.Properties[$patch.preset]) {
                            $settings.preset = [string]$patch.preset
                            $state.activePreset = [string]$patch.preset
                            $state.manualOverride = $true
                            if ($state.matchSynced) { Mark-PastReminders $state.clockTime }
                        }
                        if ($patch.categories) {
                            foreach ($prop in $patch.categories.PSObject.Properties) {
                                if ($settings.categories.ContainsKey($prop.Name)) {
                                    $settings.categories[$prop.Name] = [bool]$prop.Value
                                }
                            }
                        }
                        if ($null -ne $patch.autoDetectChen) { $settings.autoDetectChen = [bool]$patch.autoDetectChen }
                        if ($null -ne $patch.autoDetectMid) { $settings.autoDetectMid = [bool]$patch.autoDetectMid }
                        if ($null -ne $patch.pcAudioEnabled) { $settings.pcAudioEnabled = [bool]$patch.pcAudioEnabled }
                        if ($null -ne $patch.overlayEnabled) { $settings.overlayEnabled = [bool]$patch.overlayEnabled }
                        if ($patch.overlayPosition -in @("top-right", "top-left", "top-center")) { $settings.overlayPosition = [string]$patch.overlayPosition }
                        Save-Settings
                    } catch {}
                }
                $json = (Get-StateObject) | ConvertTo-Json -Depth 8
                $respBytes = [System.Text.Encoding]::UTF8.GetBytes($json)
                Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" $respBytes
                continue
            }

            if ($method -eq "POST" -and $pathOnly -eq "/api/test-voice") {
                $alert = Emit-Alert -Message "语音教练测试正常（晓伊高清人声），陈与边路前15分钟节奏已就绪！" `
                    -SpeakText "大圣你好，知微已就绪，陈的前十五分钟节奏已开启。" `
                    -Category "coach_core" -Tip "进 Dota 2（无边框窗口）对局后自动同步与浮窗显示" -VoiceId "xy-test-voice" -Source "test"
                $json = (@{ ok = $true; alert = $alert }) | ConvertTo-Json -Depth 6
                $respBytes = [System.Text.Encoding]::UTF8.GetBytes($json)
                Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" $respBytes
                continue
            }

            if ($method -eq "POST" -and $pathOnly -eq "/api/simulate") {
                $simId = "sim-" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
                $simSteps = @(
                    @{ c = -60;  g = 600;  sh = $false; hp = 700; mhp = 700; it = @{ slot0 = @{ name = "item_orb_of_frost" } } },
                    @{ c = -55;  g = 600;  sh = $false; hp = 700; mhp = 700; it = @{ slot0 = @{ name = "item_orb_of_frost" } } },
                    @{ c = 48;   g = 450;  sh = $false; hp = 720; mhp = 720; it = @{ slot0 = @{ name = "item_orb_of_frost" } } },
                    @{ c = 103;  g = 320;  sh = $false; hp = 760; mhp = 760; it = @{ slot0 = @{ name = "item_orb_of_frost" } } },
                    @{ c = 150;  g = 480;  sh = $false; hp = 800; mhp = 800; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_magic_stick" } } },
                    @{ c = 170;  g = 520;  sh = $false; hp = 800; mhp = 800; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_magic_stick" } } },
                    @{ c = 310;  g = 820;  sh = $false; hp = 590; mhp = 850; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 380;  g = 920;  sh = $false; hp = 850; mhp = 850; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 402;  g = 950;  sh = $false; hp = 850; mhp = 850; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 800;  g = 1280; sh = $false; hp = 1100; mhp = 1100; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 895;  g = 1450; sh = $false; hp = 1150; mhp = 1150; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 940;  g = 1520; sh = $false; hp = 1200; mhp = 1200; it = @{ slot0 = @{ name = "item_orb_of_frost" }; slot1 = @{ name = "item_bloodslinger" } } },
                    @{ c = 1325; g = 2650; sh = $true;  hp = 1600; mhp = 1600; it = @{ slot0 = @{ name = "item_bloodslinger" }; slot1 = @{ name = "item_ghost" } } },
                    @{ c = 1370; g = 2700; sh = $true;  hp = 1600; mhp = 1600; it = @{ slot0 = @{ name = "item_bloodslinger" }; slot1 = @{ name = "item_ghost" } } }
                )
                $state.simQueue.Clear()
                foreach ($st in $simSteps) {
                    $gs = if ($st.c -lt 0) { "DOTA_GAMERULES_STATE_PRE_GAME" } else { "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS" }
                    $pct = [int][Math]::Round(($st.hp / $st.mhp) * 100)
                    $p = [PSCustomObject]@{
                        map    = [PSCustomObject]@{ matchid = $simId; game_state = $gs; clock_time = $st.c; paused = $false }
                        player = [PSCustomObject]@{ gold = $st.g; team_name = "radiant" }
                        hero   = [PSCustomObject]@{ name = "npc_dota_hero_chen"; level = 10; alive = $true; health = $st.hp; max_health = $st.mhp; health_percent = $pct; stunned = $false; aghanims_shard = $st.sh }
                        items  = [PSCustomObject]$st.it
                    }
                    $null = $state.simQueue.Add($p)
                }
                $state.nextSimAt = [DateTime]::UtcNow
                $respBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true,"started":true}')
                Send-HttpResponse $stream 200 "OK" "application/json; charset=utf-8" $respBytes
                continue
            }

            if ($method -eq "GET") {
                $rel = [System.Uri]::UnescapeDataString($pathOnly.TrimStart("/"))
                if (-not $rel) { $rel = "index.html" }
                $rel = $rel -replace "/", "\"
                $fullPath = [System.IO.Path]::GetFullPath((Join-Path $repoRoot $rel))
                $rootFull = [System.IO.Path]::GetFullPath($repoRoot)
                if ($fullPath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
                    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                    $mime = Get-MimeType ([System.IO.Path]::GetExtension($fullPath))
                    Send-HttpResponse $stream 200 "OK" $mime $bytes
                    continue
                }
            }

            $nf = [System.Text.Encoding]::UTF8.GetBytes('{"error":"Not found"}')
            Send-HttpResponse $stream 404 "Not Found" "application/json; charset=utf-8" $nf
        } catch {
            # Ignore broken client connections
        } finally {
            $client.Close()
        }
    }
} finally {
    $listener.Stop()
    if ($script:ttsProc -and (-not $script:ttsProc.HasExited)) {
        try { $script:ttsProc.Kill() } catch {}
    }
}
