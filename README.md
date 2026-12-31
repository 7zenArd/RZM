# RZM

RZM is a music player for Android, customized by Nataa. Explore music, build your library, and make the app your own with themes and player styles.

## Features

- **Home and Search** — explore recommendations and find music.
- **Library** — keep playlists and liked songs in one place.
- **Player** — control playback and choose a player appearance.
- **Personalization** — adjust the theme, colors, and dock style.
- **Privacy controls** — choose whether your profile shows what you are listening to.

## Try the Android preview

Download the APK from [Releases](https://github.com/7zenArd/RZM/releases). The current preview is **1.0.0** and supports Android devices with an **arm64-v8a** processor.

This is a test build signed with an Android debug key, not a production release. Updating an installed copy requires the same application ID and signing key. Removing an existing installation also removes its local data.

Account features, some online data, and the update service currently rely on existing third-party infrastructure. Automatic diagnostic reporting has been removed. An earlier Android preview was installed and opened on two devices; not every feature or device configuration has been tested.

## Development

RZM uses Expo 58 and React Native. To run the Android project locally, install Node.js, a compatible JDK, and the Android SDK, then run:

```sh
npm ci
npx expo run:android
```

Expo generates the native project directories. App configuration lives in `app.json`, with native customizations in `plugins/`. The iOS build has not been verified for this preview.

## Project status

RZM is under development. The current APK is intended for testing; the app's own services, production signing, and broader device compatibility still need work.
