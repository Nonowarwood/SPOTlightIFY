import type { RawPlay } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";
import type { HeatmapData } from "../../src/lib/data-types.ts";

// Hardcoded: single-owner personal project, no timezone setting to read
// from. Buckets are computed in Paris-local time so "21h" in the UI means
// 21h Paris time, not the UTC instant Spotify's played_at is stamped in.
const PARIS_TZ = "Europe/Paris";
const parisParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: PARIS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

function parisBucket(isoUtc: string): { dateKey: string; dayIndex: number; hour: number } {
  const parts = parisParts.formatToParts(new Date(isoUtc));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const hour = Number(get("hour"));
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
  // Weekday from the calendar date alone: Date.UTC anchors it at UTC
  // midnight so getUTCDay() is independent of the runtime's own timezone.
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const dayIndex = jsDay === 0 ? 6 : jsDay - 1; // 0=Sun..6=Sat -> 0=Mon..6=Sun
  return { dateKey, dayIndex, hour };
}

/**
 * Monday 00:00 of the Paris week containing `isoUtc`, as a YYYY-MM-DD key.
 *
 * dayIndex is already 0=Mon..6=Sun, so subtracting it from the Paris calendar
 * date lands on Monday. Comparing the result against a play's own Paris
 * dateKey (plain string compare — ISO dates sort lexicographically) keeps the
 * whole week boundary in Paris time, without ever converting back to an
 * instant and re-introducing the offset bugs that would come with it.
 */
function parisWeekStart(isoUtc: string): string {
  const { dateKey, dayIndex } = parisBucket(isoUtc);
  const [y, m, d] = dateKey.split("-").map(Number);
  const monday = new Date(Date.UTC(y!, m! - 1, d!));
  monday.setUTCDate(monday.getUTCDate() - dayIndex);
  return monday.toISOString().slice(0, 10);
}

function emptyMatrix(): number[][] {
  return Array.from({ length: 7 }, () => Array(24).fill(0));
}

export function buildHeatmap(plays: RawPlay[]): HeatmapData {
  const calendarMinutes = new Map<string, number>();
  // matrix[dayOfWeek 0=Mon..6=Sun][hour]
  const matrix = emptyMatrix();
  // Same grid, but only the week in progress — it empties itself every Monday
  // because the aggregation reruns on each build and the boundary moves.
  const weekMatrix = emptyMatrix();
  const weekStart = parisWeekStart(new Date().toISOString());

  for (const p of plays) {
    const { dateKey, dayIndex, hour } = parisBucket(p.played_at);
    const minutes = effectiveMsPlayed(p) / 60000;
    calendarMinutes.set(dateKey, (calendarMinutes.get(dateKey) ?? 0) + minutes);
    matrix[dayIndex]![hour] = (matrix[dayIndex]![hour] ?? 0) + minutes;
    if (dateKey >= weekStart) {
      weekMatrix[dayIndex]![hour] = (weekMatrix[dayIndex]![hour] ?? 0) + minutes;
    }
  }

  const round = (m: number[][]) => m.map((row) => row.map((v) => Math.round(v)));

  return {
    calendar: [...calendarMinutes.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, minutes]) => ({ date, minutes: Math.round(minutes) })),
    hourDayMatrix: round(matrix),
    hourDayMatrixThisWeek: round(weekMatrix),
    weekStart,
  };
}
