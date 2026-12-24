// The top bar's search: matching over everything you ever listened to.
import type { SearchIndex } from "./data-types";
import { formatPlays } from "./format";
import { unpackImage } from "./spotify-image";

export type SearchKind = "artist" | "album" | "track" | "list";

export interface SearchHit {
  kind: SearchKind;
  name: string;
  sub: string;
  image: string | null;
  href: string | null;
  hue?: number;
}

interface Entry {
  kind: SearchKind;
  /** Position in its list of the index, already sorted by plays. */
  i: number;
  /** What is matched: the name first, then whose it is. */
  name: string;
  rest: string;
}

/** Lower case without accents, so "remi" finds "Rémi". */
export const fold = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export interface SearchEngine {
  /** Every match of each kind, best first. */
  search: (query: string) => Map<SearchKind, number[]>;
  describe: (kind: SearchKind, i: number) => SearchHit;
}

export function buildEngine(index: SearchIndex): SearchEngine {
  const artistName = (i: number) => index.artists[i]?.[0] ?? "";
  const entries: Entry[] = [
    ...index.artists.map(([name], i): Entry => ({ kind: "artist", i, name: fold(name), rest: "" })),
    ...index.tracks.map(([name, artist], i): Entry => ({ kind: "track", i, name: fold(name), rest: fold(artistName(artist)) })),
    ...index.albums.map(([name, artist], i): Entry => ({ kind: "album", i, name: fold(name), rest: fold(artist) })),
    ...index.lists.map(([name], i): Entry => ({ kind: "list", i, name: fold(name), rest: "" })),
  ];

  const albumHref = (i: number): string | null => {
    const album = index.albums[i];
    if (!album?.[3]) return null;
    return album[5] ? `/album/${album[3]}/` : `https://open.spotify.com/album/${album[3]}`;
  };

  return {
    search(query) {
      const q = fold(query.trim());
      const words = q.split(/\s+/).filter(Boolean);
      // 0: the name starts with it, 1: one of its words does, 2: elsewhere in
      // the name, 3: only with the artist's name. Plays decide within each.
      const found = new Map<SearchKind, number[][]>();
      if (words.length === 0) return new Map();
      for (const e of entries) {
        let rank: number;
        if (e.name.startsWith(q)) rank = 0;
        else if (e.name.includes(` ${q}`) || e.name.includes(`(${q}`)) rank = 1;
        else if (e.name.includes(q)) rank = 2;
        else if (words.every((w) => e.name.includes(w) || e.rest.includes(w))) rank = 3;
        else continue;
        const buckets = found.get(e.kind) ?? [[], [], [], []];
        buckets[rank]!.push(e.i);
        found.set(e.kind, buckets);
      }
      return new Map([...found].map(([kind, buckets]) => [kind, buckets.flat()]));
    },

    describe(kind, i) {
      if (kind === "artist") {
        const [name, plays, id, art, page] = index.artists[i]!;
        const href = id ? (page ? `/artiste/${id}/` : `https://open.spotify.com/artist/${id}`) : null;
        return { kind, name, sub: `Artiste · ${formatPlays(plays)}`, image: unpackImage(art, "photo"), href };
      }
      if (kind === "album") {
        const [name, artist, plays, , art] = index.albums[i]!;
        return { kind, name, sub: `${artist} · ${formatPlays(plays)}`, image: unpackImage(art, "cover"), href: albumHref(i) };
      }
      if (kind === "track") {
        const [name, artist, album, plays] = index.tracks[i]!;
        const art = index.albums[album]?.[4] ?? "";
        return { kind, name, sub: `${artistName(artist)} · ${formatPlays(plays)}`, image: unpackImage(art, "cover"), href: albumHref(album) };
      }
      const [name, sub, href, hue] = index.lists[i]!;
      return { kind, name, sub, image: null, href, hue };
    },
  };
}
