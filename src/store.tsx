import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { defaultBrain } from './data/mock';
import { Brain, Item, RoomSize } from './types';

const KEY = 'mindspace.brain.v2';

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

export function BrainProvider({ children }: { children: React.ReactNode }) {
  const [brain, setBrain] = useState<Brain>(defaultBrain);
  const [ready, setReady] = useState(false);

  // Load once, then save on every change.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        // Older saves had a room color: drop it, the room is always white now.
        const { size, items } = JSON.parse(raw) as Brain;
        setBrain({ size, items });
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
      setSize: (size) => setBrain((b) => ({ ...b, size })),
      addItem: (item) => setBrain((b) => ({ ...b, items: [...b.items, item] })),
      updateItem: (item) => setBrain((b) => ({ ...b, items: b.items.map((i) => (i.id === item.id ? item : i)) })),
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

/** Lets a screen temporarily lock the horizontal swipe (e.g. while turning a 3D view). */
export const PagerContext = createContext<{ setSwipeEnabled: (on: boolean) => void }>({
  setSwipeEnabled: () => {},
});
