# Shared settings and helpers for the verify-livgastro scripts.
#
# Dot-source this file from a script that runs as its own process (powershell -File <script>, or inside
# run-hidden.ps1). It sets process environment variables for the child servers, so never dot-source it into
# an interactive session. ASCII only, Windows PowerShell 5.1 syntax only.

$ErrorActionPreference = 'Stop'

# Any terminating error ends the helper with one clear line and exit code 1 (instead of a PowerShell stack dump).
trap { Write-Host ('[verify-livgastro] FAIL: ' + $_.Exception.Message); exit 1 }

# Relative paths from the environment or from arguments are resolved against the caller's folder here, once. Without this,
# .NET calls (File.Create, Process.Start) would resolve them against the process folder, which is not the PowerShell location.
function Resolve-UserPath([string]$Path) {
  if (-not $Path) { return $Path }
  return $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
}

$script:SkillDir  = Split-Path -Parent $PSScriptRoot
$script:RepoRoot  = (Resolve-Path (Join-Path $script:SkillDir '..\..\..')).Path
$script:WebDir    = Join-Path $script:RepoRoot 'apps\web'
$script:MobileDir = Join-Path $script:RepoRoot 'apps\mobile'

# One state folder per machine, because the ports below are fixed: two runs cannot share them anyway.
$script:StateDir  = if ($env:LIVGASTRO_VERIFY_STATE) { Resolve-UserPath $env:LIVGASTRO_VERIFY_STATE } else { Join-Path $env:TEMP 'livgastro-verify' }
$script:LogDir    = Join-Path $script:StateDir 'logs'
$script:StateFile = Join-Path $script:StateDir 'state.json'
$script:EvidenceDir = if ($env:LIVGASTRO_VERIFY_EVIDENCE) { Resolve-UserPath $env:LIVGASTRO_VERIFY_EVIDENCE } else { Join-Path $script:StateDir 'evidence' }

$script:DbContainer = 'livgastro-verify-db'
$script:DbImage     = 'postgres:16'
$script:DbPort      = 55432
$script:DbName      = 'livgastro'
$script:WebPort     = 3000
$script:MetroPort   = 8081
$script:Avd         = if ($env:LIVGASTRO_AVD) { $env:LIVGASTRO_AVD } else { 'livgastro_api34' }
$script:EmuPort     = 5584
$script:Serial      = 'emulator-5584'
$script:EmuGpu      = if ($env:LIVGASTRO_EMU_GPU) { $env:LIVGASTRO_EMU_GPU } else { 'swiftshader_indirect' }
# Emulator RAM in MB. 2048 leaves room for Gradle and the C++ compile on a 16 GB machine; the build ran out of memory with the AVD default.
$script:EmuMemory   = if ($env:LIVGASTRO_EMU_MEMORY) { $env:LIVGASTRO_EMU_MEMORY } else { '2048' }
$script:AppId       = 'in.livgastro.app'
# 10.0.2.2 is the emulator's alias for the host's 127.0.0.1.
$script:ApiUrlForApp = 'http://10.0.2.2:3000'

New-Item -ItemType Directory -Force $script:StateDir, $script:LogDir, $script:EvidenceDir | Out-Null

function Write-Step([string]$Message) { Write-Host ('[verify-livgastro] ' + $Message) }
function Stop-Run([string]$Message) { Write-Host ('[verify-livgastro] FAIL: ' + $Message); exit 1 }


