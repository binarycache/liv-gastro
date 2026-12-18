# Review notes and the reviewer login

For Apple App Review (App Review Information, Notes) and Google Play (App access).
No login, password or key is written in this file or anywhere in the repository.

## The reviewer login

The reviewer signs in as an ordinary patient. The account has no one-time code and
no second step. Create it once, before the first submission, from apps/web:

1. In one shell, set the two variables for that command only, with an email that
   belongs to nobody else and a password of at least 8 characters:
   REVIEW_PATIENT_EMAIL and REVIEW_PATIENT_PASSWORD. Do not put them in a file.
2. With DATABASE_URL pointing at the live database in the same shell, run
   npm run db:review. It creates the patient "App Reviewer", or sets the password
   again if the login exists. It never deletes, never prints the password, and
   stops if the email belongs to a doctor or an admin.
3. Type the same email and password into the store consoles only: Apple, App
   Review Information, Sign-in required; Google Play, App content, App access
   (all or some functionality is restricted, add the instructions below).
4. Close the shell. Run the command again to reset the password or to bring the
   login back after a reviewer tried Delete account.

The reviewer's bookings take real open times of the clinic's doctors. After each
review, cancel the reviewer's test visits (the reviewer account can cancel them
in the app, or the clinic can in the admin pages) so the times are free again.

## Text for the reviewers

Paste this into the Apple Notes field and into the Google Play access
instructions (2534 characters).

```
LivGastro is the patient app of the LivGastro clinic in Lucknow, India. It is published by MythyaVerse for the clinic, with a signed authorisation letter from the clinic (attached).

SIGN IN
Use the reviewer login in the sign-in fields. It is a normal patient account. There is no one-time code and no second step.

HOW TO TRY THE APP
1. Open the app. On Home tap Sign in, then enter the email and password.
2. Book a clinic visit: on Home open a section (Diabetes, Gastro and Liver, or General Physician), then tap Book clinic visit under a doctor. Pick a time and tap Confirm booking. The visit shows in the Appointments tab. The clinic may still have to confirm it, so the app can say Request sent.
3. Book a video visit: the same steps, with Book online consultation. Tick the consent box, then Confirm booking.
4. Join a video visit: in the Appointments tab, tap Join consultation on the visit.
5. Delete the account: open Profile, then Delete account (the last row). Enter the password and tap Delete my account. Visits are cancelled and the person is signed out. The account is erased after 30 days, and signing in again before then keeps it. If you try this, sign in again to keep the login for the next reviewer.

WHY A VIDEO CALL NEEDS A BOOKED VISIT
A video consultation is a private call between one patient and one doctor for a booked visit. The Join button switches on 15 minutes before the visit starts and the room closes one hour after the start, so nobody can enter a room that is not theirs. A reviewer who books a visit now will see Join switch on only at that time. A recorded demo of a full call with the clinic's doctor is attached.

PAYMENTS
The app has no in-app purchases, no paywall and no ads. Consultations are real-world, one-to-one medical services between a patient and a registered doctor, provided by the clinic and paid to the clinic outside the store (App Store guideline 3.1.3(d)). The clinic's yearly health plans (checkups and vaccinations) are used at the clinic and bought on its website (guideline 3.1.3(e)).

HEALTHCARE
The doctors are registered medical practitioners of the clinic, and their medical council registration numbers are shown in video consultations. The app shows a reminder to call 112 in an emergency and to talk to a doctor before medical decisions. The privacy policy is at https://liv-gastro.vercel.app/privacy and is linked in the app. We use no tracking and no third-party advertising.

PERMISSIONS
Camera and microphone are used only when joining a video consultation.
```

## Owner steps for the attachments

- Record a short screen video of a full video consultation: book a visit with a
  clinic doctor, join when it opens, and show both sides. Attach it in App Store
  Connect (App Review Information, Attachment). For Google Play, put it at a link
  anyone with the link can open, and add the link to the access instructions.
- Attach the clinic's signed authorisation letter for MythyaVerse to publish the
  app (Apple guideline 5.1.1(ix): healthcare apps should come from the entity
  that provides the service).
- Fill in the Apple review contact (name, phone, email) yourself.
