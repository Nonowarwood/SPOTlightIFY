import type { Play } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import { ranked, tally, trackKey } from "./lib/tally.ts";
import type { Playlist, PlaylistsData } from "../../src/lib/data-types.ts";

const DAY_MS = 86_400_000;

interface PlaylistSpec {
  slug: string;
  title: string;
  description: string;
  /** null = all time */
  days: number | null;
  size: number;
  /** Hue of the generated cover and of the page header. */
  hue: number;
  /** The movement arrows compare the list with itself this many days earlier.
   *  Long lists move slowly, so they look further back. */
  lookbackDays: number;
  /** The same thing in words. */
  movedOver: string;
}

const SPECS: PlaylistSpec[] = [
  { slug: "cette-semaine", title: "Cette semaine", description: "Ce que tu as le plus écouté ces 7 derniers jours.", days: 7, size: 30, hue: 330, lookbackDays: 7, movedOver: "en une semaine" },
  { slug: "top-du-mois", title: "Top 50 du mois", description: "Tes 50 titres les plus écoutés ces 30 derniers jours.", days: 30, size: 50, hue: 265, lookbackDays: 30, movedOver: "en 30 jours" },
  { slug: "top-de-l-annee", title: "Top 50 de l’année", description: "Tes 50 titres les plus écoutés ces 12 derniers mois.", days: 365, size: 50, hue: 200, lookbackDays: 90, movedOver: "en 3 mois" },
  { slug: "top-de-tout-temps", title: "Top 100 de tout temps", description: "Tes 100 titres les plus écoutés depuis le début.", days: null, size: 100, hue: 25, lookbackDays: 365, movedOver: "en un an" },
];

/** Below this many ranked tracks (as a share of the list's size), the period
 *  before is too thin to compare with: everything would read as "new". */
const MIN_PREVIOUS_SHARE = 0.5;

/** Rank of each track in the same list `lookbackDays` ago, or null when there
 *  wasn't enough of it. */
function previousRanks(plays: Play[], spec: PlaylistSpec, now: number): Map<string, number> | null {
  const until = now - spec.lookbackDays * DAY_MS;
  const since = spec.days === null ? -Infinity : until - spec.days * DAY_MS;
  const order = ranked(tally(plays.filter((p) => p.t >= since && p.t < until), trackKey));
  if (order.length < spec.size * MIN_PREVIOUS_SHARE) return null;
  return new Map(order.map((entry, i) => [trackKey(entry.sample), i + 1]));
}

/** Generated playlists for the Spotify-style library: top tracks per time
 *  window, ranked by number of plays, each with its move in the list. Aggregates only (no timestamps). */
export function buildPlaylists(plays: Play[], catalog: Catalog, now = Date.now()): PlaylistsData {
  const playlists: Playlist[] = SPECS.map((spec) => {
    const scoped = spec.days === null ? plays : plays.filter((p) => p.t >= now - spec.days! * DAY_MS);
    const before = previousRanks(plays, spec, now);
    const tracks = catalog.topTracks(scoped, spec.size).map((track, i) => {
      if (!before) return track;
      const was = before.get(`${track.name}__${track.artist}`);
      return { ...track, move: was === undefined || was > spec.size ? ("new" as const) : was - (i + 1) };
    });
    return {
      slug: spec.slug,
      title: spec.title,
      description: spec.description,
      hue: spec.hue,
      movedOver: before ? spec.movedOver : null,
      tracks,
      totalDurationMs: tracks.reduce((sum, t) => sum + t.durationMs, 0),
    };
  });
  return { playlists };
}
