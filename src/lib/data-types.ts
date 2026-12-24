// Shapes of the aggregate JSON files under public/data/*.json, generated at
// build time by scripts/aggregate/ and read by the pages as they render.
//
// IMPORTANT: nothing in this file's shapes should ever carry a raw per-event
// array with individual timestamps — that data must stay in the private
// spotlightify-data repo. See scripts/aggregate/index.ts's size tripwire.
//
// Everywhere below, `plays` counts plays of 30 s or more (Spotify's own
// threshold) and is what every ranking is sorted by; `minutes` adds up all
// the listening, shorter plays included.

export interface ArtistRank {
  id: string | null;
  name: string;
  plays: number;
  minutes: number;
  imageUrl: string | null;
  spotifyUrl: string | null;
}

export interface AlbumRank {
  id: string | null;
  name: string;
  artist: string;
  plays: number;
  minutes: number;
  imageUrl: string | null;
  spotifyUrl: string | null;
}

export type WindowKey = "last30d" | "last365d" | "allTime";

/** Top artists and albums of each period of the home page. */
export interface TopsData {
  windows: Record<WindowKey, { artists: ArtistRank[]; albums: AlbumRank[] }>;
}

export interface TrendsData {
  /** Every month since the first play, empty ones at zero. */
  monthly: { month: string; minutes: number }[];
}

export interface HeatmapData {
  calendar: { date: string; minutes: number }[];
  /** [dayOfWeek 0=Mon..6=Sun][hour 0..23] = minutes, over all history */
  hourDayMatrix: number[][];
}

export interface RecordsData {
  longestStreakDays: number;
  /** Bounds of the longest run (YYYY-MM-DD), so the figure can name its dates. */
  longestStreakStart: string | null;
  longestStreakEnd: string | null;
  currentStreakDays: number;
  longestSessionMinutes: number;
}

/** Two weeks or more without any recorded play (YYYY-MM-DD, inclusive). */
export interface DataGap {
  from: string;
  to: string;
  days: number;
}

export interface MetaData {
  generatedAt: string;
  recordCount: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  gaps: DataGap[];
  /** Problems found by spotlightify-data's daily health check, in plain
   *  French; empty when everything works. */
  alerts: string[];
  /** When that check last ran; null before its first run. */
  checkedAt: string | null;
}

/** Most-recent-first list of individual plays for the player bar and the
 *  "Écoutés récemment" shelf. Deliberately excludes played_at/any timestamp —
 *  this is the one place in the pipeline that exposes an ordered sequence of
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

/** Live status from the Cloudflare Pages Function at /api/now-playing —
 *  not part of the aggregate pipeline, fetched directly by the client. */
export interface NowPlayingData {
  isPlaying: boolean;
  /** Spotify couldn't be reached: unknown, rather than "nothing playing". */
  unavailable?: boolean;
  track?: string;
  artist?: string;
  album?: string;
  albumArt?: string | null;
  progressMs?: number;
  durationMs?: number;
  trackUrl?: string | null;
  albumId?: string | null;
}

export interface TrackInfo {
  name: string;
  artist: string;
  artistId: string | null;
  album: string;
  albumId: string | null;
  imageUrl: string | null;
  spotifyUrl: string | null;
  durationMs: number;
}

/** One row of a ranking of tracks. */
export interface PlaylistTrack extends TrackInfo {
  plays: number;
  minutes: number;
  /** Places gained (+) or lost (−) in the list, or "new" to it. Absent when
   *  there is nothing solid to compare with. */
  move?: number | "new";
}

/** A generated playlist (see scripts/aggregate/playlists.ts). */
export interface Playlist {
  slug: string;
  title: string;
  description: string;
  /** Hue (0–360) of the generated cover and the page header. */
  hue: number;
  tracks: PlaylistTrack[];
  totalDurationMs: number;
  /** The span `move` covers ("en un an"), or null without arrows. */
  movedOver: string | null;
}

export interface PlaylistsData {
  playlists: Playlist[];
}

/** Everything you ever listened to for 30 s, most played first, behind the
 *  search field. Tracks point into the two other lists by index. */
export interface CatalogData {
  artists: { name: string; id: string | null; imageUrl: string | null; plays: number }[];
  albums: { name: string; artist: string; id: string | null; imageUrl: string | null; plays: number }[];
  tracks: { name: string; artist: number; album: number; plays: number }[];
}

/** /search-index.json (src/pages/search-index.json.ts): the catalog above in
 *  rows, to stay small. `art` is the last part of a Spotify image URL ("" when
 *  there is none) and `page` is 1 when the site has a page for it. */
export interface SearchIndex {
  /** Playlists, years and months. */
  lists: [name: string, sub: string, href: string, hue: number][];
  artists: [name: string, plays: number, id: string, art: string, page: 0 | 1][];
  albums: [name: string, artist: string, plays: number, id: string, art: string, page: 0 | 1][];
  tracks: [name: string, artist: number, album: number, plays: number][];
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
  /** Rank among all your artists, by plays. */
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

/** Totals of a year or of a month. */
export interface RecapStats {
  minutes: number;
  plays: number;
  tracks: number;
  artists: number;
  albums: number;
  listeningDays: number;
  /** Artists heard for the first time; null for the very first period, where
   *  everything is new. */
  newArtists: number | null;
}

export interface MonthRecap extends RecapStats {
  /** "2026-06" */
  month: string;
  topTracks: PlaylistTrack[];
  topArtists: ArtistRank[];
  topAlbums: AlbumRank[];
}

export interface YearRecap extends RecapStats {
  year: string;
  /** First and last day with a play. */
  from: string;
  to: string;
  topTracks: PlaylistTrack[];
  topArtists: ArtistRank[];
  topAlbums: AlbumRank[];
  monthly: { month: string; minutes: number }[];
  /** The most played track of each month. */
  monthTracks: { month: string; track: PlaylistTrack }[];
  bestMonth: { month: string; minutes: number } | null;
  bestDay: { day: string; minutes: number } | null;
  /** Hour of the day (0–23) with the most listening. */
  bestHour: number | null;
  longestStreakDays: number;
  /** Most played artist among those first heard that year. */
  discovery: ArtistRank | null;
  genres: string[];
  /** Minutes of the year before, when both were recorded in full. */
  previousMinutes: number | null;
}

export interface RecapsData {
  /** Oldest first. */
  years: YearRecap[];
  months: MonthRecap[];
}

export interface HabitTrack extends TrackInfo {
  /** Times it was started, however briefly. */
  starts: number;
  /** Times you moved on within 30 s. */
  skips: number;
}

/** How you listen, from the Spotify export only (scripts/aggregate/habits.ts). */
export interface HabitsData {
  /** Last day the export covers. */
  until: string;
  /** Tracks started, the base of every share below. */
  starts: number;
  skippedShare: number;
  shuffleShare: number;
  devices: { name: string; minutes: number }[];
  /** ISO country codes. */
  countries: { code: string; minutes: number }[];
  endings: { key: "finished" | "next" | "replaced" | "back" | "stopped"; count: number }[];
  mostSkipped: HabitTrack[];
  neverSkipped: HabitTrack[];
}
