import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { formatAgo, formatCount, useSocial } from '../social';
import { Palette, accent, label, radius } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { Person } from '../types';
import { BrainView } from './BrainView';
import { tap } from './Glass';
import { CommentsSheet } from './CommentsSheet';

/** How many comments are previewed under a post. */
const PREVIEW = 2;

/**
 * A brain shown like an Instagram post: pseudo + place on top, the room you can look around in,
 * then like / comment / share / save, the description and a preview of the comments.
 * When `active` is false (off-screen in the feed) the room is static: no tilt, no animation loop.
 */
export function BrainPost({
  person,
  width,
  height = Math.round(width * 1.25),
  rounded,
  active = true,
  onOpen,
}: {
  person: Person;
  width: number;
  /** Height of the room. Defaults to a 4:5 portrait, like a feed photo. */
  height?: number;
  rounded?: boolean;
  active?: boolean;
  onOpen?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const social = useSocial();
  const liked = social.isLiked(person.id);
  const saved = social.isSaved(person.id);
  const comments = social.commentsOf(person);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [fullCaption, setFullCaption] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Hearts popping where you double-tapped (several can be on screen at once). */
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  const likeByDoubleTap = (x: number, y: number) => {
    // Like Instagram: a double tap only ever likes, it never un-likes.
    tap('medium');
    if (!liked) social.toggleLike(person.id);
    const id = Date.now() + Math.random();
    setHearts((h) => [...h, { id, x, y }]);
  };

  const share = async () => {
    const message = `Viens dans la tête de ${person.name} sur Mindspace`;
    try {
      if (Platform.OS === 'web') throw new Error('web');
      await Share.share({ message });
    } catch {
      try {
        await navigator.clipboard?.writeText(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      } catch {}
    }
  };

  return (
    <View style={{ width }}>
      <View style={styles.meta}>
        <View style={styles.avatar}>
          <Text style={styles.initial}>{person.name[0].toUpperCase()}</Text>
          <View style={styles.live} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{person.name}</Text>
          <Text style={styles.place}>{person.place}</Text>
        </View>
        <Text style={styles.ago}>{formatAgo(person.hoursAgo)}</Text>
      </View>

      <View style={[styles.room, { width, height }, rounded && styles.roomRounded]}>
        <BrainView
          brain={person.brain}
          width={width}
          height={height}
          mode="feed"
          live={active}
          onPress={onOpen}
          onDoubleTap={likeByDoubleTap}
        />
        {hearts.map((h) => (
          <HeartBurst
            key={h.id}
            x={h.x}
            y={h.y}
            onDone={() => setHearts((all) => all.filter((o) => o.id !== h.id))}
          />
        ))}
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText}>360°</Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.actions}>
          <Action
            icon={liked ? 'heart' : 'heart-outline'}
            color={liked ? '#FF3B5C' : colors.ink}
            label={liked ? 'Je n’aime plus' : 'J’aime'}
            pop
            onPress={() => {
              tap(liked ? 'light' : 'medium');
              social.toggleLike(person.id);
            }}
          />
          <Action
            icon="chatbubble-outline"
            label="Commenter"
            onPress={() => setCommentsOpen(true)}
          />
          <Action icon="paper-plane-outline" label="Partager" onPress={share} />
          <View style={{ flex: 1 }} />
          {copied && <Text style={[label, { marginRight: 8 }]}>Lien copié</Text>}
          <Action
            icon={saved ? 'bookmark' : 'bookmark-outline'}
            label={saved ? 'Retirer des enregistrements' : 'Enregistrer'}
            pop
            onPress={() => {
              tap('select');
              social.toggleSave(person.id);
            }}
          />
        </View>

        <Text style={styles.likes}>{formatCount(person.likes + (liked ? 1 : 0))} j’aime</Text>

        <Text
          style={styles.caption}
          numberOfLines={fullCaption ? undefined : 2}
          onPress={() => setFullCaption((f) => !f)}
        >
          <Text style={styles.bold}>{person.name} </Text>
          {person.caption}
        </Text>

        {person.commentSetting === 'off' ? (
          <Text style={styles.muted}>Commentaires désactivés</Text>
        ) : (
          <>
            {comments.length > PREVIEW && (
              <Pressable onPress={() => setCommentsOpen(true)} hitSlop={6}>
                <Text style={styles.muted}>Voir les {comments.length} commentaires</Text>
              </Pressable>
            )}
            {comments.slice(-PREVIEW).map((c) => (
              <Text key={c.id} style={styles.comment} numberOfLines={1}>
                <Text style={styles.bold}>{c.author} </Text>
                {c.text}
              </Text>
            ))}
            <Pressable onPress={() => setCommentsOpen(true)} hitSlop={6}>
              <Text style={styles.muted}>
                {person.commentSetting === 'followers'
                  ? 'Commentaires réservés à ses abonnés'
                  : 'Ajouter un commentaire…'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <CommentsSheet person={commentsOpen ? person : null} onClose={() => setCommentsOpen(false)} />
    </View>
  );
}

const HEART = 96;

/** The big heart of a double tap: pops with a bounce, floats up a little and fades. */
function HeartBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const [v] = useState(() => new Animated.Value(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    Animated.sequence([
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 14 }),
      Animated.delay(380),
      Animated.timing(v, { toValue: 2, duration: 260, useNativeDriver: true }),
    ]).start(() => done.current());
  }, [v]);
  // Slightly tilted, like a sticker slapped on.
  const [tilt] = useState(() => `${Math.round(Math.random() * 30 - 15)}deg`);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - HEART / 2,
        top: y - HEART / 2,
        opacity: v.interpolate({ inputRange: [0, 0.2, 1, 2], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, -60] }) },
          { scale: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.2, 1, 0.8] }) },
          { rotate: tilt },
        ],
      }}
    >
      <Ionicons
        name="heart"
        size={HEART}
        color="#FF3B5C"
        style={{
          textShadowColor: 'rgba(0,0,0,0.18)',
          textShadowRadius: 12,
          textShadowOffset: { width: 0, height: 4 },
        }}
      />
    </Animated.View>
  );
}

