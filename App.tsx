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
import {
  GestureDetector,
  GestureHandlerRootView,
  useNativeGesture,
} from 'react-native-gesture-handler';
import { Glass, PillFill, tap } from './src/components/Glass';
import { SettingsButton } from './src/components/Settings';
import { PhotoAccessIntro } from './src/components/PhotoAccessIntro';
import { BrainScreen } from './src/screens/BrainScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { WorldScreen } from './src/screens/WorldScreen';
import { SocialProvider } from './src/social';
import { BrainProvider, PagerContext } from './src/store';
import { Palette } from './src/theme';
import { ThemeProvider, useStyles, useTheme } from './src/ThemeContext';

const PAGES = ['Monde', 'Accueil', 'Cerveau'] as const;
const HOME = 1;

/**
 * Three screens side by side, Snapchat-style:
 *   ← Le monde | Accueil (feed) | Mon cerveau →
 * The app opens on the feed in the middle.
 */
/** Providers that must sit above everything (the theme is read by the shell itself). */
export default function App() {
  return (
    <ThemeProvider>
      <Shell />
    </ThemeProvider>
  );
}

function Shell() {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(HOME);
  // The pages' native scroll gesture, shared so rooms / globe / sliders can take priority over it.
  const pagerGesture = useNativeGesture({ disableReanimated: true });
  const placed = useRef(false);

  const goTo = useCallback(
    (i: number, animated = true) => {
      pager.current?.scrollTo({ x: i * width, animated });
    },
    [width]
  );

  // Derive the active tab from the scroll position so it is always in sync.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    setPage((p) => (p === i ? p : i));
  };

  const pagerCtx = useMemo(() => ({ page, gesture: pagerGesture }), [page, pagerGesture]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BrainProvider>
        <SocialProvider>
          <PagerContext.Provider value={pagerCtx}>
            <View style={styles.root}>
              <StatusBar style={colors.dark ? 'light' : 'dark'} />
              <GestureDetector gesture={pagerGesture}>
                <ScrollView
                  ref={pager}
                  horizontal
                  pagingEnabled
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
              </GestureDetector>

              {/* Top switcher, also the way to change page on desktop web. */}
              <View style={styles.tabs} pointerEvents="box-none">
                {/* No live blur over the moving globe (page 0): it would be redone every frame. */}
                <Glass radius={999} blur={page !== 0} style={styles.pill}>
                  {PAGES.map((label, i) => (
                    <Pressable
                      key={label}
                      onPress={() => {
                        tap('select');
                        goTo(i);
                      }}
                      style={styles.tab}
                    >
                      {page === i && <PillFill />}
                      {page === i && <View style={styles.tabGloss} />}
                      <Text style={[styles.tabText, page === i && styles.tabTextOn]}>{label}</Text>
                    </Pressable>
                  ))}
                </Glass>
              </View>
              <View style={styles.settings} pointerEvents="box-none">
                <SettingsButton blur={page !== 0} />
              </View>
              <PhotoAccessIntro />
            </View>
          </PagerContext.Provider>
        </SocialProvider>
      </BrainProvider>
    </GestureHandlerRootView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    // Same height as the page switcher (top 52, 40 tall) so both sit on one line.
    settings: { position: 'absolute', top: 49, left: 14 },
    tabs: { position: 'absolute', top: 52, left: 0, right: 0, alignItems: 'center' },
    pill: { flexDirection: 'row', padding: 4 },
    tab: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 999, overflow: 'hidden' },
    tabGloss: {
      position: 'absolute',
      left: 3,
      right: 3,
      top: 1,
      height: '48%',
      borderRadius: 999,
      backgroundColor: c.dark ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.16)',
    },
    tabText: { fontSize: 13, color: c.soft, fontWeight: '600' },
    tabTextOn: { color: c.primaryText, fontWeight: '600' },
  });
