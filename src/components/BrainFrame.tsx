import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../theme';
import { Brain, Zone } from '../types';

/**
 * The stylized frame that represents a head: a soft white frame split into zones.
 * Each zone shows a small mosaic of its images. Tap a zone to step inside.
 */
export function BrainFrame({
  brain,
  width,
  onOpenZone,
  onAddZone,
}: {
  brain: Brain;
  width: number;
  onOpenZone: (zone: Zone) => void;
  onAddZone?: () => void;
}) {
  const gap = 8;
  const inner = width - 24;
  const colW = (inner - gap) / 2;
  // Alternate tall/short cells in two columns for a less grid-like, more "organic" frame.
  const cols: Zone[][] = [[], []];
  brain.zones.forEach((z, i) => cols[i % 2].push(z));

  return (
    <View style={[styles.frame, { width }]}>
      <View style={{ flexDirection: 'row', gap }}>
        {cols.map((col, c) => (
          <View key={c} style={{ width: colW, gap }}>
            {col.map((zone, i) => (
              <ZoneCell key={zone.id} zone={zone} width={colW} tall={(i + c) % 2 === 0} onPress={() => onOpenZone(zone)} />
            ))}
            {onAddZone && c === (brain.zones.length % 2) && (
              <Pressable onPress={onAddZone} style={[styles.add, { height: colW * 0.6 }]}>
                <Text style={styles.addText}>+ Nouvelle zone</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function ZoneCell({ zone, width, tall, onPress }: { zone: Zone; width: number; tall: boolean; onPress: () => void }) {
  const height = tall ? width * 1.35 : width * 0.95;
  const covers = zone.tiles.slice(0, 3);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.cell, { height, opacity: pressed ? 0.85 : 1 }]}>
      {covers.length === 0 ? (
        <View style={styles.empty} />
      ) : (
        <View style={styles.mosaic}>
          <Image source={{ uri: covers[0].uri }} style={{ flex: 2 }} />
          {covers.length > 1 && (
            <View style={{ flex: 1, gap: 2 }}>
              {covers.slice(1).map((t) => (
                <Image key={t.id} source={{ uri: t.uri }} style={{ flex: 1 }} />
              ))}
            </View>
          )}
        </View>
      )}
      <View style={styles.label}>
        <Text style={styles.labelText} numberOfLines={1}>
          {zone.name}
        </Text>
        <Text style={styles.count}>{zone.tiles.length}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: 12,
    ...shadow,
  },
  cell: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bg },
  mosaic: { flex: 1, flexDirection: 'row', gap: 2 },
  empty: { flex: 1, backgroundColor: colors.bg },
  label: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  labelText: { fontSize: 13, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  count: { fontSize: 12, color: colors.muted, marginLeft: 6 },
  add: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.muted, fontSize: 14 },
});