/** One icon of the action row; `pop` makes it bounce when toggled (like, save). */
function Action({
  icon,
  label: a11y,
  color,
  pop,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  color?: string;
  pop?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const s = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={8}
      onPressIn={() =>
        Animated.spring(s, { toValue: 0.85, useNativeDriver: true, speed: 50 }).start()
      }
      onPressOut={() =>
        Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 14 }).start()
      }
      onPress={() => {
        if (pop) {
          s.setValue(1.3);
          Animated.spring(s, {
            toValue: 1,
            useNativeDriver: true,
            speed: 18,
            bounciness: 16,
          }).start();
        }
        onPress();
      }}
      style={styles.action}
    >
      <Animated.View style={{ transform: [{ scale: s }] }}>
        <Ionicons name={icon} size={26} color={color ?? colors.ink} />
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingBottom: 10,
    },
    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    initial: { fontSize: 14, fontWeight: '700', color: c.ink },
    live: {
      position: 'absolute',
      right: -1,
      bottom: -1,
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: accent,
      borderWidth: 2,
      borderColor: c.feed,
    },
    name: { fontSize: 15, fontWeight: '600', color: c.ink },
    place: { ...label, marginTop: 2 },
    room: { overflow: 'hidden', backgroundColor: '#F2F2F0' },
    roomRounded: {
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    badge: {
      position: 'absolute',
      top: 12,
      right: 12,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.78)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(20,30,60,0.12)',
    },
    // Sits on the (always white) room: always dark text.
    badgeText: { ...label, fontSize: 9.5, color: '#111111' },
    body: { paddingHorizontal: 14, paddingTop: 6, gap: 5 },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginLeft: -2 },
    action: { paddingVertical: 4 },
    ago: { fontSize: 13, color: c.muted },
    likes: { fontSize: 14, fontWeight: '700', color: c.ink },
    caption: { fontSize: 14, lineHeight: 19, color: c.ink },
    bold: { fontWeight: '700' },
    comment: { fontSize: 14, lineHeight: 19, color: c.ink },
    muted: { fontSize: 14, color: c.muted },
  });
