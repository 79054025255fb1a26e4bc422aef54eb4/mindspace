import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { colors, radius, type } from '../theme';
import { Tile, TileFormat, formatRatio } from '../types';
import { TileView } from './TileView';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const limit = (s: number) => (s - 1) / 2;

const touchDistance = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  if (!a || !b) return 0;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
};

const FORMATS: { key: TileFormat; label: string }[] = [
  { key: 'portrait', label: 'Portrait' },
  { key: 'square', label: 'Carré' },
  { key: 'landscape', label: 'Paysage' },
];

type Props = {
  tile: Tile | null;
  onClose: () => void;
  onSave: (tile: Tile) => void;
  onDelete: (tile: Tile) => void;
};

/** Full-screen crop editor: drag to move, pinch (or +/−) to zoom, pick a format. */
export function TileEditor({ tile, onClose, onSave, onDelete }: Props) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [draft, setDraft] = useState<Tile | null>(tile);
  useEffect(() => setDraft(tile), [tile]);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const start = useRef({ x: 0, y: 0, scale: 1, dist: 0 });

  const frameW = useMemo(() => {
    if (!draft) return 0;
    const maxW = Math.min(screenW - 48, 520);
    const maxH = screenH * 0.55;
    return Math.min(maxW, maxH * formatRatio[draft.format]);
  }, [draft, screenW, screenH]);
  const frameH = draft ? frameW / formatRatio[draft.format] : 0;
  const sizeRef = useRef({ w: frameW, h: frameH });
  sizeRef.current = { w: frameW, h: frameH };

  const set = (patch: Partial<Tile>) =>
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
            if (s.dist === 0) s.dist = dist; // second finger just landed
            set({ scale: s.scale * (dist / s.dist) });
          } else {
            const { w, h } = sizeRef.current;
            set({ x: s.x + g.dx / w, y: s.y + g.dy / h });
          }
        },
      }),
    [],
  );

  if (!draft) return null;

  return (
    <Modal visible={!!tile} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.link}>Annuler</Text>
          </Pressable>
          <Text style={type.heading}>Recadrer</Text>
          <Pressable onPress={() => onSave(draft)} hitSlop={12}>
            <Text style={[styles.link, styles.strong]}>OK</Text>
          </Pressable>
        </View>

        <View style={styles.stage}>
          <View {...responder.panHandlers}>
            <TileView tile={draft} width={frameW} style={styles.editing} />
          </View>
          <Text style={[type.caption, { marginTop: 14 }]}>Glisse pour déplacer · pince pour zoomer</Text>
        </View>

        <View style={styles.controls}>
          <View style={styles.row}>
            {FORMATS.map((f) => (
              <Pressable
                key={f.key}
                onPress={() => set({ format: f.key })}
                style={[styles.chip, draft.format === f.key && styles.chipOn]}
              >
                <Text style={[styles.chipText, draft.format === f.key && styles.chipTextOn]}>{f.label}</Text>
              </Pressable>
            ))}
          </View>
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
          <Pressable onPress={() => onDelete(draft)} hitSlop={12}>
            <Text style={styles.danger}>Retirer de ma tête</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.bg, paddingTop: 60, paddingBottom: 40 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24 },
  link: { fontSize: 16, color: colors.ink },
  strong: { fontWeight: '700' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  editing: { borderRadius: radius.sm },
  controls: { alignItems: 'center', gap: 18 },
  row: { flexDirection: 'row', gap: 10 },
  chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, color: colors.ink },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  roundText: { fontSize: 22, color: colors.ink },
  danger: { color: '#C0392B', fontSize: 15 },
});
