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
import { useStyles, useTheme } from '../ThemeContext';
import { Palette } from '../theme';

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
  blur = true,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  intensity?: number;
  /**
   * False over content that moves every frame (the globe): a live blur is recomputed each frame
   * there. Same look, a bit more opaque instead of blurred.
   */
  blur?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.shadow, { borderRadius: radius }, style]}>
      <View
        style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
        pointerEvents="none"
      >
        {blur ? (
          <BlurView intensity={intensity} tint={colors.glassTint} style={StyleSheet.absoluteFill} />
        ) : (
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, opacity: 0.6 }]}
          />
        )}
        <LinearGradient
          colors={colors.glass}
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
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  if (active) return <PrimaryButton label={label} onPress={onPress} style={style} />;
  const color = danger ? (colors.dark ? '#FF6B5E' : '#D03A2F') : colors.ink;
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
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Bouncy onPress={onPress} style={[styles.primaryShadow, style]}>
      <View style={[styles.primary, big && styles.primaryBig]}>
        <PillFill />
        <LinearGradient colors={colors.primaryGloss} style={styles.primaryGloss} />
        <View style={styles.primaryRim} />
        <Text style={[styles.primaryLabel, big && { fontSize: 16 }]}>{label}</Text>
      </View>
    </Bouncy>
  );
}

/** Round glass icon button (e.g. +, −, ✕). */
export function GlassIcon({
  icon,
  ionicon,
  onPress,
  size = 46,
  label,
  blur,
  disabled,
}: {
  /** A character (« + », « − »)… */
  icon?: string;
  /** …or an Ionicons name. */
  ionicon?: React.ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  size?: number;
  label?: string;
  blur?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Bouncy onPress={disabled ? undefined : onPress} accessibilityLabel={label}>
      <Glass
        radius={size / 2}
        blur={blur}
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
        }}
      >
        {ionicon ? (
          <Ionicons name={ionicon} size={size * 0.46} color={colors.ink} />
        ) : (
          <Text style={{ fontSize: size * 0.42, color: colors.ink }}>{icon}</Text>
        )}
      </Glass>
    </Bouncy>
  );
}

/**
 * The fill of the "on" state everywhere (primary button, active tab, active segment): glossy
 * black in light mode, glossy pearl in dark mode.
 */
export function PillFill({ radius = 999 }: { radius?: number }) {
  const { colors } = useTheme();
  return (
    <LinearGradient
      colors={colors.primary}
      locations={[0, 0.5, 1]}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    />
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    shadow: {
      shadowColor: c.dark ? '#000' : '#1B2330',
      shadowOpacity: c.dark ? 0.4 : 0.14,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
    },
    rim: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: c.glassRim },
    specular: { position: 'absolute', top: 1, height: 1, backgroundColor: c.glassSpecular },
    pill: { paddingHorizontal: 18, paddingVertical: 11 },
    pillIcon: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 15 },
    label: { fontSize: 15, fontWeight: '600', color: c.ink, letterSpacing: -0.2 },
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
      borderColor: c.primaryRim,
    },
    primaryLabel: { fontSize: 15, fontWeight: '600', color: c.primaryText, letterSpacing: -0.2 },
  });
