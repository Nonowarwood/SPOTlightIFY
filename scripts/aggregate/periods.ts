import type { RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { buildAlbumKeyFn } from "./overview.ts";
import type { PeriodKey, PeriodsData, PeriodStats } from "../../src/lib/data-types.ts";

const DAY_MS = 86_400_000;

const WINDOW_DAYS: Record<PeriodKey, number | null> = {
  last7d: 7,
  last30d: 30,
  last365d: 365,
  allTime: null,
};

function summarize(plays: RawPlay[], albumKey: (p: RawPlay) => string) {
  let ms = 0;
  let counted = 0;
  const tracks = new Set<string>();
  const artists = new Set<string>();
  const albums = new Set<string>();
  const days = new Set<string>();
  for (const p of plays) {
    ms += effectiveMsPlayed(p);
    if (isCountedPlay(p)) counted++;
    tracks.add(`${p.track_name}__${p.artist_name}`);
    artists.add(p.artist_name);
    albums.add(albumKey(p));
    days.add(p.played_at.slice(0, 10));
  }
  return { ms, counted, tracks, artists, albums, days };
}

/** Headline numbers for each period of the home page: listening time,
 *  plays, distinct tracks/artists/albums, discoveries, and the change
 *  against the period just before. Aggregates only. */
export function buildPeriods(plays: RawPlay[]): PeriodsData {
  const now = Date.now();
  const albumKey = buildAlbumKeyFn(plays);

  // First-ever play of each artist, to count discoveries.
  const firstSeen = new Map<string, number>();
  for (const p of plays) {
    if (!firstSeen.has(p.artist_name)) firstSeen.set(p.artist_name, Date.parse(p.played_at));
  }
  const firstPlayMs = plays.length ? Date.parse(plays[0]!.played_at) : now;

  const periods = {} as Record<PeriodKey, PeriodStats>;
  for (const [key, days] of Object.entries(WINDOW_DAYS) as [PeriodKey, number | null][]) {
    const since = days === null ? firstPlayMs : now - days * DAY_MS;
    const scoped = plays.filter((p) => Date.parse(p.played_at) >= since);
    const s = summarize(scoped, albumKey);

    let previousMinutes: number | null = null;
    if (days !== null) {
      const before = plays.filter((p) => {
        const t = Date.parse(p.played_at);
        return t >= since - days * DAY_MS && t < since;
      });
      previousMinutes = Math.round(before.reduce((sum, p) => sum + effectiveMsPlayed(p), 0) / 60000);
    }
    const minutes = Math.round(s.ms / 60000);
    const spanDays = Math.max(1, Math.ceil((now - since) / DAY_MS));

    periods[key] = {
      key,
      minutes,
      plays: s.counted,
      tracks: s.tracks.size,
      artists: s.artists.size,
      albums: s.albums.size,
      newArtists: [...s.artists].filter((a) => (firstSeen.get(a) ?? 0) >= since).length,
      listeningDays: s.days.size,
      spanDays,
      minutesPerDay: Math.round(minutes / spanDays),
      previousMinutes,
      // No meaningful percentage against an empty previous period.
      deltaPct: previousMinutes ? Math.round(((minutes - previousMinutes) / previousMinutes) * 100) : null,
      since: days === null && plays.length ? plays[0]!.played_at.slice(0, 10) : null,
    };
  }
  return { periods };
}
