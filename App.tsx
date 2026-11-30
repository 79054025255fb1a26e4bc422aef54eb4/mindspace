import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BrainScreen } from './src/screens/BrainScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { WorldScreen } from './src/screens/WorldScreen';
import { BrainProvider, PagerContext } from './src/store';
import { colors } from './src/theme';

const PAGES = ['Monde', 'Accueil', 'Cerveau'] as const;
const HOME = 1;

/**
 * Three screens side by side, Snapchat-style:
 *   ← Le monde | Accueil (feed) | Mon cerveau →
 * The app opens on the feed in the middle.
 */
export default function App() {
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(HOME);
  const [swipeEnabled, setSwipeEnabled] = useState(true);
  const placed = useRef(false);

  const goTo = useCallback(
    (i: number, animated = true) => {
      pager.current?.scrollTo({ x: i * width, animated });
    },
    [width],
  );

  // Derive the active tab from the scroll position so it is always in sync.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    setPage((p) => (p === i ? p : i));
  };

  const pagerCtx = useMemo(() => ({ setSwipeEnabled }), []);

  return (
    <BrainProvider>
      <PagerContext.Provider value={pagerCtx}>
        <View style={styles.root}>
          <StatusBar style="dark" />
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            scrollEnabled={swipeEnabled}
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onLayout={() => {
              // Start on the feed (contentOffset is not supported on web).
              if (!placed.current) {
                placed.current = true;
                goTo(HOME, false);
              } else {
                goTo(page, false);
              }
            }}
          >
            <View style={{ width }}>
              <WorldScreen />
            </View>
            <View style={{ width }}>
              <FeedScreen />
            </View>
            <View style={{ width }}>
              <BrainScreen />
            </View>
          </ScrollView>

          {/* Top switcher, also the way to change page on desktop web. */}
          <View style={styles.tabs} pointerEvents="box-none">
            <View style={styles.pill}>
              {PAGES.map((label, i) => (
                <Pressable key={label} onPress={() => goTo(i)} style={[styles.tab, page === i && styles.tabOn]}>
                  <Text style={[styles.tabText, page === i && styles.tabTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </PagerContext.Provider>
    </BrainProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabs: { position: 'absolute', top: 52, left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 999,
    padding: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  tabOn: { backgroundColor: colors.ink },
  tabText: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  tabTextOn: { color: '#fff', fontWeight: '600' },
});
