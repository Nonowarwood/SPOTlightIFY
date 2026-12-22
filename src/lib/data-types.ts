// Shapes of the aggregate JSON files under public/data/*.json, generated at
// build time by scripts/aggregate/. Shared between the aggregation script and
// the client-side page scripts that fetch these files after the gate unlocks.
//
// IMPORTANT: nothing in this file's shapes should ever carry a raw per-event
// array with individual timestamps — that data must stay in the private
// spotlightify-data repo. See scripts/aggregate/index.ts's size tripwire.

export interface RankedItem {
  name: string;
  sublabel?: string;
  minutes: number;
  /** Plays of 30 s or more. */
  plays?: number;
  imageUrl?: string | null;
  /** open.spotify.com link for this track/artist/album, when its id is known. */
  spotifyUrl?: string | null;
  /** Bare Spotify id of this item itself (track/artist/album depending on
   *  context) — used to look up richer info in catalog-details.json. */
  id?: string | null;
  /** Tracks only: the parent album's id, to look up release date/duration/
   *  track position from catalog-details.json's albums map. */
  albumId?: string | null;
}

export interface OverviewWindow {
  topArtists: RankedItem[];
  topTracks: RankedItem[];
  topAlbums: RankedItem[];
}

export interface OverviewData {
  totalMsAllTime: number;
  totalMsByYear: Record<string, number>;
  uniqueTracks: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  firstPlayDate: string | null;
  totalListeningDays: number;
  windows: {
    last7d: OverviewWindow;
    last30d: OverviewWindow;
    last365d: OverviewWindow;
    allTime: OverviewWindow;
  };
  deltas: {
    last7dVsPrevious7dPct: number | null;
    last30dVsPrevious30dPct: number | null;
  };
}

export interface TrendsData {
  daily: { date: string; minutes: number }[];
  monthly: { month: string; minutes: number }[];
  rollingAverage28d: { date: string; minutes: number }[];
}

export interface HeatmapData {
  calendar: { date: string; minutes: number }[];
  /** [dayOfWeek 0=Mon..6=Sun][hour 0..23] = minutes, over all history */
  hourDayMatrix: number[][];
  /** Same shape, restricted to the week in progress. Resets every Monday:
   *  the aggregation reruns on each build, so the boundary simply moves. */
  hourDayMatrixThisWeek: number[][];
  /** Monday of the week in progress, YYYY-MM-DD in Paris time. */
  weekStart: string;
}

export type ArtistWindowKey = "last30d" | "last365d" | "allTime";

export interface ArtistRank {
  name: string;
  minutes: number;
  /** Number of plays, shown alongside minutes — a short track played 200
   *  times and a long one played 20 can total the same listening time. */
  plays: number;
  imageUrl: string | null;
  spotifyUrl: string | null;
  id: string | null;
}

/** Backs the Artistes page: a deeper ranking than the Overview's top-15 rail,
 *  in its own file so the Overview doesn't pay for data it never shows. */
export interface ArtistsData {
  windows: Record<ArtistWindowKey, ArtistRank[]>;
  /** Distinct artists across all history, for the page's subtitle. */
  totalArtists: number;
}

export interface GenresData {
  topGenres: { name: string; minutes: number }[];
  byYear: Record<string, { name: string; minutes: number }[]>;
  /** Share of listening minutes whose artist has known genres, 0–1. The
   *  Last.fm cache backfills over days, so the ranking speaks for only part
   *  of the library and says so on the page. */
  coverage: number;
}

export interface SoundData {
  /** True only when the averages rest on enough of your listening to mean
   *  something — see MIN_COVERAGE in scripts/aggregate/sound.ts. */
  available: boolean;
  avgEnergy?: number;
  avgValence?: number;
  avgDanceability?: number;
  /** Share of plays the averages were computed from, 0–1. Always present, so
   *  the page can explain *why* the mood analysis is unavailable rather than
   *  just hiding it. */
  coverage: number;
  /** Distinct tracks with audio-features, and distinct tracks overall. */
  tracksCovered: number;
  tracksTotal: number;
}

export interface RecordsData {
  longestStreakDays: number;
  currentStreakDays: number;
  /** Bounds of the longest run (YYYY-MM-DD), so the figure can name its dates. */
  longestStreakStart: string | null;
  longestStreakEnd: string | null;
  /** Day the current run began; null when there is no run in progress. */
  currentStreakStart: string | null;
  /** null when no historical-source data with a real skip flag has been imported yet. */
  skipRate: number | null;
  /** Plays the skip rate was measured on — the live poller doesn't report
   *  skip state, so this is well below the total play count. */
  skipRateSampleSize: number;
  discoveryByMonth: { month: string; newArtists: number; newTracks: number }[];
  mostReplayed: RankedItem[];
  longestSessionMinutes: number;
}

export interface MetaData {
  generatedAt: string;
  recordCount: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  soundAvailable: boolean;
}

/** Most-recent-first list of individual plays for the "Dernières écoutes"
 *  Overview section. Deliberately excludes played_at/any timestamp — this is
 *  the one place in the pipeline that exposes an ordered sequence of
 *  individual plays (title/artist/cover only), a conscious, narrow exception
 *  to the aggregate-only rule at the top of this file. */
