# iOS project generation

Expo cannot generate `ios/` on Windows. The **iOS app source** for LivGastro is the Expo TypeScript app under `apps/mobile` (same codebase as Android).

## Build IPA options

### A. Mac
```bash
cd apps/mobile
npm install
npx expo prebuild --platform ios
cd ios && pod install && cd ..
npx expo run:ios
# or archive in Xcode: open ios/*.xcworkspace
```

### B. EAS cloud (from Windows)
```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build -p ios --profile preview
```

Bundle id: `in.livgastro.app`
