import type { AlbumDetailsCache, AlbumImageCache, ArtistGenreCache, ArtistImageCache, RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { albumUrl, artistUrl, trackId, trackUrl } from "./lib/spotify-links.ts";
import { buildAlbumKeyFn } from "./overview.ts";
import type {
  AlbumPage,
  AlbumPagesData,
  ArtistPage,
  ArtistPagesData,
  ArtistsData,
  EntityTrack,
  OverviewData,
  PlaylistsData,
  RecentPlaysData,
} from "../../src/lib/data-types.ts";

/** Pages are generated for the most-played artists and albums, plus every
 *  one the site links to anywhere; the rest link out to Spotify. Bounded so
 *  the build and these files stay small (an aggregate, not a dump). */
const TOP_ARTISTS = 300;
const TOP_ALBUMS = 400;
const ARTIST_TOP_TRACKS = 10;
const ARTIST_ALBUMS = 12;
const MONTHS = 24;

interface Caches {
  artistImageCache: ArtistImageCache;
  albumImageCache: AlbumImageCache;
  albumDetailsCache: AlbumDetailsCache;
  genreCache: ArtistGenreCache;
}

interface Linked {
  overview: OverviewData;
  artists: ArtistsData;
  playlists: PlaylistsData;
  recentPlays: RecentPlaysData;
}

interface Tally {
  ms: number;
  plays: number;
  sample: RawPlay;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

function bump(map: Map<string, Tally>, key: string, p: RawPlay, ms: number, counted: boolean): void {
  const t = map.get(key) ?? { ms: 0, plays: 0, sample: p };
  t.ms += ms;
  if (counted) t.plays++;
  // The sample supplies cover and links: prefer one that carries the ids.
  if (!t.sample.album_id && p.album_id) t.sample = p;
  map.set(key, t);
}

function count(map: Map<string, number>, key: string | null): void {
  if (key) map.set(key, (map.get(key) ?? 0) + 1);
}

function mostCommon(map: Map<string, number>): string | null {
  let best: string | null = null;
  let n = -1;
  for (const [k, v] of map) {
    if (v > n) {
      best = k;
      n = v;
    }
  }
  return best;
}

function lastMonths(n: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  }
  return out;
}

const byPlays = (a: Tally, b: Tally) => b.plays - a.plays || b.ms - a.ms;
const minutes = (ms: number) => Math.round(ms / 60000);

export function buildEntityPages(
  plays: RawPlay[],
  caches: Caches,
  linked: Linked,
): { artists: ArtistPagesData; albums: AlbumPagesData } {
  const albumKey = buildAlbumKeyFn(plays);
  const totalMs = plays.reduce((sum, p) => sum + effectiveMsPlayed(p), 0);
  const months = lastMonths(MONTHS);

  // ───── Group every play by artist and by album ─────
  interface ArtistAcc {
    name: string;
    ms: number;
    plays: number;
    ids: Map<string, number>;
    tracks: Map<string, Tally>;
    albums: Map<string, Tally>;
    months: Map<string, number>;
    first: string;
  }
  interface AlbumAcc {
    key: string;
    ms: number;
    plays: number;
    ids: Map<string, number>;
    artistNames: Map<string, number>;
    artistIds: Map<string, number>;
    byTrackId: Map<string, Tally>;
    byTrackName: Map<string, Tally>;
    first: string;
    sample: RawPlay;
  }
  const artistAcc = new Map<string, ArtistAcc>();
  const albumAcc = new Map<string, AlbumAcc>();

  for (const p of plays) {
    const ms = effectiveMsPlayed(p);
    const counted = isCountedPlay(p);

    let a = artistAcc.get(p.artist_name);
    if (!a) {
      a = { name: p.artist_name, ms: 0, plays: 0, ids: new Map(), tracks: new Map(), albums: new Map(), months: new Map(), first: p.played_at };
      artistAcc.set(p.artist_name, a);
    }
    a.ms += ms;
    if (counted) a.plays++;
    count(a.ids, p.artist_id);
    bump(a.tracks, p.track_name, p, ms, counted);
    bump(a.albums, albumKey(p), p, ms, counted);
    const month = p.played_at.slice(0, 7);
    a.months.set(month, (a.months.get(month) ?? 0) + ms);

    const key = albumKey(p);
    let al = albumAcc.get(key);
    if (!al) {
      al = { key, ms: 0, plays: 0, ids: new Map(), artistNames: new Map(), artistIds: new Map(), byTrackId: new Map(), byTrackName: new Map(), first: p.played_at, sample: p };
      albumAcc.set(key, al);
    }
    al.ms += ms;
    if (counted) al.plays++;
    count(al.ids, p.album_id);
    count(al.artistNames, p.artist_name);
    count(al.artistIds, p.artist_id);
    if (p.track_uri) bump(al.byTrackId, trackId(p.track_uri), p, ms, counted);
    bump(al.byTrackName, fold(p.track_name), p, ms, counted);
    if (!al.sample.album_id && p.album_id) al.sample = p;
  }

  // ───── Albums ─────
  const rankedAlbums = [...albumAcc.values()].sort((x, y) => y.ms - x.ms);
  const albumRank = new Map(rankedAlbums.map((al, i) => [al.key, i + 1]));
  const wantedAlbumIds = new Set<string>();
  for (const w of Object.values(linked.overview.windows)) for (const x of w.topAlbums) if (x.id) wantedAlbumIds.add(x.id);
  for (const pl of linked.playlists.playlists) for (const t of pl.tracks) if (t.albumId) wantedAlbumIds.add(t.albumId);
  for (const x of linked.recentPlays.albums) if (x.id) wantedAlbumIds.add(x.id);

  const albumPages: AlbumPage[] = [];
  rankedAlbums.forEach((al, i) => {
    const id = mostCommon(al.ids);
    if (!id || (i >= TOP_ALBUMS && !wantedAlbumIds.has(id))) return;
    const details = caches.albumDetailsCache[id];
    const hasDetails = details && details.tracks.length > 0;

    const tracks = hasDetails
      ? details.tracks.map((t) => {
          const s = al.byTrackId.get(t.id) ?? al.byTrackName.get(fold(t.name));
          return { id: t.id, name: t.name, trackNumber: t.trackNumber, durationMs: t.durationMs, plays: s?.plays ?? 0, minutes: minutes(s?.ms ?? 0), spotifyUrl: trackUrl(t.id) };
        })
      : [...al.byTrackName.values()].sort(byPlays).map((s, n) => ({
          id: s.sample.track_uri ? trackId(s.sample.track_uri) : null,
          name: s.sample.track_name,
          trackNumber: n + 1,
          durationMs: s.sample.track_duration_ms,
          plays: s.plays,
          minutes: minutes(s.ms),
          spotifyUrl: s.sample.track_uri ? trackUrl(s.sample.track_uri) : null,
        }));

    albumPages.push({
      id,
      name: hasDetails && details.name ? details.name : al.sample.album_name,
      artist: mostCommon(al.artistNames) ?? al.sample.artist_name,
      artistId: mostCommon(al.artistIds),
      imageUrl: caches.albumImageCache[id]?.imageUrl ?? details?.imageUrl ?? null,
      spotifyUrl: albumUrl(id),
      releaseDate: details?.releaseDate || null,
      releaseDatePrecision: details?.releaseDatePrecision || null,
      label: details?.label ?? null,
      totalTracks: hasDetails ? details.totalTracks : tracks.length,
      rank: albumRank.get(al.key)!,
      plays: al.plays,
      minutes: minutes(al.ms),
      firstMonth: al.first.slice(0, 7),
      tracksPlayed: tracks.filter((t) => t.plays > 0).length,
      tracks,
    });
  });

  // ───── Artists ─────
  const rankedArtists = [...artistAcc.values()].sort((x, y) => y.ms - x.ms);
  const wantedArtists = new Set(rankedArtists.slice(0, TOP_ARTISTS).map((a) => a.name));
  for (const w of Object.values(linked.overview.windows)) {
    for (const x of w.topArtists) wantedArtists.add(x.name);
    for (const x of [...w.topTracks, ...w.topAlbums]) if (x.sublabel) wantedArtists.add(x.sublabel);
  }
  for (const list of Object.values(linked.artists.windows)) for (const x of list) wantedArtists.add(x.name);
  for (const pl of linked.playlists.playlists) for (const t of pl.tracks) wantedArtists.add(t.artist);
  for (const x of linked.recentPlays.albums) wantedArtists.add(x.sublabel);
  for (const al of albumPages) wantedArtists.add(al.artist);

  const artistPages: ArtistPage[] = [];
  rankedArtists.forEach((a, i) => {
    const id = mostCommon(a.ids);
    if (!id || !wantedArtists.has(a.name)) return;

    const topTracks: EntityTrack[] = [...a.tracks.values()]
      .sort(byPlays)
      .slice(0, ARTIST_TOP_TRACKS)
      .map((t) => ({
        name: t.sample.track_name,
        albumId: t.sample.album_id,
        albumName: t.sample.album_name,
        imageUrl: t.sample.album_id ? (caches.albumImageCache[t.sample.album_id]?.imageUrl ?? null) : null,
        spotifyUrl: t.sample.track_uri ? trackUrl(t.sample.track_uri) : null,
        durationMs: t.sample.track_duration_ms,
        plays: t.plays,
        minutes: minutes(t.ms),
      }));

    const albums = [...a.albums.values()]
      .sort((x, y) => y.ms - x.ms)
      .slice(0, ARTIST_ALBUMS)
      .map((t) => {
        const albumId = t.sample.album_id;
        return {
          id: albumId,
          name: t.sample.album_name,
          imageUrl: albumId ? (caches.albumImageCache[albumId]?.imageUrl ?? null) : null,
          year: albumId ? (caches.albumDetailsCache[albumId]?.releaseDate?.slice(0, 4) || null) : null,
          plays: t.plays,
          minutes: minutes(t.ms),
        };
      });

    artistPages.push({
      id,
      name: a.name,
      imageUrl: caches.artistImageCache[id]?.imageUrl ?? null,
      genres: (caches.genreCache[id]?.genres ?? []).slice(0, 5),
      spotifyUrl: artistUrl(id),
      rank: i + 1,
      plays: a.plays,
      minutes: minutes(a.ms),
      share: totalMs ? Math.round((a.ms / totalMs) * 10000) / 10000 : 0,
      trackCount: a.tracks.size,
      albumCount: a.albums.size,
      firstMonth: a.first.slice(0, 7),
      monthly: months.map((m) => ({ month: m, minutes: minutes(a.months.get(m) ?? 0) })),
      topTracks,
      albums,
    });
  });

  return { artists: { artists: artistPages }, albums: { albums: albumPages } };
}
