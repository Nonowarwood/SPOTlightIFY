// Shared by the playlist, artist and album pages: the header takes the
// colour of the cover (as in Spotify), and a bar with the title appears at
// the top once the big header has scrolled away.
import { coverColor } from "./cover-color";

export function initEntityPage(): void {
  const root = document.querySelector<HTMLElement>("[data-entity]");
  if (!root) return;

  const main = document.querySelector<HTMLElement>(".main");
  const cover = root.dataset.cover;
  if (cover && main) {
    coverColor(cover).then((color) => {
      if (color) main.style.setProperty("--tint", color);
    });
  }

  const hero = root.querySelector<HTMLElement>("[data-hero]");
  const head = root.querySelector<HTMLElement>("[data-sticky-head]");
  const scroller = document.querySelector<HTMLElement>("[data-main-scroll]");
  const title = hero?.querySelector(".hero-title");
  if (!head || !scroller || !title) return;
  const io = new IntersectionObserver(
    ([entry]) => head.classList.toggle("is-visible", !entry!.isIntersecting),
    { root: scroller, rootMargin: "-64px 0px 0px 0px", threshold: 0 },
  );
  io.observe(title);
  document.addEventListener("astro:before-swap", () => io.disconnect(), { once: true });
}
