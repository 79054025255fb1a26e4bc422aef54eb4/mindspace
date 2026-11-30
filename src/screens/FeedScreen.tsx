import React, { useContext, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, ListViewToken } from 'react-native';
// Gesture Handler's list: when a post's sideways look-around starts, the vertical scroll yields to it.
import { FlatList } from 'react-native-gesture-handler';
import { BrainPost } from '../components/BrainPost';
import { BrainViewer } from '../components/BrainViewer';
import { people } from '../data/mock';
import { PagerContext } from '../store';
import { colors } from '../theme';
import { Person } from '../types';

/**
 * Center screen: a vertical feed of other people's brains, each one shown like a post.
 * Drag sideways inside a post (or tilt the phone) to look around 360°, tap to visit full screen.
 * Later: a switch at the top for "cerveaux" / "images" / "images découpées".
 */
export function FeedScreen() {
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState<Set<string>>(new Set([people[0].id]));
  const [open, setOpen] = useState<Person | null>(null);
  const { page } = useContext(PagerContext);
  const cardW = Math.min(width, 560) - 32;

  // Only posts on screen are animated (tilt + camera easing).
  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    setVisible(new Set(viewableItems.map((v) => (v.item as Person).id)));
  }).current;

  return (
    <View style={styles.screen}>
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingTop: 110, paddingBottom: 60, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
        onViewableItemsChanged={onViewable}
        windowSize={3}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <BrainPost
              name={item.name}
              place={item.place}
              brain={item.brain}
              width={cardW}
              active={page === 1 && visible.has(item.id) && !open}
              onOpen={() => setOpen(item)}
            />
          </View>
        )}
      />
      <BrainViewer person={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { marginBottom: 36 },
});
