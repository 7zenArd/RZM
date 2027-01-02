// Only accept stable APK releases from RZM's public download repository.
// Build numbers still need to increase when publishing so Android can install the update.
export const RELEASE_REPOSITORY = '7zenArd/RZM';
export const RELEASE_API = `https://api.github.com/repos/${RELEASE_REPOSITORY}/releases/latest`;

export type AndroidRelease = { version: string; tag: string; url: string; apkUrl: string; size: number; sha256: string | null };
type ReleaseResponse = { tag_name?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown };

function versionParts(value: string): number[] | null {
  if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(value)) return null;
  return value.split('.').map(Number);
}

export function compareReleaseVersions(a: string, b: string): number | null {
  const left = versionParts(a);
  const right = versionParts(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

export function parsePublishedAndroidRelease(raw: unknown): AndroidRelease | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as ReleaseResponse;
  if (data.draft !== false || data.prerelease !== false || typeof data.tag_name !== 'string') return null;
  const match = /^v?(\d{1,8}\.\d{1,8}\.\d{1,8})$/.exec(data.tag_name);
  if (!match || !Array.isArray(data.assets)) return null;
  const expectedName = `RZM-v${match[1]}-arm64.apk`;
  const asset = data.assets.find((a: unknown) => !!a && typeof a === 'object' && (a as { name?: unknown }).name === expectedName && (a as { state?: unknown }).state === 'uploaded' && typeof (a as { size?: unknown }).size === 'number' && Number.isSafeInteger((a as { size: number }).size) && ((a as { size: number }).size > 0)) as { size: number; digest?: unknown } | undefined;
  if (!asset) return null;
  const digest = typeof asset.digest === 'string' ? /^sha256:([a-f0-9]{64})$/i.exec(asset.digest) : null;
  // Construct this URL locally instead of opening an arbitrary URL returned by the server.
  return { version: match[1], tag: data.tag_name, url: `https://github.com/${RELEASE_REPOSITORY}/releases/tag/${data.tag_name}`, apkUrl: `https://github.com/${RELEASE_REPOSITORY}/releases/download/${data.tag_name}/${expectedName}`, size: asset.size, sha256: digest ? digest[1].toLowerCase() : null };
}

export function androidReleaseFromResponse(raw: unknown, installed: string): AndroidRelease | null {
  const release = parsePublishedAndroidRelease(raw);
  return release && compareReleaseVersions(release.version, installed) === 1 ? release : null;
}
