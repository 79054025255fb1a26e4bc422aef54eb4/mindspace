import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { label, type } from '../theme';
import { Crop, FULL_CROP, Item, itemRatio, Stroke } from '../types';
import { GlassButton, PrimaryButton, tap } from './Glass';
import { PosterImage } from './Poster';
import { Slider } from './Slider';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type Tool = 'crop' | 'erase';
type Size = { w: number; h: number };

/** Retouch an image before (or after) sticking it on a wall: free crop + eraser. */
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
  const [draft, setDraft] = useState<Item | null>(item);
  const [tool, setTool] = useState<Tool>('crop');
  const [stage, setStage] = useState<Size>({ w: 0, h: 0 });
  const [brush, setBrush] = useState(28);
  const [brushMode, setBrushMode] = useState<Stroke['mode']>('erase');
  useEffect(() => {
    setDraft(item);
    setTool('crop');
  }, [item]);

  if (!draft) return null;
  const strokes = draft.erase ?? [];
  const pick = (t: Tool) => {
    tap('select');
    setTool(t);
  };

  return (
    <Modal visible={!!item} animationType="fade" onRequestClose={onClose}>
      <View style={styles.screen}>
        <LinearGradient
          colors={['#FFFFFF', '#F1F2F6', '#E9ECF5']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.top}>
          <GlassButton label="Annuler" onPress={onClose} />
          <Text style={label}>Retouche</Text>
          <PrimaryButton label={isNew ? 'Placer ✦' : 'OK'} onPress={() => onSave(draft)} />
        </View>

        <Segment
          options={[
            { key: 'crop', label: 'Recadrer' },
            { key: 'erase', label: 'Gomme' },
          ]}
          value={tool}
          onChange={pick}
        />

        <View
          style={styles.stage}
          onLayout={(e) =>
            setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
          }
        >
          {stage.w > 0 &&
            (tool === 'crop' ? (
              <CropStage
                item={draft}
                stage={stage}
                onChange={(crop) => setDraft((d) => (d ? { ...d, crop } : d))}
              />
            ) : (
              <EraseStage
                item={draft}
                stage={stage}
                brush={brush}
                mode={brushMode}
                onBegin={(s) => setDraft((d) => (d ? { ...d, erase: [...(d.erase ?? []), s] } : d))}
                onUpdate={(s) =>
                  setDraft((d) => (d ? { ...d, erase: [...(d.erase ?? []).slice(0, -1), s] } : d))
                }
              />
            ))}
        </View>

        <Text style={[type.caption, styles.hint]}>
          {tool === 'crop'
            ? 'Tire les encoches pour recadrer · glisse le cadre pour le déplacer'
            : brushMode === 'erase'
              ? 'Passe le doigt pour effacer'
              : 'Passe le doigt pour faire revenir l’image'}
        </Text>
        {!!draft.credit && <Text style={[label, styles.credit]}>{draft.credit}</Text>}

        <View style={styles.controls}>
          {tool === 'crop' ? (
            <View style={styles.row}>
              <GlassButton
                label="Toute l’image"
                onPress={() => setDraft({ ...draft, crop: FULL_CROP })}
              />
            </View>
          ) : (
            <>
              <Segment
                small
                options={[
                  { key: 'erase', label: 'Effacer' },
                  { key: 'restore', label: 'Restaurer' },
                ]}
                value={brushMode}
                onChange={(m) => {
                  tap('select');
                  setBrushMode(m);
                }}
              />
              <View style={styles.slider}>
                <Slider label="Pinceau" value={brush} min={8} max={90} onChange={setBrush} />
              </View>
              <View style={styles.row}>
                <GlassButton
                  label="Annuler le trait"
                  onPress={() =>
                    strokes.length && setDraft({ ...draft, erase: strokes.slice(0, -1) })
                  }
                />
                <GlassButton
                  label="Tout restaurer"
                  onPress={() => strokes.length && setDraft({ ...draft, erase: [] })}
                />
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function Segment<T extends string>({
  options,
  value,
  onChange,
  small,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  small?: boolean;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => (
        <Pressable
          key={o.key}
          onPress={() => onChange(o.key)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === o.key }}
          style={[styles.segTab, small && styles.segTabSmall]}
        >
          {value === o.key && (
            <LinearGradient
              colors={['#3A3D45', '#16171B', '#0B0B0D']}
              style={[StyleSheet.absoluteFill, { borderRadius: 999 }]}
            />
          )}
          <Text style={[styles.segText, value === o.key && styles.segTextOn]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ——— Crop ———

/** Room around the picture so the notches stay easy to grab at its edges. */
const PAD = 24;
/** How far from a side (in screen points) a finger still grabs its notch. */
const GRAB = 30;

type Edge = 'left' | 'right' | 'top' | 'bottom' | 'move';

/**
 * The whole picture, the part outside the crop veiled. Four notches, one per side, each moves
 * freely; dragging inside moves the frame. The frame can never leave the picture.
 */
function CropStage({
  item,
  stage,
  onChange,
}: {
  item: Item;
  stage: Size;
  onChange: (c: Crop) => void;
}) {
  const k = Math.min((stage.w - 2 * PAD) / item.imgW, (stage.h - 2 * PAD) / item.imgH);
  const dw = item.imgW * k;
  const dh = item.imgH * k;
  const c = item.crop;
  const L = c.x * dw;
  const R = (c.x + c.w) * dw;
  const T = c.y * dh;
  const B = (c.y + c.h) * dh;

  const live = useRef({ c, dw, dh, onChange });
  live.current = { c, dw, dh, onChange };
  const start = useRef<{ edge: Edge; crop: Crop } | null>(null);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { c: cr, dw: w, dh: h } = live.current;
          const x = e.nativeEvent.locationX - PAD;
          const y = e.nativeEvent.locationY - PAD;
          const l = cr.x * w;
          const r = (cr.x + cr.w) * w;
          const t = cr.y * h;
          const b = (cr.y + cr.h) * h;
          const inV = y > t - GRAB && y < b + GRAB;
          const inH = x > l - GRAB && x < r + GRAB;
          const near: [Edge, number][] = [
            ['left', inV ? Math.abs(x - l) : Infinity],
            ['right', inV ? Math.abs(x - r) : Infinity],
            ['top', inH ? Math.abs(y - t) : Infinity],
            ['bottom', inH ? Math.abs(y - b) : Infinity],
          ];
          near.sort((a, b2) => a[1] - b2[1]);
          let edge: Edge | null = near[0][1] < GRAB ? near[0][0] : null;
          if (!edge && x > l && x < r && y > t && y < b) edge = 'move';
          start.current = edge ? { edge, crop: cr } : null;
          if (edge) tap('select');
        },
        onPanResponderMove: (_, g) => {
          const s = start.current;
          if (!s) return;
          const { dw: w, dh: h, onChange: set } = live.current;
          const o = s.crop;
          const dx = g.dx / w;
          const dy = g.dy / h;
          // Never smaller than ~44 points on screen, so it can always be grabbed again.
          const minW = Math.min(1, 44 / w);
          const minH = Math.min(1, 44 / h);
          const n = { ...o };
          if (s.edge === 'move') {
            n.x = clamp(o.x + dx, 0, 1 - o.w);
            n.y = clamp(o.y + dy, 0, 1 - o.h);
          } else if (s.edge === 'left') {
            n.x = clamp(o.x + dx, 0, o.x + o.w - minW);
            n.w = o.x + o.w - n.x;
          } else if (s.edge === 'right') {
            n.w = clamp(o.w + dx, minW, 1 - o.x);
          } else if (s.edge === 'top') {
            n.y = clamp(o.y + dy, 0, o.y + o.h - minH);
            n.h = o.y + o.h - n.y;
          } else {
            n.h = clamp(o.h + dy, minH, 1 - o.y);
          }
          set(n);
        },
        onPanResponderRelease: () => {
          start.current = null;
        },
      }),
    []
  );

  const veil = (x: number, y: number, w: number, h: number) => (
    <View
      style={[styles.veil, { left: x, top: y, width: Math.max(0, w), height: Math.max(0, h) }]}
    />
  );
  const notch = (x: number, y: number, vertical: boolean) => (
    <View
      style={[
        styles.notch,
        vertical
          ? { left: x - 3, top: y - 18, width: 6, height: 36 }
          : { left: x - 18, top: y - 3, width: 36, height: 6 },
      ]}
    />
  );

  return (
    <View style={{ width: dw + 2 * PAD, height: dh + 2 * PAD }} {...responder.panHandlers}>
      <View pointerEvents="none" style={{ position: 'absolute', left: PAD, top: PAD }}>
        <PosterImage item={item} width={dw} crop={FULL_CROP} />
        {veil(0, 0, dw, T)}
        {veil(0, B, dw, dh - B)}
        {veil(0, T, L, B - T)}
        {veil(R, T, dw - R, B - T)}
        <View style={[styles.frame, { left: L, top: T, width: R - L, height: B - T }]}>
          {[1, 2].map((i) => (
            <React.Fragment key={i}>
              <View
                style={[styles.third, { left: `${(i * 100) / 3}%`, top: 0, bottom: 0, width: 1 }]}
              />
              <View
                style={[styles.third, { top: `${(i * 100) / 3}%`, left: 0, right: 0, height: 1 }]}
              />
            </React.Fragment>
          ))}
        </View>
        {notch((L + R) / 2, T, false)}
        {notch((L + R) / 2, B, false)}
        {notch(L, (T + B) / 2, true)}
        {notch(R, (T + B) / 2, true)}
      </View>
    </View>
  );
}

// ——— Eraser ———

/**
 * The cropped picture as big as possible on a checkerboard (so holes show). The finger paints
 * strokes; they are stored in source-image pixels, so they stay put when you re-crop.
 */
function EraseStage({
  item,
  stage,
  brush,
  mode,
  onBegin,
  onUpdate,
}: {
  item: Item;
  stage: Size;
  /** Brush diameter in screen points. */
  brush: number;
  mode: Stroke['mode'];
  onBegin: (s: Stroke) => void;
  onUpdate: (s: Stroke) => void;
}) {
  const r = itemRatio(item);
  const dw = Math.min(stage.w - 32, (stage.h - 32) * r);
  const dh = dw / r;
  /** Screen points per source-image pixel. */
  const scale = dw / (item.crop.w * item.imgW);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const checkId = `chk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const live = useRef({ item, scale, brush, mode, onBegin, onUpdate });
  live.current = { item, scale, brush, mode, onBegin, onUpdate };
  const cur = useRef<{ stroke: Stroke; x0: number; y0: number; lx: number; ly: number } | null>(
    null
  );

  const responder = useMemo(() => {
    const toImg = (x: number, y: number) => {
      const { item: it, scale: s } = live.current;
      return [it.crop.x * it.imgW + x / s, it.crop.y * it.imgH + y / s];
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const l = live.current;
        const x = e.nativeEvent.locationX;
        const y = e.nativeEvent.locationY;
        const stroke: Stroke = { mode: l.mode, size: l.brush / l.scale, points: toImg(x, y) };
        cur.current = { stroke, x0: x, y0: y, lx: x, ly: y };
        setCursor({ x, y });
        l.onBegin(stroke);
      },
      onPanResponderMove: (_, g) => {
        const c = cur.current;
        if (!c) return;
        const x = c.x0 + g.dx;
        const y = c.y0 + g.dy;
        setCursor({ x, y });
        if (Math.hypot(x - c.lx, y - c.ly) < 2) return;
        c.lx = x;
        c.ly = y;
        c.stroke = { ...c.stroke, points: [...c.stroke.points, ...toImg(x, y)] };
        live.current.onUpdate(c.stroke);
      },
      onPanResponderRelease: () => {
        cur.current = null;
        setCursor(null);
      },
      onPanResponderTerminate: () => {
        cur.current = null;
        setCursor(null);
      },
    });
  }, []);

  return (
    <View style={{ width: dw, height: dh }} {...responder.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={dw} height={dh} style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern id={checkId} width={16} height={16} patternUnits="userSpaceOnUse">
              <Rect width={16} height={16} fill="#FFFFFF" />
              <Rect width={8} height={8} fill="#E4E7EE" />
              <Rect x={8} y={8} width={8} height={8} fill="#E4E7EE" />
            </Pattern>
          </Defs>
          <Rect width={dw} height={dh} fill={`url(#${checkId})`} />
        </Svg>
        <PosterImage item={item} width={dw} />
        {cursor && (
          <View
            style={[
              styles.cursor,
              {
                left: cursor.x - brush / 2,
                top: cursor.y - brush / 2,
                width: brush,
                height: brush,
                borderRadius: brush / 2,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F2F6', paddingTop: 60, paddingBottom: 36 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: 8 },
  hint: { textAlign: 'center', marginTop: 4, paddingHorizontal: 24 },
  credit: { textAlign: 'center', marginTop: 6, paddingHorizontal: 24 },
  controls: { alignItems: 'center', gap: 12, marginTop: 14, paddingHorizontal: 16 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  slider: { alignSelf: 'stretch', maxWidth: 420, width: '100%', marginHorizontal: 'auto' },
  segment: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginTop: 14,
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(20,30,60,0.07)',
  },
  segTab: { paddingHorizontal: 20, paddingVertical: 9, borderRadius: 999, overflow: 'hidden' },
  segTabSmall: { paddingHorizontal: 16, paddingVertical: 7 },
  segText: { fontSize: 14, fontWeight: '600', color: '#5A606B' },
  segTextOn: { color: '#fff' },
  veil: { position: 'absolute', backgroundColor: 'rgba(12,14,22,0.55)' },
  frame: { position: 'absolute', borderWidth: 2, borderColor: '#FFFFFF' },
  third: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.45)' },
  notch: {
    position: 'absolute',
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  cursor: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(91,124,255,0.18)',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 0 },
  },
});
