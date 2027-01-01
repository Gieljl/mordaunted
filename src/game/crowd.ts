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
/** The room it takes with its name under it, if that is not a long one: four fit next to each other on 320 px. */
export const CELL = { w: 78, h: FICHE + 24 };
/** Where one is chosen: the edge round it, as it stands higher, leaves what is above it to read. */
export const CHOSEN_CELL = { w: 78, h: FICHE + 32 };
/** The widths of the letters of the large hex (px, Almendra 700 in 14 px), a little more than they are; any other is 7.8. */
const LETTERS: [string, number][] = [["mwMW", 12.2], ["ADHKOR", 9.2], ["crsCS", 6.2], ["ft", 5.2], ["il", 4.6], [" ", 2.6]];
/** How wide a unit's name is there (px), never less than it is drawn. */
export const nameWidth = (name: string) => [...name].reduce((w, c) => w + (LETTERS.find(([of]) => of.includes(c))?.[1] ?? 7.8), 0);
/** What stays free at least between two names beside each other, so that they do not read as one. */
const APART = 8;
/** The width of a cell in which these names have that; `fits`: the usual one is enough. */
export function widthFor(names: string[]): { w: number; fits: boolean } {
  const w = Math.max(CELL.w, ...names.map((n) => nameWidth(n) + APART));
  return { w, fits: w === CELL.w };
}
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

/** The rows of units as they stand on the map, from the top, each from the left: `spots` is where the map has them. */
export function rowsAsOnMap(spots: { x: number; y: number }[]): number[][] {
  const rows: number[][] = [];
  for (const i of spots.map((_, i) => i).sort((a, b) => spots[a].y - spots[b].y || spots[a].x - spots[b].x)) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(spots[last[0]].y - spots[i].y) < 1) last.push(i);
    else rows.push([i]);
  }
  return rows;
}

type Box = [number, number, number, number];
const S3 = Math.sqrt(3);
/** From the middle of a hex on the map to the corner of what lies on it, in the map's units (hexLayout.ts). */
const ON_MAP = 37;
/** From the corner of the large hex to the inside of its rim (px): the tile is a little smaller, and its edge is drawn inside it. */
const RIM = (r: number) => r * 0.97 - 5;
/** The prints of the large hex, from its middle (px): the pennant hangs 24 under its top corner, the shield stands 22 over its lowest. */
const PENNANT: Box = [-13, -15, 13, 16];
const SHIELD: Box = [-14, -15, 14, 15];
const HILL: Box = [-21, -15, 21, 15];
/** From the middle of a hex on the map to its corner, in the map's units. */
const HEX = 40;
/** The same prints as the map has them, from the middle of the hex in the map's units (hexLayout.ts), with a little room round them. */
const MAP_PENNANT: Box = [-6.5, -30.5, 6.5, -14.5];
const MAP_SHIELD: Box = [-7, 20.5, 7, 36];
const MAP_HILL: Box = [-10.8, 20.5, 10.8, 35];
/**
 * A hex may grow to this (px) to have its prints as on the map, or by a little (`MORE`) where it is larger already: a
 * pennant as on the map hangs clear over one row of units from 108 on. More would cost the map round it.
 */
const WHOLE = 110;
const MORE = 1.08;
/** How far a mark may lie from its place on the map, in parts of the hex. */
const NEAR = 0.36;
const overlap = (a: Box, b: Box, pad: number) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;
const within = (b: Box, r: number) => [b[0], b[2]].every((x) => [b[1], b[3]].every((y) => Math.abs(x) <= (r * S3) / 2 && Math.abs(y) <= r - Math.abs(x) / S3));

/** What the large hex keeps of how its hex lies on the map. */
export interface AsOnMap {
  /** Its units in their rows there (rowsAsOnMap). */
  rows: number[][];
  /** Its marks: where each lies on the map, from the middle of the hex in the map's units, and half its size on the large hex (px). */
  marks: { x: number; y: number; half: number }[];
  /** Half the width of what is printed under each unit (px); 0: nothing. */
  labels: number[];
  hill: boolean;
}

/** What the units take of the large hex: their counters, and what is printed under them. */
function unitsOn(spots: { x: number; y: number }[], cell: { w: number; h: number }, map: AsOnMap): { counters: Box[]; labels: Box[] } {
  const counters = spots.map(({ x, y }): Box => [x - FICHE / 2 - 1, y - cell.h / 2 + 2, x + FICHE / 2 + 1, y - cell.h / 2 + FICHE + 6]);
  const labels = spots.flatMap(({ x, y }, i): Box[] => (map.labels[i] ? [[x - map.labels[i], y + cell.h / 2 - 20, x + map.labels[i], y + cell.h / 2 - 3]] : []));
  return { counters, labels };
}

