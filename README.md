# RZM

RZM is a music player for Android, customized by Nataa. Explore music, build your library, and make the app your own with themes and player styles.

## Features

- **Home and Search** — explore recommendations and find music.
- **Library** — keep playlists and liked songs in one place.
- **Player** — control playback and choose a player appearance.
- **Personalization** — adjust the theme, colors, and dock style.
- **Privacy controls** — choose whether your profile shows what you are listening to.

## Download for Android

Download the latest APK from [Releases](https://github.com/7zenArd/RZM-releases/releases). RZM 1.1.8 supports Android 7.0 or later on **arm64-v8a** devices.

The APK is signed with RZM's release key and can update a compatible installation signed with the same key. Online features depend on network and service availability. Not every device configuration has been tested.

## Development

RZM uses Expo 58 and React Native. To run the Android project locally, install Node.js, a compatible JDK, and the Android SDK, then run:

```sh
npm ci
npx expo run:android
```

Expo generates the native project directories. App configuration lives in `app.json`, with native customizations in `plugins/`. The iOS build has not been verified.

## Project status

RZM is actively developed. Android compatibility and online features may vary across devices and network conditions.
