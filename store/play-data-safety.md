# Google Play: Data safety answers

Answers for Play Console, App content, Data safety. They come from the privacy
policy facts: what the app sends to the LivGastro server, and what the server
keeps. If the app changes what it collects, change this file first.

## Overview questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes. The app talks to the server only over HTTPS, and video calls use WebRTC encryption (DTLS-SRTP). |
| Do you provide a way for users to request that their data is deleted? | Yes |
| Delete account URL | https://liv-gastro.vercel.app/delete-account |
| Can users delete part of their data without deleting the account? | No. They delete the whole account. |
| Does the app follow the Families policy? | No. The app is for people aged 18 and over (a parent or guardian can book for a child). |
| Independent security review | No. Leave it unticked. |

How deletion works, for the deletion text in the console: the patient deletes the
account in the app (Profile, Delete account) or on the website. They are signed
out everywhere and upcoming visits are cancelled. The account is erased after 30
days unless they sign in again before then. The clinic keeps the visit and plan
records (name, email, phone and the reason for the visit) for 1 year after the
visit date as medical records, then erases them.

## Data types

Every type below is: collected, not shared, and not used for ads, analytics or
marketing. Anything not listed is not collected.

| Category | Data type | Collected | Optional or required | Why it is collected |
|---|---|---|---|---|
| Personal info | Name | Yes | Required | App functionality, Account management |
| Personal info | Email address | Yes | Required | App functionality, Account management |
| Personal info | Phone number | Yes | Optional | App functionality |
| Personal info | User IDs | Yes | Required | App functionality, Account management |
| Health and fitness | Health info (the reason a patient writes for a visit, and the visit records) | Yes | Optional | App functionality |
| Audio | Voice or sound recordings (live voice in a video consultation) | Yes, processed ephemerally | Optional | App functionality |
| Photos and videos | Videos (live camera picture in a video consultation) | Yes, processed ephemerally | Optional | App functionality |

Notes for the console:

- Phone number is optional: a patient can book without one.
- Health info is optional: the reason for a visit can be left empty.
- Audio and video: a video consultation is a live call between the patient and
  their doctor. It is not recorded or stored. It runs through LiveKit, the
  video provider, which only carries it. Mark both as processed ephemerally. If
  the console tells you live calls that are not stored are not "collected",
  leave these two rows out; declaring them is the safe side.
- Password: it is stored only as a hash. It is not a separate data type in the form.

## Data not collected

Location, contacts, messages, files and documents, calendar, web browsing,
search history, app activity, app interactions, installed apps, crash logs,
diagnostics, device or other IDs (no advertising ID, no analytics or crash tool),
financial info (no card, bank or payment details are collected by the app).

Payments happen on the clinic's website, not in the app, and are handled by the
payment provider (Razorpay) when they are switched on. The app never sees card
details. The server keeps only whether a visit or plan is paid.

## Sharing

Data shared with third parties: none.

These services process data for LivGastro, on its instructions and for no purpose
of their own, so Google does not count them as sharing:

| Service | What it does |
|---|---|
| Vercel | Hosts the website and the server the app talks to |
| Neon | Holds the database |
| LiveKit | Carries the live video call |
| Razorpay | Takes payments on the website, when switched on |

## Other Play Console items

- Privacy policy URL: https://liv-gastro.vercel.app/privacy
- App access: reviewer login, see store/review-notes.md.
- Ads: the app has no ads.
- Financial features declaration: the app has none.
- The app uses the camera and microphone only when the patient joins a video call.
