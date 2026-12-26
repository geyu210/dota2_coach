#Requires -Version 5.1
param(
    [int]$Port = 41234,
    [string]$Position = "top-right"
)

$ErrorActionPreference = "SilentlyContinue"
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

# Ensure single overlay instance via named Mutex
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\Dota2CoachWin11OverlayMutex", [ref]$createdNew)
if (-not $createdNew) {
    exit 0
}

Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class Dota2CoachOverlayNative {
    public const int GWL_EXSTYLE       = -20;
    public const int WS_EX_TRANSPARENT = 0x00000020;
    public const int WS_EX_TOOLWINDOW  = 0x00000080;
    public const int WS_EX_LAYERED     = 0x00080000;
    public const int WS_EX_NOACTIVATE  = 0x08000000;

    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hwnd, int index);

    [DllImport("user32.dll")]
    public static extern int SetWindowLong(IntPtr hwnd, int index, int newStyle);
}
"@

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Dota2 Coach Overlay"
        Width="360"
        SizeToContent="Height"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ShowActivated="False"
        Focusable="False"
        IsHitTestVisible="False"
        ResizeMode="NoResize">
  <Border x:Name="CardBorder"
          CornerRadius="10"
          Background="#DC141814"
          BorderBrush="#8861D394"
          BorderThickness="1.5"
          Padding="13,9,13,10"
          Margin="4">
    <Border.Effect>
      <DropShadowEffect Color="#000000" BlurRadius="14" ShadowDepth="2" Opacity="0.65"/>
    </Border.Effect>
    <StackPanel>
      <DockPanel LastChildFill="False" Margin="0,0,0,5">
        <StackPanel Orientation="Horizontal" DockPanel.Dock="Left" VerticalAlignment="Center">
          <Ellipse x:Name="StatusDot" Width="8" Height="8" Fill="#68C7D8" Margin="0,0,7,0" VerticalAlignment="Center"/>
          <TextBlock x:Name="HeaderText"
                     Text="知微教练 · 等待进局"
                     Foreground="#D8E2D8"
                     FontFamily="Microsoft YaHei UI"
                     FontSize="11.5"
                     FontWeight="SemiBold"
                     VerticalAlignment="Center"/>
        </StackPanel>
        <StackPanel Orientation="Horizontal" DockPanel.Dock="Right" VerticalAlignment="Center">
          <Border x:Name="ExtraBadgeBorder"
                  CornerRadius="8"
                  Background="#33F2BC57"
                  BorderBrush="#99F2BC57"
                  BorderThickness="1"
                  Padding="6,1,6,1"
                  Margin="0,0,6,0"
                  Visibility="Collapsed">
            <TextBlock x:Name="ExtraBadgeText"
                       Text="魔晶未买"
                       Foreground="#F2BC57"
                       FontFamily="Microsoft YaHei UI"
                       FontSize="10.5"
                       FontWeight="Bold"/>
          </Border>
          <Border x:Name="CountdownBorder"
                  CornerRadius="8"
                  Background="#2E61D394"
                  Padding="8,2,8,2">
            <TextBlock x:Name="CountdownText"
                       Text="待机中"
                       Foreground="#61D394"
                       FontFamily="Microsoft YaHei UI"
                       FontSize="11.5"
                       FontWeight="Bold"/>
          </Border>
        </StackPanel>
      </DockPanel>

      <TextBlock x:Name="MainLineText"
                 Text="无边框窗口打 Dota 2 时自动显示倒计时"
                 Foreground="#F6F4EC"
                 FontFamily="Microsoft YaHei UI"
                 FontSize="14"
                 FontWeight="Bold"
                 TextWrapping="Wrap"
                 LineHeight="19"/>

      <TextBlock x:Name="SubLineText"
                 Text="鼠标完全穿透，不挡操作 · 关闭黑框自动退出"
                 Foreground="#AAB0A4"
                 FontFamily="Microsoft YaHei UI"
                 FontSize="11"
                 TextWrapping="Wrap"
                 Margin="0,4,0,0"/>
    </StackPanel>
  </Border>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$cardBorder       = $window.FindName("CardBorder")
