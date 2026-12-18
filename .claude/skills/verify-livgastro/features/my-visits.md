# My visits

The Visits tab shows the signed-in person's appointments as cards (patient name, reason, status). A signed-out visitor sees a sign-in prompt. A patient sees their own bookings; a doctor sees the bookings made with them; an admin sees all.

## Sub-features

- `visits-signedout` shows "Your appointments" with "Sign in to review upcoming and past visits." and a Sign in button.
- `visits-empty` shows "No appointments yet" and a "Find a doctor" button for a patient with no bookings.
- `visits-list` shows one card per appointment: the patient's name, the reason (or "Consultation" when empty) and the status badge ("Pending" for a new booking).
- `visits-refresh` reloads on tab focus and by pulling down.
- `visits-logout` signs out from the top-right "Log out".

## How to get to it (user POV)

- Choose the Visits tab (labelled "Visits"; its header reads "Appointments").
- After signing in, signing up or booking, the app opens it by itself.

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state. For the list, a booking made through [book-visit](./book-visit.md).

- **Signed out.** `drive.ps1 clear-app`, `drive.ps1 launch`, `drive.ps1 tap -Text ", Visits"`, `drive.ps1 wait -Text "Sign in to review upcoming and past visits."`.
- **Empty.** Sign up a new patient ([sign-in-and-sign-up](./sign-in-and-sign-up.md)): `drive.ps1 wait -Text "No appointments yet"`, then `drive.ps1 tap -Text "Find a doctor" -Index 0` opens the Doctors tab ("Browse our team").
- **List.** After booking, `drive.ps1 wait -Text "Stomach pain"`: a card with "Test Patient", the reason typed at booking and "Pending". Compare with
  `'select status, reason from "Appointment";' | docker exec -i livgastro-verify-db psql -U postgres -d livgastro -tA`, which returns `pending|Stomach pain`.
- **Doctor view.** Sign in as the doctor the booking was made with ([sign-in-and-sign-up](./sign-in-and-sign-up.md)): "Hi, Dr." and the same card appear. The other doctor's login shows "No appointments yet".
- **Log out.** `drive.ps1 tap -Text "Log out" -Index 0`, `drive.ps1 wait -Text "Sign in to review upcoming and past visits."`.
- **Proof.** `drive.ps1 shot -Out <evidence>\visits-01-list.png` with the matching `psql` output saved next to it.

## Gotchas

- The tab bar label is "Visits" but the screen header says "Appointments"; tap the tab as ", Visits".
- The card has no cancel or reschedule action in the app yet (the API supports them); do not look for buttons.
- A card for a doctor login shows the patient's name, not the doctor's. The greeting for a doctor is "Hi, Dr." because it uses the first word of the name.
- The seed script wipes appointments each time it runs, so a booking from an earlier run is gone after `start-backend.ps1 -Reseed`.
