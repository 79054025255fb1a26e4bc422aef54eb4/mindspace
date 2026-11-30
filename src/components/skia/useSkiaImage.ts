import { Skia, SkImage } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';

/**
 * Decoded images, shared by every brain that shows them (feed post, full screen
 * visit, your own brain). Small LRU: the oldest images are dropped first.
 */
const MAX = 40;
const cache = new Map<string, Promise<SkImage | null>>();

function load(uri: string) {
  let p = cache.get(uri);
  if (p) {
    cache.delete(uri); // refresh its place in the LRU
  } else {
    p = Skia.Data.fromURI(uri)
      .then((data) => Skia.Image.MakeImageFromEncoded(data))
      // Offline, deleted file, unknown format: the poster just stays a grey card.
      .catch(() => null);
  }
  cache.set(uri, p);
  while (cache.size > MAX) cache.delete(cache.keys().next().value!);
  return p;
}

export function useSkiaImage(uri: string) {
  const [image, setImage] = useState<SkImage | null>(null);
  useEffect(() => {
    let alive = true;
    load(uri).then((img) => alive && setImage(img));
    return () => {
      alive = false;
    };
  }, [uri]);
  return image;
}
