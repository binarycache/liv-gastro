# Product

<!-- impeccable:product-schema 1 -->

## Platform

web + native (Expo React Native monorepo)

## Mobile (v1 patient app)

- Stack: **Expo SDK 57 / React Native** (skill default for cross-platform)
- Package / bundle: `in.livgastro.app`
- Lives in `apps/mobile`; web API in `apps/web`
- Auth: Bearer token via `POST /api/auth/mobile` (cookie sessions stay on web)
- Payments: Razorpay remains on web checkout for v1 (open in browser from plans)
- Android APK: `apps/mobile/dist/LivGastro-debug.apk`
- iOS: generate/build on macOS or EAS (`apps/mobile/IOS.md`)


## Users

- **Patients** in Lucknow / PAN-India who need GI, liver, diabetes, or physician care; job is to register/login, see real open slots, book an appointment, and pay online.
- **Clinic admin** who manages both doctors, schedules, appointments, and subscriptions.
- **Doctors** (Dr. Shivam Bajpai, Dr. Akanksha Gupta Bajpai) who log in to set/edit only their own free times; those slots must appear on the patient booking UI.

Later phase (out of v1 web): native mobile app consumers of the same booking/payment APIs.

## Product Purpose

LivGastro Diabetes Care appointment booking (and retained subscription plans) for the clinic’s two specialists. Success means admin/doctors publish availability, patients book against live open slots, and payment completes via Razorpay before the visit is treated as paid/confirmed.

## Positioning

Clinic-specific system for LivGastro Diabetes Care (not a generic multi-clinic marketplace): two named specialists, clinic hours/disease lists from the real practice, branding from livgastrodiabetescare.in, Razorpay checkout for India.

## Operating Context

- Clinic address: 5/322, Jankipuram Extension, Lucknow-226031.
- Hours: Mon–Sat (clinic header 08:30–21:00; doctor-specific OPD windows from site context).
- Online consult fees on current marketing site: ₹500 (Akanksha) / ₹600 (Shivam); app fees should stay editable per doctor and charged via Razorpay in INR.
- Existing Next.js + Prisma + NextAuth scaffold already has `/admin`, schedules, appointments, subscriptions.
- Evidence docs: `docs/context.md`, `docs/design.md`, `docs/brand/`.

## Capabilities and Constraints

**Confirmed for web v1**
- Admin + doctor logins (role model: `ADMIN` | `DOCTOR` | `PATIENT`).
- Admin can manage both doctors’ slots; each doctor manages only their linked doctor profile’s slots.
- Patient login/register, book available slots, pay with **Razorpay** gateway.
- Keep **subscriptions** alongside booking.
- Public booking UI must reflect only open (unbooked) slots created by admin/doctors.
- Brand identity follows LivGastro navy/teal/logo commitments in `docs/design.md` / `docs/brand/`.

**Deferred**
- Native mobile app (same APIs later).
- UPI-QR-only checkout as primary (Razorpay may still surface UPI inside checkout).

**Open / needs secrets later**
- Razorpay Key ID, Key Secret, Webhook Secret (env only; never commit).
- Production DATABASE_URL / NEXTAUTH_SECRET.

**Terminology**
- Slot = bookable date+time for one doctor.
- Online vs offline consultation mode may be added; not required to block schedule MVP.

## Brand Commitments

- Name: **LivGastro Diabetes Care**.
- Logo: `docs/brand/LIVGASTRO Logo.png` (and `.webp`).
- Binding palette direction from clinic site: navy `#002C5D`, teal `#39CABB`, nav blue `#3978BE`; logo red reserved for the mark.
- Do not invent clinical claims beyond `docs/context.md`.

## Evidence on Hand

- Scraped clinic site content and design: `docs/context.md`, `docs/design.md`, `docs/brand/`, `docs/_scrape/`.
- Two doctors with qualifications, fees, and slot patterns documented in context.
- Testimonials on the marketing site exist; do not fabricate new ones.

## Product Principles

1. Availability is the source of truth: only slots staff publish can be booked.
2. Roles stay strict: patients book/pay; doctors edit self; admin can do both.
3. Payment confirmation is Razorpay-verified (signature + webhook path), not “trust the client”.
4. Keep clinic identity visible; generic SaaS look is a failure mode.
5. Ship web booking first; mobile reuses the same product truth and APIs.

## Accessibility & Inclusion

Support clear form labels, keyboard access, and readable contrast for older patients booking for themselves or family. Hindi disease labels from the clinic site may appear later; English UI first is acceptable for v1.
