/**
 * Names written on the globe when you zoom in, like a map app: countries first, then the big
 * cities, then more cities closer in. Positions are where the name reads best, not borders.
 */
export type GeoLabel = {
  name: string;
  lon: number;
  lat: number;
  /** 0 = country, 1 = big city (shown early), 2 = city (shown close in). */
  tier: 0 | 1 | 2;
};

const countries: [string, number, number][] = [
  ['France', 2.4, 46.6],
  ['Espagne', -3.7, 40.2],
  ['Portugal', -8.1, 39.6],
  ['Italie', 12.6, 42.8],
  ['Allemagne', 10.4, 51.1],
  ['Royaume-Uni', -1.8, 52.8],
  ['Irlande', -8.0, 53.2],
  ['Pologne', 19.4, 52.1],
  ['Suède', 15.4, 62.5],
  ['Norvège', 9.0, 61.5],
  ['Finlande', 26.0, 63.5],
  ['Ukraine', 31.4, 49.0],
  ['Turquie', 35.2, 39.0],
  ['Grèce', 22.0, 39.3],
  ['Russie', 95.0, 62.0],
  ['Maroc', -6.3, 31.8],
  ['Algérie', 2.6, 28.0],
  ['Égypte', 30.0, 26.5],
  ['Nigeria', 8.1, 9.6],
  ['Kenya', 37.9, 0.3],
  ['RD Congo', 23.6, -2.9],
  ['Afrique du Sud', 24.7, -29.0],
  ['Arabie saoudite', 45.0, 24.0],
  ['Iran', 54.0, 32.5],
  ['Inde', 78.9, 22.5],
  ['Chine', 103.8, 35.0],
  ['Mongolie', 103.0, 46.8],
  ['Japon', 138.3, 36.5],
  ['Corée du Sud', 127.9, 36.4],
  ['Indonésie', 117.0, -1.5],
  ['Thaïlande', 101.0, 15.5],
  ['Australie', 134.5, -25.5],
  ['Nouvelle-Zélande', 172.5, -41.5],
  ['Canada', -100.0, 58.0],
  ['États-Unis', -99.0, 39.0],
  ['Mexique', -102.5, 23.6],
  ['Colombie', -73.0, 4.0],
  ['Pérou', -75.0, -9.2],
  ['Brésil', -52.0, -10.5],
  ['Argentine', -64.5, -35.0],
  ['Chili', -71.0, -30.0],
  ['Groenland', -41.0, 72.0],
  ['Islande', -18.6, 64.9],
];

const bigCities: [string, number, number][] = [
  ['Paris', 2.35, 48.86],
  ['Londres', -0.13, 51.51],
  ['Madrid', -3.7, 40.42],
  ['Lisbonne', -9.14, 38.72],
  ['Rome', 12.5, 41.9],
  ['Berlin', 13.4, 52.52],
  ['Amsterdam', 4.9, 52.37],
  ['Stockholm', 18.07, 59.33],
  ['Istanbul', 28.98, 41.01],
  ['Moscou', 37.62, 55.76],
  ['Le Caire', 31.24, 30.04],
  ['Lagos', 3.38, 6.52],
  ['Nairobi', 36.82, -1.29],
  ['Johannesburg', 28.05, -26.2],
  ['Dubaï', 55.27, 25.2],
  ['Mumbai', 72.88, 19.08],
  ['Delhi', 77.21, 28.61],
  ['Bangkok', 100.5, 13.76],
  ['Singapour', 103.82, 1.35],
  ['Pékin', 116.4, 39.9],
  ['Shanghai', 121.47, 31.23],
  ['Hong Kong', 114.17, 22.32],
  ['Séoul', 126.98, 37.57],
  ['Tokyo', 139.69, 35.69],
  ['Sydney', 151.21, -33.87],
  ['New York', -74.0, 40.71],
  ['Los Angeles', -118.24, 34.05],
  ['Chicago', -87.63, 41.88],
  ['Toronto', -79.38, 43.65],
  ['Montréal', -73.57, 45.5],
  ['Mexico', -99.13, 19.43],
  ['Bogotá', -74.07, 4.71],
  ['Lima', -77.04, -12.05],
  ['São Paulo', -46.63, -23.55],
  ['Rio de Janeiro', -43.17, -22.91],
  ['Buenos Aires', -58.38, -34.6],
];

