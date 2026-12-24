import type { Play } from "./lib/types.ts";
import { COUNTED_PLAY_MS } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import { toMinutes } from "./lib/items.ts";
import { trackKey } from "./lib/tally.ts";
import type { HabitsData, HabitTrack } from "../../src/lib/data-types.ts";

const LIST_SIZE = 10;
/** Starts needed before a track's "never skipped" means anything. */
const MIN_STARTS_LOYAL = 15;

const DEVICES: [RegExp, string][] = [
  [/ios|iphone|ipad/i, "iPhone et iPad"],
  [/android/i, "Android"],
  [/windows/i, "PC Windows"],
  [/osx|macos/i, "Mac"],
  [/playstation|xbox/i, "Console"],
  [/web/i, "Navigateur"],
];
const deviceOf = (platform: string | null) => DEVICES.find(([re]) => re.test(platform ?? ""))?.[1] ?? "Autre";

type Ending = HabitsData["endings"][number]["key"];
const ENDINGS: Record<string, Ending> = {
  trackdone: "finished",
  fwdbtn: "next",
  backbtn: "back",
  endplay: "replaced",
};

interface TrackStarts {
  /** Times the track was started, however briefly. */
  starts: number;
  skips: number;
  /** Times it was listened to for 30 s or more. */
  plays: number;
  sample: Play;
}

/** Under 30 s and not finished: you moved on. */
const isSkip = (p: Play) => p.ms_played! < COUNTED_PLAY_MS && p.reason_end !== "trackdone";

/**
 * How you listen: devices, shuffle, how tracks end, where, and which tracks
 * you always or never let play. Only the Spotify export knows any of this
 * (the live poller sees finished tracks only), so it all stops at the last
 * import — `until` says when that was.
 */
export function buildHabits(plays: Play[], catalog: Catalog): HabitsData | null {
  const known = plays.filter((p) => p.source === "historical" && p.ms_played !== null);
  if (known.length === 0) return null;

  const deviceMs = new Map<string, number>();
  const countryMs = new Map<string, number>();
  const endings = new Map<Ending, number>();
  const tracks = new Map<string, TrackStarts>();
  let shuffled = 0;
  let skippedFlag = 0;

  for (const p of known) {
    const ms = p.ms_played!;
    const device = deviceOf(p.platform);
    deviceMs.set(device, (deviceMs.get(device) ?? 0) + ms);
    if (p.conn_country && /^[A-Z]{2}$/.test(p.conn_country) && p.conn_country !== "ZZ") {
      countryMs.set(p.conn_country, (countryMs.get(p.conn_country) ?? 0) + ms);
    }
    const ending = ENDINGS[p.reason_end ?? ""] ?? "stopped";
    endings.set(ending, (endings.get(ending) ?? 0) + 1);
    if (p.shuffle) shuffled++;
    if (p.skipped) skippedFlag++;

    const t = tracks.get(trackKey(p)) ?? { starts: 0, skips: 0, plays: 0, sample: p };
    t.starts++;
    if (isSkip(p)) t.skips++;
    if (ms >= COUNTED_PLAY_MS) t.plays++;
    if (!t.sample.album_id && p.album_id) t.sample = p;
    tracks.set(trackKey(p), t);
  }

  const listed = (list: TrackStarts[]): HabitTrack[] =>
    list.slice(0, LIST_SIZE).map(({ sample, starts, skips }) => ({ ...catalog.describeTrack(sample), starts, skips }));

  const all = [...tracks.values()];
  const byMs = (map: Map<string, number>) =>
    [...map].sort((a, b) => b[1] - a[1]).map(([name, ms]) => ({ name, minutes: toMinutes(ms) }));

  return {
    until: known[known.length - 1]!.day,
    starts: known.length,
    skippedShare: skippedFlag / known.length,
    shuffleShare: shuffled / known.length,
    devices: byMs(deviceMs).filter((d) => d.minutes > 0),
    countries: byMs(countryMs)
      .filter((c) => c.minutes > 0)
      .map(({ name, minutes }) => ({ code: name, minutes })),
    endings: (["finished", "next", "replaced", "back", "stopped"] as const).map((key) => ({
      key,
      count: endings.get(key) ?? 0,
    })),
    mostSkipped: listed([...all].sort((a, b) => b.skips - a.skips || a.plays - b.plays)),
    neverSkipped: listed(
      all.filter((t) => t.skips === 0 && t.starts >= MIN_STARTS_LOYAL).sort((a, b) => b.plays - a.plays),
    ),
  };
}
