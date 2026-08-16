import { select } from "d3-selection";
import "d3-transition"; // side-effect import: extends Selection.prototype with .transition()
import { easeCubicOut } from "d3-ease";
import { sequentialColor } from "../../lib/theme.ts";
import { responsiveSvg, showTooltip, hideTooltip, renderEmptyState } from "./chart-utils.ts";

const DAY_LABELS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

/** matrix[dayOfWeek 0=Mon..6=Sun][hour 0..23] = minutes listened */
export function renderHourDayHeatmap(
  container: HTMLElement,
  matrix: number[][],
  /** Shown when the grid is entirely empty. The weekly view needs its own
   *  wording — a week that started an hour ago isn't missing data. */
  emptyMessage = "Pas encore assez de données.",
): void {
  const total = matrix.flat().reduce((a, b) => a + b, 0);
  if (total === 0) {
    renderEmptyState(container, emptyMessage);
    return;
  }

  const max = Math.max(...matrix.flat(), 1);
  const labelWidth = 34;
  const height = 7 * 20 + 20;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  responsiveSvg(container, height, (svgEl, width) => {
    const cellWidth = (width - labelWidth) / 24;
    const cellHeight = 20;
    const svg = select(svgEl);
    const g = svg.append("g").attr("transform", `translate(${labelWidth}, 4)`);

    DAY_LABELS.forEach((label, dayIdx) => {
      svg
        .append("text")
        .attr("class", "chart-axis")
        .attr("x", 0)
        .attr("y", 4 + dayIdx * cellHeight + cellHeight / 2 + 3)
        .attr("font-size", "10px")
        .attr("fill", "var(--color-text-faint)")
        .text(label);

      for (let hour = 0; hour < 24; hour++) {
        const minutes = matrix[dayIdx]?.[hour] ?? 0;
        const cellX = hour * cellWidth;
        const cellY = dayIdx * cellHeight;
        const w = cellWidth - 2;
        const h = cellHeight - 2;
        const rect = g
          .append("rect")
          .attr("x", cellX)
          .attr("y", cellY)
          .attr("width", w)
          .attr("height", h)
          .attr("rx", 3)
          .attr("fill", minutes > 0 ? sequentialColor(minutes / max) : "var(--color-border)")
          .style("cursor", minutes > 0 ? "pointer" : "default");

        // Left-to-right wave, each cell popping in from its center — same
        // idea as calendarHeatmap's.
        if (!reduceMotion) {
          rect
            .attr("x", cellX + w / 2)
            .attr("y", cellY + h / 2)
            .attr("width", 0)
            .attr("height", 0)
            .attr("opacity", 0)
            .transition()
            .delay(hour * 18)
            .duration(380)
            .ease(easeCubicOut)
            .attr("x", cellX)
            .attr("y", cellY)
            .attr("width", w)
            .attr("height", h)
            .attr("opacity", 1);
        }

        rect.on("mousemove", (event: MouseEvent) => {
          showTooltip(
            event.clientX,
            event.clientY,
            `<strong>${label} ${hour}h</strong><br/>${minutes} min`,
          );
        });
        rect.on("mouseleave", () => hideTooltip());
      }
    });

    // Hour axis, sparse ticks
    [0, 6, 12, 18, 23].forEach((hour) => {
      svg
        .append("text")
        .attr("class", "chart-axis")
        .attr("x", labelWidth + hour * cellWidth + cellWidth / 2)
        .attr("y", height - 4)
        .attr("font-size", "9px")
        .attr("text-anchor", "middle")
        .attr("fill", "var(--color-text-faint)")
        .text(`${hour}h`);
    });
  });
}
