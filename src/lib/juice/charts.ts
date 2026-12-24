// Charts that answer the pointer: the months around it swell like a dock,
// the squares of the heat maps rise under it, and a click sends a wave
// through them.
import { motionOn } from "./motion";

interface Cell {
  el: HTMLElement;
  col: number;
  row: number;
}
const grids = new WeakMap<Element, Cell[]>();

function cellsOf(figure: Element): Cell[] {
  let cells = grids.get(figure);
  if (!cells) {
    const calendar = figure.querySelector(".cal-heat .heat");
    cells = calendar
      ? [...calendar.children].map((el, i) => ({ el: el as HTMLElement, col: Math.floor(i / 7), row: i % 7 }))
      : [...figure.querySelectorAll(".hours-heat .heat")].flatMap((line, row) =>
          [...line.children].map((el, col) => ({ el: el as HTMLElement, col, row })),
        );
    grids.set(figure, cells);
  }
  return cells;
}

let raised: HTMLElement[] = [];
let hotPlot: HTMLElement | null = null;

function lower(): void {
  for (const el of raised) el.style.scale = "";
  raised = [];
}

function coolPlot(): void {
  if (!hotPlot) return;
  hotPlot.classList.remove("is-hot");
  for (const col of hotPlot.querySelectorAll<HTMLElement>(".mbars-col")) col.style.removeProperty("--near");
  hotPlot = null;
}

export function watchCharts(): void {
  let queued = false;
  let event: PointerEvent;
  const update = () => {
    queued = false;
    const target = event.target as Element;
    const plot = target.closest?.<HTMLElement>(".mbars-plot") ?? null;
    if (plot !== hotPlot) coolPlot();
    if (plot) {
      hotPlot = plot;
      plot.classList.add("is-hot");
      const columns = plot.querySelectorAll<HTMLElement>(".mbars-col");
      const box = plot.getBoundingClientRect();
      const at = ((event.clientX - box.left) / box.width) * columns.length - 0.5;
      columns.forEach((col, i) => col.style.setProperty("--near", Math.exp(-(((i - at) / 1.5) ** 2)).toFixed(3)));
    }

    lower();
    const cell = target.closest?.<HTMLElement>(".heat i[data-tip]");
    const figure = cell?.closest(".heat-figure");
    if (!cell || !figure) return;
    const cells = cellsOf(figure);
    const centre = cells.find((c) => c.el === cell);
    if (!centre) return;
    for (const c of cells) {
      const d2 = (c.col - centre.col) ** 2 + (c.row - centre.row) ** 2;
      if (d2 > 5) continue;
      c.el.style.scale = String(1 + 0.32 * Math.exp(-d2 / 1.4));
      raised.push(c.el);
    }
  };
  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch" || !motionOn()) return;
      event = e;
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );

  document.addEventListener("pointerdown", (e) => {
    const cell = (e.target as Element).closest?.<HTMLElement>(".heat i[data-tip]");
    const figure = cell?.closest(".heat-figure");
    if (!cell || !figure || !motionOn()) return;
    const cells = cellsOf(figure);
    const centre = cells.find((c) => c.el === cell);
    if (!centre) return;
    for (const c of cells) {
      const distance = Math.hypot(c.col - centre.col, c.row - centre.row);
      if (distance > 9) continue;
      const force = 1 - distance / 10;
      c.el.animate(
        [{ transform: "scale(1)" }, { transform: `scale(${1 - 0.5 * force})` }, { transform: `scale(${1 + 0.35 * force})` }, { transform: "scale(1)" }],
        { duration: 420, delay: distance * 32, easing: "ease-out" },
      );
    }
  });
}
