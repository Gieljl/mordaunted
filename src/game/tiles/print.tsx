// Proposal 1 for the tiles, "Woodcut": the land as it is printed on an old map, in the hand of the game's signs.
// The ground is a map (plots, roads and streams seen from above); what stands on it is drawn upright, without an
// outline, lit from the left: a light side and a shaded right half. The drawing fills the tile to its edge, so that
// the land still shows around a counter, and no two tiles of a kind are the same.
import { dice } from "./look";
import { type Paint, type Pt, RING, RING_BACK, RING_FRONT, between, circle, ellipse, furrows, inHex, inside, onShield, place, poly, ringWall, scatter } from "./shapes";

/** The inks. The grounds themselves are in tokens.css (--land-*, under [data-tiles="print"]). */
export const PRINT = {
  grass: "#a9b871",
  dash: "#94a760",
  tuft: "#6c8744",
  /** What a tree or a house throws on the grass. */
  cast: "#889a55",
  tree: ["#6a8e48", "#3f6032"],
  pine: ["#527c45", "#2d4d2c"],
  trunk: "#4b3a25",
  fruit: "#e6b04a",
  wall: ["#f1e6c6", "#bfae84"],
  door: "#4f3f2b",
  /** Roofs: thatch, tiles and slate, each lit and shaded. */
  roofs: [
    ["#cba259", "#92703a"],
    ["#bf6c4e", "#884634"],
    ["#7f999d", "#506a70"],
  ],
  ploughed: ["#c6a568", "#9a7a44"],
  grain: ["#dcc263", "#b2933b"],
  meadow: ["#b9c680", "#9fb169"],
  /** A hill: its flank, the light on its crest and its shaded side. */
  hill: ["#c6aa72", "#8a6a41", "#dfc995"],
  hillTuft: "#7c8244",
  /** In a dense forest: darker, and nearer to each other. */
  deep: { tree: ["#5f8546", "#38582f"], pine: ["#4b7442", "#2a482a"], cast: "#6b8749" },
  stone: ["#e0d9c1", "#8a826b", "#5e5848"],
  slab: "#cbc6ad",
  sand: "#d6c994",
  wood: ["#a57c4e", "#6b4c2e"],
} as const;

const TUFT = "M-0.9 0 L-3.4 -3.8 L0 0Z M-0.7 0 L0 -5.2 L0.7 0Z M0.9 0 L3.4 -3.8 L0 0Z";
const CROWN = "M-6.6 -6 C-8.6 -9.4 -5.8 -13 -2.6 -12.6 C-1.6 -15.8 3.6 -15.8 4.6 -12.2 C8.2 -12.2 9.2 -7.6 6.6 -5.6 C6 -3 2.6 -2.4 0 -3.4 C-2.6 -2.2 -6.2 -3 -6.6 -6Z";
const CROWN_SHADE = "M0.6 -14.8 C2.6 -15.2 4.1 -14 4.6 -12.2 C8.2 -12.2 9.2 -7.6 6.6 -5.6 C6 -3 2.6 -2.4 0.6 -3.3 C2.2 -5.4 -0.4 -7.4 1.6 -9.4 C0 -11.4 1.8 -13 0.6 -14.8Z";
const TRUNK = "M-1.1 0.4 L-0.8 -4 L0.8 -4 L1.1 0.4Z";
const PINE = "M0 -17.5 L5 -10 L2.6 -10 L7 -3.6 L-7 -3.6 L-2.6 -10 L-5 -10Z";
const PINE_SHADE = "M0 -17.5 L5 -10 L2.6 -10 L7 -3.6 L0.9 -3.6 L2 -6.6 L0.3 -10 L1.5 -13Z";
const PINE_TRUNK = "M-0.9 0.4 L-0.9 -3.8 L0.9 -3.8 L0.9 0.4Z";

/** Grass: short strokes and a few tufts, spread evenly. `keep` says where; `inks`: the tufts and the strokes, on other ground than grass. */
function grass(rnd: () => number, out: Paint[], tufts: number, dashes: number, keep?: (x: number, y: number) => boolean, inks: readonly [string, string] = [PRINT.tuft, PRINT.dash]) {
  const ok = (x: number, y: number) => inHex(x, y, 4) && !onShield(x, y, 3) && (!keep || keep(x, y));
  const at = scatter(rnd, tufts, 12, ok);
  const low = scatter(rnd, dashes, 8, (x, y) => ok(x, y) && at.every(([px, py]) => Math.hypot(px - x, py - y) > 6));
  if (low.length) out.push({ stroke: inks[1], w: 0.9, d: low.map(([x, y]) => `M${(x - 1.8).toFixed(1)} ${y.toFixed(1)}h3.6`).join("") });
  if (at.length) out.push({ fill: inks[0], d: at.map(([x, y]) => place(TUFT, x, y, 0.85 + rnd() * 0.3)).join("") });
}

