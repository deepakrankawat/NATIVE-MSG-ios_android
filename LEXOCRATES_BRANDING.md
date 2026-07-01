# Lexocrates Branding Changes

## Summary

The app is white-labeled as **Lexocrates** for **Lexocrates Legal Services Pvt. Ltd.** using Mattermost's `assets/override` merge path wherever possible. Native target names and Mattermost library imports are intentionally preserved where changing them would destabilize Xcode/CocoaPods or required Mattermost dependencies.

## Source and Config Files Changed

- `.gitignore` tracks `assets/override` so Lexocrates white-label assets can be committed.
- `app.json` sets the app name/display name to `Lexocrates` and the Expo/app URL scheme to `lexocrates`.
- `assets/override/config.json` sets `DefaultServerUrl` to `https://msg.lexocrates.com`, `DefaultServerName` to `Lexocrates`, and `AutoSelectServerUrl` to `true`.
- `assets/override/i18n/en.json` overrides selected user-visible Mattermost strings while preserving legal attribution strings.
- `fastlane/.env.lexocrates` adds Lexocrates build env values for app name, app scheme, bundle/application IDs, app group, asset replacement, and release mode.
- `android/settings.gradle` changes the Android project name to `LexocratesChat`.
- `android/app/build.gradle` changes Android namespace and application ID to `com.lexocrates.chat`.
- `android/app/src/main/AndroidManifest.xml` changes the app deep link scheme to `lexocrates` and share task affinity to `com.lexocrates.chat.share`.
- `android/app/src/main/res/values/strings.xml` changes the Android launcher label and managed-config labels/descriptions to Lexocrates.
- Android native app classes moved from `android/app/src/main/java/com/mattermost/rnbeta/*` to `android/app/src/main/java/com/lexocrates/chat/*` with package declarations updated.
- `android/app/src/main/java/com/mattermost/helpers/CustomPushNotificationHelper.java` imports the new app package while keeping required Mattermost helper packages.
- `android/app/src/androidTest/java/com/lexocrates/chat/DetoxTest.java` moves the Android test package to match the new app package.
- `ios/Mattermost/Info.plist` changes display name, bundle ID, bundle name, app group, and URL scheme to Lexocrates values.
- `ios/MattermostShare/Info.plist` changes share extension display name, bundle ID, bundle name, and app group to Lexocrates values.
- `ios/NotificationService/Info.plist` changes the notification service app group to Lexocrates.
- `ios/Mattermost.xcodeproj/project.pbxproj` updates bundle identifiers for the main app, share extension, and notification service.
- `ios/Mattermost/Mattermost.entitlements`, `ios/MattermostShare/MattermostShare.entitlements`, and `ios/NotificationService/NotificationService.entitlements` update app group/keychain identifiers.
- `ios/MattermostShare/Views/*` selected share-extension fallback strings now say Lexocrates instead of Mattermost.

## Generated Asset Files Changed

- `assets/override/images/app-logo-light.png` and `assets/override/images/app-logo-dark.png` are copies of the provided source PNG logos.
- `assets/override/images/icon.png` uses the light Lexocrates mark on the navy background for runtime app icon branding.
- `assets/override/images/logo.png` uses a transparent dark Lexocrates mark for screens that expect a transparent logo asset.
- `assets/override/release/icons/android/**` contains Android launcher/adaptive/round/notification icon overrides for all densities.
- `assets/override/release/icons/ios/**` contains iOS app icon overrides for all required sizes.
- `assets/override/release/splash_screen/android/**` contains Android splash logo/background/color overrides using the dark mark on white for light mode and the light mark on navy for dark mode.
- `assets/override/release/splash_screen/ios/**` contains iOS splash logo/background overrides using the same light/dark mode pairing.
- `android/app/src/main/res/drawable-*/*`, `android/app/src/main/res/drawable-night-*/*`, `android/app/src/main/res/mipmap-*/*`, `android/app/src/main/res/values*/colors.xml`, `android/app/src/main/res/values/styles.xml`, and `android/app/src/main/res/layout/launch_screen.xml` were refreshed from merged `dist/assets` release assets.
- `ios/Mattermost/Images.xcassets/AppIcon.appiconset/*.png`, `ios/Mattermost/Images.xcassets/SplashBackground.imageset/*.png`, `ios/Mattermost/Images.xcassets/SplashIcon.imageset/*.png`, and `ios/Mattermost/Images.xcassets/SplashBackgroundColor.colorset/Contents.json` were refreshed with Lexocrates icons and splash assets.
- `ios/SplashScreenResource/LaunchScreen.storyboard` was copied from the merged Mattermost release splash asset set.

## Build Commands

Android release build:

```powershell
npm.cmd install --ignore-scripts
node scripts/generate-assets.js
cd android
.\gradlew.bat :app:assembleRelease
```

Mattermost/Fastlane Android release path:

```bash
cd fastlane
bundle exec fastlane --env lexocrates android build
```

iOS release build on macOS:

```bash
npm install --ignore-scripts
node scripts/generate-assets.js
npm run pod-install
cd fastlane
bundle exec fastlane --env lexocrates ios build
```

## Manual Steps Still Required

- Replace `android/app/google-services.json` with a Firebase config whose Android package is `com.lexocrates.chat`; the existing file still contains Mattermost package IDs and should not be hand-edited as a fake push config.
- Configure your own Mattermost Push Notification Service / push proxy for the self-compiled app, including FCM for Android and APNS for iOS.
- Create Android release signing keys and provide the existing Gradle signing properties (`MATTERMOST_RELEASE_STORE_FILE`, `MATTERMOST_RELEASE_PASSWORD`, `MATTERMOST_RELEASE_KEY_ALIAS`) or adapt the signing config naming.
- In Apple Developer, create bundle IDs for `com.lexocrates.chat`, `com.lexocrates.chat.ShareExtension`, and `com.lexocrates.chat.NotificationService`.
- Enable and provision `group.com.lexocrates.chat`, APNS, iCloud container `iCloud.com.lexocrates.chat` if used, and matching keychain/app group capabilities.
- Set up Play Store and TestFlight/App Store Connect apps for the new package/bundle IDs.
- If Lexocrates uses SSO/OAuth redirects, review `AuthUrlScheme`/`AuthUrlSchemeDev`; these were left as Mattermost defaults to avoid breaking existing Mattermost auth behavior without matching server-side redirect configuration.

## Verification Notes

- `node scripts/generate-assets.js` succeeds and confirms override config, i18n, icon, and splash assets are merged into `dist/assets`.
- Provided logo PNGs from `C:\Users\Lexocrates\Downloads\APP LOGO LIGHT.png` and `C:\Users\Lexocrates\Downloads\APP LOGO DARK.png` were regenerated into override, Android native, and iOS native assets.
- `npm.cmd install --ignore-scripts` completed successfully.
- A Gradle validation run was attempted. The first run required access to the user Gradle cache; after approval it progressed. A later longer Gradle run timed out and was not approved to continue, so full Android build validation is still pending.
- Remaining `Mattermost` strings in checked areas are legal attribution, internal target/comment names, required dependency package names, or the existing Firebase config that must be replaced manually.
