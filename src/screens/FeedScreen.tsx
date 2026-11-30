import React, { useContext, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View, ListViewToken } from 'react-native';
import { BrainPost } from '../components/BrainPost';
import { BrainViewer } from '../components/BrainViewer';
import { people } from '../data/mock';
import { prefetchImages } from '../images';
import { PagerContext } from '../store';
import { Palette } from '../theme';
import { useStyles } from '../ThemeContext';
import { Person } from '../types';

/** How many posts below the screen get their images downloaded in advance. */
const PREFETCH_AHEAD = 2;
const prefetchPosts = (from: number, count: number) =>
  prefetchImages(people.slice(from, from + count).flatMap((p) => p.brain.items.map((i) => i.uri)));

/**
 * Center screen: a vertical feed of other people's brains, each one shown like a post.
 * Drag sideways inside a post (or tilt the phone) to look around 360°, tap to visit full screen.
 * Later: a switch at the top for "cerveaux" / "images" / "images découpées".
 */
export function FeedScreen() {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState<Set<string>>(new Set([people[0].id]));
  const [open, setOpen] = useState<Person | null>(null);
  const { page } = useContext(PagerContext);
  // Posts take the whole width, like a photo feed (capped on tablets / desktop web).
  const postW = Math.min(width, 600);

  // Only posts on screen are animated (tilt + camera easing). The next ones start downloading
  // their images now, so they are ready when you scroll to them.
  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    setVisible(new Set(viewableItems.map((v) => (v.item as Person).id)));
    const last = Math.max(-1, ...viewableItems.map((v) => v.index ?? -1));
    prefetchPosts(last + 1, PREFETCH_AHEAD);
  }).current;
  useEffect(() => prefetchPosts(0, 1 + PREFETCH_AHEAD), []);

  return (
    <View style={styles.screen}>
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingTop: 104, paddingBottom: 60, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
        viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
        onViewableItemsChanged={onViewable}
        windowSize={3}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <BrainPost
              person={item}
              width={postW}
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

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.feed },
    card: { marginBottom: 28 },
  });
