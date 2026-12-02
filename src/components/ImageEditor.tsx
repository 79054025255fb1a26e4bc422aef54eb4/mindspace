import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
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
/** `touch-action: none` (web only): the page does not scroll or zoom under the fingers. */
const NO_BROWSER_GESTURES = { touchAction: 'none' } as unknown as ViewStyle;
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
                onAbort={() =>
                  setDraft((d) => (d ? { ...d, erase: (d.erase ?? []).slice(0, -1) } : d))
                }
              />
            ))}
        </View>

        <Text style={[caption, styles.hint]}>
          {tool === 'crop'
            ? 'Tire les bords pour recadrer.'
            : brushMode === 'erase'
              ? 'Passe le doigt pour effacer. Pince pour zoomer.'
              : 'Passe le doigt pour restaurer. Pince pour zoomer.'}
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

/** How far the eraser view can zoom in (two fingers). */
const ZOOM_MAX = 6;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * The cropped picture as big as possible on a checkerboard (so holes show). One finger paints
 * strokes anywhere on the stage, even starting outside the picture (handy to round off a
 * corner in one sweep). Two fingers zoom and move the view for the details (the stroke the
 * first finger had started is dropped). Strokes are stored in source-image pixels, so they stay
 * put when you re-crop or turn the frame.
 */
