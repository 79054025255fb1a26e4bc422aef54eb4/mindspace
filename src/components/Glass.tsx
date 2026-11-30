import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors } from '../theme';

export const tap = (kind: 'light' | 'medium' | 'select' = 'light') => {
  if (Platform.OS === 'web') return;
  if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else
    Haptics.impactAsync(
      kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});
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
      <View
        style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
        pointerEvents="none"
      >
        <BlurView intensity={intensity} tint="light" style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(255,255,255,0.82)', 'rgba(255,255,255,0.45)', 'rgba(244,246,255,0.6)']}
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
  const to = (v: number) =>
    Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 12 }).start();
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
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress?: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** Optional Ionicons glyph before the label. */
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  style?: StyleProp<ViewStyle>;
}) {
  if (active) return <PrimaryButton label={label} onPress={onPress} style={style} />;
  const color = danger ? '#D03A2F' : colors.ink;
  return (
    <Bouncy onPress={onPress} style={[style, disabled && { opacity: 0.35 }]} disabled={disabled}>
      <Glass radius={999} style={[styles.pill, icon && styles.pillIcon]}>
        {icon && <Ionicons name={icon} size={16} color={color} />}
        <Text style={[styles.label, { color }]}>{label}</Text>
      </Glass>
    </Bouncy>
  );
}

/** Primary action: a glossy black pill, like a 2000s device button, finished the Apple way. */
export function PrimaryButton({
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
    <Bouncy onPress={onPress} style={[styles.primaryShadow, style]}>
      <View style={[styles.primary, big && styles.primaryBig]}>
        <LinearGradient
          colors={['#3A3D45', '#16171B', '#0B0B0D']}
          locations={[0, 0.5, 1]}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.02)']}
          style={styles.primaryGloss}
        />
        <View style={styles.primaryRim} />
        <Text style={[styles.primaryLabel, big && { fontSize: 16 }]}>{label}</Text>
      </View>
    </Bouncy>
  );
}

/** Round glass icon button (e.g. +, −, ✕). */
export function GlassIcon({
  icon,
  onPress,
  size = 46,
  label,
}: {
  icon: string;
  onPress?: () => void;
  size?: number;
  label?: string;
}) {
  return (
    <Bouncy onPress={onPress} accessibilityLabel={label}>
      <Glass
        radius={size / 2}
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: size * 0.42, color: colors.ink }}>{icon}</Text>
      </Glass>
    </Bouncy>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#1B2330',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  rim: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
  specular: { position: 'absolute', top: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.95)' },
  pill: { paddingHorizontal: 18, paddingVertical: 11 },
  pillIcon: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 15 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink, letterSpacing: -0.2 },
  primaryShadow: {
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  primary: {
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBig: { paddingHorizontal: 26, paddingVertical: 15 },
  primaryGloss: {
    position: 'absolute',
    left: 3,
    right: 3,
    top: 1,
    height: '50%',
    borderRadius: 999,
  },
  primaryRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  primaryLabel: { fontSize: 15, fontWeight: '600', color: '#fff', letterSpacing: -0.2 },
});
