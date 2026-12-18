# Browse doctors

The Doctors tab lists every doctor the API returns as a card with photo (or initials), name, specialty, a short bio, years of experience, the fee per visit and "View profile & book →". Choosing a card opens that doctor's booking page.

## Sub-features

- `browse-list` shows one card per doctor from `GET /api/doctors`, in the API's order.
- `browse-photo` shows the bundled photo for the two seeded doctors (matched by slug, or by "shivam" or "akanksha" in the name) and coloured initials otherwise.
- `browse-open` opens the booking page from the card.

## How to get to it (user POV)

- Choose the Doctors tab in the bottom bar.
- From Home, choose a doctor card (see [home](./home.md)); that opens the same booking page without the list.
- From Visits with no bookings, choose "Find a doctor".

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state; the app is open on any tab.

- **Open the list.** `drive.ps1 tap -Text ", Doctors"`, then `drive.ps1 wait -Text "Browse our team"`. The header reads "Doctors".
- **Both doctors are listed.** `drive.ps1 dump` contains "Dr. Akanksha Gupta Bajpai", "Consulting Physician & Diabetologist", "9 yrs · ₹500 / visit", "Dr. Shivam Bajpai", "Hepatologist & Interventional Gastroenterologist" and two "View profile & book →" lines.
  Compare with `Invoke-RestMethod http://localhost:3000/api/doctors`: `experienceYears` (9 and 6), `fee` (500 and 600), `name` and `specialty` equal what is on screen.
- **Open a doctor.** `drive.ps1 tap -Text "View profile & book" -Index 0` (index 0 is the card's clickable view, index 1 its text; either opens the page), then `drive.ps1 wait -Text "Open slots"`. The header reads "Book visit" and a "Navigate up" button is on the left.
- **Go back.** `drive.ps1 tap -Text "Navigate up"` returns to the list.
- **Proof.** `drive.ps1 shot -Out <evidence>\browse-01-list.png` next to the dump text above.

## Gotchas

- The list order is the API's, not alphabetical (Dr. Akanksha first in this seed); assert both names, not positions.
- Both seeded doctors have bundled photos, so the initials fallback is only reachable with a third doctor added to the database.
- `tap -Text "Doctors" -Exact` matches the screen header as well as the tab label; use ", Doctors" for the tab.
- A spinner that never ends or a red error line means the API is unreachable from the emulator; run `doctor.ps1`.
