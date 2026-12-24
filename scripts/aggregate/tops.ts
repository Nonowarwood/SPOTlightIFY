import type { Play } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import type { TopsData, WindowKey } from "../../src/lib/data-types.ts";

const DAY_MS = 86_400_000;
const TOP_ARTISTS = 100;
const TOP_ALBUMS = 15;

export const WINDOW_DAYS: Record<WindowKey, number | null> = {
  last7d: 7,
  last30d: 30,
  last365d: 365,
  allTime: null,
};

/** Most played artists and albums of each period of the home page. */
export function buildTops(plays: Play[], catalog: Catalog, now = Date.now()): TopsData {
  const windows = {} as TopsData["windows"];
  for (const [key, days] of Object.entries(WINDOW_DAYS) as [WindowKey, number | null][]) {
    const scoped = days === null ? plays : plays.filter((p) => p.t >= now - days * DAY_MS);
    windows[key] = {
      artists: catalog.topArtists(scoped, TOP_ARTISTS),
      albums: catalog.topAlbums(scoped, TOP_ALBUMS),
    };
  }
  return { windows };
}
