---
name: verify-livgastro
description: Launch and drive the LivGastro product locally to prove a change works. A throwaway Postgres in Docker, the Next.js API on port 3000 and the Expo (React Native) patient app on an Android emulator, driven with adb. Use it when a task changes apps/web API routes or prisma data, or any apps/mobile screen, and the result must be seen in the real app (a screenshot, a tapped flow, an API answer), not only in tests.
---

# verify-livgastro

LivGastro is a clinic booking product: patients find a doctor, pick an open slot and book a visit, and see
their visits. Surfaces:

| Surface | What it is | How this skill drives it |
|---------|------------|--------------------------|
| Mobile app (primary) | Expo SDK 57 / React Native, Expo Router, package `in.livgastro.app`, in `apps/mobile` | Android emulator, adb (`uiautomator dump`, `input`, `screencap`) |
| API and website | Next.js 14 + Prisma + NextAuth in `apps/web` | plain HTTP (`Invoke-RestMethod`), the mobile app is its client |
| iOS | not buildable on Windows | not covered |

The recipe starts everything from an empty database, so a run never depends on what an earlier run left behind.

## Rules (read first)

- **Never touch the live database.** `apps/web/.env` holds the live Neon `DATABASE_URL`. This skill never reads or writes it,
  and `start-backend.ps1` refuses to start when any `apps/web/.env*` file exists. Never run `prisma db push`, `migrate`,
  `db seed` or any seed script outside these helpers: the helpers set `DATABASE_URL` for their own process only and assert
  it points at `127.0.0.1:55432` first.
- **Ask the human before installing dependencies** (`npm install` at the repo root or in `apps/mobile`) and before installing any
  verifier. The recipe itself installs nothing; it stops and says so when `node_modules` is missing.
- **No keys.** Razorpay, Google sign-in and LiveKit are deliberately unset: payments and video-token routes answer 503 and the
  Google button is hidden. The human adds those keys later. Test passwords are random per run, kept in the state folder
  (`%TEMP%\livgastro-verify\state.json`), typed with `drive.ps1 typesecret` and never printed. Never use Bitwarden.
- **Windows rules of this machine.** PowerShell, not Git Bash. Anything long-running goes through the windowless launcher:
  `& "$HOME/.mythyaverse-agent-setup/hooks/run-hidden.ps1" -Command '<commands>'`. The helpers start their servers hidden and
  return at once, so this is safe. No window may open in front of the person (the emulator runs `-no-window`).
- **One run at a time.** Ports 55432, 3000, 8081 and 5584 are fixed. A helper that finds one of them taken by something it did not
  start stops with an error instead of driving it. Never kill a process by name; the helpers kill only what they recorded.
