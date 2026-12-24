// Artwork in full: a click on a cover brings it to the middle of the screen,
// blurs everything behind and lets you turn it with the pointer. A click
// anywhere or Escape puts it back in its place. Styles in zoom.css.
import { coverColor } from "../cover-color";
import { curve, motionOn } from "./motion";

const PLAYER = ".player .player-cover";
const COVERS = `.hero > .cover, .hero > .avatar, .tl-row .cover, ${PLAYER}`;

/** Spotify's larger versions of a picture, smallest first. Only the start
 *  of the file name says the size. Not every picture has them. */
function larger(src: string): string[] {
  const [, kind, id] = src.match(/^(https:\/\/i\.scdn\.co\/image\/ab67616[d1]0000)[0-9a-f]{4}(\w+)$/) ?? [];
  if (!kind) return [];
  if (kind.endsWith("610000")) return [`${kind}e5eb${id}`];
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  // 640 px, then the file the label sent (up to 2000 px).
  return saveData ? [`${kind}b273${id}`] : [`${kind}b273${id}`, `${kind}82c1${id}`];
}

const isZoomable = (cover: Element): boolean => cover.matches(".playlist-cover") || !!cover.querySelector("img");

async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

/** What the enlarged view shows, first with what is already on screen. */
function picture(source: HTMLElement, isCurrent: () => boolean): HTMLElement {
  const art = document.createElement("div");
  art.className = "zoom-art";
  const img = source.querySelector("img");
  if (!img) {
    const cover = source.cloneNode(true) as HTMLElement;
    cover.className = "cover playlist-cover";
    cover.style.removeProperty("--cover-size");
    cover.removeAttribute("role");
    cover.removeAttribute("tabindex");
    art.append(cover);
    return art;
  }
  const first = new Image();
  first.crossOrigin = "anonymous";
  first.decoding = "sync";
  first.src = img.currentSrc || img.src;
  first.alt = "";
  art.append(first);
  void (async () => {
    for (const src of larger(first.src)) {
      const sharper = await load(src).catch(() => null);
      if (!isCurrent()) return;
      if (!sharper) continue;
      sharper.alt = "";
      art.append(sharper);
      if (motionOn()) sharper.animate({ opacity: [0, 1] }, 260);
    }
  })();
  return art;
}

let close: ((at?: "once") => void) | null = null;

