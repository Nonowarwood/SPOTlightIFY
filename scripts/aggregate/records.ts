import type { Play } from "./lib/types.ts";
import { effectiveMsPlayed, isCountedPlay } from "./lib/types.ts";
import { addDays, parisDay } from "./lib/paris-time.ts";
import type { RecordsData } from "../../src/lib/data-types.ts";

const SESSION_GAP_MS = 30 * 60 * 1000; // a new session starts after 30 min of silence

export interface Streak {
  days: number;
  start: string;
  end: string;
}

/** Runs of consecutive days with at least one play that counts, oldest first. */
export function streaks(plays: Play[]): Streak[] {
  const runs: Streak[] = [];
  for (const day of [...new Set(plays.filter(isCountedPlay).map((p) => p.day))].sort()) {
    const run = runs[runs.length - 1];
    if (run && addDays(run.end, 1) === day) {
      run.end = day;
      run.days++;
    } else {
      runs.push({ days: 1, start: day, end: day });
    }
  }
  return runs;
}

export const longestStreak = (plays: Play[]): Streak | null =>
  streaks(plays).reduce<Streak | null>((best, run) => (!best || run.days > best.days ? run : best), null);

/** Longest run of plays without 30 min of silence. A play is stamped when it
 *  ends, so it started `duration` earlier; and it can't have lasted longer
 *  than the time since the one before it ended. */
function longestSessionMinutes(plays: Play[]): number {
  let longest = 0;
  let session = 0;
  let previousEnd = -Infinity;
  for (const p of plays) {
    const duration = effectiveMsPlayed(p);
    const silence = p.t - duration - previousEnd;
    session = silence > SESSION_GAP_MS ? duration : session + Math.min(duration, p.t - previousEnd);
    longest = Math.max(longest, session);
    previousEnd = p.t;
  }
  return Math.round(longest / 60000);
}

export function buildRecords(plays: Play[], now = Date.now()): RecordsData {
  const longest = longestStreak(plays);
  const last = streaks(plays).at(-1);
  // Over once a whole day has gone by without a play.
  const today = parisDay(now);
  const current = last && (last.end === today || last.end === addDays(today, -1)) ? last : null;

  return {
    longestStreakDays: longest?.days ?? 0,
    longestStreakStart: longest?.start ?? null,
    longestStreakEnd: longest?.end ?? null,
    currentStreakDays: current?.days ?? 0,
    longestSessionMinutes: longestSessionMinutes(plays),
  };
}
