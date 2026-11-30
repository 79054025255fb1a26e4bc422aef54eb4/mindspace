import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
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
  requestPhotoAccess,
  Tile,
} from '../photos';
import { Palette, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { PrimaryButton, tap } from './Glass';

const GAP = 2;

/**
 * Drawer to add an image while you build: your photos, recent first, scroll for older ones.
 * (The built-in image search is paused: free sources did not look good enough.)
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
  const [busy, setBusy] = useState<string | null>(null);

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
          <Text style={styles.title}>Mes photos</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
        </View>
        <PhotosPage width={sheetW} busy={busy} onPick={pick} visible={visible} />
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
    title: { fontSize: 17, fontWeight: '700', color: c.ink, letterSpacing: -0.3 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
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