interface Tree {
  x: number;
  y: number;
  s: number;
  pine: boolean;
  /** Trees of one row are printed together, a row at a time from the back to the front. */
  row: number;
}

/** Trees, from the back to the front: what they throw on the ground, their trunks, then each row's lit sides and its shaded ones. */
function trees(out: Paint[], list: Tree[], inks: { tree: readonly [string, string]; pine: readonly [string, string]; cast: string } = PRINT) {
  if (!list.length) return;
  out.push({ fill: inks.cast, d: list.map((t) => ellipse(t.x + 2.6 * t.s, t.y + 0.3 * t.s, 5.8 * t.s, 1.7 * t.s)).join("") });
  out.push({ fill: PRINT.trunk, d: list.map((t) => place(t.pine ? PINE_TRUNK : TRUNK, t.x, t.y, t.s)).join("") });
  const rows = [...new Set(list.map((t) => t.row))].sort((a, b) => a - b);
  for (const row of rows) {
    const here = list.filter((t) => t.row === row);
    for (const shade of [0, 1] as const)
      for (const pine of [true, false]) {
        const d = here.filter((t) => t.pine === pine).map((t) => place(pine ? (shade ? PINE_SHADE : PINE) : shade ? CROWN_SHADE : CROWN, t.x, t.y, t.s)).join("");
        if (d) out.push({ fill: (pine ? inks.pine : inks.tree)[shade], d });
      }
  }
}

/** Single trees, each a row of its own, the farthest first. */
const apart = (list: Omit<Tree, "row">[]): Tree[] => [...list].sort((a, b) => a.y - b.y).map((t, row) => ({ ...t, row }));

const GABLE = "M-4.2 0 L-4.2 -5.6 L0 -9.8 L4.2 -5.6 L4.2 0Z";
const SIDE = "M4.2 0 L4.2 -5.6 L10.6 -5.6 L10.6 0Z";
const SIDE_ROOF = "M0 -9.9 L6.4 -9.9 L11.3 -5 L4.9 -5Z";
const GABLE_EDGE = "M-5.7 -5.1 L0 -11 L5.7 -5.1 L4.7 -4.1 L0 -9 L-4.7 -4.1Z";
const DOOR = "M-1.1 0 L-1.1 -2.9 L1.1 -2.9 L1.1 0Z M6.8 -1.9 L6.8 -4 L8 -4 L8 -1.9Z";
const LONG = "M-7.5 0 L-7.5 -4.6 L7.5 -4.6 L7.5 0Z";
const LONG_ROOF = "M-8.8 -4.3 L-6 -9.8 L6 -9.8 L8.8 -4.3Z";
const LONG_ROOF_SHADE = "M3.2 -9.8 L6 -9.8 L8.8 -4.3 L5.8 -4.3Z";
const LONG_DOOR = "M-1.1 0 L-1.1 -2.9 L1.1 -2.9 L1.1 0Z M-5.4 -1.7 L-5.4 -3.3 L-4 -3.3 L-4 -1.7Z M4 -1.7 L4 -3.3 L5.4 -3.3 L5.4 -1.7Z";

/** A house, its gable to the front and its side in the shade; `long`: seen from its long side. The foot of its front wall is at x, y. */
function house(out: Paint[], x: number, y: number, s: number, roof: number, long = false, cast: string = PRINT.cast) {
  const [lit, dark] = PRINT.roofs[roof];
  if (long) {
    out.push({ fill: cast, d: ellipse(x + 1.5 * s, y + 0.4 * s, 9.4 * s, 1.6 * s) });
    out.push({ fill: PRINT.wall[0], d: place(LONG, x, y, s) });
    out.push({ fill: lit, d: place(LONG_ROOF, x, y, s) });
    out.push({ fill: dark, d: place(LONG_ROOF_SHADE, x, y, s) });
    out.push({ fill: PRINT.door, d: place(LONG_DOOR, x, y, s) });
    return;
  }
  out.push({ fill: cast, d: ellipse(x + 4 * s, y + 0.4 * s, 9 * s, 1.7 * s) });
  out.push({ fill: PRINT.wall[1], d: place(SIDE, x, y, s) });
  out.push({ fill: dark, d: place(SIDE_ROOF, x, y, s) });
  out.push({ fill: PRINT.wall[0], d: place(GABLE, x, y, s) });
  out.push({ fill: lit, d: place(GABLE_EDGE, x, y, s) });
  out.push({ fill: PRINT.door, d: place(DOOR, x, y, s) });
}

