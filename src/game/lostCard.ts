// How a unit that is hit loses its card: each kind of attack in its own way.
// Plain numbers in map units, the same for the flat map (AttackFx.tsx) and the
// 3D table (table3d.ts).

import { AttackEvent, Pt, Scene, Weapon, clamp, dropColour, ease, gentle, noise, styleOf, targetSide, weaponOf, wooden } from "./attackAnim";

/**
 * "tear": the card comes up and is torn in two; "strike": the blow knocks it
 * out of the unit, over and over, and it lands beside it; "burn": it comes up
 * and burns away; "pierce": the weapon goes through it and takes it down;
 * "blood": it is spattered and sinks back; "dust": it blows away in flakes.
 */
export type LostStyle = "tear" | "strike" | "burn" | "pierce" | "blood" | "dust";

/** Weapons decide it: axes cleave, spears, arrows and bolts pierce, stones knock away, fire burns. Wargs draw blood, the wizard's lightning burns and the Wraith's shriek blows the card to dust. */
export function lostStyle(e: AttackEvent): LostStyle {
  const weapon = weaponOf(e);
  if (weapon) return ({ axe: "tear", spear: "pierce", arrow: "pierce", bolt: "pierce", stone: "strike", fire: "burn", bullet: "pierce", shell: "burn" } as const)[weapon];
  if (styleOf(e) === "magic") return e.side === 0 ? "burn" : "dust";
  // Wood does not bleed: there the warg's teeth tear the card.
  return wooden(targetSide(e), e.target) ? "tear" : "blood";
}

/** From the moment the attack lands until the card is gone (seconds). */
export const LOST_LENGTH = 1.6;
/** A card that comes from the hand or the pile where it lay is on its way there this long after the attack lands (HitFx.tsx). */
export const FLY = 0.3;
/** One that comes up out of its unit is up after this long. */
const UP = 0.24;
/** So far to the side of the unit the card needs room (map units): a card that is struck lands beside it, and a Blast shows several side by side. */
export const lostReach = (e: AttackEvent) => (e.result !== "hit" ? 40 : lostStyle(e) === "strike" ? 84 : e.blast ? 56 : 40);
/** Half the width and height of a card (see LostCard). */
const [W, H] = [12, 16.5];
/** How large it hangs in the air, and how high. */
const SIZE = 1.9;
const HIGH = 50;
/** Where a card that comes from its hand or pile arrives: over its unit, to be read; or at the unit, for the blow that knocks it away. */
export const arrives = (e: AttackEvent) => (lostStyle(e) === "strike" ? { h: 6, size: 0.6 } : { h: HIGH, size: SIZE });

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
  /** What is drawn on it (or `under` it): a torn edge, the glow and soot of the fire, an arrow, blood. */
  edges: { poly: Poly; fill: string; opacity: number; under?: boolean }[];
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

const round = (x: number, y: number, r: number): Poly => Array.from({ length: 14 }, (_, i) => ({ x: x + r * Math.cos((i / 7) * Math.PI), y: y + r * Math.sin((i / 7) * Math.PI) }));
const onCard = (poly: Poly): Poly => poly.map((p) => ({ x: clamp(p.x, 0.5 - W, W - 0.5), y: clamp(p.y, 0.5 - H, H - 0.5) }));

