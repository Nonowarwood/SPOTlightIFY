// Going from page to page: the artwork you click flies to its place in the
// next page, and back to where it came from when you return. Also brings a
// page back as you left it (scroll position, period of the home page): the
// client router only knows about the window's scroll, and here it is the
// main panel that scrolls.
import { motionOn, scroller } from "./motion";

const NAME = "art";
const HOLDERS = ".card, .shortcut, .highlight, .lib-item, .search-hit, .tl-row, .player, .mbars-col";
const HERO_ART = ".hero > .cover, .hero > .avatar";

interface Visit {
  scroll: number;
  period?: string | undefined;
}
const visits = new Map<number, Visit>();
const historyIndex = (): number => (history.state as { index?: number } | null)?.index ?? 0;
let index = historyIndex();
/** What the page being entered looked like last time; null on a new visit. */
let returning: Visit | null = null;
export const returningTo = (): Visit | null => returning;

let trip: { from: URL; to: URL; source: Element | null; traverse: boolean } | null = null;
let named: HTMLElement[] = [];

function clearNames(): void {
  for (const el of named) el.style.viewTransitionName = "";
  named = [];
}
function name(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.style.viewTransitionName = NAME;
  named.push(el);
}

/** The picture that stands for a link: the cover of its card or row. Only
 *  when it is a picture of the link's target: the cover in a track's row is
 *  its album, not its artist. */
function artOf(link: Element, to: URL): HTMLElement | null {
  if (link.closest(".hero-meta")) return link.closest(".hero-meta")!.querySelector<HTMLElement>(".avatar");
  const holder = link.closest(HOLDERS);
  const art = holder?.querySelector<HTMLElement>(".mbars-bar, .cover");
  if (!art) return null;
  const isPerson = to.pathname.startsWith("/artiste/");
  return isPerson === art.classList.contains("round") || holder!.matches(".mbars-col") ? art : null;
}

function isInView(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  const view = scroller()?.getBoundingClientRect();
  if (!view || box.width === 0) return false;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  return y > view.top - 20 && y < view.bottom + 20 && x > view.left && x < view.right;
}

/** On the way back: the card that leads to the page we come from. */
function landingFor(from: URL): HTMLElement | null {
  for (const link of scroller()?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []) {
    if (link.pathname !== from.pathname || link.host !== from.host) continue;
    const art = artOf(link, from);
    if (art && isInView(art)) return art;
  }
  return null;
}

type RouterEvent = Event & {
  from: URL; to: URL; sourceElement?: Element; navigationType: string;
  viewTransition: ViewTransition;
};

/** `onEnter` runs while the new page is in place but not yet painted. */
export function watchTrips(onEnter: (isReturn: boolean) => void): void {
  document.addEventListener("astro:before-preparation", (event) => {
    const { from, to, sourceElement, navigationType } = event as unknown as RouterEvent;
    const period = document.querySelector<HTMLElement>('[data-home] [aria-selected="true"]')?.dataset.window;
    visits.set(index, { scroll: scroller()?.scrollTop ?? 0, period });
    trip = { from, to, source: sourceElement ?? null, traverse: navigationType === "traverse" };
    clearNames();
    // Only seen if the page takes a while: the pressed item breathes.
    sourceElement?.closest(HOLDERS)?.classList.add("is-opening");
  });

  document.addEventListener("astro:after-preparation", () => {
    if (!trip || !motionOn()) return;
    const leaving = document.querySelector<HTMLElement>(HERO_ART);
    const clicked = trip.source ? artOf(trip.source, trip.to) : null;
    if (clicked && isShown(clicked)) name(clicked);
    else if (trip.traverse && leaving && isInView(leaving)) name(leaving);
  });

  document.addEventListener("astro:before-swap", (event) => {
    (event as unknown as RouterEvent).viewTransition?.finished.finally(clearNames);
  });

  document.addEventListener("astro:after-swap", () => {
    const hadArt = named.length > 0;
    clearNames();
    document.querySelectorAll(".is-opening").forEach((el) => el.classList.remove("is-opening"));
    index = historyIndex();
    returning = trip?.traverse ? (visits.get(index) ?? null) : null;
    if (!trip?.traverse) visits.delete(index);
    document.dispatchEvent(new Event("page:enter"));
    const panel = scroller();
    if (panel && returning) panel.scrollTop = returning.scroll;

    if (trip && motionOn()) {
      const arriving = document.querySelector<HTMLElement>(HERO_ART);
      // Back to a list: land on the card. Otherwise: land in the header.
      const landing = trip.traverse ? (landingFor(trip.from) ?? arriving) : arriving;
      if (landing && (hadArt || trip.traverse) && isInView(landing)) name(landing);
    }
    onEnter(returning !== null);
  });
}

/** Clicked things outside the main panel (library, search, player) count. */
function isShown(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight;
}
