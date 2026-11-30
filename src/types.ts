export type Format = 'portrait' | 'square' | 'landscape';

/** How the image is cut out. */
export type CutShape = 'rect' | 'rounded' | 'round' | 'arch';

/** One image floating in a brain. */
export type Item = {
  id: string;
  uri: string;
  /** Natural size of the source image, needed to crop it correctly. */
  imgW: number;
  imgH: number;
  format: Format;
  shape: CutShape;
  /** Crop: zoom inside the frame (>= 1) and offset as a fraction of the frame, clamped to ±(scale-1)/2. */
  scale: number;
  x: number;
  y: number;
  /**
   * Position of the image center in meters. You stand at the origin;
   * y is up, -z is "straight ahead" when you arrive. Images always face you.
   */
  pos: [number, number, number];
  /** Height of the image in meters. */
  size: number;
};

/** A brain = a 360° Frutiger Aero world around you, with your images floating in it. */
export type Brain = {
  items: Item[];
};

/** Someone else. lat/lon is a point they chose, never their real location. */
export type Person = {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  brain: Brain;
};

export const formatRatio: Record<Format, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 16 / 9,
};