$statusDot        = $window.FindName("StatusDot")
$headerText       = $window.FindName("HeaderText")
$extraBadgeBorder = $window.FindName("ExtraBadgeBorder")
$extraBadgeText   = $window.FindName("ExtraBadgeText")
$countdownBorder  = $window.FindName("CountdownBorder")
$countdownText    = $window.FindName("CountdownText")
$mainLineText     = $window.FindName("MainLineText")
$subLineText      = $window.FindName("SubLineText")

$script:currentPosition = $Position
$script:lastAlertId = 0
$script:flashAlert = $null
$script:flashUntil = [DateTime]::MinValue
$script:missCount = 0
$script:pollBusy = $false

$brushConverter = New-Object System.Windows.Media.BrushConverter
function Get-Brush([string]$Hex) {
    return $brushConverter.ConvertFromString($Hex)
}

function Set-OverlayPosition([string]$Pos) {
    $workArea = [System.Windows.SystemParameters]::WorkArea
    $w = $window.Width
    if ($Pos -eq "top-left") {
        $window.Left = $workArea.Left + 18
        $window.Top  = $workArea.Top + 56
    } elseif ($Pos -eq "top-center") {
        $window.Left = $workArea.Left + (($workArea.Width - $w) / 2)
        $window.Top  = $workArea.Top + 58
    } else {
        $window.Left = $workArea.Right - $w - 18
        $window.Top  = $workArea.Top + 56
    }
}

function Format-CountdownCN([int]$Sec) {
    if ($Sec -le 0) { return "就是现在!" }
    if ($Sec -lt 60) { return "还有 $($Sec) 秒" }
    $m = [Math]::Floor($Sec / 60)
    $r = $Sec % 60
    if ($r -eq 0) { return "还有 $($m) 分钟" }
    return "还有 $($m)分$($r)秒"
}

$window.Add_SourceInitialized({
    $helper = New-Object System.Windows.Interop.WindowInteropHelper $window
    $hwnd = $helper.Handle
    $exStyle = [Dota2CoachOverlayNative]::GetWindowLong($hwnd, [Dota2CoachOverlayNative]::GWL_EXSTYLE)
    $newStyle = $exStyle `
        -bor [Dota2CoachOverlayNative]::WS_EX_TRANSPARENT `
        -bor [Dota2CoachOverlayNative]::WS_EX_TOOLWINDOW `
        -bor [Dota2CoachOverlayNative]::WS_EX_LAYERED `
        -bor [Dota2CoachOverlayNative]::WS_EX_NOACTIVATE
    [void][Dota2CoachOverlayNative]::SetWindowLong($hwnd, [Dota2CoachOverlayNative]::GWL_EXSTYLE, $newStyle)
    Set-OverlayPosition $script:currentPosition
})

$webClient = New-Object System.Net.WebClient
$webClient.Encoding = [System.Text.Encoding]::UTF8
$webClient.CachePolicy = New-Object System.Net.Cache.RequestCachePolicy([System.Net.Cache.RequestCacheLevel]::NoCacheNoStore)