const STACK = "M-3.4 0 C-3.6 -3.4 -2 -5.6 0 -5.6 C2 -5.6 3.6 -3.4 3.4 0Z";
const STACK_SHADE = "M0 -5.6 C2 -5.6 3.6 -3.4 3.4 0 L1 0 C1.6 -2 1.2 -4 0 -5.6Z";
/** A haystack. */
function stack(out: Paint[], x: number, y: number, s = 1) {
  out.push({ fill: PRINT.roofs[0][0], d: place(STACK, x, y, s) });
  out.push({ fill: PRINT.roofs[0][1], d: place(STACK_SHADE, x, y, s) });
}

/** A plot of land seen from above, with its furrows along its first side. */
function plot(out: Paint[], land: Pt[], [ground, line]: readonly [string, string], gap = 3.3, turn = 0) {
  const angle = (Math.atan2(land[1][1] - land[0][1], land[1][0] - land[0][0]) * 180) / Math.PI + turn;
  out.push({ fill: ground, d: poly(land) });
  out.push({ stroke: line, w: 0.75, cap: "butt", d: furrows(land, angle, gap) });
}

/** A hedgerow from a to b: a row of small bushes, and what it throws on the ground. */
function hedge(out: Paint[], a: Pt, b: Pt, cast: string = PRINT.cast) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.7));
  const at = Array.from({ length: n + 1 }, (_, i) => between(a, b, i / n));
  out.push({ stroke: cast, w: 3.4, d: `M${(a[0] + 1.6).toFixed(1)} ${(a[1] + 1.5).toFixed(1)}L${(b[0] + 1.6).toFixed(1)} ${(b[1] + 1.5).toFixed(1)}` });
  out.push({ fill: PRINT.tree[0], d: at.map(([x, y]) => place(CROWN, x, y + 3.2, 0.36)).join("") });
  out.push({ fill: PRINT.tree[1], d: at.map(([x, y]) => place(CROWN_SHADE, x, y + 3.2, 0.36)).join("") });
}

const MOUND = "M-17 0 C-13 -9 -7 -14 0 -14 C7 -14 13 -9 17 0Z";
const MOUND_SHADE = "M0 -14 C7 -14 13 -9 17 0 L8.6 0 C9.4 -4.4 6 -9.6 0 -14Z";

const MOUND_LIGHT = "M-15.4 -2.4 C-12 -9.4 -6.6 -13.5 0.4 -14";
/** Hills, from the back to the front: each a mound with light on its crest and a shaded right flank. */
function mounds(out: Paint[], list: [x: number, y: number, s: number][]) {
  for (const [x, y, s] of [...list].sort((a, b) => a[1] - b[1])) {
    out.push({ fill: PRINT.hill[0], d: place(MOUND, x, y, s) });
    out.push({ stroke: PRINT.hill[2], w: 1.3 * s, d: place(MOUND_LIGHT, x, y, s) });
    out.push({ fill: PRINT.hill[1], d: place(MOUND_SHADE, x, y, s) });
  }
}

const WALL = "M-8 0L-8 -13L-5 -16L-5 -20L0 -20L0 -14L3.5 -14L3.5 -9L8 -9L8 0Z";
const WALL_SHADE = "M5.8 0L5.8 -9L8 -9L8 0ZM-2 -14L-2 -20L0 -20L0 -14ZM1.6 -9L1.6 -14L3.5 -14L3.5 -9Z";
const WALL_LINES = "M-8 -8L5.8 -8M-8 -3.6L5.8 -3.6M-4 -8L-4 -3.6M1 -8L1 -3.6M-1.6 -3.6L-1.6 0M-1.6 -13L-1.6 -8";
const ARCH = "M-8.5 0L-8.5 -20C-8.5 -30 8.5 -30 8.5 -20L8.5 -12L6.5 -10L6.5 0L2.1 0L2.1 -19.4C2.1 -24 -2.1 -24 -2.1 -19.4L-2.1 0Z";
const ARCH_SHADE = "M4.5 0L4.5 -25.4C6.9 -24.6 8.5 -22.6 8.5 -20L8.5 -12L6.5 -10L6.5 0ZM-4.1 0L-4.1 -19.4L-2.1 -19.4L-2.1 0Z";
const FALLEN = "M-8 0.1L7 -3.5L7.8 -0.1L-7.2 3.5Z";
const FALLEN_SHADE = "M-7.6 1.9L7.4 -1.7L7.8 -0.1L-7.2 3.5Z";
const STUMP = "M-2.3 0L-2.3 -7L-0.7 -8.4L0.7 -7L2.3 -8L2.3 0Z";
const STUMP_SHADE = "M0.5 0L0.5 -7.2L2.3 -8L2.3 0Z";

const HILL_GRASS = [PRINT.hillTuft, "#a98c58"] as const;

