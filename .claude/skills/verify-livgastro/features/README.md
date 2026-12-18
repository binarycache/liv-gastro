# LivGastro verification map

This directory is the maintained source for verifying the user-facing behavior of the LivGastro patient app (Expo, Android) and the API
behind it. Read the index before driving the app, then use the matching feature file as the recipe. The harness is
`scripts/drive.ps1` (adb) plus `scripts/doctor.ps1`; see `../SKILL.md` for launch and cleanup.

## Baseline preconditions

- `start-backend.ps1` has printed `backend ready: 2 doctors, 2 plans`: a throwaway Postgres seeded by `prisma/seed.ts`, `sections.ts` and
  `doctor-accounts.ts`, and `next dev` on port 3000. Seeded doctors: Dr. Shivam Bajpai (`dr-shivam-bajpai`, fee 600) and Dr. Akanksha Gupta
  Bajpai (`dr-akanksha-gupta-bajpai`, fee 500), each with open slots on the next five clinic days (Sunday is closed). Two plans: Yearly Health
  Checkup and Yearly Vaccination Plan.
- `start-app.ps1` has finished: emulator `emulator-5584` booted, Metro running, `in.livgastro.app` installed.
- `doctor.ps1` prints `DOCTOR: all checks passed`. Never drive a stack that was not started by this run.
- The app starts signed out. Reset between journeys with `drive.ps1 clear-app` then `drive.ps1 launch` (the sign-in token lives in the
  app's secure store and is erased by `clear-app`).
- Test logins (random per run, never printed; type them with `drive.ps1 typesecret -Key <name>`): the doctors `doctorShivamEmail` and
  `doctorShivamPassword`, `doctorAkankshaEmail` and `doctorAkankshaPassword`; a patient `patientEmail` and `patientPassword` that does not
  exist until the Sign up journey in [sign-in-and-sign-up](./sign-in-and-sign-up.md) creates it.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Find elements by their visible text (the app sets no testIDs). Run `drive.ps1 dump` to see the exact strings before tapping.
- `wait -Text <s>` before every tap that follows a screen change; screens load from the network and the first Metro bundle is slow.
- A Pressable has no text of its own: tap the text inside it. The tab bar entries are found as ", Home", ", Doctors", ", Plans" and ", Visits" (their descriptions); the bare labels also match screen headers.
- The on-screen keyboard covers the lower half of the screen and is not in `dump`. `drive.ps1 tap` closes it before tapping anything but a field; `drive.ps1 hidekeyboard` does it on request. Do not use `key -Name BACK` for this: it also leaves the screen.
- `scroll -Dir down` reaches lower content; `clear` empties a focused field.
- Screenshots are PNG files from `drive.ps1 shot -Out <file>`; name them `<feature-id>-<step>.png`.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen: a screenshot after the action plus `drive.ps1 dump` output.
- A write (booking, account creation) needs a second view of the stored value: a `psql` row through `docker exec -i livgastro-verify-db` or an
  authenticated API read, as each feature file says.
- Record the feature id and the entry point used with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report a skipped entry point as verified through a
  different path.
- Payments (Razorpay) and video consults (LiveKit) have no keys here: their routes answer 503 and are reported as not verified.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this
order: `Sub-features`, `How to get to it (user POV)`, `Driving it with adb and drive.ps1` (starting with `Preconditions:`), and `Gotchas`.

## Features

- [Home](./home.md) covers the hero, the two specialist cards, the plans shortcut and the signed-in greeting.
- [Browse doctors](./browse-doctors.md) covers the Doctors tab list of both doctors with photo, specialty, bio and fee.
- [Book a visit](./book-visit.md) covers the doctor page, open slots, details and the booking confirmation, signed in and signed out.
- [Sign in and sign up](./sign-in-and-sign-up.md) covers the two modal screens, validation messages, the patient and doctor logins and logging out.
- [Health plans](./health-plans.md) covers the Plans tab list and its signed-out and signed-in button.
- [My visits](./my-visits.md) covers the Visits tab for a signed-out visitor, a patient with and without bookings, and a doctor.
