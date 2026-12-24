// Shared by everything that moves. `data-motion` is set on <html> before
// first paint (AppShell): "off" when animations are switched off in
// Paramètres or when the system asks for reduced motion.
export const motionOn = (): boolean => document.documentElement.dataset.motion === "on";

const curves = new Map<string, string>();
/** A spring from juice.css, usable as a Web Animations easing. */
export function curve(name: "--spring" | "--spring-pop"): string {
  let value = curves.get(name);
  if (value === undefined) {
    value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (!CSS.supports("transition-timing-function", value)) value = "cubic-bezier(.2, 1.3, .4, 1)";
    curves.set(name, value);
  }
  return value;
}

export const scroller = (): HTMLElement | null => document.querySelector<HTMLElement>("[data-main-scroll]");
