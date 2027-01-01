// Proposal 2 for the tiles, "From above": the land as a model on the table, seen straight from above, as the roads,
// the streams and the walls already are. Crowns of trees, roofs and layers of a hill, lit from the upper left, each
// throwing a shadow to the lower right. The drawing fills the tile to its edge, so that the land still shows around a
// counter, and no two tiles of a kind are the same.
import { dice } from "./look";
import { type Paint, type Pt, between, circle, ellipse as ellipseOf, furrows, inHex, inside, onShield, poly, scatter, smooth } from "./shapes";

/** The inks. The grounds themselves are in tokens.css (--land-*, under [data-tiles="above"]). */
export const ABOVE = {
  grass: "#a4b76b",
  patch: ["#98ad61", "#b0c278"],
  tuft: "#7d9650",
  flower: "#eee6c4",
  /** A shadow: laid over whatever it falls on. */
  shadow: "#1d2416",
  crown: ["#6c9347", "#8db15f"],
  dark: ["#5a8240", "#6f9a4c"],
  pine: ["#3f6b3c", "#558448"],
  fruit: "#ecb54c",
  /** Roofs: thatch, tiles and slate, each towards the light, across it and away from it. */
  roofs: [
    ["#dab76d", "#a07a3d", "#c09a52"],
    ["#d08060", "#944f39", "#b5654a"],
    ["#98b0b3", "#5c777d", "#7a9498"],
  ],
  ridge: "#4b3a25",
  ploughed: ["#c6a568", "#9a7a44"],
  grain: ["#dcc263", "#b2933b"],
  meadow: ["#b9c680", "#9fb169"],
  /** A hill: its layers from the foot to the top. */
  hill: ["#c0a068", "#c9ab74", "#d2b681", "#dbc18e"],
  hillLight: "#ecdcb2",
  hillTuft: "#85884a",
  stone: ["#e0d9c1", "#aaa38b", "#6b6553"],
  floor: "#c9c4ab",
  sand: "#d6c994",
  wood: ["#a57c4e", "#6b4c2e"],
} as const;

/** How far a shadow falls for each unit of height. */
const FALL: Pt = [0.62, 0.84];
const SHADE = 0.24;

/** An uneven round outline about 0, 0. */
function lump(rnd: () => number, rx: number, ry = rx, n = 9, rough = 0.16, turn = 0): Pt[] {
  const start = rnd() * Math.PI * 2;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    const k = 1 + (rnd() - 0.5) * 2 * rough;
    const [x, y] = [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
    return [x * c - y * s, x * s + y * c] as Pt;
  });
}
const moved = (pts: Pt[], x: number, y: number, k = 1): Pt[] => pts.map(([px, py]) => [x + px * k, y + py * k]);

/** A star of `n` points about x, y: the crown of a fir from above. */
function star(x: number, y: number, r: number, n: number, turn: number, inner = 0.58): string {
  return poly(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = turn + (i / (n * 2)) * Math.PI * 2;
      const k = i % 2 ? r * inner : r;
      return [x + Math.cos(a) * k, y + Math.sin(a) * k] as Pt;
    }),
  );
}

/** Grass: a few patches a little darker or lighter, tufts, and here and there some flowers. `keep` says where. */
function grass(rnd: () => number, out: Paint[], patches: number, tufts: number, keep?: (x: number, y: number) => boolean, ink: string = ABOVE.tuft) {
  const ok = (x: number, y: number) => inHex(x, y, 4) && !onShield(x, y, 3) && (!keep || keep(x, y));
  scatter(rnd, patches, 20, (x, y) => inHex(x, y, 2) && (!keep || keep(x, y))).forEach(([x, y], i) => out.push({ fill: ABOVE.patch[i % 2], o: 0.55, d: smooth(moved(lump(rnd, 8 + rnd() * 5, 5 + rnd() * 3, 8, 0.22, rnd() * 3), x, y)) }));
  const at = scatter(rnd, tufts, 10, ok);
  if (at.length) out.push({ fill: ink, d: at.map(([x, y]) => `${circle(x, y, 1.1)}${circle(x + 1.9, y + 0.7, 0.8)}${circle(x - 0.6, y + 1.8, 0.7)}`).join("") });
  if (rnd() < 0.5) {
    const [fx, fy] = scatter(rnd, 1, 0, ok)[0] ?? [0, 0];
    if (ok(fx, fy)) out.push({ fill: ABOVE.flower, d: [[0, 0], [2.6, 1.2], [-1.8, 2.2], [1, -2.4]].map(([dx, dy]) => circle(fx + dx, fy + dy, 0.7)).join("") });
  }
}