/** A spear, arrow or bolt through the middle of the card, `back` short of its place. The head has come out behind the card. */
function pierced(weapon: Weapon | null, way: number, back: number): CardPart["edges"] {
  const [nx, ny] = [way * 0.88, 0.475];
  /** From along and across the arrow to the card. */
  const at = (points: [number, number][]): Poly => points.map(([u, v]) => ({ x: (u - back) * nx - v * ny, y: (u - back) * ny + v * nx }));
  const bar = (a: number, b: number, w: number) => at([[a, -w], [b, -w], [b, w], [a, w]]);
  const under = back <= 0;
  const [ink, wood] = ["#241a10", weapon === "bolt" ? "#8a5b38" : "#a8743a"];
  // A spear is long and bare, a bolt short and thick; arrows and bolts have feathers.
  const tail = weapon === "spear" ? -34 : weapon === "bolt" ? -15 : -22;
  const thick = weapon === "arrow" ? 1 : 1.4;
  return [
    { poly: bar(0, 17, 1.1 * thick), fill: ink, opacity: 1, under },
    { poly: bar(0, 17, 0.55 * thick), fill: wood, opacity: 1, under },
    { poly: at([[23.5, 0], [15.5, -3.4], [15.5, 3.4]]), fill: ink, opacity: 1, under },
    { poly: at([[22, 0], [16.2, -2.4], [16.2, 2.4]]), fill: "#d5dde2", opacity: 1, under },
    ...(under ? [{ poly: Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 8) * Math.PI) * (i % 2 ? 1.6 : 3.6 + noise(i) * 2), y: Math.sin((i / 8) * Math.PI) * (i % 2 ? 1.6 : 3.4 + noise(i + 4) * 2) })), fill: ink, opacity: 1 }] : []),
    { poly: bar(tail, 0.6, 1.1 * thick), fill: ink, opacity: 1 },
    { poly: bar(tail, 0.6, 0.55 * thick), fill: wood, opacity: 1 },
    ...(weapon === "spear" ? [] : [-1, 1]).map((s) => ({ poly: at([[tail - 2, 0], [tail - 4.5, s * 3.6], [tail + 3.5, s * 3.6], [tail + 6.5, 0]]), fill: s < 0 ? "#fffdf4" : "#e4d5ae", opacity: 1 })),
  ];
}

/** Where blood hits the card: place, size, when it lands (0 to 1), and how far it runs down. */
const SPLATS = [[-3, 0, 4.6, 0, 13], [6.5, -5, 2.9, 0.06, 16], [-8.5, -7, 2.1, 0.14, 12], [4, 7, 3.4, 0.24, 7], [9.5, 3, 1.7, 0.34, 10], [0.5, -10.5, 1.9, 0.44, 9]] as const;
function blood(t: number, fill: string): CardPart["edges"] {
  return SPLATS.flatMap(([x, y, r, late, run], i) => {
    const u = t - 0.24 - late;
    if (u <= 0) return [];
    const grown = r * ease(clamp(u / 0.1));
    const down = run * ease(clamp((u - 0.08) / 0.85));
    const w = r * 0.3;
    const specks = Array.from({ length: 5 }, (_, k) => {
      const a = noise(i * 7 + k) * 6.3;
      const far = grown * (1.25 + noise(i * 5 + k + 3) * 0.7);
      return round(x + Math.cos(a) * far, y + Math.sin(a) * far, grown * 0.2);
    });
    const drip: Poly[] = down > 0.3 ? [[{ x: x - w * 1.6, y }, { x: x + w * 1.6, y }, { x: x + w * 0.8, y: y + down }, { x: x - w * 0.8, y: y + down }], round(x, y + r * 0.6 + down * 0.9, w * 1.3)] : [];
    return [round(x, y, grown), ...specks, ...drip].map((poly) => ({ poly: onCard(poly), fill, opacity: 1 }));
  });
}

/** The card is blown away from the side the blow comes from: the ragged edge of what is left, for each height. */
const ragged = (p: number, y: number) => clamp(-W - 6 + p * (2 * W + 14) - y * 0.22 + (noise(Math.round(y * 2) + 60) - 0.5) * 5, -W, W);
const FLAKES = Array.from({ length: 44 }, (_, i) => ({ x: -W + 1 + ((i * 0.618) % 1) * (2 * W - 2), y: -H + 1.5 + noise(i + 2) * (2 * H - 3), r: 1.7 + noise(i + 90) * 1.5 }));

/**
 * The card the target of `e` loses, `since` seconds after the attack landed. `way`: which side the blow sends it, -1 or 1.
 * `flies`: it comes from where it lay, and is here once it has arrived; it is gone at the same moment.
 */
