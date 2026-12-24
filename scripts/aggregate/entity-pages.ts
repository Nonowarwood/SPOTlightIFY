import type { AlbumDetailsCache, ArtistGenreCache, Play } from "./lib/types.ts";
import { byPlays, effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import { toMinutes as minutes } from "./lib/items.ts";
import type { Tally } from "./lib/tally.ts";
import { bump, mostCommon } from "./lib/tally.ts";
import { parisDay } from "./lib/paris-time.ts";
import { monthRange } from "./trends.ts";
import { albumUrl, artistUrl, trackId, trackUrl } from "./lib/spotify-links.ts";
import type {
  AlbumPage,
  AlbumPagesData,
  ArtistPage,
  ArtistPagesData,
  EntityTrack,
  PlaylistsData,
  RecapsData,
  RecentPlaysData,
  TopsData,
} from "../../src/lib/data-types.ts";

/** Pages are generated for every artist played a few times and for the most
 *  played albums, plus everything the site links to anywhere; the rest link
 *  out to Spotify. Bounded so the build and these files stay small (an
 *  aggregate, not a dump). */
const MIN_ARTIST_PLAYS = 5;
const TOP_ALBUMS = 400;
const ARTIST_TOP_TRACKS = 10;
const ARTIST_ALBUMS = 12;
const MONTHS = 24;

interface Caches {
  albumDetailsCache: AlbumDetailsCache;
  genreCache: ArtistGenreCache;
}

interface Linked {
  tops: TopsData;
  playlists: PlaylistsData;
  recentPlays: RecentPlaysData;
  recaps: RecapsData;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

function count(map: Map<string, number>, key: string | null): void {
  if (key) map.set(key, (map.get(key) ?? 0) + 1);
}

/** How many of these got at least one play that counts. */
const listened = (map: Map<string, Tally>): number => [...map.values()].filter((t) => t.plays > 0).length;

/** The last `n` months, oldest first ("2024-08" keys, Paris time). */
function lastMonths(n: number, now: number): string[] {
  const to = parisDay(now).slice(0, 7);
  const [y, m] = to.split("-").map(Number) as [number, number];
  const from = new Date(Date.UTC(y, m - n, 1)).toISOString().slice(0, 7);
  return monthRange(from, to);
}

export function buildEntityPages(
  plays: Play[],
  catalog: Catalog,
  caches: Caches,
  linked: Linked,
  now = Date.now(),
): { artists: ArtistPagesData; albums: AlbumPagesData } {
  const { albumKey } = catalog;
  const totalMs = plays.reduce((sum, p) => sum + effectiveMsPlayed(p), 0);
  const months = lastMonths(MONTHS, now);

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
    sample: Play;
  }
  const artistAcc = new Map<string, ArtistAcc>();
  const albumAcc = new Map<string, AlbumAcc>();

  for (const p of plays) {
    const ms = effectiveMsPlayed(p);
    const counted = isCountedPlay(p);

    let a = artistAcc.get(p.artist_name);
    if (!a) {
      a = { name: p.artist_name, ms: 0, plays: 0, ids: new Map(), tracks: new Map(), albums: new Map(), months: new Map(), first: "" };
      artistAcc.set(p.artist_name, a);
    }
    a.ms += ms;
    if (counted) {
      a.plays++;
      a.first ||= p.day;
    }
    count(a.ids, p.artist_id);
    bump(a.tracks, p.track_name, p);
    bump(a.albums, albumKey(p), p);
    const month = p.day.slice(0, 7);
    a.months.set(month, (a.months.get(month) ?? 0) + ms);

    const key = albumKey(p);
    let al = albumAcc.get(key);
    if (!al) {
      al = { key, ms: 0, plays: 0, ids: new Map(), artistNames: new Map(), artistIds: new Map(), byTrackId: new Map(), byTrackName: new Map(), first: "", sample: p };
      albumAcc.set(key, al);
    }
    al.ms += ms;
    if (counted) {
      al.plays++;
      al.first ||= p.day;
    }
    count(al.ids, p.album_id);
    count(al.artistNames, p.artist_name);
    count(al.artistIds, p.artist_id);
    if (p.track_uri) bump(al.byTrackId, trackId(p.track_uri), p);
    bump(al.byTrackName, fold(p.track_name), p);
    if (!al.sample.album_id && p.album_id) al.sample = p;
  }

  // ───── Albums ─────
  const rankedAlbums = [...albumAcc.values()].sort(byPlays);
  const albumRank = new Map(rankedAlbums.map((al, i) => [al.key, i + 1]));
  const wantedAlbumIds = new Set<string>();
  const recaps = [...linked.recaps.years, ...linked.recaps.months];
  const linkedTracks = [...linked.playlists.playlists.flatMap((pl) => pl.tracks), ...recaps.flatMap((r) => r.topTracks)];
  const linkedAlbums = [...Object.values(linked.tops.windows).flatMap((w) => w.albums), ...recaps.flatMap((r) => r.topAlbums)];
  const linkedArtists = [...Object.values(linked.tops.windows).flatMap((w) => w.artists), ...recaps.flatMap((r) => r.topArtists)];
  for (const x of linkedAlbums) if (x.id) wantedAlbumIds.add(x.id);
  for (const t of linkedTracks) if (t.albumId) wantedAlbumIds.add(t.albumId);
  for (const x of linked.recentPlays.albums) if (x.id) wantedAlbumIds.add(x.id);

  const albumPages: AlbumPage[] = [];
  const seenAlbumIds = new Set<string>();
  rankedAlbums.forEach((al, i) => {
    const id = mostCommon(al.ids);
    if (!id || seenAlbumIds.has(id) || (i >= TOP_ALBUMS && !wantedAlbumIds.has(id))) return;
    seenAlbumIds.add(id);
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
      imageUrl: catalog.albumImage(id) ?? details?.imageUrl ?? null,
      spotifyUrl: albumUrl(id),
      releaseDate: details?.releaseDate || null,
      releaseDatePrecision: details?.releaseDatePrecision || null,
      label: details?.label ?? null,
      totalTracks: hasDetails ? details.totalTracks : tracks.length,
      rank: albumRank.get(al.key)!,
      plays: al.plays,
      minutes: minutes(al.ms),
      firstMonth: (al.first || al.sample.day).slice(0, 7),
      tracksPlayed: tracks.filter((t) => t.plays > 0).length,
      tracks,
    });
  });

  // ───── Artists ─────
  const rankedArtists = [...artistAcc.values()].sort(byPlays);
  const wantedArtists = new Set(rankedArtists.filter((a) => a.plays >= MIN_ARTIST_PLAYS).map((a) => a.name));
  for (const x of linkedArtists) wantedArtists.add(x.name);
  for (const t of linkedTracks) wantedArtists.add(t.artist);
  for (const x of linkedAlbums) wantedArtists.add(x.artist);
  for (const x of linked.recentPlays.albums) wantedArtists.add(x.sublabel);
  for (const al of albumPages) wantedArtists.add(al.artist);

  const artistPages: ArtistPage[] = [];
  // Two spellings of a name can share an id; the page goes to the first.
  const seenIds = new Set<string>();
  rankedArtists.forEach((a, i) => {
    const id = mostCommon(a.ids);
    if (!id || seenIds.has(id) || !wantedArtists.has(a.name)) return;
    seenIds.add(id);

    const topTracks: EntityTrack[] = [...a.tracks.values()]
      .sort(byPlays)
      .slice(0, ARTIST_TOP_TRACKS)
      .map((t) => ({
        name: t.sample.track_name,
        albumId: t.sample.album_id,
        albumName: t.sample.album_name,
        imageUrl: catalog.albumImage(t.sample.album_id),
        spotifyUrl: t.sample.track_uri ? trackUrl(t.sample.track_uri) : null,
        durationMs: t.sample.track_duration_ms,
        plays: t.plays,
        minutes: minutes(t.ms),
      }));

    const albums = [...a.albums.values()]
      .sort(byPlays)
      .slice(0, ARTIST_ALBUMS)
      .map((t) => {
        const albumId = t.sample.album_id;
        return {
          id: albumId,
          name: t.sample.album_name,
          imageUrl: catalog.albumImage(albumId),
          year: albumId ? (caches.albumDetailsCache[albumId]?.releaseDate?.slice(0, 4) || null) : null,
          plays: t.plays,
          minutes: minutes(t.ms),
        };
      });

    artistPages.push({
      id,
      name: a.name,
      imageUrl: catalog.artistImage(id),
      genres: (caches.genreCache[id]?.genres ?? []).slice(0, 5),
      spotifyUrl: artistUrl(id),
      rank: i + 1,
      plays: a.plays,
      minutes: minutes(a.ms),
      share: totalMs ? Math.round((a.ms / totalMs) * 10000) / 10000 : 0,
      trackCount: listened(a.tracks),
      albumCount: listened(a.albums),
      firstMonth: a.first.slice(0, 7),
      monthly: months.map((m) => ({ month: m, minutes: minutes(a.months.get(m) ?? 0) })),
      topTracks,
      albums,
    });
  });

  return { artists: { artists: artistPages }, albums: { albums: albumPages } };
}
