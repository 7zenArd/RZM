// Settings › Log: copy or share one day's log after scrubbing network identifiers.
import { Platform, Share } from 'react-native';
import { getDayLines, logToText, type LogLine } from './applog';
import { scrubLog } from './scrubLog';

export interface DeviceInfo { model: string; os: string; appVersion: string; updateId: string }

let infoP: Promise<DeviceInfo> | null = null;
export function deviceInfo(): Promise<DeviceInfo> {
  if (infoP) return infoP;
  infoP = (async () => {
    let model = '';
    let appVersion = '';
    try {
      // Sentry's native side already knows the device model and the installed app version (internal API, guarded)
      const { NATIVE } = require('@sentry/react-native/dist/js/wrapper');
      const ctx = await NATIVE.fetchNativeDeviceContexts();
      const dev = ctx?.contexts?.device ?? {};
      model = [dev.manufacturer, dev.model].filter(Boolean).join(' ') || dev.family || '';
      appVersion = (await NATIVE.fetchNativeRelease())?.version ?? '';
    } catch {}
    try {
      appVersion = (require('expo-application') as typeof import('expo-application')).nativeApplicationVersion ?? appVersion;
    } catch {}
    if (!model && Platform.OS === 'android') {
      const c = Platform.constants as { Brand?: string; Model?: string };
      model = [c.Brand, c.Model].filter(Boolean).join(' ');
    }
    let updateId = '';
    try {
      updateId = (require('expo-updates') as typeof import('expo-updates')).updateId ?? 'embedded';
    } catch {}
    return { model: model || 'unknown device', os: `${Platform.OS} ${Platform.Version}`, appVersion, updateId };
  })();
  return infoP;
}
export async function dayText(day: string, lines?: LogLine[]): Promise<string> {
  const info = await deviceInfo();
  const body = logToText(lines ?? getDayLines(day));
  const head = `RZM log · ${day}\nDevice: ${info.model} · ${info.os} · RZM ${info.appVersion} · update ${info.updateId.slice(0, 8)}\n\n`;
  return scrubLog(head + body);
}

// Copy: the system share sheet (it has "Copy")
export async function copyDay(day: string, lines?: LogLine[]) {
  await Share.share({ message: await dayText(day, lines) }).catch(() => {});
}

// Send as a .txt file (iOS shares the file; Android's share sheet only takes text, so it sends the text)
export async function sendDayFile(day: string, lines?: LogLine[]) {
  const text = await dayText(day, lines);
  if (Platform.OS !== 'ios') return void Share.share({ message: text }).catch(() => {});
  try {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const f = new File(Paths.cache, `rzm-log-${day}.txt`);
    if (f.exists) f.delete();
    f.create();
    f.write(text);
    await Share.share({ url: f.uri });
  } catch {
    await Share.share({ message: text }).catch(() => {});
  }
}
