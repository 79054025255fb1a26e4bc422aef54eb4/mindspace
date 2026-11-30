import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeGesture } from 'react-native-gesture-handler';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { defaultBrain } from './data/mock';
import { clampOnWall, wallHit } from './scene';
import { Brain, Item, RoomSize } from './types';

// v3: brains are 360° rooms; positions are around the room center.
// This branch keeps its own key: the "Version 0.0.1" branch stores a different image
// format (free crop + eraser) under 'mindspace.brain.v3', and must never be read or
// overwritten from here.
const KEY = 'mindspace.brain.v3.perf';

export const uid = () => Math.random().toString(36).slice(2, 10);

type BrainStore = {
  brain: Brain;
  ready: boolean;
  setSize: (size: RoomSize) => void;
  addItem: (item: Item) => void;
  updateItem: (item: Item) => void;
  removeItem: (id: string) => void;
};

const Ctx = createContext<BrainStore | null>(null);

/** Images used to float freely (`pos`); now they are stuck on walls. Move old ones to the wall behind them. */
function migrate(b: Brain): Brain {
  return {
    ...b,
    items: b.items.map((raw) => {
      const it = raw as Item & { pos?: [number, number, number] };
      if (it.wall || !it.pos) return it;
      const { pos, ...rest } = it;
      const { wall, u } = wallHit(b, Math.atan2(pos[0], -pos[2]));
      return clampOnWall(b, { ...rest, wall, u, v: pos[1] });
    }),
  };
}

export function BrainProvider({ children }: { children: React.ReactNode }) {
  const [brain, setBrain] = useState<Brain>(defaultBrain);
  const [ready, setReady] = useState(false);

  // Load once, then save on every change.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setBrain(migrate({ ...defaultBrain, ...JSON.parse(raw) })))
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
      setSize: (size) => setBrain((b) => ({ size, items: b.items.map((i) => clampOnWall({ ...b, size }, i)) })),
      addItem: (item) => setBrain((b) => ({ ...b, items: [...b.items, item] })),
      updateItem: (item) =>
        setBrain((b) => ({ ...b, items: b.items.map((i) => (i.id === item.id ? clampOnWall(b, item) : i)) })),
      removeItem: (id) => setBrain((b) => ({ ...b, items: b.items.filter((i) => i.id !== id) })),
    }),
    [brain, ready],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBrain() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBrain must be used inside BrainProvider');
  return v;
}

/**
 * The horizontal pager.
 * - `pagerGesture`: brain gestures `block` it, so the pager waits for them to fail
 *   (no React state change when a finger lands on a brain).
 * - `setSwipeEnabled`: lets a screen lock the swipe (the globe, still on PanResponder).
 */
export const PagerContext = createContext<{
  setSwipeEnabled: (on: boolean) => void;
  page: number;
  pagerGesture?: NativeGesture;
}>({
  setSwipeEnabled: () => {},
  page: 1,
});
