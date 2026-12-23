// While the tutorial runs, only what it points at takes a tap: the outlined
// card, button or hex, and the guide itself. Everything else keeps still, the
// map too, so that an outlined hex stays where it is. A tap elsewhere makes
// the guide and the outline flash.

import * as React from "react";

/** Always open: the guide, and any dialog on top of the battle. */
const OPEN = "[data-guide], .md-backdrop";

export function useTutorialLock(on: boolean, allowed: React.RefObject<string | null>, onBlocked: () => void) {
  const now = React.useRef(onBlocked);
  now.current = onBlocked;
  React.useEffect(() => {
    if (!on) return;
    const free = (e: Event) => {
      const el = e.target as Element | null;
      if (!el?.closest) return true;
      return !!el.closest(OPEN) || (!!allowed.current && !!el.closest(allowed.current));
    };
    // Clicks: also those of the keyboard (a focused button, the shortcuts).
    const click = (e: Event) => {
      if (free(e)) return;
      e.preventDefault();
      e.stopPropagation();
      now.current();
    };
    // The map is not dragged or zoomed. The browser's own scrolling (the hand, a long text) goes on.
    const hold = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".md-map")) e.stopPropagation();
    };
    const holds = ["pointerdown", "touchstart", "wheel"];
    document.addEventListener("click", click, true);
    for (const t of holds) document.addEventListener(t, hold, { capture: true, passive: true });
    return () => {
      document.removeEventListener("click", click, true);
      for (const t of holds) document.removeEventListener(t, hold, { capture: true });
    };
  }, [on, allowed]);
}
