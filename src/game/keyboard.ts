// The on-screen keyboard. A phone lays it over the page without making the page smaller, so whatever sits low on
// the screen (the chat's message field) ends up behind it. While it is open, <html> carries data-keyboard and the
// strip that is still in sight (--sight-top, --sight-height); the stylesheet fits the chat and the forms into it.

/** Less than this is a browser bar that slid in or out, not a keyboard. */
const KEYBOARD_MIN = 120;

/** The strip of the page above the keyboard, or null while no keyboard is open. */
export function sightAbove(pageHeight: number, view: { height: number; offsetTop: number; scale: number }): { top: number; height: number } | null {
  // Zoomed in by pinching, a smaller part of the page is in sight too.
  if (view.scale > 1.01) return null;
  if (pageHeight - view.height < KEYBOARD_MIN) return null;
  return { top: Math.max(0, view.offsetTop), height: view.height };
}

/** Keep <html> up to date with the keyboard, from now on. */
export function watchKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  const update = () => {
    const sight = sightAbove(root.clientHeight, view);
    if (!sight) {
      root.removeAttribute("data-keyboard");
      root.style.removeProperty("--sight-top");
      root.style.removeProperty("--sight-height");
      return;
    }
    const opened = !root.hasAttribute("data-keyboard");
    root.setAttribute("data-keyboard", "");
    root.style.setProperty("--sight-top", `${sight.top}px`);
    root.style.setProperty("--sight-height", `${sight.height}px`);
    // A form that just got shorter: bring the field being typed in back into sight.
    if (opened) document.activeElement?.scrollIntoView?.({ block: "nearest" });
  };
  view.addEventListener("resize", update);
  view.addEventListener("scroll", update);
  window.addEventListener("resize", update);
}
