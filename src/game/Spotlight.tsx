// The tutorial spotlight: dims the screen around what the coach points at (a
// card, a button, some hexes) and rings it with a pulse. It never takes a tap:
// everything under it keeps working. Positions are measured from the page, so
// it follows the map as it is dragged and zoomed and the hand as it scrolls.

import * as React from "react";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Hexes get a round hole and ring; buttons and cards a rounded box. */
  round: boolean;
}

/** Room between a button or card and its ring, in CSS px. */
const PAD = 5;
/** A hex gets its ring just inside its edges, so that the rings of neighbouring hexes do not overlap. */
const HEX_PAD = -3;

/** The part of an element on screen: clipped to the map or hand it sits in and to the window, padded; null when out of view. */
function boxOf(el: Element, pad: number): Box | null {
  const round = el instanceof SVGElement;
  if (round) pad = Math.min(pad, HEX_PAD);
  const r = el.getBoundingClientRect();
  let left = r.left - pad;
  let top = r.top - pad;
  let right = r.right + pad;
  let bottom = r.bottom + pad;
  const clip = el.closest(".md-map, .md-hand")?.getBoundingClientRect();
  if (clip) {
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  // Keep the ring on screen, the window edge included.
  left = Math.max(left, 2);
  top = Math.max(top, 2);
  right = Math.min(right, window.innerWidth - 2);
  bottom = Math.min(bottom, window.innerHeight - 2);
  if (right - left < 8 || bottom - top < 8) return null;
  return { x: Math.round(left), y: Math.round(top), w: Math.round(right - left), h: Math.round(bottom - top), round };
}

interface Shape {
  w: number;
  h: number;
  spots: Box[];
  /** Parts of the screen left undimmed without a ring: the coach itself, the message bars. */
  clear: Box[];
}

/**
 * Point at every element matching `selector`. Elements matching `clear` stay
 * bright too, without a ring. Renders nothing while no target is on screen.
 */
export function Spotlight({ selector, clear }: { selector: string; clear: string }) {
  const [shape, setShape] = React.useState<Shape | null>(null);

  React.useLayoutEffect(() => {
    let frame = 0;
    let last = "";
    let scrolled = false;
    const measure = () => {
      frame = 0;
      const targets = [...document.querySelectorAll(selector)];
      // A card out of view in a scrolled hand, or a button below the fold of a panel: bring it in once.
      if (!scrolled && targets[0]?.closest(".md-hand, .md-panel")) {
        scrolled = true;
        targets[0].scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      const spots = targets.map((el) => boxOf(el, PAD)).filter((b): b is Box => b !== null);
      const next: Shape = {
        w: window.innerWidth,
        h: window.innerHeight,
        spots,
        clear: [...document.querySelectorAll(clear)].map((el) => boxOf(el, 0)).filter((b): b is Box => b !== null),
      };
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setShape(spots.length ? next : null);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Follow the page: resizes, scrolling panels, panels sliding in, cards dealt,
    // the map dragged or zoomed (a style change on its drawing), parts appearing.
    window.addEventListener("resize", soon);
    document.addEventListener("scroll", soon, true);
    document.addEventListener("transitionend", soon, true);
    document.addEventListener("animationend", soon, true);
    const root = document.querySelector(".md-root") ?? document.body;
    const watch = new MutationObserver(soon);
    watch.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class"] });
    const slow = window.setInterval(soon, 1000);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", soon);
      document.removeEventListener("scroll", soon, true);
      document.removeEventListener("transitionend", soon, true);
      document.removeEventListener("animationend", soon, true);
      watch.disconnect();
      window.clearInterval(slow);
    };
  }, [selector, clear]);

  if (!shape) return null;
  const hole = (b: Box, i: number, ring: boolean) => (
    <rect
      key={i}
      x={b.x}
      y={b.y}
      width={b.w}
      height={b.h}
      rx={b.round ? b.w / 2 : ring ? 8 : 0}
      ry={b.round ? b.h / 2 : ring ? 8 : 0}
      fill="#000"
    />
  );
  return (
    <div className="md-spot" aria-hidden="true">
      <svg width={shape.w} height={shape.h}>
        <defs>
          <mask id="md-spot-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={shape.w} height={shape.h}>
            <rect width={shape.w} height={shape.h} fill="#fff" />
            {shape.spots.map((b, i) => hole(b, i, true))}
            {shape.clear.map((b, i) => hole(b, shape.spots.length + i, false))}
          </mask>
        </defs>
        <rect width={shape.w} height={shape.h} className="md-spot-dim" mask="url(#md-spot-mask)" />
      </svg>
      {shape.spots.map((b, i) => (
        <i
          key={i}
          className={b.round ? "md-spot-ring md-spot-round" : "md-spot-ring"}
          style={
            {
              width: b.w,
              height: b.h,
              transform: `translate(${b.x}px, ${b.y}px)`,
              // The pulse grows by the same 10 px on every side, whatever the size.
              "--gx": ((b.w + 20) / b.w).toFixed(3),
              "--gy": ((b.h + 20) / b.h).toFixed(3),
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
