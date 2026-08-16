import { select } from "d3-selection";
import { timeDay, timeWeek } from "d3-time";
import "d3-transition"; // side-effect import: extends Selection.prototype with .transition()
import { easeCubicOut } from "d3-ease";
import { sequentialColor } from "../../lib/theme.ts";
import { showTooltip, hideTooltip, renderEmptyState } from "./chart-utils.ts";

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  minutes: number;
}

const CELL = 11;
const GAP = 3;
const MONTH_LABEL_HEIGHT = 18;
/** Horizontal room a month label needs before the next one may be drawn. */
const MIN_LABEL_GAP = 30;

export function renderCalendarHeatmap(container: HTMLElement, days: CalendarDay[]): void {
  if (days.length === 0) {
    renderEmptyState(container, "Pas encore assez de données.");
    return;
  }

  const byDate = new Map(days.map((d) => [d.date, d.minutes]));
  const dates = days.map((d) => parseDateKey(d.date));
  const start = timeWeek.floor(new Date(Math.min(...dates.map((d) => d.getTime()))));
  const end = new Date(Math.max(...dates.map((d) => d.getTime())));
  const allDays = timeDay.range(start, timeDay.offset(end, 1));
  const maxMinutes = Math.max(...days.map((d) => d.minutes), 1);

  const weekCount = Math.ceil(allDays.length / 7) + 1;
  const width = weekCount * (CELL + GAP);
  const height = MONTH_LABEL_HEIGHT + 7 * (CELL + GAP);

  // Rendered at true pixel size (not stretched to fill the container, unlike
  // the other responsive charts) — a calendar heatmap's cells have a fixed,
  // legible size; the parent container scrolls horizontally when it overflows
  // (see the .scroll-x wrapper in patterns.astro), same as GitHub's contribution graph.
  container.innerHTML = "";
  const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgEl.setAttribute("width", String(width));
  svgEl.setAttribute("height", String(height));
  svgEl.setAttribute("viewBox", `0 0 ${width} ${height}`);
  container.appendChild(svgEl);

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  {
    const svg = select(svgEl);
    const g = svg.append("g").attr("transform", `translate(0, ${MONTH_LABEL_HEIGHT})`);

    let lastMonth = -1;
    let lastLabelX = -Infinity;
    for (const day of allDays) {
      const weekIndex = timeWeek.count(start, day);
      const dayIndex = day.getDay();
      const key = toDateKey(day);
      const minutes = byDate.get(key) ?? 0;

      if (dayIndex === 0 && day.getMonth() !== lastMonth) {
        lastMonth = day.getMonth();
        const labelX = weekIndex * (CELL + GAP);
        // Once the calendar spans years, a bare "juil." repeats every 12
        // months with nothing to tell the cycles apart — so January carries
        // the year and acts as the anchor. MIN_LABEL_GAP drops labels that
        // would collide (a 4-week month is only ~56px wide, which is how
        // "juil." and "août" ended up overprinting each other).
        const isYearAnchor = day.getMonth() === 0;
        if (labelX - lastLabelX >= MIN_LABEL_GAP || isYearAnchor) {
          lastLabelX = labelX;
          svg
            .append("text")
            .attr("class", "chart-axis")
            .attr("x", labelX)
            .attr("y", MONTH_LABEL_HEIGHT - 6)
            .attr("fill", isYearAnchor ? "var(--color-text-muted)" : "var(--color-text-faint)")
            .attr("font-size", "9px")
            .attr("font-weight", isYearAnchor ? "600" : null)
            .text(
              day.toLocaleDateString(
                "fr-FR",
                isYearAnchor ? { month: "short", year: "numeric" } : { month: "short" },
              ),
            );
        }
      }

      const cellX = weekIndex * (CELL + GAP);
      const cellY = dayIndex * (CELL + GAP);
      const rect = g
        .append("rect")
        .attr("x", cellX)
        .attr("y", cellY)
        .attr("width", CELL)
        .attr("height", CELL)
        .attr("rx", 3)
        .attr("fill", minutes > 0 ? sequentialColor(minutes / maxMinutes) : "var(--color-border)")
        .style("cursor", minutes > 0 ? "pointer" : "default");

      // Left-to-right wave as the calendar draws in, each cell popping in
      // from its center — capped so a full year's worth of weeks still
      // finishes sweeping in well under a second.
      if (!reduceMotion) {
        rect
          .attr("x", cellX + CELL / 2)
          .attr("y", cellY + CELL / 2)
          .attr("width", 0)
          .attr("height", 0)
          .attr("opacity", 0)
          .transition()
          .delay(Math.min(weekIndex * 16, 800))
          .duration(420)
          .ease(easeCubicOut)
          .attr("x", cellX)
          .attr("y", cellY)
          .attr("width", CELL)
          .attr("height", CELL)
          .attr("opacity", 1);
      }

      rect.on("mousemove", (event: MouseEvent) => {
        showTooltip(
          event.clientX,
          event.clientY,
          `<strong>${day.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</strong><br/>${minutes} min`,
        );
      });
      rect.on("mouseleave", () => hideTooltip());
    }
  }

  // Three years of history is ~2250px wide inside a ~1300px card (and ~390px
  // on a phone), so the default scroll position — the far left — showed the
  // oldest weeks and hid everything recent. Open on the most recent instead,
  // the way a contribution graph does. rAF because scrollWidth is only
  // meaningful once the browser has laid the new SVG out.
  const scroller = findScrollParent(container);
  if (scroller) {
    requestAnimationFrame(() => {
      scroller.scrollLeft = scroller.scrollWidth;
      scroller.classList.toggle("is-scrollable", scroller.scrollWidth > scroller.clientWidth + 1);
    });
  }
}

/** Nearest ancestor (or the container itself) that actually scrolls sideways. */
function findScrollParent(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    const overflowX = getComputedStyle(node).overflowX;
    if (overflowX === "auto" || overflowX === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// `new Date("YYYY-MM-DD")` parses as UTC midnight, which then disagreed with
// the local getters (getDay/getMonth/...) used everywhere else in this file
// — could shift a cell by a day depending on the viewer's timezone. Parsing
// the Y/M/D components into a local-time constructor keeps everything
// (this, toDateKey, and the local Date getters below) on the same clock.
function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}
