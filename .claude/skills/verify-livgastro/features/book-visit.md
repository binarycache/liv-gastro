# Book a visit

The doctor page shows the doctor, their open slots for the coming days, two optional detail fields and a booking button. Signed in as a patient, the button books the chosen slot and confirms; signed out, it sends the visitor to sign in first.

## Sub-features

- `book-slots` lists only open, future slots for that doctor ("<date> · <time>", for example "2026-12-18 · 18:00"), earliest first, from `GET /api/schedules?doctorId=<id>&available=1`.
- `book-select` highlights the chosen slot (it turns teal).
- `book-signedout` shows "Sign in to book" and opens the sign-in modal instead of booking.
- `book-confirm` books with the phone and reason typed, shows the "Booked" alert ("Your appointment is confirmed.") and opens the Visits tab after "OK".
- `book-guard` asks to pick a slot first (alert "Pick a slot": "Choose an open time first.").
- `book-taken` shows the server's message (for example "This slot is already booked.") in red when the slot was taken meanwhile.

## How to get to it (user POV)

- Doctors tab, then a doctor card.
- Home, then a specialist card or its "Book appointment →" line.

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state, with a patient account that exists and the app signed in as that patient: create it with the Sign up journey in [sign-in-and-sign-up](./sign-in-and-sign-up.md).
- Open slots exist: `Invoke-RestMethod "http://localhost:3000/api/schedules?doctorId=<id>&available=1"` returns rows (take the id from `/api/doctors`).

- **Open the doctor.** `drive.ps1 tap -Text ", Doctors"`, `drive.ps1 wait -Text "Browse our team"`, `drive.ps1 tap -Text "View profile & book" -Index 0`, `drive.ps1 wait -Text "Open slots"`. The page shows name, specialty, bio, "₹500 / visit" and the slot buttons.
- **Pick a slot.** `drive.ps1 tap -Text " · " -Index 0` (the middle dot separates date from time; index 0 is the first slot's button). It turns teal (see `drive.ps1 shot`).
- **Fill details.** `drive.ps1 scroll -Dir down`, `drive.ps1 tap -Text "Phone (optional)"`, `drive.ps1 type -Text 9876543210`, `drive.ps1 hidekeyboard`, `drive.ps1 tap -Text "Reason for visit"`, `drive.ps1 type -Text "Stomach pain"`.
  Close the keyboard before the next tap: it covers everything below the middle of the screen.
- **Confirm.** `drive.ps1 tap -Text "Confirm booking" -Index 0`, then `drive.ps1 wait -Text "Your appointment is confirmed."`. The alert "Booked" with an "OK" button is on screen.
- **Continue to Visits.** `drive.ps1 tap -Text "OK" -Exact`, `drive.ps1 wait -Text "Stomach pain"`. The Visits tab shows a card with the patient's name, the reason and the status badge "Pending".
- **Side effect.** `'select status, "patientEmail", reason, "patientPhone" from "Appointment";' | docker exec -i livgastro-verify-db psql -U postgres -d livgastro -tA` returns `pending|<patient email>|Stomach pain|9876543210`, and that slot is gone from `/api/schedules?...&available=1`.
- **Signed out.** After `drive.ps1 clear-app` and `drive.ps1 launch`, open a doctor, scroll down: the button reads "Sign in to book"; `drive.ps1 tap -Text "Sign in to book" -Index 0` opens "Welcome back" and no booking is made.
- **Guard.** Signed in, tap "Confirm booking" with no slot selected: the "Pick a slot" alert appears and the database has no new row.

## Gotchas

- Only a PATIENT can book: a doctor or admin login gets "Please log in as a patient to book an appointment." from the API.
- The on-screen keyboard (a number pad for the phone field) hides the lower part of the screen and React Native swallows the first tap outside a focused field, so a "Confirm booking" tap right after typing can do nothing. `drive.ps1 tap` closes the keyboard first; if the screen did not change, run `drive.ps1 dump` and tap again.
- Slot dates come from `prisma/seed.ts`, which skips Sundays by the local weekday but prints the date in UTC. Close to midnight in India the list can start with today's UTC date and skip a day (here 2026-12-18, then 2026-12-20). Assert slots from the API, not from a calendar.
- Slots are the next five clinic days from the seed run, so after a day or two they are in the past and the page says "No open slots right now. Check back soon."; `start-backend.ps1 -Reseed` regenerates them (and wipes appointments).
- The booking has no payment step in the app; `POST /api/payments/*` answers 503 without Razorpay keys and is not part of this journey.
- `drive.ps1 type` accepts only letters, digits, space and `@ . _ - + : / , =`; a reason with other punctuation cannot be typed through adb.
