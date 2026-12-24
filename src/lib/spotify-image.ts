// Spotify serves each picture in several sizes, told apart by the first 16
// characters of its name. The search index only stores what follows, and
// asks for the smallest size (its thumbnails are 40 px).
const COVER_300 = "https://i.scdn.co/image/ab67616d00001e02";
const COVER_64 = "https://i.scdn.co/image/ab67616d00004851";
const PHOTO_320 = "https://i.scdn.co/image/ab67616100005174";
const PHOTO_160 = "https://i.scdn.co/image/ab6761610000f178";
const HOST = "https://i.scdn.co/image/";

/** "…/image/ab67616d00001e02b3825…" → "b3825…"; other formats keep their
 *  whole name, marked with a slash. */
export function packImage(url: string | null): string {
  if (!url) return "";
  for (const prefix of [COVER_300, PHOTO_320]) if (url.startsWith(prefix)) return url.slice(prefix.length);
  return url.startsWith(HOST) ? `/${url.slice(HOST.length)}` : "";
}

export function unpackImage(packed: string, kind: "cover" | "photo"): string | null {
  if (!packed) return null;
  if (packed.startsWith("/")) return HOST + packed.slice(1);
  return (kind === "cover" ? COVER_64 : PHOTO_160) + packed;
}
