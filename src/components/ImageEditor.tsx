import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import {
  GestureResponderEvent,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { cornerRadii } from '../cut';
import { PrimaryButton, GlassButton, GlassIcon } from './Glass';
import { colors, label, type } from '../theme';
import { CutShape, Format, formatRatio, Item } from '../types';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const limit = (s: number) => (s - 1) / 2;
const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

const FORMATS: { key: Format; label: string }[] = [
  { key: 'portrait', label: 'Portrait' },
  { key: 'square', label: 'Carré' },
  { key: 'landscape', label: 'Paysage' },
];

const SHAPES: { key: CutShape; label: string }[] = [
  { key: 'rect', label: 'Droit' },
  { key: 'rounded', label: 'Arrondi' },
  { key: 'round', label: 'Rond' },
  { key: 'arch', label: 'Arche' },
];

/** What you see before an image has arrived: a pale pearl, then the image fades in. */
const PEARL = '#EEF0F5';
const IMAGE_FADE = { duration: 260, effect: 'cross-dissolve' } as const;

/**
 * The image as it will appear in the brain: cut shape + crop.
 * `gloss` adds the Aero sheen, `outline` a glowing white ring for the selection.
 */
export function CutPreview({
  item,
  width,
  outline,
  gloss,
}: {
  item: Item;
  width: number;
  outline?: boolean;
  gloss?: boolean;
}) {
  const height = width / formatRatio[item.format];
  const r = cornerRadii(item.shape, width, height);
  const radii = {
    borderTopLeftRadius: r.tl,
    borderTopRightRadius: r.tr,
    borderBottomRightRadius: r.br,
    borderBottomLeftRadius: r.bl,
  };
  const pic = (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: PEARL, ...radii }}>
      <Image
        source={{ uri: item.uri }}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={IMAGE_FADE}
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { translateX: item.x * width },
              { translateY: item.y * height },
              { scale: item.scale },
            ],
          },
        ]}
      />
      {gloss && (
        <LinearGradient
          colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']}
          locations={[0, 0.42, 0.43]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      )}
      {gloss && <View style={[StyleSheet.absoluteFill, radii, styles.edge]} pointerEvents="none" />}
    </View>
  );
  if (!outline) return pic;
  const o = 3;
  const grow = (v: number) => (v ? v + o : 0);
  return (
    <View
      style={{
        margin: -o,
        padding: o,
        backgroundColor: '#FFFFFF',
        shadowColor: '#5B7CFF',
        shadowOpacity: 0.8,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 0 },
        borderTopLeftRadius: grow(r.tl),
        borderTopRightRadius: grow(r.tr),
        borderBottomRightRadius: grow(r.br),
        borderBottomLeftRadius: grow(r.bl),
      }}
    >
      {pic}
    </View>
  );
}

/** Crop + cut out an image: drag to move, pinch or +/− to zoom, pick a format and a shape. */
export function ImageEditor({
  item,
  isNew,
  onClose,
  onSave,
}: {
  item: Item | null;
  isNew?: boolean;
  onClose: () => void;
  onSave: (item: Item) => void;
}) {
  const { width: sw, height: sh } = useWindowDimensions();
  const [draft, setDraft] = useState<Item | null>(item);
  useEffect(() => setDraft(item), [item]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const start = useRef({ x: 0, y: 0, scale: 1, dist: 0 });

  const frameW = draft ? Math.min(sw - 48, 480, sh * 0.48 * formatRatio[draft.format]) : 0;
  const frameH = draft ? frameW / formatRatio[draft.format] : 0;
  const size = useRef({ w: frameW, h: frameH });
  size.current = { w: frameW, h: frameH };

  const set = (patch: Partial<Item>) =>
    setDraft((d) => {
      if (!d) return d;
      const n = { ...d, ...patch };
      n.scale = clamp(n.scale, 1, 4);
      n.x = clamp(n.x, -limit(n.scale), limit(n.scale));
      n.y = clamp(n.y, -limit(n.scale), limit(n.scale));
      return n;
    });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const d = draftRef.current!;
          start.current = { x: d.x, y: d.y, scale: d.scale, dist: touchDistance(e) };
        },
        onPanResponderMove: (e, g) => {
          const s = start.current;
          const dist = touchDistance(e);
          if (dist > 0) {
            if (s.dist === 0) s.dist = dist;
            set({ scale: s.scale * (dist / s.dist) });
          } else {
            set({ x: s.x + g.dx / size.current.w, y: s.y + g.dy / size.current.h });
          }
        },
      }),
    []
  );

  if (!draft) return null;

  const chips = <T extends string>(
    opts: { key: T; label: string }[],
    current: T,
    pick: (k: T) => void
  ) => (
    <View style={styles.row}>
      {opts.map((o) => (
        <GlassButton
          key={o.key}
          label={o.label}
          active={current === o.key}
          onPress={() => pick(o.key)}
        />
      ))}
    </View>
  );

  return (
    <Modal visible={!!item} animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <LinearGradient
          colors={['#FFFFFF', '#F1F2F6', '#E9ECF5']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.top}>
          <GlassButton label="Annuler" onPress={onClose} />
          <Text style={label}>Découpe</Text>
          <PrimaryButton label={isNew ? 'Placer ✦' : 'OK'} onPress={() => onSave(draft)} />
        </View>

        <View style={styles.stage}>
          <View {...responder.panHandlers}>
            <CutPreview item={draft} width={frameW} gloss />
          </View>
          <Text style={[type.caption, { marginTop: 14 }]}>
            Glisse pour déplacer · pince pour zoomer
          </Text>
          {!!draft.credit && (
            <Text style={[label, { marginTop: 8, textAlign: 'center' }]}>{draft.credit}</Text>
          )}
        </View>

        <View style={styles.controls}>
          {chips(SHAPES, draft.shape, (shape) => set({ shape }))}
          {chips(FORMATS, draft.format, (format) => set({ format }))}
          <View style={styles.row}>
            <GlassIcon
              icon="−"
              label="Dézoomer"
              onPress={() => set({ scale: draft.scale - 0.25 })}
            />
            <GlassIcon
              icon="⟲"
              label="Réinitialiser"
              onPress={() => set({ scale: 1, x: 0, y: 0 })}
            />
            <GlassIcon icon="+" label="Zoomer" onPress={() => set({ scale: draft.scale + 0.25 })} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  edge: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)' },
  screen: { flex: 1, backgroundColor: '#F1F2F6', paddingTop: 60, paddingBottom: 40 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  link: { fontSize: 16, color: colors.ink },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  controls: { alignItems: 'center', gap: 14 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, color: colors.ink },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  round: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  roundText: { fontSize: 22, color: colors.ink },
});
