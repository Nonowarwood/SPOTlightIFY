// One floating tooltip for every chart on the site: any element with a
// data-tip attribute shows it on hover. Delegated on the document, so it
// keeps working across client-side navigations. Tooltips only enhance:
// every value is also in the chart's table or labels.
let tip: HTMLDivElement | null = null;

function ensureTip(): HTMLDivElement {
  if (tip && document.body.contains(tip)) return tip;
  tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "presentation");
  tip.hidden = true;
  document.body.appendChild(tip);
  return tip;
}

function place(el: HTMLDivElement, x: number, y: number) {
  const { width, height } = el.getBoundingClientRect();
  const left = Math.min(window.innerWidth - width - 8, Math.max(8, x - width / 2));
  const top = y - height - 14 < 8 ? y + 18 : y - height - 14;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

if (!(window as unknown as { __chartTip?: boolean }).__chartTip) {
  (window as unknown as { __chartTip?: boolean }).__chartTip = true;
  document.addEventListener("pointerover", (event) => {
    const target = (event.target as Element).closest<HTMLElement>("[data-tip]");
    if (!target) return;
    const el = ensureTip();
    el.textContent = target.dataset.tip ?? "";
    el.hidden = false;
    place(el, event.clientX, event.clientY);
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
