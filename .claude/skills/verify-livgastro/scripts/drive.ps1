<#
Drives the app on the emulator through adb: find an element by its text, tap it, type, press keys, take a
screenshot. Every call talks to emulator-5584 only.

  powershell -NoProfile -ExecutionPolicy Bypass -File drive.ps1 <action> [options]

  launch                              force-stop the app and open it
  dump                                list what is on screen: text | content-desc | clickable | center x,y
  wait    -Text <s> [-TimeoutSec 60]  wait until an element whose text or description contains <s> is on screen
  gone    -Text <s> [-TimeoutSec 60]  wait until no such element is on screen
  tap     -Text <s> [-Exact] [-Index n] [-KeepKeyboard]   tap the centre of the n-th match (default the first).
                                      An open keyboard is closed first: it covers the lower third of the screen and React Native
                                      swallows the first tap outside a focused field.
  tapxy   -X <n> -Y <n>
  type    -Text <s>                   type into the focused field (letters, digits, space and @ . _ - + : / , = only)
  typesecret -Key <name>              type a stored test value without printing it. Keys: doctorShivamEmail,
                                      doctorShivamPassword, doctorAkankshaEmail, doctorAkankshaPassword,
                                      patientEmail, patientPassword (the patient is created by the Sign up screen)
  hidekeyboard                        close the on-screen keyboard if it is open (does nothing when it is closed)
  clear   [-Index n]                  empty the focused field (deletes up to n characters, default 60)
  key     -Name BACK|ENTER|HOME|TAB|DEL|APP_SWITCH   (BACK also leaves the screen, even when the keyboard is open)
  swipe   -X1 -Y1 -X2 -Y2 [-Ms 300]
  scroll  -Dir down|up                swipe one screen
  shot    -Out <file.png>             screenshot (PNG), never a screen recording
  clear-app                           wipe the app's data (signs out, forgets the stored token)
  logcat  [-Lines 60]                 recent errors from the app and React Native

Exit code 0 on success, 1 when an element is not found, a wait times out or an adb call does not answer. Every adb call has a hard
timeout (30 s, the screen dump 25 s) that kills the call, and a watchdog ends the whole helper after -TimeoutSec plus 90 s for wait and
gone, or after 240 s for any other action, so a wedged emulator can never hang the helper. A relative -Out path is resolved against the
folder the helper was started in.
#>
param(
  [Parameter(Position = 0, Mandatory = $true)][string]$Action,
  [string]$Text, [switch]$Exact, [int]$Index = 0, [int]$TimeoutSec = 60,
  [int]$X, [int]$Y, [int]$X1, [int]$Y1, [int]$X2, [int]$Y2, [int]$Ms = 300,
  [string]$Key, [string]$Name, [string]$Dir = 'down', [string]$Out, [int]$Lines = 60, [switch]$KeepKeyboard
)

. (Join-Path $PSScriptRoot 'common.ps1')

$watchSeconds = 240
if ($Action -eq 'wait' -or $Action -eq 'gone') { $watchSeconds = $TimeoutSec + 90 }
Start-Watchdog $watchSeconds ('drive.ps1 ' + $Action)
if ($Out) { $Out = Resolve-UserPath $Out }

# "adb devices" with no server up would start an unrecorded server as a child of the call: look at the port first.
if (-not (Get-ListenerPid 5037)) { Stop-Run 'no adb server is running. Run start-app.ps1 first.' }
if (-not ((Invoke-AdbAny devices | Out-String) -match ([regex]::Escape($script:Serial) + '\s+device'))) {
  Stop-Run ($script:Serial + ' is not attached. Run start-app.ps1 first.')
}

