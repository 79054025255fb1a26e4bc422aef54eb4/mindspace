// Placeholder content until there is a backend. Images come from picsum.photos.
import { clampOnWall, wallHit } from '../scene';
import { Brain, FULL_CROP, Item, LAYOUT, Person } from '../types';

/** Only used to ask picsum for pictures of different shapes. */
type Format = 'portrait' | 'square' | 'landscape';

/** Sized for a poster on a wall (same ratios as before, ~45 % fewer pixels to download). */
const SIZES: Record<Format, [number, number]> = {
  portrait: [600, 795],
  square: [680, 680],
  landscape: [900, 510],
};

let n = 0;
const ROOM: Brain = { size: 'M', items: [], layout: LAYOUT };

/** Place an image on the wall you see at a given angle (degrees, 0 = straight ahead, + = to the right). */
const item = (
  seed: string,
  format: Format,
  angleDeg: number,
  _dist: number,
  height: number,
  size: number
): Item => {
  const [w, h] = SIZES[format];
  const a = (angleDeg * Math.PI) / 180;
  const { wall, u } = wallHit(ROOM, a);
  return clampOnWall(ROOM, {
    id: `i${n++}`,
    uri: `https://picsum.photos/seed/${seed}/${w}/${h}`,
    imgW: w,
    imgH: h,
    crop: FULL_CROP,
    wall,
    u,
    v: height,
    size: size * 0.95, // scaled with the rooms (layout 2): same look as before, in a cozier room
  });
};

/** A fresh brain is an empty white room, waiting for you. */
export const defaultBrain: Brain = { size: 'M', items: [], layout: LAYOUT };

type Spot = [Format, number, number, number, number];

/** A few layouts so the fake brains don't all look the same. */
const layouts: Spot[][] = [
  [
    ['portrait', -18, 4.5, 1.9, 1.6],
    ['square', 14, 3, 1.5, 0.9],
    ['landscape', 4, 5, 2.3, 2.0],
    ['portrait', 70, 5, 1.7, 1.4],
    ['square', -95, 4, 1.4, 1.1],
    ['landscape', 180, 4.5, 2.0, 2.0],
  ],
  [
    ['landscape', 0, 5, 2.3, 2.0],
    ['portrait', -30, 2.8, 1.4, 0.9],
    ['square', 32, 4, 1.2, 0.8],
    ['portrait', 120, 5, 2.0, 1.8],
    ['square', -150, 5, 1.6, 1.2],
  ],
  [
    ['square', -25, 3, 1.5, 0.8],
    ['square', 0, 5, 1.8, 1.2],
    ['square', 25, 5, 2.1, 1.5],
    ['portrait', 90, 4, 1.6, 1.3],
    ['landscape', -90, 5, 2.0, 1.8],
  ],
];

const brainOf = (key: string, layout: number): Brain => ({
  size: 'M',
  layout: LAYOUT,
  items: layouts[layout].map(([f, ang, d, h, s], i) => item(`${key}${i}`, f, ang, d, h, s)),
});

type Social = Pick<Person, 'caption' | 'likes' | 'hoursAgo' | 'commentSetting'> & {
  comments: [string, string][];
};

