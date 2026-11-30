import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BrainFrame } from '../components/BrainFrame';
import { ZoneRoom } from '../components/ZoneRoom';
import { useBrain } from '../store';
import { colors, type } from '../theme';

/** Right screen: your own head. */
export function BrainScreen() {
  const { width } = useWindowDimensions();
  const { brain, addZone } = useBrain();
  const [openZoneId, setOpenZoneId] = useState<string | null>(null);
  const [shared, setShared] = useState(false);

  const share = async () => {
    // Placeholder link until public profiles exist.
    const url = 'https://mindspace.app/@moi';
    const message = `Viens dans ma tête 🧠 ${url}`;
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard?.writeText(message);
      } catch {}
      setShared(true);
      setTimeout(() => setShared(false), 1600);
      return;
    }
    Share.share({ message });
  };

  const frameW = Math.min(width, 560) - 32;
  const count = brain.zones.reduce((n, z) => n + z.tiles.length, 0);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingTop: 110, paddingBottom: 60, alignItems: 'center' }}>
        <View style={{ width: frameW, marginBottom: 18 }}>
          <Text style={type.title}>Ma tête</Text>
          <Text style={type.caption}>
            {brain.zones.length} zones · {count} images
          </Text>
        </View>

        <BrainFrame
          brain={brain}
          width={frameW}
          onOpenZone={(z) => setOpenZoneId(z.id)}
          onAddZone={() => setOpenZoneId(addZone('Nouvelle zone').id)}
        />

        <Pressable style={styles.share} onPress={share}>
          <Text style={styles.shareText}>{shared ? 'Lien copié' : 'Viens dans ma tête →'}</Text>
        </Pressable>
      </ScrollView>

      {openZoneId && <ZoneRoom zoneId={openZoneId} onClose={() => setOpenZoneId(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  share: {
    marginTop: 24,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  shareText: { fontSize: 15, fontWeight: '600', color: colors.ink },
});
