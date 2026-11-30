// Placeholder content until there is a backend. Images come from picsum.photos.
import { Brain, Person, Post, Tile, TileFormat } from '../types';

const img = (seed: string, w = 800, h = 1000) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

let n = 0;
const tile = (seed: string, format: TileFormat = 'square'): Tile => ({
  id: `t${n++}`,
  uri: img(seed),
  format,
  scale: 1,
  x: 0,
  y: 0,
});

export const posts: Post[] = [
  { id: 'p1', author: 'lea.m', place: 'Lyon', uri: img('mist', 800, 1000), caption: 'le matin avant tout le monde', ratio: 0.8 },
  { id: 'p2', author: 'noah', place: 'Lisbonne', uri: img('tiles', 800, 800), caption: 'azulejos', ratio: 1 },
  { id: 'p3', author: 'yuki', place: 'Kyoto', uri: img('temple', 800, 1000), caption: 'silence', ratio: 0.8 },
  { id: 'p4', author: 'sami', place: 'Marseille', uri: img('sea', 900, 600), caption: 'bleu', ratio: 1.5 },
  { id: 'p5', author: 'ines', place: 'Paris', uri: img('archi', 800, 1000), caption: 'béton et lumière', ratio: 0.8 },
  { id: 'p6', author: 'malo', place: 'Oslo', uri: img('snow', 800, 800), caption: 'nord', ratio: 1 },
  { id: 'p7', author: 'ava', place: 'New York', uri: img('city', 800, 1000), caption: '5h du mat', ratio: 0.8 },
  { id: 'p8', author: 'tom', place: 'Mexico', uri: img('color', 900, 600), caption: 'couleurs', ratio: 1.5 },
];

export const defaultBrain: Brain = {
  zones: [
    { id: 'z1', name: 'Inspiration', tiles: [tile('a1', 'portrait'), tile('a2'), tile('a3', 'landscape')] },
    { id: 'z2', name: 'Projets', tiles: [tile('b1'), tile('b2', 'portrait')] },
    { id: 'z3', name: 'Voyages', tiles: [tile('c1', 'landscape'), tile('c2')] },
    { id: 'z4', name: 'Musique', tiles: [] },
  ],
};

const brainOf = (key: string, names: string[]): Brain => ({
  zones: names.map((name, i) => ({
    id: `${key}-z${i}`,
    name,
    tiles: [0, 1, 2].map((j) => tile(`${key}${i}${j}`, j === 0 ? 'portrait' : 'square')),
  })),
});

export const people: Person[] = [
  { id: 'u1', name: 'lea.m', place: 'Lyon', lat: 45.76, lon: 4.84, brain: brainOf('lea', ['Matins', 'Céramique', 'Films']) },
  { id: 'u2', name: 'noah', place: 'Lisbonne', lat: 38.72, lon: -9.14, brain: brainOf('noah', ['Surf', 'Typo', 'Archi']) },
  { id: 'u3', name: 'yuki', place: 'Kyoto', lat: 35.01, lon: 135.77, brain: brainOf('yuki', ['Jardins', 'Encre', 'Thé']) },
  { id: 'u4', name: 'ava', place: 'New York', lat: 40.71, lon: -74.0, brain: brainOf('ava', ['Nuit', 'Mode', 'Jazz']) },
  { id: 'u5', name: 'tom', place: 'Mexico', lat: 19.43, lon: -99.13, brain: brainOf('tom', ['Couleurs', 'Street']) },
  { id: 'u6', name: 'zoé', place: 'Montréal', lat: 45.5, lon: -73.57, brain: brainOf('zoe', ['Hiver', 'Livres']) },
  { id: 'u7', name: 'kofi', place: 'Accra', lat: 5.6, lon: -0.19, brain: brainOf('kofi', ['Motifs', 'Afrobeat']) },
  { id: 'u8', name: 'mia', place: 'Sydney', lat: -33.87, lon: 151.21, brain: brainOf('mia', ['Océan', 'Design']) },
  { id: 'u9', name: 'lucas', place: 'São Paulo', lat: -23.55, lon: -46.63, brain: brainOf('lucas', ['Béton', 'Foot']) },
  { id: 'u10', name: 'malo', place: 'Oslo', lat: 59.91, lon: 10.75, brain: brainOf('malo', ['Nord', 'Minimal']) },
];
