import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { defaultBrain } from './data/mock';
import { Brain, Tile, TileFormat, Zone } from './types';

const KEY = 'mindspace.brain.v1';

const uid = () => Math.random().toString(36).slice(2, 10);

type BrainStore = {
  brain: Brain;
  ready: boolean;
  addTile: (zoneId: string, uri: string, format?: TileFormat) => void;
  updateTile: (zoneId: string, tile: Tile) => void;
  removeTile: (zoneId: string, tileId: string) => void;
  addZone: (name: string) => Zone;
  renameZone: (zoneId: string, name: string) => void;
  removeZone: (zoneId: string) => void;
};

const Ctx = createContext<BrainStore | null>(null);

export function BrainProvider({ children }: { children: React.ReactNode }) {
  const [brain, setBrain] = useState<Brain>(defaultBrain);
  const [ready, setReady] = useState(false);

  // Load once, then save on every change.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setBrain(JSON.parse(raw)))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(brain)).catch(() => {});
  }, [brain, ready]);

  const mapZone = useCallback(
    (zoneId: string, fn: (z: Zone) => Zone) =>
      setBrain((b) => ({ zones: b.zones.map((z) => (z.id === zoneId ? fn(z) : z)) })),
    [],
  );

  const value = useMemo<BrainStore>(
    () => ({
      brain,
      ready,
      addTile: (zoneId, uri, format = 'square') =>
        mapZone(zoneId, (z) => ({
          ...z,
          tiles: [{ id: uid(), uri, format, scale: 1, x: 0, y: 0 }, ...z.tiles],
        })),
      updateTile: (zoneId, tile) =>
        mapZone(zoneId, (z) => ({ ...z, tiles: z.tiles.map((t) => (t.id === tile.id ? tile : t)) })),
      removeTile: (zoneId, tileId) =>
        mapZone(zoneId, (z) => ({ ...z, tiles: z.tiles.filter((t) => t.id !== tileId) })),
      addZone: (name) => {
        const zone: Zone = { id: uid(), name, tiles: [] };
        setBrain((b) => ({ zones: [...b.zones, zone] }));
        return zone;
      },
      renameZone: (zoneId, name) => mapZone(zoneId, (z) => ({ ...z, name })),
      removeZone: (zoneId) => setBrain((b) => ({ zones: b.zones.filter((z) => z.id !== zoneId) })),
    }),
    [brain, ready, mapZone],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBrain() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBrain must be used inside BrainProvider');
  return v;
}

/** Lets a screen temporarily lock the horizontal swipe (e.g. while spinning the globe). */
export const PagerContext = createContext<{ setSwipeEnabled: (on: boolean) => void }>({
  setSwipeEnabled: () => {},
});
