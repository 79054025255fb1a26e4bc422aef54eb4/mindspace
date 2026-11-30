import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef } from 'react';
import { Animated, Platform, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors } from '../theme';

export const tap = (kind: 'light' | 'medium' | 'select' = 'light') => {
  if (Platform.OS === 'web') return;
  if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/**
 * Apple-style "liquid glass": blurred backdrop, soft white sheen from the top,
 * a bright rim and a specular line. Wraps any content.
 */
export function Glass({
  children,
  style,
  radius = 26,
  intensity = 45,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  intensity?: number;
}) {
  return (
    <View style={[styles.shadow, { borderRadius: radius }, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]} pointerEvents="none">
        <BlurView intensity={intensity} tint="light" style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(255,255,255,0.72)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0.34)']}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.rim, { borderRadius: radius }]} />
        <View style={[styles.specular, { left: radius * 0.7, right: radius * 0.7 }]} />
      </View>
      {children}
    </View>
  );
}

/** Springy press: shrinks a little, bounces back, light haptic. */
function Bouncy({
  onPress,
  children,
  style,
  disabled,
  accessibilityLabel,
}: {
  onPress?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 12 }).start();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => to(0.92)}
      onPressOut={() => to(1)}
      onPress={() => {
        tap('light');
        onPress?.();
      }}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Clear glass pill button. */
export function GlassButton({
  label,
  onPress,
  active,
  danger,
  style,
}: {
  label: string;
  onPress?: () => void;
  active?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  if (active) return <AquaButton label={label} onPress={onPress} style={style} />;
  return (
    <Bouncy onPress={onPress} style={style}>
      <Glass radius={999} style={styles.pill}>
        <Text style={[styles.label, danger && { color: '#D03A2F' }]}>{label}</Text>
      </Glass>
    </Bouncy>
  );
}

/** The Frutiger Aero glossy aqua button: blue gel, white gloss on the top half. */
export function AquaButton({
  label,
  onPress,
  style,
  big,
}: {
  label: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  big?: boolean;
}) {
  return (
    <Bouncy onPress={onPress} style={[styles.aquaShadow, style]}>
      <View style={[styles.aqua, big && styles.aquaBig]}>
        <LinearGradient
          colors={['#7FD8FF', '#2AA8F5', '#0A7FE0', '#38B6FF']}
          locations={[0, 0.45, 0.8, 1]}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.85)', 'rgba(255,255,255,0.15)']}
          style={styles.aquaGloss}
        />
        <View style={styles.aquaRim} />
        <Text style={[styles.aquaLabel, big && { fontSize: 17 }]}>{label}</Text>
      </View>
    </Bouncy>
  );
}

/** Round glass icon button (e.g. +, −, ✕). */
export function GlassIcon({ icon, onPress, size = 46, label }: { icon: string; onPress?: () => void; size?: number; label?: string }) {
  return (
    <Bouncy onPress={onPress} accessibilityLabel={label}>
      <Glass radius={size / 2} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: size * 0.42, color: colors.ink }}>{icon}</Text>
      </Glass>
    </Bouncy>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#0B3D6B',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  rim: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
  specular: { position: 'absolute', top: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.95)' },
  pill: { paddingHorizontal: 18, paddingVertical: 11 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink, letterSpacing: -0.2 },
  aquaShadow: {
    borderRadius: 999,
    shadowColor: '#0A7FE0',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  aqua: {
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aquaBig: { paddingHorizontal: 28, paddingVertical: 15 },
  aquaGloss: { position: 'absolute', left: 4, right: 4, top: 2, height: '50%', borderRadius: 999 },
  aquaRim: { ...StyleSheet.absoluteFill, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  aquaLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,60,120,0.45)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});
