import type { Side, UnitId } from "./engine/data";

/**
 * The units of one hex at a size to read and to tap: those of a hex you look at, the targets of an attack, the
 * units that Lead can move, or the giants of which any number go together (Rouse). The hex itself comes large out of the map for it (BigHex.tsx).
 */
export interface Crowd {
  hex: number;
  /** In drawing order; `note` is printed under the counter: the unit's name, or the chance to hit it. */
  units: { side: Side; id: UnitId; name: string; note: string }[];
  kind: "look" | "attack" | "lead" | "group";
  /** The target that is chosen, in an attack, or the giants that go. */
  chosen: UnitId[];
  onPick: (side: Side, id: UnitId) => void;
  /** Done with this hex: nothing chosen on it. */
  onClose: () => void;
}
export const crowdKey = (c: Crowd | null | undefined) => (c ? [c.hex, c.kind, c.chosen, ...c.units.map((u) => `${u.side}${u.id}${u.note}`)].join() : "");
/** How large a counter is drawn there (CSS px). */
export const FICHE = 52;
/** The room it takes with its name under it: four fit next to each other on 320 px. */
export const CELL = { w: 78, h: FICHE + 24 };
/** Where one is chosen: the edge round it, as it stands higher, leaves what is above it to read. */
export const CHOSEN_CELL = { w: 78, h: FICHE + 32 };
/** Whether units are chosen on this hex, and stay on it chosen. */
export const chooses = (c: Crowd) => c.kind === "attack" || c.kind === "group";

/**
 * Rows for these units, at most `most` in a row: one side after the other, the Shadow above (below on a map turned
 * round). Each side has rows of its own, unless `shared`: that takes fewer rows.
 */
export function rowsOf(sides: Side[], most: number, turned: boolean, shared = false): { rows: number[]; order: number[] } {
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
export function onTile(sides: Side[], turned: boolean, room: { w: number; h: number }, print: { pennant: boolean; shield: boolean; marks: boolean }, cell = CELL): { r: number; w: number; h: number; tight: number; spots: { x: number; y: number }[] } {
  const S3 = Math.sqrt(3);
  const largest = Math.min(room.h / 2, room.w / S3);
  let best: { score: number; r: number; rows: number[]; order: number[] } | null = null;
  for (const shared of [false, true])
    for (let most = 1; most <= 5; most++) {
      const { rows, order } = rowsOf(sides, most, turned, shared);
      // Three rows of one side: the longest in the middle, where the hex is widest.
      if (rows.length === 3 && rows[0] > rows[1] && new Set(sides).size === 1) {
        order.splice(0, rows[0] + rows[1], ...order.slice(rows[0], rows[0] + rows[1]), ...order.slice(0, rows[0]));
        [rows[0], rows[1]] = [rows[1], rows[0]];
      }
      const height = rows.length * cell.h;
      // A name in the middle of the last row stands right above the shield; two have it between them.
      const above = rows[rows.length - 1] % 2 ? 40 : 28;
      let r = Math.max(84, print.pennant ? height / 2 + 40 : 0, print.shield ? height / 2 + above : 0);
      rows.forEach((n, i) => {
        const top = i * cell.h - height / 2;
        const counters = ((n - 1) * cell.w + FICHE) / 2;
        const names = (n * cell.w) / 2 - 6;
        r = Math.max(r, Math.abs(top) + counters / S3, Math.abs(top + cell.h - 4) + names / S3, ((names + (print.marks ? 38 : 4)) * 2) / S3);
      });
      const over = Math.max(0, height - room.h) + Math.max(0, Math.max(...rows) * cell.w - room.w);
      const score = Math.max(0, r - largest) * 3 + r + over * 100 + (shared ? 12 : 0);
      if (!best || score < best.score - 0.01) best = { score, r, rows, order };
    }
  const { rows, order } = best!;
  const spots: { x: number; y: number }[] = [];
  let n = 0;
  rows.forEach((size, i) => {
    for (let j = 0; j < size; j++) spots[order[n++]] = { x: (j - (size - 1) / 2) * cell.w, y: (i + 0.5 - rows.length / 2) * cell.h };
  });
  return { r: Math.min(best!.r, largest), tight: Math.max(0, best!.r - largest), w: Math.max(...rows) * cell.w, h: rows.length * cell.h, spots };
}

/** The names are bent along a circle of this radius (px). */
export const NAME_ARC = 62;
/**
 * Does a unit's name, bent along the foot of its counter, run over the edge of its hex? `r`: from the middle of the hex
 * to a corner; `at`: the middle of the unit's cell, from the middle of the hex; `by`: how large the unit is drawn.
 */
export function overEdge(r: number, at: { x: number; y: number }, name: string, by = 1): boolean {
  const half = Math.min(CELL.w, name.length * 7) / 2;
  const foot = CELL.h / 2 - 4;
  // The foot of the name in its middle and, higher, at both ends; and what is left of the hex at that height, inside its rim.
  return [0, -half, half].some((dx) => {
    const x = Math.abs(at.x + dx * by);
    const y = Math.abs(at.y + (foot - (dx * dx) / (2 * NAME_ARC)) * by);
    return x > (r * Math.sqrt(3)) / 2 - 3 || y + x / Math.sqrt(3) > r - 3;
  });
}
