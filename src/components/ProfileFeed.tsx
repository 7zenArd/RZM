import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { getPlaylists, useDbVersion } from '../data/db';
import { useNav } from '../nav/Nav';
import { PlaylistRows } from './PlaylistRows';
import { currentAccount } from '../data/auth';

// Public playlists remain available independently of the former social feed.
export function ProfileFeed() {
  const { theme } = useTheme();
  const t = useT();
  const { push } = useNav();
  const dbv = useDbVersion();
  const shared = useMemo(() => getPlaylists().filter((p) => p.isPublic), [dbv]); // eslint-disable-line react-hooks/exhaustive-deps
  const signedIn = !!currentAccount();
  const empty = !signedIn ? t('community.shareNeedAccount') : t('community.noShared');
  return (
    <View>
      <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '700', marginTop: 8 }}>{t('social.tabShare')}</Text>
      {signedIn && <Text style={{ color: theme.colors.textSecondary, fontSize: 13, marginTop: 8, lineHeight: 18 }}>{t('community.shareHint')}</Text>}
      {!signedIn || shared.length === 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24 }}>
          <Ionicons name="albums-outline" size={34} color={theme.colors.textSecondary} />
          <Text style={{ color: theme.colors.textSecondary, textAlign: 'center', marginTop: 10, lineHeight: 20 }}>{empty}</Text>
        </View>
      ) : (
        <PlaylistRows items={shared.map((p) => ({ key: p.id, title: p.title, subtitle: t('community.songsCount', { n: p.count }), thumb: p.thumb, onPress: () => push({ type: 'collection', source: 'local', kind: 'playlist', id: p.id, title: p.title, thumb: p.thumb }) }))} />
      )}
    </View>
  );
}
