import type { Play } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";
import { addDays, daysBetween, weekdayIndex } from "./lib/paris-time.ts";
import type { DataGap, HeatmapData } from "../../src/lib/data-types.ts";

/** Minutes per [weekday 0=Mon..6=Sun][hour], Paris time. */
export function hourMatrix(plays: Play[]): number[][] {
  const matrix = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const p of plays) matrix[weekdayIndex(p.day)]![p.hour]! += effectiveMsPlayed(p) / 60000;
  return matrix.map((row) => row.map((v) => Math.round(v)));
}

export function buildHeatmap(plays: Play[]): HeatmapData {
  const byDay = new Map<string, number>();
  for (const p of plays) byDay.set(p.day, (byDay.get(p.day) ?? 0) + effectiveMsPlayed(p) / 60000);
  return {
    calendar: [...byDay]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, minutes]) => ({ date, minutes: Math.round(minutes) })),
    hourDayMatrix: hourMatrix(plays),
  };
}

const MIN_GAP_DAYS = 14;

/** Stretches of two weeks or more without a single recorded play, after the
 *  last Spotify export: almost certainly plays the live poller missed, so the
 *  pages can say so. Before that date the export is complete, and an empty
 *  fortnight is just a fortnight without music. */
export function findGaps(plays: Play[]): DataGap[] {
  const exportEnd = plays.findLast((p) => p.source === "historical")?.day ?? "";
  const days = [...new Set(plays.map((p) => p.day))].filter((day) => day >= exportEnd);
  const gaps: DataGap[] = [];
  for (let i = 1; i < days.length; i++) {
    const missing = daysBetween(days[i - 1]!, days[i]!) - 1;
    if (missing >= MIN_GAP_DAYS) gaps.push({ from: addDays(days[i - 1]!, 1), to: addDays(days[i]!, -1), days: missing });
  }
  return gaps;
}