/** The bald hilltop under the hilltop ruins and the hill fort: the tile is its top, and its flanks run off the tile. */
function dome(out: Paint[]) {
  out.push({ fill: PRINT.hill[0], d: "M-44 44C-38 2 -18 -17 0 -17C18 -17 38 2 44 44Z" });
  out.push({ stroke: PRINT.hill[2], w: 1.5, d: "M-36 14C-29 -6 -15 -16.6 0.5 -17" });
  out.push({ fill: PRINT.hill[1], d: "M0 -17C18 -17 38 2 44 44L31 44C30 14 17 -9 0 -17Z" });
}

/**
 * What is printed on a tile of this terrain: `land`, which lies flat (under the roads), and `out`, which stands on it.
 * `free` says where nothing may stand: on a road.
 */
function art(terrain: string, rnd: () => number, free: (x: number, y: number) => boolean): { land: Paint[]; out: Paint[] } {
  const out: Paint[] = [];
  const land: Paint[] = [];
  const j = (by: number) => (rnd() - 0.5) * by;
  /** Is the ground a house of this size would stand on free: its front, its middle and its far side? */
  const room = (x: number, y: number, s: number) => free(x, y - 2 * s) && free(x + 6 * s, y - 3 * s) && free(x - 4 * s, y - 3 * s) && free(x + 2 * s, y - 8 * s);
  /** A house where there is room for it: else a little to the side, or not at all. */
  const home = (x: number, y: number, s: number, roof: number, long = false) => {
    const at = [[0, 0], [-7, 3], [7, -3], [0, 8], [0, -8], [-10, -4], [10, 5]].map(([dx, dy]) => [x + dx, y + dy]).find(([hx, hy]) => room(hx, hy, s) && inHex(hx + 3 * s, hy - 4 * s, 7));
    if (at) house(out, at[0], at[1], s, roof, long);
  };
  switch (terrain) {
    case "plains":
      grass(rnd, land, 5, 10);
      break;
    case "woods": {
      grass(rnd, land, 3, 6);
      const at = scatter(rnd, 7, 14.5, (x, y) => inHex(x, y - 7, 5) && inHex(x, y + 1, 4) && !onShield(x, y, 6) && free(x, y));
      trees(out, apart(at.map(([x, y]) => ({ x, y, s: 1 + rnd() * 0.3, pine: rnd() < 0.42 }))));
      break;
    }
    case "forest": {
      const list: Tree[] = [];
      let row = 0;
      for (let y = -25; y <= 40; y += 12.6, row++)
        for (let x = -42 + (row % 2) * 7; x <= 42; x += 14) {
          const [tx, ty] = [x + j(4.6), y + j(3.6)];
          if (inHex(tx, ty - 8, -6) && free(tx, ty - 2)) list.push({ x: tx, y: ty, s: 1.22 + rnd() * 0.26, pine: rnd() < 0.6, row });
        }
      trees(out, list, PRINT.deep);
      break;
    }
    case "orchard": {
      grass(rnd, land, 3, 7);
      const lean = j(5);
      const list: Omit<Tree, "row">[] = [];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const [x, y] = [-19 + c * 19 + (r - 1) * lean + j(1.4), -10 + r * 17 + (c - 1) * 2 + j(1.4)];
          if (!onShield(x, y, 5) && inHex(x, y - 6, 4) && free(x, y)) list.push({ x, y, s: 0.86, pine: false });
        }
      trees(out, apart(list));
      out.push({ fill: PRINT.fruit, d: list.flatMap(({ x, y, s }) => [[-3.2, -8.6], [1.6, -11.4], [3.4, -6.4], [-0.6, -5.4]].map(([fx, fy]) => circle(x + fx * s, y + fy * s, 0.95))).join("") });
      break;
    }
    case "hedges": {
      // One long hedge across the tile, and one from it to the far edge and to the near one: four plots.
      const a: Pt = [-42, -5 + j(12)];
      const b: Pt = [42, 3 + j(12)];
      const up = between(a, b, 0.36 + j(0.16));
      const down = between(a, b, 0.62 + j(0.16));
      const top: Pt = [up[0] + 5 + j(14), -44];
      const foot: Pt = [down[0] - 5 + j(14), 44];
      const lands: Pt[][] = [
        [a, up, top, [-44, -44]],
        [up, b, [44, -44], top],
        [down, b, [44, 44], foot],
        [a, down, foot, [-44, 44]],
      ];
      const first = rnd() < 0.5 ? 0 : 1;
      plot(land, lands[first], PRINT.ploughed, 3.3, j(16));
      plot(land, lands[first + 2], PRINT.grain, 3.1, 90 + j(16));
      plot(land, lands[(first + 1) % 4], PRINT.meadow, 4.4, j(20));
      grass(rnd, land, 2, 3, (x, y) => inside(lands[(first + 3) % 4], x, y));
      hedge(out, up, top);
      hedge(out, a, b);
      hedge(out, down, foot);
      break;
    }
    case "farm": {
      const f = rnd() < 0.5 ? -1 : 1;
      const field: Pt[] = [[-5 * f + j(5), 5 + j(4)], [44 * f, -10 + j(8)], [44 * f, 46], [-16 * f + j(5), 46]];
      plot(land, field, PRINT.ploughed);
      grass(rnd, land, 3, 5, (x, y) => !inside(field, x, y) && Math.hypot(x + 14 * f, y + 8) > 14);
      home(-14 * f - 5, -19, 1.05, 0, true);
      home(-19 * f - 4, -3, 1.3, rnd() < 0.5 ? 0 : 1);
      if (free(-25 * f, 12)) stack(out, -25 * f, 14, 1.15);
      if (free(-18 * f, 16)) stack(out, -18 * f, 18);
      break;
    }
    case "grain": {
      const f = rnd() < 0.5 ? -1 : 1;
      land.push({ stroke: PRINT.grain[1], w: 0.75, cap: "butt", d: furrows([[-44, -44], [44, -44], [44, 44], [-44, 44]], -18 * f + j(10), 3.2) });
      const green: Pt[] = [[-44 * f, -46], [3 * f + j(8), -46], [-9 * f + j(6), -7 + j(6)], [-44 * f, 9 + j(8)]];
      land.push({ fill: PRINT.grass, d: poly(green) });
      grass(rnd, land, 2, 3, (x, y) => inside(green, x, y) && Math.hypot(x + 19 * f, y + 16) > 12);
      home(-19 * f - 4, -13, 1.25, 0);
      if (free(-27 * f, -4)) stack(out, -27 * f, -2, 1.1);
      break;
    }
    case "village": {
      grass(rnd, land, 3, 5, (x, y) => Math.hypot(x, (y - 2) * 1.6) > 17);
      const crossed = ![[0, 3], [-8, 3], [8, 3], [0, -2], [0, 8]].every(([x, y]) => free(x, y));
      if (!crossed) land.push({ fill: PRINT.sand, d: ellipse(j(3), 3 + j(2), 14, 7) });
      const slots: [number, number][] = [[-20, -9], [12, -14], [-24, 14], [16, 13]];
      const skip = rnd() < 0.4 ? Math.floor(rnd() * 4) : -1;
      slots.forEach(([x, y], i) => {
        if (i !== skip) home(x + j(3), y + j(3), 1.05 + rnd() * 0.18, Math.floor(rnd() * 3), rnd() < 0.3);
      });
      // The well in the yard.
      if (!crossed) {
        out.push({ fill: PRINT.stone[1], d: ellipse(1, 4, 2.6, 1.3) });
        out.push({ fill: PRINT.stone[0], d: ellipse(0.6, 3.6, 2.6, 1.3) });
        out.push({ fill: PRINT.door, d: ellipse(0.6, 3.6, 1.5, 0.7) });
      }
      break;
    }
    case "hall": {
      grass(rnd, land, 3, 5, (x, y) => y > 10 || y < -16);
      const beds: Pt[] = [[9, 12], [24, 9], [28, 14], [12, 17.6]];
      plot(land, beds, PRINT.ploughed, 2.2);
      out.push({ fill: PRINT.cast, d: ellipse(1, 8, 26, 2.8) });
      out.push({ fill: PRINT.wall[0], d: "M-22 7V-2H20V7Z" });
      out.push({ fill: PRINT.wall[1], d: "M13 7V-2H20V7Z" });
      out.push({ fill: PRINT.roofs[2][0], d: "M-24.5 -1.6L-18.5 -11.5H16.5L22.5 -1.6Z" });
      out.push({ fill: PRINT.roofs[2][1], d: "M10.5 -11.5H16.5L22.5 -1.6H15.5Z" });
      out.push({ fill: PRINT.wall[0], d: "M-8 8.4V-4.6L-1 -13L6 -4.6V8.4Z" });
      out.push({ fill: PRINT.roofs[2][1], d: "M-9.8 -3.2L-1 -13.8L7.8 -3.2L6.3 -2L-1 -10.8L-8.3 -2Z" });
      out.push({ fill: PRINT.door, d: "M-3.4 8.4V3.4A2.4 2.4 0 0 1 1.4 3.4V8.4ZM-18.5 0.8h1.9v3.2h-1.9ZM-13.5 0.8h1.9v3.2h-1.9ZM9.5 0.8h1.9v3.2h-1.9ZM15 0.8h1.9v3.2h-1.9Z" });
      out.push({ fill: PRINT.door, d: circle(-1, -4.2, 1.5) });
      break;
    }
    case "ridge": {
      const f = rnd() < 0.5 ? -1 : 1;
      grass(rnd, land, 4, 6, undefined, HILL_GRASS);
      mounds(
        out,
        [
          [-17 * f + j(3), -13 + j(3), 0.82],
          [15 * f + j(3), -17 + j(3), 0.92],
          [1 * f + j(4), 5 + j(3), 1.3],
          [-25 * f + j(2), 13 + j(3), 0.78],
          [25 * f + j(2), 10 + j(3), 0.84],
          [-20 * f + j(2), 30 + j(2), 0.8],
          [21 * f + j(2), 31 + j(2), 0.74],
        ],
      );
      break;
    }
    case "summit": {
      grass(rnd, land, 3, 3, (x, y) => y < -20, HILL_GRASS);
      dome(out);
      const [tx, ty] = [RING.cx + RING.rx * Math.cos((304 * Math.PI) / 180), RING.cy + RING.ry * Math.sin((304 * Math.PI) / 180)];
      out.push({ fill: "#b39b63", d: ellipse(RING.cx, RING.cy, RING.rx, RING.ry) });
      out.push({ fill: PRINT.stone[1], d: RING_BACK.map(([a0, a1, h]) => ringWall(a0, a1, h)).join("") });
      out.push({ fill: PRINT.stone[0], d: `M${(tx - 3.6).toFixed(1)} ${(ty + 1).toFixed(1)}V${(ty - 14).toFixed(1)}l1.6 -1.8 1.4 1.4 1.8 -2.6 1.6 2 0.8 -0.8V${(ty - 2).toFixed(1)}L${(tx + 3.6).toFixed(1)} ${(ty + 1.6).toFixed(1)}Z` });
      out.push({ fill: PRINT.stone[1], d: `M${(tx + 1).toFixed(1)} ${(ty + 1.4).toFixed(1)}V${(ty - 15.6).toFixed(1)}l1.8 2 0.8 -0.8V${(ty - 2).toFixed(1)}L${(tx + 3.6).toFixed(1)} ${(ty + 1.6).toFixed(1)}Z` });
      out.push({ fill: PRINT.stone[0], d: RING_FRONT.map(([a0, a1, h]) => ringWall(a0, a1, h)).join("") });
      out.push({ fill: PRINT.stone[1], d: [RING_FRONT[0], RING_FRONT[1]].map(([a0, a1, h]) => ringWall(a0, a0 + (a1 - a0) * 0.42, h.slice(0, 3))).join("") });
      out.push({ fill: PRINT.stone[1], d: `${ellipse(-21.6, 6, 2.4, 1.3)}${ellipse(20, 2, 2, 1.2)}${ellipse(5, 10.5, 2.6, 1.3)}` });
      break;
    }
    case "fort": {
      grass(rnd, land, 3, 3, (x, y) => y < -20, HILL_GRASS);
      dome(out);
      // The broken walls of a hall, and the stump of a square tower.
      out.push({ fill: PRINT.stone[0], d: "M-18 5V-5.5l4.5 -4.5 4.5 4.5V5ZM-9 5V-4.5h5.5l1.5 -2.5 2 2.5h2V5Z" });
      out.push({ fill: PRINT.stone[1], d: "M-11.4 5V-7.2l2.4 1.7V5ZM-0.6 5V-5.4l0.6 0.9h2V5Z" });
      out.push({ fill: PRINT.door, d: "M-15.8 5V1.2a1.7 1.7 0 0 1 3.4 0V5Z" });
      out.push({ fill: PRINT.stone[0], d: "M6 -1V-18l1.8 -2 1.6 1.6 2 -2.4 2.6 2.6V-1Z" });
      out.push({ fill: PRINT.stone[1], d: "M11 -1V-20.2l0.4 -0.6 2.6 2.6V-1ZM14 -1V-17.5l3.5 -1.5V-2.5Z" });
      out.push({ fill: PRINT.door, d: "M8 -12.4a1.2 1.2 0 0 1 2.4 0v2.4h-2.4Z" });
      out.push({ fill: PRINT.stone[1], d: `${ellipse(19, 6, 2.6, 1.4)}M1 7.6l4.2 -1 0.8 2.6 -4.2 1Z` });
      break;
    }
    case "ruins": {
      const f = rnd() < 0.5 ? -1 : 1;
      // The old floor, and weeds between its slabs.
      land.push({ fill: PRINT.slab, d: "M-9 2L1 -1L5 3L-5 6ZM3 5L12 2L15 6L6 9ZM-7 9L2 6.4L5 10L-4 13Z" });
      grass(rnd, land, 3, 5, (x, y) => Math.abs(x) > 6 && y > -8, [PRINT.tuft, "#a29d85"]);
      // A stretch of wall, its top broken.
      const wall: Pt = [-21 * f, 4];
      out.push({ fill: PRINT.stone[0], d: place(WALL, ...wall) });
      out.push({ fill: PRINT.stone[1], d: place(WALL_SHADE, ...wall) });
      out.push({ stroke: PRINT.stone[1], w: 0.6, cap: "butt", o: 0.7, d: place(WALL_LINES, ...wall) });
      // An arch that still stands.
      const arch: Pt = [14.5 * f, 13];
      out.push({ fill: PRINT.cast, d: ellipse(arch[0] + 1.5, 13.4, 10.5, 1.7) });
      out.push({ fill: PRINT.stone[0], d: place(ARCH, ...arch) });
      out.push({ fill: PRINT.stone[1], d: place(ARCH_SHADE, ...arch) });
      // A column that fell, a stump and loose stones.
      out.push({ fill: PRINT.stone[0], d: place(FALLEN, -19 * f, 19.5) });
      out.push({ fill: PRINT.stone[1], d: place(FALLEN_SHADE, -19 * f, 19.5) });
      out.push({ fill: PRINT.stone[0], d: place(STUMP, 15.3 * f, -15) });
      out.push({ fill: PRINT.stone[1], d: place(STUMP_SHADE, 15.3 * f, -15) });
      out.push({ fill: PRINT.stone[1], d: `${ellipse(18 * f, 19, 2.6, 1.4)}${ellipse(-4 * f, -13, 2, 1.1)}${ellipse(24 * f, 16.4, 1.6, 0.9)}` });
      break;
    }
  }
  return { land, out };
}


