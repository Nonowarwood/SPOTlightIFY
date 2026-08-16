import type { AlbumDetailsCache, ArtistGenreCache } from "./lib/types.ts";
import type {
  ArtistsData,
  CatalogDetailsData,
  OverviewData,
  RankedItem,
  RecentPlaysData,
  RecordsData,
} from "../../src/lib/data-types.ts";

/**
 * Walks every RankedItem-bearing structure already built by the other
 * aggregators to find which albums/artists actually show up somewhere on
 * the site right now, then looks those (and only those) up in the two
 * detail caches checked out from spotlightify-data. Anything not yet in a
 * cache (played too recently for the poller/enrichment job to have caught
 * up — see worker/'s runPoll()) is simply left out; the frontend detail
 * sheet falls back to its basic view (name/image/link) for those.
 */
function collectReferencedIds(
  overview: OverviewData,
  artists: ArtistsData,
  records: RecordsData,
  recentPlays: RecentPlaysData,
): { albumIds: Set<string>; artistIds: Set<string> } {
  const albumIds = new Set<string>();
  const artistIds = new Set<string>();

  const addTrack = (item: RankedItem) => {
    if (item.albumId) albumIds.add(item.albumId);
  };
  const addAlbum = (item: RankedItem) => {
    if (item.id) albumIds.add(item.id);
  };
  const addArtist = (item: RankedItem) => {
    if (item.id) artistIds.add(item.id);
  };

  for (const w of Object.values(overview.windows)) {
    w.topArtists.forEach(addArtist);
    w.topTracks.forEach(addTrack);
    w.topAlbums.forEach(addAlbum);
  }

  // The Artistes page ranks far deeper than the Overview rail, and its rows
  // open the same detail sheet — without this their genres would come back
  // empty past the top 15.
  for (const window of Object.values(artists.windows)) {
    for (const artist of window) {
      if (artist.id) artistIds.add(artist.id);
    }
  }

  records.mostReplayed.forEach(addTrack);

  recentPlays.items.forEach((item) => {
    if (item.albumId) albumIds.add(item.albumId);
  });

  return { albumIds, artistIds };
}

export function buildCatalogDetails(
  overview: OverviewData,
  artistsData: ArtistsData,
  records: RecordsData,
  recentPlays: RecentPlaysData,
  albumDetailsCache: AlbumDetailsCache,
  genreCache: ArtistGenreCache,
): CatalogDetailsData {
  const { albumIds, artistIds } = collectReferencedIds(overview, artistsData, records, recentPlays);

  const albums: CatalogDetailsData["albums"] = {};
  for (const id of albumIds) {
    const cached = albumDetailsCache[id];
    if (!cached) continue;
    albums[id] = {
      name: cached.name,
      label: cached.label,
      releaseDate: cached.releaseDate,
      releaseDatePrecision: cached.releaseDatePrecision,
      totalTracks: cached.totalTracks,
      imageUrl: cached.imageUrl,
      tracks: cached.tracks,
    };
  }

  // Genres come from the existing Last.fm-sourced cache (see genres.ts) —
  // Spotify's own artist endpoint doesn't expose genres/popularity/
  // followers on this app's access tier.
  const artists: CatalogDetailsData["artists"] = {};
  for (const id of artistIds) {
    const cached = genreCache[id];
    if (!cached) continue;
    artists[id] = { genres: cached.genres };
  }

  return { albums, artists };
}
