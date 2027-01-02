// While the tutorial runs, only what it points at takes a tap: the outlined
// card, button or hex, and the guide itself. The map can still be slid and
// zoomed, for a hex that lies out of sight or under the guide. A tap elsewhere
// makes the guide and the outline flash.

import * as React from "react";

/** Always open: the guide, the zoom buttons, the units on the hex that is lifted out of the map, and any dialog on top of the battle, the popup for a new version, and what a test version lays over the game (trial/TestNotes.tsx). */
const OPEN = "[data-guide], .md-zoom, .md-lift-layer, .md-backdrop, .nv, [data-trial]";
/** A press that moves further than this (px) slides the map: its end is no tap. */
const SLIDE = 8;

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
    let down = { x: 0, y: 0 };
    const press = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    // Clicks: also those of the keyboard (a focused button, the shortcuts), which have no place (detail 0).
    const click = (e: MouseEvent) => {
      if (free(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.detail === 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= SLIDE) now.current();
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("click", click, true);
    };
  }, [on, allowed]);
}
