// Cloudflare Pages Function — GET /api/now-playing
//
// Server-side only: exchanges the stored refresh token for an access token,
// then asks Spotify what's currently playing. Returns a minimal,
// already-sanitized shape — no refresh/access token ever reaches the client.
// This is live status, not per-play history, so it sits outside the
// aggregate-only pipeline (see README's privacy model) without weakening it.
//
// Every open tab polls this, so the answer is shared: one Spotify call per
// FRESH_SECONDS at most (per Cloudflare location), however many visitors.

interface Env {
  SPOTIFY_CLIENT_ID: string;
  SPOTIFY_REFRESH_TOKEN: string;
}

interface NowPlayingResponse {
  isPlaying: boolean;
  /** Spotify or the token failed: the status is unknown, not "nothing playing". */
  unavailable?: true;
  track?: string;
  artist?: string;
  album?: string;
  albumArt?: string | null;
  progressMs?: number;
  durationMs?: number;
  /** open.spotify.com link, for the player bar's "Ouvrir dans Spotify". */
  trackUrl?: string | null;
  albumId?: string | null;
}

interface PagesContext {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
}

const FRESH_SECONDS = 12;
/** After a failure, and the most we wait when Spotify says "slow down". */
const RETRY_SECONDS = 30;
const MAX_BACKOFF_SECONDS = 600;
const STORED_AT = "X-Stored-At";

const NOT_PLAYING: NowPlayingResponse = { isPlaying: false };
const UNAVAILABLE: NowPlayingResponse = { isPlaying: false, unavailable: true };

function json(body: NowPlayingResponse): Response {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      // For the browser; the shared copy below has its own lifetime.
      "Cache-Control": "no-store",
    },
  });
}

/** Kept in this isolate's memory only, never in the shared cache. */
let token: { value: string; expiresAt: number } | null = null;

async function getAccessToken(env: Env): Promise<string | null> {
  if (token && Date.now() < token.expiresAt) return token.value;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: env.SPOTIFY_REFRESH_TOKEN,
      client_id: env.SPOTIFY_CLIENT_ID,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  // A minute early, so it never expires between here and the call.
  token = { value: data.access_token, expiresAt: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 };
  return token.value;
}

interface SpotifyCurrentlyPlaying {
  is_playing?: boolean;
  progress_ms?: number;
  item?: {
    name?: string;
    duration_ms?: number;
    external_urls?: { spotify?: string };
    artists?: { name: string }[];
    album?: { id?: string; name?: string; images?: { url: string }[] };
  } | null;
}

/** What to answer, and for how long that answer can be shared. */
async function askSpotify(env: Env): Promise<{ body: NowPlayingResponse; seconds: number }> {
  const accessToken = await getAccessToken(env);
  if (!accessToken) return { body: UNAVAILABLE, seconds: RETRY_SECONDS };

  const res = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 204) return { body: NOT_PLAYING, seconds: FRESH_SECONDS };
  if (res.status === 429) {
    const asked = Number(res.headers.get("Retry-After")) || RETRY_SECONDS;
    return { body: UNAVAILABLE, seconds: Math.min(Math.max(asked, RETRY_SECONDS), MAX_BACKOFF_SECONDS) };
  }
  if (res.status !== 200) {
    if (res.status === 401) token = null;
    return { body: UNAVAILABLE, seconds: RETRY_SECONDS };
  }

  const data = (await res.json()) as SpotifyCurrentlyPlaying;
  if (!data.item) return { body: NOT_PLAYING, seconds: FRESH_SECONDS };
  return {
    seconds: FRESH_SECONDS,
    body: {
      isPlaying: !!data.is_playing,
      track: data.item.name ?? "",
      artist: (data.item.artists ?? []).map((a) => a.name).join(", "),
      album: data.item.album?.name ?? "",
      albumArt: data.item.album?.images?.[0]?.url ?? null,
      progressMs: data.progress_ms ?? 0,
      durationMs: data.item.duration_ms ?? 0,
      trackUrl: data.item.external_urls?.spotify ?? null,
      albumId: data.item.album?.id ?? null,
    },
  };
}

/** The shared copy brought up to now, or null once its song has ended: the
 *  next one has started, so only Spotify can answer. */
function advance(body: NowPlayingResponse, ageMs: number): NowPlayingResponse | null {
  if (!body.isPlaying || body.progressMs === undefined) return body;
  const progressMs = body.progressMs + ageMs;
  return body.durationMs && progressMs >= body.durationMs ? null : { ...body, progressMs };
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  // `caches.default` is Cloudflare's own; the standard type doesn't know it.
  const cache = (caches as unknown as { default: Cache }).default;
  // Always the same key: a query string must not get past the shared copy.
  const key = new Request(new URL("/api/now-playing", context.request.url).toString());

  const hit = await cache.match(key);
  if (hit) {
    const age = Math.max(Date.now() - Number(hit.headers.get(STORED_AT)), 0);
    const current = advance((await hit.json()) as NowPlayingResponse, age);
    if (current) return json(current);
  }

  const { body, seconds } = await askSpotify(context.env).catch(() => ({ body: UNAVAILABLE, seconds: RETRY_SECONDS }));
  const shared = new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": `public, max-age=${seconds}`,
      [STORED_AT]: String(Date.now()),
    },
  });
  context.waitUntil(cache.put(key, shared));
  return json(body);
};
