# Advisories for the verify row and the task join

- s2.c4 call: turning the camera back on after Camera off fails on the emulator (OverconstrainedError, default device); toggleCamera has no catch and the background restore swallows it, so the patient loses video with no message. Check on a real phone; fix in the verify row.
- s2.c4 V2 (should-fix, iOS): a refused camera or mic shows "Check your internet" instead of the settings screen; a publish failure after connect ends the call.
- s2.c4 nit: a connected call that drops for good returns to Appointments with no message.
- s2.c3: not proved: the 409 slot-taken message and sign-in return for an existing account.
- s1: SEC2 password change does not revoke tokens; SEC3 doctor-accounts can relink another doctor's login; SEC8 verify returns 409 for an already-confirmed visit; s1.c5 LiveKit passes renew past the window; Razorpay compare and ownership (already-there).
- Recipe: Metro sometimes hangs on first start during a Gradle build; restart with start-app.ps1 -SkipBuild.
