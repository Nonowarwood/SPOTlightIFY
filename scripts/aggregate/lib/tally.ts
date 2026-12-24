import type { Play } from "./types.ts";
import { byPlays, effectiveMsPlayed, isCountedPlay } from "./types.ts";

/** Everything the rankings need about one group of plays. */
export interface Tally {
  ms: number;
  plays: number;
  /** Supplies names, artwork and links for the whole group. */
  sample: Play;
}

const isIdentified = (p: Play): boolean => p.album_id !== null && p.artist_id !== null;

export function bump(map: Map<string, Tally>, key: string, p: Play): void {
  const entry = map.get(key);
  if (!entry) {
    map.set(key, { ms: effectiveMsPlayed(p), plays: isCountedPlay(p) ? 1 : 0, sample: p });
    return;
  }
  entry.ms += effectiveMsPlayed(p);
  if (isCountedPlay(p)) entry.plays++;
  // Freshly imported plays have no Spotify ids until the backfill reaches
  // them, which would blank the artwork and link of the whole group: prefer
  // any later play that knows them.
  if (!isIdentified(entry.sample) && isIdentified(p)) entry.sample = p;
}

export function tally(plays: Play[], keyOf: (p: Play) => string): Map<string, Tally> {
  const map = new Map<string, Tally>();
  for (const p of plays) bump(map, keyOf(p), p);
  return map;
}

/** Groups ranked by plays, leaving out those never really listened to
 *  (only skipped within 30 s). */
export function ranked(map: Map<string, Tally>): Tally[] {
  return [...map.values()].filter((t) => t.plays > 0).sort(byPlays);
}

/** Same song on several releases counts as one track. */
export const trackKey = (p: Play): string => `${p.track_name}__${p.artist_name}`;

export function mostCommon(counts: Map<string, number>): string | null {
  let best: string | null = null;
  let n = -1;
  for (const [key, count] of counts) {
    if (count > n) {
      best = key;
      n = count;
    }
  }
  return best;
}

/**
 * Artist name → Spotify id. The export names the *album* artist while the id
 * is the *track's* first artist, so on a compilation or a soundtrack a single
 * play can carry someone else's id. The most frequent one is the right one.
 */
export function artistIdsByName(plays: Play[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const p of plays) {
    if (!p.artist_id) continue;
    const ids = counts.get(p.artist_name) ?? new Map<string, number>();
    ids.set(p.artist_id, (ids.get(p.artist_id) ?? 0) + 1);
    counts.set(p.artist_name, ids);
  }
  return new Map([...counts].map(([name, ids]) => [name, mostCommon(ids)!]));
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
 * exactly one id across the whole library. Names with several ids (genuine
 * reissues, and distinct albums sharing a title) keep the id, or name +
 * artist, rather than risk merging two different records.
 */
export function buildAlbumKeyFn(plays: Play[]): (p: Play) => string {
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
