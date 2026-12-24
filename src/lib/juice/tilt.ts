// Artwork leans towards the pointer and catches the light, like a photocard
// turned in the hand. Everything is drawn in juice.css from four variables:
// --tx/--ty, the pointer from the centre (-1 to 1), and --mx/--my, where it
// is on the picture.
import { coverColor } from "../cover-color";
import { motionOn } from "./motion";

const HOSTS = ".card, .highlight, .hero > .cover, .hero > .avatar";

let art: HTMLElement | null = null;
let pointer = { x: 0, y: 0 };
let queued = false;

/** Where the element sits without its own tilt, which would feed back. */
function restingBox(el: HTMLElement) {
  const parent = el.offsetParent as HTMLElement | null;
  const box = parent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  return {
    left: box.left - (parent?.scrollLeft ?? 0) + el.offsetLeft,
    top: box.top - (parent?.scrollTop ?? 0) + el.offsetTop,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

function update(): void {
  queued = false;
  if (!art) return;
  const box = restingBox(art);
  const px = (pointer.x - box.left) / box.width;
  const py = (pointer.y - box.top) / box.height;
  art.style.setProperty("--tx", clamp(px * 2 - 1).toFixed(3));
  art.style.setProperty("--ty", clamp(py * 2 - 1).toFixed(3));
  art.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
  art.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
}

function leave(): void {
  if (!art) return;
  art.classList.remove("is-tilting");
  art.style.setProperty("--tx", "0");
  art.style.setProperty("--ty", "0");
  art = null;
}

function enter(next: HTMLElement): void {
  art = next;
  art.classList.add("is-tilting");
  // The glow under the picture; also has the next page's colour ready.
  const target = art;
  const src = target.querySelector<HTMLImageElement>(".cover img")?.src ?? target.querySelector("img")?.src;
  if (src) coverColor(src).then((color) => color && target.style.setProperty("--glow", color));
}

export function watchTilt(): void {
  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch" || !motionOn()) return;
      const host = (event.target as Element).closest?.<HTMLElement>(HOSTS) ?? null;
      const next = host?.matches(".card") ? host.querySelector<HTMLElement>(".card-art") : host;
      if (next !== art) {
        leave();
        if (next) enter(next);
      }
      if (!art) return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", leave);
}
