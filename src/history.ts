/**
 * Undo / redo for building a brain. Every change made by the person (add, move, resize, turn,
 * layers, retouch, remove, room size) is a step; quick changes to the same thing in a row (a
 * slider being dragged, an image nudged several times) are one step, so « Annuler » undoes what
 * you meant, not one pixel of a slider. Kept in memory for the session, 50 steps at most.
 *
 * Work done in the background (light wall copies, baked retouched pictures) and the place on
 * the map are not steps: they are carried over when going back or forward.
 */
import { bakeKey } from './bake';
import { Brain } from './types';

export type History = { past: Brain[]; future: Brain[]; lastKey: string | null; lastAt: number };

export const MAX_STEPS = 50;
/** Changes to the same thing closer than this (ms) are one step. */
export const MERGE_MS = 800;

export const emptyHistory = (): History => ({ past: [], future: [], lastKey: null, lastAt: 0 });

/** Before a change: remember the brain as it was (unless it continues the last change). */
export function record(h: History, before: Brain, key: string, now: number): History {
  if (key === h.lastKey && now - h.lastAt < MERGE_MS) return { ...h, lastAt: now, future: [] };
  return {
    past: [...h.past, before].slice(-MAX_STEPS),
    future: [],
    lastKey: key,
    lastAt: now,
  };
}

/** `target` with what the background work and the map added to `current` meanwhile. */
export function keepDerived(target: Brain, current: Brain): Brain {
  const byId = new Map(current.items.map((i) => [i.id, i]));
  return {
    ...target,
    place: current.place,
    items: target.items.map((it) => {
      const now = byId.get(it.id);
      if (!now || now.uri !== it.uri) return it;
      return {
        ...it,
        wallUri: it.wallUri ?? now.wallUri,
        baked: now.baked && now.baked.key === bakeKey(it) ? now.baked : it.baked,
      };
    }),
  };
}

export function undo(h: History, current: Brain): { h: History; brain: Brain } | null {
  const prev = h.past[h.past.length - 1];
  if (!prev) return null;
  return {
    h: { past: h.past.slice(0, -1), future: [current, ...h.future], lastKey: null, lastAt: 0 },
    brain: keepDerived(prev, current),
  };
}

export function redo(h: History, current: Brain): { h: History; brain: Brain } | null {
  const next = h.future[0];
  if (!next) return null;
  return {
    h: { past: [...h.past, current], future: h.future.slice(1), lastKey: null, lastAt: 0 },
    brain: keepDerived(next, current),
  };
}
