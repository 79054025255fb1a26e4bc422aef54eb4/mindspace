/**
 * Where images come from when you build your brain:
 * - your phone's photo library (recent first, scroll down for older ones);
 * - an image search engine (Openverse: free, openly licensed images, no API key).
 *
 * Whatever the source, the chosen image goes through prepareImport: shrunk to 2048 px and
 * re-encoded, which also drops hidden metadata such as the GPS position.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { prepareImport } from './images';

export type PhotoAccess = 'all' | 'limited' | 'denied' | 'undetermined' | 'unavailable';

/** A picture ready to be cut out and stuck on a wall. */
export type Picked = { uri: string; width: number; height: number; credit?: string };

/** One tile of a grid (library photo or search result). */
export type Tile = { id: string; thumb: string; width: number; height: number };

const toAccess = (p: MediaLibrary.PermissionResponse): PhotoAccess =>
  p.status === 'granted'
    ? p.accessPrivileges === 'limited'
      ? 'limited'
      : 'all'
    : p.status === 'undetermined' || p.canAskAgain
      ? 'undetermined'
      : 'denied';

/** The library is only reachable in the app (iOS / Android), not on the web. */
const libraryAvailable = () => Platform.OS !== 'web';

export async function getPhotoAccess(): Promise<PhotoAccess> {
  if (!libraryAvailable()) return 'unavailable';
  try {
    return toAccess(await MediaLibrary.getPermissionsAsync(false, ['photo']));
  } catch {
    return 'unavailable';
  }
}

export async function requestPhotoAccess(): Promise<PhotoAccess> {
  if (!libraryAvailable()) return 'unavailable';
  try {
    return toAccess(await MediaLibrary.requestPermissionsAsync(false, ['photo']));
  } catch {
    return 'unavailable';
  }
}

/** iOS "limited" access: lets you change which photos the app can see. */
export const editPhotoSelection = () =>
  MediaLibrary.presentPermissionsPickerAsync(['photo']).catch(() => {});

/** One page of the library, most recent first. Pass the previous `cursor` to get older photos. */
export async function loadPhotos(cursor?: string, count = 60) {
  const page = await MediaLibrary.getAssetsAsync({
    first: count,
    after: cursor,
    mediaType: 'photo',
    sortBy: [['creationTime', false]],
  });
  return {
    tiles: page.assets.map<Tile>((a) => ({
      id: a.id,
      thumb: a.uri,
      width: a.width,
      height: a.height,
    })),
    cursor: page.endCursor,
    more: page.hasNextPage,
  };
}

/** Turns a library photo into a light local copy (downloads it from iCloud if needed). */
export async function pickPhoto(tile: Tile): Promise<Picked> {
  const info = await MediaLibrary.getAssetInfoAsync(tile.id, { shouldDownloadFromNetwork: true });
  const src = info.localUri ?? info.uri;
  return prepareImport(src, tile.width, tile.height);
}

// ——— Image search (Openverse) ———

type OpenverseImage = {
  id: string;
  title?: string | null;
  url: string;
  thumbnail?: string | null;
  width?: number | null;
  height?: number | null;
  creator?: string | null;
  license?: string | null;
  license_version?: string | null;
};

export type SearchResult = Tile & { url: string; credit: string };

/** Openverse: openly licensed images, usable without an API key (with a low request limit). */
const OPENVERSE = 'https://api.openverse.org/v1/images/';
/** Anonymous requests are refused above 20 results per page. */
const PAGE_SIZE = 20;

/** Same results again (typing back a previous word, paging back): no new request. */
const cache = new Map<string, { results: SearchResult[]; more: boolean }>();

/**
 * Searches Openverse first; when it refuses (anonymous limit reached, error, offline…) falls back
 * to Wikimedia Commons, which needs no key either. Each result keeps its author and license.
 */
