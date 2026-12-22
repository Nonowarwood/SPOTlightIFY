import type { AlbumImageCache, ArtistImageCache, RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { albumUrl, artistUrl, trackId, trackUrl } from "./lib/spotify-links.ts";
import type { OverviewData, OverviewWindow, RankedItem } from "../../src/lib/data-types.ts";

const TOP_N = 15;

interface ImageCaches {
  artistImageCache: ArtistImageCache;
  albumImageCache: AlbumImageCache;
}

function topN(
  plays: RawPlay[],
  keyFn: (p: RawPlay) => string,
  toItem: (key: string, ms: number, sample: RawPlay, plays: number) => RankedItem,
  /** Whether a play carries the Spotify id this group needs for art + links. */
  isIdentified?: (p: RawPlay) => boolean,
): RankedItem[] {
  const totals = new Map<string, { ms: number; plays: number; sample: RawPlay }>();
  for (const p of plays) {
    const key = keyFn(p);
    const entry = totals.get(key) ?? { ms: 0, plays: 0, sample: p };
    entry.ms += effectiveMsPlayed(p);
    if (isCountedPlay(p)) entry.plays++;
    // The sample supplies artwork and the Spotify link for the whole group, so
    // an unidentified first play would blank both out even when a later play
    // of the same album/artist knows the id. Historical imports start with
    // null ids until the backfill reaches them, which made that the common
    // case rather than the edge case.
    if (isIdentified && !isIdentified(entry.sample) && isIdentified(p)) entry.sample = p;
    totals.set(key, entry);
  }
  return [...totals.entries()]
    .sort((a, b) => b[1].ms - a[1].ms)
    .slice(0, TOP_N)
    .map(([key, { ms, sample, plays: count }]) => toItem(key, ms, sample, count));
}

/**
 * Builds the album grouping key.
 *
 * Name + artist alone splits any album whose tracks aren't all credited to the
 * album artist: a soundtrack came out as two entries, 571 min under its
 * composer and 164 min under a featured artist, competing in the same ranking.
 *
 * Keying on album_id alone doesn't fix it either, because the historical
 * import fills ids in gradually — mixing id-keyed and name-keyed groups while
 * a backfill is in flight splits one album into *more* pieces, not fewer.
 *
 * So: resolve each album name to its id first, and only when that name maps to
 * exactly one id across the whole library. Names with several ids (14 of 5 373
 * here — genuine reissues, and distinct albums sharing a title) keep the old
 * behavior rather than risk merging two different records.
 */
export function buildAlbumKeyFn(plays: RawPlay[]): (p: RawPlay) => string {
  const idsByName = new Map<string, Set<string>>();
  for (const p of plays) {
    if (!p.album_id) continue;
    if (!idsByName.has(p.album_name)) idsByName.set(p.album_name, new Set());
    idsByName.get(p.album_name)!.add(p.album_id);
  }

  const unambiguousId = new Map<string, string>();
  for (const [name, ids] of idsByName) {
    if (ids.size === 1) unambiguousId.set(name, [...ids][0]!);
  }

  return (p) => unambiguousId.get(p.album_name) ?? p.album_id ?? `${p.album_name}__${p.artist_name}`;
}

function windowFor(
  plays: RawPlay[],
  sinceMs: number | null,
  images: ImageCaches,
  albumKey: (p: RawPlay) => string,
): OverviewWindow {
  const scoped = sinceMs === null ? plays : plays.filter((p) => Date.parse(p.played_at) >= sinceMs);
  const { artistImageCache, albumImageCache } = images;
  return {
    topArtists: topN(
      scoped,
      (p) => p.artist_name,
      (name, ms, sample, count) => ({
        name,
        minutes: Math.round(ms / 60000),
        plays: count,
        imageUrl: sample.artist_id ? artistImageCache[sample.artist_id]?.imageUrl ?? null : null,
        spotifyUrl: sample.artist_id ? artistUrl(sample.artist_id) : null,
        id: sample.artist_id,
      }),
      (p) => p.artist_id !== null,
    ),
    topTracks: topN(
      scoped,
      (p) => `${p.track_name}__${p.artist_name}`,
      (_key, ms, sample, count) => ({
        name: sample.track_name,
        sublabel: sample.artist_name,
        minutes: Math.round(ms / 60000),
        plays: count,
        imageUrl: sample.album_id ? albumImageCache[sample.album_id]?.imageUrl ?? null : null,
        spotifyUrl: sample.track_uri ? trackUrl(sample.track_uri) : null,
        id: sample.track_uri ? trackId(sample.track_uri) : null,
        albumId: sample.album_id,
      }),
      (p) => p.album_id !== null,
    ),
    topAlbums: topN(
      scoped,
      albumKey,
      (_key, ms, sample, count) => ({
        name: sample.album_name,
        sublabel: sample.artist_name,
        minutes: Math.round(ms / 60000),
        plays: count,
        imageUrl: sample.album_id ? albumImageCache[sample.album_id]?.imageUrl ?? null : null,
        spotifyUrl: sample.album_id ? albumUrl(sample.album_id) : null,
        id: sample.album_id,
      }),
      (p) => p.album_id !== null,
    ),
  };
}

function sumMs(plays: RawPlay[]): number {
  return plays.reduce((sum, p) => sum + effectiveMsPlayed(p), 0);
}

export function buildOverview(plays: RawPlay[], images: ImageCaches): OverviewData {
  const now = Date.now();
  const day = 86_400_000;

  const totalMsByYear: Record<string, number> = {};
  for (const p of plays) {
    const year = p.played_at.slice(0, 4);
    totalMsByYear[year] = (totalMsByYear[year] ?? 0) + effectiveMsPlayed(p);
  }

  const uniqueTracks = new Set(plays.map((p) => p.track_uri)).size;
  const uniqueArtists = new Set(plays.map((p) => p.artist_name)).size;
  const albumKey = buildAlbumKeyFn(plays);
  const uniqueAlbums = new Set(plays.map(albumKey)).size;
  const listeningDays = new Set(plays.map((p) => p.played_at.slice(0, 10))).size;

  const last7d = plays.filter((p) => Date.parse(p.played_at) >= now - 7 * day);
  const prev7d = plays.filter((p) => {
    const t = Date.parse(p.played_at);
    return t >= now - 14 * day && t < now - 7 * day;
  });
  const last30d = plays.filter((p) => Date.parse(p.played_at) >= now - 30 * day);
  const prev30d = plays.filter((p) => {
    const t = Date.parse(p.played_at);
    return t >= now - 60 * day && t < now - 30 * day;
  });

  const pctChange = (current: number, previous: number): number | null => {
    if (previous === 0) return null;
    return (current - previous) / previous;
  };

  return {
    totalMsAllTime: sumMs(plays),
    totalMsByYear,
    uniqueTracks,
    uniqueArtists,
    uniqueAlbums,
    firstPlayDate: plays[0]?.played_at ?? null,
    totalListeningDays: listeningDays,
    windows: {
      last7d: windowFor(plays, now - 7 * day, images, albumKey),
      last30d: windowFor(plays, now - 30 * day, images, albumKey),
      last365d: windowFor(plays, now - 365 * day, images, albumKey),
      allTime: windowFor(plays, null, images, albumKey),
    },
    deltas: {
      last7dVsPrevious7dPct: pctChange(sumMs(last7d), sumMs(prev7d)),
      last30dVsPrevious30dPct: pctChange(sumMs(last30d), sumMs(prev30d)),
    },
  };
}
