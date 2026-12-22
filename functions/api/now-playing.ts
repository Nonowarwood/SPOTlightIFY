// Cloudflare Pages Function — GET /api/now-playing
//
// Server-side only: exchanges the stored refresh token for a fresh access
// token on every request, then asks Spotify what's currently playing.
// Returns a minimal, already-sanitized shape — no refresh/access token ever
// reaches the client. This is live status, not per-play history, so it sits
// outside the aggregate-only pipeline (see README's privacy model) without
// weakening it.

interface Env {
  SPOTIFY_CLIENT_ID: string;
  SPOTIFY_REFRESH_TOKEN: string;
}

interface NowPlayingResponse {
  isPlaying: boolean;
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

const NOT_PLAYING: NowPlayingResponse = { isPlaying: false };

function json(body: NowPlayingResponse, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function getAccessToken(env: Env): Promise<string | null> {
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
  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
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

export const onRequestGet = async (context: { env: Env }): Promise<Response> => {
  const accessToken = await getAccessToken(context.env);
  if (!accessToken) return json(NOT_PLAYING);

  const res = await fetch("https://api.spotify.com/v1/me/player/currently-playing", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  // 204 = nothing playing, 401/403 = token/scope issue — both read as "not playing".
  if (res.status !== 200) return json(NOT_PLAYING);

  const data = (await res.json()) as SpotifyCurrentlyPlaying;
  if (!data.item) return json(NOT_PLAYING);

  return json({
    isPlaying: !!data.is_playing,
    track: data.item.name ?? "",
    artist: (data.item.artists ?? []).map((a) => a.name).join(", "),
    album: data.item.album?.name ?? "",
    albumArt: data.item.album?.images?.[0]?.url ?? null,
    progressMs: data.progress_ms ?? 0,
    durationMs: data.item.duration_ms ?? 0,
    trackUrl: data.item.external_urls?.spotify ?? null,
    albumId: data.item.album?.id ?? null,
  });
};
