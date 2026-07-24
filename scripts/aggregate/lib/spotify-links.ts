// Builds open.spotify.com deep links from the ids/URIs already present on
// every raw play (track_uri, artist_id, album_id) or top-snapshot item (id) —
// no extra Spotify API calls needed, these are just URL templates.

/** Accepts either a bare track id or a `spotify:track:id` URI. */
export function trackId(trackIdOrUri: string): string {
  return trackIdOrUri.split(":").pop()!;
}

/** Accepts either a bare track id or a `spotify:track:id` URI (RawPlay's
 *  track_uri; top-snapshot items only ever have the bare id). */
export function trackUrl(trackIdOrUri: string): string {
  return `https://open.spotify.com/track/${trackId(trackIdOrUri)}`;
}

export function artistUrl(artistId: string): string {
  return `https://open.spotify.com/artist/${artistId}`;
}

export function albumUrl(albumId: string): string {
  return `https://open.spotify.com/album/${albumId}`;
}