/**
 * What the prints of a large hex take of it: small, in its top and its lowest corner, or (`whole`) as the map has them,
 * as large as there and in their places.
 */
function printsOn(r: number, print: { pennant: boolean; shield: boolean }, hill: boolean, whole: boolean): Box[] {
  const move = (b: Box, x: number, y: number): Box => [b[0] + x, b[1] + y, b[2] + x, b[3] + y];
  const grown = (b: Box): Box => b.map((v) => (v * r) / HEX) as Box;
  if (whole) return [...(print.pennant ? [grown(MAP_PENNANT)] : []), ...(print.shield ? [grown(hill ? MAP_HILL : MAP_SHIELD)] : [])];
  return [...(print.pennant ? [move(PENNANT, 0, 24 - r)] : []), ...(print.shield ? [move(hill ? HILL : SHIELD, 0, r - 22)] : [])];
}

/**
 * Where the marks of a hex go on the large one: each as near as it can be to its place on the map, clear of the units,
 * what is printed under them, the prints of the tile and each other. null: this hex has no room for that. `loose`: then
 * anywhere on the hex (1), over a name (2), or over anything but another mark (3).
 */
function marksOn(r: number, spots: { x: number; y: number }[], cell: { w: number; h: number }, prints: Box[], map: AsOnMap, loose = 0): { x: number; y: number }[] | null {
  const rim = RIM(r);
  const { counters, labels } = unitsOn(spots, cell, map);
  const taken = loose > 2 ? [] : [...prints, ...counters, ...(loose > 1 ? [] : labels)];
  const grid: { x: number; y: number }[] = [];
  for (let y = -rim; y <= rim; y += 4) for (let x = -rim; x <= rim; x += 4) grid.push({ x, y });
  const out: { x: number; y: number }[] = [];
  for (const mark of map.marks) {
    const home = { x: (mark.x * rim) / ON_MAP, y: (mark.y * rim) / ON_MAP };
    const box = (at: { x: number; y: number }): Box => [at.x - mark.half, at.y - mark.half, at.x + mark.half, at.y + mark.half];
    let best: { x: number; y: number } | null = null;
    let least = Infinity;
    for (const at of grid) {
      const far = Math.hypot(at.x - home.x, at.y - home.y);
      if (far >= least) continue;
      const b = box(at);
      if (!within(b, rim) || taken.some((t) => overlap(b, t, 3))) continue;
      [best, least] = [at, far];
    }
    // Too far from where it lies on the map: a larger hex has a place nearer.
    if (!best || (!loose && least > NEAR * rim)) return null;
    out.push(best);
    taken.push(box(best));
  }
  return out;
}

/**
 * A hex drawn large with its units on it: its size (from the middle to a corner, in px) and where the units go, from
 * its middle. The smallest hex that has room for them, their names and what is printed on it; where the open part of
 * the map (`room`) is too small for that (by `tight` px), the outer units stand partly over its edge.
 *
 * It is the hex of the map, larger (`map`): its units stand in the rows they have there, and each mark lies where it
 * lies there (`marks`). Only a map without room for those rows has others; `crowded`: nor has it room for the marks.
 *
 * Its pennant and its shield are small, in its corners. Where the map itself came near (`print.asOnMap`) they are as
 * the map has them, as large as those of the hexes round it (`whole`): on a hex whose units leave them that room.
 */
