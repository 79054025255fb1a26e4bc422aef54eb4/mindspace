/** Layers (src/layers.ts): « Devant » / « Derrière » only count images that really overlap. */
import { layerInfo, moveLayer } from '../layers';
import { itemOn } from './helpers';

const a = itemOn('north', 0, 1.5);
const far = itemOn('north', 2.5, 1.5); // same wall, does not touch a
const b = itemOn('north', 0.3, 1.6); // overlaps a
const other = itemOn('east', 0, 1.5); // another wall

describe('layers', () => {
  test('up: passes the next image it overlaps, not the far one', () => {
    const items = [a, far, b];
    expect(moveLayer(items, a.id, 'up').map((i) => i.id)).toEqual([far.id, b.id, a.id]);
  });

  test('down: goes under the previous overlapping image', () => {
    const items = [a, far, b];
    expect(moveLayer(items, b.id, 'down').map((i) => i.id)).toEqual([b.id, a.id, far.id]);
  });

  test('nothing to pass: the same array comes back', () => {
    const items = [a, far, other];
    expect(moveLayer(items, a.id, 'up')).toBe(items);
  });

  test('images on different walls never overlap', () => {
    expect(layerInfo([a, other], a.id)).toEqual({ above: 0, below: 0 });
    expect(layerInfo([a, b], a.id)).toEqual({ above: 1, below: 0 });
  });
});
