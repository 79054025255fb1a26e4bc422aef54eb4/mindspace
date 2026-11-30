import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import { Brain } from '../types';
import { BrainView } from './BrainView';

/**
 * A brain shown like a post: profile photo + pseudo + place on top, then a square you can look around in.
 * When `active` is false (off-screen in the feed) we show a flat placeholder instead of a 3D view,
 * so only one or two GL contexts exist at a time.
 */
export function BrainPost({
  name,
  place,
  avatar,
  brain,
  width,
  active = true,
  onOpen,
}: {
  name: string;
  place: string;
  avatar: string;
  brain: Brain;
  width: number;
  active?: boolean;
  onOpen?: () => void;
}) {
  return (
    <View style={{ width }}>
      <View style={styles.meta}>
        <Image source={{ uri: avatar }} style={styles.avatar} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.place}>{place}</Text>
        </View>
      </View>
      <View style={[styles.square, { width, height: width, backgroundColor: colors.room }]}>
        {active && <BrainView brain={brain} width={width} height={width} mode="feed" onPress={onOpen} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.line },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  place: { fontSize: 13, color: colors.muted },
  square: { borderRadius: radius.md, overflow: 'hidden' },
});
