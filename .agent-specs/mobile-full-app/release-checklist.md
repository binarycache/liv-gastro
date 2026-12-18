# Release checklist (task join, done with the owner)

1. Owner approves the push and merge.
2. Live Neon database change, run by the owner or with the owner watching: prisma db push from apps/web, after reading the list of changes it prints (new tables Department and DoctorDepartment; Appointment.mode, departmentId, consentAt; unique rule on Appointment.slotId removed; Doctor.registrationNumber; ScheduleSlot.closed; User.tokenVersion).
3. npm run db:sections.
4. npm run db:doctors with the doctor login variables set in that shell only.
5. Check the LiveKit settings on Vercel (already set for Production).
6. Deploy the backend to Vercel. Only after steps 2 to 4: the new code reads columns that do not exist before them.
7. Open the website: home, a doctor page, booking, admin appointments.
8. Build and share the Android app.
9. Full test suite in the background from the main checkout.