interface Tree {
  x: number;
  y: number;
  r: number;
  pine: boolean;
}

/**
 * Trees from above: each its shadow, its crown and the light on it. Those that stand side by side across the light
 * are printed together, a band at a time, towards the light: a crown's shadow falls on the ones behind it.
 */
function trees(rnd: () => number, out: Paint[], list: Tree[], inks: readonly [string, string] = ABOVE.crown) {
  const bands = new Map<number, Tree[]>();
  for (const t of list) {
    const band = Math.round((t.x * FALL[0] + t.y * FALL[1]) / 9);
    bands.set(band, [...(bands.get(band) ?? []), t]);
  }
  for (const band of [...bands.keys()].sort((a, b) => b - a)) {
    const here = bands.get(band)!;
    const shapes = here.map((t) => (t.pine ? null : lump(rnd, t.r, t.r, 9, 0.13)));
    const turns = here.map(() => rnd() * Math.PI);
    const crown = (t: Tree, i: number, dx: number, dy: number, k: number) => (t.pine ? star(t.x + dx, t.y + dy, t.r * k, 11, turns[i], 0.7) : smooth(moved(shapes[i]!, t.x + dx, t.y + dy, k)));
    out.push({ fill: ABOVE.shadow, o: SHADE, d: here.map((t, i) => crown(t, i, t.r * 0.42, t.r * 0.56, 1)).join("") });
    for (const pine of [false, true]) {
      const d = here.map((t, i) => (t.pine === pine ? crown(t, i, 0, 0, 1) : "")).join("");
      if (d) out.push({ fill: pine ? ABOVE.pine[0] : inks[0], d });
    }
    for (const pine of [false, true]) {
      const d = here.map((t, i) => (t.pine === pine ? crown(t, i, -t.r * (pine ? 0.1 : 0.2), -t.r * (pine ? 0.12 : 0.24), pine ? 0.5 : 0.56) : "")).join("");
      if (d) out.push({ fill: pine ? ABOVE.pine[1] : inks[1], d });
    }
  }
}

/** A roof from above, its ridge along its length at `angle` degrees: four sides, each lit as it faces the light, and its shadow. */
function roof(out: Paint[], x: number, y: number, w: number, h: number, angle: number, ink: number, high = 3) {
  const a = (angle * Math.PI) / 180;
  const [ux, uy, vx, vy] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
  const at = (i: number, k: number): Pt => [x + (ux * i * w) / 2 + (vx * k * h) / 2, y + (uy * i * w) / 2 + (vy * k * h) / 2];
  const all = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
  const end = 1 - (h * 0.84) / w;
  const [r1, r2] = [at(-end, 0), at(end, 0)];
  const tone = (nx: number, ny: number) => {
    const lit = nx * -FALL[0] + ny * -FALL[1];
    return ABOVE.roofs[ink][lit > 0.3 ? 0 : lit < -0.3 ? 1 : 2];
  };
  out.push({ fill: ABOVE.shadow, o: SHADE, d: poly(all.map(([px, py]) => [px + FALL[0] * high, py + FALL[1] * high] as Pt)) });
  out.push({ fill: tone(-vx, -vy), d: poly([all[0], all[1], r2, r1]) });
  out.push({ fill: tone(vx, vy), d: poly([all[3], all[2], r2, r1]) });
  out.push({ fill: tone(-ux, -uy), d: poly([all[0], r1, all[3]]) });
  out.push({ fill: tone(ux, uy), d: poly([all[1], r2, all[2]]) });
}

/** A haystack from above. */
function stack(out: Paint[], x: number, y: number, r = 2.8) {
  out.push({ fill: ABOVE.shadow, o: SHADE, d: circle(x + r * 0.5, y + r * 0.66, r) });
  out.push({ fill: ABOVE.roofs[0][1], d: circle(x, y, r) });
  out.push({ fill: ABOVE.roofs[0][0], d: circle(x - r * 0.22, y - r * 0.26, r * 0.62) });
}