- **No helper can hang.** Every adb, docker, netstat, taskkill and HTTP call in the helpers has its own timeout (adb 30 s, the screen dump 25 s,
  `docker run` 600 s, the rest 15 to 60 s). A call that does not answer is killed together with its process tree and the helper fails with
  one clear line ("adb ... did not finish within N s and was killed. The emulator or the adb server is probably wedged"). On top of that each
  helper has a watchdog that ends it: `drive.ps1 wait` and `gone` after `-TimeoutSec` plus 90 s, other drive actions after 240 s, `doctor.ps1` after
  120 s, `stop-all.ps1` after 115 s, `start-backend.ps1` after 40 min, `start-app.ps1` after the build timeout plus 25 min. When a helper reports a
  wedged emulator, run `doctor.ps1` and then `stop-all.ps1` (the emulator's recorded process tree is killed after 15 s of grace), and start again.
- No em-dash characters in any file you write.

## Helpers

All live in `.claude/skills/verify-livgastro/scripts/`, are Windows PowerShell 5.1, and are run as their own process:
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File <script> [args]` (inside `run-hidden.ps1`). Never dot-source them into a
shell: they set environment variables.

| Script | What it does |
|--------|--------------|
| `start-backend.ps1 [-Reseed]` | Postgres container, schema, seed data, `next dev`. Waits until `/api/doctors` answers with doctors. |
| `start-app.ps1 [-NoWait] [-SkipBuild] [-CleanNative] [-BuildTimeoutMin 30]` | Headless emulator, Metro, `expo run:android` build and install. `-CleanNative` clears the CMake caches first. |
| `doctor.ps1 [-Scope all/backend/app]` | Read-only health check, PASS or FAIL per line, exit 1 on any FAIL. |
| `drive.ps1 <action> ...` | Tap, type, wait, screenshot on the emulator (header of the file lists every action). |
| `stop-all.ps1 [-Purge]` | Stops and removes everything the run created; always finishes within 2 minutes. |
| `common.ps1` | Shared settings (ports, paths, state file). Not run directly. |

Shorthand used below (set once per shell; `$rh` wraps any helper in the hidden launcher):

```powershell
$vl = (Resolve-Path .claude\skills\verify-livgastro\scripts).Path
function vl([string]$script, [string]$more = '') {
  & "$HOME/.mythyaverse-agent-setup/hooks/run-hidden.ps1" -Command "& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '$vl\$script' $more"
}
```

## Launch

Prerequisites on the machine: Docker Desktop running, Node 20+, JDK 17, Android SDK (`ANDROID_HOME`), an AVD
(`emulator -list-avds`; default `livgastro_api34`, override with `$env:LIVGASTRO_AVD = 'Pixel_7_API_35'`), and installed
`node_modules` in the repo root (`npm install`) and in `apps/mobile` (`npm ci --legacy-peer-deps`, see Gotchas).

1. **Backend** (about 15 s on a warm machine, longer the first time while Docker pulls `postgres:16`):

   ```powershell
   vl start-backend.ps1
   ```

   It runs `docker run -d --name livgastro-verify-db -e POSTGRES_PASSWORD=<random> -e POSTGRES_DB=livgastro -p 127.0.0.1:55432:5432 postgres:16`,
   waits for the init scripts and for TCP, then (in `apps/web`, with `DATABASE_URL` and `NEXTAUTH_SECRET` set for that process only)
   `npx prisma db push`, `npx tsx prisma/seed.ts`, `npx tsx prisma/sections.ts`, `npx tsx prisma/doctor-accounts.ts` (with
   `DOCTOR_SHIVAM_*` and `DOCTOR_AKANKSHA_*` set from the random test values), and finally
   `next dev -H 127.0.0.1 -p 3000`. **Ready** is printed as `backend ready: 2 doctors, 2 plans at http://localhost:3000`: the API
   answered with seeded rows, not only a port. Re-running it reuses what is up; `-Reseed` re-runs the seed scripts.

2. **App** (emulator boot 1 to 3 min; the first build 10 to 25 min because Gradle downloads and compiles the native code, later
   builds 1 to 3 min). The tool call limit is 10 minutes, so start the build without waiting and poll:

   ```powershell
   vl start-app.ps1 '-NoWait'
   vl doctor.ps1 '-Scope app'          # "build: a build is still running" until it ends
   Get-Content "$env:TEMP\livgastro-verify\logs\build.log" -Tail 5
   ```

   Done when `doctor.ps1` shows `PASS app-installed` and no `INFO build` line. To block until the build ends instead, omit `-NoWait`
   (default timeout 30 min). The native C++ compile is throttled on purpose: Gradle and Ninja otherwise start about 30 parallel `clang++` jobs on a
   28-thread machine, exhaust the Windows commit limit and crash the Gradle daemon ("Daemon disappeared unexpectedly", hs_err logs in
   `apps/mobile/android/`, clang "failed due to signal"). `start-app.ps1` compiles a tiny launcher (`scripts/compile-gate.cs`, built with
   `Add-Type` into `%TEMP%\livgastro-verify\bin`) and hands it to CMake as the compiler launcher, so at most `LIVGASTRO_COMPILE_SLOTS` (default 6)
   compiles run at once. If a build dies that way anyway, lower the number (`$env:LIVGASTRO_COMPILE_SLOTS = 3`) and rerun with `-CleanNative`
   (CMake caches under `apps/mobile/android` remember the old compiler). What it does: boots the AVD headless on console port 5584 (serial `emulator-5584`, with
   `-no-window -no-audio -no-boot-anim -no-snapshot -read-only -memory 2048 -gpu swiftshader_indirect`: clean state every boot, the AVD on disk is never
   changed; override the RAM with `$env:LIVGASTRO_EMU_MEMORY`), starts Metro with
   `expo start --localhost --clear --port 8081` and `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000` (10.0.2.2 is the emulator's name for the host;
   Metro inlines this value into the bundle, hence `--clear`), sets `adb reverse tcp:8081`, then runs
   `npx expo run:android --no-bundler --device <AVD name>`. `android/` is generated by that command and git-ignored: never edit it by hand.
   The build runs with `GRADLE_OPTS=-Dorg.gradle.daemon=false` and the Kotlin compiler in-process, so it leaves no Gradle or Kotlin daemon behind (a
   resident daemon also holds several GB that the emulator needs). Its whole process tree ends with the build, or with `stop-all.ps1`.

3. **Open the app** and wait for the first bundle (Metro's first bundle after `--clear` takes 30 to 90 s):

   ```powershell
   vl drive.ps1 'launch'
   vl drive.ps1 'wait -Text "Our specialists" -TimeoutSec 180'
   ```

## Doctor

Run this first whenever anything looks off (blank screen, "Unable to load script", a refused login, a timeout). It changes nothing.

```powershell
vl doctor.ps1
```

It checks: no `apps/web/.env*` file; the container is up and published on 127.0.0.1 only; the seed data counts through `psql`;
port 3000 is owned by the dev server this skill started; `GET /api/doctors` and `/api/plans`; adb sees `emulator-5584` booted and
started by us; `in.livgastro.app` is installed; `adb reverse` for 8081; Metro says `packager-status:running`. Any FAIL means do not
trust a screenshot taken now.

## Drive

`drive.ps1` finds elements through `uiautomator dump` by their visible text (React Native exposes `Text` and placeholder text there; the
app sets no testIDs), so selectors below are the strings on screen. A Pressable has no text of its own: tap the text inside it.

```powershell
vl drive.ps1 'dump'                                  # what is on screen, with centres
vl drive.ps1 'tap -Text ", Doctors"'                # tab bar entry (its description is ", <label>"; the bare label also matches a screen header)
vl drive.ps1 'wait -Text "Browse our team"'
vl drive.ps1 'tap -Text "Email"'                     # focuses the field by its placeholder
vl drive.ps1 'typesecret -Key patientEmail'          # types a stored test value without printing it
vl drive.ps1 'hidekeyboard'                           # closes the on-screen keyboard (tap does this by itself before a non-field tap)
vl drive.ps1 'clear -Index 90'                       # empties the focused field (deletes up to 90 characters)
vl drive.ps1 'key -Name BACK'                        # Android back: leaves the screen, even when it also closes the keyboard
vl drive.ps1 'scroll -Dir down'
vl drive.ps1 'shot -Out C:\path\evidence\step.png'
vl drive.ps1 'logcat'                                # recent errors from React Native
```

The feature map in `features/README.md` lists every screen with the exact taps and the observable result. Start from
`features/README.md`, then open the file of the feature you are proving. HTTP checks need no emulator:
`Invoke-RestMethod http://localhost:3000/api/doctors`, `/api/plans`, `/api/schedules?doctorId=<id>&available=1`.

## Evidence

Proof standards:

- Drive the real user path (taps and typing in the app), never an internal setter or a test-only endpoint.
- Capture the action and the resulting state: a screenshot after each meaningful step, not only the last screen.
- Check side effects next to what is visible. A booking is proved by the confirmation in the app **and** the row in the database:
  `"select status from \"Appointment\";" | docker exec -i livgastro-verify-db psql -U postgres -d livgastro -tA` (SQL goes in through stdin
  because Windows PowerShell 5.1 strips double quotes from native arguments).
- Mocks only where a production boundary already isolates the system: Razorpay and LiveKit are unset, so those paths report 503; say so,
  do not call them verified.
- Save evidence to a folder you name, for example `$env:LIVGASTRO_VERIFY_EVIDENCE` (default `%TEMP%\livgastro-verify\evidence`), and name
  files by feature id and step (`book-02-slot-selected.png`). Evidence survives `stop-all.ps1`.

## Cleanup

```powershell
vl stop-all.ps1
```

Stops the dev server, Metro and any running build (each by its recorded pid and start time, with its children), asks the emulator to
exit (an 8 s call, 15 s of grace) and then ends its recorded process tree, stops the adb server only if this skill started it (recorded pid and start
time) and no other device is attached, removes the Postgres container (its data goes with it), deletes `apps/web/.next` (not git-ignored there) and the state file with the test passwords, then lists any port still in
use. Logs stay for reading a failed run (`-Purge` removes them). After a failed attempt run it too, so no process or port is stranded.
Git-ignored caches (`apps/mobile/node_modules`, `apps/mobile/android`, `apps/mobile/.expo`) are left in place on purpose so the next
build is fast; remove them only when the worktree is removed. Before committing, run `git status`: this recipe should leave only new
files under `.claude/skills/verify-livgastro/`.

## Isolation

Cannot run twice side by side: fixed ports 55432, 3000, 8081, 5584 and one state folder. If a helper reports a port owned by a process it
did not start (a developer's own `next dev` or Metro, another emulator), stop and ask; do not take it over. Other attached devices are
never touched: every adb call is `adb -s emulator-5584`.

## Gotchas

- **Install mobile dependencies with** `npm ci --legacy-peer-deps` **in** `apps/mobile` (ask the human first; `apps/mobile` is not an npm
  workspace and has its own lock). Plain `npm ci` fails ("lock file out of sync", react-native-reanimated missing), and plain
  `npm install` auto-installs `react-native-reanimated@4.8.1` and `react-native-worklets@0.14.2` as peer dependencies and rewrites the lock.
  Both are autolinked into the Android build and fail it ("not compatible with React Native 0.86.3"). If they appear in
  `apps/mobile/node_modules`, run `npm ci --legacy-peer-deps` again (stop Gradle and Metro first; the Gradle build writes files with very long paths
  under node_modules that `rmdir` cannot delete, `npm ci` copes).
- `expo start` rewrites the tracked `apps/mobile/tsconfig.json`; the helpers set `EXPO_NO_TYPESCRIPT_SETUP=1` to stop that. If it shows as modified,
  `git checkout -- apps/mobile/tsconfig.json`.
- `expo start --localhost` listens on IPv6 only unless Node is told to prefer IPv4; the helpers set `NODE_OPTIONS=--dns-result-order=ipv4first`.
  Metro's `/status` answers as bytes, not text.
- `expo run:android --device` wants the AVD name, not the adb serial, and refuses `--port` together with `--no-bundler`.
- **The on-screen keyboard swallows taps.** It is not in `dump`, covers everything below the middle of the screen, and React Native treats the first
  tap outside a focused field as "dismiss the keyboard". `drive.ps1 tap` closes it first when the target is not a field (by tapping plain text
  above it; `key -Name BACK` would also leave the screen). The sign-in screen is not scrollable, so the keyboard cannot be closed there: its
  Password field and "Sign in" button sit above the keyboard and can be tapped directly. Phone fields use a number pad but accept letters through adb:
  verify the field text in `dump` before submitting.
- An adb server started inside a piped shell keeps that shell's output open forever (the hidden launcher, or a tool waiting for it, never returns even
  though the script ended). `start-app.ps1` therefore starts the adb server itself, detached (`Start-AdbServer` in `common.ps1`). If you must run
  `adb` by hand while no server is up, run `adb start-server` first from a normal PowerShell, not through `run-hidden.ps1`.
- The Expo dev-client line "Opening livgastro://expo-development-client/?url=http://192.168.0.3:8081" in `build.log` is harmless: the app loads its bundle from
  `localhost:8081` through `adb reverse`, never from the LAN address.
- `uiautomator dump` fails with "could not get idle state" while a spinner animates; `drive.ps1` retries, so a spinner that never
  stops (a request that hangs) shows up as a dump error: run `doctor.ps1`.
- Changing `EXPO_PUBLIC_API_URL` needs Metro restarted with `--clear` (the helpers always clear).
- The seed script wipes appointments, slots and doctors every time it runs. Slot dates are the next five days from the day it runs, so
  after midnight the open slots are one day older: use `start-backend.ps1 -Reseed` for fresh dates. It also skips Sundays by the local weekday
  but prints dates in UTC, so near midnight in India the first slots can be today's UTC date and skip a day (2026-12-18, then 2026-12-20): check
  `/api/schedules` for what is open instead of assuming consecutive days.
- The first doctor in the API list is Dr. Akanksha (not Dr. Shivam), and each seeded doctor has 5 days of slots at 18:00 to 19:30.
- The Plans screen "Subscribe on web" opens the system browser at the API URL; not part of this recipe.
- Doctor logins are real accounts made by `prisma/doctor-accounts.ts` from `DOCTOR_*` variables; the greeting shows the first word of the name ("Hi, Dr.").
  The seed also creates demo accounts whose credentials its own log prints (`%TEMP%\livgastro-verify\logs\seed.log`); they exist only in the throwaway database.
- Windows long paths are off on this machine (`LongPathsEnabled=0`). If a native build fails with a path-too-long error, map a short drive
  (`subst X: <repo>`) and run from it.
