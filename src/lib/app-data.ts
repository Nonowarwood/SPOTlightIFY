// Build-time access to the aggregates in public/data/ for the Spotify-style
// pages. They're read once while Astro renders, so the pages ship as plain
// HTML; only the player bar fetches anything live.

import overviewJson from "../../public/data/overview.json";
import artistsJson from "../../public/data/artists.json";
import recentJson from "../../public/data/recent-plays.json";
import playlistsJson from "../../public/data/playlists.json";
import metaJson from "../../public/data/meta.json";
import periodsJson from "../../public/data/periods.json";
import artistPagesJson from "../../public/data/artist-pages.json";
import albumPagesJson from "../../public/data/album-pages.json";
import profileJson from "../../public/data/profile.json";
import heatmapJson from "../../public/data/heatmap.json";
import trendsJson from "../../public/data/trends.json";
import recordsJson from "../../public/data/records.json";
import type {
  AlbumPagesData,
  ArtistPagesData,
  ArtistsData,
  HeatmapData,
  MetaData,
  OverviewData,
  PeriodsData,
  PlaylistsData,
  ProfileData,
  RecentPlaysData,
  RecordsData,
  TrendsData,
} from "./data-types";

export const overview = overviewJson as unknown as OverviewData;
export const artists = artistsJson as unknown as ArtistsData;
export const recentPlays = recentJson as unknown as RecentPlaysData;
export const playlists = (playlistsJson as unknown as PlaylistsData).playlists;
export const meta = metaJson as unknown as MetaData;
export const periods = (periodsJson as unknown as PeriodsData).periods;
export const artistPages = (artistPagesJson as unknown as ArtistPagesData).artists;
export const albumPages = (albumPagesJson as unknown as AlbumPagesData).albums;
export const profile = profileJson as unknown as ProfileData;
export const heatmap = heatmapJson as unknown as HeatmapData;
export const trends = trendsJson as unknown as TrendsData;
export const records = recordsJson as unknown as RecordsData;

export const playlistHref = (slug: string): string => `/playlist/${slug}/`;

const artistById = new Map(artistPages.map((a) => [a.id, a]));
const artistByName = new Map(artistPages.map((a) => [a.name, a]));
const albumById = new Map(albumPages.map((a) => [a.id, a]));

export const findArtist = (id?: string | null, name?: string | null) =>
  (id ? artistById.get(id) : undefined) ?? (name ? artistByName.get(name) : undefined);
export const findAlbum = (id?: string | null) => (id ? albumById.get(id) : undefined);

/** Our own artist page when there is one, otherwise the artist on Spotify. */
export function artistHref(id?: string | null, name?: string | null): string | null {
  const page = findArtist(id, name);
  if (page) return `/artiste/${page.id}/`;
  return id ? `https://open.spotify.com/artist/${id}` : null;
}

/** Our own album page when there is one, otherwise the album on Spotify. */
export function albumHref(id?: string | null): string | null {
  if (!id) return null;
  return albumById.has(id) ? `/album/${id}/` : `https://open.spotify.com/album/${id}`;
}

/** First name for the greeting, from the synced Spotify profile. */
export const firstName = profile.displayName?.trim().split(/\s+/)[0] ?? null;

/** Time windows offered by the home page chips. */
export const WINDOWS = [
  { key: "last30d", label: "Ce mois-ci", suffix: "du mois", lead: "d’écoute ces 30 derniers jours", before: "les 30 jours d’avant" },
  { key: "last365d", label: "Cette année", suffix: "de l’année", lead: "d’écoute ces 12 derniers mois", before: "les 12 mois d’avant" },
  { key: "allTime", label: "Depuis le début", suffix: "de tous les temps", lead: "d’écoute depuis le début", before: "" },
] as const;
export type WindowKey = (typeof WINDOWS)[number]["key"];

/** The generated playlist that matches each window. */
export const PLAYLIST_FOR: Record<WindowKey, string> = {
  last30d: "top-du-mois",
  last365d: "top-de-l-annee",
  allTime: "top-de-tout-temps",
};
