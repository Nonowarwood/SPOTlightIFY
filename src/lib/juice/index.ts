// "Juice": how the site answers you. Loaded once by AppShell; every listener
// is delegated, so nothing has to be re-attached from page to page.
// Principles: answer within a frame, never make anyone wait for an
// animation, and calm down when coming back to a page already seen.
import { setAmbient } from "./ambient";
import { ring } from "./burst";
import { watchCharts } from "./charts";
import { watchPage } from "./enter";
import { watchTrips } from "./flight";
import { installPills } from "./pill";
import { watchTilt } from "./tilt";
import { watchZoom } from "./zoom";

function enter(isReturn: boolean): void {
  installPills();
  watchPage(isReturn);
  // Pages with artwork or the home page set their own light when they know
  // its colour; the others have the tint of their header, or none.
  if (!document.querySelector("[data-home], [data-entity][data-cover]")) {
    setAmbient(document.querySelector<HTMLElement>(".main")?.style.getPropertyValue("--tint"));
  }
}

watchTrips(enter);
watchTilt();
watchCharts();
watchZoom();
enter(false);
// Tells the script in AppShell's <head> that the page won't stay hidden.
(window as Window & { __juiceReady?: boolean }).__juiceReady = true;

document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest(".play-fab");
  if (!button) return;
  const box = button.getBoundingClientRect();
  ring(box.left + box.width / 2, box.top + box.height / 2);
});
// iOS only applies :active when something listens for touches.
document.addEventListener("touchstart", () => {}, { passive: true });
