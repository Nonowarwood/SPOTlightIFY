/**
 * Orchestrates the aggregation pipeline: reads raw data checked out from the
 * private spotlightify-data repo, computes aggregate-only stats, and writes
 * them to public/data/*.json for the Astro build to bundle.
 *
 * THIS IS THE PRIVACY BOUNDARY. Nothing written here should ever be a raw
 * per-event array with individual timestamps — only pre-bucketed aggregates.
 * The size tripwire below is a backstop, not a substitute for reviewing any
 * new aggregator function added to this pipeline.
 *
 * Usage: tsx scripts/aggregate/index.ts --input <data-source dir> --output <public/data dir>
 */
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { parseRawData, type RawHealth } from "./parse-raw.ts";
import { buildCatalog } from "./lib/items.ts";
import { buildTops } from "./tops.ts";
import { buildTrends } from "./trends.ts";
import { buildHeatmap, findGaps } from "./heatmap.ts";
import { buildGenreRanker } from "./genres.ts";
import { buildRecords } from "./records.ts";
import { buildRecentPlays } from "./recent-plays.ts";
import { buildPlaylists } from "./playlists.ts";
import { buildPeriods } from "./periods.ts";
import { buildRecaps } from "./recaps.ts";
import { buildHabits } from "./habits.ts";
import { buildSearchCatalog } from "./catalog.ts";
import { buildEntityPages } from "./entity-pages.ts";
import type { MetaData, ProfileData } from "../../src/lib/data-types.ts";

// The raw history is about 20 MB; the largest aggregate (a page for every
// artist played a few times) is under 4.
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function getArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1]! : fallback;
}

/** The nightly check runs every day: a much older one means it has stopped,
 *  and then its last "all good" proves nothing. */
const HEALTH_MAX_AGE_MS = 3 * 86_400_000;

function healthAlerts(health: RawHealth | null): string[] {
  if (!health) return [];
  const isStale = Date.now() - Date.parse(health.checkedAt) > HEALTH_MAX_AGE_MS;
  return isStale ? ["La vérification de chaque nuit ne tourne plus : une panne passerait inaperçue."] : health.problems;
}

async function main() {
  const dataRoot = getArg("input", "data-source");
  const outDir = getArg("output", "public/data");

  const { profile, health, plays, genreCache, artistImageCache, albumImageCache, albumDetailsCache } = await parseRawData(dataRoot);
  console.log(`Loaded ${plays.length} plays.`);

  const catalog = buildCatalog(plays, { artistImageCache, albumImageCache });
  const gaps = findGaps(plays);
  const tops = buildTops(plays, catalog);
  const playlists = buildPlaylists(plays, catalog);
  const recentPlays = buildRecentPlays(plays, catalog);
  const recaps = buildRecaps(plays, catalog, buildGenreRanker(genreCache), gaps);
  const pages = buildEntityPages(plays, catalog, { albumDetailsCache, genreCache }, { tops, playlists, recentPlays, recaps });

  // Public Spotify profile fields only (they're visible on Spotify anyway).
  const profileData: ProfileData = {
    displayName: profile?.displayName ?? null,
    imageUrl: profile?.imageUrl ?? null,
    followers: profile?.followers ?? null,
    url: profile?.url ?? null,
  };
  const meta: MetaData = {
    generatedAt: new Date().toISOString(),
    recordCount: plays.length,
    dateRangeStart: plays[0]?.played_at ?? null,
    dateRangeEnd: plays[plays.length - 1]?.played_at ?? null,
    gaps,
    alerts: healthAlerts(health),
    checkedAt: health?.checkedAt ?? null,
  };

  const files: Record<string, unknown> = {
    "tops.json": tops,
    "trends.json": buildTrends(plays),
    "heatmap.json": buildHeatmap(plays),
    "records.json": buildRecords(plays),
    "recent-plays.json": recentPlays,
    "playlists.json": playlists,
    "periods.json": buildPeriods(plays, catalog.albumKey),
    "recaps.json": recaps,
    "habits.json": buildHabits(plays, catalog),
    "catalog.json": buildSearchCatalog(plays, catalog),
    "profile.json": profileData,
    "artist-pages.json": pages.artists,
    "album-pages.json": pages.albums,
    "meta.json": meta,
  };

  await mkdir(outDir, { recursive: true });
  // Everything in this folder gets published: drop what older versions of
  // this script left behind.
  for (const name of await readdir(outDir)) {
    if (name.endsWith(".json") && !(name in files)) await rm(`${outDir}/${name}`);
  }
  for (const [name, data] of Object.entries(files)) {
    const json = JSON.stringify(data);
    const bytes = Buffer.byteLength(json);
    if (bytes > MAX_FILE_BYTES) {
      throw new Error(
        `Privacy tripwire: ${name} is ${bytes} bytes, over the ${MAX_FILE_BYTES}-byte aggregate ` +
          `sanity limit. This usually means an aggregator accidentally emitted raw per-event data. ` +
          `Refusing to build.`,
      );
    }
    await writeFile(`${outDir}/${name}`, json + "\n", "utf8");
  }
  console.log(`Wrote ${Object.keys(files).length} files to ${outDir}/.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