# ---- native programs with a hard timeout ----
# Every adb, docker, netstat and taskkill call goes through LivNative.Run: stdin is closed at once (so nothing waits for input),
# output is read by threads (so a grandchild that keeps the pipe open cannot block us: after the program ends we wait 3 s for the
# pipes and move on), and when the timeout passes the whole process tree is killed with taskkill /T and the call reports TimedOut.
# LivNative.Arm is a watchdog for the whole helper: when it fires it kills the call in flight and the helper itself.
if (-not ('LivNative' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;

public class LivResult
{
    public int Code;
    public bool TimedOut;
    public string Output;
}

public static class LivNative
{
    static int current = 0;
    static Timer watchdog;

    static Thread Pump(StreamReader reader, StringBuilder sb)
    {
        Thread t = new Thread(delegate ()
        {
            char[] buf = new char[4096];
            try
            {
                int n;
                while ((n = reader.Read(buf, 0, buf.Length)) > 0) { lock (sb) { sb.Append(buf, 0, n); } }
            }
            catch (Exception) { }
        });
        t.IsBackground = true;
        t.Start();
        return t;
    }

    public static void KillTree(int pid)
    {
        try
        {
            ProcessStartInfo k = new ProcessStartInfo("taskkill.exe", "/PID " + pid + " /T /F");
            k.UseShellExecute = false;
            k.CreateNoWindow = true;
            k.RedirectStandardOutput = true;
            k.RedirectStandardError = true;
            using (Process kp = Process.Start(k))
            {
                kp.StandardOutput.ReadToEndAsync();
                kp.StandardError.ReadToEndAsync();
                if (!kp.WaitForExit(15000)) { try { kp.Kill(); } catch (Exception) { } }
            }
        }
        catch (Exception) { }
    }

    public static LivResult Run(string file, string args, string workDir, string input, int timeoutMs)
    {
        LivResult res = new LivResult();
        ProcessStartInfo psi = new ProcessStartInfo(file, args);
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;
        psi.RedirectStandardInput = true;
        psi.RedirectStandardOutput = true;
        psi.RedirectStandardError = true;
        psi.StandardOutputEncoding = new UTF8Encoding(false);
        psi.StandardErrorEncoding = new UTF8Encoding(false);
        if (!string.IsNullOrEmpty(workDir)) psi.WorkingDirectory = workDir;
        Process p;
        try { p = Process.Start(psi); }
        catch (Exception e) { res.Code = 127; res.Output = "could not start " + file + ": " + e.Message; return res; }
        current = p.Id;
        StringBuilder sb = new StringBuilder();
        Thread t1 = Pump(p.StandardOutput, sb);
        Thread t2 = Pump(p.StandardError, sb);
        try
        {
            if (!string.IsNullOrEmpty(input)) p.StandardInput.Write(input);
            p.StandardInput.Close();
        }
        catch (Exception) { }
        if (!p.WaitForExit(timeoutMs))
        {
            res.TimedOut = true;
            KillTree(p.Id);
            p.WaitForExit(5000);
        }
        t1.Join(3000);
        t2.Join(3000);
        current = 0;
        res.Code = res.TimedOut ? 124 : (p.HasExited ? p.ExitCode : 124);
        lock (sb) { res.Output = sb.ToString(); }
        p.Dispose();
        return res;
    }

    public static void Arm(int seconds, string message)
    {
        watchdog = new Timer(delegate (object state)
        {
            try { Console.Error.WriteLine("[verify-livgastro] FAIL: " + message); } catch (Exception) { }
            int c = current;
            if (c != 0) KillTree(c);
            Process.GetCurrentProcess().Kill();
        }, null, seconds * 1000, Timeout.Infinite);
    }
}
'@
}

# Ends the helper, and the call it is waiting on, after $Seconds whatever happens (a last line of defence: every call also has its own timeout).
function Start-Watchdog([int]$Seconds, [string]$What) {
  [LivNative]::Arm($Seconds, ($What + ' did not finish within ' + $Seconds + ' s, so the watchdog ended it. Run doctor.ps1, then stop-all.ps1.'))
}

# ---- state (secrets live here, in the temp folder, never in the repo and never printed) ----

function New-RandomText([int]$Length = 24) {
  $chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'.ToCharArray()
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] $Length
  $rng.GetBytes($bytes)
  $out = New-Object System.Text.StringBuilder
  foreach ($b in $bytes) { [void]$out.Append($chars[$b % $chars.Length]) }
  return $out.ToString()
}

function Get-State {
  $state = @{}
  if (Test-Path $script:StateFile) {
    $json = Get-Content -Raw -Path $script:StateFile | ConvertFrom-Json
    foreach ($p in $json.PSObject.Properties) { $state[$p.Name] = $p.Value }
  }
  return $state
}

function Save-State($State) {
  $text = $State | ConvertTo-Json -Depth 4
  [System.IO.File]::WriteAllText($script:StateFile, $text, (New-Object System.Text.UTF8Encoding $false))
}

# Creates the local-only test values on first use. They are random per run, so nothing secret-shaped is committed.
function Initialize-State {
  $state = Get-State
  $changed = $false
  foreach ($key in 'dbPassword', 'nextauthSecret', 'doctorShivamPassword', 'doctorAkankshaPassword', 'patientPassword') {
    if (-not $state.ContainsKey($key) -or -not $state[$key]) { $state[$key] = New-RandomText 24; $changed = $true }
  }
  if (-not $state.ContainsKey('doctorShivamEmail'))   { $state['doctorShivamEmail']   = 'verify-shivam@example.test';   $changed = $true }
  if (-not $state.ContainsKey('doctorAkankshaEmail')) { $state['doctorAkankshaEmail'] = 'verify-akanksha@example.test'; $changed = $true }
  if (-not $state.ContainsKey('patientEmail'))        { $state['patientEmail']        = 'verify-patient@example.test';  $changed = $true }
  if ($changed) { Save-State $state }
  return $state
}

