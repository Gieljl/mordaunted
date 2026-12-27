import * as React from "react";
import type { Side, UnitId } from "./engine/data";

/**
 * Units on one hex, large enough to read and to tap: three proposals to choose from (the trial version switches
 * between them), and the game as it was ("now"). What is not chosen goes, and so does this switch.
 *   fan    the counters come out of their hex, at full size, over a map that stays where it is
 *   zoom   the map zooms in on the hex until its counters are large enough
 *   panel  the note on the hex and the open card show the counters large, as buttons
 */
export type CrowdLook = "now" | "fan" | "zoom" | "panel";

let look: CrowdLook = "now";
const listeners = new Set<() => void>();
export function setCrowdLook(next: CrowdLook) {
  look = next;
  for (const l of listeners) l();
}
export const useCrowdLook = () =>
  React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => look,
    () => look,
  );

/** The units of one hex to look at or to choose from, on the map itself. */
export interface Crowd {
  look: "fan" | "zoom";
  hex: number;
  /** In drawing order; `note` is said with a unit: its name, or the chance to hit it. */
  units: { side: Side; id: UnitId; name: string; note: string }[];
  /** The one that is chosen, if there is one to choose. */
  chosen: UnitId | null;
  /** What the choice is for: it colours the ring of the chosen one. */
  kind: "look" | "attack" | "lead";
  onPick: (side: Side, id: UnitId) => void;
}
export const crowdKey = (c: Crowd | null | undefined) => (c ? [c.look, c.hex, c.kind, c.chosen, ...c.units.map((u) => `${u.side}${u.id}${u.note}`)].join() : "");

/** The least a finger needs, and how large a counter is drawn when it comes out of its hex (CSS px). */
export const TOUCH = 44;
export const FICHE = 52;

/**
 * Where the counters of a hex go when they fan out: rows of at most `most`, each a shallow arc, above the hex (or
 * below it where there is more room), inside the open part of the map. In px, from the middle of the hex.
 */
export function fanSpots(rows: number[], cell: { w: number; h: number }, at: { x: number; y: number }, hexR: number, open: { left: number; right: number; top: number; bottom: number }): { x: number; y: number }[] {
  const ARC = 9;
  const heights = rows.map((n) => cell.h + (n > 2 ? ARC : 0));
  const height = heights.reduce((a, b) => a + b, 0);
  const width = Math.max(...rows) * cell.w;
  const reach = hexR * 0.62;
  const above = at.y - reach - height;
  const below = at.y + reach;
  const top = above >= open.top ? above : below + height <= open.bottom ? below : Math.max(open.top, Math.min(open.bottom - height, above + height / 2 > (open.top + open.bottom - height) / 2 ? below : above));
  const mid = open.right - open.left < width ? (open.left + open.right) / 2 : Math.min(open.right - width / 2, Math.max(open.left + width / 2, at.x));
  const out: { x: number; y: number }[] = [];
  let y = top;
  rows.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const off = i - (n - 1) / 2;
      const drop = n > 2 ? ARC * (off / ((n - 1) / 2)) ** 2 : 0;
      out.push({ x: mid + off * cell.w - at.x, y: y + drop + cell.h / 2 - at.y });
    }
    y += heights[r];
  });
  return out;
}

/** Rows for these units: one side after the other, the Shadow above (below on a map turned round), at most `most` in a row. */
export function fanRows(sides: Side[], most: number, turned: boolean): { rows: number[]; order: number[] } {
  const rows: number[] = [];
  const order: number[] = [];
  for (const side of (turned ? [0, 1] : [1, 0]) as Side[]) {
    const idx = sides.flatMap((s, i) => (s === side ? [i] : []));
    const n = Math.ceil(idx.length / most);
    for (let r = 0, at = 0; r < n; r++) {
      const size = Math.ceil((idx.length - at) / (n - r));
      rows.push(size);
      order.push(...idx.slice(at, at + size));
      at += size;
    }
  }
  return { rows, order };
}
