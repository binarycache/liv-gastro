<#
Stops everything verify-livgastro started and nothing else: the dev server, Metro, any running app build, the
emulator, the Postgres container and (if this skill started it) the adb server. It never kills by process
name: each process is matched by the PID and start time recorded in the state file.

  powershell -NoProfile -ExecutionPolicy Bypass -File stop-all.ps1 [-Purge]

It always finishes within 2 minutes, even when the emulator is wedged: the emulator gets a short grace period to exit
on its own, then its recorded process tree is killed. Every adb and docker call has its own timeout, and a watchdog
ends the helper itself at 115 s.

The state file with the test passwords is deleted. Logs stay (for reading a failed run) unless -Purge is given.
Evidence files are never touched.
#>
param([switch]$Purge)

. (Join-Path $PSScriptRoot 'common.ps1')
Start-Watchdog 115 'stop-all.ps1'

$state = Get-State

# The app build: gradle runs without a daemon (see start-app.ps1), so ending the recorded tree ends all of it.
foreach ($name in 'build', 'metro', 'web') { Stop-Proc $name }

# Emulator: ask it to exit cleanly first (8 s call, 15 s grace), then end the recorded process tree if it is still there.
$adb = Get-AdbPath
if (Test-Proc 'emulator') {
  if ((Test-Path $adb) -and (Get-ListenerPid 5037)) {
    Write-Step ('asking ' + $script:Serial + ' to exit')
    try { [void](Invoke-AdbT 8 @('emu', 'kill')) } catch { Write-Step ('the emulator did not answer (' + $_.Exception.Message + '), ending its process tree') }
    $deadline = (Get-Date).AddSeconds(15)
    # The emulator writes its snapshot state and releases its log file a few seconds after the wrapper ends.
    while ((Test-Proc 'emulator') -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 1 }
  }
  Stop-Proc 'emulator'
}
# The emulator program itself (start-app.ps1 records its pid and start time as emulatorProgram). It is a child of the recorded wrapper, but if the
# wrapper is already gone it would be missed by the tree kill. Matched by pid plus start time like everything else: whatever else may hold
# console port 5584 is never touched.
Stop-Proc 'emulatorProgram'
if ($state.ContainsKey('emulatorPid') -and (Get-ListenerPid $script:EmuPort)) {
  Write-Step ('port ' + $script:EmuPort + ' is held by pid ' + (Get-ListenerPid $script:EmuPort) + ', which is not a process this skill recorded: left alone')
}

# The adb server only when this skill started it (recorded pid and start time) and nothing but our emulator is attached.
if (Test-Proc 'adbServer') {
  $others = @()
  try {
    foreach ($line in ((Invoke-AdbAny devices) -split "\r?\n")) {
      if ($line -match '^(\S+)\s+(device|offline|unauthorized|emulator)' -and $Matches[1] -ne $script:Serial) { $others += $Matches[1] }
    }
  } catch { }
  if ($others.Count -eq 0) { Stop-Proc 'adbServer' }
  else { Write-Step ('left the adb server running: other devices are attached (' + ($others -join ', ') + ')') }
}

$names = (Invoke-Native 'docker' @('ps', '-a', '--filter', ('name=^' + $script:DbContainer + '$'), '--format', '{{.Names}}') '' 20).Output.Trim()
if ($names -eq $script:DbContainer) {
  $rm = Invoke-Native 'docker' @('rm', '-f', $script:DbContainer) '' 40
  if ($rm.Code -eq 0) { Write-Step ('removed container ' + $script:DbContainer + ' (its data is gone with it)') }
  else { Write-Step ('WARNING: could not remove container ' + $script:DbContainer + ' (exit ' + $rm.Code + '): ' + $rm.Output) }
}

# The dev server's build output is not git-ignored in apps/web, so remove it when we ran the server.
if ($state.ContainsKey('webPid') -and -not (Test-Proc 'web')) {
  $next = Join-Path $script:WebDir '.next'
  if (Test-Path $next) { Remove-Item $next -Recurse -Force -ErrorAction SilentlyContinue; Write-Step 'removed apps/web/.next (dev server output)' }
}

if (Test-Path $script:StateFile) { Remove-Item $script:StateFile -Force }
if ($Purge -and (Test-Path $script:LogDir)) { Remove-Item $script:LogDir -Recurse -Force }

# Residue report: every port we use must be free again.
$left = @()
foreach ($port in $script:DbPort, $script:WebPort, $script:MetroPort, $script:EmuPort) {
  $owner = Get-ListenerPid $port
  if ($owner) { $left += ('port ' + $port + ' still used by pid ' + $owner) }
}
if ($left.Count -gt 0) {
  foreach ($l in $left) { Write-Step ('WARNING: ' + $l + ' (not recorded as ours, left alone)') }
} else {
  Write-Step 'clean: ports 55432, 3000, 8081 and 5584 are free, container gone'
}