export function lostFrame(e: AttackEvent, since: number, way: number, flies = false): LostFrame {
  const kind = lostStyle(e);
  const f: LostFrame = { parts: [], sparks: [], shadow: null };
  /** From here on it is seen: one that is knocked away from the unit itself, the others where they hang. */
  const begins = kind === "strike" ? 0 : UP;
  const t = !flies || since < FLY ? since : begins + ((since - FLY) * (LOST_LENGTH - begins)) / (LOST_LENGTH - FLY);
  if (since < (flies ? FLY : 0) || t >= LOST_LENGTH) return f;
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
  const up = ease(clamp(t / UP));
  const card = { ...whole, h: 6 + (HIGH - 6) * up + 2 * clamp((t - UP) / 0.4), size: 0.45 + (SIZE - 0.45) * up, turn: -30 * (1 - up) };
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
  if (kind === "pierce") {
    const [hits, falls] = [0.5, 1.08];
    const u = t - hits;
    const back = u < 0 ? 75 * clamp(-u / 0.13) : 0;
    const jolt = u > 0 ? Math.exp(-7 * u) : 0;
    const fall = Math.max(0, t - falls);
    f.parts.push({
      ...card,
      x: way * (9 * jolt * Math.sin(Math.min(1, u * 14) * 1.6) + 3 * clamp(u / 0.2) + 40 * fall),
      h: card.h - 160 * fall * fall,
      turn: card.turn + way * (13 * jolt * Math.cos(u * 26) + 5 * clamp(u / 0.1) + 95 * fall),
      opacity: 1 - clamp((t - 1.35) / (LOST_LENGTH - 1.35)),
      edges: back < 75 ? pierced(weaponOf(e), way, back) : [],
    });
    for (let i = 0; i < 8 && u > 0; i++) {
      const q = clamp(u / (0.3 + noise(i) * 0.25));
      if (q < 1) f.sparks.push({ x: way * (6 + (10 + noise(i + 7) * 34) * ease(q)), y: 0, h: card.h - 6 + (noise(i + 17) - 0.5) * 46 * q - 20 * q * q, r: 1 + noise(i + 27), fill: "#fffdf4", opacity: 1 - q });
    }
    return f;
  }
  if (kind === "blood") {
    const sink = clamp((t - 1.2) / (LOST_LENGTH - 1.2));
    f.parts.push({ ...card, h: card.h - 34 * sink * sink, turn: card.turn + way * 7 * sink, size: card.size * (1 - 0.25 * sink), opacity: 1 - sink * sink, edges: blood(t, dropColour(targetSide(e), e.target)) });
    return f;
  }
  if (kind === "dust") {
    const [starts, ends] = [0.48, 1.25];
    const p = clamp((t - starts) / (ends - starts));
    /** Mirrored, so that it always blows away with the blow. */
    const line = Array.from({ length: 23 }, (_, i) => -H + (i / 22) * 2 * H).map((y) => ({ x: way * ragged(p, y), y }));
    if (p === 0) f.parts.push(card);
    else if (p < 1) f.parts.push({ ...card, poly: [...line, { x: way * W, y: H }, { x: way * W, y: -H }], edges: [] });
    for (const [i, { x, y, r }] of FLAKES.entries()) {
      // It comes loose as the edge passes it.
      const born = starts + ((x + W + 6 + y * 0.22) / (2 * W + 14)) * (ends - starts);
      const q = (t - born) / (0.4 + noise(i + 33) * 0.2);
      if (q <= 0 || q >= 1) continue;
      const c = { x: way * x, y };
      const turn = way * q * (120 + noise(i) * 260);
      const size = SIZE * (1 - 0.55 * q);
      const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
      // A flake turns round its own middle, not the card's.
      f.parts.push({
        ...card,
        x: way * (16 + 42 * noise(i + 12)) * q * q + way * 12 * q + SIZE * c.x - size * (c.x * cos - c.y * sin),
        h: card.h + (18 + 26 * noise(i + 21)) * q + Math.sin(q * 6 + i) * 3 - SIZE * c.y + size * (c.x * sin + c.y * cos),
        size,
        turn,
        opacity: 1 - q * q,
        poly: Array.from({ length: 5 }, (_, k) => ({ x: c.x + Math.cos(k * 1.257 + i) * r * (0.7 + noise(i + k) * 0.6), y: c.y + Math.sin(k * 1.257 + i) * r * (0.7 + noise(i + k + 5) * 0.6) })),
      });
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
  const end = T[i].x + away * lostReach(fight.events[i]);
  const way = width !== Infinity && (end < 0 || end > width) ? -away : away;
  if (hit.length < 2) return { x: 0, way };
  const byPlace = [...hit].sort((a, b) => T[a].x - T[b].x);
  const mid = hit.reduce((sum, k) => sum + T[k].x, 0) / hit.length;
  const place = byPlace.indexOf(i) - (hit.length - 1) / 2;
  return { x: lostStyle(fight.events[i]) === "strike" ? 0 : mid + place * 52 - T[i].x, way: place ? Math.sign(place) : n % 2 ? -1 : 1 };
}
