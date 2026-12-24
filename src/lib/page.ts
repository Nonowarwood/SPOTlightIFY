// Runs a page's script as soon as its markup is there: right away on a full
// load, then on every visit through the client router. "page:enter" is sent
// by juice/index.ts while the new page is swapped in, before it is painted;
// "astro:page-load" covers the first visit, when the page's script has only
// just been downloaded.
export function onPage(selector: string, init: (root: HTMLElement) => void): void {
  const done = new WeakSet<HTMLElement>();
  const run = () => {
    const root = document.querySelector<HTMLElement>(selector);
    if (!root || done.has(root)) return;
    done.add(root);
    init(root);
  };
  document.addEventListener("page:enter", run);
  document.addEventListener("astro:page-load", run);
  run();
}
