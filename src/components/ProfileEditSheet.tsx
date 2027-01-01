import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './T';
import { PopButtons, PopTitle, PopupSheet, usePopLook } from './kit/Popup';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { RingAvatar } from './StreakAvatar';
import { useProfile } from '../data/profile';
import { useStreak } from '../data/streak';
import { useFrame } from '../data/frames';
import { GlassFill } from './Glass';
import { skinMode } from '../theme/skin';

const NAME_MAX = 30;
const TAG_MAX = 20;

// Keep the existing name/tag validation rules when editing from either entry point.
const cleanTag = (v: string) => v.replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '').slice(0, TAG_MAX);

type ProfileEditProps = {
  visible: boolean;
  name: string;
  tag: string;
  onClose: () => void;
  onSave: (name: string, tag: string) => void;
};

export function ProfileEditSheet({ visible, ...props }: ProfileEditProps) {
  if (!visible) return null;
  return <ProfileEditForm key={`${props.name}\u0000${props.tag}`} {...props} />;
}

function ProfileEditForm({ name, tag, onClose, onSave }: Omit<ProfileEditProps, 'visible'>) {
  const { theme } = useTheme();
  const t = useT();
  const look = usePopLook();
  const profile = useProfile();
  const streak = useStreak();
  const frame = useFrame();
  const [nameV, setNameV] = useState(name);
  const [tagV, setTagV] = useState(tag);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); Keyboard.dismiss(); };
  }, []);

  const trimmedName = nameV.trim();
  const canSave = trimmedName.length > 0 && tagV.length > 0 && (trimmedName !== name || tagV !== tag);
  const save = () => {
    if (canSave) onSave(trimmedName, tagV);
  };

  return (
    <PopupSheet
      name="ProfileEdit"
      look={look}
      surface={theme.style === 'glass' && !skinMode.id ? (
        <>
          <GlassFill radius={look.radius} solid={0.8} lens={false} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: look.dark ? 'rgba(27,28,32,0.42)' : 'rgba(255,255,255,0.42)' }]} />
        </>
      ) : undefined}
      onClose={() => { Keyboard.dismiss(); onClose(); }}
      head={
        <View style={styles.head}>
          <PopTitle look={look} title={t('profile.edit')} />
          {!keyboardOpen && (
            <View style={[styles.avatar, { height: frame ? 180 : 124 }]}>
              <RingAvatar size={96} ring={streak.border} frame={frame} animated uri={profile.avatar} color={profile.avatarColor} initial={(nameV.trim() || name).slice(0, 1).toUpperCase()} />
            </View>
          )}
        </View>
      }
    >
      {(close) => (
        <>
          <View style={styles.row}>
            <View style={[styles.box, { flex: 1.25, borderColor: theme.colors.border, backgroundColor: look.fill }, look.edge]}>
              <TextInput
                accessibilityLabel={t('profile.username')}
                value={nameV}
                onChangeText={(v) => setNameV(v.slice(0, NAME_MAX))}
                placeholder={t('profile.username')}
                placeholderTextColor={look.soft}
                autoCorrect={false}
                returnKeyType="next"
                style={[styles.input, { color: look.ink }]}
              />
            </View>
            <View style={[styles.box, styles.tagBox, { flex: 1, borderColor: theme.colors.border, backgroundColor: look.fill }, look.edge]}>
              <Text style={[styles.hash, { color: look.soft }]}>#</Text>
              <TextInput
                accessibilityLabel={t('profile.hashtag')}
                value={tagV}
                onChangeText={(v) => setTagV(cleanTag(v))}
                placeholder={t('profile.hashtag')}
                placeholderTextColor={look.soft}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={save}
                style={[styles.input, { color: look.ink, flex: 1, paddingLeft: 2 }]}
              />
            </View>
          </View>
          <PopButtons
            look={look}
            quiet={{ label: t('common.cancel'), onPress: () => close() }}
            main={{ label: t('profile.save'), onPress: save, disabled: !canSave }}
          />
        </>
      )}
    </PopupSheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: 32 },
  avatar: { alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginTop: 16, marginBottom: 20 },
  box: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 48, justifyContent: 'center' },
  tagBox: { flexDirection: 'row', alignItems: 'center' },
  input: { fontSize: 15, fontWeight: '600', paddingVertical: 0 },
  hash: { fontSize: 15, fontWeight: '700' },
});
