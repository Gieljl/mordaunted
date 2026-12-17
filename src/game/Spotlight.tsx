// The tutorial spotlight: dims the screen around what the coach points at (a
// card, a button, some hexes) and outlines it with a pulse. A button or card
// gets a rounded box; a hex of the map gets a hex, just inside the tile's own
// edge, like the map's other highlights. It never takes a tap: everything
// under it keeps working. Positions are measured from the page, so it follows
// the map as it is dragged and zoomed and the hand as it scrolls.

import * as React from "react";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Pt = [number, number];

/** A hex of the map, in screen pixels: the tile, the outline just inside it, and the part of the screen the map shows. */
interface Hex {
  tile: Pt[];
  ring: Pt[];
  halo: Pt[];
  /** Size of the outline, for the pulse. */
  w: number;
  h: number;
  clip: Box;
}

/** Room between a button or card and its outline, in CSS px. */
const PAD = 5;
/** A hex gets its outline this far inside its edges, so that the outlines of neighbouring hexes do not touch. */
const HEX_INSET = 3.5;
/** The pale edge outside the outline. */
const HALO = 2.5;

/** Keep a box on screen, the window edge included; null when too little of it is left. */
function onScreen(left: number, top: number, right: number, bottom: number): Box | null {
  left = Math.max(left, 2);
  top = Math.max(top, 2);
  right = Math.min(right, window.innerWidth - 2);
  bottom = Math.min(bottom, window.innerHeight - 2);
  if (right - left < 8 || bottom - top < 8) return null;
  return { x: Math.round(left), y: Math.round(top), w: Math.round(right - left), h: Math.round(bottom - top) };
}

/** The part of a button or card on screen: clipped to the hand or panel it sits in and to the window, padded. */
function boxOf(el: Element, pad: number): Box | null {
  const r = el.getBoundingClientRect();
  let [left, top, right, bottom] = [r.left - pad, r.top - pad, r.right + pad, r.bottom + pad];
  const clip = el.closest(".md-map, .md-hand")?.getBoundingClientRect();
  if (clip) {
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  return onScreen(left, top, right, bottom);
}

/** A hex tile of the map on screen: its corners, read through the map's pan and zoom; null when out of view. */
function hexOf(el: Element): Hex | null {
  const poly = el.querySelector("polygon");
  const ctm = poly?.getScreenCTM?.();
  const map = el.closest(".md-map")?.getBoundingClientRect();
  if (!poly || !ctm || !map) return null;
  const tile: Pt[] = [];
  for (let i = 0; i < poly.points.numberOfItems; i++) {
    const p = poly.points.getItem(i);
    tile.push([ctm.a * p.x + ctm.c * p.y + ctm.e, ctm.b * p.x + ctm.d * p.y + ctm.f]);
  }
  if (tile.length < 3) return null;
  const xs = tile.map((p) => p[0]);
  const ys = tile.map((p) => p[1]);
  const clip = onScreen(Math.max(map.left, Math.min(...xs)), Math.max(map.top, Math.min(...ys)), Math.min(map.right, Math.max(...xs)), Math.min(map.bottom, Math.max(...ys)));
  if (!clip) return null;
  const mapBox = onScreen(map.left, map.top, map.right, map.bottom)!;
  const cx = xs.reduce((a, b) => a + b, 0) / tile.length;
  const cy = ys.reduce((a, b) => a + b, 0) / tile.length;
  const r = Math.hypot(tile[0][0] - cx, tile[0][1] - cy);
  /** The tile's corners pulled towards its centre by `by` px (outwards when negative). */
  const inset = (by: number): Pt[] => tile.map(([x, y]) => [cx + ((x - cx) * (r - by)) / r, cy + ((y - cy) * (r - by)) / r]);
  const ring = inset(HEX_INSET);
  return {
    tile,
    ring,
    halo: inset(HEX_INSET - HALO),
    w: Math.max(...ring.map((p) => p[0])) - Math.min(...ring.map((p) => p[0])),
    h: Math.max(...ring.map((p) => p[1])) - Math.min(...ring.map((p) => p[1])),
    clip: mapBox,
  };
}

interface Shape {
  w: number;
  h: number;
  spots: Box[];
  hexes: Hex[];
  /** Parts of the screen left undimmed without an outline: the coach itself, the message bars. */
  clear: Box[];
}

const points = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
/** The pulse grows by the same 10 px on every side, whatever the size. */
const grow = (w: number, h: number) => ({ "--gx": ((w + 20) / w).toFixed(3), "--gy": ((h + 20) / h).toFixed(3) }) as React.CSSProperties;

/**
 * Point at every element matching `selector`. Elements matching `clear` stay
 * bright too, without an outline. Renders nothing while no target is on screen.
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
      const tiles = targets.filter((el) => el instanceof SVGElement);
      const next: Shape = {
        w: window.innerWidth,
        h: window.innerHeight,
        spots: targets.filter((el) => !(el instanceof SVGElement)).map((el) => boxOf(el, PAD)).filter((b): b is Box => b !== null),
        hexes: tiles.map(hexOf).filter((h): h is Hex => h !== null),
        clear: [...document.querySelectorAll(clear)].map((el) => boxOf(el, 0)).filter((b): b is Box => b !== null),
      };
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setShape(next.spots.length || next.hexes.length ? next : null);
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
  const rect = (b: Box, i: number, ring: boolean) => <rect key={`r${i}`} x={b.x} y={b.y} width={b.w} height={b.h} rx={ring ? 8 : 0} fill="#000" />;
  // Every hex lies on the same map: one clip for them all.
  const clip = shape.hexes[0]?.clip;
  return (
    <div className="md-spot" aria-hidden="true">
      <svg width={shape.w} height={shape.h}>
        <defs>
          {clip && (
            <clipPath id="md-spot-map">
              <rect x={clip.x} y={clip.y} width={clip.w} height={clip.h} />
            </clipPath>
          )}
          <mask id="md-spot-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={shape.w} height={shape.h}>
            <rect width={shape.w} height={shape.h} fill="#fff" />
            {shape.spots.map((b, i) => rect(b, i, true))}
            {shape.clear.map((b, i) => rect(b, shape.spots.length + i, false))}
            <g clipPath="url(#md-spot-map)">
              {shape.hexes.map((hx, i) => (
                <polygon key={i} points={points(hx.tile)} fill="#000" />
              ))}
            </g>
          </mask>
        </defs>
        <rect width={shape.w} height={shape.h} className="md-spot-dim" mask="url(#md-spot-mask)" />
        <g clipPath="url(#md-spot-map)">
          {shape.hexes.map((hx, i) => (
            <g key={i}>
              <polygon points={points(hx.halo)} className="md-spot-halo" />
              <polygon points={points(hx.ring)} className="md-spot-hex" />
              <polygon points={points(hx.ring)} className="md-spot-hex md-spot-pulse" style={grow(hx.w, hx.h)} />
            </g>
          ))}
        </g>
      </svg>
      {shape.spots.map((b, i) => (
        <i key={i} className="md-spot-ring" style={{ width: b.w, height: b.h, transform: `translate(${b.x}px, ${b.y}px)`, ...grow(b.w, b.h) }} />
      ))}
    </div>
  );
}
