/** Undo / redo (src/history.ts). */
import { emptyHistory, keepDerived, MAX_STEPS, MERGE_MS, record, redo, undo } from '../history';
import { Brain } from '../types';
import { brainOf, itemOn } from './helpers';

const a = itemOn('north', 0, 1.5);
const b0 = brainOf('M');
const b1: Brain = { ...b0, items: [a] };
const b2: Brain = { ...b1, items: [{ ...a, u: 1 }] };

describe('history', () => {
  test('undo goes back one step, redo comes back', () => {
    let h = record(emptyHistory(), b0, 'add:a', 0);
    h = record(h, b1, 'item:a', 5000);
    const u = undo(h, b2)!;
    expect(u.brain.items[0].u).toBe(0);
    const u2 = undo(u.h, u.brain)!;
    expect(u2.brain.items).toHaveLength(0);
    expect(undo(u2.h, u2.brain)).toBeNull();
    const r = redo(u2.h, u2.brain)!;
    expect(r.brain.items).toHaveLength(1);
  });

  test('quick changes to the same image are one step (a slider being dragged)', () => {
    let h = emptyHistory();
    for (let t = 0; t < 2000; t += 50) h = record(h, b1, 'item:a', t);
    expect(h.past).toHaveLength(1);
    // A pause, or another image: a new step.
    h = record(h, b1, 'item:a', 2000 + MERGE_MS + 1);
    h = record(h, b1, 'item:b', 2000 + MERGE_MS + 2);
    expect(h.past).toHaveLength(3);
  });

  test('a new change after undoing forgets what could be redone', () => {
    let h = record(emptyHistory(), b0, 'add:a', 0);
    const u = undo(h, b1)!;
    h = record(u.h, u.brain, 'size', 10_000);
    expect(redo(h, b0)).toBeNull();
  });

  test('at most 50 steps are kept', () => {
    let h = emptyHistory();
    for (let i = 0; i < 80; i++) h = record(h, b0, `k${i}`, i * 10_000);
    expect(h.past).toHaveLength(MAX_STEPS);
  });

  test('background work and the place are kept when going back', () => {
    const current: Brain = {
      ...b2,
      place: { lat: 1, lon: 2, label: 'Lyon, France', setAt: 0 },
      items: [{ ...b2.items[0], wallUri: 'file://wall.jpg' }],
    };
    const back = keepDerived(b1, current);
    expect(back.items[0].u).toBe(0);
    expect(back.items[0].wallUri).toBe('file://wall.jpg');
    expect(back.place?.label).toBe('Lyon, France');
  });
});
