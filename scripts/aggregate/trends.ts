import type { Play } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";
import type { TrendsData } from "../../src/lib/data-types.ts";

/** Every month from `from` to `to` included ("2023-08" keys). */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number) as [number, number];
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > to) return out;
    out.push(key);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
}

/** Minutes per month over the whole history. Months without any play are
 *  kept at zero, so a hole in the data shows as a hole in the chart. */
export function buildTrends(plays: Play[]): TrendsData {
  const first = plays[0];
  const last = plays[plays.length - 1];
  if (!first || !last) return { monthly: [] };
  const ms = new Map<string, number>();
  for (const p of plays) {
    const month = p.day.slice(0, 7);
    ms.set(month, (ms.get(month) ?? 0) + effectiveMsPlayed(p));
  }
  return {
    monthly: monthRange(first.day.slice(0, 7), last.day.slice(0, 7)).map((month) => ({
      month,
      minutes: Math.round((ms.get(month) ?? 0) / 60000),
    })),
  };
}