$webClient.Add_DownloadStringCompleted({
    param($sender, $e)
    $script:pollBusy = $false

    if ($e.Error -or [string]::IsNullOrWhiteSpace($e.Result)) {
        $script:missCount += 1
        if ($script:missCount -ge 20) {
            # Coach server exited -> auto-close overlay cleanly
            $window.Close()
        }
        return
    }

    $script:missCount = 0
    try {
        $st = $e.Result | ConvertFrom-Json
    } catch {
        return
    }

    # Respect overlay visibility & position setting
    if ($st.settings) {
        if ($null -ne $st.settings.overlayEnabled -and (-not [bool]$st.settings.overlayEnabled)) {
            $window.Visibility = [System.Windows.Visibility]::Collapsed
            return
        }
        $window.Visibility = [System.Windows.Visibility]::Visible
        $desiredPos = [string]$st.settings.overlayPosition
        if ($desiredPos -and $desiredPos -ne $script:currentPosition) {
            $script:currentPosition = $desiredPos
            Set-OverlayPosition $desiredPos
        }
    }

    # Check if a brand-new alert arrived
    $seq = [int]$st.alertSeq
    if ($seq -gt $script:lastAlertId) {
        $alertsArr = @()
        if ($null -ne $st.recentAlerts) {
            $alertsArr = @($st.recentAlerts)
        }
        if ($alertsArr.Count -gt 0 -and $null -ne $alertsArr[0]) {
            $script:flashAlert = $alertsArr[0]
            $flashSecs = if ($alertsArr[0].priority -eq "urgent") { 3.8 } else { 5.5 }
            $script:flashUntil = [DateTime]::UtcNow.AddSeconds($flashSecs)
        }
        $script:lastAlertId = $seq
    }

    $inMatch = [bool]$st.inMatch
    $paused = [bool]$st.paused
    $isFlashing = ($null -ne $script:flashAlert) -and ([DateTime]::UtcNow -lt $script:flashUntil)

    if (-not $inMatch -and (-not $isFlashing)) {
        $window.Opacity = 0.56
        $cardBorder.BorderBrush = Get-Brush "#6668C7D8"
        $cardBorder.Background  = Get-Brush "#CC141814"
        $statusDot.Fill         = Get-Brush "#68C7D8"
        $presetLabel = if ($st.presetName) { [string]$st.presetName } else { "陈专属" }
        $headerText.Text        = "知微教练 ($($presetLabel)) · 等待进局"
        $countdownBorder.Background = Get-Brush "#2668C7D8"
        $countdownText.Foreground   = Get-Brush "#68C7D8"
        $countdownText.Text         = "已就绪"
        $extraBadgeBorder.Visibility = [System.Windows.Visibility]::Collapsed
        $mainLineText.Text      = "进 Dota 2 对局后自动同步时间与播报"
        $subLineText.Text       = "确保游戏显示为「无边框窗口」· 鼠标穿透不挡操作"
        return
    }

    $window.Opacity = 0.94

    # Header line: Hero/Preset + Live Clock
    $heroLabel = if ($st.heroDisplayName -and $st.heroDisplayName -ne "未进入英雄") {
        [string]$st.heroDisplayName
    } elseif ($st.presetName) {
        [string]$st.presetName
    } else {
        "陈专属"
    }
    $clockStr = if ($st.clockText) { [string]$st.clockText } else { "00:00" }
    $headerText.Text = "$($heroLabel) · $($clockStr)"

    # Extra badge: Paused or Chen Shard reminder near 13:00-17:00
    if ($paused) {
        $extraBadgeBorder.Visibility = [System.Windows.Visibility]::Visible
        $extraBadgeBorder.Background = Get-Brush "#44F2BC57"
        $extraBadgeText.Foreground   = Get-Brush "#F2BC57"
        $extraBadgeText.Text         = "游戏暂停"
    } elseif ($st.heroName -eq "npc_dota_hero_chen" -and (-not [bool]$st.hasShard) -and [int]$st.clockTime -ge 780) {
        $extraBadgeBorder.Visibility = [System.Windows.Visibility]::Visible
        $extraBadgeBorder.Background = Get-Brush "#44EA6F63"
        $extraBadgeText.Foreground   = Get-Brush "#FF958A"
        $extraBadgeText.Text         = "魔晶未买 ($($st.gold)G)"
    } else {
        $extraBadgeBorder.Visibility = [System.Windows.Visibility]::Collapsed
    }

    # Flash newly fired alert prominently (BRIGHT RED for urgent combat alerts, GOLD for normal reminders)
    if ($isFlashing) {
        if ($script:flashAlert.priority -eq "urgent" -or $script:flashAlert.source -eq "gsi_urgent") {
            $cardBorder.BorderBrush     = Get-Brush "#FFFF4D4D"
            $cardBorder.Background      = Get-Brush "#F5361010"
            $statusDot.Fill             = Get-Brush "#FF4D4D"
            $countdownBorder.Background = Get-Brush "#55FF4D4D"
            $countdownText.Foreground   = Get-Brush "#FF9B9B"
            $countdownText.Text         = "紧急警报"
        } else {
            $cardBorder.BorderBrush     = Get-Brush "#EEF2BC57"
            $cardBorder.Background      = Get-Brush "#EC241E11"
            $statusDot.Fill             = Get-Brush "#F2BC57"
            $countdownBorder.Background = Get-Brush "#40F2BC57"
            $countdownText.Foreground   = Get-Brush "#F2BC57"
            $countdownText.Text         = "立即执行"
        }
        $mainLineText.Text          = [string]$script:flashAlert.message
        $subLineText.Text           = if ($script:flashAlert.tip) { [string]$script:flashAlert.tip } else { "知微语音实时提醒" }
        return
    }

    # Normal live countdown to next objective
    $upcomingArr = @()
    if ($null -ne $st.upcoming) {
        $upcomingArr = @($st.upcoming)
    }

    if ($upcomingArr.Count -gt 0 -and $null -ne $upcomingArr[0]) {
        $nextItem = $upcomingArr[0]
        $cd = [int]$nextItem.countdownSeconds
        $urgent = $cd -le 15

        if ($urgent) {
            $cardBorder.BorderBrush     = Get-Brush "#CCF2BC57"
            $cardBorder.Background      = Get-Brush "#E61E1B12"
            $statusDot.Fill             = Get-Brush "#F2BC57"
            $countdownBorder.Background = Get-Brush "#3DF2BC57"
            $countdownText.Foreground   = Get-Brush "#F2BC57"
        } else {
            $cardBorder.BorderBrush     = Get-Brush "#9961D394"
            $cardBorder.Background      = Get-Brush "#DC141814"
            $statusDot.Fill             = Get-Brush "#61D394"
            $countdownBorder.Background = Get-Brush "#2E61D394"
            $countdownText.Foreground   = Get-Brush "#61D394"
        }

        $countdownText.Text = Format-CountdownCN $cd
        $mainLineText.Text  = "$($nextItem.timeText)  $($nextItem.message)"

        if ($upcomingArr.Count -gt 1 -and $null -ne $upcomingArr[1]) {
            $after = $upcomingArr[1]
            $subLineText.Text = "随后 $($after.timeText)：$($after.message)"
        } elseif ($nextItem.tip) {
            $subLineText.Text = [string]$nextItem.tip
        } else {
            $subLineText.Text = "金币 $($st.gold)"
        }
    } else {
        $cardBorder.BorderBrush     = Get-Brush "#6661D394"
        $cardBorder.Background      = Get-Brush "#CC141814"
        $statusDot.Fill             = Get-Brush "#61D394"
        $countdownBorder.Background = Get-Brush "#2E61D394"
        $countdownText.Foreground   = Get-Brush "#61D394"
        $countdownText.Text         = "已跟完"
        $mainLineText.Text          = "前段关键节奏已全部完成"
        $subLineText.Text           = "金币 $($st.gold) · 专注团战与推高"
    }
})

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(500)
$timer.Add_Tick({
    if ($script:pollBusy) { return }
    $script:pollBusy = $true
    try {
        $pollUri = New-Object System.Uri("http://127.0.0.1:$Port/api/state?t=$([DateTime]::UtcNow.Ticks)")
        $webClient.DownloadStringAsync($pollUri)
    } catch {
        $script:pollBusy = $false
    }
})
$timer.Start()

$window.Add_Closed({
    $timer.Stop()
    try { $webClient.Dispose() } catch {}
    try { $mutex.ReleaseMutex(); $mutex.Dispose() } catch {}
})

[void]$window.ShowDialog()
