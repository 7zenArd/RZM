# Android release signing

RZM production APKs must use the same private signing key for future in-place updates. The 1.1.0 production key is separate from the old debug key; a debug-signed installation must be uninstalled before installing the production APK, which removes its local app data.

Keep the production keystore outside this repository. The local password is protected with Windows DPAPI and can only be decrypted by the Windows account that created it. Store an independent, encrypted backup of the keystore and its password in a trusted password manager or secure vault; a copy of the DPAPI file alone is not a portable backup. Never commit the keystore, password, or decrypted environment values.

To sign a build, set `RZM_KEYSTORE_PATH` and `RZM_KEYSTORE_PASSWORD` privately in the build environment and pass `--init-script scripts/android-release-signing.init.gradle` to Gradle. The key alias must be `rzm-release`. Check the resulting APK with `apksigner verify --print-certs` and compare its SHA-256 certificate fingerprint to the trusted previous release before publishing.

For the current 1.1.0 release, the certificate SHA-256 fingerprint is `adc55de6237cd87054ab0565d9b4200fdf83a205e33e573a28470db4247314b7`. The certificate fingerprint is public; the keystore and password are secret.
