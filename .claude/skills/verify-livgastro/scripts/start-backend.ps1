<#
Starts the whole backend for verification: a throwaway Postgres in Docker, the schema and seed data, and
the Next.js dev server. Safe to run again: each stage is skipped when it is already done.

  powershell -NoProfile -ExecutionPolicy Bypass -File start-backend.ps1 [-Reseed]

It only ever talks to the container named livgastro-verify-db on 127.0.0.1:55432. It never reads or writes
apps/web/.env and never uses the live DATABASE_URL. Test passwords are random per run and live in the state
folder (see common.ps1), not in the repo. Nothing secret is printed.
#>
param([switch]$Reseed)

. (Join-Path $PSScriptRoot 'common.ps1')
# Every docker, npx and HTTP call below has its own timeout; this is the backstop for the whole helper.
Start-Watchdog 2400 'start-backend.ps1'

$state = Initialize-State
# A real env file in apps/web would load live keys (payments, Google) into the dev server even though
# DATABASE_URL is overridden below. Refuse to start with one present.
$envFiles = @(Get-ChildItem -Path $script:WebDir -Force -Filter '.env*' -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '.env.example' })
if ($envFiles.Count -gt 0) { Stop-Run ('apps/web contains ' + (($envFiles | ForEach-Object { $_.Name }) -join ', ') + '. Use a worktree without it; this skill never reads or writes it.') }
$docker = (Get-Command docker -ErrorAction SilentlyContinue)
if (-not $docker) { Stop-Run 'docker is not on PATH' }
$npx = (Get-Command npx.cmd -ErrorAction SilentlyContinue)
if (-not $npx) { Stop-Run 'npx.cmd is not on PATH (install Node 20+)' }

