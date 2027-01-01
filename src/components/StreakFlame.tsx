import React, { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { flameTier } from '../data/streakFlame';
import { Text } from './T';
import { useTheme } from '../theme/ThemeProvider';

// A short, UI-thread entrance rather than a continuously running animation in background screens.
export function StreakFlame({ days, size = 20, animate = false }: { days: number; size?: number; animate?: boolean }) {
  const tier = flameTier(days);
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(scale);
    scale.value = 1;
    if (animate && !reduced) scale.value = withSequence(
      withTiming(1.08, { duration: 240, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 340, easing: Easing.out(Easing.quad) }),
    );
    return () => cancelAnimation(scale);
  }, [animate, reduced, scale, tier.min]);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no" style={[{ width: size, height: size }, motion]}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path d="M16.4 2.5c1.1 5.3-4.1 6.4-3 11.1 1.4-1 2.1-2.3 2.5-3.7 4.5 3.1 7.6 6.6 7.6 11.3a7.8 7.8 0 0 1-15.6 0c0-3.8 1.7-6.9 4.4-9.4-.1 2.4.4 3.7 1 4.3C12.8 10.5 16.5 8.6 16.4 2.5Z" fill={tier.color} />
        <Path d="M16.4 16.3c2.3 1.9 3.6 3.8 3.6 6a4.1 4.1 0 1 1-8.2 0c0-1.9 1.1-3.8 2.8-5.4.1 1.2.4 1.8.8 2.2.1-1.2.6-2.2 1-2.8Z" fill={tier.core} />
        {tier.sparks >= 1 && <Circle cx="7" cy="11" r="1.4" fill={tier.color} />}
        {tier.sparks >= 2 && <Circle cx="25" cy="9" r="1.2" fill={tier.color} />}
        {tier.sparks >= 3 && <Path d="M25 15.5v4m-2-2h4" stroke={tier.color} strokeWidth="1.4" strokeLinecap="round" />}
      </Svg>
    </Animated.View>
  );
}

export function StreakBadge({ days, muted = false, label }: { days: number; muted?: boolean; label: string }) {
  const tier = flameTier(days);
  const { theme } = useTheme();
  const ink = theme.colors.glassTint === 'dark' ? tier.color : tier.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}>
      <View style={{ opacity: muted ? 0.7 : 1 }}><StreakFlame days={days} size={18} /></View>
      <BadgeText color={ink} label={label} />
    </View>
  );
}

function BadgeText({ color, label }: { color: string; label: string }) {
  return <Text numberOfLines={1} style={{ color, fontSize: 13, fontWeight: '700', flexShrink: 1 }}>{label}</Text>;
}
