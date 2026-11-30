import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { accent, colors, label, radius } from '../theme';
import { Brain } from '../types';
import { BrainView } from './BrainView';

/**
 * A brain shown like a post: pseudo + place on top, then a square you can look around in.
 * When `active` is false (off-screen in the feed) the view is static: no tilt, no animation loop.
 */
export function BrainPost({
  name,
  place,
  brain,
  width,
  active = true,
  onOpen,
}: {
  name: string;
  place: string;
  brain: Brain;
  width: number;
  active?: boolean;
  onOpen?: () => void;
}) {
  return (
    <View style={{ width }}>
      <View style={styles.meta}>
        <View style={styles.avatar}>
          <View style={styles.live} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.place}>{place}</Text>
        </View>
      </View>
      <View style={[styles.square, { width, height: width }]}>
        <BrainView
          brain={brain}
          width={width}
          height={width}
          mode="feed"
          live={active}
          onPress={onOpen}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface },
  live: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: accent,
    borderWidth: 2,
    borderColor: colors.feed,
  },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  place: { ...label, marginTop: 2 },
  square: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#F2F2F0',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(20,30,60,0.12)',
  },
});
