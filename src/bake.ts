import { Platform } from 'react-native';
import { Item } from './types';

/** Short fingerprint of everything that shapes a retouched poster (picture, crop, strokes). */
export function bakeKey(it: Item): string {
  let h = 2166136261;
  const mix = (n: number) => {
    h ^= Math.round(n * 10) | 0;
    h = Math.imul(h, 16777619);
  };
  for (let i = 0; i < it.uri.length; i++) mix(it.uri.charCodeAt(i) / 10);
  const c = it.crop;
  [c.x, c.y, c.w, c.h, c.rot ?? 0].forEach((n) => mix(n * 1000));
  for (const s of it.erase ?? []) {
    mix(s.mode === 'erase' ? 1 : 2);
    mix(s.size);
    s.points.forEach(mix);
  }
  return (h >>> 0).toString(36);
}

/** A retouched (erased) poster that has no up-to-date baked picture yet. */
export const needsBake = (it: Item) =>
  Platform.OS !== 'web' && !!it.erase?.length && it.baked?.key !== bakeKey(it);
