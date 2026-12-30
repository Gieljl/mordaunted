// What lies over the foot of the map on a phone, measured for the messages and the buttons that stand above it.
import * as React from "react";
import { openHeight } from "./MapView";

/** What stays free round a message (px). */
const EDGE = 8;

/**
 * Keeps two sizes on the map's frame (`.md-main`) for its styles:
 * `--over-foot`, how high the open card, a sheet, the strip of History or the note on a hex reaches over its foot: a message comes above that
 * (`data-foot="full"` where that leaves it no room);
 * `--over-zoom`, how high the map's own buttons stand in the column on the right, with the gap over them: Forces, History and Chat stand on top.
 */
export function useFootRoom(main: React.RefObject<HTMLElement | null>) {
  const measure = React.useCallback(() => {
    const el = main.current;
    const map = el?.querySelector<HTMLElement>(".md-map");
    if (!el || !map) return;
    const [box, m] = [el.getBoundingClientRect(), map.getBoundingClientRect()];
    let top = m.top + Math.min(m.height, openHeight(map));
    const note = el.querySelector<HTMLElement>(":scope > .md-inspect, :scope > .md-map-note");
    if (note) top = Math.min(top, box.top + note.offsetTop);
    const zoom = map.querySelector<HTMLElement>(".md-zoom");
    const gap = zoom ? Number.parseFloat(getComputedStyle(zoom).rowGap) || 0 : 0;
    const set = (name: string, px: number) => {
      const value = `${Math.round(px)}px`;
      if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
    };
    const over = Math.max(0, box.bottom - top);
    // A message is not shown where a sheet leaves it no room above it.
    const messages = el.querySelector<HTMLElement>(":scope > .md-at-foot");
    const full = over > 0 && box.height - over < (messages?.offsetHeight ?? 0) + 2 * EDGE;
    set("--over-foot", full ? 0 : over);
    if (full !== (el.dataset.foot === "full")) el.dataset.foot = full ? "full" : "free";
    set("--over-zoom", zoom?.offsetHeight ? zoom.offsetHeight + gap : 0);
  }, [main]);
  // After every draw of the screen, and two frames on: a card or a sheet that opens at the same moment is measured too.
  React.useLayoutEffect(() => {
    measure();
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  });
  // The map draws its buttons itself, and the screen can turn.
  React.useEffect(() => {
    const el = main.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    const seen = new Set<Element>();
    const look = () => {
      for (const part of el.querySelectorAll(".md-map, .md-zoom")) if (!seen.has(part)) (seen.add(part), watch.observe(part));
      measure();
    };
    look();
    // The flat map and the table change places.
    const parts = new MutationObserver(look);
    parts.observe(el, { childList: true });
    return () => (watch.disconnect(), parts.disconnect());
  }, [main, measure]);
}
