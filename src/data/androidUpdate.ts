import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { compareReleaseVersions, parsePublishedAndroidRelease, RELEASE_API, type AndroidRelease } from './androidRelease';

const CACHE_KEY = 'rzm:android-release-cache:v1';
const FAILED_KEY = 'rzm:android-release-failed:v1';
const CHECK_INTERVAL = 6 * 60 * 60 * 1000;
const RETRY_INTERVAL = 15 * 60 * 1000;
const REQUEST_TIMEOUT = 8000;

export type UpdateCheck =
  | { status: 'available'; release: AndroidRelease }
  | { status: 'current' }
  | { status: 'unavailable' }
  | { status: 'unsupported' };

type Cache = { checkedAt: number; tag: string };
let pending: Promise<UpdateCheck> | null = null;
let pendingForce = false;

export function isAndroidUpdateSupported() {
  return Platform.OS === 'android' && (Application.applicationId === 'com.nataa.zyx' || Application.applicationId === 'com.nataa.zyx.isolatedtest');
}

export function isIsolatedUpdateTest() {
  return Application.applicationId === 'com.nataa.zyx.isolatedtest';
}

function releaseForTag(tag: string): AndroidRelease | null {
  const version = /^v?(\d{1,8}\.\d{1,8}\.\d{1,8})$/.exec(tag)?.[1];
  return version ? parsePublishedAndroidRelease({ tag_name: tag, draft: false, prerelease: false, assets: [{ name: `RZM-v${version}-arm64.apk`, state: 'uploaded', size: 1 }] }) : null;
}

function compareInstalled(release: AndroidRelease, installed: string): UpdateCheck {
  const comparison = compareReleaseVersions(release.version, installed);
  if (comparison == null) return { status: 'unsupported' };
  return comparison > 0 ? { status: 'available', release } : { status: 'current' };
}

async function check(force: boolean): Promise<UpdateCheck> {
  const installed = Application.nativeApplicationVersion;
  if (!isAndroidUpdateSupported() || !installed || compareReleaseVersions(installed, installed) == null) return { status: 'unsupported' };

  if (!force) {
    try {
      const cache: Cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? 'null');
      const age = Date.now() - cache?.checkedAt;
      const release = typeof cache?.tag === 'string' ? releaseForTag(cache.tag) : null;
      if (release && age >= 0 && age < CHECK_INTERVAL) return compareInstalled(release, installed);
    } catch { /* A missing or damaged cache is simply refreshed. */ }
    try {
      const failedAt = Number(await AsyncStorage.getItem(FAILED_KEY));
      const age = Date.now() - failedAt;
      if (failedAt > 0 && age >= 0 && age < RETRY_INTERVAL) return { status: 'unavailable' };
    } catch { /* Storage errors must not block checking for updates. */ }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, signal: controller.signal });
    if (!response.ok) throw new Error('Release request failed');
    const release = parsePublishedAndroidRelease(await response.json());
    if (!release) throw new Error('Release metadata is invalid');
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ checkedAt: Date.now(), tag: release.tag } satisfies Cache)).catch(() => {});
    await AsyncStorage.removeItem(FAILED_KEY).catch(() => {});
    return compareInstalled(release, installed);
  } catch {
    await AsyncStorage.setItem(FAILED_KEY, String(Date.now())).catch(() => {});
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

// Concurrent automatic/manual requests share one network operation.
export function checkAndroidUpdate(force = false): Promise<UpdateCheck> {
  if (pending) return force && !pendingForce ? pending.then(() => checkAndroidUpdate(true)) : pending;
  pendingForce = force;
  pending = check(force).finally(() => { pending = null; pendingForce = false; });
  return pending;
}
