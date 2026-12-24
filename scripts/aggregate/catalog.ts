import type { Play } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import { ranked, tally, trackKey } from "./lib/tally.ts";
import type { CatalogData } from "../../src/lib/data-types.ts";

/** Every artist, album and track you listened to at least once, for the
 *  search field. Totals only. */
export function buildSearchCatalog(plays: Play[], catalog: Catalog): CatalogData {
  const artists = ranked(tally(plays, (p) => p.artist_name));
  const albums = ranked(tally(plays, catalog.albumKey));
  const artistIndex = new Map(artists.map((a, i) => [a.sample.artist_name, i]));
  const albumIndex = new Map(albums.map((a, i) => [catalog.albumKey(a.sample), i]));

  return {
    artists: artists.map(({ plays: count, sample }) => {
      const id = catalog.artistId(sample.artist_name);
      return { name: sample.artist_name, id, imageUrl: catalog.artistImage(id), plays: count };
    }),
    albums: albums.map(({ plays: count, sample }) => ({
      name: sample.album_name,
      artist: sample.artist_name,
      id: sample.album_id,
      imageUrl: catalog.albumImage(sample.album_id),
      plays: count,
    })),
    tracks: ranked(tally(plays, trackKey)).map(({ plays: count, sample }) => ({
      name: sample.track_name,
      artist: artistIndex.get(sample.artist_name) ?? -1,
      album: albumIndex.get(catalog.albumKey(sample)) ?? -1,
      plays: count,
    })),
  };
}
