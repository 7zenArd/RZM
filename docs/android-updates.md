# Android update notices

RZM checks the latest **published, non-prerelease** GitHub release in
`7zenArd/RZM`. The repository is public. No GitHub credential belongs in the app.

The notice appears while the app is in the foreground. After the listener taps
the button, RZM downloads the latest APK in the app and checks its size and
SHA-256 against GitHub release metadata. Android asks the listener to confirm
installation and may require permission to install from RZM first. This does
not stop playback or force an update, and is not a push notification while the
app is closed. Manual checks show a brief message when no update is available.

## Publishing a release

1. Increase both `expo.version` and Android `versionCode` in `app.json`.
   The visible version must be a stable `major.minor.patch` number. Never reuse
   a version or decrease `versionCode`.
2. Build the production `com.nataa.zyx` arm64 APK and sign it with the existing
   RZM release key. Verify the package ID, version name, version code, signing
   certificate, 16 KB alignment and SHA-256 before distributing it. A different
   signing key cannot update an existing installation.
3. Create a draft release in `7zenArd/RZM` tagged `v<version>` and
   upload exactly `RZM-v<version>-arm64.apk`. Include the applicable existing
   third-party notices. Do not upload credentials or the private source tree.
4. Verify the uploaded APK's size and GitHub SHA-256 against the local file.
   Publish it as the **latest** stable release, not a draft or prerelease.
5. From an older supported build, verify the notice and download link; confirm
   the new APK installs over an existing compatible installation. Roll back the
   release designation if the check or installation fails.

Automatic successful checks are cached for six hours per device; failed checks
are retried after 15 minutes. A notice for the same version is shown at most
once per 24 hours. Settings → Check for updates bypasses the check cache and
the notice cooldown. Offline, GitHub rate limits, or invalid release metadata
never block listening. A previously cached notice may remain visible for up to
six hours after a release is changed; manual checking fetches the current state.

Installations made before this feature cannot receive its notices until they
first install a build that contains it. The isolated test package points to the
same official download but tells testers that it updates the main app.
