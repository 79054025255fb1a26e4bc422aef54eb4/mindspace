import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BrainFrame } from '../components/BrainFrame';
import { ZoneRoom } from '../components/ZoneRoom';
import { people } from '../data/mock';
import { colors, type } from '../theme';
import { Zone } from '../types';

/**
 * Center screen: a vertical feed of other people's heads.
 * Later: a switch at the top to choose between "têtes" and "images / images recadrées".
 */
export function FeedScreen() {
  const { width } = useWindowDimensions();
  const [zone, setZone] = useState<Zone | null>(null);
  const cardW = Math.min(width, 560) - 32;

  return (
    <View style={styles.screen}>
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingTop: 110, paddingBottom: 60, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={[styles.card, { width: cardW }]}>
            <View style={styles.meta}>
              <View style={styles.avatar} />
              <View style={{ flex: 1 }}>
                <Text style={styles.author}>{item.name}</Text>
                <Text style={type.caption}>
                  {item.place} · {item.brain.zones.length} zones
                </Text>
              </View>
            </View>
            <BrainFrame brain={item.brain} width={cardW} onOpenZone={setZone} />
          </View>
        )}
      />

      {zone && <ZoneRoom readOnlyZone={zone} onClose={() => setZone(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { marginBottom: 40 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.line },
  author: { fontSize: 15, fontWeight: '600', color: colors.ink },
});
