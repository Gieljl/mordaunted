// What both proposals for the tiles draw with: a tile's own room, points scattered over it, and shapes laid on it.
// Everything is in the units of the map (a hex has a radius of 40), with the middle of the tile at 0, 0.

/** The tile itself: it stops just short of the hex (TILE in MapView.tsx). */
export const R = 38.8;
const HALF = (R * Math.sqrt(3)) / 2;

/** Is this point on the tile, at least `m` from its edge (below 0: as far beyond it)? */
export const inHex = (x: number, y: number, m = 0) => Math.abs(x) <= HALF - m && Math.abs(y) <= R - m * 1.155 - Math.abs(x) * 0.57735;

/** The cover shield at the foot of a tile (two of them on a hill): what is drawn stays clear of it. */
export const onShield = (x: number, y: number, m = 0, hill = false) => Math.abs(x) < (hill ? 12.5 : 8) + m && y > 19.5 - m;

export type Pt = [x: number, y: number];

/** One shape or line of a drawing, in the order they are printed. */
export interface Paint {
  d: string;
  fill?: string;
  stroke?: string;
  w?: number;
  /** Ends of a line: round by default. */
  cap?: "butt" | "round";
  /** A broken line: the lengths of its strokes and gaps. */
  dash?: string;
  o?: number;
}

/**
 * A shape drawn at 0, 0 (only M, L, C, Q and Z, with whole pairs of numbers), laid at x, y at scale s.
 * Never mirrored: two shapes turned opposite ways would cut a hole where they overlap in one path.
 */
export const place = (d: string, x: number, y: number, s = 1): string => d.replace(/(-?\d*\.?\d+)[ ,]+(-?\d*\.?\d+)/g, (_, a: string, b: string) => `${(x + s * +a).toFixed(1)} ${(y + s * +b).toFixed(1)}`);

export const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${(cx - rx).toFixed(1)} ${cy.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 1 ${(cx + rx).toFixed(1)} ${cy.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 1 ${(cx - rx).toFixed(1)} ${cy.toFixed(1)}Z`;
export const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

export const poly = (pts: Pt[]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

/** A closed, smooth outline through the points (Catmull-Rom). */
export function smooth(pts: Pt[]): string {
  const n = pts.length;
  const p = (i: number) => pts[((i % n) + n) % n];
  let d = `M${p(0)[0].toFixed(1)} ${p(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

/** An uneven round shape about cx, cy: `n` points at about r, each a little nearer or farther. */
export function blob(rnd: () => number, cx: number, cy: number, rx: number, ry = rx, n = 9, rough = 0.18): string {
  const turn = rnd() * Math.PI * 2;
  return smooth(
    Array.from({ length: n }, (_, i) => {
      const a = turn + (i / n) * Math.PI * 2;
      const k = 1 + (rnd() - 0.5) * 2 * rough;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as Pt;
    }),
  );
}

/**
 * Points spread over the tile, none nearer to another than `gap`: as many as fit, at most `n`.
 * `keep` says where one may land (by default: on the tile, clear of the shield).
 */
export function scatter(rnd: () => number, n: number, gap: number, keep: (x: number, y: number) => boolean = (x, y) => inHex(x, y, 3) && !onShield(x, y, 2)): Pt[] {
  const out: Pt[] = [];
  for (let tries = 0; tries < n * 30 && out.length < n; tries++) {
    const x = (rnd() * 2 - 1) * HALF;
    const y = (rnd() * 2 - 1) * R;
    if (keep(x, y) && out.every(([px, py]) => Math.hypot(px - x, py - y) >= gap)) out.push([x, y]);
  }
  return out;
}

/** Lines across a plot of land, `gap` apart, at `angle` degrees: its furrows. The plot has no dents. */
export function furrows(plot: Pt[], angle: number, gap: number, inset = 1.2): string {
  const a = (angle * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-dy, dx];
  const along = plot.map(([x, y]) => x * nx + y * ny);
  let d = "";
  for (let o = Math.min(...along) + gap / 2; o < Math.max(...along); o += gap) {
    // Where the line o lies inside the plot: between the crossings with its edges.
    const ts: number[] = [];
    plot.forEach(([x1, y1], i) => {
      const [x2, y2] = plot[(i + 1) % plot.length];
      const [s1, s2] = [x1 * nx + y1 * ny - o, x2 * nx + y2 * ny - o];
      if (s1 * s2 >= 0) return;
      const k = s1 / (s1 - s2);
      ts.push((x1 + (x2 - x1) * k) * dx + (y1 + (y2 - y1) * k) * dy);
    });
    if (ts.length < 2) continue;
    const [t0, t1] = [Math.min(...ts) + inset, Math.max(...ts) - inset];
    if (t1 - t0 < 2) continue;
    d += `M${(nx * o + dx * t0).toFixed(1)} ${(ny * o + dy * t0).toFixed(1)}L${(nx * o + dx * t1).toFixed(1)} ${(ny * o + dy * t1).toFixed(1)}`;
  }
  return d;
}

/** A point on the way from a to b. */
export const between = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Is the point inside this plot of land (which has no dents)? */
export function inside(plot: Pt[], x: number, y: number): boolean {
  let sign = 0;
  for (let i = 0; i < plot.length; i++) {
    const [x1, y1] = plot[i];
    const [x2, y2] = plot[(i + 1) % plot.length];
    const side = Math.sign((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1));
    if (side && sign && side !== sign) return false;
    sign = side || sign;
  }
  return true;
}

/** The broken ring of Amon Sul's watchtower, centred on its floor: wall stretches with breaches between them. */
export const RING = { cx: 0, cy: -3, rx: 20, ry: 7.8 };
/** One stretch of the ring wall from angle a0 to a1 (degrees, 0 at the right, 90 at the front), its top broken to heights h. */
export function ringWall(a0: number, a1: number, h: number[]): string {
  const n = h.length - 1;
  const pt = (i: number, up: number) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return `${(RING.cx + RING.rx * Math.cos(a)).toFixed(1)} ${(RING.cy + RING.ry * Math.sin(a) - up).toFixed(1)}`;
  };
  const base = h.map((_, i) => pt(i, 0));
  const top = h.map((up, i) => pt(i, up)).reverse();
  return `M${[...base, ...top].join("L")}Z`;
}
/** Behind the floor: the far side of the ring, its inner face in shadow. In front: the near side, lit. */
export const RING_BACK: [number, number, number[]][] = [
  [196, 236, [4, 5.5, 5, 3.5]],
  [250, 292, [4.5, 6, 5.5, 6.5, 4]],
];
export const RING_FRONT: [number, number, number[]][] = [
  [12, 60, [3, 4.5, 5, 4, 4.5]],
  [76, 124, [3.5, 5.5, 5, 6, 3.5]],
  [140, 172, [4.5, 4, 2.5]],
];
