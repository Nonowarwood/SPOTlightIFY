// One floating tooltip for every chart on the site: any element with a
// data-tip attribute shows it on hover. Delegated on the document, so it
// keeps working across client-side navigations. Tooltips only enhance:
// every value is also in the chart's table or labels.
import { curve, motionOn } from "./juice/motion";

let tip: HTMLDivElement | null = null;
/** Where the tooltip is, how fast it goes and where it is heading. */
const at = { x: 0, y: 0 };
const speed = { x: 0, y: 0 };
const goal = { x: 0, y: 0 };
let moving = false;
let lastFrame = 0;

function ensureTip(): HTMLDivElement {
  if (tip && document.body.contains(tip)) return tip;
  tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "presentation");
  tip.hidden = true;
  document.body.appendChild(tip);
  return tip;
}

function draw(el: HTMLDivElement) {
  // It swings a little when the pointer goes fast.
  const lean = Math.max(-14, Math.min(14, speed.x / 90));
  el.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${lean.toFixed(2)}deg)`;
}

function follow(now: number) {
  if (!tip || tip.hidden) {
    moving = false;
    return;
  }
  const dt = Math.min(0.032, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const axis of ["x", "y"] as const) {
    speed[axis] += ((goal[axis] - at[axis]) * 620 - speed[axis] * 36) * dt;
    at[axis] += speed[axis] * dt;
  }
  const settled = Math.hypot(goal.x - at.x, goal.y - at.y) < 0.3 && Math.hypot(speed.x, speed.y) < 4;
  if (settled) {
    Object.assign(at, goal);
    speed.x = speed.y = 0;
  }
  draw(tip);
  moving = !settled;
  if (moving) requestAnimationFrame(follow);
}

function place(el: HTMLDivElement, x: number, y: number, jump = false) {
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const left = Math.min(window.innerWidth - width - 8, Math.max(8, x - width / 2));
  const top = y - height - 14 < 8 ? y + 18 : y - height - 14;
  goal.x = left;
  goal.y = top;
  if (jump || !motionOn()) {
    Object.assign(at, goal);
    speed.x = speed.y = 0;
    draw(el);
  } else if (!moving) {
    moving = true;
    lastFrame = performance.now();
    requestAnimationFrame(follow);
  }
}

if (!(window as unknown as { __chartTip?: boolean }).__chartTip) {
  (window as unknown as { __chartTip?: boolean }).__chartTip = true;
  document.addEventListener("pointerover", (event) => {
    const target = (event.target as Element).closest<HTMLElement>("[data-tip]");
    if (!target) return;
    const el = ensureTip();
    const wasHidden = el.hidden === true;
    el.textContent = target.dataset.tip ?? "";
    el.hidden = false;
    place(el, event.clientX, event.clientY, wasHidden);
    if (wasHidden && motionOn()) {
      el.animate([{ scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 380, easing: curve("--spring-pop") });
    }
  });
  document.addEventListener("pointermove", (event) => {
    if (!tip || tip.hidden) return;
    if (!(event.target as Element).closest("[data-tip]")) {
      tip.hidden = true;
      return;
    }
    place(tip, event.clientX, event.clientY);
  });
  document.addEventListener("pointerout", (event) => {
    if (!tip) return;
    const to = event.relatedTarget as Element | null;
    if (!to || !to.closest("[data-tip]")) tip.hidden = true;
  });
  document.addEventListener("astro:before-swap", () => {
    if (tip) tip.hidden = true;
  });
}
