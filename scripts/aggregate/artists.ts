import type { ArtistImageCache, RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { artistUrl } from "./lib/spotify-links.ts";
import type { ArtistsData, ArtistRank, ArtistWindowKey } from "../../src/lib/data-types.ts";

/**
 * Deeper than the Overview's top-15 rail: this backs a page whose whole job is
 * the ranking, so it goes far enough to be worth scrolling. Kept bounded
 * rather than emitting all 2 671 artists — past a hundred the minutes are
 * single-session noise, and the file has to stay an aggregate.
 */
const TOP_N = 100;

const WINDOW_DAYS: Record<ArtistWindowKey, number | null> = {
  last30d: 30,
  last365d: 365,
  allTime: null,
};

interface Totals {
  ms: number;
  plays: number;
  /** First play that carries an artist_id — supplies artwork and the link. */
  identified: RawPlay | null;
  sample: RawPlay;
}

function rank(plays: RawPlay[], artistImageCache: ArtistImageCache): ArtistRank[] {
  const totals = new Map<string, Totals>();

  for (const p of plays) {
    // Grouped by name, like every other artist ranking on the site: the
    // historical export has no ids at all, so keying on artist_id would drop
    // most of the library until the backfill finishes.
    const entry = totals.get(p.artist_name) ?? { ms: 0, plays: 0, identified: null, sample: p };
    entry.ms += effectiveMsPlayed(p);
    if (isCountedPlay(p)) entry.plays++;
    if (!entry.identified && p.artist_id) entry.identified = p;
    totals.set(p.artist_name, entry);
  }

  return [...totals.entries()]
    .sort((a, b) => b[1].ms - a[1].ms)
    .slice(0, TOP_N)
    .map(([name, t]) => {
      const id = t.identified?.artist_id ?? null;
      return {
        name,
        minutes: Math.round(t.ms / 60000),
        plays: t.plays,
        imageUrl: id ? artistImageCache[id]?.imageUrl ?? null : null,
        spotifyUrl: id ? artistUrl(id) : null,
        id,
      };
    });
}

export function buildArtists(plays: RawPlay[], artistImageCache: ArtistImageCache): ArtistsData {
  const now = Date.now();
  const windows = {} as Record<ArtistWindowKey, ArtistRank[]>;

  for (const [key, days] of Object.entries(WINDOW_DAYS) as [ArtistWindowKey, number | null][]) {
    const scoped =
      days === null
        ? plays
        : plays.filter((p) => Date.parse(p.played_at) >= now - days * 86_400_000);
    windows[key] = rank(scoped, artistImageCache);
  }

  return {
    windows,
    totalArtists: new Set(plays.map((p) => p.artist_name)).size,
  };
}
