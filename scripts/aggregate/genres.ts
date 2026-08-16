import type { ArtistGenreCache, RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";
import type { GenresData } from "../../src/lib/data-types.ts";

// Capped at 8 to match CATEGORICAL_COLORS' length (src/lib/theme.ts) — more
// slices than colors means the donut chart repeats colors, which reads as
// two genres being the same category.
const TOP_N = 8;

/**
 * Last.fm tags are crowd-sourced, so the cache carries a few that aren't
 * genres at all. "martin" ranked 5th overall on a single artist (CORTIS,
 * tagged `korean, martin`) — someone's tag, not a category of music.
 *
 * A tag has to be vouched for by at least this many distinct artists to
 * count. Two is enough to drop one-off noise while keeping genuinely niche
 * genres that only a couple of artists in the library belong to.
 */
const MIN_ARTISTS_PER_GENRE = 2;

/**
 * Tags that name the same music. Last.fm has no canonical vocabulary, so the
 * same listening arrives under several labels and gets counted as separate
 * genres competing in the same ranking — "korean" sat 4th while "k-pop" sat
 * 1st, splitting one body of listening across two rows.
 */
const GENRE_ALIASES: Record<string, string> = {
  korean: "k-pop",
  kpop: "k-pop",
  "korean pop": "k-pop",
  jpop: "j-pop",
  "japanese pop": "j-pop",
  "hip hop": "hip-hop",
  hiphop: "hip-hop",
  rnb: "r&b",
  "rhythm and blues": "r&b",
  "electronic dance music": "edm",
};

function canonical(tag: string): string {
  const lower = tag.trim().toLowerCase();
  return GENRE_ALIASES[lower] ?? lower;
}

/**
 * Tags kept for ranking: canonicalised, then filtered to those backed by
 * enough distinct artists. Computed once over the whole library so that the
 * per-year breakdowns use the same vocabulary as the all-time list — a tag
 * that's noise overall is noise in 2024 too.
 */
function buildVocabulary(genreCache: ArtistGenreCache): Set<string> {
  const artistsPerGenre = new Map<string, Set<string>>();
  for (const [artistId, entry] of Object.entries(genreCache)) {
    for (const tag of entry.genres) {
      const name = canonical(tag);
      if (!artistsPerGenre.has(name)) artistsPerGenre.set(name, new Set());
      artistsPerGenre.get(name)!.add(artistId);
    }
  }
  const keep = new Set<string>();
  for (const [name, artists] of artistsPerGenre) {
    if (artists.size >= MIN_ARTISTS_PER_GENRE) keep.add(name);
  }
  return keep;
}

/** Canonical, de-duplicated, vocabulary-filtered genres for one artist. */
function genresFor(
  artistId: string,
  genreCache: ArtistGenreCache,
  vocabulary: Set<string>,
): string[] {
  const raw = genreCache[artistId]?.genres ?? [];
  const out = new Set<string>();
  for (const tag of raw) {
    const name = canonical(tag);
    if (vocabulary.has(name)) out.add(name);
  }
  return [...out];
}

/** When an artist has multiple genres, split their listening minutes evenly
 *  across those genres so per-genre totals still sum to the real total. */
function accumulate(
  plays: RawPlay[],
  genreCache: ArtistGenreCache,
  vocabulary: Set<string>,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const p of plays) {
    if (!p.artist_id) continue;
    const genres = genresFor(p.artist_id, genreCache, vocabulary);
    if (genres.length === 0) continue;
    const share = effectiveMsPlayed(p) / 60000 / genres.length;
    for (const genre of genres) {
      totals.set(genre, (totals.get(genre) ?? 0) + share);
    }
  }
  return totals;
}

function toRanked(totals: Map<string, number>): { name: string; minutes: number }[] {
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([name, minutes]) => ({ name, minutes: Math.round(minutes) }));
}

export function buildGenres(plays: RawPlay[], genreCache: ArtistGenreCache): GenresData {
  const vocabulary = buildVocabulary(genreCache);
  const topGenres = toRanked(accumulate(plays, genreCache, vocabulary));

  // How much listening the ranking actually speaks for. The Last.fm cache
  // fills in over days, so this is well under 1 right after a big import —
  // and a top-genre list built on a fraction of the library shouldn't present
  // itself as the whole picture.
  let coveredMs = 0;
  let totalMs = 0;
  for (const p of plays) {
    const ms = effectiveMsPlayed(p);
    totalMs += ms;
    if (p.artist_id && genresFor(p.artist_id, genreCache, vocabulary).length > 0) coveredMs += ms;
  }

  const byYearPlays = new Map<string, RawPlay[]>();
  for (const p of plays) {
    const year = p.played_at.slice(0, 4);
    if (!byYearPlays.has(year)) byYearPlays.set(year, []);
    byYearPlays.get(year)!.push(p);
  }

  const byYear: Record<string, { name: string; minutes: number }[]> = {};
  for (const [year, yearPlays] of byYearPlays) {
    byYear[year] = toRanked(accumulate(yearPlays, genreCache, vocabulary));
  }

  return { topGenres, byYear, coverage: totalMs === 0 ? 0 : coveredMs / totalMs };
}