# Records a process we started, with its start time, so a later stop never kills a reused PID.
function Save-Proc([string]$Name, $Proc) {
  $state = Get-State
  $started = $Proc.StartTime.ToUniversalTime().Ticks
  $state[$Name + 'Pid'] = $Proc.Id
  $state[$Name + 'Started'] = $started
  Save-State $state
}

function Test-Proc([string]$Name) {
  $state = Get-State
  if (-not $state.ContainsKey($Name + 'Pid')) { return $false }
  $p = Get-Process -Id ([int]$state[$Name + 'Pid']) -ErrorAction SilentlyContinue
  if (-not $p) { return $false }
  return ($p.StartTime.ToUniversalTime().Ticks -eq [int64]$state[$Name + 'Started'])
}

function Stop-Proc([string]$Name) {
  $state = Get-State
  if (-not (Test-Proc $Name)) { return }
  $procId = [int]$state[$Name + 'Pid']
  [void](Invoke-Native 'taskkill.exe' @('/PID', [string]$procId, '/T', '/F') '' 20)
  Write-Step ('stopped ' + $Name + ' (pid ' + $procId + ' and its children)')
}

# ---- environment for the child servers (this process only) ----

function Get-DatabaseUrl($State) {
  return 'postgresql://postgres:' + $State['dbPassword'] + '@127.0.0.1:' + $script:DbPort + '/' + $script:DbName + '?schema=public'
}

function Set-VerifyEnv($State) {
  $env:DATABASE_URL = Get-DatabaseUrl $State
  $env:NEXTAUTH_SECRET = $State['nextauthSecret']
  $env:NEXTAUTH_URL = 'http://localhost:' + $script:WebPort
  $env:DOCTOR_SHIVAM_EMAIL = $State['doctorShivamEmail']
  $env:DOCTOR_SHIVAM_PASSWORD = $State['doctorShivamPassword']
  $env:DOCTOR_AKANKSHA_EMAIL = $State['doctorAkankshaEmail']
  $env:DOCTOR_AKANKSHA_PASSWORD = $State['doctorAkankshaPassword']
  # No payment or video keys on purpose: those routes answer 503 until the human adds them.
  foreach ($name in 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'NEXT_PUBLIC_RAZORPAY_KEY_ID', 'RAZORPAY_WEBHOOK_SECRET', 'LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET') {
    Remove-Item ('Env:' + $name) -ErrorAction SilentlyContinue
  }
  Assert-LocalDatabase
}

# The one guard that matters: every prisma command and the dev server run only against the throwaway container.
function Assert-LocalDatabase {
  if ($env:DATABASE_URL -notmatch '^postgresql://postgres:[^@]+@127\.0\.0\.1:55432/livgastro\?schema=public$') {
    Stop-Run 'DATABASE_URL is not the throwaway local database. Refusing to continue.'
  }
}

function Clear-VerifyEnv {
  foreach ($name in 'DATABASE_URL', 'NEXTAUTH_SECRET', 'NEXTAUTH_URL', 'DOCTOR_SHIVAM_EMAIL', 'DOCTOR_SHIVAM_PASSWORD', 'DOCTOR_AKANKSHA_EMAIL', 'DOCTOR_AKANKSHA_PASSWORD', 'EXPO_PUBLIC_API_URL') {
    Remove-Item ('Env:' + $name) -ErrorAction SilentlyContinue
  }
}

# ---- small tools ----

# The pid that listens on a TCP port, 0 when none does. Read from netstat (with a timeout) instead of Get-NetTCPConnection, which is a CIM call
# with no timeout of its own.
function Get-ListenerPid([int]$Port) {
  $r = Invoke-Native 'netstat.exe' @('-ano') '' 20
  foreach ($line in ($r.Output -split "\r?\n")) {
    if ($line -match '^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$' -and [int]$Matches[1] -eq $Port) { return [int]$Matches[2] }
  }
  return 0
}

