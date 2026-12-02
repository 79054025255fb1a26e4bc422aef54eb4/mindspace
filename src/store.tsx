import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeGesture } from 'react-native-gesture-handler';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { defaultBrain } from './data/mock';
import { bakeKey } from './bake';
import { emptyHistory, record, redo, undo } from './history';
import { moveLayer } from './layers';
import { clamp, clampOnWall, wallHit } from './scene';
import { Brain, Item, RoomSize, LAYOUT, roomDims, roomDimsV1, MyPlace } from './types';

// v3: brains are 360° rooms; positions are around the room center.
const KEY = 'mindspace.brain.v3';

export const uid = () => Math.random().toString(36).slice(2, 10);

type BrainStore = {
  brain: Brain;
  ready: boolean;
  setSize: (size: RoomSize) => void;
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  removeItem: (id: string) => void;
  /** One layer up / down among the images it overlaps (see layers.ts). */
  moveLayer: (id: string, dir: 'up' | 'down') => void;
  /** Attaches a wall copy made in the background (the item may have changed meanwhile). */
  updateWallUri: (id: string, wallUri: string) => void;
  /** Where my brain says it is (see place.ts). */
  setPlace: (place: MyPlace) => void;
  /** Attaches a baked picture, only if the item still looks like what was captured. */
  setBaked: (id: string, baked: { uri: string; key: string }) => void;
  /** Undo / redo the last changes made while building (see history.ts). */
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

const Ctx = createContext<BrainStore | null>(null);

type LegacyItem = Item & {
  pos?: [number, number, number];
  format?: 'portrait' | 'square' | 'landscape';
  scale?: number;
  x?: number;
  y?: number;
};

const LEGACY_RATIO = { portrait: 3 / 4, square: 1, landscape: 16 / 9 };

/**
 * Old crop (fixed format + zoom + offset of a "cover" image) → free crop of the source image.
 * The offset moved the image inside the frame, so the visible window moves the other way.
 */
function legacyCrop(it: LegacyItem) {
  const frame = LEGACY_RATIO[it.format ?? 'square'];
  const img = it.imgW / it.imgH;
  const scale = Math.max(1, it.scale ?? 1);
  const w = Math.min(1, frame / img) / scale;
  const h = Math.min(1, img / frame) / scale;
  const cx = 0.5 - (it.x ?? 0) * w;
  const cy = 0.5 - (it.y ?? 0) * h;
  return {
    x: clamp(cx - w / 2, 0, 1 - w),
    y: clamp(cy - h / 2, 0, 1 - h),
    w,
    h,
  };
}

/** Brings brains saved by older versions up to date. */
function migrate(b: Brain): Brain {
  // Rooms got smaller (layout 2): scale positions and sizes so the arrangement stays the same.
  const old = (b.layout ?? 1) < LAYOUT ? roomDimsV1[b.size] : null;
  const now = roomDims[b.size];
  const kx = old ? now.w / old.w : 1;
  const ky = old ? now.h / old.h : 1;
  return {
    ...b,
    layout: LAYOUT,
    items: b.items.map((raw) => {
      let it = raw as LegacyItem;
      // Images used to float freely (`pos`); now they are stuck on walls.
      if (!it.wall && it.pos) {
        const { pos, ...rest } = it;
        const { wall, u } = wallHit(b, Math.atan2(pos[0], -pos[2]));
        it = { ...rest, wall, u, v: pos[1] };
      }
      // Fixed formats and shapes were replaced by a free crop (+ the eraser).
      if (!it.crop) {
        const { format: _f, scale: _s, x: _x, y: _y, ...rest } = it;
        delete (rest as { shape?: unknown }).shape;
        it = { ...rest, crop: legacyCrop(it) };
      }
      if (old) it = { ...it, u: it.u * kx, v: it.v * ky, size: it.size * ky };
      return clampOnWall(b, it);
    }),
  };
}

export function BrainProvider({ children }: { children: React.ReactNode }) {
  const [brain, setBrain] = useState<Brain>(defaultBrain);
  const [ready, setReady] = useState(false);
  /** The brain as it is right now (ahead of React state when several changes come at once). */
  const now = useRef(brain);
  now.current = brain;
  const history = useRef(emptyHistory());
  /** Bumped when the history changes, so the ↶ ↷ buttons know. */
  const [, setVersion] = useState(0);

  /** A change made by the person: a step that « Annuler » can undo. */
  const edit = (key: string, change: (b: Brain) => Brain) => {
    const before = now.current;
    const next = change(before);
    if (next === before) return;
    history.current = record(history.current, before, key, Date.now());
    now.current = next;
    setBrain(next);
    setVersion((v) => v + 1);
  };
  const travel = (step: typeof undo) => {
    const r = step(history.current, now.current);
    if (!r) return;
    history.current = r.h;
    now.current = r.brain;
    setBrain(r.brain);
    setVersion((v) => v + 1);
  };

  // Load once, then save on every change.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        // No `layout` saved = made for the old, bigger rooms.
        setBrain(migrate({ ...defaultBrain, ...saved, layout: saved.layout ?? 1 }));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(brain)).catch(() => {});
  }, [brain, ready]);

  const value = useMemo<BrainStore>(
    () => ({
      brain,
      ready,
      // Changing the room size keeps every image on its wall, nudged back inside if needed.
      setSize: (size) =>
        edit('size', (b) =>
          b.size === size
            ? b
            : { ...b, size, items: b.items.map((i) => clampOnWall({ ...b, size }, i)) }
        ),
      addItem: (item) => edit(`add:${item.id}`, (b) => ({ ...b, items: [...b.items, item] })),
      updateItem: (item) =>
        edit(`item:${item.id}`, (b) => ({
          ...b,
          items: b.items.map((i) => (i.id === item.id ? clampOnWall(b, item) : i)),
        })),
      removeItem: (id) =>
        edit(`remove:${id}`, (b) => ({ ...b, items: b.items.filter((i) => i.id !== id) })),
      moveLayer: (id, dir) =>
        edit(`layer:${id}:${dir}`, (b) => {
          const items = moveLayer(b.items, id, dir);
          return items === b.items ? b : { ...b, items };
        }),
      undo: () => travel(undo),
      redo: () => travel(redo),
      canUndo: history.current.past.length > 0,
      canRedo: history.current.future.length > 0,
      setPlace: (place) => setBrain((b) => ({ ...b, place })),
      setBaked: (id, baked) =>
        setBrain((b) => ({
          ...b,
          items: b.items.map((i) =>
            i.id === id && bakeKey(i) === baked.key ? { ...i, baked } : i
          ),
        })),
      updateWallUri: (id, wallUri) =>
        setBrain((b) => ({
          ...b,
          items: b.items.map((i) => (i.id === id ? { ...i, wallUri } : i)),
        })),
    }),
    [brain, ready]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBrain() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBrain must be used inside BrainProvider');
  return v;
}

/**
 * The page swiper (Monde | Accueil | Cerveau) and its native gesture. A gesture that must win
 * over the page swipe (looking around a room, spinning the globe, a slider) passes it as
 * `block`: the pages then wait for that gesture to fail, decided natively, with no glitch.
 */
export const PagerContext = createContext<{ page: number; gesture?: NativeGesture }>({ page: 1 });
