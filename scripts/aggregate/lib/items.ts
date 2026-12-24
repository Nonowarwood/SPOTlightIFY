// Turns ranked groups of plays into the items the pages show: names, your
// numbers, artwork and links. One place, so every ranking looks the same.
import type { AlbumImageCache, ArtistImageCache, Play } from "./types.ts";
import type { Tally } from "./tally.ts";
import { artistIdsByName, buildAlbumKeyFn, ranked, tally, trackKey } from "./tally.ts";
import { albumUrl, artistUrl, trackUrl } from "./spotify-links.ts";
import type { AlbumRank, ArtistRank, PlaylistTrack, TrackInfo } from "../../../src/lib/data-types.ts";

export interface ImageCaches {
  artistImageCache: ArtistImageCache;
  albumImageCache: AlbumImageCache;
}

export const toMinutes = (ms: number): number => Math.round(ms / 60_000);

export interface Catalog {
  albumKey: (p: Play) => string;
  artistId: (name: string) => string | null;
  albumImage: (id: string | null) => string | null;
  artistImage: (id: string | null) => string | null;
  /** Name, artwork and links of a track, without any figure. */
  describeTrack: (sample: Play) => TrackInfo;
  topTracks: (plays: Play[], size: number) => PlaylistTrack[];
  topArtists: (plays: Play[], size: number) => ArtistRank[];
  topAlbums: (plays: Play[], size: number) => AlbumRank[];
}

/** Built once over the whole history, then used on any subset of it. */
export function buildCatalog(plays: Play[], images: ImageCaches): Catalog {
  const albumKey = buildAlbumKeyFn(plays);
  const artistIds = artistIdsByName(plays);
  const artistId = (name: string) => artistIds.get(name) ?? null;
  const albumImage = (id: string | null) => (id ? (images.albumImageCache[id]?.imageUrl ?? null) : null);
  const artistImage = (id: string | null) => (id ? (images.artistImageCache[id]?.imageUrl ?? null) : null);

  const describeTrack = (sample: Play): TrackInfo => ({
    name: sample.track_name,
    artist: sample.artist_name,
    artistId: artistId(sample.artist_name),
    album: sample.album_name,
    albumId: sample.album_id,
    imageUrl: albumImage(sample.album_id),
    spotifyUrl: sample.track_uri ? trackUrl(sample.track_uri) : null,
    durationMs: sample.track_duration_ms,
  });
  const toTrack = ({ plays, ms, sample }: Tally): PlaylistTrack => ({ ...describeTrack(sample), plays, minutes: toMinutes(ms) });

  return {
    albumKey,
    artistId,
    albumImage,
    artistImage,
    describeTrack,
    topTracks: (scope, size) => ranked(tally(scope, trackKey)).slice(0, size).map(toTrack),
    topArtists: (scope, size) =>
      ranked(tally(scope, (p) => p.artist_name))
        .slice(0, size)
        .map(({ plays: count, ms, sample }) => {
          const id = artistId(sample.artist_name);
          return {
            id,
            name: sample.artist_name,
            plays: count,
            minutes: toMinutes(ms),
            imageUrl: artistImage(id),
            spotifyUrl: id ? artistUrl(id) : null,
          };
        }),
    topAlbums: (scope, size) =>
      ranked(tally(scope, albumKey))
        .slice(0, size)
        .map(({ plays: count, ms, sample }) => ({
          id: sample.album_id,
          name: sample.album_name,
          artist: sample.artist_name,
          plays: count,
          minutes: toMinutes(ms),
          imageUrl: albumImage(sample.album_id),
          spotifyUrl: sample.album_id ? albumUrl(sample.album_id) : null,
        })),
  };
}
