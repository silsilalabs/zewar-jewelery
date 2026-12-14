# Pick the right platform

Start web-first unless an app needs phone-native capabilities. This template does not generate Android files, release a binary, or opt into any permission.

## Web and an optional Capacitor wrapper

Qadr's web app uses React/Vite and wraps the web build for Android with Capacitor. For a similar product, follow [Capacitor's existing web project guide](https://capacitorjs.com/docs/getting-started). Choose a unique app ID first, point the wrapper at Vite's `dist`, build the bundle, sync it to Android, and test launch, back navigation, offline behavior, and permissions on a phone. Do not reuse Qadr's package identity, signing key, URL scheme, or runtime configuration.

## React Native / Expo

Sabr's phone app uses Expo/React Native; its website and Wear OS module are separate surfaces. For a similar product, start from an [Expo app](https://docs.expo.dev/get-started/create-a-project/) instead of wrapping this DOM UI. Keep this repository's static starter if you want a public website, and consume Silsila UI's token data in a native theme adapter. CSS does not apply to React Native. Check dynamic type, native tap targets, dark mode, screen-reader labels, and RTL separately on device.

## Before shipping an Android app

- Choose a distinct production package ID before release. Reserve callback URLs separately if you add sign-in. Keep upgrade identity stable once users install it.
- Use release signing, protect the key and backups, and keep credentials in approved secret storage rather than source, frontend environment values, or CI logs.
- Increment the Android version code for each release. Test updating the previous signed APK without uninstalling or clearing local data; also test a clean install.
- Validate the app ID, version and signing fingerprint, and record the final APK checksum. Publish only a verified APK to GitHub Releases, not only as CI artifacts. Keep release publication a separate authorized step.
- Ask for only necessary permissions. Use synthetic data on screenshots and in tests. Document what data stays on device and what leaves it, if any.
