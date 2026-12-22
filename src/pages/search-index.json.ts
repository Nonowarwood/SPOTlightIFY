// Static search index for the top bar, built once with the site. Fetched
// lazily the first time the search field gets focus.
import { albumHref, albumPages, artistHref, artistPages, artists, overview, playlists, playlistHref } from "../lib/app-data";
import { formatPlays } from "../lib/format";
import type { SearchEntry } from "../lib/data-types";


export function GET(): Response {
  const entries: SearchEntry[] = [];
  const seen = new Set<string>();
  const add = (e: SearchEntry) => {
    const key = `${e.kind}|${e.name}|${e.sub}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push(e);
  };

  for (const p of playlists) add({ kind: "playlist", name: p.title, sub: "Playlist", image: null, href: playlistHref(p.slug), hue: p.hue });
  // Artists and albums with their own page first, then the rest (linked to Spotify).
  for (const a of artistPages) add({ kind: "artist", name: a.name, sub: `Artiste · ${formatPlays(a.plays)}`, image: a.imageUrl, href: `/artiste/${a.id}/` });
  for (const a of artists.windows.allTime) {
    if (artistPages.some((page) => page.name === a.name)) continue;
    add({ kind: "artist", name: a.name, sub: `Artiste · ${formatPlays(a.plays)}`, image: a.imageUrl, href: artistHref(a.id, a.name) ?? a.spotifyUrl });
  }
  for (const al of albumPages) add({ kind: "album", name: al.name, sub: `Album · ${al.artist}`, image: al.imageUrl, href: `/album/${al.id}/` });
  for (const w of [overview.windows.allTime, overview.windows.last365d, overview.windows.last30d]) {
    for (const al of w.topAlbums) add({ kind: "album", name: al.name, sub: `Album · ${al.sublabel ?? ""}`, image: al.imageUrl ?? null, href: albumHref(al.id) ?? al.spotifyUrl ?? null });
  }
  for (const p of playlists) {
    for (const t of p.tracks) add({ kind: "track", name: t.name, sub: t.artist, image: t.imageUrl, href: albumHref(t.albumId) ?? t.spotifyUrl });
  }

  return new Response(JSON.stringify(entries), { headers: { "Content-Type": "application/json" } });
}
