import React, { useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ZonePicker } from '../components/ZonePicker';
import { posts } from '../data/mock';
import { useBrain } from '../store';
import { colors, radius, type } from '../theme';
import { Post } from '../types';

/** Center screen: the vertical feed of other people's posts. */
export function FeedScreen() {
  const { width } = useWindowDimensions();
  const { addTile } = useBrain();
  const [keeping, setKeeping] = useState<Post | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(1400),
      Animated.timing(fade, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [toast, fade]);

  const cardW = Math.min(width, 560) - 32;

  return (
    <View style={styles.screen}>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingTop: 110, paddingBottom: 60, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={[styles.card, { width: cardW }]}>
            <View style={styles.meta}>
              <View style={styles.avatar} />
              <View style={{ flex: 1 }}>
                <Text style={styles.author}>{item.author}</Text>
                <Text style={type.caption}>{item.place}</Text>
              </View>
            </View>
            <Image source={{ uri: item.uri }} style={{ width: cardW, height: cardW / item.ratio, borderRadius: radius.md }} />
            <View style={styles.actions}>
              <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>
                {item.caption}
              </Text>
              <Pressable style={styles.keep} onPress={() => setKeeping(item)}>
                <Text style={styles.keepText}>Garder</Text>
              </Pressable>
            </View>
          </View>
        )}
      />

      <ZonePicker
        visible={!!keeping}
        onClose={() => setKeeping(null)}
        onPick={(zone) => {
          if (keeping) addTile(zone.id, keeping.uri, keeping.ratio > 1.2 ? 'landscape' : keeping.ratio < 0.9 ? 'portrait' : 'square');
          setKeeping(null);
          setToast(`Gardé dans « ${zone.name} »`);
        }}
      />

      {toast && (
        <Animated.View style={[styles.toast, { opacity: fade }]} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { marginBottom: 36 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.line },
  author: { fontSize: 15, fontWeight: '600', color: colors.ink },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  keep: { backgroundColor: colors.ink, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  keepText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  toast: {
    position: 'absolute',
    bottom: 48,
    alignSelf: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
  },
  toastText: { color: '#fff', fontSize: 14, fontWeight: '500' },
});