/** A plot of land with its furrows along its first side. */
function plot(out: Paint[], land: Pt[], [ground, line]: readonly [string, string], gap = 3.3, turn = 0) {
  const angle = (Math.atan2(land[1][1] - land[0][1], land[1][0] - land[0][0]) * 180) / Math.PI + turn;
  out.push({ fill: ground, d: poly(land) });
  out.push({ stroke: line, w: 0.75, cap: "butt", d: furrows(land, angle, gap) });
}

/** A hedgerow from a to b: a row of bushes and its shadow. */
function hedge(rnd: () => number, out: Paint[], a: Pt, b: Pt) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.4));
  const at = Array.from({ length: n + 1 }, (_, i) => between(a, b, i / n)).map(([x, y]) => [x + (rnd() - 0.5) * 0.9, y + (rnd() - 0.5) * 0.9, 2 + rnd() * 0.7] as const);
  out.push({ fill: ABOVE.shadow, o: SHADE, d: at.map(([x, y, r]) => circle(x + 1, y + 1.3, r)).join("") });
  out.push({ fill: ABOVE.dark[0], d: at.map(([x, y, r]) => circle(x, y, r)).join("") });
  out.push({ fill: ABOVE.dark[1], d: at.map(([x, y, r]) => circle(x - r * 0.25, y - r * 0.3, r * 0.5)).join("") });
}

/** A hill: layers of land on each other, the top lightest, each with light on the edge towards the light and its shadow on the layer under it. */
function hill(rnd: () => number, out: Paint[], x: number, y: number, rx: number, ry: number, turn: number, layers = 4) {
  for (let i = 0; i < layers; i++) {
    const k = 1 - i * (0.78 / layers);
    const shape = moved(lump(rnd, rx * k, ry * k, 10, 0.1, turn), x - i * rx * 0.06, y - i * ry * 0.08);
    out.push({ fill: ABOVE.shadow, o: 0.22, d: smooth(moved(shape, 1.5, 2.1)) });
    out.push({ fill: ABOVE.hillLight, o: 0.7, d: smooth(moved(shape, -0.9, -1.2)) });
    out.push({ fill: ABOVE.hill[i], d: smooth(shape) });
  }
}

/**
 * What is printed on a tile of this terrain: `land`, which lies flat (under the roads), and `out`, which stands on it.
 * `free` says where nothing may stand: on a road.
 */
