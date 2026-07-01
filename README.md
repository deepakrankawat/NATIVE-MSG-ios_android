# Lexocrates Mobile App

The mobile application for **Lexocrates Legal Services Pvt. Ltd.**, white-labeled and built on top of the **Mattermost Mobile v2** framework. 

This app is configured to connect automatically to the Lexocrates chat server at **`https://msg.lexocrates.com`** and features fully customized branding (logos, icons, and themes) using Mattermost's assets override system.

---

## Technical Specifications

- **Default Server URL:** `https://msg.lexocrates.com` (Auto-selected at startup)
- **Supported iOS Versions:** 16.0+
- **Supported Android Versions:** 7.0+
- **React Native Version:** 0.83.9 (New Architecture enabled)

---

## Architecture & White-Labeling

To keep upstream merges clean, the application utilizes the Mattermost `assets/override` merge path for custom branding:
- Custom logos, splash screens, and app icons reside in `assets/override/`.
- App configuration (like automatic server redirection) is managed through `assets/override/config.json`.
- The asset generation script (`node scripts/generate-assets.js`) merges these custom overrides into native builds.
- For a comprehensive list of all modified source files, assets, and bundle identifiers, see [LEXOCRATES_BRANDING.md](./LEXOCRATES_BRANDING.md).

---

## Development Setup

### Prerequisites

1. **Node.js:** Ensure the version matches the one specified in `.node-version`.
2. **Ruby:** Ensure the version matches `.ruby-version` (required for Bundler/CocoaPods).
3. **iOS Development:** macOS, Xcode 15+, and CocoaPods.
4. **Android Development:** Android Studio, Android SDK, and JDK 17.

### 1. Install Dependencies
Install all package dependencies without executing post-install scripts (this is useful to prevent failing native hooks before asset generation):
```bash
npm install --ignore-scripts
```

### 2. Generate Brand Assets
Merge the custom Lexocrates assets and configurations into the native iOS and Android build directories:
```bash
node scripts/generate-assets.js
```

### 3. Native Setup
- **iOS CocoaPods:**
  ```bash
  npm run pod-install
  ```
- **Ruby Gems:**
  ```bash
  npm run ios-gems
  ```

---

## Key Development Commands

| Command | Description |
| :--- | :--- |
| `npm start` | Start the Metro Bundler |
| `npm run ios` | Run the application on an iOS Simulator |
| `npm run android` | Run the application on an Android Emulator |
| `npm run tsc` | Run TypeScript type checking |
| `npm run fix` | Run ESLint and auto-fix linting issues |
| `npm run clean` | Clean build artifacts and caches |

---

## Build Instructions

### Android Release Build

To build a release APK locally on Windows or macOS:
```powershell
# 1. Install and generate assets
npm install --ignore-scripts
node scripts/generate-assets.js

# 2. Build via Gradle
cd android
.\gradlew.bat :app:assembleRelease
```

### Fastlane Builds

Builds delegate to Fastlane via pre-configured environments:
- **Android:** `cd fastlane && bundle exec fastlane --env lexocrates android build`
- **iOS:** `cd fastlane && bundle exec fastlane --env lexocrates ios build`

---

## Troubleshooting

### SSL Connection Failures
> **Error:** *"Cannot connect to the server. Please check your server URL and internet connection."*
- This usually indicates an issue with the SSL certificate configuration on the server.
- Self-signed certificates are not supported. Use a trusted certificate authority like [Let's Encrypt](https://letsencrypt.org/).
- Ensure the server proxy (e.g., NGINX) serves the full certificate chain (including intermediate certificates).

### Persistent "Connecting..." Status
- If the app shows a grey "Connecting..." bar that doesn't disappear, verify that the reverse proxy (NGINX/Apache) is correctly configured to support **WebSockets** for the APIv4 endpoints.
