// Mirrors spotlightify-data's scripts/lib/types.ts#RawPlay exactly — duplicated
// here because it lives in a separate private repo that this one only ever
// reads a checked-out copy of at build time (see .github/workflows/build-deploy.yml).
// If you change the schema in spotlightify-data, update this file to match.
export interface RawPlay {
  played_at: string;
  track_uri: string;
  track_name: string;
  artist_name: string;
  artist_id: string | null;
  album_name: string;
  album_id: string | null;
  ms_played: number | null;
  track_duration_ms: number;
  reason_start: string | null;
  reason_end: string | null;
  shuffle: boolean | null;
  skipped: boolean | null;
  platform: string | null;
  conn_country: string | null;
  source: "historical" | "recently-played";
}

/** A play as the aggregators see it: the raw record plus its instant, already
 *  resolved to Paris time once by parse-raw.ts. Use `day`/`hour` for anything
 *  calendar-based, never a slice of `played_at` (that's UTC). */
export interface Play extends RawPlay {
  /** played_at in ms. Both sources stamp the moment the play *ended*. */
  t: number;
  /** Paris calendar day, YYYY-MM-DD. */
  day: string;
  /** Paris hour, 0–23. */
  hour: number;
}

export interface ArtistGenreCache {
  [artistId: string]: {
    name: string;
    genres: string[];
    fetchedAt: string;
  };
}

export interface ArtistImageCache {
  [artistId: string]: {
    name: string;
    imageUrl: string | null;
    fetchedAt: string;
  };
}

export interface AlbumImageCache {
  [albumId: string]: {
    name: string;
    imageUrl: string | null;
    fetchedAt: string;
  };
}

/** Mirrors spotlightify-data's scripts/lib/types.ts#AlbumDetailsCache. */
export interface AlbumDetailsCache {
  [albumId: string]: {
    name: string;
    label: string | null;
    releaseDate: string;
    releaseDatePrecision: string;
    totalTracks: number;
    imageUrl: string | null;
    tracks: { id: string; name: string; durationMs: number; trackNumber: number }[];
    fetchedAt: string;
  };
}

/** Best-available listened duration: real ms_played for historical records,
 *  falls back to the track's full duration for live-poller records (the
 *  closest approximation available — see RawPlay's source-dependent fields). */
export function effectiveMsPlayed(record: RawPlay): number {
  return record.ms_played ?? record.track_duration_ms;
}

/** Spotify's own threshold for counting a stream: 30 s or more. Shorter
 *  plays still add their minutes, they just aren't an "écoute". */
export const COUNTED_PLAY_MS = 30_000;

export function isCountedPlay(record: RawPlay): boolean {
  return effectiveMsPlayed(record) >= COUNTED_PLAY_MS;
}

/** The one ranking rule of the site: number of plays, listening time to
 *  break ties. The cards show plays, so the order has to follow them. */
export const byPlays = (a: { plays: number; ms: number }, b: { plays: number; ms: number }): number =>
  b.plays - a.plays || b.ms - a.ms;
