import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Defs, Line, Path, Pattern, Polygon, Rect } from 'react-native-svg';
import {
  cropOf,
  fitInside,
  Frame,
  frameCorners,
  frameInside,
  frameOf,
  toFrame,
  toImage,
} from '../crop';
import { caption, Palette, label } from '../theme';
import { useStyles, useTheme } from '../ThemeContext';
import { Crop, FULL_CROP, Item, itemRatio, Stroke } from '../types';
import { GlassButton, PillFill, PrimaryButton, tap } from './Glass';
import { PosterImage } from './Poster';
import { Slider } from './Slider';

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
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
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
        <LinearGradient colors={colors.editorBg} style={StyleSheet.absoluteFill} />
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

        <Text style={[caption, styles.hint]}>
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
  const styles = useStyles(makeStyles);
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
          {value === o.key && <PillFill />}
          <Text style={[styles.segText, value === o.key && styles.segTextOn]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ——— Crop ———

/** Room around the picture: the notches stay easy to grab, and the rotate handle fits above. */
const PAD = 50;
/** How far from a side (in screen points) a finger still grabs its notch. */
const GRAB = 30;
/** Rotate handle: distance above the frame's top side, and its size. */
const HANDLE_GAP = 30;
const HANDLE = 32;
/** Rotation snaps to straight angles when this close (radians, ~3°). */
const SNAP = 0.05;
const VEIL = 'rgba(12,14,22,0.55)';

type Edge = 'left' | 'right' | 'top' | 'bottom' | 'move' | 'rotate';

/**
 * The whole picture with the crop frame on top, the rest veiled. Four notches, one per side,
 * move each side freely; dragging inside moves the frame; the round handle above it turns it
 * (Canva-style, snapping to straight). The frame can never leave the picture: when turning
 * pushes a corner out, it shrinks to stay inside.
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
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const { imgW, imgH } = item;
  const k = Math.min((stage.w - 2 * PAD) / imgW, (stage.h - 2 * PAD) / imgH);
  const dw = imgW * k;
  const dh = imgH * k;
  const f = frameOf(item);
  /** Image pixels → screen points in this stage. */
  const S = (p: [number, number]) => [PAD + p[0] * k, PAD + p[1] * k] as const;
  const corners = frameCorners(f).map(S);
  const mid = (i: number, j: number) =>
    [(corners[i][0] + corners[j][0]) / 2, (corners[i][1] + corners[j][1]) / 2] as const;
  // Up, in screen space, for the frame (its rotation applied).
  const up = [Math.sin(f.rot), -Math.cos(f.rot)] as const;
  const top = mid(0, 1);
  const handle = [top[0] + up[0] * HANDLE_GAP, top[1] + up[1] * HANDLE_GAP] as const;
  const [turning, setTurning] = useState(false);

  const live = useRef({ item, f, k, handle, onChange });
  live.current = { item, f, k, handle, onChange };
  const start = useRef<{ edge: Edge; frame: Frame } | null>(null);

  const responder = useMemo(() => {
    const commit = (n: Frame) => {
      const { item: it, onChange: set } = live.current;
      set(cropOf(n, it.imgW, it.imgH));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { f: fr, k: kk, handle: hd } = live.current;
        const sx = e.nativeEvent.locationX;
        const sy = e.nativeEvent.locationY;
        let edge: Edge | null = null;
        if (Math.hypot(sx - hd[0], sy - hd[1]) < HANDLE) edge = 'rotate';
        else {
          const [lx, ly] = toFrame(fr, (sx - PAD) / kk, (sy - PAD) / kk);
          const g = GRAB / kk;
          const hx = fr.w / 2;
          const hy = fr.h / 2;
          const inV = Math.abs(ly) < hy + g;
          const inH = Math.abs(lx) < hx + g;
          const near: [Edge, number][] = [
            ['left', inV ? Math.abs(lx + hx) : Infinity],
            ['right', inV ? Math.abs(lx - hx) : Infinity],
            ['top', inH ? Math.abs(ly + hy) : Infinity],
            ['bottom', inH ? Math.abs(ly - hy) : Infinity],
          ];
          near.sort((a, b2) => a[1] - b2[1]);
          if (near[0][1] < g) edge = near[0][0];
          else if (Math.abs(lx) < hx && Math.abs(ly) < hy) edge = 'move';
        }
        start.current = edge ? { edge, frame: fr } : null;
        if (edge) tap('select');
        if (edge === 'rotate') setTurning(true);
      },
      onPanResponderMove: (e, g) => {
        const st = start.current;
        if (!st) return;
        const { item: it, k: kk } = live.current;
        const o = st.frame;
        if (st.edge === 'rotate') {
          // Angle of the finger around the frame's center; the handle sits "up" (−90°).
          const fx = (e.nativeEvent.locationX - PAD) / kk;
          const fy = (e.nativeEvent.locationY - PAD) / kk;
          let rot = Math.atan2(fy - o.cy, fx - o.cx) + Math.PI / 2;
          rot = Math.atan2(Math.sin(rot), Math.cos(rot));
          const straight = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
          if (Math.abs(rot - straight) < SNAP) rot = straight;
          commit(fitInside({ ...o, rot }, it.imgW, it.imgH));
          return;
        }
        // Finger delta in image pixels, then along the frame's own axes.
        const dx = g.dx / kk;
        const dy = g.dy / kk;
        const c = Math.cos(o.rot);
        const sn = Math.sin(o.rot);
        const ldx = dx * c + dy * sn;
        const ldy = -dx * sn + dy * c;
        const minW = 44 / kk;
        const minH = 44 / kk;
        const shape = (t: number): Frame => {
          if (st.edge === 'move') return { ...o, cx: o.cx + dx * t, cy: o.cy + dy * t };
          let { w, h } = o;
          let sx = 0;
          let sy = 0;
          if (st.edge === 'left') {
            const d = Math.min(ldx * t, o.w - minW);
            w = o.w - d;
            sx = d / 2;
          } else if (st.edge === 'right') {
            const d = Math.max(ldx * t, minW - o.w);
            w = o.w + d;
            sx = d / 2;
          } else if (st.edge === 'top') {
            const d = Math.min(ldy * t, o.h - minH);
            h = o.h - d;
            sy = d / 2;
          } else {
            const d = Math.max(ldy * t, minH - o.h);
            h = o.h + d;
            sy = d / 2;
          }
          // The center moves by half the change, along the frame's axes.
          const [cx, cy] = toImage(o, sx, sy);
          return { ...o, w, h, cx, cy };
        };
        // Go as far as the finger while the frame stays on the photo.
        let n = shape(1);
        if (!frameInside(n, it.imgW, it.imgH)) {
          let lo = 0;
          let hi = 1;
          for (let i = 0; i < 14; i++) {
            const m = (lo + hi) / 2;
            if (frameInside(shape(m), it.imgW, it.imgH)) lo = m;
            else hi = m;
          }
          n = shape(lo);
        }
        commit(n);
      },
      onPanResponderRelease: () => {
        start.current = null;
        setTurning(false);
      },
      onPanResponderTerminate: () => {
        start.current = null;
        setTurning(false);
      },
    });
  }, []);

  const poly = corners.map((p) => `${p[0]},${p[1]}`).join(' ');
  const veil =
    `M${PAD} ${PAD}h${dw}v${dh}h${-dw}Z` + `M${corners.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`;
  const lerp = (p: readonly number[], q: readonly number[], t: number) =>
    [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as const;
  // Notches: short bars along each side, at its middle.
  const notch = (i: number, j: number) => {
    const m = mid(i, j);
    const len = Math.hypot(corners[j][0] - corners[i][0], corners[j][1] - corners[i][1]) || 1;
    const ux = (corners[j][0] - corners[i][0]) / len;
    const uy = (corners[j][1] - corners[i][1]) / len;
    return { x1: m[0] - ux * 17, y1: m[1] - uy * 17, x2: m[0] + ux * 17, y2: m[1] + uy * 17 };
  };
  const deg = Math.round((f.rot * 180) / Math.PI);

  return (
    <View style={{ width: dw + 2 * PAD, height: dh + 2 * PAD }} {...responder.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', left: PAD, top: PAD }}>
          <PosterImage item={item} width={dw} crop={FULL_CROP} />
        </View>
        <Svg width={dw + 2 * PAD} height={dh + 2 * PAD} style={StyleSheet.absoluteFill}>
          <Path d={veil} fill={VEIL} fillRule="evenodd" />
          {[1 / 3, 2 / 3].map((t) => (
            <React.Fragment key={t}>
              <Line
                {...seg(lerp(corners[0], corners[1], t), lerp(corners[3], corners[2], t))}
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1}
              />
              <Line
                {...seg(lerp(corners[0], corners[3], t), lerp(corners[1], corners[2], t))}
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={1}
              />
            </React.Fragment>
          ))}
          <Polygon points={poly} fill="none" stroke="#FFFFFF" strokeWidth={2} />
          {[
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
          ].map(([i, j]) => (
            <React.Fragment key={i}>
              <Line
                {...notch(i, j)}
                stroke="rgba(0,0,0,0.25)"
                strokeWidth={8}
                strokeLinecap="round"
              />
              <Line {...notch(i, j)} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" />
            </React.Fragment>
          ))}
          <Line
            x1={top[0]}
            y1={top[1]}
            x2={handle[0]}
            y2={handle[1]}
            stroke="#FFFFFF"
            strokeWidth={1.5}
          />
        </Svg>
        <View
          style={[
            styles.rotate,
            {
              left: handle[0] - HANDLE / 2,
              top: handle[1] - HANDLE / 2,
              width: HANDLE,
              height: HANDLE,
            },
          ]}
        >
          <Ionicons name="sync" size={17} color={colors.ink} />
        </View>
        {turning && (
          <View style={[styles.angle, { left: handle[0] - 26, top: handle[1] - HANDLE - 14 }]}>
            <Text style={styles.angleText}>{deg}°</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const seg = (p: readonly number[], q: readonly number[]) => ({
  x1: p[0],
  y1: p[1],
  x2: q[0],
  y2: q[1],
});

// ——— Eraser ———

/**
 * The cropped picture as big as possible on a checkerboard (so holes show). The finger paints
 * strokes anywhere on the stage, even starting outside the picture (handy to round off a
 * corner in one sweep). Strokes are stored in source-image pixels, so they stay put when you
 * re-crop or turn the frame.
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
  const styles = useStyles(makeStyles);
  const r = itemRatio(item);
  const dw = Math.min(stage.w - 48, (stage.h - 48) * r);
  const dh = dw / r;
  // The picture is centered on the stage; the whole stage takes touches.
  const ox = (stage.w - dw) / 2;
  const oy = (stage.h - dh) / 2;
  const frame = frameOf(item);
  /** Screen points per source-image pixel. */
  const scale = dw / frame.w;
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const checkId = `chk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const live = useRef({ frame, scale, ox, oy, dw, dh, brush, mode, onBegin, onUpdate });
  live.current = { frame, scale, ox, oy, dw, dh, brush, mode, onBegin, onUpdate };
  const cur = useRef<{ stroke: Stroke; x0: number; y0: number; lx: number; ly: number } | null>(
    null
  );

  const responder = useMemo(() => {
    /** Stage point → source-image pixels (through the crop frame, rotation included). */
    const toImg = (x: number, y: number) => {
      const l = live.current;
      return toImage(
        l.frame,
        (x - l.ox - l.dw / 2) / l.scale,
        (y - l.oy - l.dh / 2) / l.scale
      ) as number[];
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
    <View style={{ width: stage.w, height: stage.h }} {...responder.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', left: ox, top: oy, width: dw, height: dh }}>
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
          <View style={[StyleSheet.absoluteFill, styles.eraseEdge]} />
        </View>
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

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg, paddingTop: 60, paddingBottom: 36 },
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
      backgroundColor: c.field,
    },
    segTab: { paddingHorizontal: 20, paddingVertical: 9, borderRadius: 999, overflow: 'hidden' },
    segTabSmall: { paddingHorizontal: 16, paddingVertical: 7 },
    segText: { fontSize: 14, fontWeight: '600', color: c.soft },
    segTextOn: { color: c.primaryText },
    rotate: {
      position: 'absolute',
      borderRadius: 999,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
    },
    angle: {
      position: 'absolute',
      width: 52,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: 'rgba(12,14,22,0.75)',
      alignItems: 'center',
    },
    angleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    eraseEdge: { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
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
