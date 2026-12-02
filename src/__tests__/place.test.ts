/** Choosing a place (src/place.ts): the 5 km circle, the kept pin, and naming it. */
import { distanceM, keepInside, nearestTown, PLACE_RADIUS_M, pinPlace } from '../place';

jest.mock('expo-location', () => ({ reverseGeocodeAsync: jest.fn() }));

const paris = { lat: 48.8566, lon: 2.3522 };

describe('place', () => {
  test('distances are right to a few meters', () => {
    // Paris center → Tour Eiffel ≈ 4.1 km.
    expect(distanceM(paris, { lat: 48.8584, lon: 2.2945 })).toBeGreaterThan(4100);
    expect(distanceM(paris, { lat: 48.8584, lon: 2.2945 })).toBeLessThan(4300);
  });

  test('a pin inside the circle stays where it is', () => {
    const p = { lat: 48.86, lon: 2.36 };
    expect(keepInside(paris, p)).toBe(p);
  });

  test('a pin outside the circle is brought back onto its edge', () => {
    const p = keepInside(paris, { lat: 49.5, lon: 3 });
    expect(distanceM(paris, p)).toBeCloseTo(PLACE_RADIUS_M, -1);
  });

  test('the kept pin is exact (about 1 m), not rounded to 1 km', () => {
    const p = pinPlace({ lat: 48.858370123, lon: 2.294481987 });
    expect(p).toEqual({ lat: 48.85837, lon: 2.29448 });
  });

  test('without the phone geocoder, the nearest known town names the pin', () => {
    expect(nearestTown({ lat: 48.87, lon: 2.33 })).toBe('Paris');
    expect(nearestTown({ lat: 0, lon: -140 })).toBeNull(); // middle of the Pacific
  });
});
