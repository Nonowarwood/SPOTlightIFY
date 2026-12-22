// Which albums and artists have their own page, for the player bar: when
// Spotify reports what's playing, the title links to the album's page and
// the artist to theirs if the site has them. Fetched once, lazily.
import { albumPages, artistPages } from "../lib/app-data";

export function GET(): Response {
  const body = {
    albums: albumPages.map((a) => a.id),
    artists: Object.fromEntries(artistPages.map((a) => [a.name, a.id])),
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}
