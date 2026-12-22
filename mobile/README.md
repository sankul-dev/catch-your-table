# Catch Your Table mobile app

The Android and iPhone app for Catch Your Table, built with Expo and Expo Router. It uses the same API as the website (`https://catch-your-table.vercel.app/api`), so accounts, venues, bookings, games and coaches are shared.

## What it does

- **Venues:** search by name or area, filter by city and sport, see photos, details and directions.
- **Places to play:** real venues that aren't bookable here yet, with call and directions.
- **Offline:** venues and places ship with the app and are saved on the phone, so browsing works without internet. They refresh when it's back.
- **Booking:** pick a date and one or more free slots, hold them for 10 minutes, pay and get a QR booking code.
- **My bookings:** upcoming and past bookings, booking code and QR, directions, call the venue, cancel with the refund shown first.
- **Games:** browse open games, join or leave.
- **Coaches:** browse coaches, send a coaching request, see replies.
- **Account:** sign in with email or Google, create an account, reset a password, edit name and mobile number, sign out.

Venue owners and admins manage everything on the website.

## Run it on your phone

1. Install **Expo Go** from the Play Store or App Store.
2. On your computer, in this folder:
   ```bash
   npm install
   npx expo start
   ```
3. Scan the QR code with Expo Go (Android) or the Camera app (iPhone).

To point the app at a different server, set `EXPO_PUBLIC_API_URL`, for example `EXPO_PUBLIC_API_URL=http://192.168.1.10:5173 npx expo start` while running the website locally.

## Build an installable app

**Android APK (automatic):** every change to `mobile/` on `main` is built by GitHub Actions (`.github/workflows/android-apk.yml`) and published as the [latest app release](../../releases/tag/app-latest). Open that page on an Android phone, download `catch-your-table.apk` and install it. Each build gets its own version number. When a new one is published, the previous one is kept as a draft release, which only people with write access to the repository can see. Pull requests get the APK as a build artifact.

**With Expo (EAS):** builds run on Expo's servers and need a free Expo account.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android   # an APK you can install directly
npx eas-cli@latest build --profile production --platform all    # for the Play Store and App Store
```

Publishing needs a Google Play developer account (one-time fee) and an Apple Developer account (yearly fee).

## Google sign-in

The Android app shows **Continue with Google** when the server has `GOOGLE_CLIENT_ID` set. It uses a small native module in `modules/google-sign-in`, so it appears in the installed app but not in Expo Go or on iPhone yet.

Google only accepts apps it knows. The Google Cloud project that owns `GOOGLE_CLIENT_ID` needs a second OAuth client of type **Android** with:

- **Package name:** `in.catchyourtable.app`
- **SHA-1 fingerprint:** the certificate that signs the APK. The GitHub Actions build uses the standard debug certificate, `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. A build signed another way, such as one from EAS or the Play Store, needs its own Android client.

The Android client ID isn't used in the code. If it's missing, Google's window closes straight away and nothing happens.

## Checks

```bash
npm run typecheck
npm run lint
```
