// Product-sheet modal for tracks/artists/albums, opened by clicking any
// ranked item across the site. Shows what Spotify told us about the item
// (name, artist/album context, cover art) plus our own listening stat, and
// links out to the item's real open.spotify.com page for anything deeper
// (popularity, related artists, full tracklist) that this dashboard doesn't
// try to replicate.
//
// Any element anywhere in the document can opt in by setting a `data-detail`
// attribute to a JSON-encoded DetailSheetData — this module wires one
// delegated click listener for the whole page, so callers never import it
// directly (see BaseLayout.astro).

export interface DetailSheetData {
  kind: "track" | "artist" | "album";
  name: string;
  sublabel?: string | null;
  imageUrl?: string | null;
  /** Pre-formatted stat string (e.g. "34 min écoutées", "12 écoutes") —
   *  callers already have a formatter for their list, reused as-is here. */
  stat?: string | null;
  spotifyUrl?: string | null;
}

const KIND_LABELS: Record<DetailSheetData["kind"], string> = {
  track: "Titre",
  artist: "Artiste",
  album: "Album",
};

let overlay: HTMLDivElement | null = null;

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay;

  const el = document.createElement("div");
  el.className = "detail-sheet-overlay";
  el.innerHTML = `
    <div class="detail-sheet-card" role="dialog" aria-modal="true" aria-labelledby="detail-sheet-name">
      <button type="button" class="detail-sheet-close" aria-label="Fermer">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
      <p class="detail-sheet-eyebrow"></p>
      <div class="detail-sheet-art-wrap">
        <img class="detail-sheet-art" alt="" />
        <span class="detail-sheet-art-fallback"></span>
      </div>
      <p id="detail-sheet-name" class="detail-sheet-name"></p>
      <p class="detail-sheet-sublabel"></p>
      <p class="detail-sheet-stat"></p>
      <a class="detail-sheet-spotify-link" target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.59 14.42a.62.62 0 0 1-.86.21c-2.36-1.44-5.32-1.77-8.81-.97a.62.62 0 1 1-.28-1.22c3.82-.87 7.1-.5 9.74 1.12a.63.63 0 0 1 .21.86zm1.22-2.75a.78.78 0 0 1-1.07.26c-2.7-1.67-6.83-2.15-10.03-1.18a.78.78 0 1 1-.45-1.5c3.65-1.1 8.19-.57 11.29 1.35a.78.78 0 0 1 .26 1.07zm.11-2.86C14.6 9.05 8.4 8.85 4.9 9.93a.94.94 0 1 1-.55-1.79c4-1.24 10.79-1 14.84 1.32a.93.93 0 1 1-.99 1.58z"/></svg>
        Ouvrir sur Spotify
      </a>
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

export function openDetailSheet(data: DetailSheetData): void {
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

  el.classList.add("is-open");
  document.body.classList.add("detail-sheet-open");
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
  openDetailSheet(data);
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
      max-width: 340px;
      text-align: center;
      background: var(--glass-highlight), var(--glass-bg-hover);
      backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
      -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
      border: 1px solid transparent;
      border-radius: var(--radius-card);
      padding: 2rem 1.75rem 1.75rem;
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

    .detail-sheet-eyebrow {
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--color-text-faint);
      margin: 0 0 1rem;
    }

    .detail-sheet-art-wrap {
      width: 140px;
      height: 140px;
      margin: 0 auto 1.1rem;
      border-radius: 16px;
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
      font-size: 2.4rem;
      color: var(--color-text-muted);
    }

    .detail-sheet-name {
      font-family: var(--font-display);
      font-size: 1.3rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      margin: 0;
      line-height: 1.25;
    }

    .detail-sheet-sublabel {
      color: var(--color-text-muted);
      font-size: 0.9rem;
      margin: 0.3rem 0 0;
    }

    .detail-sheet-stat {
      color: var(--color-text-faint);
      font-size: 0.8rem;
      margin: 0.6rem 0 0;
    }

    .detail-sheet-spotify-link {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 1.4rem;
      padding: 0.7rem 1rem;
      border-radius: 999px;
      background: #1ed760;
      color: #06210f;
      font-family: var(--font-body);
      font-weight: 700;
      font-size: 0.88rem;
      text-decoration: none;
      transition: transform 0.15s ease, background-color 0.15s ease;
    }

    .detail-sheet-spotify-link:hover {
      background: #21e065;
      transform: translateY(-1px);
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
