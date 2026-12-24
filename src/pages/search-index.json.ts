// Static search index for the top bar, built once with the site and fetched
// the first time the search field gets focus: everything you ever listened
// to, most played first, plus the site's playlists, years and months.
import catalogJson from "../../public/data/catalog.json";
import { albumPages, artistPages, monthHref, monthHue, months, playlistHref, playlists, yearHref, yearHue, years } from "../lib/app-data";
import { formatMonth } from "../lib/format";
import { packImage } from "../lib/spotify-image";
import type { CatalogData, SearchIndex } from "../lib/data-types";

export function GET(): Response {
  const catalog = catalogJson as unknown as CatalogData;
  const artistIds = new Set(artistPages.map((a) => a.id));
  const albumIds = new Set(albumPages.map((a) => a.id));
  // An artist whose photo comes from an album cover is packed like a cover,
  // which the photo prefix can't rebuild: keep those whole.
  const packPhoto = (url: string | null) =>
    url?.includes("/ab67616d00001e02") ? `/${url.split("/image/")[1]}` : packImage(url);

  const index: SearchIndex = {
    lists: [
      ...playlists.map((p): SearchIndex["lists"][number] => [p.title, "Playlist", playlistHref(p.slug), p.hue]),
      ...[...years].reverse().map((y): SearchIndex["lists"][number] => [`Ton année ${y.year}`, "Rétrospective", yearHref(y.year), yearHue(y.year)]),
      ...[...months].reverse().map((m): SearchIndex["lists"][number] => [formatMonth(m.month, true), "Ton mois", monthHref(m.month)!, monthHue(m.month)]),
    ],
    artists: catalog.artists.map((a) => [a.name, a.plays, a.id ?? "", packPhoto(a.imageUrl), a.id && artistIds.has(a.id) ? 1 : 0]),
    albums: catalog.albums.map((a) => [a.name, a.artist, a.plays, a.id ?? "", packImage(a.imageUrl), a.id && albumIds.has(a.id) ? 1 : 0]),
    tracks: catalog.tracks.map((t) => [t.name, t.artist, t.album, t.plays]),
  };
  return new Response(JSON.stringify(index), { headers: { "Content-Type": "application/json" } });
}
