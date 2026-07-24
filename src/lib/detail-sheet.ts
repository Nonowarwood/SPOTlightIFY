// Product-sheet modal for tracks/artists/albums, opened by clicking any
// ranked item across the site. Shows what Spotify told us about the item
// (name, artist/album context, cover art, and — once enriched — label,
// release date, full tracklist, genres/popularity) plus our own listening
// stat, and links out to the item's real open.spotify.com page.
//
// Any element anywhere in the document can opt in by setting a `data-detail`
// attribute to a JSON-encoded DetailSheetData — this module wires one
// delegated click listener for the whole page, so callers never import it
// directly (see BaseLayout.astro).
import type { CatalogDetailsData } from "./data-types.ts";

export interface DetailSheetData {
  kind: "track" | "artist" | "album";
  name: string;
  sublabel?: string | null;
  imageUrl?: string | null;
  /** Pre-formatted stat string (e.g. "34 min écoutées", "12 écoutes") —
   *  callers already have a formatter for their list, reused as-is here. */
  stat?: string | null;
  spotifyUrl?: string | null;
  /** Bare Spotify id of this item — looked up in catalog-details.json for
   *  the richer fields. Absent/not-yet-enriched items just skip those. */
  id?: string | null;
  /** Tracks only: parent album id, to look up release date/duration/track
   *  position from catalog-details.json's albums map. */
  albumId?: string | null;
}

const KIND_LABELS: Record<DetailSheetData["kind"], string> = {
  track: "Titre",
  artist: "Artiste",
  album: "Album",
};

let overlay: HTMLDivElement | null = null;
let catalogPromise: Promise<CatalogDetailsData | null> | null = null;