function EraseStage({
  item,
  stage,
  brush,
  mode,
  onBegin,
  onUpdate,
  onAbort,
}: {
  item: Item;
  stage: Size;
  /** Brush diameter in screen points (the same on screen whatever the zoom). */
  brush: number;
  mode: Stroke['mode'];
  onBegin: (s: Stroke) => void;
  onUpdate: (s: Stroke) => void;
  /** Drops the stroke just begun (a second finger came: it was a zoom, not a stroke). */
  onAbort: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const r = itemRatio(item);
  const fw = Math.min(stage.w - 48, (stage.h - 48) * r);
  const fh = fw / r;
  /**
   * The view: zoom and where the picture's top-left corner is on the stage. The picture is
   * DRAWN at `view` (sharp); while two fingers zoom, it only follows them with a transform (no
   * redraw: redrawing the picture and its eraser mask up to ×6 at every move made it stutter),
   * and is drawn sharp again at the new zoom when the fingers leave.
   */
  const [view, setView] = useState({ z: 1, x: (stage.w - fw) / 2, y: (stage.h - fh) / 2 });
  /** Where the view really is right now (ahead of `view` during a zoom). */
  const now = useRef(view);
  const dw = fw * view.z;
  const dh = fh * view.z;
  const frame = frameOf(item);
  const checkId = `chk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // The transform that takes the picture drawn at `view` to where `now` is.
  const [move] = useState(() => ({
    x: new Animated.Value(0),
    y: new Animated.Value(0),
    s: new Animated.Value(1),
  }));
  const follow = (v: { z: number; x: number; y: number }) => {
    now.current = v;
    const drawn = live.current.drawn;
    move.x.setValue(v.x - drawn.x);
    move.y.setValue(v.y - drawn.y);
    move.s.setValue(v.z / drawn.z);
  };
  // Once drawn sharp at the new view, the transform goes back to nothing (same frame).
  useLayoutEffect(() => {
    now.current = view;
    move.x.setValue(0);
    move.y.setValue(0);
    move.s.setValue(1);
  }, [view, move]);
  // The brush ring follows the finger without re-rendering.
  const [ring] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [ringOn, setRingOn] = useState(false);

  const fit = () => setView({ z: 1, x: (stage.w - fw) / 2, y: (stage.h - fh) / 2 });

  const live = useRef({
    frame,
    drawn: view,
    fw,
    fh,
    stage,
    brush,
    mode,
    onBegin,
    onUpdate,
    onAbort,
  });
  live.current = { frame, drawn: view, fw, fh, stage, brush, mode, onBegin, onUpdate, onAbort };
  /** Stroke updates are sent at most once per frame (each one redraws the eraser mask). */
  const pending = useRef<number | null>(null);
  const cur = useRef<{ stroke: Stroke; lx: number; ly: number } | null>(null);
  /** Page position of the stage's top-left corner (to read every finger in stage points). */
  const origin = useRef({ x: 0, y: 0 });
  const pinch = useRef<{ d: number; z: number; px: number; py: number } | null>(null);
  /** Once two fingers touched, no painting until all fingers are up. */
  const zooming = useRef(false);

  const responder = useMemo(() => {
    /** Stage point → source-image pixels (through the zoom, the crop frame, its rotation). */
    /** Screen points per source-image pixel, at the current zoom. */
    const scaleNow = () => (live.current.fw * now.current.z) / live.current.frame.w;
    const toImg = (x: number, y: number) => {
      const l = live.current;
      const v = now.current;
      const w = l.fw * v.z;
      const h = l.fh * v.z;
      const k = scaleNow();
      return toImage(l.frame, (x - v.x - w / 2) / k, (y - v.y - h / 2) / k) as number[];
    };
    const flush = () => {
      if (pending.current !== null) cancelAnimationFrame(pending.current);
      pending.current = null;
      if (cur.current) live.current.onUpdate(cur.current.stroke);
    };
    type T = { pageX: number; pageY: number };
    const pts = (touches: readonly T[]) =>
      touches.map((t) => ({ x: t.pageX - origin.current.x, y: t.pageY - origin.current.y }));
    const startPinch = (p: { x: number; y: number }[]) => {
      const v = now.current;
      const mx = (p[0].x + p[1].x) / 2;
      const my = (p[0].y + p[1].y) / 2;
      pinch.current = {
        d: Math.max(1, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)),
        z: v.z,
        // The picture point under the fingers, in unzoomed picture points.
        px: (mx - v.x) / v.z,
        py: (my - v.y) / v.z,
      };
    };
    /** Fingers up: last bit of stroke sent, and the zoomed picture drawn sharp. */
    const end = () => {
      flush();
      cur.current = null;
      pinch.current = null;
      if (zooming.current) setView(now.current);
      zooming.current = false;
      setRingOn(false);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const n = e.nativeEvent;
        origin.current = { x: n.pageX - n.locationX, y: n.pageY - n.locationY };
        zooming.current = false;
        pinch.current = null;
        if (n.touches.length > 1) {
          zooming.current = true;
          startPinch(pts(n.touches));
          return;
        }
        const l = live.current;
        const x = n.locationX;
        const y = n.locationY;
        const stroke: Stroke = { mode: l.mode, size: l.brush / scaleNow(), points: toImg(x, y) };
        cur.current = { stroke, lx: x, ly: y };
        ring.setValue({ x, y });
        setRingOn(true);
        l.onBegin(stroke);
      },
      onPanResponderMove: (e) => {
        const touches = e.nativeEvent.touches;
        if (touches.length > 1 || zooming.current) {
          // Two fingers: zoom around the point between them, and follow them.
          if (!zooming.current) {
            zooming.current = true;
            if (pending.current !== null) cancelAnimationFrame(pending.current);
            pending.current = null;
            if (cur.current) live.current.onAbort();
            cur.current = null;
            setRingOn(false);
          }
          if (touches.length < 2) {
            pinch.current = null; // one finger left: wait until it is lifted
            return;
          }
          const p = pts(touches);
          if (!pinch.current) startPinch(p);
          const pc = pinch.current!;
          const l = live.current;
          const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          const z = clamp((pc.z * d) / pc.d, 1, ZOOM_MAX);
          const mx = (p[0].x + p[1].x) / 2;
          const my = (p[0].y + p[1].y) / 2;
          // Keep the picture point that was under the fingers under them, but never lose the
          // picture: at least a third of the view still shows it.
          const w = l.fw * z;
          const h = l.fh * z;
          const keepX = l.stage.w / 3;
          const keepY = l.stage.h / 3;
          follow({
            z,
            x: clamp(mx - pc.px * z, keepX - w, l.stage.w - keepX),
            y: clamp(my - pc.py * z, keepY - h, l.stage.h - keepY),
          });
          return;
        }
        const c = cur.current;
        if (!c) return;
        const t = pts(touches)[0] ?? { x: c.lx, y: c.ly };
        ring.setValue(t);
        if (Math.hypot(t.x - c.lx, t.y - c.ly) < 2) return;
        c.lx = t.x;
        c.ly = t.y;
        c.stroke = { ...c.stroke, points: [...c.stroke.points, ...toImg(t.x, t.y)] };
        if (pending.current === null) pending.current = requestAnimationFrame(flush);
      },
      onPanResponderRelease: () => end(),
      onPanResponderTerminate: () => end(),
    });
  }, []);

  return (
    <View
      // On the web, the browser must not take two fingers for a page zoom.
      style={[{ width: stage.w, height: stage.h, overflow: 'hidden' }, NO_BROWSER_GESTURES]}
      {...responder.panHandlers}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={{
            position: 'absolute',
            left: view.x,
            top: view.y,
            width: dw,
            height: dh,
            transformOrigin: [0, 0, 0],
            transform: [{ translateX: move.x }, { translateY: move.y }, { scale: move.s }],
          }}
        >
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
        </Animated.View>
        {ringOn && (
          <Animated.View
            style={[
              styles.cursor,
              {
                left: -brush / 2,
                top: -brush / 2,
                width: brush,
                height: brush,
                borderRadius: brush / 2,
                transform: ring.getTranslateTransform(),
              },
            ]}
          />
        )}
      </View>
      {view.z > 1.01 && (
        <Pressable
          onPress={() => {
            tap('select');
            fit();
          }}
          accessibilityLabel="Voir toute l’image"
          style={styles.zoomChip}
        >
          <Ionicons name="contract-outline" size={14} color={colors.ink} />
          <Text style={styles.zoomText}>{`×${view.z.toFixed(1)} · Vue entière`}</Text>
        </Pressable>
      )}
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
    zoomChip: {
      position: 'absolute',
      top: 8,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    zoomText: { fontSize: 12, fontWeight: '600', color: c.ink },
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
