import React, { useEffect, useSyncExternalStore } from 'react';
import { Alert, AppState, Linking, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useT, type Translate } from '../i18n';
import { useAppGate } from '../data/appGate';
import { checkAndroidUpdate, isAndroidUpdateSupported, isIsolatedUpdateTest } from '../data/androidUpdate';
import type { AndroidRelease } from '../data/androidRelease';
import { PopButtons, PopTitle, PopupSheet, usePopLook } from './kit/Popup';
import { Text } from './T';

const PROMPT_KEY = 'rzm:android-release-prompt:v1';
const PROMPT_INTERVAL = 24 * 60 * 60 * 1000;
let current: AndroidRelease | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => current;
const setCurrent = (release: AndroidRelease | null) => { current = release; listeners.forEach((listener) => listener()); };

export function showAndroidRelease(release: AndroidRelease, _t: Translate) {
  if (current || AppState.currentState !== 'active') return false;
  setCurrent(release);
  void AsyncStorage.setItem(PROMPT_KEY, JSON.stringify({ version: release.version, at: Date.now() })).catch(() => {});
  return true;
}

// Foreground-only: no push permission, background downloads, playback changes or forced updates.
export function AndroidUpdateNotice() {
  const t = useT();
  const gate = useAppGate();
  const look = usePopLook();
  const release = useSyncExternalStore(subscribe, snapshot, snapshot);

  useEffect(() => {
    if (!isAndroidUpdateSupported() || gate.locked) return;
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checking = false;
    const run = async () => {
      if (!mounted || checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const result = await checkAndroidUpdate();
        if (!mounted || result.status !== 'available' || AppState.currentState !== 'active') return;
        try {
          const prev = JSON.parse((await AsyncStorage.getItem(PROMPT_KEY)) ?? 'null') as { version?: string; at?: number } | null;
          const age = Date.now() - (prev?.at ?? 0);
          if (prev?.version === result.release.version && age >= 0 && age < PROMPT_INTERVAL) return;
        } catch { /* A missing or damaged preference does not hide updates. */ }
        if (!mounted || AppState.currentState !== 'active') return;
        showAndroidRelease(result.release, t);
      } finally {
        checking = false;
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void run(); }, 4000);
    };
    schedule();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') schedule(); });
    return () => { mounted = false; if (timer) clearTimeout(timer); sub.remove(); };
  }, [gate.locked, t]);

  if (!release || gate.locked) return null;
  const body = `${t('apkUpdate.body', { version: release.version })}${isIsolatedUpdateTest() ? `\n\n${t('apkUpdate.test')}` : ''}`;
  return (
    <PopupSheet name="AndroidUpdate" look={look} onClose={() => setCurrent(null)} head={
      <View style={{ alignItems: 'center', paddingTop: 32, paddingBottom: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: look.fill, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
          <Ionicons name="cloud-download-outline" size={30} color={look.accent} />
        </View>
        <PopTitle look={look} title={t('apkUpdate.title')} />
        <Text style={{ color: look.soft, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, marginHorizontal: 32 }}>{body}</Text>
      </View>
    }>
      {(close) => <PopButtons look={look} quiet={{ label: t('apkUpdate.later'), onPress: () => close() }} main={{ label: t('apkUpdate.view'), onPress: () => close(() => {
        void Linking.openURL(release.apkUrl).catch(() => Alert.alert(t('apkUpdate.title'), t('apkUpdate.openError')));
      }) }} />}
    </PopupSheet>
  );
}
