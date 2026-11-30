import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { cornerRadii } from '../cut';
import { colors, type } from '../theme';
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

/** The image as it will appear in the room: cut shape + crop. `outline` draws a selection ring. */
export function CutPreview({ item, width, outline }: { item: Item; width: number; outline?: boolean }) {
  const height = width / formatRatio[item.format];
  const r = cornerRadii(item.shape, width, height);
  const radii = {
    borderTopLeftRadius: r.tl,
    borderTopRightRadius: r.tr,
    borderBottomRightRadius: r.br,
    borderBottomLeftRadius: r.bl,
  };
  const pic = (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: colors.line, ...radii }}>
      <Image
        source={{ uri: item.uri }}
        resizeMode="cover"
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateX: item.x * width }, { translateY: item.y * height }, { scale: item.scale }] },
        ]}
      />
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
        backgroundColor: colors.ink,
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
    [],
  );

  if (!draft) return null;

  const chips = <T extends string>(opts: { key: T; label: string }[], current: T, pick: (k: T) => void) => (
    <View style={styles.row}>
      {opts.map((o) => (
        <Pressable key={o.key} onPress={() => pick(o.key)} style={[styles.chip, current === o.key && styles.chipOn]}>
          <Text style={[styles.chipText, current === o.key && styles.chipTextOn]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Modal visible={!!item} animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.link}>Annuler</Text>
          </Pressable>
          <Text style={type.heading}>Découper</Text>
          <Pressable onPress={() => onSave(draft)} hitSlop={12}>
            <Text style={[styles.link, { fontWeight: '700' }]}>{isNew ? 'Placer' : 'OK'}</Text>
          </Pressable>
        </View>

        <View style={styles.stage}>
          <View {...responder.panHandlers}>
            <CutPreview item={draft} width={frameW} />
          </View>
          <Text style={[type.caption, { marginTop: 14 }]}>Glisse pour déplacer · pince pour zoomer</Text>
        </View>

        <View style={styles.controls}>
          {chips(SHAPES, draft.shape, (shape) => set({ shape }))}
          {chips(FORMATS, draft.format, (format) => set({ format }))}
          <View style={styles.row}>
            <Pressable style={styles.round} onPress={() => set({ scale: draft.scale - 0.25 })}>
              <Text style={styles.roundText}>−</Text>
            </Pressable>
            <Pressable style={styles.round} onPress={() => set({ scale: 1, x: 0, y: 0 })}>
              <Text style={[styles.roundText, { fontSize: 13 }]}>1:1</Text>
            </Pressable>
            <Pressable style={styles.round} onPress={() => set({ scale: draft.scale + 0.25 })}>
              <Text style={styles.roundText}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingTop: 60, paddingBottom: 40 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24 },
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
