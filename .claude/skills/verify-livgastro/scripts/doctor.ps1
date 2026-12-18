<#
Read-only check: is the running verification stack worth driving? It changes nothing.

  powershell -NoProfile -ExecutionPolicy Bypass -File doctor.ps1 [-Scope all|backend|app]

Prints one PASS, FAIL or INFO line per check. Exit code 0 when no check failed. Every docker, adb and HTTP call has a timeout (an adb call
that does not answer is a FAIL line, not a hang) and a watchdog ends the helper after 120 s. Run it first whenever anything
looks off (a blank screen, a timeout, a login that is refused).
#>
param([ValidateSet('all', 'backend', 'app')][string]$Scope = 'all')

. (Join-Path $PSScriptRoot 'common.ps1')
Start-Watchdog 120 'doctor.ps1'

$script:Failures = 0
function Report([string]$Level, [string]$Name, [string]$Detail) {
  if ($Level -eq 'FAIL') { $script:Failures++ }
  Write-Host ($Level + ' ' + $Name + ': ' + $Detail)
}

function Test-Descendant([int]$ProcId, [int]$RootId) {
  $current = $ProcId
  for ($i = 0; $i -lt 12 -and $current -gt 0; $i++) {
    if ($current -eq $RootId) { return $true }
    $row = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $current) -ErrorAction SilentlyContinue
    if (-not $row) { return $false }
    $current = [int]$row.ParentProcessId
  }
  return $false
}

function Invoke-Docker([string[]]$Arguments, [string]$InputText = '') {
  return (Invoke-Native 'docker' $Arguments $InputText 20).Output.Trim()
}

$state = Get-State
if (-not $state.ContainsKey('dbPassword')) { Report 'FAIL' 'state' ('no state file at ' + $script:StateFile + ': nothing was started by this skill. Run start-backend.ps1.') }
Report 'INFO' 'repo' $script:RepoRoot

# A real env file would bring live keys into the dev server, even though DATABASE_URL is overridden.
$envFiles = @(Get-ChildItem -Path $script:WebDir -Force -Filter '.env*' -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '.env.example' })
if ($envFiles.Count -gt 0) { Report 'FAIL' 'env-files' ('apps/web has ' + (($envFiles | ForEach-Object { $_.Name }) -join ', ') + ': Next would load it. Use a checkout without it.') }
else { Report 'PASS' 'env-files' 'apps/web has no .env file, only the variables set by start-backend.ps1 apply' }

if ($Scope -ne 'app') {
  $status = Invoke-Docker @('ps', '--filter', ('name=^' + $script:DbContainer + '$'), '--format', '{{.Status}}')
  if ($status -like 'Up*') { Report 'PASS' 'database-container' ($script:DbContainer + ': ' + $status) } else { Report 'FAIL' 'database-container' ($script:DbContainer + ' is not running') }
  $ports = Invoke-Docker @('port', $script:DbContainer, '5432/tcp')
  if ($ports -match '^127\.0\.0\.1:55432') { Report 'PASS' 'database-port' 'published on 127.0.0.1:55432 only' } else { Report 'FAIL' 'database-port' ('unexpected mapping: ' + $ports) }
  # The SQL goes in through stdin: Windows PowerShell 5.1 strips double quotes from native command arguments.
  $sql = 'select (select count(*) from "Doctor") || '' doctors, '' || (select count(*) from "Plan") || '' plans, '' || (select count(*) from "User" where role = ''DOCTOR'') || '' doctor logins'';'
  $counts = Invoke-Docker @('exec', '-i', $script:DbContainer, 'psql', '-U', 'postgres', '-d', $script:DbName, '-tA') $sql
  if ($counts -match '^\d+ doctors, \d+ plans, \d+ doctor logins$') { Report 'PASS' 'database-data' $counts } else { Report 'FAIL' 'database-data' ('could not read the seed data: ' + $counts) }

  if (Test-Proc 'web') {
    $owner = Get-ListenerPid $script:WebPort
    $webPid = [int]$state['webPid']
    if ($owner -and (Test-Descendant $owner $webPid)) { Report 'PASS' 'web-process' ('port 3000 is owned by our dev server (pid ' + $owner + ')') }
    else { Report 'FAIL' 'web-process' ('port 3000 owner is pid ' + $owner + ', not the dev server this skill started') }
    try {
      $d = @(Invoke-Json ('http://localhost:' + $script:WebPort + '/api/doctors'))
      Report 'PASS' 'api-doctors' ('GET http://localhost:3000/api/doctors returned ' + $d.Count + ' doctors: ' + (($d | ForEach-Object { $_.name }) -join '; '))
      $p = @(Invoke-Json ('http://localhost:' + $script:WebPort + '/api/plans'))
      Report 'PASS' 'api-plans' ('GET /api/plans returned ' + $p.Count + ' plans')
    } catch { Report 'FAIL' 'api' ('the API did not answer: ' + $_.Exception.Message) }
  } else { Report 'FAIL' 'web-process' 'the dev server recorded by start-backend.ps1 is not running' }
}