# Dumps the screen with uiautomator and returns its elements. uiautomator refuses to dump while an animation (such as a spinner) keeps the
# screen busy, so a failed dump is retried until $Until. A dump that does not answer within 25 s is killed (the emulator may be wedged) and
# counts as a failed attempt; after $Until the helper stops with the last reason.
function Get-Screen([datetime]$Until = (Get-Date).AddSeconds(60)) {
  $remote = '/sdcard/livgastro-ui.xml'
  $local = Join-Path $script:StateDir 'ui.xml'
  $last = ''
  while ($true) {
    $left = [int][Math]::Ceiling(($Until - (Get-Date)).TotalSeconds)
    $limit = [Math]::Max(8, [Math]::Min(25, $left))
    try {
      $res = (Invoke-AdbT $limit @('shell', 'uiautomator', 'dump', $remote) | Out-String)
      if ($res -match 'dumped to') {
        Remove-Item -LiteralPath $local -Force -ErrorAction SilentlyContinue
        [void](Invoke-AdbT 15 @('pull', $remote, $local))
        if (Test-Path -LiteralPath $local) {
          $xml = New-Object System.Xml.XmlDocument
          $xml.Load($local)
          $items = @()
          foreach ($n in $xml.SelectNodes('//node')) {
            if ($n.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') { continue }
            $x1 = [int]$Matches[1]; $y1 = [int]$Matches[2]; $x2 = [int]$Matches[3]; $y2 = [int]$Matches[4]
            $hint = $n.hint
            $inClickable = $false
            for ($p = $n.ParentNode; $p -and $p.Name -eq 'node'; $p = $p.ParentNode) { if ($p.clickable -eq 'true') { $inClickable = $true; break } }
            $items += [pscustomobject]@{
              Text = [string]$n.text; Desc = [string]$n.'content-desc'; Hint = [string]$hint; Class = [string]$n.class
              Clickable = ($n.clickable -eq 'true'); InClickable = $inClickable; Editable = ([string]$n.class -like '*EditText*')
              CX = [int](($x1 + $x2) / 2); CY = [int](($y1 + $y2) / 2); Width = $x2 - $x1; Height = $y2 - $y1
            }
          }
          return $items
        }
        $last = 'the dump file could not be pulled from the emulator'
      } else { $last = $res.Trim() }
    } catch { $last = $_.Exception.Message }
    if ((Get-Date) -gt $Until) { break }
    Start-Sleep -Milliseconds 700
  }
  Stop-Run ('uiautomator could not dump the screen: ' + $last)
}

function Find-Items($Items, [string]$Needle, [bool]$ExactMatch) {
  $hits = @()
  foreach ($i in $Items) {
    foreach ($v in $i.Text, $i.Desc, $i.Hint) {
      if (-not $v) { continue }
      if (($ExactMatch -and $v -eq $Needle) -or (-not $ExactMatch -and $v.ToLowerInvariant().Contains($Needle.ToLowerInvariant()))) { $hits += $i; break }
    }
  }
  return $hits
}

function Test-KeyboardShown {
  return [bool]((Invoke-Adb shell dumpsys input_method) -split "\r?\n" | Select-String -Pattern 'mInputShown=true' -Quiet)
}

# Closes an open keyboard by tapping plain text that is not part of anything pressable. React Native's ScrollView treats a tap
# outside the focused field as "dismiss the keyboard" and does not pass it on. The BACK key is not used: on this emulator it closes
# the keyboard and also navigates back.
# Returns $true when the keyboard is closed afterwards. A screen that is not a ScrollView (the sign-in screen) keeps the keyboard open:
# there, tap the next field or button directly (they sit above the keyboard).
function Hide-Keyboard {
  if (-not (Test-KeyboardShown)) { return $true }
  $target = Get-Screen | Where-Object { $_.Text -and -not $_.Clickable -and -not $_.InClickable -and -not $_.Editable -and $_.CY -gt 300 -and $_.CY -lt 1300 -and $_.Width -gt 100 } | Select-Object -First 1
  if (-not $target) { return $false }
  [void](Invoke-Adb shell input tap $target.CX $target.CY)
  Start-Sleep -Milliseconds 900
  return (-not (Test-KeyboardShown))
}

function Save-Screenshot([string]$Path) {
  $dir = Split-Path -Parent $Path
  if ($dir) { New-Item -ItemType Directory -Force $dir | Out-Null }
  # Screenshot on the device, then pull it: both calls have a timeout, and no binary data passes through a PowerShell pipe.
  $remote = '/sdcard/livgastro-shot.png'
  [void](Invoke-AdbT 30 @('shell', 'screencap', '-p', $remote))
  [void](Invoke-AdbT 30 @('pull', $remote, $Path))
  try { [void](Invoke-AdbT 15 @('shell', 'rm', '-f', $remote)) } catch { }
  if (-not (Test-Path -LiteralPath $Path)) { Stop-Run ('the screenshot was not written to ' + $Path) }
  $bytes = [System.IO.File]::ReadAllBytes($Path)
  if ($bytes.Length -lt 5000 -or $bytes[0] -ne 0x89 -or $bytes[1] -ne 0x50) { Stop-Run ('the screenshot at ' + $Path + ' is not a valid PNG') }
  Write-Step ('screenshot saved: ' + $Path + ' (' + $bytes.Length + ' bytes)')
}

function ConvertTo-AdbText([string]$Value) {
  if ($Value -notmatch '^[A-Za-z0-9@._+:/,= -]*$') { Stop-Run 'type only accepts letters, digits, space and @ . _ - + : / , = (adb would mangle anything else)' }
  return ($Value -replace ' ', '%s')
}

switch ($Action) {
  'launch' {
    [void](Invoke-Adb shell am force-stop $script:AppId)
    [void](Invoke-Adb shell monkey -p $script:AppId -c android.intent.category.LAUNCHER 1)
    Write-Step ('launched ' + $script:AppId)
  }
  'dump' {
    foreach ($i in (Get-Screen)) {
      if (-not ($i.Text -or $i.Desc -or $i.Hint -or $i.Clickable)) { continue }
      Write-Host ((@($i.Text, $i.Desc, $i.Hint) | Where-Object { $_ }) -join ' | ') ('  [' + ($i.Class -replace '^.*\.', '') + $(if ($i.Clickable) { ', clickable' } else { '' }) + '] ' + $i.CX + ',' + $i.CY)
    }
  }
  'wait' {
    if (-not $Text) { Stop-Run 'wait needs -Text' }
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ($true) {
      $hits = @(Find-Items (Get-Screen $deadline.AddSeconds(20)) $Text ([bool]$Exact))
      if ($hits.Count -gt 0) { Write-Step ('found "' + $Text + '" (' + $hits.Count + ' match(es))'); break }
      if ((Get-Date) -gt $deadline) { Stop-Run ('"' + $Text + '" did not appear within ' + $TimeoutSec + ' s') }
      Start-Sleep -Seconds 2
    }
  }
  'gone' {
    if (-not $Text) { Stop-Run 'gone needs -Text' }
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ($true) {
      $hits = @(Find-Items (Get-Screen $deadline.AddSeconds(20)) $Text ([bool]$Exact))
      if ($hits.Count -eq 0) { Write-Step ('"' + $Text + '" is not on screen'); break }
      if ((Get-Date) -gt $deadline) { Stop-Run ('"' + $Text + '" was still on screen after ' + $TimeoutSec + ' s') }
      Start-Sleep -Seconds 2
    }
  }
  'tap' {
    if (-not $Text) { Stop-Run 'tap needs -Text' }
    $hits = @(Find-Items (Get-Screen) $Text ([bool]$Exact))
    if ($hits.Count -le $Index) { Stop-Run ('no element ' + $Index + ' with text "' + $Text + '" on screen (' + $hits.Count + ' match(es))') }
    $t = $hits[$Index]
    # A field can be tapped with the keyboard open; anything else first closes the keyboard (the layout may move, so look again).
    if (-not $KeepKeyboard -and -not $t.Editable -and (Test-KeyboardShown)) {
      if (Hide-Keyboard) {
        $hits = @(Find-Items (Get-Screen) $Text ([bool]$Exact))
        if ($hits.Count -le $Index) { Stop-Run ('after closing the keyboard, no element ' + $Index + ' with text "' + $Text + '" is on screen') }
        $t = $hits[$Index]
      }
    }
    [void](Invoke-Adb shell input tap $t.CX $t.CY)
    Write-Step ('tapped "' + $Text + '" at ' + $t.CX + ',' + $t.CY)
  }
  'hidekeyboard' {
    if (Hide-Keyboard) { Write-Step 'keyboard is closed' }
    else { Write-Step 'WARNING: the keyboard is still open (this screen does not dismiss it); tap the next field or button directly' }
  }
  'clear' {
    # Empties the focused field: jump to the end, then delete backwards.
    $n = if ($Index -gt 0) { $Index } else { 60 }
    [void](Invoke-Adb shell input keyevent KEYCODE_MOVE_END)
    [void](Invoke-Adb shell input keyevent (@('KEYCODE_DEL') * $n))
    Write-Step ('deleted up to ' + $n + ' characters in the focused field')
  }
  'tapxy' { [void](Invoke-Adb shell input tap $X $Y); Write-Step ('tapped ' + $X + ',' + $Y) }
  'type' {
    if ($null -eq $Text) { Stop-Run 'type needs -Text' }
    [void](Invoke-Adb shell input text (ConvertTo-AdbText $Text))
    Write-Step ('typed ' + $Text.Length + ' characters')
  }
  'typesecret' {
    $allowed = 'doctorShivamEmail', 'doctorShivamPassword', 'doctorAkankshaEmail', 'doctorAkankshaPassword', 'patientEmail', 'patientPassword'
    if ($allowed -notcontains $Key) { Stop-Run ('typesecret -Key must be one of: ' + ($allowed -join ', ')) }
    $state = Get-State
    if (-not $state.ContainsKey('dbPassword')) { Stop-Run 'no state file: run start-backend.ps1 first' }
    $state = Initialize-State   # fills in a missing test value, never changes an existing one
    if (-not $state.ContainsKey($Key)) { Stop-Run ('no stored value named ' + $Key) }
    [void](Invoke-Adb shell input text (ConvertTo-AdbText ([string]$state[$Key])))
    Write-Step ('typed the stored value of ' + $Key + ' (not shown)')
  }
  'key' {
    if (-not $Name) { Stop-Run 'key needs -Name' }
    [void](Invoke-Adb shell input keyevent ('KEYCODE_' + $Name.ToUpperInvariant()))
    Write-Step ('pressed ' + $Name)
  }
  'swipe' { [void](Invoke-Adb shell input swipe $X1 $Y1 $X2 $Y2 $Ms); Write-Step 'swiped' }
  'scroll' {
    $size = (Invoke-Adb shell wm size | Out-String)
    if ($size -match '(\d+)x(\d+)') { $w = [int]$Matches[1]; $h = [int]$Matches[2] } else { $w = 1080; $h = 2400 }
    $cx = [int]($w / 2)
    if ($Dir -eq 'down') { [void](Invoke-Adb shell input swipe $cx ([int]($h * 0.75)) $cx ([int]($h * 0.30)) 400) }
    else { [void](Invoke-Adb shell input swipe $cx ([int]($h * 0.30)) $cx ([int]($h * 0.75)) 400) }
    Write-Step ('scrolled ' + $Dir)
  }
  'shot' {
    if (-not $Out) { $Out = Join-Path $script:EvidenceDir ('shot-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.png') }
    Save-Screenshot $Out
  }
  'clear-app' { [void](Invoke-Adb shell pm clear $script:AppId); Write-Step ('cleared the data of ' + $script:AppId) }
  'logcat' {
    $log = ((Invoke-AdbT 30 @('logcat', '-d', '-t', '400', '*:E')) -split "\r?\n" | Select-String -Pattern 'ReactNative|ReactNativeJS|livgastro|AndroidRuntime|FATAL' | Select-Object -Last $Lines | ForEach-Object { $_.Line })
    $log
  }
  default { Stop-Run ('unknown action "' + $Action + '". See the header of drive.ps1.') }
}
