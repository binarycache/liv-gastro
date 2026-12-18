# Health plans

The Plans tab lists the yearly plans from `GET /api/plans` with name, description, price per year and up to four features. The button asks a signed-out visitor to sign in, and sends a signed-in one to the website's subscriptions page (payment happens on the web).

## Sub-features

- `plans-list` shows each plan with its price ("₹2,499 /year") and feature bullets.
- `plans-signedout` shows "Sign in to subscribe" and opens the sign-in modal.
- `plans-signedin` shows "Subscribe on web" and opens the system browser at the API URL's `/subscriptions`.

## How to get to it (user POV)

- Choose the Plans tab.
- Home, then "View health plans".

## Driving it with adb and drive.ps1

Preconditions:

- Baseline state.

- **Open the tab.** `drive.ps1 tap -Text ", Plans"`, `drive.ps1 wait -Text "Yearly Health Checkup"`. The header reads "Health plans" and the lead line "Preventive checkups and vaccination coverage for the year ahead." is shown.
- **Both plans and prices.** `drive.ps1 dump` shows "Yearly Vaccination Plan" with "₹2,499 /year" first and, after `drive.ps1 scroll -Dir down`, "Yearly Health Checkup" with "₹4,999 /year". The numbers equal `price` in `Invoke-RestMethod http://localhost:3000/api/plans`; each plan lists four bullets such as "• Seasonal flu vaccination".
- **Signed-out button.** `drive.ps1 tap -Text "Sign in to subscribe" -Index 0`, `drive.ps1 wait -Text "Welcome back"`.
- **Proof.** `drive.ps1 shot -Out <evidence>\plans-01-list.png`.

## Gotchas

- "Subscribe on web" leaves the app for the system browser at `http://10.0.2.2:3000/subscriptions`, which needs a web session; payment needs Razorpay keys that are not set. Report it as not verified.
- Only the first four features of each plan are shown, and the API's plan order is not the order in the seed file (Vaccination first here).