export interface RecentPlaysData {
  /** Distinct albums, most recently played first (no timestamps). */
  albums: {
    name: string;
    sublabel: string;
    imageUrl: string | null;
    spotifyUrl: string | null;
    id: string | null;
  }[];
  items: {
    name: string;
    sublabel: string;
    imageUrl: string | null;
    spotifyUrl: string | null;
    id: string | null;
    albumId: string | null;
  }[];
}

/** Compact lookup of richer catalog metadata (label/release date/tracklist
 *  for albums, genres for artists) for the product-sheet detail view — kept
 *  separate from the ranked-item lists above (rather than embedded in each)
 *  since the same album/artist often repeats across several windows/lists;
 *  a shared lookup avoids duplicating its tracklist every time. Only
 *  contains entries for items that actually appear somewhere on the site
 *  right now (see scripts/aggregate/catalog-details.ts), not the full
 *  historical cache — keeps this file small regardless of how large that
 *  cache grows over time.
 *
 *  Artists carry genres only (sourced from the existing Last.fm-based
 *  cache, see genres.ts) — Spotify's own popularity/follower counts aren't
 *  available: this app's access tier strips them from the single-artist
 *  endpoint entirely (confirmed empirically), and there's no equivalent on
 *  Last.fm worth conflating with them. */
export interface CatalogDetailsData {
  albums: Record<
    string,
    {
      name: string;
      label: string | null;
      releaseDate: string;
      releaseDatePrecision: string;
      totalTracks: number;
      imageUrl: string | null;
      tracks: { id: string; name: string; durationMs: number; trackNumber: number }[];
    }
  >;
  artists: Record<string, { genres: string[] }>;
}

/** Live status from the Cloudflare Pages Function at /api/now-playing —
 *  not part of the aggregate pipeline, fetched directly by the client. */
export interface NowPlayingData {
  isPlaying: boolean;
  track?: string;
  artist?: string;
  album?: string;
  albumArt?: string | null;
  progressMs?: number;
  durationMs?: number;
  trackUrl?: string | null;
  albumId?: string | null;
}

/** One row of a generated playlist (see scripts/aggregate/playlists.ts). */
export interface PlaylistTrack {
  name: string;
  artist: string;
  artistId: string | null;
  album: string;
  albumId: string | null;
  imageUrl: string | null;
  spotifyUrl: string | null;
  durationMs: number;
  /** Plays of 30 s or more, Spotify's own threshold for a stream. */
  plays: number;
  minutes: number;
}

export interface Playlist {
  slug: string;
  title: string;
  description: string;
  /** Hue (0–360) of the generated cover and the page header. */
  hue: number;
  tracks: PlaylistTrack[];
  totalDurationMs: number;
}

export interface PlaylistsData {
  playlists: Playlist[];
}

/** One entry of /search-index.json (src/pages/search-index.json.ts). */
export interface SearchEntry {
  kind: "playlist" | "artist" | "album" | "track";
  name: string;
  sub: string;
  image: string | null;
  href: string | null;
  /** Generated playlist covers have no image, only a hue. */
  hue?: number;
}

export type PeriodKey = "last7d" | "last30d" | "last365d" | "allTime";

/** Headline numbers of one period (scripts/aggregate/periods.ts). */
export interface PeriodStats {
  key: PeriodKey;
  minutes: number;
  plays: number;
  tracks: number;
  artists: number;
  albums: number;
  /** Artists played for the very first time in this period. */
  newArtists: number;
  listeningDays: number;
  spanDays: number;
  minutesPerDay: number;
  /** Minutes in the equal period just before (null for all time). */
  previousMinutes: number | null;
  deltaPct: number | null;
  /** First day of the history (all time only). */
  since: string | null;
}

export interface PeriodsData {
  periods: Record<PeriodKey, PeriodStats>;
}

/** A track on an artist page. */
export interface EntityTrack {
  name: string;
  albumId: string | null;
  albumName: string;
  imageUrl: string | null;
  spotifyUrl: string | null;
  durationMs: number;
  plays: number;
  minutes: number;
}

export interface ArtistPage {
  id: string;
  name: string;
  imageUrl: string | null;
  genres: string[];
  spotifyUrl: string;
  /** Rank among all your artists, by listening time. */
  rank: number;
  plays: number;
  minutes: number;
  /** Share of your total listening time (0–1). */
  share: number;
  trackCount: number;
  albumCount: number;
  /** "2023-08" */
  firstMonth: string;
  /** Last 24 months, oldest first. */
  monthly: { month: string; minutes: number }[];
  topTracks: EntityTrack[];
  albums: { id: string | null; name: string; imageUrl: string | null; year: string | null; plays: number; minutes: number }[];
}

export interface ArtistPagesData {
  artists: ArtistPage[];
}

export interface AlbumPage {
  id: string;
  name: string;
  artist: string;
  artistId: string | null;
  imageUrl: string | null;
  spotifyUrl: string;
  releaseDate: string | null;
  releaseDatePrecision: string | null;
  label: string | null;
  totalTracks: number;
  rank: number;
  plays: number;
  minutes: number;
  firstMonth: string;
  tracksPlayed: number;
  tracks: { id: string | null; name: string; trackNumber: number; durationMs: number; plays: number; minutes: number; spotifyUrl: string | null }[];
}

export interface AlbumPagesData {
  albums: AlbumPage[];
}

/** The Spotify profile shown top right and on /profil/ (all null until
 *  spotlightify-data has fetched it once). */
export interface ProfileData {
  displayName: string | null;
  imageUrl: string | null;
  followers: number | null;
  url: string | null;
}
