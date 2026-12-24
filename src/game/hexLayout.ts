import type { HexEdge, Side } from "./engine/data";

/**
 * Where everything on one hex goes, so that nothing hides under anything
 * else. Printed on the tile: the objective's pennant at the top and the
 * cover shield at the bottom. On top of the tile: markers (camp, path marks)
 * and unit tokens. Units form a small block in the middle; each
 * marker takes the free spot nearest its usual corner. When it does not
 * all fit, units (and a little the markers) shrink until it does.
 *
 * Coordinates are relative to the hex centre, in map units (hex radius 40).
 */

export interface HexContent {
  /** Units on the hex, in drawing order. Every token takes the same room: a unit taking cover or routed is greyed out. */
  units: { side: Side }[];
  /** An objective: a pennant with its value hangs at the top of the tile. */
  objective: boolean;
  /** Closed to giants: a round sign hangs where the pennant would (never on an objective). */
  noGiants?: boolean;
  /** Cover bonus of the terrain: a shield printed at the bottom (0 if none). */
  cover: number;
  /** A hill: a second, white shield tucked behind the cover shield (its cover against an attacker on a hill). */
  hill?: boolean;
  /** Camp marks on this hex: a side's camp, or where each company has its own, one per company (and the hero) camped here. */
  camps: number;
  /** Sides with a path mark here. */
  paths: Side[];
  /** Sides whose siege engine's target marker lies here. */
  aims?: Side[];
  /** Edges with a wall along them, just inside the tile: markers keep clear of it. */
  walls?: HexEdge[];
  /** The map is turned half round: the Alliance comes from above, the Shadow from below. */
  turned?: boolean;
}

export interface Spot {
  x: number;
  y: number;
  /** Scale to draw the token or marker at. */
  s: number;
}

export interface HexLayout {
  units: Spot[];
  camps: Spot[];
  paths: Spot[];
  aims: Spot[];
}

type Box = [number, number, number, number];

/** Usable radius: the tile is drawn at 38.8, keep a little inside it. */
const R = 37;
const PAD = 1.6;
/** Centre of the objective pennant (12 wide, 15 high). */
export const PENNANT_Y = -22.5;
/** Centre of the cover shield (12 wide, 13.4 high). */
export const COVER_Y = 28.3;
/** A hill's two shields, overlapping a little: their centres (left and right of the middle), and their scale. */
export const HILL_SHIELDS = { x: 4.3, y: 27.6, s: 0.92 };
const PENNANT_BOX: Box = [-6, PENNANT_Y - 7.5, 6, PENNANT_Y + 7.5];
const COVER_BOX: Box = [-6.6, COVER_Y - 7.3, 6.6, COVER_Y + 7.3];
const HILL_BOX: Box = [
  -HILL_SHIELDS.x - 6.6 * HILL_SHIELDS.s,
  HILL_SHIELDS.y - 7.3 * HILL_SHIELDS.s,
  HILL_SHIELDS.x + 6.6 * HILL_SHIELDS.s,
  HILL_SHIELDS.y + 7.3 * HILL_SHIELDS.s,
];

/** Unit token at scale 1: a 40-wide counter (its card dots, and the band of a routed unit, sit inside the rim). */
const UNIT_BOX: Box = [-20, -20, 20, 20];
const PATH_BOX: Box = [-6.8, -6.8, 6.8, 6.8];
/** A camp mark: a small square, in each of the styles a player can choose. */
const CAMP_BOX: Box = [-7, -7, 7, 7];
/** A target marker, drawn at 0.9 (see MapView). */
const AIM_BOX: Box = [-7.9, -7.9, 7.9, 7.9];

/** Usual corners: camp bottom left, target marker top left; Shadow path top right, Alliance path bottom right. */
const HOME = {
  camp: { x: -24, y: 13 },
  aim: { x: -24, y: -13 },
  path: [
    { x: 24, y: 13 },
    { x: 24, y: -13 },
  ],
};

const inHex = (x: number, y: number) => {
  const ax = Math.abs(x);
  return ax <= (R * Math.sqrt(3)) / 2 && Math.abs(y) <= R - ax / Math.sqrt(3);
};
const boxInHex = (b: Box) => inHex(b[0], b[1]) && inHex(b[2], b[1]) && inHex(b[0], b[3]) && inHex(b[2], b[3]);
const overlaps = (a: Box, b: Box) => a[0] < b[2] + PAD && b[0] < a[2] + PAD && a[1] < b[3] + PAD && b[1] < a[3] + PAD;
const place = (b: Box, x: number, y: number, s: number): Box => [x + b[0] * s, y + b[1] * s, x + b[2] * s, y + b[3] * s];

