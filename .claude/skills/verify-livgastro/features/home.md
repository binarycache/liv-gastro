# Home

Home is the first tab. It shows the LivGastro hero with a sign-in shortcut (or the signed-in name), the first two doctors from the API as tappable cards with photo, specialty and fee, and a shortcut to the health plans.

## Sub-features

- `home-hero` shows the brand, the headline "Book an appointment with our doctors" and the line "Liver, gastro, diabetes, and physician care in Lucknow.".
- `home-doctors` lists the first two doctors from `GET /api/doctors`, each with name, specialty, fee ("₹500 / visit") and "Book appointment →".
- `home-signin` shows a Sign in button when signed out and "Signed in as <name>" when signed in.
- `home-plans` opens the Plans tab from the "View health plans" button at the bottom.

## How to get to it (user POV)

- Open the app. Home is the tab it opens on.
- Choose the Home tab in the bottom bar from any other tab.

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state, signed out (`drive.ps1 clear-app`, then `drive.ps1 launch`).

- **Open Home.** Run `drive.ps1 launch`, then `drive.ps1 wait -Text "Our specialists" -TimeoutSec 180`. `drive.ps1 dump` lists "Book an appointment with our doctors" and a "Sign in" button.
- **Doctors load from the API.** `drive.ps1 dump` contains one clickable card per doctor, for example "Dr. Akanksha Gupta Bajpai, Consulting Physician & Diabetologist, ₹500 / visit, Book appointment →" and the same for "Dr. Shivam Bajpai" (₹600).
- **Proof.** `drive.ps1 shot -Out <evidence>\home-01-loaded.png` and `Invoke-RestMethod http://localhost:3000/api/doctors`. The names and fees on screen equal `name` and `fee` in the API answer.
- **Plans shortcut.** `drive.ps1 scroll -Dir down`, `drive.ps1 tap -Text "View health plans"`, `drive.ps1 wait -Text "Yearly Health Checkup"`. The Plans tab is selected (header "Health plans").
- **Sign in shortcut.** From Home `drive.ps1 tap -Text "Sign in" -Exact -Index 0`, then `drive.ps1 wait -Text "Welcome back"`. The sign-in modal is open.
- **Tabs.** The bottom bar entries are found by their descriptions ", Home", ", Doctors", ", Plans" and ", Visits" (an icon glyph, a comma and the label): `drive.ps1 tap -Text ", Home"`.

## Gotchas

- The first launch after a fresh install waits for Metro to build the first bundle (30 to 90 s) and shows the splash screen until then. Wait on text, not on time.
- A red error line under "Our specialists" means the app could not reach `http://10.0.2.2:3000`; run `doctor.ps1` (backend or adb reverse).
- Only two doctors are shown here even if the API returns more, and the API order is not alphabetical (Dr. Akanksha first in this seed).
- Home has two nodes titled "LivGastro" (the header and the hero): assert the headline, not the brand.
