import { skinMode, mono } from '../theme/skin';
// Notifications (08/12, Tyson's approved mockup; redesigned the same night: glass circle buttons, the Library switch
// for the filters, Today / This week / Earlier in glass cards, a type badge and an unread dot on each avatar,
// an empty state with Share profile and Find friends): opened from the avatar menu. Filters All / Live / Following /
// Posts, then Today and Earlier. Unread rows have a dot on the left; everything is marked read a moment after the
// page opens (so the dots are still seen). Row actions: Join (red) on a live room that is still on, Follow back on a
// new follower you don't follow yet. Tapping a row opens the person or the room.
import { RowBones } from '../components/Skeleton';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from '../components/kit/Img';
import { Text } from '../components/T';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '../components/vibrate';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { useNav } from '../nav/Nav';
import { useContentInsets } from '../components/FloatingDock';
import { FrostFill } from '../components/kit/FrostFill';
import { GlassFill, glassShadow } from '../components/Glass';
import { useAnimatedBack } from '../nav/SwipeBack';
import { useProfile } from '../data/profile';
import { userLink } from '../data/shareLink';
import { requestTab } from '../nav/homeEvents';
import { requestPeopleSearch } from './searchFocus';
import { Tap } from '../components/Tap';
import { useActionSheet } from '../components/ActionSheet';
import { popMode } from '../theme/pop';
import { fetchNotifications, markAllRead, type Noti } from '../data/notifications';
import { NeedAccount, setFollow } from '../data/community';
import { timeAgo } from '../data/social';
import { currentAccount } from '../data/auth';

