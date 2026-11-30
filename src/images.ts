/**
 * Image loading: everything that makes pictures show up fast.
 * - remote images are prefetched into expo-image's memory + disk cache before you look at them;
 * - imported photos are shrunk and re-encoded once, on import.
 */
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side of an imported photo. Plenty for a poster on a wall, and light to decode. */
export const MAX_IMPORT_SIDE = 2048;

const requested = new Set<string>();

/** Starts downloading images we are about to show. Each URL is only asked for once. */
export function prefetchImages(uris: string[]) {
  const todo = uris.filter((u) => /^https?:/.test(u) && !requested.has(u));
  if (!todo.length) return;
  todo.forEach((u) => requested.add(u));
  Image.prefetch(todo, 'memory-disk').catch(() => {
    // Let a later call try again (offline, server hiccup…).
    todo.forEach((u) => requested.delete(u));
  });
}

/**
 * Shrinks a photo from the library to at most MAX_IMPORT_SIDE and re-encodes it as JPEG.
 * Re-encoding writes the pixels only, so hidden metadata (EXIF, GPS position) is dropped.
 * If anything fails we keep the original: importing must never break.
 */
export async function prepareImport(
  uri: string,
  width: number,
  height: number
): Promise<{ uri: string; width: number; height: number; wallUri?: string }> {
  // Native objects to free right away: a 12 MP photo weighs ~48 MB in memory.
  const native: { release(): void }[] = [];
  try {
    // First render bakes the EXIF orientation in, so width/height are the ones you see.
    const load = ImageManipulator.manipulate(uri);
    native.push(load);
    let img = await load.renderAsync();
    native.push(img);
    const side = Math.max(img.width, img.height);
    if (side > MAX_IMPORT_SIDE) {
      const shrink = ImageManipulator.manipulate(img).resize(
        img.width >= img.height ? { width: MAX_IMPORT_SIDE } : { height: MAX_IMPORT_SIDE }
      );
      native.push(shrink);
      img = await shrink.renderAsync();
      native.push(img);
    }
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    const wallUri = await shrinkForWall(img, native);
    return { uri: out.uri, width: out.width, height: out.height, wallUri };
  } catch {
    return { uri, width, height };
  } finally {
    native.forEach((o) => o.release());
  }
}

/**
 * Longest side of the copy shown on the walls. A poster rarely takes more than ~1000 px on
 * screen: a lighter copy decodes faster and takes 4× less memory than the 2048 px one (which
 * stays for the editor, where you zoom into the picture).
 */
export const WALL_SIDE = 1024;

type Img = Awaited<ReturnType<ReturnType<typeof ImageManipulator.manipulate>['renderAsync']>>;

async function shrinkForWall(img: Img, native: { release(): void }[]) {
  if (Math.max(img.width, img.height) <= WALL_SIDE) return undefined;
  const ctx = ImageManipulator.manipulate(img).resize(
    img.width >= img.height ? { width: WALL_SIDE } : { height: WALL_SIDE }
  );
  native.push(ctx);
  const small = await ctx.renderAsync();
  native.push(small);
  return (await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 })).uri;
}

/** Wall copy for an image imported before they existed (undefined if not needed / failed). */
export async function makeWallCopy(uri: string): Promise<string | undefined> {
  const native: { release(): void }[] = [];
  try {
    const load = ImageManipulator.manipulate(uri);
    native.push(load);
    const img = await load.renderAsync();
    native.push(img);
    return await shrinkForWall(img, native);
  } catch {
    return undefined;
  } finally {
    native.forEach((o) => o.release());
  }
}
