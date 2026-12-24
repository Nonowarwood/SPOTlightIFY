// One highlight that slides from choice to choice, stretching on the way,
// instead of a background that jumps. The choice itself stays where it was:
// aria-selected / aria-pressed on the buttons.
import { curve, motionOn } from "./motion";

const CHOSEN = '[aria-selected="true"], [aria-pressed="true"]';
const ready = new WeakSet<HTMLElement>();

function install(group: HTMLElement): void {
  if (ready.has(group)) return;
  ready.add(group);
  const pill = document.createElement("i");
  pill.className = "pill";
  pill.setAttribute("aria-hidden", "true");
  group.prepend(pill);
  group.classList.add("has-pill");
  let last: { left: number; top: number; width: number; height: number } | null = null;

  const place = (animate: boolean) => {
    const chosen = group.querySelector<HTMLElement>(CHOSEN);
    if (!chosen) {
      pill.classList.remove("is-on");
      last = null;
      return;
    }
    const next = { left: chosen.offsetLeft, top: chosen.offsetTop, width: chosen.offsetWidth, height: chosen.offsetHeight };
    if (next.width === 0) return;
    const px = (box: typeof next) => ({ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    Object.assign(pill.style, px(next));
    pill.classList.add("is-on");
    if (animate && last && motionOn() && last.top === next.top && last.left !== next.left) {
      const left = Math.min(last.left, next.left);
      const right = Math.max(last.left + last.width, next.left + next.width);
      const stretched = { ...next, left, width: right - left, top: next.top + 2, height: next.height - 4 };
      pill.animate(
        [
          { ...px(last), easing: "cubic-bezier(.3, 0, .6, 1)" },
          { ...px(stretched), offset: 0.28, easing: curve("--spring") },
          px(next),
        ],
        { duration: 520 },
      );
    }
    last = next;
  };

  new MutationObserver(() => place(true)).observe(group, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-selected", "aria-pressed"],
  });
  new ResizeObserver(() => place(false)).observe(group);
  place(false);
}

export function installPills(): void {
  document.querySelectorAll<HTMLElement>(".home-chips, .library .chips, .segmented").forEach(install);
}
