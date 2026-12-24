// The wave behind the site takes a little of the colour of what is on
// screen. The backdrop is kept from page to page, so the light melts from
// one colour to the next.
export function setAmbient(color: string | null | undefined): void {
  const backdrop = document.querySelector<HTMLElement>(".backdrop");
  if (color) backdrop?.style.setProperty("--ambient", color);
  else backdrop?.style.removeProperty("--ambient");
}