function art(terrain: string, rnd: () => number, free: (x: number, y: number) => boolean): { land: Paint[]; out: Paint[] } {
  const out: Paint[] = [];
  const land: Paint[] = [];
  const j = (by: number) => (rnd() - 0.5) * by;
  /** Does a road cross this tile? Then it is the lane of a village, and nothing stands on it. */
  let crossed = false;
  for (let y = -30; y <= 30 && !crossed; y += 6) for (let x = -30; x <= 30 && !crossed; x += 6) crossed = inHex(x, y) && !free(x, y);
  /** A roof where there is room for it: else a little to the side, or not at all. */
  const home = (x: number, y: number, w: number, h: number, angle: number, ink: number, high?: number) => {
    const clear = (hx: number, hy: number) => [[0, 0], [w / 2, 0], [-w / 2, 0], [0, h / 2], [0, -h / 2]].every(([dx, dy]) => free(hx + dx, hy + dy));
    const at = [[0, 0], [-7, 3], [7, -3], [0, 8], [0, -8], [-10, -4], [10, 5]].map(([dx, dy]) => [x + dx, y + dy]).find(([hx, hy]) => clear(hx, hy) && inHex(hx, hy, 8));
    if (at) roof(out, at[0], at[1], w, h, angle, ink, high);
  };
  switch (terrain) {
    case "plains":
      grass(rnd, land, 3, 6);
      break;
    case "woods": {
      grass(rnd, land, 2, 3);
      const at = scatter(rnd, 8, 14, (x, y) => inHex(x, y, 6) && !onShield(x, y, 6) && free(x, y));
      trees(rnd, out, at.map(([x, y]) => ({ x, y, r: 6.2 + rnd() * 2.2, pine: rnd() < 0.38 })));
      break;
    }
    case "forest": {
      const list: Tree[] = [];
      let row = 0;
      for (let y = -38; y <= 42; y += 13, row++)
        for (let x = -44 + (row % 2) * 7.5; x <= 44; x += 15) {
          const [tx, ty] = [x + j(4.5), y + j(4.5)];
          if (inHex(tx, ty, -7) && free(tx, ty)) list.push({ x: tx, y: ty, r: 9 + rnd() * 2.6, pine: rnd() < 0.36 });
        }
      trees(rnd, out, list, ABOVE.dark);
      break;
    }
    case "orchard": {
      grass(rnd, land, 2, 4);
      const lean = j(5);
      const list: Tree[] = [];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const [x, y] = [-19 + c * 19 + (r - 1) * lean + j(1.2), -19 + r * 17 + (c - 1) * 2 + j(1.2)];
          if (!onShield(x, y, 5) && inHex(x, y, 5) && free(x, y)) list.push({ x, y, r: 5.4, pine: false });
        }
      trees(rnd, out, list);
      out.push({ fill: ABOVE.fruit, d: list.flatMap(({ x, y }) => [[-2.6, -0.6], [1.2, -2.8], [2.6, 1.4], [-0.6, 2.8]].map(([fx, fy]) => circle(x + fx, y + fy, 0.85))).join("") });
      break;
    }
    case "hedges": {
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
      plot(land, lands[first], ABOVE.ploughed, 3.3, j(16));
      plot(land, lands[first + 2], ABOVE.grain, 3.1, 90 + j(16));
      plot(land, lands[(first + 1) % 4], ABOVE.meadow, 4.4, j(20));
      grass(rnd, land, 1, 2, (x, y) => inside(lands[(first + 3) % 4], x, y));
      hedge(rnd, out, up, top);
      hedge(rnd, out, a, b);
      hedge(rnd, out, down, foot);
      break;
    }
    case "farm": {
      const f = rnd() < 0.5 ? -1 : 1;
      const field: Pt[] = [[-5 * f + j(5), 5 + j(4)], [44 * f, -10 + j(8)], [44 * f, 46], [-16 * f + j(5), 46]];
      plot(land, field, ABOVE.ploughed);
      grass(rnd, land, 1, 3, (x, y) => !inside(field, x, y) && Math.hypot(x + 14 * f, y + 10) > 15);
      land.push({ fill: ABOVE.sand, d: smooth(moved(lump(rnd, 11, 8, 8, 0.15), -13 * f, -9)) });
      home(-21 * f, -4, 12, 7.6, 78 + j(10), rnd() < 0.5 ? 0 : 1);
      home(-9 * f, -19, 15, 8.4, -8 * f + j(8), 0, 3.6);
      if (free(-24 * f, 13)) stack(out, -24 * f, 13, 3.1);
      if (free(-16.5 * f, 16.5)) stack(out, -16.5 * f, 16.5);
      if (free(4 * f, -9)) trees(rnd, out, [{ x: 4 * f, y: -9, r: 4.6, pine: false }]);
      break;
    }
    case "grain": {
      const f = rnd() < 0.5 ? -1 : 1;
      land.push({ stroke: ABOVE.grain[1], w: 0.75, cap: "butt", d: furrows([[-44, -44], [44, -44], [44, 44], [-44, 44]], -18 * f + j(10), 3.2) });
      const green: Pt[] = [[-44 * f, -46], [3 * f + j(8), -46], [-9 * f + j(6), -7 + j(6)], [-44 * f, 9 + j(8)]];
      land.push({ fill: ABOVE.grass, d: poly(green) });
      grass(rnd, land, 0, 2, (x, y) => inside(green, x, y) && Math.hypot(x + 19 * f, y + 17) > 11);
      home(-19 * f, -17, 14, 8.4, 24 * f + j(8), 0, 3.6);
      if (free(-26 * f, -3)) stack(out, -26 * f, -3, 3);
      if (free(-7 * f, -27)) trees(rnd, out, [{ x: -7 * f, y: -27, r: 4.4, pine: false }]);
      break;
    }
    case "village": {
      grass(rnd, land, 2, 3, (x, y) => Math.hypot(x, (y - 2) * 1.5) > 18);
      // The lane through the village and the yard it widens into.
      const lane = `M-42 ${(6 + j(8)).toFixed(1)}C-20 ${(2 + j(6)).toFixed(1)} -8 2 0 2S24 ${(-4 + j(6)).toFixed(1)} 42 ${(-8 + j(8)).toFixed(1)}`;
      if (!crossed) land.push({ stroke: ABOVE.sand, w: 4.2, d: lane });
      if (!crossed) land.push({ fill: ABOVE.sand, d: smooth(moved(lump(rnd, 10, 6.5, 8, 0.14), 0, 2)) });
      const slots: [number, number, number][] = [[-19, -10, 12], [11, -17, -14], [-22, 15, 84], [17, 12, 8], [-3, -26, 6]];
      const skip = Math.floor(rnd() * 5);
      slots.forEach(([x, y, turn], i) => {
        if (i !== skip) home(x + j(3), y + j(3), 10.5 + rnd() * 3, 7 + rnd(), turn + j(24), Math.floor(rnd() * 3));
      });
      // The well in the yard, and a tree or two between the houses.
      if (!crossed) {
        out.push({ fill: ABOVE.stone[2], d: circle(0.4, 2.6, 2.1) });
        out.push({ fill: ABOVE.stone[0], d: circle(0, 2.2, 2.1) });
        out.push({ fill: ABOVE.ridge, d: circle(0, 2.2, 1.1) });
      }
      trees(rnd, out, [[-5, -11], [25, -5], [-7, 17]].filter(([x, y]) => rnd() < 0.7 && free(x, y)).map(([x, y]) => ({ x: x + j(3), y: y + j(3), r: 3.6 + rnd(), pine: false })));
      break;
    }
    case "hall": {
      grass(rnd, land, 2, 3, (x, y) => y > 14 || y < -18);
      land.push({ fill: ABOVE.sand, d: smooth(moved(lump(rnd, 17, 6, 9, 0.12), -2, 11)) });
      const beds: Pt[] = [[10, 9], [25, 6], [28, 14], [13, 17.5]];
      plot(land, beds, ABOVE.ploughed, 2.2);
      // The long hall, and the wing across its middle.
      roof(out, 0, -5, 44, 12, -5, 2, 4.4);
      roof(out, -1.6, 2.6, 17, 11, 85, 2, 5);
      trees(rnd, out, [{ x: -24, y: 12, r: 4.4, pine: false }, { x: 25, y: -17, r: 4, pine: false }]);
      break;
    }
    case "ridge": {
      grass(rnd, land, 0, 4, undefined, ABOVE.hillTuft);
      const turn = rnd() * Math.PI;
      hill(rnd, out, j(6), -2 + j(5), 30, 22, turn);
      const far = turn + Math.PI / 2;
      hill(rnd, out, Math.cos(far) * 28 + j(3), Math.sin(far) * 28 + j(3), 10, 7.5, turn, 2);
      break;
    }
    case "summit": {
      grass(rnd, land, 0, 3, undefined, ABOVE.hillTuft);
      hill(rnd, out, 0, -1, 32, 29, rnd() * 3, 3);
      // The ring of the old watchtower: what still stands of its wall, and the stump of its tower.
      const ring = circle(-2, -4, 11.5);
      out.push({ fill: ABOVE.floor, o: 0.8, d: circle(-2, -4, 10.5) });
      out.push({ stroke: ABOVE.shadow, o: SHADE, w: 3.2, cap: "butt", dash: "9 3.4 6 4.6 12 3 5 5.4 8 4", d: circle(-0.4, -1.8, 11.5) });
      out.push({ stroke: ABOVE.stone[1], w: 3.2, cap: "butt", dash: "9 3.4 6 4.6 12 3 5 5.4 8 4", d: ring });
      out.push({ stroke: ABOVE.stone[0], w: 1.7, cap: "butt", dash: "9 3.4 6 4.6 12 3 5 5.4 8 4", d: circle(-2.3, -4.4, 11.5) });
      out.push({ fill: ABOVE.shadow, o: SHADE, d: poly([[5, -16.6], [12.6, -16.6], [12.6, -9], [5, -9]].map(([x, y]) => [x + 2.4, y + 3.2] as Pt)) });
      out.push({ fill: ABOVE.stone[1], d: poly([[5, -16.6], [12.6, -16.6], [12.6, -9], [5, -9]]) });
      out.push({ fill: ABOVE.stone[0], d: poly([[5, -16.6], [11.2, -16.6], [11.2, -10.4], [5, -10.4]]) });
      out.push({ fill: ABOVE.stone[2], d: poly([[7, -14.6], [10, -14.6], [10, -11.6], [7, -11.6]]) });
      out.push({ fill: ABOVE.stone[1], d: `${circle(-17, 8, 1.5)}${circle(12, 9, 1.3)}${circle(-9, 12.4, 1.1)}` });
      break;
    }
    case "fort": {
      grass(rnd, land, 0, 3, undefined, ABOVE.hillTuft);
      hill(rnd, out, 0, -1, 32, 29, rnd() * 3, 3);
      // The old walls round the hilltop, a square tower and what is left of a hall.
      const round = "M-17 -13L9 -17L17 3L-5 12L-19 4Z";
      for (const [ink, w, dx, dy, o] of [[ABOVE.shadow, 3, 1.5, 2.1, SHADE], [ABOVE.stone[1], 3, 0, 0, 1], [ABOVE.stone[0], 1.6, -0.3, -0.4, 1]] as const)
        out.push({ stroke: ink, o, w, cap: "butt", dash: "13 4 8 5.5 15 4.5 9 3.6", d: round.replace(/(-?\d+) (-?\d+)/g, (_, a: string, b: string) => `${+a + dx} ${+b + dy}`) });
      const tower: Pt[] = [[3, -12], [11, -13.2], [12.2, -5.2], [4.2, -4]];
      out.push({ fill: ABOVE.shadow, o: SHADE, d: poly(tower.map(([x, y]) => [x + 2.6, y + 3.5] as Pt)) });
      out.push({ fill: ABOVE.stone[1], d: poly(tower) });
      out.push({ fill: ABOVE.stone[0], d: poly(tower.map(([x, y]) => [x - 0.5 + (x < 7 ? 0 : -0.6), y - 0.5 + (y < -8 ? 0 : -0.6)] as Pt)) });
      out.push({ fill: ABOVE.stone[2], d: poly([[5.6, -10.2], [9.4, -10.8], [10, -7], [6.2, -6.4]]) });
      for (const [ink, w, dx, dy, o] of [[ABOVE.shadow, 2.2, 1.1, 1.5, SHADE], [ABOVE.stone[1], 2.2, 0, 0, 1], [ABOVE.stone[0], 1.1, -0.2, -0.3, 1]] as const)
        out.push({ stroke: ink, o, w, cap: "butt", dash: "7 2.6 5 3.4", d: `M${-12 + dx} ${-5 + dy}L${-3 + dx} ${-6.4 + dy}L${-1.8 + dx} ${1.6 + dy}L${-10.8 + dx} ${3 + dy}Z` });
      break;
    }
    case "ruins": {
      const turn = j(30);
      const spin = (pts: Pt[]): Pt[] => {
        const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
        return pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
      };
      const line = (pts: Pt[], closed = false) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}${closed ? "Z" : ""}`;
      // The old floor, weeds, and the walls of what stood here: a hall, and a row of columns before it.
      land.push({ fill: ABOVE.floor, d: poly(spin([[-21, -15], [13, -15], [13, 8], [-21, 8]])) });
      land.push({ stroke: "#b5b09a", w: 0.6, cap: "butt", d: furrows(spin([[-21, -15], [13, -15], [13, 8], [-21, 8]]), turn, 5.8, 0) + furrows(spin([[-21, -15], [13, -15], [13, 8], [-21, 8]]), turn + 90, 6.8, 0) });
      grass(rnd, land, 0, 4, (x, y) => Math.abs(x) > 5);
      const hall = line(spin([[-21, -15], [13, -15], [13, 8], [-21, 8]]), true);
      const inner = line(spin([[-4, -15], [-4, -3]])) + line(spin([[-21, -3], [-11, -3]]));
      const shift = (d: string, dx: number, dy: number) => d.replace(/(-?\d+\.\d) (-?\d+\.\d)/g, (_, a: string, b: string) => `${(+a + dx).toFixed(1)} ${(+b + dy).toFixed(1)}`);
      for (const [ink, w, dx, dy, o] of [[ABOVE.shadow, 3.2, 1.6, 2.2, SHADE], [ABOVE.stone[1], 3.2, 0, 0, 1], [ABOVE.stone[0], 1.7, -0.3, -0.4, 1]] as const) {
        out.push({ stroke: ink, o, w, cap: "butt", dash: "15 5 9 6.5 19 4 7 8 12 5", d: shift(hall, dx, dy) });
        out.push({ stroke: ink, o, w: w * 0.8, cap: "butt", dash: "8 3.5 6 40", d: shift(inner, dx, dy) });
      }
      const columns = spin([[-17, 16], [-9, 16], [-1, 16], [7, 16], [20, -6], [20, 2]]).filter((_, i) => i !== Math.floor(rnd() * 6));
      out.push({ fill: ABOVE.shadow, o: SHADE, d: columns.map(([x, y]) => circle(x + 1.4, y + 1.9, 1.9)).join("") });
      out.push({ fill: ABOVE.stone[1], d: columns.map(([x, y]) => circle(x, y, 1.9)).join("") });
      out.push({ fill: ABOVE.stone[0], d: columns.map(([x, y]) => circle(x - 0.4, y - 0.5, 1.25)).join("") });
      out.push({ fill: ABOVE.stone[1], d: spin([[24, 12], [-26, 2], [5, -24], [17, 17]]).map(([x, y]) => circle(x, y, 0.9 + rnd() * 0.6)).join("") });
      break;
    }
  }
  return { land, out };
}

const paths = (paints: Paint[]) =>
  paints.map((p, i) => (
    <path key={i} d={p.d} fill={p.fill ?? "none"} fillOpacity={p.fill ? p.o : undefined} stroke={p.stroke} strokeOpacity={p.stroke ? p.o : undefined} strokeWidth={p.w} strokeLinecap={p.stroke ? (p.cap ?? "round") : undefined} strokeLinejoin={p.stroke ? "round" : undefined} strokeDasharray={p.dash} />
  ));

/**
 * A town over one or more neighbouring hexes, behind its wooden palisade (in the room TownArt in MapView.tsx gives
 * it), from above: the ring of the wall with its towers and gates, and the roofs, the church and the well inside.
 */
export function AboveTown({ centres }: { centres: { x: number; y: number }[] }) {
  const xs = centres.map((c) => c.x);
  const ys = centres.map((c) => c.y);
  const m = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const rx = Math.max(25, (Math.max(...xs) - Math.min(...xs)) / 2 + 14.5);
  const ry = Math.max(18, (Math.max(...ys) - Math.min(...ys)) / 2 + 18);
  const rnd = dice(m.x, m.y, 7);
  const corners = Array.from({ length: 8 }, (_, i) => {
    const a = ((22.5 + 45 * i) * Math.PI) / 180;
    return [m.x + rx * Math.cos(a), m.y + ry * Math.sin(a)] as Pt;
  });
  const at = (u: number, v: number): Pt => [m.x + u * rx, m.y + v * ry];
  const ring = (dx: number, dy: number) => `M${corners.map(([x, y]) => `${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`).join("L")}Z`;
  const out: Paint[] = [];
  const tower = ([x, y]: Pt, r = 2.9) => {
    const box = (dx: number, dy: number, k: number): Pt[] => [[x - k + dx, y - k + dy], [x + k + dx, y - k + dy], [x + k + dx, y + k + dy], [x - k + dx, y + k + dy]];
    out.push({ fill: ABOVE.shadow, o: SHADE, d: poly(box(2.2, 3, r)) });
    out.push({ fill: ABOVE.wood[1], d: poly(box(0, 0, r)) });
    out.push({ fill: ABOVE.roofs[0][2], d: poly(box(0, 0, r - 0.7)) });
    out.push({ fill: ABOVE.roofs[0][0], d: poly([[x - r + 0.7, y - r + 0.7], [x + r - 0.7, y - r + 0.7], [x, y], [x - r + 0.7, y + r - 0.7]]) });
  };
  out.push({ fill: ABOVE.sand, d: ellipseOf(m.x, m.y, rx - 1, ry - 1) });
  // Where two hexes of the town meet: the edge they share, inside the walls.
  centres.forEach((a, i) =>
    centres.slice(i + 1).forEach((b) => {
      const far = Math.hypot(b.x - a.x, b.y - a.y);
      if (far > 76) return;
      const [nx, ny] = [-(b.y - a.y) / far, (b.x - a.x) / far];
      const [mx, my, l] = [(a.x + b.x) / 2, (a.y + b.y) / 2, ry * 0.82];
      out.push({ stroke: ABOVE.stone[2], w: 0.9, cap: "butt", dash: "2.4 2", o: 0.7, d: `M${(mx - nx * l).toFixed(1)} ${(my - ny * l).toFixed(1)}L${(mx + nx * l).toFixed(1)} ${(my + ny * l).toFixed(1)}` });
    }),
  );
  out.push({ stroke: ABOVE.shadow, o: SHADE, w: 3.4, d: ring(1.5, 2.1) });
  out.push({ stroke: ABOVE.wood[1], w: 3.4, d: ring(0, 0) });
  out.push({ stroke: ABOVE.wood[0], w: 1.8, d: ring(-0.3, -0.4) });
  out.push({ stroke: ABOVE.wood[1], w: 1.8, cap: "butt", dash: "0.5 1.8", d: ring(-0.3, -0.4) });
  // The gates: an opening in the far and the near side, a tower on each side of it.
  for (const v of [-1, 1]) {
    const [gx, gy] = at(0, v);
    out.push({ stroke: ABOVE.sand, w: 5, cap: "butt", d: `M${(gx - 2.4).toFixed(1)} ${gy.toFixed(1)}h4.8` });
    tower([gx - 5, gy], 2.7);
    tower([gx + 5, gy], 2.7);
  }
  [0, 3, 4, 7].forEach((i) => tower(corners[i]));
  const roofs: [u: number, v: number, w: number, h: number, turn: number, ink: number][] = [
    [-0.46, -0.62, 10, 6.4, 10, 1],
    [0.42, -0.6, 9, 6, -24, 0],
    [-0.7, -0.24, 9, 6, 80, 0],
    [-0.28, -0.26, 8.4, 5.8, 4, 2],
    [0.7, -0.16, 9, 6, 74, 1],
    [-0.62, 0.3, 9.4, 6, 18, 2],
    [0.56, 0.36, 9, 6, -12, 0],
    [-0.28, 0.62, 10, 6.2, -8, 1],
    [0.26, 0.66, 8.6, 5.8, 22, 2],
  ];
  for (const [u, v, w, h, turn, ink] of roofs) roof(out, ...at(u, v), w, h, turn + (rnd() - 0.5) * 12, ink, 2.6);
  // The church: its nave, and the tower with its spire at the west end.
  const [cx, cy] = at(0.24, 0.02);
  roof(out, cx + 3, cy, 13, 7, 0, 2, 3.6);
  const spire: Pt[] = [[cx - 7, cy - 3.4], [cx - 0.2, cy - 3.4], [cx - 0.2, cy + 3.4], [cx - 7, cy + 3.4]];
  const tip: Pt = [cx - 3.6, cy];
  out.push({ fill: ABOVE.shadow, o: SHADE, d: poly(spire.map(([x, y]) => [x + 4.2, y + 5.6] as Pt)) });
  out.push({ fill: ABOVE.roofs[2][0], d: poly([spire[0], spire[1], tip]) });
  out.push({ fill: ABOVE.roofs[2][0], d: poly([spire[0], tip, spire[3]]) });
  out.push({ fill: ABOVE.roofs[2][2], d: poly([spire[1], spire[2], tip]) });
  out.push({ fill: ABOVE.roofs[2][1], d: poly([spire[3], spire[2], tip]) });
  const [wx, wy] = at(-0.06, 0.2);
  out.push({ fill: ABOVE.stone[2], d: circle(wx + 0.4, wy + 0.5, 2) });
  out.push({ fill: ABOVE.stone[0], d: circle(wx, wy, 2) });
  out.push({ fill: ABOVE.ridge, d: circle(wx, wy, 1) });
  trees(rnd, out, [at(0.02, -0.42), at(-0.5, 0.02), at(0.5, 0.12)].map(([x, y]) => ({ x, y, r: 2.8 + rnd(), pine: false })));
  return <g pointerEvents="none">{paths(out)}</g>;
}

/**
 * The drawing on one tile, with the middle of the tile at x, y: `land` for what lies flat, under the roads, `out` for
 * what stands on it. Whoever draws it cuts it off at the tile's edge. `free`: where something may stand (in the map's
 * own units).
 */
export function aboveArt(terrain: string, x: number, y: number, free?: (x: number, y: number) => boolean) {
  const { land, out } = art(terrain, dice(x, y), (lx, ly) => !free || free(x + lx, y + ly));
  const move = `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
  return { land: <g transform={move}>{paths(land)}</g>, out: <g transform={move}>{paths(out)}</g> };
}
