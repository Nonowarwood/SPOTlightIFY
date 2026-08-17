import { renderEmptyState } from "./chart-utils.ts";

export interface TopListItem {
  label: string;
  sublabel?: string;
  value: number;
  imageUrl?: string | null;
  spotifyUrl?: string | null;
  /** Set to make the row open the detail sheet on click (see detail-sheet.ts).
   *  Left unset for non-catalog items like genres, which stay non-interactive. */
  kind?: "track" | "artist" | "album";
  id?: string | null;
  /** Tracks only — see DetailSheetData.albumId. */
  albumId?: string | null;
}

export type TopListShape = "circle" | "square";

/** Ranked list, Apple Music / Screen Time style: artwork, label over a thin
 *  single-accent progress bar, right-aligned value, hairline separators. */
export function renderTopList(
  container: HTMLElement,
  items: TopListItem[],
  formatValue: (n: number) => string,
  shape: TopListShape = "square",
): void {
  if (items.length === 0) {
    renderEmptyState(container, "Pas encore assez de données.");
    return;
  }

  const max = Math.max(...items.map((i) => i.value));
  container.innerHTML = "";
  const list = document.createElement("ol");
  list.className = "top-list";

  items.forEach((item, i) => {
    const li = document.createElement("li");
    li.className = "top-list-row";
    li.style.animationDelay = `${Math.min(i * 0.045, 0.45)}s`;

    const rank = document.createElement("span");
    rank.className = "top-list-rank tabular";
    rank.textContent = String(i + 1);

    const thumb = document.createElement("span");
    thumb.className = `top-list-thumb top-list-thumb--${shape}`;
    if (item.imageUrl) {
      const img = document.createElement("img");
      img.src = item.imageUrl;
      img.alt = "";
      img.loading = "lazy";
      thumb.appendChild(img);
    } else {
      thumb.textContent = item.label.charAt(0).toUpperCase();
    }

    const labels = document.createElement("span");
    labels.className = "top-list-labels";
    const barPct = (item.value / max) * 100;
    labels.innerHTML = `<span class="top-list-label">${escapeHtml(item.label)}</span>${
      item.sublabel ? `<span class="top-list-sublabel">${escapeHtml(item.sublabel)}</span>` : ""
    }<span class="top-list-bar-track"><span class="top-list-bar" style="width:0%"></span></span>`;
    requestAnimationFrame(() => {
      const bar = labels.querySelector<HTMLElement>(".top-list-bar");
      if (bar) bar.style.width = `${barPct}%`;
    });

    const value = document.createElement("span");
    value.className = "top-list-value tabular";
    const formattedValue = formatValue(item.value);
    value.textContent = formattedValue;

    if (item.kind) {
      li.classList.add("detail-trigger");
      li.setAttribute(
        "data-detail",
        JSON.stringify({
          kind: item.kind,
          name: item.label,
          sublabel: item.sublabel ?? null,
          imageUrl: item.imageUrl ?? null,
          stat: formattedValue,
          spotifyUrl: item.spotifyUrl ?? null,
          id: item.id ?? null,
          albumId: item.albumId ?? null,
        }),
      );
    }

    li.append(rank, thumb, labels, value);
    list.appendChild(li);
  });

  container.appendChild(list);
  injectStylesOnce();
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

let stylesInjected = false;
function injectStylesOnce(): void {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement("style");
  style.textContent = `
    .top-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    @keyframes top-list-row-in {
      from { opacity: 0; transform: translateX(-22px); }
      to { opacity: 1; transform: none; }
    }
    .top-list-row {
      display: grid;
      grid-template-columns: 1.4rem 2.75rem minmax(0, 1fr) auto;
      align-items: center;
      gap: 0.9rem;
      padding: 0.7rem 0.15rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      transition: background-color 0.2s ease;
      animation: top-list-row-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .top-list-row:last-child { border-bottom: none; }
    .top-list-row:hover { background: rgba(255, 255, 255, 0.035); }
    .top-list-rank { color: var(--color-text-faint); font-size: 0.8rem; text-align: center; }
    .top-list-thumb {
      width: 2.75rem; height: 2.75rem; flex-shrink: 0; overflow: hidden;
      display: flex; align-items: center; justify-content: center;
      font-family: var(--font-display); font-weight: 600; font-size: 1rem;
      background: rgba(255, 255, 255, 0.07);
      color: var(--color-text-muted);
      border: 1px solid rgba(255, 255, 255, 0.1);
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .top-list-row:hover .top-list-thumb { transform: scale(1.06); }
    .top-list-thumb--square { border-radius: 10px; }
    .top-list-thumb--circle { border-radius: 999px; }
    .top-list-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .top-list-labels { display: flex; flex-direction: column; min-width: 0; gap: 0.15rem; }
    .top-list-label { font-size: 0.92rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .top-list-sublabel { font-size: 0.76rem; color: var(--color-text-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* No width cap: the bar encodes a proportion, so it has to span the row
       it is measured against. Capped at 320px it read as a stub with a
       thousand pixels of dead space behind it on a wide card. */
    .top-list-bar-track {
      height: 3px; margin-top: 0.35rem; width: 100%;
      background: rgba(255, 255, 255, 0.08); border-radius: 999px; overflow: hidden;
    }
    .top-list-bar {
      display: block; height: 100%; border-radius: 999px;
      background: color-mix(in srgb, var(--color-cat-1) 85%, white);
      transition: width 0.7s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .top-list-value { font-size: 0.82rem; color: var(--color-text-muted); padding-left: 0.5rem; }
    @media (prefers-reduced-motion: reduce) {
      .top-list-row { animation: none; }
    }
  `;
  document.head.appendChild(style);
}
