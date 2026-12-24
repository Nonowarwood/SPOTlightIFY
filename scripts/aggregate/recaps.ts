import type { Play } from "./lib/types.ts";
import { effectiveMsPlayed } from "./lib/types.ts";
import type { Catalog } from "./lib/items.ts";
import { toMinutes } from "./lib/items.ts";
import { ranked, tally } from "./lib/tally.ts";
import { firstPlays, summarize } from "./periods.ts";
import { hourMatrix } from "./heatmap.ts";
import { longestStreak } from "./records.ts";
import { parisDay } from "./lib/paris-time.ts";
import { monthRange } from "./trends.ts";
import type { DataGap, MonthRecap, RecapStats, RecapsData, YearRecap } from "../../src/lib/data-types.ts";

const YEAR_TRACKS = 30;
const MONTH_TRACKS = 20;
const TOP_CARDS = 12;

/** Groups plays by the first `length` characters of their Paris day:
 *  4 for years, 7 for months. Oldest first. */
function groupByPrefix(plays: Play[], length: 4 | 7): Map<string, Play[]> {
  const groups = new Map<string, Play[]>();
  for (const p of plays) {
    const key = p.day.slice(0, length);
    const list = groups.get(key);
    if (list) list.push(p);
    else groups.set(key, [p]);
  }
  return groups;
}

function maxEntry(map: Map<string, number>): [string, number] | null {
  let best: [string, number] | null = null;
  for (const entry of map) if (!best || entry[1] > best[1]) best = entry;
  return best;
}

/**
 * The yearly retrospective (a permanent "Wrapped") and the page of each
 * month. Everything is a total or a ranking over the period: no timestamps,
 * the finest grain being the name of the best day.
 */
export function buildRecaps(
  plays: Play[],
  catalog: Catalog,
  topGenres: (plays: Play[], size: number) => string[],
  gaps: DataGap[],
  now = Date.now(),
): RecapsData {
  const first = firstPlays(plays);
  const firstYear = plays[0]?.day.slice(0, 4);
  const firstMonth = plays[0]?.day.slice(0, 7);

  const stats = (scoped: Play[], key: string): RecapStats => {
    const s = summarize(scoped, catalog.albumKey);
    // In the very first period everything is "new": that says nothing.
    const isFirst = key === firstYear || key === firstMonth;
    return {
      minutes: toMinutes(s.ms),
      plays: s.counted,
      tracks: s.tracks.size,
      artists: s.artists.size,
      albums: s.albums.size,
      listeningDays: s.days.size,
      newArtists: isFirst ? null : [...s.artists].filter((a) => first.get(a)!.day.startsWith(key)).length,
    };
  };

  const byMonth = groupByPrefix(plays, 7);
  const months: MonthRecap[] = [...byMonth].map(([month, scoped]) => ({
    month,
    ...stats(scoped, month),
    topTracks: catalog.topTracks(scoped, MONTH_TRACKS),
    topArtists: catalog.topArtists(scoped, TOP_CARDS),
    topAlbums: catalog.topAlbums(scoped, TOP_CARDS),
  }));
  const monthByKey = new Map(months.map((m) => [m.month, m]));

  const years: YearRecap[] = [...groupByPrefix(plays, 4)].map(([year, scoped]) => {
    const dayMs = new Map<string, number>();
    for (const p of scoped) dayMs.set(p.day, (dayMs.get(p.day) ?? 0) + effectiveMsPlayed(p));
    const bestDay = maxEntry(dayMs);
    const byHour = new Map<string, number>();
    for (const row of hourMatrix(scoped)) row.forEach((m, h) => byHour.set(String(h), (byHour.get(String(h)) ?? 0) + m));
    const bestHour = maxEntry(byHour);
    const streak = longestStreak(scoped);

    const own = stats(scoped, year);
    // The artist first heard this year that you then played the most.
    const discovered =
      own.newArtists === null
        ? null
        : ranked(tally(scoped.filter((p) => first.get(p.artist_name)?.day.startsWith(year)), (p) => p.artist_name))[0];
    const discovery = discovered ? catalog.topArtists(scoped.filter((p) => p.artist_name === discovered.sample.artist_name), 1)[0]! : null;

    const inYear = months.filter((m) => m.month.startsWith(year));
    const lastMonth = scoped[scoped.length - 1]!.day.slice(0, 7);
    const from = year === firstYear ? firstMonth! : `${year}-01`;
    return {
      year,
      ...own,
      from: scoped[0]!.day,
      to: scoped[scoped.length - 1]!.day,
      topTracks: catalog.topTracks(scoped, YEAR_TRACKS),
      topArtists: catalog.topArtists(scoped, TOP_CARDS),
      topAlbums: catalog.topAlbums(scoped, TOP_CARDS),
      monthly: monthRange(from, lastMonth).map((month) => ({ month, minutes: monthByKey.get(month)?.minutes ?? 0 })),
      // One song per month: the soundtrack of the year.
      monthTracks: inYear.flatMap((m) => (m.topTracks[0] ? [{ month: m.month, track: m.topTracks[0] }] : [])),
      bestMonth: inYear.reduce<{ month: string; minutes: number } | null>(
        (best, m) => (!best || m.minutes > best.minutes ? { month: m.month, minutes: m.minutes } : best),
        null,
      ),
      bestDay: bestDay ? { day: bestDay[0], minutes: toMinutes(bestDay[1]) } : null,
      bestHour: bestHour ? Number(bestHour[0]) : null,
      longestStreakDays: streak?.days ?? 0,
      discovery: discovery ?? null,
      genres: topGenres(scoped, 3),
      previousMinutes: null,
    };
  });
  // Year-on-year change, only between two years recorded in full.
  const thisYear = parisDay(now).slice(0, 4);
  const isFull = (year: string) =>
    year !== firstYear && year < thisYear && !gaps.some((g) => g.from.slice(0, 4) <= year && g.to.slice(0, 4) >= year);
  years.forEach((y, i) => {
    const before = years[i - 1];
    if (before && isFull(before.year) && isFull(y.year)) y.previousMinutes = before.minutes;
  });

  return { years, months };
}

