import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { prepareImport } from '../images';
import {
  editPhotoSelection,
  getPhotoAccess,
  loadPhotos,
  PhotoAccess,
  Picked,
  pickPhoto,
  pickSearchResult,
  requestPhotoAccess,
  searchImages,
  SEARCH_SOURCES,
  SearchResult,
  Tile,
} from '../photos';
import { Palette, label, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { PillFill, PrimaryButton, tap } from './Glass';

const TABS = ['Mes photos', 'Recherche'] as const;
const SUGGESTIONS = ['architecture', 'céramique', 'nature', 'texture', 'peinture', 'design'];
const GAP = 2;

/**
 * Drawer to add an image while you build: your photos (recent first, scroll for older ones),
 * and, one swipe to the side, an image search engine.
 */
export function ImageTray({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (p: Picked) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const sheetW = Math.min(width, 640);
  const [tab, setTab] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const go = (i: number) => {
    tap('select');
    setTab(i);
    pager.current?.scrollTo({ x: i * sheetW, animated: true });
  };

  /** Runs the (slow) import of a tile while showing a spinner on it. */
  const pick = async (id: string, load: () => Promise<Picked>) => {
    if (busy) return;
    setBusy(id);
    try {
      const p = await load();
      tap('medium');
      onPick(p);
    } catch {
      // Keep the drawer open: the user can try another image.
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { height: Math.round(height * 0.66), width: sheetW }]}>
        <View style={styles.grip} />
        <View style={styles.header}>
          <View style={styles.segment}>
            {TABS.map((t, i) => (
              <Pressable key={t} onPress={() => go(i)} style={styles.segTab}>
                {tab === i && <PillFill />}
                <Text style={[styles.segText, tab === i && styles.segTextOn]}>{t}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
        </View>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          // The drawer's content is rebuilt each time it opens: put it back on the tab shown above.
          contentOffset={{ x: tab * sheetW, y: 0 }}
          onLayout={() => pager.current?.scrollTo({ x: tab * sheetW, animated: false })}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / sheetW);
            if (i !== tab) {
              tap('select');
              setTab(i);
            }
          }}
          style={{ flex: 1 }}
        >
          <View style={{ width: sheetW }}>
            <PhotosPage width={sheetW} busy={busy} onPick={pick} visible={visible} />
          </View>
          <View style={{ width: sheetW }}>
            <SearchPage width={sheetW} busy={busy} onPick={pick} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

type PickFn = (id: string, load: () => Promise<Picked>) => void;

/** Square tile of a grid, with a spinner while the image is being prepared. */
function TileView({
  uri,
  size,
  busy,
  onPress,
}: {
  uri: string;
  size: number;
  busy: boolean;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={{ width: size, height: size, margin: GAP / 2 }}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={uri}
        transition={150}
      />
      {busy && (
        <View style={styles.tileBusy}>
          <ActivityIndicator color="#fff" />
        </View>
      )}
    </Pressable>
  );
}

function PhotosPage({
  width,
  busy,
  onPick,
  visible,
}: {
  width: number;
  busy: string | null;
  onPick: PickFn;
  visible: boolean;
}) {
  const styles = useStyles(makeStyles);
  const [access, setAccess] = useState<PhotoAccess | null>(null);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const page = useRef<{ cursor?: string; more: boolean; loading: boolean }>({
    more: true,
    loading: false,
  });
  const cols = 4;
  const size = (width - GAP * cols) / cols;

  const loadMore = useCallback(async (reset = false) => {
    const p = page.current;
    if (p.loading || (!p.more && !reset)) return;
    p.loading = true;
    try {
      const res = await loadPhotos(reset ? undefined : p.cursor);
      page.current = { cursor: res.cursor, more: res.more, loading: false };
      setTiles((t) => (reset ? res.tiles : [...t, ...res.tiles]));
    } catch {
      p.loading = false;
    }
  }, []);

  // Each time the drawer opens: check the access (it may have changed in Settings) and refresh.
  useEffect(() => {
    if (!visible) return;
    getPhotoAccess().then((a) => {
      setAccess(a);
      if (a === 'all' || a === 'limited') loadMore(true);
    });
  }, [visible, loadMore]);

  // Fallback: the system picker (web, or when access is refused).
  const systemPicker = () =>
    onPick('system', async () => {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.[0]) throw new Error('canceled');
      const a = res.assets[0];
      return prepareImport(a.uri, a.width, a.height);
    });

  if (access === null) return <ActivityIndicator style={{ marginTop: 40 }} />;

  if (access === 'undetermined')
    return (
      <Notice
        icon="images-outline"
        title="Parcours tes photos ici"
        text="Autorise l'accès à tes photos pour les faire défiler pendant que tu construis. Elles restent sur ton téléphone : seules celles que tu colles au mur entrent dans ton cerveau."
        action="Autoriser l'accès"
        onAction={async () => {
          const a = await requestPhotoAccess();
          setAccess(a);
          if (a === 'all' || a === 'limited') loadMore(true);
        }}
      />
    );

  if (access === 'denied' || access === 'unavailable')
    return (
      <Notice
        icon="images-outline"
        title={access === 'denied' ? 'Accès aux photos refusé' : 'Choisis une image'}
        text={
          access === 'denied'
            ? 'Tu peux l’autoriser dans Réglages › Mindspace › Photos, ou choisir une image à la fois.'
            : 'Sur le web, choisis une image depuis ton ordinateur.'
        }
        action="Choisir une image"
        onAction={systemPicker}
        secondary={access === 'denied' ? 'Ouvrir les réglages' : undefined}
        onSecondary={() => Linking.openSettings().catch(() => {})}
      />
    );

  return (
    <FlatList
      data={tiles}
      keyExtractor={(t) => t.id}
      numColumns={cols}
      key={cols}
      contentContainerStyle={{ paddingBottom: 30 }}
      onEndReached={() => loadMore()}
      onEndReachedThreshold={1.5}
      initialNumToRender={24}
      windowSize={7}
      removeClippedSubviews
      ListHeaderComponent={
        access === 'limited' ? (
          <Pressable onPress={editPhotoSelection} style={styles.limited}>
            <Text style={styles.limitedText}>
              Mindspace ne voit qu’une partie de tes photos.{' '}
              <Text style={styles.link}>Gérer la sélection</Text>
            </Text>
          </Pressable>
        ) : undefined
      }
      ListEmptyComponent={<Text style={styles.empty}>Aucune photo pour l’instant.</Text>}
      renderItem={({ item }) => (
        <TileView
          uri={item.thumb}
          size={size}
          busy={busy === item.id}
          onPress={() => onPick(item.id, () => pickPhoto(item))}
        />
      )}
    />
  );
}

function SearchPage({
  width,
  busy,
  onPick,
}: {
  width: number;
  busy: string | null;
  onPick: PickFn;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'limit'>('idle');
  const state = useRef({ q: '', page: 1, more: false, loading: false });
  const abort = useRef<AbortController | null>(null);
  const cols = 3;
  const size = (width - GAP * cols) / cols;

  const run = useCallback(async (q: string, next = false) => {
    const s = state.current;
    if (!q.trim() || (next && (!s.more || s.loading))) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const page = next ? s.page + 1 : 1;
    s.loading = true;
    if (!next) setStatus('loading');
    try {
      const res = await searchImages(q.trim(), page, ctrl.signal);
      state.current = { q, page, more: res.more, loading: false };
      setResults((r) => (next ? [...r, ...res.results] : res.results));
      setStatus('idle');
    } catch (e) {
      s.loading = false;
      if ((e as Error).name === 'AbortError') return;
      // A later page failing (free limit reached…) keeps what is already shown: just stop there.
      if (next) {
        s.more = false;
        return;
      }
      setStatus((e as Error).message === 'limit' ? 'limit' : 'error');
    }
  }, []);
  /** More results only once the user actually scrolls (a short list would chain-load pages). */
  const scrolled = useRef(false);

  // Search as you type, after a short pause and from 2 letters (each request counts against
  // the free limit). The grid switches to "loading" at once, so it never says "nothing found"
  // while the search is still on its way.
  const ready = query.trim().length >= 2;
  useEffect(() => {
    if (!ready) {
      abort.current?.abort();
      setResults([]);
      setStatus('idle');
      return;
    }
    setStatus('loading');
    scrolled.current = false;
    const t = setTimeout(() => run(query), 500);
    return () => clearTimeout(t);
  }, [query, ready, run]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Chercher une image…"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          returnKeyType="search"
          onSubmitEditing={() => run(query)}
          autoCorrect={false}
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Effacer">
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {!ready ? (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} onPress={() => setQuery(s)} style={styles.chip}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
          <Text style={[label, styles.credit]}>{SEARCH_SOURCES}</Text>
        </View>
      ) : status === 'loading' ? (
        <SkeletonGrid cols={cols} size={size} />
      ) : status === 'error' || status === 'limit' ? (
        <Text style={styles.empty}>
          {status === 'limit'
            ? 'Beaucoup de recherches d’un coup : réessaie dans une minute.'
            : 'La recherche ne répond pas. Vérifie ta connexion.'}
        </Text>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(r) => r.id}
          numColumns={cols}
          key={cols}
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 30 }}
          onScrollBeginDrag={() => {
            scrolled.current = true;
          }}
          onEndReached={() => scrolled.current && run(state.current.q, true)}
          onEndReachedThreshold={0.8}
          ListEmptyComponent={<Text style={styles.empty}>Rien trouvé pour « {query} ».</Text>}
          renderItem={({ item }) => (
            <TileView
              uri={item.thumb}
              size={size}
              busy={busy === item.id}
              onPress={() => onPick(item.id, () => pickSearchResult(item))}
            />
          )}
        />
      )}
    </View>
  );
}

