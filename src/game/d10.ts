// A ten-sided die as a thing: its ten kites in space, turned as it rolls, and
// drawn as the print has them. Plain numbers; Die.tsx draws them.

type V3 = [number, number, number];
/** A turn of the die, as three rows. */
export type Turn = [V3, V3, V3];

const RAD = Math.PI / 180;
/** Half its height, with its waist as 1; the zigzag of the waist follows from it, or the kites would not be flat. */
const TIP = 1.12;
const ZIG = (TIP * (1 - Math.cos(36 * RAD))) / (1 + Math.cos(36 * RAD));

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const waist = (k: number): V3 => [Math.cos(k * 36 * RAD), Math.sin(k * 36 * RAD), k % 2 ? ZIG : -ZIG];

interface Face {
  corners: V3[];
  /** The middle of its number, which way is out of the die, and which way the number runs and stands. */
  mid: V3;
  out: V3;
  right: V3;
  up: V3;
}
/** Five kites round the top (even corners of the waist), five round the bottom. */
const FACES: Face[] = Array.from({ length: 10 }, (_, i) => {
  const top = i < 5;
  const k = top ? i * 2 : (i - 5) * 2 + 1;
  const tip: V3 = [0, 0, top ? TIP : -TIP];
  const corners = [tip, waist(k + 9), waist(k), waist(k + 1)].map((c) => c);
  const foot = corners[2];
  let out = unit(cross(less(corners[1], tip), less(corners[3], tip)));
  if (dot(out, foot) < 0) out = [-out[0], -out[1], -out[2]];
  // The number stands with its head to the tip of the die.
  const up = unit(less(tip, foot));
  const at = 0.54;
  const mid: V3 = [tip[0] + (foot[0] - tip[0]) * at, tip[1] + (foot[1] - tip[1]) * at, tip[2] + (foot[2] - tip[2]) * at];
  return { corners, mid, out, up, right: cross(up, out) };
});
/** Which number is on which face: opposite faces make nine, as on a real one. */
const NUMBERS = [0, 8, 4, 2, 6, 3, 9, 5, 7, 1];

/** Turned `angle` (radians) round an axis. */
export function turned(axis: V3, angle: number): Turn {
  const [x, y, z] = unit(axis);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const d = 1 - c;
  return [
    [c + x * x * d, x * y * d - z * s, x * z * d + y * s],
    [y * x * d + z * s, c + y * y * d, y * z * d - x * s],
    [z * x * d - y * s, z * y * d + x * s, c + z * z * d],
  ];
}
const by = (m: Turn, v: V3): V3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const after = (second: Turn, first: Turn): Turn => {
  const col = (i: number): V3 => [first[0][i], first[1][i], first[2][i]];
  return second.map((row) => [dot(row, col(0)), dot(row, col(1)), dot(row, col(2))]) as Turn;
};

/** How it lies with `value` up: straight to the eye, but for a little lean, so that its other sides show. */
export function lying(value: number, twist = 0): Turn {
  const f = FACES[NUMBERS.indexOf(value)];
  return after(turned([0, 0, 1], twist), after(turned([1, 0, 0], -0.16), [f.right, f.up, f.out]));
}

export interface DrawnFace {
  value: number;
  /** The corners, the middle of the die at 0,0 and its waist at 1; down is positive, as in a drawing. */
  points: [number, number][];
  /** How much light falls on it: 0 (none) to 3. */
  light: 0 | 1 | 2 | 3;
  /** The number on it, as the matrix of an SVG transform. */
  text: string;
  /** It faces the eye so little that its number cannot be read. */
  edge: boolean;
}
const LIGHT = unit([-0.42, 0.62, 0.75]);

/** The faces that are in sight. */
export function facesOf(turn: Turn): DrawnFace[] {
  return FACES.flatMap((f, i) => {
    const out = by(turn, f.out);
    if (out[2] <= 0.02) return [];
    const [r, u, m] = [by(turn, f.right), by(turn, f.up), by(turn, f.mid)];
    const shine = dot(out, LIGHT);
    return [
      {
        value: NUMBERS[i],
        points: f.corners.map((c) => by(turn, c)).map(([x, y]) => [x, -y] as [number, number]),
        light: shine > 0.72 ? 3 : shine > 0.42 ? 2 : shine > 0.1 ? 1 : 0,
        text: [r[0], -r[1], -u[0], u[1], m[0], -m[1]].map((n) => n.toFixed(3)).join(" "),
        edge: out[2] < 0.3,
      },
    ];
  });
}