# Starts a long-lived process with no window, output in logs\<Name>.log, and records its PID.
# It goes through cmd.exe and the shell (no -RedirectStandard*), on purpose: a child that inherits the pipes of
# a caller such as run-hidden.ps1 keeps that caller waiting for ever. This way the caller returns at once.
# The process tree is cmd.exe -> the program, so Stop-Proc (taskkill /T) ends both.
function Start-Hidden([string]$File, [string[]]$Arguments, [string]$WorkDir, [string]$Name) {
  $log = Join-Path $script:LogDir ($Name + '.log')
  $parts = @('"' + $File + '"')
  foreach ($a in $Arguments) { if ($a -match '[\s"]') { $parts += ('"' + $a + '"') } else { $parts += $a } }
  $line = '/c "' + ($parts -join ' ') + ' > "' + $log + '" 2>&1"'
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList $line -WorkingDirectory $WorkDir -WindowStyle Hidden -PassThru
  Save-Proc $Name $p
  Start-Sleep -Seconds 3
  if ($p.HasExited) {
    $tail = (Get-Content $log -Tail 8 -ErrorAction SilentlyContinue) -join [Environment]::NewLine
    Stop-Run ($Name + ' exited right after starting (a log file still locked by an earlier run is a common cause). Last log lines:' + [Environment]::NewLine + $tail)
  }
  return $p
}

function Get-AdbPath {
  $cmd = Get-Command adb -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $root = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
  return (Join-Path $root 'platform-tools\adb.exe')
}

# Starts the adb server detached from this shell's pipes. Running "adb devices" while no server is up makes adb fork one that
# inherits our stdout; the hidden launcher (and any tool reading its output) then waits for it forever, long after the script ended.
# The server's pid and start time are recorded (as adbServer) so stop-all can end exactly this process and no other adb server.
function Start-AdbServer {
  if (Get-ListenerPid 5037) { return }
  $adb = Get-AdbPath
  $log = Join-Path $script:LogDir 'adb-server.log'
  $line = '/c ""' + $adb + '" start-server > "' + $log + '" 2>&1"'
  [void](Start-Process -FilePath 'cmd.exe' -ArgumentList $line -WindowStyle Hidden -PassThru)
  Wait-Until { [bool](Get-ListenerPid 5037) } 30 'the adb server to start'
  $server = Get-Process -Id (Get-ListenerPid 5037) -ErrorAction SilentlyContinue
  if ($server) { Save-Proc 'adbServer' $server }
}

function Get-EmulatorPath {
  $cmd = Get-Command emulator -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $root = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
  return (Join-Path $root 'emulator\emulator.exe')
}

# Quotes one argument the way CommandLineToArgvW reads it back.
function ConvertTo-ArgText([string]$Arg) {
  if ($Arg -eq '') { return '""' }
  if ($Arg -notmatch '[\s"]') { return $Arg }
  $s = $Arg -replace '(\\*)"', '$1$1\"'
  $s = $s -replace '(\\+)$', '$1$1'
  return ('"' + $s + '"')
}

# Runs a native program with stderr merged into the output and a hard timeout (seconds): on timeout the program's whole process
# tree is killed and TimedOut is true (Code 124). Returns Code, Output and TimedOut. $InputText, when given, is piped to stdin
# (also the way to pass SQL with double quotes); otherwise stdin is closed at once. The working folder is the current PowerShell location.
function Invoke-Native([string]$File, [string[]]$Arguments, [string]$InputText = '', [int]$TimeoutSec = 60) {
  $argText = ''
  if ($Arguments) { $argText = (@($Arguments) | ForEach-Object { ConvertTo-ArgText ([string]$_) }) -join ' ' }
  $r = [LivNative]::Run($File, $argText, (Get-Location).ProviderPath, $InputText, ($TimeoutSec * 1000))
  return [pscustomobject]@{ Code = $r.Code; Output = ([string]$r.Output).TrimEnd("`r", "`n"); TimedOut = $r.TimedOut }
}

# Seconds an adb call may take before it is killed. A healthy call answers in well under a second; 30 s means the emulator or the
# adb server is wedged.
$script:AdbTimeoutSec = 30

function Invoke-AdbCall([object[]]$AdbArguments, [int]$TimeoutSec) {
  $flat = @()
  foreach ($a in $AdbArguments) { $flat += $a }
  $flat = @($flat | ForEach-Object { [string]$_ })
  $r = Invoke-Native (Get-AdbPath) $flat '' $TimeoutSec
  if ($r.TimedOut) {
    throw ('adb ' + ($flat -join ' ') + ' did not finish within ' + $TimeoutSec + ' s and was killed. The emulator or the adb server is probably wedged: run doctor.ps1, then stop-all.ps1.')
  }
  return $r.Output
}