const paths = (paints: Paint[]) =>
  paints.map((p, i) => <path key={i} d={p.d} fill={p.fill ?? "none"} stroke={p.stroke} strokeWidth={p.w} strokeLinecap={p.stroke ? (p.cap ?? "round") : undefined} strokeLinejoin={p.stroke ? "round" : undefined} strokeDasharray={p.dash} opacity={p.o} />);

const CHURCH: [ink: string, d: string][] = [
  [PRINT.wall[0], "M2.6 0L2.6 -7L12.4 -7L12.4 0Z"],
  [PRINT.roofs[2][0], "M2.6 -7L6 -11.4L14.6 -11.4L12.4 -7Z"],
  [PRINT.roofs[2][1], "M11.8 -11.4L14.6 -11.4L12.4 -7L9.6 -7Z"],
  [PRINT.wall[0], "M-3 0L-3 -15L2.6 -15L2.6 0Z"],
  [PRINT.wall[1], "M0.6 0L0.6 -15L2.6 -15L2.6 0Z"],
  [PRINT.roofs[2][0], "M-3.6 -15L-0.2 -24.5L3.2 -15Z"],
  [PRINT.roofs[2][1], "M-0.2 -24.5L3.2 -15L0.2 -15Z"],
  [PRINT.door, "M-1.5 0L-1.5 -3.4L1 -3.4L1 0ZM-1 -9L-1 -11.8L0.4 -11.8L0.4 -9ZM6 -2L6 -4.6L7.4 -4.6L7.4 -2ZM9 -2L9 -4.6L10.4 -4.6L10.4 -2Z"],
];

