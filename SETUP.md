# Mobile setup (LivGastro)

Host notes from last scan: **Windows 11**, Android gate green (Node, JDK 17, adb, Android SDK). Local **iOS builds need macOS or EAS cloud**.

## Monorepo layout

```
apps/web      Next.js + Prisma API (Vercel)
apps/mobile  Expo (React Native) patient app
packages/shared  Shared DTO helpers
```

## Web

```bash
npm install
npm run dev          # apps/web
npm run build        # apps/web
```

Env lives in `apps/web/.env` (copied from repo root `.env`).

## Mobile

```bash
cd apps/mobile
npm install
cp .env.example .env   # EXPO_PUBLIC_API_URL
npx expo start
```

### Android APK (this machine)

**Standalone (no Metro required):**
```bash
cd apps/mobile
npm run apk
# output: dist/LivGastro-standalone.apk
adb install -r dist/LivGastro-standalone.apk
```

The earlier debug APK failed with "Unable to load script" because it expected Metro. The standalone build embeds `index.android.bundle`.

**Dev with Metro (optional):**
```bash
cd apps/mobile
npx expo start
# then in another terminal, with USB device:
adb reverse tcp:8081 tcp:8081
```

### iOS

Local compile is not available on Windows. Options:

1. Open the generated `apps/mobile/ios` project on a Mac (after `npm run prebuild:ios` + `pod install`)
2. Cloud: `npx eas-cli build -p ios --profile preview` (needs Expo account + Apple Developer)

Identifiers:

- Android package / iOS bundle: `in.livgastro.app`
- Scheme: `livgastro`
- Display name: LivGastro

## API used by the app

Base URL: `EXPO_PUBLIC_API_URL` (default `https://liv-gastro.vercel.app`)

- `GET /api/doctors`, `GET /api/doctors/:id`
- `GET /api/schedules?doctorId=&available=1`
- `GET /api/plans`
- `POST /api/auth/mobile` → `{ token, user }`
- `GET|POST /api/appointments` with `Authorization: Bearer <token>`
- `GET /api/mobile/version` minimum supported version gate