/** The tile's own prints: objective pennant and cover shield (two on a hill). */
export function printBoxes(objective: boolean, cover: number, hill = false): Box[] {
  const out: Box[] = [];
  if (objective) out.push(PENNANT_BOX);
  if (hill) out.push(HILL_BOX);
  else if (cover > 0) out.push(COVER_BOX);
  return out;
}

/** Where a wall runs along an edge (see MapView's HexWall): small boxes along it, its corner towers included. */
export const WALL_RADIUS = 34.2;
const WALL_EDGES: HexEdge[] = ["e", "se", "sw", "w", "nw", "ne"];
export function wallBoxes(edges: HexEdge[] = []): Box[] {
  const out: Box[] = [];
  for (const e of edges) {
    const k = WALL_EDGES.indexOf(e);
    const corner = (i: number) => {
      const a = ((30 + 60 * i) * Math.PI) / 180;
      return { x: WALL_RADIUS * Math.cos(a), y: WALL_RADIUS * Math.sin(a) };
    };
    const [p, q] = [corner(k - 1), corner(k)];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t;
      out.push([x - 4.6, y - 4.6, x + 4.6, y + 4.6]);
    }
  }
  return out;
}

/** Spots to try for a marker: rings around the centre, every 15 degrees. */
const CANDIDATES: { x: number; y: number }[] = [];
for (const r of [29, 26, 23, 20, 16])
  for (let a = 0; a < 360; a += 15) CANDIDATES.push({ x: r * Math.cos((a * Math.PI) / 180), y: r * Math.sin((a * Math.PI) / 180) });

/** Candidate spots sorted by distance to a marker's usual corner (cached per corner). */
const sorted = new Map<string, { x: number; y: number }[]>();
const nearest = (home: { x: number; y: number }) => {
  const key = `${home.x},${home.y}`;
  let list = sorted.get(key);
  if (!list) {
    list = [...CANDIDATES].sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y));
    sorted.set(key, list);
  }
  return list;
};

/** Split a list into rows of at most 3, as even as possible (7 becomes 3, 2, 2). */
function chunk(idx: number[]): number[][] {
  const n = Math.ceil(idx.length / 3);
  const out: number[][] = [];
  let at = 0;
  for (let r = 0; r < n; r++) {
    const size = Math.ceil((idx.length - at) / (n - r));
    out.push(idx.slice(at, at + size));
    at += size;
  }
  return out;
}

/**
 * Rows of units: one side in a row or a triangle; with both sides, the Shadow
 * above and the Alliance below. There is no limit per hex, so a crowd is
 * split into rows of at most 3.
 */
function rows(units: HexContent["units"], turned = false): number[][] {
  const idx = units.map((_, i) => i);
  const mixed = units.some((u) => u.side !== units[0].side);
  if (mixed) return (turned ? [0, 1] : [1, 0]).flatMap((side) => chunk(idx.filter((i) => units[i].side === side))).filter((r) => r.length);
  if (idx.length === 3) return [[idx[0]], [idx[1], idx[2]]];
  if (idx.length === 4) return [idx.slice(0, 2), idx.slice(2)];
  return chunk(idx);
}

function startScale(units: HexContent["units"]): number {
  const n = units.length;
  if (units.some((u) => u.side !== units[0]?.side)) return 0.46;
  return n === 1 ? 0.84 : n === 2 ? 0.6 : n === 3 ? 0.52 : 0.42;
}

/** Lay the unit rows out as a block centred on (cx, cy) at scale s. */
function unitBlock(content: HexContent, layout: number[][], s: number, cx: number, cy: number) {
  const gap = 2.5;
  const b = UNIT_BOX;
  const rowSize = layout.map((row) => ({
    w: row.length * (b[2] - b[0]) * s + gap * (row.length - 1),
    h: (b[3] - b[1]) * s,
  }));
  const height = rowSize.reduce((sum, r) => sum + r.h, 0) + gap * (layout.length - 1);
  const spots: Spot[] = new Array(content.units.length);
  const boxes: Box[] = [];
  let top = cy - height / 2;
  layout.forEach((row, r) => {
    let left = cx - rowSize[r].w / 2;
    for (const i of row) {
      const x = left - b[0] * s;
      const y = top + (rowSize[r].h - (b[3] - b[1]) * s) / 2 - b[1] * s;
      spots[i] = { x, y, s };
      boxes.push(place(b, x, y, s));
      left += (b[2] - b[0]) * s + gap;
    }
    top += rowSize[r].h + gap;
  });
  return { spots, boxes };
}