/** Pale tiles breathing while results are on their way: clearly "loading", never "broken". */
function SkeletonGrid({ cols, size }: { cols: number; size: number }) {
  const styles = useStyles(makeStyles);
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[styles.skeleton, { opacity: pulse }]}>
      {Array.from({ length: cols * 4 }, (_, i) => (
        <View key={i} style={[styles.skeletonTile, { width: size, height: size }]} />
      ))}
    </Animated.View>
  );
}

function Notice({
  icon,
  title,
  text,
  action,
  onAction,
  secondary,
  onSecondary,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  text: string;
  action: string;
  onAction: () => void;
  secondary?: string;
  onSecondary?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.notice}>
      <Ionicons name={icon} size={34} color={colors.ink} />
      <Text style={styles.noticeTitle}>{title}</Text>
      <Text style={styles.noticeText}>{text}</Text>
      <PrimaryButton big label={action} onPress={onAction} style={{ marginTop: 16 }} />
      {secondary && (
        <Pressable onPress={onSecondary} hitSlop={8} style={{ marginTop: 14 }}>
          <Text style={styles.link}>{secondary}</Text>
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,17,0.18)' },
    sheet: {
      position: 'absolute',
      bottom: 0,
      alignSelf: 'center',
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      overflow: 'hidden',
      paddingTop: 8,
    },
    grip: {
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.line,
      alignSelf: 'center',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    segment: {
      flexDirection: 'row',
      padding: 3,
      borderRadius: 999,
      backgroundColor: c.feed,
    },
    segTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, overflow: 'hidden' },
    segText: { fontSize: 14, fontWeight: '600', color: c.soft },
    segTextOn: { color: c.primaryText },
    tileBusy: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.35)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    limited: { paddingHorizontal: 14, paddingVertical: 10 },
    limitedText: { fontSize: 13, color: c.muted },
    link: { color: c.ink, fontWeight: '600', textDecorationLine: 'underline' },
    empty: { fontSize: 14, color: c.muted, textAlign: 'center', marginTop: 40, padding: 20 },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 14,
      marginBottom: 10,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: c.feed,
    },
    searchInput: { flex: 1, fontSize: 15, color: c.ink, paddingVertical: 10 },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    chipText: { fontSize: 14, color: c.ink },
    credit: { width: '100%', marginTop: 18 },
    skeleton: { flexDirection: 'row', flexWrap: 'wrap' },
    skeletonTile: { margin: GAP / 2, backgroundColor: c.feed },
    notice: { alignItems: 'center', paddingHorizontal: 28, paddingTop: 30 },
    noticeTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      marginTop: 12,
      letterSpacing: -0.3,
    },
    noticeText: {
      fontSize: 14,
      color: c.muted,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 20,
    },
  });
