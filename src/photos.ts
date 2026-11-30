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

/** Openverse: openly licensed images, usable without an API key (with a request limit). */
const OPENVERSE = 'https://api.openverse.org/v1/images/';

export async function searchImages(query: string, page = 1, signal?: AbortSignal) {
  const params = `q=${encodeURIComponent(query)}&page=${page}&page_size=30&mature=false`;
  const res = await fetch(`${OPENVERSE}?${params}`, { signal });
  if (!res.ok) throw new Error(res.status === 429 ? 'limit' : `http ${res.status}`);
  const json = (await res.json()) as { results?: OpenverseImage[]; page_count?: number };
  const results = (json.results ?? []).map<SearchResult>((r) => ({
    id: r.id,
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