if ($Scope -ne 'backend') {
  $adb = Get-AdbPath
  if (-not (Get-ListenerPid 5037)) { Report 'FAIL' 'adb' 'no adb server is running' }
  else {
   try {
    $devices = (Invoke-AdbAny devices | Out-String)
    if ($devices -match ([regex]::Escape($script:Serial) + '\s+device')) {
      $boot = (Invoke-Adb shell getprop sys.boot_completed | Out-String).Trim()
      if ($boot -eq '1' -and (Test-Proc 'emulator')) { Report 'PASS' 'emulator' ($script:Serial + ' booted, started by this skill (Android ' + (Invoke-Adb shell getprop ro.build.version.release | Out-String).Trim() + ')') }
      elseif ($boot -eq '1') { Report 'FAIL' 'emulator' ($script:Serial + ' is booted but this skill did not start it') }
      else { Report 'FAIL' 'emulator' ($script:Serial + ' is attached but not finished booting') }
      $pkg = ((Invoke-Adb shell dumpsys package $script:AppId) -split "\r?\n" | Select-String 'versionName=|lastUpdateTime=' | ForEach-Object { $_.Line.Trim() }) -join ' '
      if ($pkg) { Report 'PASS' 'app-installed' ($script:AppId + ' ' + $pkg) } else { Report 'FAIL' 'app-installed' ($script:AppId + ' is not installed on the emulator') }
      $focus = ((Invoke-Adb shell dumpsys window) -split "\r?\n" | Select-String 'mCurrentFocus=' | Select-Object -First 1)
      if ($focus) { Report 'INFO' 'foreground' ($focus.Line.Trim()) }
      $rev = (Invoke-Adb reverse --list | Out-String)
      if ($rev -match '8081') { Report 'PASS' 'adb-reverse' 'tcp:8081 is forwarded to Metro' } else { Report 'FAIL' 'adb-reverse' 'tcp:8081 is not forwarded (run: adb -s emulator-5584 reverse tcp:8081 tcp:8081)' }
    } else { Report 'FAIL' 'emulator' ($script:Serial + ' is not attached') }
   } catch { Report 'FAIL' 'adb' ($_.Exception.Message) }
  }
  if (Test-Proc 'metro') {
    try {
      $m = Get-Text ('http://127.0.0.1:' + $script:MetroPort + '/status')
      if ($m -match 'packager-status:running') { Report 'PASS' 'metro' 'packager-status:running on 8081' } else { Report 'FAIL' 'metro' ('unexpected status: ' + $m) }
    } catch { Report 'FAIL' 'metro' 'Metro does not answer on 127.0.0.1:8081' }
  } else { Report 'FAIL' 'metro' 'Metro recorded by start-app.ps1 is not running' }
  if (Test-Proc 'build') { Report 'INFO' 'build' ('a build is still running; log: ' + (Join-Path $script:LogDir 'build.log')) }
}

if ($script:Failures -gt 0) { Write-Host ('DOCTOR: ' + $script:Failures + ' check(s) failed'); exit 1 }
Write-Host 'DOCTOR: all checks passed'