export function layoutHex(content: HexContent): HexLayout {
  const prints = printBoxes(content.objective || !!content.noGiants, content.cover, content.hill);
  const markers: { kind: "camp" | "path" | "aim"; side?: Side; box: Box; home: { x: number; y: number } }[] = [];
  for (const side of content.aims ?? []) markers.push({ kind: "aim", side, box: AIM_BOX, home: HOME.aim });
  for (let i = 0; i < content.camps; i++) markers.push({ kind: "camp", box: CAMP_BOX, home: HOME.camp });
  for (const side of content.paths) markers.push({ kind: "path", side, box: PATH_BOX, home: HOME.path[content.turned ? 1 - side : side] });

  const layout = rows(content.units, content.turned);
  const top = content.objective || content.noGiants ? PENNANT_BOX[3] : -R;
  const bottom = content.hill ? HILL_BOX[1] : content.cover > 0 ? COVER_BOX[1] : R;
  const mid = (top + bottom) / 2;
  const offsets: [number, number][] = [];
  for (const dy of [0, -3, 3, -6, 6]) for (const dx of [0, -3, 3, -6, 6, -9, 9]) offsets.push([dx, mid + dy]);

  const s0 = startScale(content.units);
  let fallback: HexLayout | null = null;
  for (let step = 0; step < 26; step++) {
    const s = s0 * Math.pow(0.93, step);
    const m = Math.max(0.72, 1 - 0.03 * step);
    // At this size, of all block positions where everything fits, keep the one
    // that leaves the markers nearest their usual corners.
    let best: { score: number; layout: HexLayout } | null = null;
    for (const [cx, cy] of content.units.length ? offsets : [[0, 0] as [number, number]]) {
      const block = content.units.length ? unitBlock(content, layout, s, cx, cy) : { spots: [], boxes: [] };
      if (!block.boxes.every((b) => boxInHex(b) && prints.every((p) => !overlaps(b, p)))) continue;
      const taken: Box[] = [...prints, ...block.boxes, ...wallBoxes(content.walls)];
      const result: HexLayout = { units: block.spots, camps: [], paths: [], aims: [] };
      let ok = true;
      let score = Math.abs(cx) * 0.3 + Math.abs(cy - mid) * 0.3;
      for (const mk of markers) {
        const dist = (c: { x: number; y: number }) => Math.hypot(c.x - mk.home.x, c.y - mk.home.y);
        const spot = nearest(mk.home).find((c) => {
            const b = place(mk.box, c.x, c.y, m);
            return boxInHex(b) && taken.every((t) => !overlaps(b, t));
          });
        const at: Spot = spot ? { x: spot.x, y: spot.y, s: m } : { ...mk.home, s: m };
        if (!spot) ok = false;
        score += dist(at);
        taken.push(place(mk.box, at.x, at.y, m));
        if (mk.kind === "camp") result.camps.push(at);
        else if (mk.kind === "aim") result.aims.push(at);
        else result.paths[content.paths.indexOf(mk.side!)] = at;
      }
      if (ok && (!best || score < best.score)) best = { score, layout: result };
      fallback ??= result;
    }
    if (best) return best.layout;
  }
  return fallback ?? { units: content.units.map(() => ({ x: 0, y: 0, s: 0.3 })), camps: [], paths: [], aims: [] };
}

/** For tests: every box of a laid-out hex. */
export function layoutBoxes(content: HexContent, l: HexLayout): Box[] {
  const out: Box[] = [];
  content.units.forEach((_, i) => out.push(place(UNIT_BOX, l.units[i].x, l.units[i].y, l.units[i].s)));
  for (const c of l.camps) out.push(place(CAMP_BOX, c.x, c.y, c.s));
  for (const p of l.paths) out.push(place(PATH_BOX, p.x, p.y, p.s));
  for (const a of l.aims) out.push(place(AIM_BOX, a.x, a.y, a.s));
  return out;
}
export const boxesOverlap = overlaps;
