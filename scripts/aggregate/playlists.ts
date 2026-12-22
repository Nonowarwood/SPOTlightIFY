import type { AlbumImageCache, RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { trackUrl } from "./lib/spotify-links.ts";
import type { Playlist, PlaylistsData, PlaylistTrack } from "../../src/lib/data-types.ts";

const DAY_MS = 86_400_000;

interface PlaylistSpec {
  slug: string;
  title: string;
  description: string;
  /** null = all time */
  days: number | null;
  size: number;
  /** Hue of the generated cover and of the page header. */
  hue: number;
}

const SPECS: PlaylistSpec[] = [
  { slug: "cette-semaine", title: "Cette semaine", description: "Ce que tu as le plus écouté ces 7 derniers jours.", days: 7, size: 30, hue: 330 },
  { slug: "top-du-mois", title: "Top 50 du mois", description: "Tes 50 titres les plus écoutés ces 30 derniers jours.", days: 30, size: 50, hue: 265 },
  { slug: "top-de-l-annee", title: "Top 50 de l’année", description: "Tes 50 titres les plus écoutés ces 12 derniers mois.", days: 365, size: 50, hue: 200 },
  { slug: "top-de-tout-temps", title: "Top 100 de tout temps", description: "Tes 100 titres les plus écoutés depuis le début.", days: null, size: 100, hue: 25 },
];

function topTracks(plays: RawPlay[], size: number, albumImageCache: AlbumImageCache): PlaylistTrack[] {
  const groups = new Map<string, { plays: number; ms: number; sample: RawPlay }>();
  for (const p of plays) {
    const key = `${p.track_name}__${p.artist_name}`;
    const g = groups.get(key) ?? { plays: 0, ms: 0, sample: p };
    g.ms += effectiveMsPlayed(p);
    if (isCountedPlay(p)) g.plays++;
    // Same reasoning as overview.ts: the sample supplies cover + link, so
    // prefer one that carries the Spotify ids.
    if (!g.sample.album_id && p.album_id) g.sample = p;
    groups.set(key, g);
  }

  return [...groups.values()]
    .sort((a, b) => b.plays - a.plays || b.ms - a.ms)
    .slice(0, size)
    .map(({ plays: count, ms, sample }) => ({
      name: sample.track_name,
      artist: sample.artist_name,
      artistId: sample.artist_id,
      album: sample.album_name,
      albumId: sample.album_id,
      imageUrl: sample.album_id ? (albumImageCache[sample.album_id]?.imageUrl ?? null) : null,
      spotifyUrl: sample.track_uri ? trackUrl(sample.track_uri) : null,
      durationMs: sample.track_duration_ms,
      plays: count,
      minutes: Math.round(ms / 60_000),
    }));
}

/** Generated playlists for the Spotify-style library: top tracks per time
 *  window, ranked by number of plays. Aggregates only (no timestamps). */
export function buildPlaylists(plays: RawPlay[], albumImageCache: AlbumImageCache): PlaylistsData {
  const now = Date.now();
  const playlists: Playlist[] = SPECS.map((spec) => {
    const scoped =
      spec.days === null ? plays : plays.filter((p) => Date.parse(p.played_at) >= now - spec.days! * DAY_MS);
    const tracks = topTracks(scoped, spec.size, albumImageCache);
    return {
      slug: spec.slug,
      title: spec.title,
      description: spec.description,
      hue: spec.hue,
      tracks,
      totalDurationMs: tracks.reduce((sum, t) => sum + t.durationMs, 0),
    };
  });
  return { playlists };
}
