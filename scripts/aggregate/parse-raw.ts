import { readFile, readdir } from "node:fs/promises";
import type { AlbumDetailsCache, AlbumImageCache, ArtistGenreCache, ArtistImageCache, Play, RawPlay } from "./lib/types.ts";
import { parisInstant } from "./lib/paris-time.ts";

async function readJsonlDir(dirPath: string): Promise<RawPlay[]> {
  let entries: string[];
  try {
    entries = await readdir(dirPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  const files = entries.filter((f) => f.endsWith(".jsonl")).sort();
  const all: RawPlay[] = [];
  for (const file of files) {
    const content = await readFile(`${dirPath}/${file}`, "utf8");
    for (const line of content.split("\n")) {
      if (line.trim().length === 0) continue;
      all.push(JSON.parse(line) as RawPlay);
    }
  }
  return all;
}

/** raw/profile.json, refreshed daily from Spotify's /me by spotlightify-data. */
export interface RawProfile {
  id: string;
  displayName: string;
  imageUrl: string | null;
  followers: number | null;
  url: string;
}

/** state/health.json, written by spotlightify-data's daily health check. */
export interface RawHealth {
  checkedAt: string;
  problems: string[];
}

export interface ParsedData {
  profile: RawProfile | null;
  health: RawHealth | null;
  plays: Play[];
  genreCache: ArtistGenreCache;
  artistImageCache: ArtistImageCache;
  albumImageCache: AlbumImageCache;
  albumDetailsCache: AlbumDetailsCache;
}

async function readJsonCache<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    return fallback;
  }
}

/** The export and the poller stamp the same play up to a second apart. */
const SAME_PLAY_TOLERANCE_S = 2;

/**
 * Merges the export and the live poller into one list, without counting any
 * play twice.
 *
 * Both sources stamp a play with the moment it ended, but the export rounds
 * to the second ("14:12:01Z") while the poller keeps milliseconds
 * ("14:12:01.412Z"). Comparing the strings therefore never matched anything:
 * every play covered by both was counted twice (297 plays, 17 h, in July
 * 2026). A polled play is dropped when the export has the same track within
 * a couple of seconds; the export wins because it knows the real listened
 * time, skips and shuffle, which the poller can't see.
 */
export function mergeSources(historical: RawPlay[], recentlyPlayed: RawPlay[]): Play[] {
  const toPlay = (record: RawPlay): Play => {
    const t = Date.parse(record.played_at);
    return { ...record, t, ...parisInstant(t) };
  };
  const plays: Play[] = [];

  const exact = new Set<string>();
  const exported = new Set<string>();
  for (const record of historical) {
    const key = `${record.track_uri}__${record.played_at}`;
    if (exact.has(key)) continue;
    exact.add(key);
    const play = toPlay(record);
    exported.add(`${record.track_uri}__${Math.floor(play.t / 1000)}`);
    plays.push(play);
  }

  for (const record of recentlyPlayed) {
    const key = `${record.track_uri}__${record.played_at}`;
    if (exact.has(key)) continue;
    exact.add(key);
    const play = toPlay(record);
    const second = Math.floor(play.t / 1000);
    let inExport = false;
    for (let d = -SAME_PLAY_TOLERANCE_S; d <= SAME_PLAY_TOLERANCE_S && !inExport; d++) {
      inExport = exported.has(`${record.track_uri}__${second + d}`);
    }
    if (!inExport) plays.push(play);
  }

  return plays.sort((a, b) => a.t - b.t);
}

/** Loads every raw play from the checked-out data repo, plus its caches. */
export async function parseRawData(dataRoot: string): Promise<ParsedData> {
  const plays = mergeSources(
    await readJsonlDir(`${dataRoot}/raw/historical`),
    await readJsonlDir(`${dataRoot}/raw/recently-played`),
  );

  const genreCache = await readJsonCache<ArtistGenreCache>(`${dataRoot}/raw/cache/artist_genres.json`, {});
  const artistImageCache = await readJsonCache<ArtistImageCache>(
    `${dataRoot}/raw/cache/artist_images.json`,
    {},
  );
  const albumImageCache = await readJsonCache<AlbumImageCache>(
    `${dataRoot}/raw/cache/album_images.json`,
    {},
  );
  const albumDetailsCache = await readJsonCache<AlbumDetailsCache>(
    `${dataRoot}/raw/cache/album_details.json`,
    {},
  );

  const profile = await readJsonCache<RawProfile | null>(`${dataRoot}/raw/profile.json`, null);
  const health = await readJsonCache<RawHealth | null>(`${dataRoot}/state/health.json`, null);

  return { profile, health, plays, genreCache, artistImageCache, albumImageCache, albumDetailsCache };
}
