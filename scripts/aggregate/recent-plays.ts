import type { AlbumImageCache, RawPlay } from "./lib/types.ts";
import { trackId, trackUrl } from "./lib/spotify-links.ts";
import type { RecentPlaysData } from "../../src/lib/data-types.ts";

const DEFAULT_LIMIT = 10;

/** Most-recent-first, track/artist/cover only — see RecentPlaysData's own
 *  comment for why played_at is deliberately excluded. */
export function buildRecentPlays(
  plays: RawPlay[],
  albumImageCache: AlbumImageCache,
  limit = DEFAULT_LIMIT,
): RecentPlaysData {
  // plays is already sorted ascending by played_at (see parse-raw.ts) — the
  // tail, reversed, is the most recent plays first.
  const recent = plays.slice(-limit).reverse();
  return {
    items: recent.map((p) => ({
      name: p.track_name,
      sublabel: p.artist_name,
      imageUrl: p.album_id ? (albumImageCache[p.album_id]?.imageUrl ?? null) : null,
      spotifyUrl: p.track_uri ? trackUrl(p.track_uri) : null,
      id: p.track_uri ? trackId(p.track_uri) : null,
      albumId: p.album_id,
    })),
  };
}
