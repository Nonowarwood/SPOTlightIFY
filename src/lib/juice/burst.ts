// The two impacts: a ring that spreads from a click, and a handful of
// confetti for the rare moments worth it.
import { motionOn } from "./motion";

export function ring(x: number, y: number, color = "var(--accent)"): void {
  if (!motionOn()) return;
  const el = document.createElement("span");
  el.className = "ring";
  el.style.cssText = `left:${x}px;top:${y}px;border-color:${color}`;
  document.body.append(el);
  el.animate(
    [
      { transform: "scale(.25)", opacity: 0.9, borderWidth: "6px" },
      { transform: "scale(1)", opacity: 0, borderWidth: "1px" },
    ],
    { duration: 520, easing: "cubic-bezier(.1, .7, .3, 1)" },
  ).finished.finally(() => el.remove());
}

interface Bit {
  x: number; y: number; vx: number; vy: number;
  angle: number; spin: number; size: number; color: string; life: number;
}
let canvas: HTMLCanvasElement | null = null;
let bits: Bit[] = [];
let last = 0;

function frame(now: number): void {
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  bits = bits.filter((b) => (b.life -= dt) > 0);
  for (const b of bits) {
    b.vy += 900 * dt;
    b.vx *= 1 - 1.8 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.spin * dt;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    // Squeezed by its own spin, a bit reads as paper turning in the air.
    ctx.scale(1, Math.abs(Math.cos(b.angle * 1.7)) * 0.8 + 0.2);
    ctx.globalAlpha = Math.min(1, b.life * 2.5);
    ctx.fillStyle = b.color;
    ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size / 1.5);
    ctx.restore();
  }
  if (bits.length > 0) requestAnimationFrame(frame);
  else {
    canvas.remove();
    canvas = null;
  }
}

export function burst(x: number, y: number, colors: string[], count = 34): void {
  if (!motionOn()) return;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "burst";
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    document.body.append(canvas);
    last = performance.now();
    requestAnimationFrame(frame);
  }
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const speed = 180 + Math.random() * 380;
    bits.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: Math.random() * 6,
      spin: (Math.random() - 0.5) * 16,
      size: 6 + Math.random() * 6,
      color: colors[i % colors.length]!,
      life: 0.7 + Math.random() * 0.6,
    });
  }
}

/** The site's two accents and white, as set in Paramètres. */
export function accentColors(): string[] {
  // Read from an element: the canvas needs the colours once converted.
  const probe = document.body.appendChild(document.createElement("i"));
  const colors = ["--accent", "--accent-2", "--text"].map((name) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color;
  });
  probe.remove();
  return colors;
}
