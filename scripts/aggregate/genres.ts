import type { ArtistGenreCache, Play } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";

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

/** Tags that say where the artist is from, not what the music sounds like. */
const NOT_A_GENRE = new Set(["french", "american", "british", "canadian", "japanese", "seen live"]);

function canonical(tag: string): string {
  const lower = tag.trim().toLowerCase();
  return GENRE_ALIASES[lower] ?? lower;
}

/**
 * Tags kept for ranking: canonicalised, then filtered to those backed by
 * enough distinct artists. Computed once over the whole library so that every
 * year uses the same vocabulary — a tag that's noise overall is noise in 2024
 * too.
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
    if (artists.size >= MIN_ARTISTS_PER_GENRE && !NOT_A_GENRE.has(name)) keep.add(name);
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

/** Below this share of the listening time, the genres known so far say too
 *  little: the Last.fm cache takes days to catch up after a big import. */
const MIN_COVERAGE = 0.5;

/** Returns a function giving the main genres of any set of plays, by
 *  listening time. An artist's minutes are split evenly across its genres. */
export function buildGenreRanker(genreCache: ArtistGenreCache): (plays: Play[], size: number) => string[] {
  const vocabulary = buildVocabulary(genreCache);
  return (plays, size) => {
    const totals = new Map<string, number>();
    let coveredMs = 0;
    let totalMs = 0;
    for (const p of plays) {
      const ms = effectiveMsPlayed(p);
      totalMs += ms;
      const genres = p.artist_id ? genresFor(p.artist_id, genreCache, vocabulary) : [];
      if (genres.length === 0) continue;
      coveredMs += ms;
      for (const genre of genres) totals.set(genre, (totals.get(genre) ?? 0) + ms / genres.length);
    }
    if (coveredMs < totalMs * MIN_COVERAGE) return [];
    return [...totals]
      .sort((a, b) => b[1] - a[1])
      .slice(0, size)
      .map(([name]) => name);
  };
}
