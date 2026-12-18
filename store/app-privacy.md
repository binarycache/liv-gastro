# Apple: App Privacy answers

Answers for App Store Connect, App Privacy (the privacy label). They come from the
privacy policy facts: what the app sends to the LivGastro server, and what the
server keeps. If the app changes what it collects, change this file first.

## Tracking

Does the app track users? No. There is no advertising, no data broker, and no
sharing of data with other companies' apps or websites for ads or measurement.
No tracking permission is asked.

## Data linked to the user

Every item below is linked to the user's account, is used for App Functionality
only, and is not used for tracking.

| Category | Data type | What it is |
|---|---|---|
| Contact Info | Name | The name on the account |
| Contact Info | Email Address | The sign-in email |
| Contact Info | Phone Number | Optional, given when booking |
| Health and Fitness | Health | The reason a patient writes for a visit, and the visit records the clinic keeps |
| Identifiers | User ID | The account id the server issues |

## Data not linked to the user and data not collected

None of the other categories is collected: no financial info, no location, no
sensitive info, no contacts, no browsing or search history, no purchases, no
usage data, no diagnostics, no device id.

Live video and voice in a video consultation are not listed. Apple counts data as
collected only when it is kept longer than needed to serve the request in real
time. A call is live between the patient and the doctor and is not recorded or
stored.

Payments are made on the clinic's website, not in the app, and the app never
sees card details.

## Links and statements

- Privacy Policy URL: https://liv-gastro.vercel.app/privacy
- User Privacy Choices URL (optional): https://liv-gastro.vercel.app/delete-account
- Account deletion: a patient can delete the account inside the app (Profile,
  Delete account) and on the website. The account is erased after 30 days unless
  they sign in again. The clinic keeps visit and plan records (name, email, phone
  and the reason for the visit) for 1 year after the visit date as medical
  records, then erases them. The privacy policy says the same.

## Export compliance

The app sets ITSAppUsesNonExemptEncryption to false in apps/mobile/app.json, so
App Store Connect does not ask the encryption question for each build. The app
uses only standard encryption: HTTPS to the server and the standard WebRTC
protocols (DTLS-SRTP) for video calls. It has no encryption of its own. If Apple
asks, that is the answer.

## Age rating and other forms

See store/listing.md, Content rating notes.
