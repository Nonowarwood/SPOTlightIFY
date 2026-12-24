// French formatting helpers shared by the Spotify-style pages.

const nf = new Intl.NumberFormat("fr-FR");

export const formatNumber = (n: number): string => nf.format(n);

/** 205000 → "3:25" (track length, like a tracklist). */
export function formatTrackTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Playlist header total: "2 h 35 min", "45 min". */
export function formatTotal(ms: number): string {
  const minutes = Math.round(ms / 60000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Listening time from a minute count: "7 h 12 min", "38 min". */
export const formatMinutes = (minutes: number): string => formatTotal(minutes * 60000);

export const formatPlays = (n: number): string => `${formatNumber(n)} écoute${n > 1 ? "s" : ""}`;

/** "il y a 4 min", "il y a 2 h", "hier", "il y a 3 jours". */
export function formatAgo(fromMs: number, nowMs = Date.now()): string {
  const s = Math.max(0, Math.round((nowMs - fromMs) / 1000));
  if (s < 60) return "à l’instant";
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hier" : `il y a ${d} jours`;
}

/** Compact listening time for cards and tiles: "38 min", "7 h 12", "51 h". */
export function formatHours(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h >= 24 || m === 0) return `${formatNumber(h)} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

/** Headline listening time: "38 min", "7 h 12", "65 j 2 h". */
export function formatBigDuration(minutes: number): string {
  if (minutes < 24 * 60) return formatHours(minutes);
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  return h ? `${formatNumber(d)} j ${h} h` : `${formatNumber(d)} j`;
}

const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTHS_FR_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** "2023-08" → "août 2023" */
export function formatMonth(ym: string, long = false): string {
  const [y, m] = ym.split("-").map(Number);
  return `${(long ? MONTHS_FR_LONG : MONTHS_FR)[(m ?? 1) - 1]} ${y}`;
}

/** "2025-01-10" → "10 janvier 2025"; "2025" or "2025-01" degrade gracefully. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!m) return String(y);
  if (!d) return `${MONTHS_FR_LONG[m - 1]} ${y}`;
  return `${d === 1 ? "1er" : d} ${MONTHS_FR_LONG[m - 1]} ${y}`;
}

/** "2025-07-13" → "13 juillet" */
export const formatDay = (iso: string): string => formatDate(iso).replace(/ \d{4}$/, "");

/** 0.0328 → "3,3 %" */
export function formatPercent(fraction: number, digits = 1): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(fraction * 100)} %`;
}
