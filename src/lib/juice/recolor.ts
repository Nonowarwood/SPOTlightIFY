// Changing the colour of the site: the new one spreads from the button you
// pressed, like ink, over the old one.
import { motionOn } from "./motion";

export function recolor(x: number, y: number, change: () => void): void {
  if (!motionOn() || !document.startViewTransition) return change();
  const html = document.documentElement;
  html.classList.add("recoloring");
  const spread = document.startViewTransition(change);
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  spread.ready
    .then(() =>
      html.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 720, easing: "cubic-bezier(.45, 0, .25, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    // Another change came first: this one is already applied.
    .catch(() => {});
  spread.finished.finally(() => html.classList.remove("recoloring"));
}
