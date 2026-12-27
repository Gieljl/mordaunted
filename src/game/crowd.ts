import type { Side, UnitId } from "./engine/data";

/**
 * The units of one hex, fanned out beside it on the map at a size to read and to tap: those of a hex you look at, the
 * targets of an attack, or the units that Lead can move. The map itself stays where it is.
 */
export interface Crowd {
  hex: number;
  /** In drawing order; `note` is printed under the counter: the unit's name, or the chance to hit it. */
  units: { side: Side; id: UnitId; name: string; note: string }[];
  kind: "look" | "attack" | "lead";
  /** The target that is chosen, in an attack. */
  chosen: UnitId | null;
  onPick: (side: Side, id: UnitId) => void;
}
export const crowdKey = (c: Crowd | null | undefined) => (c ? [c.hex, c.kind, c.chosen, ...c.units.map((u) => `${u.side}${u.id}${u.note}`)].join() : "");
/** Is this unit out of its hex now? */
export const fannedOut = (c: Crowd | null | undefined, u: { side: Side; id: UnitId; hex: number }) => !!c && c.hex === u.hex && c.units.some((v) => v.side === u.side && v.id === u.id);

/** How large a counter is drawn when it comes out of its hex (CSS px): a finger needs 44. */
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
