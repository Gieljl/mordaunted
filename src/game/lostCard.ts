// How a unit that is hit loses its card, in three styles. Plain numbers in map
// units, the same for the flat map (AttackFx.tsx) and the 3D table (table3d.ts).

import { Pt, Scene, clamp, ease, gentle, noise } from "./attackAnim";

/**
 * "tear": the card comes up and is torn in two; "strike": the blow knocks it
 * out of the unit, over and over, and it lands beside it; "burn": it comes up
 * and burns away. "now": as it was before these.
 */
export type LostStyle = "now" | "tear" | "strike" | "burn";
let style: LostStyle = "tear";
export const lostStyle = () => style;
export const setLostStyle = (next: LostStyle) => void (style = next);

/** From the moment the attack lands until the card is gone (seconds). */
export const LOST_LENGTH = 1.6;
/** So far to the side of the unit the card needs room (map units): a card that is struck lands beside it. */
export const lostReach = () => (style === "strike" ? 84 : 40);
/** Half the width and height of a card (see LostCard). */
const [W, H] = [12, 16.5];
/** How large it hangs in the air, and how high. */
const SIZE = 1.9;
const HIGH = 50;

/** A shape on the card, in the card's own measures (y down). */
type Poly = Pt[];

/** The card, or the piece of it that is left. */
export interface CardPart {
  /** From the unit's place: to the right, down the map, and above it. */
  x: number;
  y: number;
  h: number;
  size: number;
  /** Turned (degrees), and turned over: 1 face up, 0 edge on, below 0 the back shows. */
  turn: number;
  face: number;
  opacity: number;
  /** It lies on the table instead of hanging in the air. */
  flat: boolean;
  /** What is left of it; null for the whole card. */
  poly: Poly | null;
  /** The paper's torn edge, or the glow and soot of the fire. */
  edges: { poly: Poly; fill: string; opacity: number }[];
}

export interface LostFrame {
  parts: CardPart[];
  /** Sparks and ash, as parts: right, down the map, above it. */
  sparks: (Pt & { h: number; r: number; fill: string; opacity: number })[];
  /** Its shadow on the table while it flies. */
  shadow: (Pt & { r: number; opacity: number }) | null;
}

/** The line it tears along, from top to bottom. */
const TEAR: Pt[] = Array.from({ length: 12 }, (_, i) => ({ x: 2.6 - (i / 11) * 5 + (i % 2 ? 1 : -1) * (0.5 + noise(i + 3) * 1.1), y: -H + (i / 11) * 2 * H }));
const HALVES = [-1, 1].map((s) => {
  const inner = TEAR.map((p, i) => ({ x: p.x + s * (0.8 + noise(i + 30) * 0.9), y: p.y }));
  return {
    s,
    poly: [...TEAR, { x: s * W, y: H }, { x: s * W, y: -H }],
    edge: { poly: [...TEAR, ...inner.reverse()], fill: "#fffdf4", opacity: 1 },
  };
});

/** How far the fire has come at each place along the card (p: 0 to 1), and the soot and glow before it. */
function burnt(p: number, t: number) {
  const front = (x: number, ahead: number) => clamp(H + 5 - p * (2 * H + 12) + x * 0.32 + Math.sin(x * 0.55 + 2) * 1.6 + Math.sin(x * 1.7 + t * 7) * 0.6 - ahead, -H, H);
  const xs = Array.from({ length: 17 }, (_, i) => -W + (i / 16) * 2 * W);
  const line = (ahead: number) => xs.map((x) => ({ x, y: front(x, ahead) }));
  const strip = (from: number, to: number) => [...line(from), ...line(to).reverse()];
  return {
    front,
    poly: [{ x: -W, y: -H }, ...line(0), { x: W, y: -H }],
    edges: [
      { poly: strip(0, 6), fill: "#6b3d17", opacity: 0.45 },
      { poly: strip(0, 3.4), fill: "#1d120a", opacity: 0.85 },
      { poly: strip(0, 1.5), fill: "#ff7a1a", opacity: 1 },
      { poly: strip(0, 0.6), fill: "#ffe27a", opacity: 1 },
    ],
  };
}

