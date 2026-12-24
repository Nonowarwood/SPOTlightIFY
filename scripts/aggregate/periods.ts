import type { Play } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { trackKey } from "./lib/tally.ts";
import { toMinutes } from "./lib/items.ts";
import type { PeriodKey, PeriodsData, PeriodStats } from "../../src/lib/data-types.ts";

const DAY_MS = 86_400_000;

const PERIOD_DAYS: Record<PeriodKey, number | null> = {
  last7d: 7,
  last30d: 30,
  last365d: 365,
  allTime: null,
};

export const sumMs = (plays: Play[]): number => plays.reduce((sum, p) => sum + effectiveMsPlayed(p), 0);

/** Total time (every start), and what the plays that count are made of: a
 *  track skipped after 10 seconds isn't one you listened to, nor ranked. */
export function summarize(plays: Play[], albumKey: (p: Play) => string) {
  const counted = plays.filter(isCountedPlay);
  const tracks = new Set<string>();
  const artists = new Set<string>();
  const albums = new Set<string>();
  const days = new Set<string>();
  for (const p of counted) {
    tracks.add(trackKey(p));
    artists.add(p.artist_name);
    albums.add(albumKey(p));
    days.add(p.day);
  }
  return { ms: sumMs(plays), counted: counted.length, tracks, artists, albums, days };
}

/** First-ever play (that counts) of each artist, to count and name
 *  discoveries. */
export function firstPlays(plays: Play[]): Map<string, Play> {
  const first = new Map<string, Play>();
  for (const p of plays) if (isCountedPlay(p) && !first.has(p.artist_name)) first.set(p.artist_name, p);
  return first;
}

/** Headline numbers for each period of the home page: listening time,
 *  plays, distinct tracks/artists/albums, discoveries, and the change
 *  against the period just before. Aggregates only. */
export function buildPeriods(plays: Play[], albumKey: (p: Play) => string, now = Date.now()): PeriodsData {
  const first = firstPlays(plays);
  const firstPlayMs = plays[0]?.t ?? now;

  const periods = {} as Record<PeriodKey, PeriodStats>;
  for (const [key, days] of Object.entries(PERIOD_DAYS) as [PeriodKey, number | null][]) {
    const since = days === null ? firstPlayMs : now - days * DAY_MS;
    const s = summarize(plays.filter((p) => p.t >= since), albumKey);

    let previousMinutes: number | null = null;
    if (days !== null) {
      previousMinutes = toMinutes(sumMs(plays.filter((p) => p.t >= since - days * DAY_MS && p.t < since)));
    }
    const minutes = toMinutes(s.ms);
    const spanDays = Math.max(1, Math.ceil((now - since) / DAY_MS));

    periods[key] = {
      key,
      minutes,
      plays: s.counted,
      tracks: s.tracks.size,
      artists: s.artists.size,
      albums: s.albums.size,
      newArtists: [...s.artists].filter((a) => first.get(a)!.t >= since).length,
      listeningDays: s.days.size,
      spanDays,
      minutesPerDay: Math.round(minutes / spanDays),
      previousMinutes,
      // No meaningful percentage against an empty previous period.
      deltaPct: previousMinutes ? Math.round(((minutes - previousMinutes) / previousMinutes) * 100) : null,
      since: days === null ? (plays[0]?.day ?? null) : null,
    };
  }
  return { periods };
}
