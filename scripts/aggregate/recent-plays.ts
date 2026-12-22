import type { AlbumImageCache, RawPlay } from "./lib/types.ts";
import { albumUrl, trackId, trackUrl } from "./lib/spotify-links.ts";
import type { RecentPlaysData } from "../../src/lib/data-types.ts";

const DEFAULT_LIMIT = 10;
const RECENT_ALBUMS = 12;
/** How far back to look for distinct recent albums. */
const ALBUM_LOOKBACK = 500;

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

  // Spotify's "Écoutés récemment" lists albums, not tracks: one entry per
  // album, most recently played first.
  const albums: RecentPlaysData["albums"] = [];
  const seen = new Set<string>();
  for (const p of plays.slice(-ALBUM_LOOKBACK).reverse()) {
    const key = p.album_id ?? `${p.album_name}__${p.artist_name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    albums.push({
      name: p.album_name,
      sublabel: p.artist_name,
      imageUrl: p.album_id ? (albumImageCache[p.album_id]?.imageUrl ?? null) : null,
      spotifyUrl: p.album_id ? albumUrl(p.album_id) : null,
      id: p.album_id,
    });
    if (albums.length === RECENT_ALBUMS) break;
  }

  return {
    albums,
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
