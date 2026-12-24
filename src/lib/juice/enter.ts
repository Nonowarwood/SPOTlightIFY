// How things arrive: each block plays its entrance once, when it scrolls
// into view. juice.css holds the hidden state and the entrances themselves;
// here blocks get the class "seen", and the two entrances that need values
// from the page (rolling numbers, reshuffled rankings).
import { accentColors, burst } from "./burst";
import { curve, motionOn, scroller } from "./motion";
import { roll } from "./roll";

const BLOCKS =
  ".hero, .stats-hero, .stat-tiles, .shortcuts, .shelf-row, .card-grid, .highlights, .tracklist, .mbars, .hbars, .heat-figure";
/** Later items arrive together with this one: nobody waits for a list. */
const MAX_STAGGER = 14;

let observer: IntersectionObserver | null = null;
let shuffler: IntersectionObserver | null = null;
const celebrated = new Set<string>();

function stagger(items: Iterable<Element>): void {
  let i = 0;
  for (const item of items) (item as HTMLElement).style.setProperty("--i", String(Math.min(i++, MAX_STAGGER)));
}

/** Songs come from the place they had and take their new one, each when it
 *  scrolls into view. The numbers stay put: it's the songs that move. */
function reshuffle(rows: HTMLElement[], root: HTMLElement): void {
  const height = rows[0]?.offsetHeight ?? 0;
  let isFirst = true;
  shuffler?.disconnect();
  shuffler = new IntersectionObserver(
    (entries, self) => {
      // On arrival, leave the time to see the old order; then, while
      // scrolling, no waiting and shorter trips.
      const wait = isFirst ? 380 : 0;
      const reach = isFirst ? 7 : 2;
      const duration = isFirst ? 950 : 700;
      isFirst = false;
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        self.unobserve(entry.target);
        const row = entry.target as HTMLElement;
        const place = row.querySelector<HTMLElement>(".tl-idx");
        const timing = { duration, delay: wait + order++ * 18, easing: curve("--spring"), fill: "backwards" } as const;
        if (row.dataset.move === "new") {
          row.animate([{ translate: "72px 0", opacity: 0 }, { translate: "0 0", opacity: 1 }], timing);
          place?.animate([{ translate: "-72px 0" }, { translate: "0 0" }], timing);
          continue;
        }
        const offset = Math.max(-reach, Math.min(reach, Number(row.dataset.move))) * height;
        row.animate([{ translate: `0 ${offset}px` }, { translate: "0 0" }], timing);
        place?.animate([{ translate: `0 ${-offset}px` }, { translate: "0 0" }], timing);
        if (offset > 0) {
          row.classList.add("rising");
          setTimeout(() => row.classList.remove("rising"), timing.delay + duration * 0.7);
        }
      }
    },
    { root },
  );
  for (const row of rows) if (row.dataset.move && row.dataset.move !== "0") shuffler.observe(row);
}

function reveal(block: HTMLElement, root: HTMLElement): void {
  if (block.matches(".stats-hero")) {
    const number = block.querySelector<HTMLElement>(".big-number");
    if (number) roll(number);
  } else if (block.matches(".stat-tiles")) {
    stagger(block.children);
    block.querySelectorAll<HTMLElement>(".stat-value").forEach((value, i) => roll(value, { delay: 40 + i * 35 }));
  } else if (block.matches(".tracklist")) {
    const rows = [...block.querySelectorAll<HTMLElement>(".tl-row:not(.tl-head)")];
    stagger(rows.filter((r) => !r.classList.contains("tl-more")));
    stagger(rows.filter((r) => r.classList.contains("tl-more")));
    if (block.classList.contains("has-moves")) reshuffle(rows, root);
  } else if (block.matches(".mbars")) {
    const columns = [...block.querySelectorAll<HTMLElement>(".mbars-col")];
    // The whole sweep lasts the same for 12 months or for 40.
    columns.forEach((c, i) => c.style.setProperty("--i", String((i / columns.length) * MAX_STAGGER)));
  } else if (block.matches(".highlights")) {
    stagger(block.children);
    block.querySelectorAll<HTMLElement>(".highlight-stat").forEach((stat, i) => roll(stat, { delay: 380 + i * 150 }));
    if (!celebrated.has(location.pathname)) {
      celebrated.add(location.pathname);
      setTimeout(() => {
        const art = block.querySelector(".cover")?.getBoundingClientRect();
        if (art?.width) burst(art.left + art.width / 2, art.top + art.height / 2, accentColors());
      }, 430);
    }
  } else {
    stagger(block.querySelector(".hero-text")?.children ?? block.children);
  }
  block.classList.add("seen");
}

/** `still`: show everything at once (you are coming back to this page). */
export function watchPage(still: boolean): void {
  observer?.disconnect();
  shuffler?.disconnect();
  const root = scroller();
  if (!root) return;
  const blocks = root.querySelectorAll<HTMLElement>(BLOCKS);
  if (still || !motionOn()) {
    for (const block of blocks) block.classList.add("seen", "still");
    return;
  }
  observer = new IntersectionObserver(
    (entries, self) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        self.unobserve(entry.target);
        reveal(entry.target as HTMLElement, root);
      }
    },
    { root, rootMargin: "0px 0px -40px 0px" },
  );
  for (const block of blocks) observer.observe(block);
}
