// Every day, month and hour on the site is Paris time. Spotify stamps plays
// in UTC, so slicing `played_at` directly puts a play from 00:30 in Paris on
// the day before, which can break a streak or move a play to another month.
// Hardcoded: single-owner project, no timezone setting to read from.
const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export interface ParisInstant {
  /** YYYY-MM-DD */
  day: string;
  /** 0–23 */
  hour: number;
}

export function parisInstant(at: number | Date): ParisInstant {
  const p: Record<string, string> = {};
  for (const { type, value } of parts.formatToParts(at)) p[type] = value;
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

export const parisDay = (at: number | Date): string => parisInstant(at).day;

/** Calendar arithmetic on YYYY-MM-DD keys, independent of any timezone. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 0 = Monday … 6 = Sunday */
export function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}