/** The card `t` seconds after the attack landed. `way`: which side the blow sends it, -1 or 1. */
export function lostFrame(kind: LostStyle, t: number, way: number): LostFrame {
  const f: LostFrame = { parts: [], sparks: [], shadow: null };
  if (t < 0 || t >= LOST_LENGTH) return f;
  const whole: CardPart = { x: 0, y: 0, h: 0, size: SIZE, turn: 0, face: 1, opacity: 1, flat: false, poly: null, edges: [] };

  if (kind === "strike") {
    const [land, rest] = [0.6, 0.78];
    const p = clamp(t / land);
    const hop = clamp((t - land) / (rest - land));
    const x = way * (47 * p + 5 * ease(hop));
    const y = 14 * p;
    const h = t < land ? 6 + 66 * 4 * p * (1 - p) * (1 - 0.25 * p) - 6 * p : 7 * 4 * hop * (1 - hop);
    const gone = 1 - clamp((t - 1.35) / (LOST_LENGTH - 1.35));
    f.parts.push({ ...whole, x, y, h, size: 0.6 + 1.05 * ease(clamp(t / 0.3)), turn: way * (p * 360 + 8 * ease(hop)), face: Math.cos(p * 2 * Math.PI), opacity: gone, flat: t >= land });
    f.shadow = { x, y: y + 4, r: 17, opacity: 0.35 * (1 - h / 110) * gone };
    return f;
  }

  // The others come up out of the unit first, and hang there to be read.
  const up = ease(clamp(t / 0.24));
  const card = { ...whole, h: 6 + (HIGH - 6) * up + 2 * clamp((t - 0.24) / 0.4), size: 0.45 + (SIZE - 0.45) * up, turn: -30 * (1 - up) };
  if (kind === "tear") {
    const [from, loose] = [0.62, 0.82];
    if (t < from) {
      // It trembles just before it gives way.
      f.parts.push({ ...card, turn: card.turn + (t > 0.48 ? Math.sin(t * 90) * 1.6 : 0) });
      return f;
    }
    const open = gentle(clamp((t - from) / (loose - from)));
    const fall = Math.max(0, t - loose);
    for (const { s, poly, edge } of HALVES)
      f.parts.push({
        ...card,
        x: s * (4 * open + 34 * fall + 5 * Math.sin(fall * 9)),
        h: card.h - 95 * fall * fall,
        turn: s * (9 * open + 75 * fall),
        opacity: 1 - clamp((t - 1.25) / (LOST_LENGTH - 1.25)),
        poly,
        edges: [edge],
      });
    for (let i = 0; i < 9; i++) {
      const q = clamp((t - from - 0.05 - noise(i) * 0.12) / 0.6);
      if (q > 0 && q < 1) f.sparks.push({ x: (noise(i + 7) - 0.5) * 60 * ease(q), y: 0, h: card.h + (noise(i + 17) - 0.4) * 50 - 34 * q * q, r: 1 + noise(i + 27) * 1.2, fill: "#fffdf4", opacity: 1 - q });
    }
    return f;
  }
  // The fire eats it from one corner of the bottom to the other corner of the top.
  const [from, to] = [0.42, 1.36];
  const p = clamp((t - from) / (to - from));
  const fire = burnt(p, t);
  if (p < 1) f.parts.push(p > 0 ? { ...card, poly: fire.poly, edges: fire.edges } : card);
  for (let i = 0; i < 30; i++) {
    const born = from + 0.06 + (i / 30) * (to - from - 0.06);
    const q = (t - born) / (0.35 + noise(i) * 0.3);
    if (q <= 0 || q >= 1) continue;
    const x = (noise(i + 11) - 0.5) * 2 * W;
    const y = burnt((born - from) / (to - from), born).front(x, 0);
    const ash = i % 3 === 0;
    f.sparks.push({ x: x * SIZE + Math.sin(q * 5 + i) * 5, y: 0, h: HIGH - y * SIZE + 30 * q, r: (ash ? 1.7 : 1.3) * (1 - 0.5 * q) + noise(i + 5) * 0.7, fill: ash ? "#4a4038" : i % 2 ? "#ff7a1a" : "#ffd23e", opacity: 1 - q * q });
  }
  return f;
}

/** On the table everything in the air hangs higher, so that at a slant the unit still shows below its card. */
export const TABLE_HIGHER = 1.35;

/**
 * Where the card of event i goes: `x` moves it aside, so that the cards of
 * several units hit by one Blast stay clear of each other, and `way` is the
 * side a blow sends it.
 */
export function cardSpot({ fight, A, T, W: width }: Scene, i: number): { x: number; way: number } {
  const hit = fight.events.flatMap((e, k) => (e.result === "hit" ? [k] : []));
  const n = hit.indexOf(i);
  // Away from the attacker, unless it would land off the map.
  const away = T[i].x < A.x ? -1 : 1;
  const end = T[i].x + away * lostReach();
  const way = width !== Infinity && (end < 0 || end > width) ? -away : away;
  if (hit.length < 2) return { x: 0, way };
  const byPlace = [...hit].sort((a, b) => T[a].x - T[b].x);
  const mid = hit.reduce((sum, k) => sum + T[k].x, 0) / hit.length;
  const place = byPlace.indexOf(i) - (hit.length - 1) / 2;
  return { x: mid + place * 52 - T[i].x, way: place ? Math.sign(place) : n % 2 ? -1 : 1 };
}
