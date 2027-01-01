import React, { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { flameTier } from '../data/streakFlame';
import { Text } from './T';
import { useTheme } from '../theme/ThemeProvider';

// A few gentle pulses on the UI thread; higher milestones add movement and sparks.
export function StreakFlame({ days, size = 20, animate = false }: { days: number; size?: number; animate?: boolean }) {
  const tier = flameTier(days);
  const reduced = useReducedMotion();
  const scale = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(scale);
    scale.value = 0;
    if (animate && !reduced) scale.value = withRepeat(
      withTiming(1, { duration: 850, easing: Easing.inOut(Easing.sin) }), 8, true,
    );
    return () => cancelAnimation(scale);
  }, [animate, reduced, scale, tier.min]);
  const intensity = Math.min(1, tier.min / 100);
  const motion = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + scale.value * (0.025 + intensity * 0.075) },
      { rotate: `${(scale.value - 0.5) * intensity * 5}deg` },
    ],
  }));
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

export function StreakBadge({ days, muted = false, animate = true }: { days: number; muted?: boolean; animate?: boolean }) {
  const tier = flameTier(days);
  const { theme } = useTheme();
  const ink = theme.colors.glassTint === 'dark' ? tier.color : tier.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}>
      <View style={{ opacity: muted ? 0.7 : 1 }}><StreakFlame days={days} size={18} animate={animate} /></View>
      <BadgeText color={ink} label={String(days)} />
    </View>
  );
}

function BadgeText({ color, label }: { color: string; label: string }) {
  return <Text numberOfLines={1} style={{ color, fontSize: 13, fontWeight: '700', flexShrink: 1 }}>{label}</Text>;
}