export async function searchImages(query: string, page = 1, signal?: AbortSignal) {
  const key = `${query.toLowerCase()}|${page}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: { results: SearchResult[]; more: boolean };
  try {
    out = await searchOpenverse(query, page, signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    out = await searchCommons(query, page, signal);
  }
  cache.set(key, out);
  return out;
}

async function searchOpenverse(query: string, page: number, signal?: AbortSignal) {
  const params = `q=${encodeURIComponent(query)}&page=${page}&page_size=${PAGE_SIZE}&mature=false`;
  const res = await fetch(`${OPENVERSE}?${params}`, { signal });
  if (!res.ok) throw new Error(res.status === 429 ? 'limit' : `http ${res.status}`);
  const json = (await res.json()) as { results?: OpenverseImage[]; page_count?: number };
  const results = (json.results ?? []).map<SearchResult>((r) => ({
    id: `ov-${r.id}`,
    url: r.url,
    thumb: r.thumbnail || r.url,
    width: r.width || 0,
    height: r.height || 0,
    credit: [
      r.creator ? `© ${r.creator}` : null,
      r.license ? `CC ${r.license.toUpperCase()} ${r.license_version ?? ''}`.trim() : null,
      'via Openverse',
    ]
      .filter(Boolean)
      .join(' · '),
  }));
  return { results, more: page < (json.page_count ?? 1) };
}

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
/** Wikimedia asks apps to say who they are (no personal data in it). */
const COMMONS_HEADERS = { 'Api-User-Agent': 'Mindspace/0.1 (prototype)' };
/** Width asked for when an image goes on a wall: plenty, and much lighter than the original. */
const WALL_WIDTH = 1600;

type CommonsPage = {
  pageid: number;
  imageinfo?: {
    url: string;
    thumburl?: string;
    width: number;
    height: number;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }[];
};

const stripHtml = (s?: string) =>
  (s ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function searchCommons(query: string, page: number, signal?: AbortSignal) {
  const params = [
    'action=query',
    'format=json',
    'origin=*',
    'generator=search',
    'gsrnamespace=6',
    `gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}`,
    `gsrlimit=${PAGE_SIZE}`,
    `gsroffset=${(page - 1) * PAGE_SIZE}`,
    'prop=imageinfo',
    'iiprop=url|size|extmetadata',
    'iiurlwidth=400',
    'iiextmetadatafilter=Artist|LicenseShortName',
  ].join('&');
  const res = await fetch(`${COMMONS}?${params}`, { signal, headers: COMMONS_HEADERS });
  if (!res.ok) throw new Error(res.status === 429 ? 'limit' : `http ${res.status}`);
  const json = (await res.json()) as {
    query?: { pages?: Record<string, CommonsPage> };
    continue?: unknown;
  };
  const pages = Object.values(json.query?.pages ?? {});
  const results = pages.flatMap<SearchResult>((p) => {
    const ii = p.imageinfo?.[0];
    if (!ii) return [];
    const thumb = ii.thumburl ?? ii.url;
    // Thumbnails can be asked at any width by rewriting the "400px-" part of their URL.
    const big =
      ii.width > WALL_WIDTH && ii.thumburl
        ? ii.thumburl.replace(/\/400px-/, `/${WALL_WIDTH}px-`)
        : ii.url;
    const artist = stripHtml(ii.extmetadata?.Artist?.value);
    const license = stripHtml(ii.extmetadata?.LicenseShortName?.value);
    return [
      {
        id: `wc-${p.pageid}`,
        url: big,
        thumb,
        width: ii.width > WALL_WIDTH ? WALL_WIDTH : ii.width,
        height: ii.width > WALL_WIDTH ? Math.round((ii.height * WALL_WIDTH) / ii.width) : ii.height,
        credit: [artist ? `© ${artist}` : null, license || null, 'via Wikimedia Commons']
          .filter(Boolean)
          .join(' · '),
      },
    ];
  });
  return { results, more: !!json.continue };
}

/** Downloads a search result once and makes the same light local copy as a library photo. */
export async function pickSearchResult(r: SearchResult): Promise<Picked> {
  if (Platform.OS === 'web')
    return { uri: r.url, width: r.width, height: r.height, credit: r.credit };
  const dir = new Directory(Paths.cache, 'search');
  if (!dir.exists) dir.create({ intermediates: true });
  const file: File = await File.downloadFileAsync(r.url, dir, { idempotent: true });
  const out = await prepareImport(file.uri, r.width, r.height);
  return { ...out, credit: r.credit };
}
