# State machines touched by account deletion (store-submission)

Scoped inventory for the account-deletion work. 4 machines. Ranked by user harm.

### 1. Signed-in session (web cookie and mobile token)
Lives in:     apps/web/src/lib/mobile-auth.ts getRequestUser (both paths); apps/web/src/lib/auth.ts jwt/session callbacks
Writers:      auth/mobile/route.ts:44 (mobile token with tokenVersion); auth/password/route.ts:72 + store.ts:405 (tokenVersion + 1); NextAuth jwt callback (web cookie, no tokenVersion)
Readers:      every API route through getRequestUser
States:       signed in (valid), signed in but stale (password changed / account deleted or pending deletion), signed out
Events:       sign in: out -> valid; password change: valid -> stale for every older token; delete request: valid -> stale; purge: row gone
Impossible:   a stale web cookie still acting; a cookie for a user row that no longer exists acting
Shape:        mobile: HMAC token with tv claim; web: NextAuth JWT cookie with id, role, doctorId (no version, no DB check)
Seen by:      patients, doctors, admin; every API route
Reachable now: yes. The web path trusts the cookie and never reads the row (mobile-auth.ts getRequestUser, session branch): after a password change on the phone, an older web session keeps working. Once deletion exists, a pending or erased account would keep booking from the web.
Harm:         a person who changed their password or deleted their account is still signed in on another device.
Decision:     bug row s1.c1, starts red. The web cookie carries tokenVersion; getRequestUser reads the row on the session path too and refuses a missing row, a version mismatch, or an account pending deletion. One function decides "who is this request" for both paths. Raises UX (sign-out means sign-out), DX (one place), AX (refusal names the reason in logs).

### 2. Account lifecycle (new)
Lives in:     User.deletionRequestedAt, User.deletionDueAt (new, nullable)
Writers:      POST /api/account/delete (request); sign-in on web or mobile while pending (keep account); daily purge job (erase)
Readers:      getRequestUser (pending = signed out), sign-in routes, register (email taken by a pending account), purge job
States:       active; pending deletion (requested at, due at = +30 days); erased (row gone)
Events:       request: active -> pending (patient only, password re-check when the account has one); sign in with correct credentials: pending -> active; purge when due: pending -> erased; request while pending: no change (same due date); purge before due: refused
Impossible:   pending with only one of the two dates; a doctor or admin pending; pending with future visits still booked; erased with visits still linked to the user id
Shape:        two nullable timestamps; wire: GET /api/me returns deletionDueAt when pending
Seen by:      patient (app, website), purge job, admin list
Reachable now: no (does not exist yet). Guards to build: both dates written in one update; role check before the write; future-visit sweep inside the same transaction as the request; purge re-checks due date and role per row.
Harm:         an account the patient asked to delete is not deleted, or one they kept is erased.
Decision:     option 2. One module (lib/account-deletion.ts) with the states and one transition function used by the request route, the sign-in routes and the purge job; tested in process with an injected clock.

### 3. Visit (Appointment.status and paymentStatus, with ScheduleSlot.booked)
Lives in:     Appointment.status (pending | confirmed | cancelled), Appointment.paymentStatus, ScheduleSlot.booked
Writers:      store.ts:222-292 (book, cancel, reschedule free and take the slot); payments routes
Readers:      booking, doctor Today, patient Appointments, video token
States:       booked upcoming, done/past, cancelled
Events added by this task: delete request cancels every upcoming visit of the patient through the existing cancel path (store.ts:242-252), which frees the slot; purge detaches past visits (patientUserId null, retainUntil = visit date + 1 year); retention purge erases detached rows whose retainUntil passed
Impossible:   an upcoming visit of a pending account still booked; a guest booking (patientUserId null, never linked) erased by the retention purge; a slot left booked by a cancelled visit
Shape:        new nullable Appointment.retainUntil, set only by the detach step
Reachable now: no. Guard: retention purge selects retainUntil <= now only (never patientUserId null alone); deletion uses the existing cancel function, not a second copy.
Harm:         a patient's free slot stays blocked, or the clinic loses records of visits made without an account.
Decision:     option 1 plus the guards above; the existing cancel path stays the only writer that frees a slot. Paid upcoming visits are cancelled and keep paymentStatus paid, so the clinic can refund by hand (payments are off today).

### 4. Plan request (Subscription.status and paymentStatus)
Lives in:     Subscription.status (active | expired | cancelled), paymentStatus
Writers:      store.ts:375 (request), payments webhook route.ts:58 (activate pending only)
Events added: delete request cancels pending (unpaid) plan requests; purge detaches the rest with retainUntil = end date + 1 year
Impossible:   a webhook activating a plan of a pending or erased account
Reachable now: no. Guard: the webhook already activates pending rows only; a cancelled request stays cancelled.
Harm:         a deleted patient is charged or shown as an active member.
Decision:     option 1, with the same retainUntil rule as visits.