/**
 * A town over one or more neighbouring hexes, behind its wooden palisade (as TownArt in MapView.tsx lays it out):
 * the far side of the wall in the shade, the houses and the church inside, the near side lit.
 */
export function PrintTown({ centres }: { centres: { x: number; y: number }[] }) {
  const xs = centres.map((c) => c.x);
  const ys = centres.map((c) => c.y);
  const m = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const rx = Math.max(25, (Math.max(...xs) - Math.min(...xs)) / 2 + 14.5);
  const ry = Math.max(18, (Math.max(...ys) - Math.min(...ys)) / 2 + 18);
  const corners = Array.from({ length: 8 }, (_, i) => {
    const a = ((22.5 + 45 * i) * Math.PI) / 180;
    return [m.x + rx * Math.cos(a), m.y + ry * Math.sin(a)] as Pt;
  });
  const line = (pts: Pt[]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  const back = line([3, 4, 5, 6, 7, 0].map((i) => corners[i]));
  const front = line([0, 1, 2, 3].map((i) => corners[i]));
  const at = (u: number, v: number): Pt => [m.x + u * rx, m.y + v * ry];
  const out: Paint[] = [];
  const tower = ([x, y]: Pt, big = false) => {
    const [w, h] = big ? [5.6, 7.6] : [4.8, 6.6];
    const top = y - h + 2;
    out.push({ fill: PRINT.wood[0], d: poly([[x - w / 2, top], [x + w / 2, top], [x + w / 2, y + 1.6], [x - w / 2, y + 1.6]]) });
    out.push({ fill: PRINT.wood[1], d: poly([[x + 0.3, top], [x + w / 2, top], [x + w / 2, y + 1.6], [x + 0.3, y + 1.6]]) });
    out.push({ fill: PRINT.roofs[0][0], d: poly([[x - w / 2 - 1, top + 0.3], [x, top - 3], [x + w / 2 + 1, top + 0.3]]) });
    out.push({ fill: PRINT.roofs[0][1], d: poly([[x, top - 3], [x + w / 2 + 1, top + 0.3], [x + 0.3, top + 0.3]]) });
  };
  const gate = ([x, y]: Pt) => {
    tower([x - 4.8, y + 0.6], true);
    tower([x + 4.8, y + 0.6], true);
    out.push({ fill: PRINT.door, d: poly([[x - 2, y + 2.2], [x - 2, y - 1.8], [x + 2, y - 1.8], [x + 2, y + 2.2]]) });
  };
  const houses: [u: number, v: number, roof: number, s: number, long: boolean][] = [
    [-0.5, -0.5, 1, 0.8, false],
    [-0.2, -0.56, 2, 0.82, true],
    [0.5, -0.42, 0, 0.76, false],
    [-0.74, -0.1, 0, 0.78, false],
    [0.66, 0.06, 1, 0.72, true],
    [-0.4, 0.2, 2, 0.76, false],
    [0.22, 0.47, 0, 0.74, false],
    [-0.66, 0.52, 1, 0.72, true],
    [0.52, 0.57, 2, 0.7, false],
  ];
  out.push({ fill: PRINT.sand, d: ellipse(m.x, m.y, rx - 1, ry - 1) });
  // Where two hexes of the town meet: the edge they share, inside the walls.
  centres.forEach((a, i) =>
    centres.slice(i + 1).forEach((b) => {
      const far = Math.hypot(b.x - a.x, b.y - a.y);
      if (far > 76) return;
      const mid: Pt = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      const [nx, ny] = [-(b.y - a.y) / far, (b.x - a.x) / far];
      const l = ry * 0.82;
      out.push({ stroke: PRINT.stone[2], w: 0.9, cap: "butt", dash: "2.4 2", o: 0.7, d: line([[mid[0] - nx * l, mid[1] - ny * l], [mid[0] + nx * l, mid[1] + ny * l]]) });
    }),
  );
  out.push({ stroke: PRINT.wood[1], w: 3.6, d: back });
  out.push({ stroke: "#8a6540", w: 3.6, cap: "butt", dash: "0.5 1.7", d: back });
  [4, 7].forEach((i) => tower(corners[i]));
  gate(at(0, -1));
  houses.slice(0, 3).forEach(([u, v, roof, s, long]) => house(out, ...at(u, v), s, roof, long, "#bfb47f"));
  const church = at(0.26, -0.03);
  out.push({ fill: "#bfb47f", d: ellipse(church[0] + 5, church[1] + 0.5, 10, 1.8) });
  for (const [ink, d] of CHURCH) out.push({ fill: ink, d: place(d, ...church, 0.9) });
  const well = at(-0.08, 0.14);
  out.push({ fill: PRINT.stone[1], d: ellipse(well[0] + 0.4, well[1] + 0.4, 2.6, 1.3) });
  out.push({ fill: PRINT.stone[0], d: ellipse(well[0], well[1], 2.6, 1.3) });
  out.push({ fill: PRINT.door, d: ellipse(well[0], well[1], 1.5, 0.7) });
  houses.slice(3).forEach(([u, v, roof, s, long]) => house(out, ...at(u, v), s, roof, long, "#bfb47f"));
  out.push({ stroke: PRINT.wood[1], w: 4.4, d: front });
  out.push({ stroke: PRINT.wood[0], w: 3, d: front });
  out.push({ stroke: PRINT.wood[1], w: 3, cap: "butt", dash: "0.5 1.7", d: front });
  [0, 3].forEach((i) => tower(corners[i]));
  gate(at(0, 1));
  return <g pointerEvents="none">{paths(out)}</g>;
}

/**
 * The drawing on one tile, with the middle of the tile at x, y: `layer` "land" for what lies flat, under the roads,
 * "out" for what stands on it. Whoever draws it cuts it off at the tile's edge. `free`: where something may stand
 * (in the map's own units).
 */
export function printArt(terrain: string, x: number, y: number, free?: (x: number, y: number) => boolean) {
  const { land, out } = art(terrain, dice(x, y), (lx, ly) => !free || free(x + lx, y + ly));
  const move = `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
  return { land: <g transform={move}>{paths(land)}</g>, out: <g transform={move}>{paths(out)}</g> };
}
