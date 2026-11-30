import React, { createContext, useContext, useMemo, useState } from 'react';
import { Platform } from 'react-native';

/**
 * How brains are drawn.
 * - `skia`: one GPU canvas per brain (iOS/Android default).
 * - `views`: SVG room + native views warped by a matrix (the web default: no
 *   3 MB CanvasKit download for someone opening a shared link).
 *
 * A hidden debug panel (long press on "Mon cerveau") switches between them and
 * shows the frame rate, so both can be measured on a real phone.
 * On the web, `?rendu=skia` loads CanvasKit and uses Skia too (for testing).
 */
export type Renderer = 'skia' | 'views';

const fromUrl = () =>
  typeof window !== 'undefined' && /[?&]rendu=skia\b/.test(window.location?.search ?? '') ? 'skia' : 'views';

const initial: Renderer = Platform.OS === 'web' ? fromUrl() : 'skia';

type RendererState = {
  renderer: Renderer;
  setRenderer: (r: Renderer) => void;
  /** Debug panel: frame rate + renderer switch. */
  debug: boolean;
  setDebug: (on: boolean) => void;
};

const Ctx = createContext<RendererState>({
  renderer: initial,
  setRenderer: () => {},
  debug: false,
  setDebug: () => {},
});

export function RendererProvider({ children }: { children: React.ReactNode }) {
  const [renderer, setRenderer] = useState<Renderer>(initial);
  const [debug, setDebug] = useState(false);
  const value = useMemo(() => ({ renderer, setRenderer, debug, setDebug }), [renderer, debug]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useRenderer = () => useContext(Ctx);
