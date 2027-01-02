import { File } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import type { AndroidRelease } from './androidRelease';

const MAX_APK_BYTES = 1024 * 1024 * 1024;
const APK_TYPE = 'application/vnd.android.package-archive';

export class UpdateCancelled extends Error {}

// Only accept a release whose size and SHA-256 come from a fresh GitHub API response.
export function canVerifyRelease(release: AndroidRelease): boolean {
  return Number.isSafeInteger(release.size) && release.size > 0 && release.size <= MAX_APK_BYTES && !!release.sha256 && /^[a-f0-9]{64}$/.test(release.sha256);
}

export function createApkDownload(release: AndroidRelease, progress: (written: number, total: number) => void, verifying: () => void) {
  let cancelled = false;
  let download: ReturnType<typeof LegacyFileSystem.createDownloadResumable> | null = null;
  const uri = `${LegacyFileSystem.cacheDirectory}rzm-update-${release.version}.apk`;
  const checkCancelled = () => { if (cancelled) throw new UpdateCancelled(); };
  const remove = async () => { await LegacyFileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); };

  return {
    cancel: async () => {
      cancelled = true;
      await download?.cancelAsync().catch(() => {});
    },
    run: async (): Promise<string> => {
      if (!LegacyFileSystem.cacheDirectory || !canVerifyRelease(release)) throw new Error('Update metadata is incomplete');
      try {
        await remove();
        checkCancelled();
        download = LegacyFileSystem.createDownloadResumable(release.apkUrl, uri, {}, ({ totalBytesWritten }) => {
          if (!cancelled) progress(totalBytesWritten, release.size);
        });
        const response = await download.downloadAsync();
        download = null;
        checkCancelled();
        if (!response || response.status !== 200) throw new Error('Update download failed');
        const file = new File(uri);
        if (!file.exists || file.size !== release.size) throw new Error('Update size does not match');
        verifying();
        const { requireNativeModule } = await import('expo-modules-core');
        const native = requireNativeModule<{ sha256Async(fileUri: string): Promise<string> }>('RzmUpdateHash');
        const actual = await native.sha256Async(uri);
        checkCancelled();
        if (actual !== release.sha256) throw new Error('Update checksum does not match');
        return uri;
      } catch (error) {
        download = null;
        await remove();
        throw error;
      }
    },
  };
}

// Android controls permission and confirmation. A return from the installer is not proof of installation.
export async function openApkInstaller(uri: string): Promise<void> {
  const contentUri = await LegacyFileSystem.getContentUriAsync(uri);
  const IntentLauncher = await import('expo-intent-launcher');
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: contentUri, type: APK_TYPE, flags: 1 });
}