# adb against our emulator only, never another device that happens to be attached. Returns the output text; throws on a timeout.
function Invoke-Adb {
  return (Invoke-AdbCall (@('-s', $script:Serial) + $args) $script:AdbTimeoutSec)
}

# Same with an explicit timeout in seconds, for the calls that should be quicker or may be slower than the default.
function Invoke-AdbT([int]$TimeoutSec, [object[]]$AdbArguments) {
  return (Invoke-AdbCall (@('-s', $script:Serial) + $AdbArguments) $TimeoutSec)
}

# adb without a device selector (for "devices").
function Invoke-AdbAny {
  return (Invoke-AdbCall $args 15)
}

function Get-NodePath { return (Get-Command node).Source }

# Builds scripts\compile-gate.cs into <state>\bin\compile-gate.exe (see the comment at the top of that file for why).
function Get-CompileGate {
  $exe = Join-Path $script:StateDir 'bin\compile-gate.exe'
  $src = Join-Path $PSScriptRoot 'compile-gate.cs'
  if (-not (Test-Path $exe) -or ((Get-Item $exe).LastWriteTime -lt (Get-Item $src).LastWriteTime)) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $exe) | Out-Null
    Add-Type -Path $src -OutputAssembly $exe -OutputType ConsoleApplication
  }
  return $exe
}

# Deletes every CMake cache (.cxx) of the Android build, with long-path-safe calls, so the next configure picks up the
# compile gate. These folders are generated and git-ignored.
function Get-NativeCacheRoots {
  $roots = @()
  $app = Join-Path $script:MobileDir 'android\app\.cxx'
  if (Test-Path $app) { $roots += $app }
  foreach ($d in Get-ChildItem -Path (Join-Path $script:MobileDir 'node_modules') -Directory -ErrorAction SilentlyContinue) {
    $cxx = Join-Path $d.FullName 'android\.cxx'
    if (Test-Path $cxx) { $roots += $cxx }
  }
  return $roots
}

function Clear-NativeCache {
  $roots = @(Get-NativeCacheRoots)
  foreach ($r in $roots) {
    Remove-Item -LiteralPath ('\\?\' + $r) -Recurse -Force -ErrorAction SilentlyContinue
  }
  return $roots.Count
}

# Polls $Test until it is true. When $StillRunning is given and turns false, stops at once instead of waiting out the timeout.
function Wait-Until([scriptblock]$Test, [int]$TimeoutSec, [string]$What, [scriptblock]$StillRunning = $null, [string]$LogName = '') {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    $ok = $false
    try { $ok = [bool](& $Test) } catch { $ok = $false }
    if ($ok) { return }
    if ($StillRunning -and -not (& $StillRunning)) {
      $tail = ''
      if ($LogName) { $tail = (Get-Content (Join-Path $script:LogDir ($LogName + '.log')) -Tail 8 -ErrorAction SilentlyContinue) -join [Environment]::NewLine }
      Stop-Run ('the process that should provide ' + $What + ' is not running any more. Last log lines:' + [Environment]::NewLine + $tail)
    }
    Start-Sleep -Seconds 2
  }
  Stop-Run ('timed out after ' + $TimeoutSec + ' s waiting for ' + $What)
}

# HTTP GET with one hard timeout for the whole request (connect, headers and body). Metro answers with a binary content type, which
# GetStringAsync decodes as text. Throws with the real reason on a failure.
function Get-Text([string]$Url, [int]$TimeoutSec = 20) {
  Add-Type -AssemblyName System.Net.Http
  $client = New-Object System.Net.Http.HttpClient
  try {
    $client.Timeout = [TimeSpan]::FromSeconds($TimeoutSec)
    $task = $client.GetStringAsync($Url)
    try {
      if (-not $task.Wait(($TimeoutSec + 5) * 1000)) { throw ('GET ' + $Url + ' did not answer within ' + $TimeoutSec + ' s') }
    } catch [System.AggregateException] {
      $inner = $_.Exception.InnerException
      if ($inner -is [System.Threading.Tasks.TaskCanceledException]) { throw ('GET ' + $Url + ' did not answer within ' + $TimeoutSec + ' s') }
      throw ('GET ' + $Url + ' failed: ' + $inner.Message)
    }
    return [string]$task.Result
  } finally { $client.Dispose() }
}

function Invoke-Json([string]$Url, [int]$TimeoutSec = 20) {
  return ((Get-Text $Url $TimeoutSec) | ConvertFrom-Json)
}
