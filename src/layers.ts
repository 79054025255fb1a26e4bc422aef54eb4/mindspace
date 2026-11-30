/**
 * Stacking order of the images on the walls. The brain's `items` array IS the order: later =
 * on top. Moving an image one layer up / down only counts the images it actually overlaps,
 * so every tap shows a change (jumping above a far-away image would do nothing visible).
 */
import { Item, itemRatio } from './types';

/** Do two images overlap on the wall? (Images on different walls never do: each stays on its own.) */
export function overlaps(a: Item, b: Item) {
  if (a.wall !== b.wall) return false;
  const ahw = (a.size * itemRatio(a)) / 2;
  const bhw = (b.size * itemRatio(b)) / 2;
  return Math.abs(a.u - b.u) < ahw + bhw && Math.abs(a.v - b.v) < a.size / 2 + b.size / 2;
}

/** How many overlapping images are above and below this one. */
export function layerInfo(items: Item[], id: string) {
  const i = items.findIndex((it) => it.id === id);
  if (i < 0) return { above: 0, below: 0 };
  const me = items[i];
  let above = 0;
  let below = 0;
  items.forEach((it, j) => {
    if (j === i || !overlaps(me, it)) return;
    if (j > i) above++;
    else below++;
  });
  return { above, below };
}

/**
 * Moves an image just above the next image it overlaps (`up`), or just below the previous one
 * (`down`). Returns the same array when there is nothing to pass.
 */
export function moveLayer(items: Item[], id: string, dir: 'up' | 'down'): Item[] {
  const i = items.findIndex((it) => it.id === id);
  if (i < 0) return items;
  const me = items[i];
  const rest = items.filter((_, j) => j !== i);
  if (dir === 'up') {
    for (let j = i + 1; j < items.length; j++)
      // In `rest` that image now sits at j - 1: insert right after it, at j.
      if (overlaps(me, items[j])) return [...rest.slice(0, j), me, ...rest.slice(j)];
  } else {
    for (let j = i - 1; j >= 0; j--)
      if (overlaps(me, items[j])) return [...rest.slice(0, j), me, ...rest.slice(j)];
  }
  return items;
}
