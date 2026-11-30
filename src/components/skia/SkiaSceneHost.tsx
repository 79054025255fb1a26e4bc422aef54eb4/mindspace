import React, { ComponentType, useEffect, useState } from 'react';
import type { SkiaSceneProps } from './SkiaScene';

/**
 * Web: Skia needs CanvasKit (a ~7 MB WebAssembly file) loaded before its module is
 * even imported. Only done when asked (`?rendu=skia`), so a shared link stays light.
 */
const CANVASKIT = 'https://cdn.jsdelivr.net/npm/canvaskit-wasm@0.41.0/bin/full/';

let loading: Promise<ComponentType<SkiaSceneProps>> | null = null;
function load() {
  if (!loading)
    loading = import('@shopify/react-native-skia/lib/module/web')
      .then(({ LoadSkiaWeb }) => LoadSkiaWeb({ locateFile: (file: string) => CANVASKIT + file }))
      .then(() => import('./SkiaScene'))
      .then((m) => m.SkiaScene);
  return loading;
}

export function SkiaSceneHost(props: SkiaSceneProps) {
  const [Scene, setScene] = useState<ComponentType<SkiaSceneProps> | null>(null);
  useEffect(() => {
    let alive = true;
    load()
      .then((S) => alive && setScene(() => S))
      .catch((e) => console.warn('Skia web failed to load', e));
    return () => {
      alive = false;
    };
  }, []);
  return Scene ? <Scene {...props} /> : null;
}
