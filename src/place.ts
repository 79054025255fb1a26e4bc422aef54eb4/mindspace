/**
 * Choosing "where my brain is": a point around you, never your exact position.
 * - your position is read once, at low accuracy (a few km), only on the phone, never saved;
 * - you put a pin yourself within PLACE_RADIUS of it (a spot that means something to you: a
 *   café, a park, a monument…); it is never placed for you, and a warning shows if it is very
 *   close to where you are;
 * - only that pin is kept, exactly where you put it.
 */

/** About the size of Paris. */
export const PLACE_RADIUS_M = 5000;

const M_PER_DEG_LAT = 110_574;
const mPerDegLon = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** Distance in meters between two points close to each other (good to a few meters at 5 km). */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dy = (b.lat - a.lat) * M_PER_DEG_LAT;
  const dx = (b.lon - a.lon) * mPerDegLon(a.lat);
  return Math.hypot(dx, dy);
}

/** Brings a point back inside the circle around `center` (onto its edge if it was outside). */
export function keepInside(
  center: { lat: number; lon: number },
  p: { lat: number; lon: number },
  radius = PLACE_RADIUS_M
) {
  const d = distanceM(center, p);
  if (d <= radius) return p;
  const k = radius / d;
  return { lat: center.lat + (p.lat - center.lat) * k, lon: center.lon + (p.lon - center.lon) * k };
}

/** A pin this close (m) to where you are might be your home: the picker warns. */
export const NEAR_YOU_M = 300;

/** What is kept: the pin where you put it (5 decimals ≈ 1 m, no more digits than that). */
export const pinPlace = (p: { lat: number; lon: number }) => ({
  lat: Math.round(p.lat * 1e5) / 1e5,
  lon: Math.round(p.lon * 1e5) / 1e5,
});

/** "Séoul, Corée du Sud" from what the phone's geocoder knows about a point. */
export function placeLabel(a: {
  city?: string | null;
  district?: string | null;
  subregion?: string | null;
  region?: string | null;
  country?: string | null;
}) {
  const town = a.city || a.district || a.subregion || a.region;
  return [town, a.country].filter(Boolean).join(', ') || 'Lieu choisi';
}
