import * as React from "react";
import type { Side, UnitId } from "./engine/data";

/**
 * Units on one hex, large enough to read and to tap: proposals to choose from (the trial version switches between
 * them), and the game as it was ("now"). What is not chosen goes, and so does this switch.
 *   tile   the hex itself comes out of the map, large, with its units on it; the map stays where it is
 *   fan    the counters come out of their hex, at full size, over a map that stays where it is
 *   zoom   the map zooms in on the hex until its counters are large enough
 *   panel  the note on the hex and the open card show the counters large, as buttons
 */
export type CrowdLook = "now" | "tile" | "fan" | "zoom" | "panel";

let look: CrowdLook = "fan";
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

/**
 * The units of one hex at a size to read and to tap: those of a hex you look at, the targets of an attack, or the
 * units that Lead can move.
 */
export interface Crowd {
  look: "tile" | "fan" | "zoom";
  hex: number;
  /** In drawing order; `note` is printed under the counter: the unit's name, or the chance to hit it. */
  units: { side: Side; id: UnitId; name: string; note: string }[];
  kind: "look" | "attack" | "lead";
  /** The target that is chosen, in an attack. */
  chosen: UnitId | null;
  onPick: (side: Side, id: UnitId) => void;
  /** Done with this hex: nothing chosen on it. */
  onClose: () => void;
}
export const crowdKey = (c: Crowd | null | undefined) => (c ? [c.look, c.hex, c.kind, c.chosen, ...c.units.map((u) => `${u.side}${u.id}${u.note}`)].join() : "");
/** Is this unit out of its hex now? */
export const fannedOut = (c: Crowd | null | undefined, u: { side: Side; id: UnitId; hex: number }) => !!c && c.look === "fan" && c.hex === u.hex && c.units.some((v) => v.side === u.side && v.id === u.id);

/** The least a finger needs (CSS px). */
export const TOUCH = 44;
/** How large a counter is drawn when it comes out of its hex. */
export const FICHE = 52;
/** The least room it takes with its name under it: four fit next to each other on 320 px. */
export const CELL = { w: 78, h: FICHE + 24 };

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
  const fits = (top: number) => top >= open.top && top + height <= open.bottom;
  // Where neither fits, as near to the hex as the open part allows.
  const top = fits(above) ? above : fits(below) ? below : Math.max(open.top, Math.min(open.bottom - height, above));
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

/**
 * Rows for these units, at most `most` in a row: one side after the other, the Shadow above (below on a map turned
 * round). Each side has rows of its own, unless `shared`: that takes fewer rows.
 */
export function fanRows(sides: Side[], most: number, turned: boolean, shared = false): { rows: number[]; order: number[] } {
  const rows: number[] = [];
  const order: number[] = [];
  const bySide = ((turned ? [0, 1] : [1, 0]) as Side[]).map((side) => sides.flatMap((s, i) => (s === side ? [i] : [])));
  for (const units of shared ? [bySide.flat()] : bySide) {
    const n = Math.ceil(units.length / most);
    for (let r = 0, at = 0; r < n; r++) {
      const size = Math.ceil((units.length - at) / (n - r));
      rows.push(size);
      order.push(...units.slice(at, at + size));
      at += size;
    }
  }
  return { rows, order };
}

/**
 * A hex drawn large with its units on it: its size (from the middle to a corner, in px) and where the units go, from
 * its middle. The smallest hex that has room for them, their names and what is printed on it; where the open part of
 * the map (`room`) is too small for that (by `tight` px), the outer units stand partly over its edge.
 */
export function onTile(sides: Side[], turned: boolean, room: { w: number; h: number }, print: { pennant: boolean; shield: boolean; marks: boolean }): { r: number; w: number; h: number; tight: number; spots: { x: number; y: number }[] } {
  const S3 = Math.sqrt(3);
  const largest = Math.min(room.h / 2, room.w / S3);
  let best: { score: number; r: number; rows: number[]; order: number[] } | null = null;
  for (const shared of [false, true])
    for (let most = 1; most <= 5; most++) {
      const { rows, order } = fanRows(sides, most, turned, shared);
      // Three rows of one side: the longest in the middle, where the hex is widest.
      if (rows.length === 3 && rows[0] > rows[1] && new Set(sides).size === 1) {
        order.splice(0, rows[0] + rows[1], ...order.slice(rows[0], rows[0] + rows[1]), ...order.slice(0, rows[0]));
        [rows[0], rows[1]] = [rows[1], rows[0]];
      }
      const height = rows.length * CELL.h;
      let r = Math.max(84, print.pennant ? height / 2 + 40 : 0, print.shield ? height / 2 + 28 : 0);
      rows.forEach((n, i) => {
        const top = i * CELL.h - height / 2;
        const counters = ((n - 1) * CELL.w + FICHE) / 2;
        const names = (n * CELL.w) / 2 - 6;
        r = Math.max(r, Math.abs(top) + counters / S3, Math.abs(top + CELL.h - 4) + names / S3, ((names + (print.marks ? 33 : 4)) * 2) / S3);
      });
      const over = Math.max(0, height - room.h) + Math.max(0, Math.max(...rows) * CELL.w - room.w);
      const score = Math.max(0, r - largest) * 3 + r + over * 100 + (shared ? 12 : 0);
      if (!best || score < best.score - 0.01) best = { score, r, rows, order };
    }
  const { rows, order } = best!;
  const spots: { x: number; y: number }[] = [];
  let n = 0;
  rows.forEach((size, i) => {
    for (let j = 0; j < size; j++) spots[order[n++]] = { x: (j - (size - 1) / 2) * CELL.w, y: (i + 0.5 - rows.length / 2) * CELL.h };
  });
  return { r: Math.min(best!.r, largest), tight: Math.max(0, best!.r - largest), w: Math.max(...rows) * CELL.w, h: rows.length * CELL.h, spots };
}
