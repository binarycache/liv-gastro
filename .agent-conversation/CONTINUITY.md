# Continuity

Host-neutral project conversation state. Update this file whenever meaningful work lands.

## Now
- Production live with Google login at https://liv-gastro.vercel.app/login

## Goal
- Web booking + subscriptions for LivGastro; admin+doctor schedules; Razorpay; mobile later

## Done
- Impeccable installed project-only; PRODUCT.md + DESIGN.md
- Decisions: admin+doctor logins; Razorpay; keep subscriptions
- Schema roles DOCTOR + payment fields; seed 2 real doctors; availability UI; Razorpay APIs
- NEXTAUTH_URL + SECRET + DATABASE_URL on Vercel Production
- Live deploy; email login verified (admin session OK)
- GoogleProvider wired (button appears when GOOGLE_CLIENT_* set); /after-login role redirect

## Evidence
- https://liv-gastro.vercel.app/login
- Demo: admin@livgastro.com / admin123; patient@livgastro.com / patient123; doctors shivam/akanksha @livgastro.com / doctor123
- Google redirect URI: https://liv-gastro.vercel.app/api/auth/callback/google

## Blockers
- Razorpay keys for live pay
- Agent harness unbound (optional)

## Next
- Wire patient checkout UI to Razorpay

## Active host
- cursor

## Last update
- 2026-09-28
- Google OAuth live on production (keys in Vercel; client_secret*.json gitignored)
