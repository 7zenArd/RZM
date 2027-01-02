import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useT, type Translate } from '../i18n';
import { useAppGate } from '../data/appGate';
import { checkAndroidUpdate, isAndroidUpdateSupported, isIsolatedUpdateTest } from '../data/androidUpdate';
import type { AndroidRelease } from '../data/androidRelease';
import { canVerifyRelease, createApkDownload, openApkInstaller, UpdateCancelled } from '../data/androidApkDownload';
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
  return <UpdateSheet key={release.tag} release={release} />;
}

type UpdatePhase = 'idle' | 'checking' | 'downloading' | 'verifying' | 'installing' | 'ready' | 'error';

function UpdateSheet({ release }: { release: AndroidRelease }) {
  const t = useT();
  const look = usePopLook();
  const [phase, setPhase] = useState<UpdatePhase>('idle');
  const [shownRelease, setShownRelease] = useState(release);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState('');
  const [fileUri, setFileUri] = useState<string | null>(null);
  const active = useRef(true);
  const busy = useRef(false);
  const task = useRef<ReturnType<typeof createApkDownload> | null>(null);
  const operation = useRef(0);
  const lastProgress = useRef(0);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      operation.current++;
      void task.current?.cancel();
    };
  }, []);

  const dismiss = () => {
    operation.current++;
    void task.current?.cancel();
    setCurrent(null);
  };
  const launchInstaller = async (uri: string, id: number) => {
    setPhase('installing');
    setError('');
    try {
      await openApkInstaller(uri);
      if (active.current && operation.current === id) setPhase('ready');
    } catch {
      if (active.current && operation.current === id) {
        setError(t('apkUpdate.installerFailed'));
        setPhase('ready');
      }
    }
  };
  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    const id = ++operation.current;
    const live = () => active.current && operation.current === id;
    setPhase('checking');
    setError('');
    setPercent(0);
    try {
      // Recheck on tap so a newer published version wins over any cached notice.
      const result = await checkAndroidUpdate(true);
      if (!live()) return;
      if (result.status !== 'available') {
        setError(t(result.status === 'current' ? 'apkUpdate.current' : result.status === 'unsupported' ? 'apkUpdate.unsupported' : 'apkUpdate.unavailable'));
        setPhase('error');
        return;
      }
      const latest = result.release;
      setShownRelease(latest);
      if (!canVerifyRelease(latest)) {
        setError(t('apkUpdate.verifyUnavailable'));
        setPhase('error');
        return;
      }
      setPhase('downloading');
      const next = createApkDownload(latest, (written, total) => {
        const now = Date.now();
        if (!live() || (now - lastProgress.current < 120 && written < total)) return;
        lastProgress.current = now;
        setPercent(Math.min(100, Math.max(0, Math.floor((written / total) * 100))));
      }, () => { if (live()) setPhase('verifying'); });
      task.current = next;
      const uri = await next.run();
      task.current = null;
      if (!live()) return;
      setFileUri(uri);
      await launchInstaller(uri, id);
    } catch (e) {
      if (live() && !(e instanceof UpdateCancelled)) {
        setError(t('apkUpdate.downloadFailed'));
        setPhase('error');
      }
    } finally {
      if (active.current && operation.current === id) busy.current = false;
    }
  };
  const openAgain = async () => {
    if (!fileUri || busy.current) return;
    busy.current = true;
    const id = ++operation.current;
    try { await launchInstaller(fileUri, id); } finally { busy.current = false; }
  };

  const downloading = phase === 'downloading';
  const working = phase === 'checking' || downloading || phase === 'verifying' || phase === 'installing';
  const status = error || (phase === 'checking' ? t('apkUpdate.preparing') : downloading ? t('apkUpdate.downloading') : phase === 'verifying' ? t('apkUpdate.verifying') : phase === 'installing' ? t('apkUpdate.installing') : phase === 'ready' ? t('apkUpdate.ready') : '');
  const body = `${t('apkUpdate.body', { version: shownRelease.version })}${isIsolatedUpdateTest() ? `\n\n${t('apkUpdate.test')}` : ''}`;
  return (
    <PopupSheet name="AndroidUpdate" look={look} onClose={dismiss} head={
      <View style={{ alignItems: 'center', paddingTop: 32, paddingBottom: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: look.fill, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
          <Ionicons name="cloud-download-outline" size={30} color={look.accent} />
        </View>
        <PopTitle look={look} title={t('apkUpdate.title')} />
        <Text style={{ color: look.soft, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, marginHorizontal: 32 }}>{body}</Text>
        {!!status && <Text accessibilityLiveRegion="polite" style={{ color: phase === 'error' || error ? look.danger : look.ink, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 16, marginHorizontal: 32 }}>{status}{downloading ? ` ${percent}%` : ''}</Text>}
        {downloading && <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 6, width: '80%', borderRadius: 3, backgroundColor: look.fill, marginTop: 12, overflow: 'hidden' }}><View style={{ width: `${percent}%`, height: 6, backgroundColor: look.accent }} /></View>}
        {working && !downloading && <ActivityIndicator color={look.accent} style={{ marginTop: 12 }} />}
      </View>
    }>
      {(close) => <PopButtons look={look} quiet={{ label: t(working ? 'apkUpdate.cancel' : 'apkUpdate.later'), onPress: () => close() }} main={working ? null : { label: t(phase === 'ready' ? 'apkUpdate.install' : phase === 'error' ? 'apkUpdate.retry' : 'apkUpdate.download'), onPress: () => void (phase === 'ready' ? openAgain() : start()) }} />}
    </PopupSheet>
  );
}
