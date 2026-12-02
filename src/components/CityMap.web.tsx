import { forwardRef } from 'react';

/** No street map on the web (react-native-maps is native only): the globe zooms on its own. */
export const HAS_CITY_MAP = false;
export const HANDOFF_LEVEL = 5;

export function radiusForLevel(level: number, lat: number) {
  'worklet';
  return (
    (256 * Math.pow(2, level)) / (2 * Math.PI * Math.max(0.05, Math.cos((lat * Math.PI) / 180)))
  );
}

export type CityView = { lat: number; lon: number; lonDelta: number };
export type CityMapHandle = { zoomBy: (f: number) => void };

export const CityMap = forwardRef<CityMapHandle, Record<string, unknown>>(function CityMap() {
  return null;
});