const cities: [string, number, number][] = [
  ['Lyon', 4.84, 45.76],
  ['Marseille', 5.37, 43.3],
  ['Bordeaux', -0.58, 44.84],
  ['Toulouse', 1.44, 43.6],
  ['Nantes', -1.55, 47.22],
  ['Lille', 3.06, 50.63],
  ['Nice', 7.26, 43.7],
  ['Strasbourg', 7.75, 48.57],
  ['Rennes', -1.68, 48.11],
  ['Montpellier', 3.88, 43.61],
  ['Bruxelles', 4.35, 50.85],
  ['Genève', 6.14, 46.2],
  ['Zurich', 8.54, 47.37],
  ['Barcelone', 2.17, 41.39],
  ['Porto', -8.61, 41.15],
  ['Milan', 9.19, 45.46],
  ['Naples', 14.27, 40.85],
  ['Munich', 11.58, 48.14],
  ['Hambourg', 9.99, 53.55],
  ['Vienne', 16.37, 48.21],
  ['Prague', 14.42, 50.08],
  ['Copenhague', 12.57, 55.68],
  ['Oslo', 10.75, 59.91],
  ['Helsinki', 24.94, 60.17],
  ['Varsovie', 21.01, 52.23],
  ['Budapest', 19.04, 47.5],
  ['Athènes', 23.73, 37.98],
  ['Dublin', -6.26, 53.35],
  ['Édimbourg', -3.19, 55.95],
  ['Manchester', -2.24, 53.48],
  ['Casablanca', -7.59, 33.57],
  ['Marrakech', -7.99, 31.63],
  ['Alger', 3.06, 36.75],
  ['Tunis', 10.18, 36.81],
  ['Dakar', -17.47, 14.72],
  ['Abidjan', -4.01, 5.36],
  ['Le Cap', 18.42, -33.92],
  ['Tel Aviv', 34.78, 32.09],
  ['Kyoto', 135.77, 35.01],
  ['Osaka', 135.5, 34.69],
  ['Busan', 129.08, 35.18],
  ['Taipei', 121.56, 25.03],
  ['Hanoï', 105.85, 21.03],
  ['Bali', 115.19, -8.41],
  ['Melbourne', 144.96, -37.81],
  ['Auckland', 174.76, -36.85],
  ['San Francisco', -122.42, 37.77],
  ['Miami', -80.19, 25.76],
  ['Vancouver', -123.12, 49.28],
  ['La Havane', -82.37, 23.11],
  ['Santiago', -70.67, -33.45],
  ['Reykjavik', -21.94, 64.15],
];

export const GEO_LABELS: GeoLabel[] = [
  ...countries.map(([name, lon, lat]) => ({ name, lon, lat, tier: 0 as const })),
  ...bigCities.map(([name, lon, lat]) => ({ name, lon, lat, tier: 1 as const })),
  ...cities.map(([name, lon, lat]) => ({ name, lon, lat, tier: 2 as const })),
];

/**
 * How visible a tier is at a zoom (0..1): countries from 1.4× and gone close in, big cities
 * from 2.6×, the others from 5×.
 */
export function tierAlpha(tier: 0 | 1 | 2, zoom: number): number {
  'worklet';
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (zoom - a) / (b - a)));
  if (tier === 0) return ramp(1.3, 1.7) * (1 - ramp(5, 7));
  if (tier === 1) return ramp(2.4, 3);
  return ramp(4.6, 5.4);
}
