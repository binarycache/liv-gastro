# Sign in and sign up

Two modal screens let a person create a patient account (name, email, optional phone, password of at least 6 characters) or sign in. Both end on the Visits tab, which then shows "Hi, <first name>" and a Log out link. Doctors and the admin use the same sign-in; the app is built for patients but does not block them.

## Sub-features

- `auth-signin` signs in with email and password through `POST /api/auth/mobile` and keeps the token in the device's secure store across app restarts.
- `auth-signup` registers a patient through `POST /api/auth/register` and signs them in.
- `auth-errors` shows the server's message in red: "Invalid email or password.", "An account with this email already exists.", "Password must be at least 6 characters.".
- `auth-logout` clears the stored token and returns the Visits tab to its signed-out view.
- `auth-persist` keeps the person signed in after the app is closed and reopened.

## How to get to it (user POV)

- Home: the "Sign in" button in the hero.
- Visits tab: "Sign in" when signed out.
- Plans tab: "Sign in to subscribe". Doctor page: "Sign in to book".
- From the sign-in screen: "New patient? Create an account" opens sign up; from sign up: "Already have an account? Sign in" goes back.

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state, signed out (`drive.ps1 clear-app`, `drive.ps1 launch`, `drive.ps1 wait -Text "Our specialists" -TimeoutSec 180`).

- **Open sign in.** `drive.ps1 tap -Text "Sign in" -Exact -Index 0`, `drive.ps1 wait -Text "Welcome back"`. The modal title is "Sign in", then two fields (hints "Email" and "Password") and a "Sign in" button.
- **Wrong password.** `drive.ps1 tap -Text "Email" -Exact`, `drive.ps1 typesecret -Key doctorShivamEmail`, `drive.ps1 tap -Text "Password" -Exact`, `drive.ps1 type -Text wrongpass1`, `drive.ps1 tap -Text "Sign in" -Exact -Index 1`
  (index 0 is the modal title, index 1 the button). `drive.ps1 wait -Text "Invalid email or password."`.
- **Sign up a patient.** `drive.ps1 tap -Text "New patient? Create an account" -Index 0`, `drive.ps1 wait -Text "Create your account"`, then `drive.ps1 tap -Text "Full name"` and `drive.ps1 type -Text "Test Patient"`; `drive.ps1 tap -Text "Email" -Exact` and `drive.ps1 typesecret -Key patientEmail`;
  `drive.ps1 tap -Text "Password (min 6)"` and `drive.ps1 typesecret -Key patientPassword`; `drive.ps1 tap -Text "Create account" -Index 0`. If the screen does not change, the first tap only closed the keyboard: tap again. `drive.ps1 wait -Text "Hi, Test"`: the Visits tab is open and signed in.
- **Side effect.** `'select email, role, name from "User" where email = ''verify-patient@example.test'';' | docker exec -i livgastro-verify-db psql -U postgres -d livgastro -tA` returns `verify-patient@example.test|PATIENT|Test Patient`.
- **Persistence.** `drive.ps1 launch` (force-stops and reopens), `drive.ps1 tap -Text ", Visits"`: "Hi, Test" is still shown without signing in again.
- **Log out.** `drive.ps1 tap -Text "Log out" -Index 0`: the tab shows "Your appointments" and "Sign in to review upcoming and past visits.".
- **Doctor sign in.** Sign in with `doctorAkankshaEmail` and `doctorAkankshaPassword` (both through `typesecret`): "Hi, Dr." appears (the first word of the doctor's name) and the list shows the bookings made with that doctor.
- **Duplicate email.** Sign up again with the same `patientEmail`: the red text "An account with this email already exists." appears and no second row is created.

## Gotchas

- Signing in or up ends on the Visits tab, not on the screen the person came from (the booking screen does not resume).
- The sign-in title and the button are both "Sign in": use `-Index 1` for the button on the sign-in modal.
- Type into a field only after tapping its hint text. The keyboard stays open on the sign-in screen (it is not scrollable, so a tap on plain text does not close it); the Password field, the "Sign in" button and the link sit above the keyboard, so tap them directly. If text lands in the wrong field, run `drive.ps1 clear -Index 90` in the focused field and retype.
- On the sign-up screen (a ScrollView) the first tap outside a focused field only closes the keyboard; `drive.ps1 tap` closes it for you, and a button tap that seems to do nothing should be repeated.
- The seed's demo accounts (`admin@livgastro.com`, `patient@livgastro.com`) exist, and the seed script prints their credentials in `logs\seed.log`; the doctors' seed emails are replaced by the per-run doctor accounts. Prefer the per-run accounts above.
- A password under 6 characters is rejected by the API with its message; the client does not check it first.
- Google sign-in is web only and is hidden here (no Google keys).
