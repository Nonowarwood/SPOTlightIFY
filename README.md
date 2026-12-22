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

`.github/workflows/build-deploy.yml` runs on push to `main`, on a schedule, and
on demand — `spotlightify-data`'s poller dispatches it whenever new plays land.
It checks out this repo plus the private data repo (via `DATA_REPO_PAT`), runs
the aggregation pipeline, builds, and deploys with `cloudflare/wrangler-action`
(`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). `functions/` holds the Pages
Function behind the player bar (`/api/now-playing`).

Secrets:

- `DATA_REPO_PAT`: a fine-grained personal access token with `Contents` and
  `Actions` read/write on both repos (the same token is `SITE_REPO_PAT` in
  `spotlightify-data` and the poller Worker's `GITHUB_TOKEN`). When it expires,
  every link between the two repos breaks silently: renew all three at once.
- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`: Pages deploy.

## Privacy model

- **Private repo** (`spotlightify-data`): raw per-play data, exact timestamps.
- **This repo and the site**: only pre-bucketed aggregates (`scripts/aggregate/`
  enforces this with a build-time file-size tripwire — see
  `scripts/aggregate/index.ts`). The site has no login: everything it shows is
  public to anyone with the link.

## Pages

- `/` — Accueil: the period's listening time and figures, shortcuts, shelves of
  top artists, tracks and albums (with ranks and play counts).
- `/playlist/<slug>/` — generated playlists: this week, top 50 of the month and
  of the year, top 100 of all time.
- `/artiste/<id>/`, `/album/<id>/` — artist and album pages with your plays.
- `/profil/` — profile (name and picture synced daily from Spotify), records,
  monthly listening, hour × day grid, last 53 weeks day by day.
- `/parametres/` — accent colour, animated background, default period (kept in
  the browser's localStorage).

A "play" (écoute) is 30 s or more, Spotify's own threshold.