export function NotificationsScreen() {
  const { theme } = useTheme();
  const t = useT();
  const { push, pop: popPage } = useNav();
  const goBack = useAnimatedBack() ?? popPage;
  const profile = useProfile();
  const sheet = useActionSheet();
  const pad = useContentInsets();
  const reduced = useReducedMotion();
  const { text, textSecondary } = theme.colors;
  const pop = popMode.on;
  const lang = theme.language === 'vi' ? 'vi' : 'en';
  const [list, setList] = useState<Noti[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [followed, setFollowed] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      setList(await fetchNotifications());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
    const id = setTimeout(() => markAllRead(), 1500);
    return () => clearTimeout(id);
  }, [load]);

  const shown = list ?? [];
  // Today / This week / Earlier, each in its own glass card
  const groups = useMemo(() => {
    const today = new Date().toDateString();
    const week = Date.now() - 7 * 864e5;
    const g: { key: string; label: string; items: Noti[] }[] = [
      { key: 'today', label: t('noti.today'), items: [] },
      { key: 'week', label: t('noti.thisWeek'), items: [] },
      { key: 'older', label: t('noti.earlier'), items: [] },
    ];
    for (const n of shown) (new Date(n.at).toDateString() === today ? g[0] : n.at >= week ? g[1] : g[2]).items.push(n);
    return g.filter((x) => x.items.length);
  }, [shown, t]);
  const newToday = (list ?? []).filter((n) => !n.read && new Date(n.at).toDateString() === new Date().toDateString()).length;

  const sentence = (n: Noti) => t('noti.follow', { name: n.actor?.name ?? 'RZM' });
  const followBack = async (n: Noti) => {
    if (!n.actor) return;
    setFollowed((s) => new Set(s).add(n.actor!.id));
    try {
      await setFollow(n.actor.id, true);
    } catch (e) {
      setFollowed((s) => {
        const c = new Set(s);
        c.delete(n.actor!.id);
        return c;
      });
      sheet.toast(t(e instanceof NeedAccount ? 'community.needAccount' : 'community.failed'));
    }
  };
  const open = (n: Noti) => {
    if (n.actor) push({ type: 'user', id: n.actor.id });
  };
  const readAll = () => {
    Haptics.selectionAsync().catch(() => {});
    markAllRead();
    setList((l) => l?.map((n) => ({ ...n, read: true })) ?? l);
  };
  const shareMine = () => {
    const acc = currentAccount();
    if (!acc?.id) return sheet.toast(t('community.needAccount'));
    Share.share({ message: t('profile.shareText', { name: profile.name, link: userLink(acc.id) }) }).catch(() => {});
  };
  // leave this page, go to Search on the People tab with the field ready
  const findFriends = () => {
    popPage();
    setTimeout(() => {
      requestTab('search');
      requestPeopleSearch();
    }, 60);
  };

  const pill = (label: string, bg: string, fg: string, onPress: () => void) => (
    <Tap kind="button" radius={15} haptic="light" onPress={onPress} accessibilityLabel={label} style={[styles.pill, { backgroundColor: bg }, pop && { borderWidth: 2, borderColor: popMode.ink }]}>
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: '700' }}>{label}</Text>
    </Tap>
  );
  const ringBg = theme.colors.glassTint === 'dark' ? '#2A2C31' : '#E9EAEE';
  const row = (n: Noti, i: number, first: boolean) => {
    const right = n.actor && !n.iFollowBack && !followed.has(n.actor.id)
      ? pill(t('noti.followBack'), theme.colors.accent, theme.colors.onAccent, () => followBack(n)) : null;
    const sub = timeAgo(n.at, lang);
    return (
      <Animated.View key={n.id} entering={reduced || i > 10 ? undefined : FadeIn.duration(200).delay(i * 30)}>
        {!first && <View style={[styles.sep, { backgroundColor: theme.colors.glassTint === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }]} />}
        <Tap kind="row" radius={14} onPress={() => open(n)} accessibilityLabel={sentence(n)} style={styles.row}>
          <View style={styles.avWrap}>
            {n.actor?.avatar ? (
              <Image source={{ uri: n.actor.avatar }} style={styles.av} />
            ) : (
              <View style={[styles.av, { backgroundColor: mono(n.actor?.color ?? '#8E6CF0'), alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{(n.actor?.name ?? '?').slice(0, 1).toUpperCase()}</Text>
              </View>
            )}
            <View style={[styles.badge, { backgroundColor: mono('#8B5CF6'), borderColor: ringBg }]}>
              <Ionicons name="person-add" size={10} color="#FFFFFF" />
            </View>
            {/* unread: a dot on the avatar's top left, a little over its edge, with a black outline (Tyson 08/12) */}
            {!n.read && <View style={[styles.unread, { backgroundColor: theme.colors.accent }]} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ color: text, fontSize: 14, lineHeight: 19 }}>{sentence(n)}</Text>
            <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12, marginTop: 2 }}>{sub}</Text>
          </View>
          {right}
        </Tap>
      </Animated.View>
    );
  };

  const signedIn = !!currentAccount();
  const glassCircle = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, onPress: () => void) => (
    <Tap kind="button" radius={21} onPress={onPress} hitSlop={8} accessibilityLabel={label} style={styles.circle}>
      {/* 11/12 (Tyson): light frost (was glass) */}
      <FrostFill radius={21} />
      <Ionicons name={icon} size={21} color={text} />
    </Tap>
  );
  let idx = 0;
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} tintColor={text} />}
      contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding, paddingHorizontal: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}
    >
      <View style={styles.head}>
        {glassCircle('chevron-back', 'back', goBack)}
        <Text numberOfLines={1} style={[styles.title, { color: text }]}>{t('noti.title')}</Text>
        {signedIn && (list ?? []).some((n) => !n.read) && glassCircle('checkmark-done', t('noti.readAll'), readAll)}
      </View>

      {list === null && !failed ? (
        <View style={{ marginTop: 22 }}>
          <RowBones count={6} rowH={64} art={44} round />
        </View>
      ) : groups.length === 0 ? (
        <Animated.View entering={reduced ? undefined : FadeIn.duration(240)} style={styles.empty}>
          <View style={styles.bell}>
            <FrostFill radius={42} />
            <Ionicons name={failed ? 'cloud-offline-outline' : 'notifications-outline'} size={36} color={text} />
          </View>
          <Text style={{ color: text, fontSize: 18, fontWeight: '700', marginTop: 16 }}>{t(failed ? 'noti.failed' : signedIn ? 'noti.empty' : 'community.needAccount')}</Text>
          {!failed && signedIn && <Text style={{ color: textSecondary, fontSize: 13.5, textAlign: 'center', marginTop: 6, lineHeight: 19, paddingHorizontal: 20 }}>{t('noti.emptyHint')}</Text>}
          {!failed && signedIn && (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <Tap kind="button" radius={20} haptic="light" onPress={shareMine} accessibilityLabel={t('profile.share')} style={[styles.bigPill, { backgroundColor: theme.colors.accent }]}>
                <Ionicons name="share-outline" size={16} color={theme.colors.onAccent} />
                <Text style={{ color: theme.colors.onAccent, fontSize: 14, fontWeight: '700' }}>{t('profile.share')}</Text>
              </Tap>
              <Tap kind="button" radius={20} haptic="light" onPress={findFriends} accessibilityLabel={t('noti.findFriends')} style={styles.bigPill}>
                <FrostFill radius={20} />
                <Ionicons name="person-add-outline" size={16} color={text} />
                <Text style={{ color: text, fontSize: 14, fontWeight: '700' }}>{t('noti.findFriends')}</Text>
              </Tap>
            </View>
          )}
          {failed && (
            <Tap kind="button" radius={20} onPress={load} accessibilityLabel={t('donate.retry')} style={[styles.bigPill, { marginTop: 16 }]}>
              <FrostFill radius={20} />
              <Text style={{ color: text, fontSize: 14, fontWeight: '700' }}>{t('noti.retry')}</Text>
            </Tap>
          )}
        </Animated.View>
      ) : (
        groups.map((g) => (
          <View key={g.key}>
            <View style={styles.label}>
              <Text style={{ color: textSecondary, fontSize: 13, fontWeight: '600' }}>{g.label}</Text>
              {g.key === 'today' && newToday > 0 && <Text style={{ color: textSecondary, fontSize: 13, fontWeight: '600' }}>{t('noti.newCount', { n: newToday })}</Text>}
            </View>
            <View style={[styles.card, skinMode.id === 'cartoon' && { paddingTop: 14 }, pop ? { backgroundColor: popMode.fill, borderWidth: popMode.line, borderColor: popMode.ink } : glassShadow(0.6, theme.colors.glassTint !== 'dark')]}>
              {!pop && <GlassFill radius={22} solid={0.5} slab />}
              {g.items.map((n, i) => row(n, idx++, i === 0))}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  circle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24, marginBottom: 12, marginHorizontal: 4 },
  card: { borderRadius: 22, borderCurve: 'continuous', paddingHorizontal: 12, paddingVertical: 2 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  avWrap: { width: 44, height: 44 },
  av: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden' },
  badge: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', left: -2, top: -2, width: 13, height: 13, borderRadius: 8, borderWidth: 2, borderColor: '#000000' },
  pill: { height: 30, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', marginTop: 90 },
  bell: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bigPill: { height: 40, paddingHorizontal: 16, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6, overflow: 'hidden' },
});