export function onTile(
  sides: Side[],
  turned: boolean,
  room: { w: number; h: number },
  print: { pennant: boolean; shield: boolean; asOnMap?: boolean },
  cell = CELL,
  map?: AsOnMap,
): { r: number; w: number; h: number; tight: number; spots: { x: number; y: number }[]; marks: { x: number; y: number }[]; crowded: boolean; whole: boolean } {
  const largest = Math.min(room.h / 2, room.w / S3);
  type Rows = { score: number; r: number; over: number; rows: number[]; order: number[] };
  const sized = (rows: number[], order: number[], extra = 0): Rows => {
    const height = rows.length * cell.h;
    // A name in the middle of the last row stands right above the shield; two have it between them.
    const above = rows[rows.length - 1] % 2 ? 40 : 28;
    let r = Math.max(84, print.pennant ? height / 2 + 40 : 0, print.shield ? height / 2 + above : 0);
    rows.forEach((n, i) => {
      const top = i * cell.h - height / 2;
      const counters = ((n - 1) * cell.w + FICHE) / 2;
      const names = (n * cell.w) / 2 - 6;
      // The foot of the names lies inside the rim of the tile, which is a little smaller than the hex.
      r = Math.max(r, Math.abs(top) + counters / S3, (Math.abs(top + cell.h - 4) + names / S3 + 3) / 0.97, ((names + 6) * 2) / S3 / 0.97);
    });
    const over = Math.max(0, height - room.h) + Math.max(0, Math.max(...rows) * cell.w - room.w);
    return { score: Math.max(0, r - largest) * 3 + r + over * 100 + extra, r, over, rows, order };
  };
  // As on the map, where this map has room for that.
  const own = map && sized(map.rows.map((row) => row.length), map.rows.flat());
  let best = own && own.r <= largest && !own.over ? own : null;
  if (!best) {
    best = own ?? null;
    for (const shared of [false, true])
      for (let most = 1; most <= 5; most++) {
        const { rows, order } = rowsOf(sides, most, turned, shared);
        // Three rows of one side: the longest in the middle, where the hex is widest.
        if (rows.length === 3 && rows[0] > rows[1] && new Set(sides).size === 1) {
          order.splice(0, rows[0] + rows[1], ...order.slice(rows[0], rows[0] + rows[1]), ...order.slice(0, rows[0]));
          [rows[0], rows[1]] = [rows[1], rows[0]];
        }
        const tried = sized(rows, order, shared ? 12 : 0);
        if (!best || tried.score < best.score - 0.01) best = tried;
      }
  }
  const { rows, order } = best!;
  const spots: { x: number; y: number }[] = [];
  let n = 0;
  rows.forEach((size, i) => {
    for (let j = 0; j < size; j++) spots[order[n++]] = { x: (j - (size - 1) / 2) * cell.w, y: (i + 0.5 - rows.length / 2) * cell.h };
  });
  const least = Math.min(best!.r, largest);
  const hill = !!map?.hill;
  /** The marks from this size on: the hex grows until each has a place clear of the rest, as far as the map has room. */
  const marked = (from: number, whole: boolean) => {
    if (!map?.marks.length) return { r: from, marks: [] as { x: number; y: number }[] };
    let r = from;
    let marks = marksOn(r, spots, cell, printsOn(r, print, hill, whole), map);
    while (!marks && r + 3 <= largest) marks = marksOn((r += 3), spots, cell, printsOn(r, print, hill, whole), map);
    return marks && { r, marks };
  };
  const small = marked(least, false);
  // The prints as on the map: on a hex that need not grow for them past what it takes anyway, or a little.
  const most = Math.min(largest, Math.max((small?.r ?? least) * MORE, WHOLE));
  if (print.asOnMap && map && (print.pennant || print.shield)) {
    const { counters, labels } = unitsOn(spots, cell, map);
    const clear = (r: number) => printsOn(r, print, hill, true).every((p) => [...counters, ...labels].every((u) => !overlap(p, u, 3)));
    let r = least;
    while (!clear(r) && r + 2 <= most) r += 2;
    const whole = clear(r) ? marked(r, true) : null;
    if (whole && whole.r <= most) return { ...whole, tight: Math.max(0, best!.r - largest), w: Math.max(...rows) * cell.w, h: rows.length * cell.h, spots, crowded: false, whole: true };
  }
  /** No room for a mark near its own place: it lies where it can (`marksOn`, loose). */
  const crowded = !small;
  let marks = small?.marks ?? null;
  const r = small?.r ?? Math.max(least, Math.floor((largest - least) / 3) * 3 + least);
  for (let loose = 1; map && !marks && loose <= 3; loose++) marks = marksOn(r, spots, cell, printsOn(r, print, hill, false), map, loose);
  marks ??= (map?.marks ?? []).map(() => ({ x: 0, y: 0 }));
  return { r, tight: Math.max(0, best!.r - largest), w: Math.max(...rows) * cell.w, h: rows.length * cell.h, spots, marks, crowded, whole: false };
}

/**
 * Does a unit's name, under its counter, run over the edge of its hex? `r`: from the middle of the hex to a corner; `at`:
 * the middle of the unit's cell, from the middle of the hex; `by`: how large the unit is drawn.
 */
export function overEdge(r: number, at: { x: number; y: number }, name: string, by = 1): boolean {
  const half = nameWidth(name) / 2;
  const x = Math.abs(at.x) + half * by;
  const y = Math.abs(at.y + (CELL.h / 2 - 4) * by);
  return x > (r * Math.sqrt(3)) / 2 - 3 || y + x / Math.sqrt(3) > r - 3;
}