function open(source: HTMLElement): void {
  close?.("once");
  const dialog = document.createElement("dialog");
  dialog.className = "zoom";
  dialog.setAttribute("aria-label", "Pochette en grand");
  const veil = document.createElement("div");
  veil.className = "zoom-veil";
  const frame = document.createElement("div");
  frame.className = "zoom-frame";
  const glow = document.createElement("div");
  glow.className = "zoom-glow";
  const art = picture(source, () => dialog.isConnected);
  const button = document.createElement("button");
  button.className = "zoom-close";
  button.type = "button";
  button.setAttribute("aria-label", "Fermer");
  button.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  frame.append(glow, art);
  dialog.append(veil, frame, button);
  document.body.append(dialog);

  const hue = source.style.getPropertyValue("--hue");
  if (hue) dialog.style.setProperty("--glow", `hsl(${hue} 70% 40%)`);
  else coverColor(source.querySelector("img")?.src).then((color) => color && dialog.style.setProperty("--glow", color));

  // Measured before the dialog opens, on the cover as it is on screen.
  const from = source.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(source).borderTopLeftRadius) || 0;
  const isRound = getComputedStyle(source).borderTopLeftRadius.endsWith("%");
  dialog.showModal();
  const size = frame.offsetWidth;

  /** Where the frame has to be to sit exactly on the cover in the page. */
  const onto = (box: DOMRect) =>
    `translate(${box.left + box.width / 2 - innerWidth / 2}px, ${box.top + box.height / 2 - innerHeight / 2}px) scale(${box.width / size})`;
  const smallRadius = (box: DOMRect) => (isRound ? "50%" : `${(radius * size) / box.width}px`);

  source.style.visibility = "hidden";
  if (motionOn()) {
    const timing = { duration: 640, easing: curve("--spring") };
    frame.animate({ transform: [onto(from), "none"] }, timing);
    art.animate({ borderRadius: [smallRadius(from), getComputedStyle(art).borderRadius] }, timing);
  }
  requestAnimationFrame(() => dialog.classList.add("is-open"));

  // Turns towards the pointer, with a little inertia.
  const now = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let turning = 0;
  let closing = false;
  function turn(): void {
    now.x += (goal.x - now.x) * 0.13;
    now.y += (goal.y - now.y) * 0.13;
    frame.style.setProperty("--tx", now.x.toFixed(4));
    frame.style.setProperty("--ty", now.y.toFixed(4));
    const isStill = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.001;
    turning = isStill || !dialog.isConnected ? 0 : requestAnimationFrame(turn);
  }
  function aim(x: number, y: number): void {
    goal.x = x;
    goal.y = y;
    if (!turning) turning = requestAnimationFrame(turn);
  }
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
  dialog.addEventListener("pointermove", (event) => {
    if (closing || !motionOn()) return;
    const reach = size * 0.75;
    aim(clamp((event.clientX - innerWidth / 2) / reach), clamp((event.clientY - innerHeight / 2) / reach));
    dialog.classList.add("is-lit");
  });
  const rest = () => {
    aim(0, 0);
    dialog.classList.remove("is-lit");
  };
  dialog.addEventListener("pointerleave", rest);
  dialog.addEventListener("pointerup", (event) => event.pointerType === "touch" && rest());

  function end(): void {
    source.style.visibility = "";
    dialog.remove();
    if (close === leave) close = null;
  }
  function finish(): void {
    // Shown again first: closing gives the focus back to it.
    source.style.visibility = "";
    dialog.close();
  }
  function leave(at?: "once"): void {
    if (at === "once") return end();
    if (closing) return;
    closing = true;
    rest();
    dialog.classList.remove("is-open");
    if (!motionOn()) return finish();
    // From wherever it is, even if it was still on its way.
    const current = getComputedStyle(frame).transform;
    const currentRadius = getComputedStyle(art).borderRadius;
    const to = source.getBoundingClientRect();
    const timing = { duration: 380, easing: "cubic-bezier(.3, 0, .1, 1)", fill: "forwards" } as const;
    const isBack = source.isConnected && to.width > 0;
    const flight = isBack
      ? frame.animate({ transform: [current, onto(to)] }, timing)
      : frame.animate({ transform: [current, "scale(.92)"], opacity: [1, 0] }, timing);
    if (isBack) art.animate({ borderRadius: [currentRadius, smallRadius(to)] }, timing);
    flight.finished.finally(finish);
  }
  close = leave;
  dialog.addEventListener("click", () => leave());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    leave();
  });
  dialog.addEventListener("close", end);
}

/** The covers of the page that can be enlarged; the header's can also be
 *  reached with the keyboard. */
function mark(): void {
  for (const cover of document.querySelectorAll<HTMLElement>(COVERS)) {
    // The player's changes with the song: always ready, checked on click.
    if (!isZoomable(cover) && !cover.matches(PLAYER)) continue;
    cover.classList.add("can-zoom");
    if (cover.closest(".tl-row")) continue;
    cover.tabIndex = 0;
    cover.setAttribute("role", "button");
    cover.setAttribute("aria-label", "Voir la pochette en grand");
    cover.removeAttribute("aria-hidden");
  }
}

export function watchZoom(): void {
  mark();
  document.addEventListener("page:enter", mark);
  const from = (event: Event) => {
    const cover = (event.target as Element).closest?.<HTMLElement>(".can-zoom");
    return cover && isZoomable(cover) ? cover : null;
  };
  document.addEventListener("click", (event) => {
    const cover = from(event);
    if (cover) open(cover);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const cover = from(event);
    if (!cover) return;
    event.preventDefault();
    open(cover);
  });
  // Have the sharper picture ready before the click.
  const ready = new Set<string>();
  document.addEventListener("pointerover", (event) => {
    const src = from(event)?.querySelector("img")?.src;
    const next = src && larger(src)[0];
    if (!next || ready.has(next)) return;
    ready.add(next);
    load(next).catch(() => {});
  });
  // Leaving the page with it open (browser's Back).
  document.addEventListener("astro:before-swap", () => close?.("once"));
}
