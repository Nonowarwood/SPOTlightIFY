# SPOTlightIFY

A purely personal, ultra-precise Spotify listening dashboard — a permanent, more
refined "Wrapped", laid out like the Spotify desktop app. Static Astro site
deployed to Cloudflare Pages (spotlightify.pages.dev).

This repo only ever ships **pre-aggregated statistics**, never raw per-play
timestamps. Raw data lives in the private [`spotlightify-data`](https://github.com/Nonowarwood/spotlightify-data)
repo and is combined here at build time — see `scripts/aggregate/`.

## Local development

```bash
npm install
npm run fixture:build   # generates synthetic data, aggregates it, builds the site
npm run preview
```

Or, against real (checked-out) data from the private repo:

```bash
git clone https://github.com/Nonowarwood/spotlightify-data ../spotlightify-data
npm run aggregate -- --input ../spotlightify-data --output public/data
npx astro dev --background   # http://localhost:5182
```

In dev, `/api/now-playing/` (with the trailing slash) is relayed to the live
Pages Function, so the player bar works locally.

## Deployment (GitHub Actions → Cloudflare Pages)

`.github/workflows/build-deploy.yml` runs on push to `main` and on demand:
`spotlightify-data` dispatches it whenever new plays land, and once a night
after its health check. It has no schedule of its own, because GitHub switches
those off after 60 days without a commit in a public repo.
It checks out this repo plus the private data repo (via `DATA_REPO_PAT`), runs
the aggregation pipeline, builds, and deploys with `cloudflare/wrangler-action`
(`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). `functions/` holds the Pages
Function behind the player bar (`/api/now-playing`); its answer is shared for 12
seconds, so any number of open tabs costs one Spotify call.

Secrets:

- `DATA_REPO_PAT`: a fine-grained personal access token with `Contents` and
  `Actions` read/write on both repos (the same token is `SITE_REPO_PAT` in
  `spotlightify-data` and the poller Worker's `GITHUB_TOKEN`). When it expires,
  every link between the two repos breaks: renew all three at once. The nightly
  check warns 15 days ahead.
- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`: Pages deploy.

## When something breaks

Two notices show up on the home page and in Paramètres (`HealthNotice.astro`):

- the problems found by the nightly check of `spotlightify-data`
  (`state/health.json`): plays no longer recorded, site not updated, GitHub
  token about to expire, or the check itself no longer running;
- the age of the page, checked in the browser: over 48 hours means the site is
  no longer being rebuilt.

A failed check also fails its GitHub run, which sends a mail.

## Privacy model

- **Private repo** (`spotlightify-data`): raw per-play data, exact timestamps.
- **This repo and the site**: only pre-bucketed aggregates (`scripts/aggregate/`
  enforces this with a build-time file-size tripwire — see
  `scripts/aggregate/index.ts`). The site has no login: everything it shows is
  public to anyone with the link.

## Pages

- `/` — Accueil: this week, month, year or all time: listening time and figures, shortcuts, shelves of
  top artists, tracks and albums (with ranks and play counts).
- `/playlist/<slug>/` — generated playlists: this week, top 50 of the month and
  of the year, top 100 of all time, with the places won or lost since the same
  list a week, a month, three months or a year earlier (hidden when there isn't
  enough data to compare).
- `/annee/<année>/`, `/mois/<année-mois>/` — a permanent Wrapped for each year,
  and the rankings of each month (open one from any monthly chart).
- `/artiste/<id>/`, `/album/<id>/` — artist and album pages with your plays, for
  every artist with 5 plays or more and the top 400 albums.
- `/profil/` — profile (name and picture synced daily from Spotify), records,
  monthly listening, hour × day grid, how you listen (devices, skips, countries;
  only known for the plays of the export), last 53 weeks day by day.
- `/parametres/` — site and accent colours, animated background, animations, default period (kept in
  the browser's localStorage).

The search field covers everything you ever listened to
(`src/pages/search-index.json.ts`, downloaded on first use). Artists and albums
without a page open on Spotify.

## Motion

The site answers the pointer: covers lean and fly to their page, figures roll, rankings reshuffle from their previous order, the light follows the artwork. It all lives in `src/lib/juice/` and `src/styles/juice.css`, with no dependency.

- `<html data-motion="on|off">` is set before first paint. It is "off" when « Animations » is switched off in Paramètres or when the system asks for reduced motion; nothing moves and nothing is hidden then.
- Blocks are hidden by CSS until they scroll into view and get the class `seen`. If the script never loads, everything is shown after 4 seconds.
- An entrance plays once: coming back to a page restores the scroll position and shows it as it was.
- Artwork in full (`zoom.ts`, `zoom.css`): a click on the cover of a page header, a track row or the player enlarges it. It loads Spotify's 640 px file, then the original (up to 2000 px) when there is one.
- Page scripts start with `onPage(selector, init)` (`src/lib/page.ts`), which runs before the transition ends.

## Colours

Every colour is written once, in blue, in `src/styles/palette.css`. « Couleur du site » (Paramètres) turns the whole palette by `--site-turn` degrees in OKLCH, which keeps lightness and contrast; « Graphite » removes the colour. The background video follows through a blend layer (`.backdrop-hue`). Use the variables, never a literal colour, or it will stay blue.

## How things are counted

- A "play" (écoute) is 30 s or more, Spotify's own threshold. Rankings, distinct
  tracks and artists, discoveries and streaks only count those; a "lecture" is
  any start, and listening time adds up all of them.
- Everything is ranked by number of plays, then by time.
- Days, months and hours are those of Paris (`scripts/aggregate/lib/paris-time.ts`).
- The export and the live poller overlap: a play found in both (same track, 2
  seconds apart at most) is counted once, from the export, which knows how long
  you really listened.