try {
  # ---- 1. throwaway Postgres ----
  $info = Invoke-Native 'docker' @('info', '--format', '{{.ServerVersion}}') '' 40
  if ($info.Code -ne 0) { Stop-Run 'the Docker daemon is not answering (or timed out). Start Docker Desktop, then run this again.' }

  $existing = Invoke-Native 'docker' @('ps', '-a', '--filter', ('name=^' + $script:DbContainer + '$'), '--format', '{{.Status}}') '' 30
  $status = $existing.Output.Trim()
  if ($status -like 'Up*') {
    Write-Step 'database container is already running, reusing it'
  } else {
    if ($status) {
      Write-Step 'removing a stopped container of the same name (it is throwaway)'
      [void](Invoke-Native 'docker' @('rm', '-f', $script:DbContainer) '' 60)
    }
    $owner = Get-ListenerPid $script:DbPort
    if ($owner) { Stop-Run ('port ' + $script:DbPort + ' is already used by pid ' + $owner + ', which is not our container. Refusing to double-drive.') }
    Write-Step ('starting ' + $script:DbImage + ' as ' + $script:DbContainer + ' on 127.0.0.1:' + $script:DbPort + ' (the first run pulls the image)')
    $run = Invoke-Native 'docker' @('run', '-d', '--name', $script:DbContainer,
      '-e', ('POSTGRES_PASSWORD=' + $state['dbPassword']), '-e', ('POSTGRES_DB=' + $script:DbName),
      '-p', ('127.0.0.1:' + $script:DbPort + ':5432'), $script:DbImage) '' 600
    if ($run.Code -ne 0) { Stop-Run ('docker run failed or timed out after 600 s: ' + ($run.Output -replace [regex]::Escape($state['dbPassword']), '***')) }
  }

  # Ready means the init scripts are done and the server answers on TCP, not only that a process is up.
  Wait-Until {
    $logs = (Invoke-Native 'docker' @('logs', $script:DbContainer) '' 30).Output
    $logs -match 'PostgreSQL init process complete' -or $logs -match 'Skipping initialization'
  } 120 'the Postgres init scripts to finish'
  Wait-Until {
    (Invoke-Native 'docker' @('exec', $script:DbContainer, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', $script:DbName) '' 30).Code -eq 0
  } 60 'Postgres to accept TCP connections'
  Write-Step 'database is ready'

  # ---- 2. schema and seed data, against the throwaway database only ----
  Set-VerifyEnv $state
  Assert-LocalDatabase
  $steps = @(
    @{ Name = 'db-push';  Args = @('--no-install', 'prisma', 'db', 'push') },
    @{ Name = 'seed';     Args = @('--no-install', 'tsx', 'prisma/seed.ts') },
    @{ Name = 'sections'; Args = @('--no-install', 'tsx', 'prisma/sections.ts') },
    @{ Name = 'doctors';  Args = @('--no-install', 'tsx', 'prisma/doctor-accounts.ts') }
  )
  # The SQL goes in through stdin: Windows PowerShell 5.1 strips double quotes from native command arguments.
  $count = (Invoke-Native 'docker' @('exec', '-i', $script:DbContainer, 'psql', '-U', 'postgres', '-d', $script:DbName, '-tA') 'select count(*) from "Doctor";' 30).Output.Trim()
  $seeded = ($count -match '^[0-9]+$' -and [int]$count -gt 0)
  Push-Location $script:WebDir
  try {
    foreach ($step in $steps) {
      if ($seeded -and -not $Reseed -and $step.Name -ne 'db-push') { continue }
      Write-Step ('running ' + $step.Name)
      # --no-install: a missing tool is an error, never a download of an unpinned package. 600 s is far above the real time (seconds).
      $result = Invoke-Native $npx.Source $step.Args '' 600
      Set-Content -Path (Join-Path $script:LogDir ($step.Name + '.log')) -Value $result.Output
      # Only the log path is printed: the seed scripts print demo account credentials, which must not reach a terminal or a transcript.
      if ($result.TimedOut) { Stop-Run ($step.Name + ' did not finish within 600 s and was killed, see ' + (Join-Path $script:LogDir ($step.Name + '.log'))) }
      if ($result.Code -ne 0) { Stop-Run ($step.Name + ' failed (exit ' + $result.Code + '), see ' + (Join-Path $script:LogDir ($step.Name + '.log'))) }
    }
  } finally { Pop-Location }

  # ---- 3. the Next.js dev server on 127.0.0.1:3000 ----
  if (Test-Proc 'web') {
    Write-Step 'dev server is already running, reusing it'
  } else {
    $owner = Get-ListenerPid $script:WebPort
    if ($owner) { Stop-Run ('port ' + $script:WebPort + ' is already used by pid ' + $owner + ', which this skill did not start. Refusing to double-drive.') }
    $nextBin = Join-Path $script:RepoRoot 'node_modules\next\dist\bin\next'
    if (-not (Test-Path $nextBin)) { $nextBin = Join-Path $script:WebDir 'node_modules\next\dist\bin\next' }
    if (-not (Test-Path $nextBin)) { Stop-Run 'next is not installed. Run npm install at the repo root (ask the human first).' }
    Write-Step 'starting next dev on 127.0.0.1:3000'
    [void](Start-Hidden (Get-NodePath) @($nextBin, 'dev', '-H', '127.0.0.1', '-p', [string]$script:WebPort) $script:WebDir 'web')
  }
  Wait-Until {
    $d = Invoke-Json ('http://127.0.0.1:' + $script:WebPort + '/api/doctors')
    @($d).Count -ge 1
  } 240 'GET /api/doctors to return doctors (the first request compiles the route)'
  $doctors = @(Invoke-Json ('http://127.0.0.1:' + $script:WebPort + '/api/doctors'))
  $plans = @(Invoke-Json ('http://127.0.0.1:' + $script:WebPort + '/api/plans'))
  Write-Step ('backend ready: ' + $doctors.Count + ' doctors, ' + $plans.Count + ' plans at http://localhost:' + $script:WebPort)
} finally {
  Clear-VerifyEnv
}
