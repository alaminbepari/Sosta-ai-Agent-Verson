# Zelora AI — Android TWA (Trusted Web Activity) Build Guide

Zelora AI is configured for **Android Trusted Web Activity (TWA)** with:
- Fullscreen standalone launch (no Chrome URL bar once Digital Asset Links are verified)
- **60–120Hz native Chromium refresh-rate rendering** with GPU-composited animations & smooth scroll
- Android home-screen app shortcuts (`New Chat`, `Image Studio`, `Video Studio`)
- Android system **Share Target** (share text or links from any app directly into Zelora AI)
- Dynamic Digital Asset Links endpoint at `/.well-known/assetlinks.json`

---

## Option A — Fastest: Generate Signed APK & Play Store AAB with PWABuilder (2 Minutes, No Local SDK)

1. Deploy/publish Zelora AI (so your public HTTPS URL is live, e.g. `https://ais-pre-t575da56shuhcmfcuefqxe-545545929795.asia-east1.run.app` or your custom domain).
2. Open [https://www.pwabuilder.com](https://www.pwabuilder.com) and enter your live Zelora AI HTTPS URL.
3. Click **Package for Stores** → **Android (Google Play)** → **Generate Package**.
4. Confirm:
   - **Package ID:** `com.zelora.ai`
   - **App Name:** `Zelora AI`
   - **Display Mode:** `Standalone`
   - **Signing Key:** New (save the `.keystore` file and passwords safely!).
5. Download the ZIP — it contains:
   - `app-release-signed.apk` (install directly on Android phones)
   - `app-release-bundle.aab` (upload to Google Play Console)
   - `assetlinks.json` (contains your SHA-256 fingerprint)

---

## Option B — CLI Build with Google Bubblewrap (Local Machine)

```bash
npm install -g @bubblewrap/cli
cd android-twa
bubblewrap update
bubblewrap build
```

This outputs `app-release-signed.apk` and `app-release-bundle.aab` in `android-twa/`.

---

## Final Step: Remove the Chrome URL Bar (Digital Asset Links Verification)

1. Copy your **SHA-256 certificate fingerprint** from PWABuilder's `assetlinks.json` (or from **Google Play Console → Setup → App signing → App signing key certificate**).
2. Add it to your Zelora AI server environment variables / Secrets:
   ```env
   ANDROID_TWA_PACKAGE_NAME=com.zelora.ai
   ANDROID_TWA_SHA256_FINGERPRINTS=AA:BB:CC:...:FF
   ```
   *(You can put multiple comma-separated fingerprints — e.g. both your upload key for direct APK testing and your Google Play App Signing key for Play Store installs.)*
3. Verify your live endpoint returns your package name and fingerprint:
   `https://<your-domain>/.well-known/assetlinks.json`
4. Launch the Android app — Zelora AI opens **100% fullscreen like a native Android app at 60–120Hz**.
