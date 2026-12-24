// Numbers that roll like a score counter: every digit is a little reel that
// spins to its value and settles with a spring. Works on any short text
// ("9 h 24", "31 868", "39 %"), only the digits move. The plain text is put
// back at the end, so the page stays selectable and readable by assistive
// technology.
import { curve, motionOn } from "./motion";

const running = new WeakMap<HTMLElement, { text: string; cancel: () => void }>();

/** The text of a number, even while it is rolling. */
export const numberText = (el: HTMLElement): string => running.get(el)?.text ?? el.textContent ?? "";

interface RollOptions {
  /** Text the digits start from; zeros when left out. */
  from?: string;
  /** 1: digits go up, -1: they go down. */
  direction?: 1 | -1;
  delay?: number;
}

export function roll(el: HTMLElement, { from, direction = 1, delay = 0 }: RollOptions = {}): void {
  const text = numberText(el);
  running.get(el)?.cancel();
  if (!motionOn() || el.childElementCount > 0 || !/\d/.test(text)) return;

  const animations: Animation[] = [];
  const parts = document.createDocumentFragment();
  let order = 0;
  [...text].forEach((char, i, all) => {
    if (!/\d/.test(char)) {
      parts.append(char);
      return;
    }
    // Digits are matched from the right: units with units, tens with tens.
    const before = from?.[from.length - (all.length - i)] ?? "";
    const start = /\d/.test(before) ? Number(before) : 0;
    const end = Number(char);
    let steps = (((end - start) * direction) % 10 + 10) % 10;
    // From nothing, every digit makes at least one turn, zeros included.
    if (from === undefined) steps += 10;
    const position = order++;
    if (steps === 0) {
      parts.append(char);
      return;
    }

    const reel = document.createElement("span");
    reel.className = "reel";
    const ghost = document.createElement("span");
    ghost.className = "reel-ghost";
    ghost.textContent = char;
    const strip = document.createElement("span");
    strip.className = "reel-strip";
    // One more digit past the last, seen when the spring overshoots.
    for (let s = 0; s <= steps + 1; s++) {
      const digit = document.createElement("span");
      digit.textContent = String((((start + s * direction) % 10) + 10) % 10);
      if (direction === 1) strip.append(digit);
      else strip.prepend(digit);
    }
    reel.append(ghost, strip);
    parts.append(reel);
    const rows = steps + 1;
    const at = (row: number) => `translateY(calc(${direction === 1 ? -row : row - rows} * 1lh))`;
    animations.push(
      strip.animate([{ transform: at(0) }, { transform: at(steps) }], {
        duration: 560 + position * 55,
        delay: delay + position * 20,
        easing: curve("--spring"),
        fill: "both",
      }),
    );
  });
  if (animations.length === 0) return;

  el.replaceChildren(parts);
  const settle = () => {
    if (running.get(el)?.cancel !== cancel) return;
    running.delete(el);
    el.textContent = text;
  };
  const cancel = () => {
    animations.forEach((a) => a.cancel());
    settle();
  };
  running.set(el, { text, cancel });
  Promise.all(animations.map((a) => a.finished)).then(settle, () => {});
}