function fetchCatalogDetails(): Promise<CatalogDetailsData | null> {
  if (!catalogPromise) {
    catalogPromise = fetch(`${import.meta.env.BASE_URL}data/catalog-details.json`)
      .then((res) => (res.ok ? (res.json() as Promise<CatalogDetailsData>) : null))
      .catch(() => null);
  }
  return catalogPromise;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function releaseYear(releaseDate: string): string {
  return releaseDate.slice(0, 4);
}

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay;

  const el = document.createElement("div");
  el.className = "detail-sheet-overlay";
  el.innerHTML = `
    <div class="detail-sheet-card" role="dialog" aria-modal="true" aria-labelledby="detail-sheet-name">
      <button type="button" class="detail-sheet-close" aria-label="Fermer">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
      <div class="detail-sheet-top">
        <div class="detail-sheet-art-wrap">
          <img class="detail-sheet-art" alt="" />
          <span class="detail-sheet-art-fallback"></span>
        </div>
        <div class="detail-sheet-heading">
          <p class="detail-sheet-eyebrow"></p>
          <p id="detail-sheet-name" class="detail-sheet-name"></p>
          <p class="detail-sheet-sublabel"></p>
          <p class="detail-sheet-stat"></p>
          <div class="detail-sheet-meta-row"></div>
          <p class="detail-sheet-label-line"></p>
          <div class="detail-sheet-genres"></div>
          <a class="detail-sheet-spotify-link" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.59 14.42a.62.62 0 0 1-.86.21c-2.36-1.44-5.32-1.77-8.81-.97a.62.62 0 1 1-.28-1.22c3.82-.87 7.1-.5 9.74 1.12a.63.63 0 0 1 .21.86zm1.22-2.75a.78.78 0 0 1-1.07.26c-2.7-1.67-6.83-2.15-10.03-1.18a.78.78 0 1 1-.45-1.5c3.65-1.1 8.19-.57 11.29 1.35a.78.78 0 0 1 .26 1.07zm.11-2.86C14.6 9.05 8.4 8.85 4.9 9.93a.94.94 0 1 1-.55-1.79c4-1.24 10.79-1 14.84 1.32a.93.93 0 1 1-.99 1.58z"/></svg>
            Ouvrir sur Spotify
          </a>
        </div>
      </div>
      <div class="detail-sheet-tracklist-wrap">
        <p class="detail-sheet-tracklist-title">Tracklist</p>
        <ol class="detail-sheet-tracklist"></ol>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  const close = () => {
    el.classList.remove("is-open");
    document.body.classList.remove("detail-sheet-open");
  };

  el.addEventListener("click", (e) => {
    if (e.target === el) close();
  });
  el.querySelector(".detail-sheet-close")!.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el.classList.contains("is-open")) close();
  });

  overlay = el;
  injectStylesOnce();
  return el;
}

function metaChip(label: string, value: string): string {
  return `<div class="detail-sheet-meta-chip"><span class="detail-sheet-meta-value">${value}</span><span class="detail-sheet-meta-label">${label}</span></div>`;
}

export async function openDetailSheet(data: DetailSheetData): Promise<void> {
  const el = ensureOverlay();

  el.querySelector<HTMLElement>(".detail-sheet-eyebrow")!.textContent = KIND_LABELS[data.kind];
  el.querySelector<HTMLElement>(".detail-sheet-name")!.textContent = data.name;

  const sublabelEl = el.querySelector<HTMLElement>(".detail-sheet-sublabel")!;
  sublabelEl.textContent = data.sublabel ?? "";
  sublabelEl.hidden = !data.sublabel;

  const statEl = el.querySelector<HTMLElement>(".detail-sheet-stat")!;
  statEl.textContent = data.stat ?? "";
  statEl.hidden = !data.stat;

  const art = el.querySelector<HTMLImageElement>(".detail-sheet-art")!;
  const fallback = el.querySelector<HTMLElement>(".detail-sheet-art-fallback")!;
  if (data.imageUrl) {
    art.src = data.imageUrl;
    art.hidden = false;
    fallback.hidden = true;
  } else {
    art.removeAttribute("src");
    art.hidden = true;
    fallback.hidden = false;
    fallback.textContent = data.name.charAt(0).toUpperCase();
  }

  const link = el.querySelector<HTMLAnchorElement>(".detail-sheet-spotify-link")!;
  if (data.spotifyUrl) {
    link.href = data.spotifyUrl;
    link.hidden = false;
  } else {
    link.hidden = true;
  }

  // Reset the enrichment-only sections — they're filled back in below once
  // (if) catalog-details.json has this item, otherwise they just stay empty.
  const metaRow = el.querySelector<HTMLElement>(".detail-sheet-meta-row")!;
  const labelLine = el.querySelector<HTMLElement>(".detail-sheet-label-line")!;
  const genresRow = el.querySelector<HTMLElement>(".detail-sheet-genres")!;
  const tracklistWrap = el.querySelector<HTMLElement>(".detail-sheet-tracklist-wrap")!;
  const tracklistEl = el.querySelector<HTMLElement>(".detail-sheet-tracklist")!;
  metaRow.innerHTML = "";
  labelLine.hidden = true;
  genresRow.innerHTML = "";
  tracklistWrap.hidden = true;
  tracklistEl.innerHTML = "";

  el.classList.add("is-open");
  document.body.classList.add("detail-sheet-open");

  if (!data.id && !data.albumId) return;

  const catalog = await fetchCatalogDetails();
  // The sheet may have been closed (or reopened for a different item)
  // while this fetch was in flight — bail rather than enriching stale UI.
  if (!catalog || !el.classList.contains("is-open") || el.querySelector<HTMLElement>(".detail-sheet-name")!.textContent !== data.name) return;

  if (data.kind === "album" && data.id) {
    const album = catalog.albums[data.id];
    if (!album) return;
    const totalMs = album.tracks.reduce((sum, t) => sum + t.durationMs, 0);
    metaRow.innerHTML = [
      metaChip("Sortie", releaseYear(album.releaseDate)),
      metaChip("Titres", String(album.totalTracks)),
      metaChip("Durée", formatDuration(totalMs)),
    ].join("");
    if (album.label) {
      labelLine.textContent = `Label · ${album.label}`;
      labelLine.hidden = false;
    }
    if (album.tracks.length > 0) {
      tracklistWrap.hidden = false;
      tracklistEl.innerHTML = album.tracks
        .sort((a, b) => a.trackNumber - b.trackNumber)
        .map(
          (t) => `
          <li class="detail-sheet-track-row">
            <span class="detail-sheet-track-number">${t.trackNumber}</span>
            <span class="detail-sheet-track-name">${escapeHtml(t.name)}</span>
            <span class="detail-sheet-track-duration">${formatDuration(t.durationMs)}</span>
          </li>`,
        )
        .join("");
    }
  } else if (data.kind === "track" && data.albumId) {
    const album = catalog.albums[data.albumId];
    if (!album) return;
    const track = album.tracks.find((t) => t.id === data.id);
    const chips = [metaChip("Sortie", releaseYear(album.releaseDate)), metaChip("Album", album.name)];
    if (track) chips.push(metaChip("Durée", formatDuration(track.durationMs)));
    metaRow.innerHTML = chips.join("");
  } else if (data.kind === "artist" && data.id) {
    // Genres only — Spotify's popularity/follower counts aren't available
    // on this app's access tier (see CatalogDetailsData's comment).
    const artist = catalog.artists[data.id];
    if (!artist || artist.genres.length === 0) return;
    genresRow.innerHTML = artist.genres.map((g) => `<span class="detail-sheet-genre-pill">${escapeHtml(g)}</span>`).join("");
  }
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

document.addEventListener("click", (e) => {
  const trigger = (e.target as Element | null)?.closest<HTMLElement>("[data-detail]");
  if (!trigger) return;
  const raw = trigger.getAttribute("data-detail");
  if (!raw) return;
  let data: DetailSheetData;
  try {
    data = JSON.parse(raw) as DetailSheetData;
  } catch {
    return;
  }
  e.preventDefault();
  void openDetailSheet(data);
});

let stylesInjected = false;
function injectStylesOnce(): void {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement("style");
  style.textContent = `
    [data-detail] { cursor: pointer; }

    .detail-sheet-overlay {
      position: fixed;
      inset: 0;
      z-index: 110;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background: color-mix(in srgb, var(--color-page) 55%, transparent);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }

    .detail-sheet-overlay.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    .detail-sheet-card {
      position: relative;
      width: 100%;
      max-width: 420px;
      max-height: min(680px, 85vh);
      overflow-y: auto;
      background: var(--glass-highlight), var(--glass-bg-hover);
      backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
      -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
      border: 1px solid transparent;
      border-radius: var(--radius-card);
      padding: 1.75rem 1.75rem 1.5rem;
      box-shadow:
        inset 0 1.5px 0 var(--glass-rim-top),
        inset 0 -1px 0 var(--glass-rim-bottom),
        var(--glass-edge),
        0 24px 64px rgba(0, 0, 0, 0.55);
      transform: scale(0.96) translateY(8px);
      transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .detail-sheet-overlay.is-open .detail-sheet-card {
      transform: scale(1) translateY(0);
    }

    .detail-sheet-close {
      position: absolute;
      top: 0.85rem;
      right: 0.85rem;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.9rem;
      height: 1.9rem;
      border-radius: 999px;
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: var(--color-text-muted);
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .detail-sheet-close:hover {
      background: rgba(255, 255, 255, 0.18);
      color: var(--color-text);
    }

    .detail-sheet-top {
      display: flex;
      gap: 1.1rem;
      align-items: flex-start;
    }

    .detail-sheet-art-wrap {
      flex-shrink: 0;
      width: 96px;
      height: 96px;
      border-radius: 14px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.08);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.4);
    }

    .detail-sheet-art {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .detail-sheet-art-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1.8rem;
      color: var(--color-text-muted);
    }

    .detail-sheet-heading {
      min-width: 0;
      flex: 1;
    }

    .detail-sheet-eyebrow {
      font-size: 0.68rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--color-text-faint);
      margin: 0 0 0.3rem;
    }

    .detail-sheet-name {
      font-family: var(--font-display);
      font-size: 1.15rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      margin: 0;
      line-height: 1.25;
    }

    .detail-sheet-sublabel {
      color: var(--color-text-muted);
      font-size: 0.88rem;
      margin: 0.25rem 0 0;
    }

    .detail-sheet-stat {
      color: var(--color-text-faint);
      font-size: 0.78rem;
      margin: 0.4rem 0 0;
    }

    .detail-sheet-meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      margin-top: 0.7rem;
    }

    .detail-sheet-meta-row:empty {
      margin-top: 0;
    }

    .detail-sheet-meta-chip {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
    }

    .detail-sheet-meta-value {
      font-size: 0.92rem;
      font-weight: 700;
      font-family: var(--font-display);
    }

    .detail-sheet-meta-label {
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--color-text-faint);
    }

    .detail-sheet-label-line {
      font-size: 0.78rem;
      color: var(--color-text-faint);
      margin: 0.5rem 0 0;
    }

    .detail-sheet-genres {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-top: 0.65rem;
    }

    .detail-sheet-genre-pill {
      font-size: 0.72rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: var(--color-text-muted);
    }

    .detail-sheet-spotify-link {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 1rem;
      padding: 0.55rem 0.95rem;
      border-radius: 999px;
      background: #1ed760;
      color: #06210f;
      font-family: var(--font-body);
      font-weight: 700;
      font-size: 0.82rem;
      text-decoration: none;
      transition: transform 0.15s ease, background-color 0.15s ease;
    }

    .detail-sheet-spotify-link:hover {
      background: #21e065;
      transform: translateY(-1px);
    }

    .detail-sheet-tracklist-wrap {
      margin-top: 1.4rem;
      padding-top: 1.1rem;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .detail-sheet-tracklist-title {
      font-size: 0.68rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--color-text-faint);
      margin: 0 0 0.5rem;
    }

    .detail-sheet-tracklist {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
    }

    .detail-sheet-track-row {
      display: grid;
      grid-template-columns: 1.5rem 1fr auto;
      align-items: center;
      gap: 0.7rem;
      padding: 0.45rem 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      font-size: 0.85rem;
    }

    .detail-sheet-track-row:last-child {
      border-bottom: none;
    }

    .detail-sheet-track-number {
      color: var(--color-text-faint);
      font-size: 0.78rem;
      text-align: center;
    }

    .detail-sheet-track-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .detail-sheet-track-duration {
      color: var(--color-text-muted);
      font-size: 0.78rem;
      font-variant-numeric: tabular-nums;
    }

    @media (prefers-reduced-transparency: reduce) {
      .detail-sheet-overlay {
        background: var(--color-page);
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
      }
      .detail-sheet-card {
        background: var(--color-card);
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        border: 1px solid var(--color-border);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      }
    }
  `;
  document.head.appendChild(style);
}