/** Fake captions and comments, so the feed reads like a real one. */
const social: Record<string, Social> = {
  u1: {
    caption: 'ma tête en ce moment : lumière du matin, céramiques et beaucoup trop de bleu',
    likes: 1248,
    hoursAgo: 2,
    commentSetting: 'public',
    comments: [
      ['noah', "le mur de gauche c'est exactement mon humeur"],
      ['yuki', 'on peut habiter ici ?'],
      ['zoé', 'la forme en arche sur la photo du fond 🤍'],
    ],
  },
  u2: {
    caption: "Lisbonne, l'océan et les carreaux. Tourne-toi, le meilleur est derrière",
    likes: 342,
    hoursAgo: 5,
    commentSetting: 'public',
    comments: [
      ['lea.m', 'le coin des azulejos !!'],
      ['tom', 'je veux le même'],
    ],
  },
  u3: {
    caption: 'calme. papier. mousse. un peu de rouge',
    likes: 5021,
    hoursAgo: 9,
    commentSetting: 'followers',
    comments: [['mia', 'tellement apaisant']],
  },
  u4: {
    caption: 'moodboard pour mon prochain projet, dites-moi ce que vous en pensez',
    likes: 87,
    hoursAgo: 14,
    commentSetting: 'public',
    comments: [
      ['kofi', 'les tons chauds marchent trop bien ensemble'],
      ['lucas', 'grande salle = bonne idée'],
    ],
  },
  u5: {
    caption: 'tout ce qui me rend heureux, rangé sur quatre murs',
    likes: 760,
    hoursAgo: 20,
    commentSetting: 'off',
    comments: [],
  },
  u6: {
    caption: "l'hiver arrive, je garde l'été au mur",
    likes: 2310,
    hoursAgo: 26,
    commentSetting: 'public',
    comments: [['malo', 'vibes']],
  },
  u7: {
    caption: 'couleurs de mon quartier',
    likes: 431,
    hoursAgo: 31,
    commentSetting: 'public',
    comments: [
      ['ava', 'magnifique'],
      ['noah', 'le jaune 🔥'],
    ],
  },
  u8: {
    caption: 'premier cerveau ! soyez indulgents',
    likes: 64,
    hoursAgo: 40,
    commentSetting: 'public',
    comments: [['lea.m', 'bienvenue !']],
  },
  u9: {
    caption: 'archi + végétal, mes deux obsessions',
    likes: 1902,
    hoursAgo: 52,
    commentSetting: 'public',
    comments: [],
  },
  u10: {
    caption: 'fjords et lumière froide',
    likes: 918,
    hoursAgo: 70,
    commentSetting: 'followers',
    comments: [['yuki', 'cette lumière…']],
  },
};

type Base = Pick<Person, 'id' | 'name' | 'place' | 'lat' | 'lon' | 'brain'>;
const withSocial = (p: Base): Person => {
  const s = social[p.id];
  return {
    ...p,
    ...s,
    comments: s.comments.map(([author, text], i) => ({ id: `${p.id}c${i}`, author, text })),
  };
};

const base: Base[] = [
  { id: 'u1', name: 'lea.m', place: 'Lyon', lat: 45.76, lon: 4.84, brain: brainOf('lea', 0) },
  { id: 'u2', name: 'noah', place: 'Lisbonne', lat: 38.72, lon: -9.14, brain: brainOf('noah', 1) },
  { id: 'u3', name: 'yuki', place: 'Kyoto', lat: 35.01, lon: 135.77, brain: brainOf('yuki', 2) },
  { id: 'u4', name: 'ava', place: 'New York', lat: 40.71, lon: -74.0, brain: brainOf('ava', 0) },
  { id: 'u5', name: 'tom', place: 'Mexico', lat: 19.43, lon: -99.13, brain: brainOf('tom', 1) },
  { id: 'u6', name: 'zoé', place: 'Montréal', lat: 45.5, lon: -73.57, brain: brainOf('zoe', 2) },
  { id: 'u7', name: 'kofi', place: 'Accra', lat: 5.6, lon: -0.19, brain: brainOf('kofi', 1) },
  { id: 'u8', name: 'mia', place: 'Sydney', lat: -33.87, lon: 151.21, brain: brainOf('mia', 0) },
  {
    id: 'u9',
    name: 'lucas',
    place: 'São Paulo',
    lat: -23.55,
    lon: -46.63,
    brain: brainOf('lucas', 2),
  },
  { id: 'u10', name: 'malo', place: 'Oslo', lat: 59.91, lon: 10.75, brain: brainOf('malo', 1) },
];

export const people: Person[] = base.map(withSocial);
