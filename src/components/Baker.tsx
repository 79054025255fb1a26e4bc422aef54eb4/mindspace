import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { bakeKey, needsBake } from '../bake';
import { Item } from '../types';
import { PosterImage } from './Poster';

/** Width (px) of a baked poster: matches the wall copy. */
const BAKE_W = 1024;
/** Laid out at this size (points) offscreen, then captured at BAKE_W pixels. */
const LAYOUT_W = 360;
/** Give up on an image that never loads (it then keeps its live mask). */
const TIMEOUT = 6000;

/**
 * Turns retouched posters into plain pictures, quietly, one at a time: the poster is drawn
 * once offscreen (SVG + mask) and captured as a transparent PNG. On the walls it is then a
 * cached image like any other, instead of an SVG mask redrawn with the room.
 * Not on the web (no native capture there): the live mask is used.
 */
export function Baker({
  items,
  onBaked,
}: {
  items: Item[];
  onBaked: (id: string, baked: { uri: string; key: string }) => void;
}) {
  const tried = useRef(new Set<string>());
  const todo = items.find((it) => needsBake(it) && !tried.current.has(`${it.id}:${bakeKey(it)}`));
  const [ready, setReady] = useState(false);
  /** Bumped after a give-up, to move on to the next poster. */
  const [, setTick] = useState(0);
  const view = useRef<React.ComponentRef<typeof View>>(null);
  const key = todo ? bakeKey(todo) : null;

  useEffect(() => setReady(false), [key]);

  useEffect(() => {
    if (!todo || !key) return;
    const mark = () => {
      tried.current.add(`${todo.id}:${key}`);
      setTick((n) => n + 1);
    };
    if (!ready) {
      // The picture never loaded: leave this one live, move on.
      const t = setTimeout(mark, TIMEOUT);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    // One more frame for the mask to be painted after the picture arrives.
    const t = setTimeout(async () => {
      try {
        const uri = await captureRef(view, { format: 'png', result: 'tmpfile', width: BAKE_W });
        if (!cancelled) onBaked(todo.id, { uri, key });
      } catch {
        // Capture refused: the poster keeps its live mask.
      } finally {
        mark();
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [todo, key, ready, onBaked]);

  if (!todo) return null;
  return (
    <View
      pointerEvents="none"
      // Off screen but laid out and painted, so it can be captured.
      style={{ position: 'absolute', left: -LAYOUT_W * 3, top: 0 }}
    >
      <View ref={view} collapsable={false} style={{ width: LAYOUT_W }}>
        <PosterImage item={todo} width={LAYOUT_W} onWall live onReady={() => setReady(true)} />
      </View>
    </View>
  );
}
