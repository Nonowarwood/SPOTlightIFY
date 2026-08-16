import { readFile } from "node:fs/promises";
import type { RawPlay } from "./lib/types.ts";
import type { SoundData } from "../../src/lib/data-types.ts";

interface AudioFeaturesCache {
  [trackId: string]: { energy: number; valence: number; danceability: number; tempo: number };
}

/**
 * Minimum share of plays that must have audio-features before the mood
 * averages are worth showing.
 *
 * This is the whole point of the gate. Spotify closed the audio-features
 * endpoint to this app's access tier in Nov 2024, so the cache froze at the
 * 91 tracks it had already collected. That was a defensible sample while the
 * catalogue was a few hundred tracks; after the historical export it covers
 * 1% of tracks and 6.5% of plays, and "Énergie 67%" then claims to describe
 * listening it has never seen. Better to say the analysis isn't available —
 * which is the truth — than to publish a number nobody can use.
 *
 * Deliberately a threshold rather than a deletion: if Spotify ever restores
 * access, enrich-audio-features.ts refills the cache and the section comes
 * back on its own, the same way genre enrichment is set up to.
 */
const MIN_COVERAGE = 0.5;

/**
 * Reads raw/cache/audio_features.json from the checked-out data repo, if
 * present. That cache is only populated by spotlightify-data's optional
 * enrich-audio-features.ts, which itself soft-fails when this Spotify app
 * lacks extended-quota access — so an empty/missing cache here just means
 * "not available", not an error.
 */
export async function buildSound(dataRoot: string, plays: RawPlay[]): Promise<SoundData> {
  const tracksTotal = new Set(plays.map(trackIdOf)).size;
  const unavailable = (tracksCovered: number, coverage: number): SoundData => ({
    available: false,
    coverage,
    tracksCovered,
    tracksTotal,
  });

  let cache: AudioFeaturesCache;
  try {
    cache = JSON.parse(await readFile(`${dataRoot}/raw/cache/audio_features.json`, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return unavailable(0, 0);
    throw err;
  }

  let energySum = 0;
  let valenceSum = 0;
  let danceSum = 0;
  let count = 0;
  const covered = new Set<string>();

  for (const p of plays) {
    const trackId = trackIdOf(p);
    const features = cache[trackId];
    if (!features) continue;
    energySum += features.energy;
    valenceSum += features.valence;
    danceSum += features.danceability;
    count++;
    covered.add(trackId);
  }

  const coverage = plays.length === 0 ? 0 : count / plays.length;
  if (count === 0 || coverage < MIN_COVERAGE) return unavailable(covered.size, coverage);

  return {
    available: true,
    avgEnergy: round2(energySum / count),
    avgValence: round2(valenceSum / count),
    avgDanceability: round2(danceSum / count),
    coverage,
    tracksCovered: covered.size,
    tracksTotal,
  };
}

function trackIdOf(p: RawPlay): string {
  return p.track_uri.split(":").pop()!;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
