/**
 * Where images come from when you build your brain:
 * your phone's photo library (recent first, scroll down for older ones). The built-in image
 * search is paused (free sources did not look good enough; Pinterest has no open search).
 *
 * Whatever the source, the chosen image goes through prepareImport: shrunk to 2048 px and
 * re-encoded, which also drops hidden metadata such as the GPS position.
 */
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { prepareImport } from './images';

export type PhotoAccess = 'all' | 'limited' | 'denied' | 'undetermined' | 'unavailable';

/** A picture ready to be cut out and stuck on a wall. */
export type Picked = {
  uri: string;
  width: number;
  height: number;
  wallUri?: string;
  credit?: string;
};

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
