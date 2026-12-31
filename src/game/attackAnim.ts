// What an attack looks like at each moment: where everything that flies is,
// and how attacker and target move. Plain numbers in map units, the same for
// the flat map (AttackFx.tsx) and the 3D table (table3d.ts).
//
// One die that hits is enough: the attack lands as the first of them lies still, while the dice after it roll out. A miss
// waits for the last die.

import { Side, UnitId, UnitKind, isGiant, kindOf } from "./engine/data";
import { type GameEvent, type GameState, isHit } from "./engine/engine";
import { theWorld } from "./world";

export type AttackEvent = Extract<GameEvent, { kind: "attack" }> & { n: number };

/** The first die rolls this long (seconds) before it lies still: an attack with one die lands then. */
export const DICE_ROLL = 0.9;
/** Every further die lies still this much later, so that they are read one after the other. */
export const DICE_STEP = 0.28;
/** A die comes down on the table this many times as it rolls, counting where it comes to rest. */
export const HOPS = 4;
/**
 * How high a die is on its way (0 on the table, 1 as high as it comes), `p` from 0 where it is thrown to 1 where it lies.
 * It is on the table at each of `touches`: there it is heard (voices.ts).
 */
export const hop = (p: number) => Math.abs(Math.cos(p * Math.PI * (HOPS - 0.5))) * (1 - p) ** 1.4;
/** When a die that lies still after `rest` seconds touches the table before that (seconds after it is thrown). */
export const touches = (rest: number) => Array.from({ length: HOPS - 1 }, (_, k) => ((k + 0.5) / (HOPS - 0.5)) * rest);
type Rolled = { rolls: number[]; need: number };
/** Which die decides an attack: the first that hits, or without one the last. */
export const decider = (e: Rolled) => {
  const hit = e.rolls.findIndex((r) => isHit(r, e.need));
  return hit < 0 ? Math.max(0, e.rolls.length - 1) : hit;
};
/** When the attack is decided (seconds after its dice are thrown): then the message says what came of it. */
export const decidedAt = (e: Rolled) => DICE_ROLL + decider(e) * DICE_STEP;
/** How much later (seconds) than DICE_ROLL an attack lands, and is over: for the dice before the one that decides it. */
export const lateBy = (events: Rolled[]) => Math.max(0, ...events.map((e) => decidedAt(e) - DICE_ROLL));
/** An attack is over: a beaten unit is off the board (offBoard.ts), and a lost card is gone (lostCard.ts). */
export const ATTACK_END = 2.5;

/** An attack being played out: one, or for a Blast one on every unit of the hex. */
export interface Fight {
  /** Changes with every attack. */
  id: number;
  /** The number of the last event it led to. */
  count: number;
  /** When what flies sets off (performance.now()), so that it lands `lateBy` after the first die lies still. */
  start: number;
  /** The battle as it was before the attack: the map shows it until the attack lands. */
  before: GameState;
  events: AttackEvent[];
}

/** Every time an attack plays out has its own number, also the same attack seen again in Analyse. */
let plays = 0;

/**
 * The attack that led from one position to the next, if that is what happened:
 * the new position must follow directly on the old one (not a jump in Analyse,
 * another battle, or an online battle in which more happened meanwhile).
 */
export function fightBetween(before: GameState, after: GameState, now: number): Fight | null {
  if (before.scenarioId !== after.scenarioId || after.events[0]?.n !== before.eventCount + 1) return null;
  const events = after.events.filter((e): e is AttackEvent => e.kind === "attack");
  if (!events.length) return null;
  // All units involved stand where the attack found them: a routed unit may have come back to its camp in the same action.
  const at = new Map(events.flatMap((e) => [[unitKey(e.side, e.unit), e.from] as const, [unitKey(targetSide(e), e.target), e.to] as const]));
  const moved = before.units.some((u) => (at.get(unitKey(u.side, u.id)) ?? u.hex) !== u.hex);
  const stood = moved ? { ...before, units: before.units.map((u) => ({ ...u, hex: at.get(unitKey(u.side, u.id)) ?? u.hex })) } : before;
  return { id: ++plays, count: after.eventCount, start: now + lateBy(events) * 1000, before: stood, events };
}

export const targetSide = (e: AttackEvent): Side => e.targetSide ?? ((1 - e.side) as Side);

export type Weapon = "spear" | "arrow" | "bolt" | "axe" | "stone" | "fire" | "bullet" | "shell";
/** A large one: it grows as it comes nearer, and its shadow is as large. */
export const isBig = (w: Weapon) => w === "stone" || w === "fire" || w === "shell";
/** What comes to rest beside its target when it misses; the others are gone when they land. */
const sticks = (w: Weapon) => !isBig(w) && w !== "bullet";
type Style = "strike" | "ambush" | "volley" | "storm" | "magic" | "hurl" | "boulder";

const STYLE: Record<UnitKind, Style> = { rifles: "strike", pathfinder: "ambush", heavy: "volley", marksman: "magic", mortar: "hurl", giantLight: "boulder", giantHeavy: "boulder" };
export const in1944 = () => theWorld() === "ww2";
export const styleOf = (e: AttackEvent): Style =>
  in1944() ? (e.blast ? "hurl" : isGiant(e.unit) && !e.suppress ? "boulder" : e.suppress ? "storm" : "volley") : isElephant(e.side, e.unit) ? (e.suppress ? "magic" : "ambush") : e.blast ? "hurl" : e.suppress ? "storm" : STYLE[kindOf(e.unit)] ?? "strike";
/** The one giant of the Roman world that is alive: it runs up and tramples, and its trumpeting goes over the map in rings. */
export const isElephant = (side: Side, id: UnitId) => side === 1 && id === "giantLight" && theWorld() === "roman";

/** What an attack throws or shoots; null for teeth and magic. */
export const weaponOf = (e: AttackEvent): Weapon | null => salvoOf(e)?.weapon ?? null;

export interface Salvo {
  n: number;
  weapon: Weapon;
  /** When the first one leaves, and over how long the rest follow (seconds). */
  from: number;
  spread: number;
  /** How high they fly. */
  height: number;
}
/** What each side throws or shoots. The Rangers shoot low, the Shadow's wargs run up and bite, heroes use magic. */
const SALVO: Record<Style, [Salvo | null, Salvo | null]> = {
  strike: [
    { n: 1, weapon: "spear", from: 0.34, spread: 0, height: 24 },
    { n: 1, weapon: "axe", from: 0.34, spread: 0, height: 20 },
  ],
  ambush: [{ n: 2, weapon: "arrow", from: 0.5, spread: 0.1, height: 7 }, null],
  volley: [
    { n: 5, weapon: "arrow", from: 0.3, spread: 0.16, height: 52 },
    { n: 4, weapon: "bolt", from: 0.52, spread: 0.12, height: 8 },
  ],
  storm: [
    { n: 16, weapon: "arrow", from: 0.16, spread: 0.3, height: 78 },
    { n: 14, weapon: "bolt", from: 0.24, spread: 0.3, height: 40 },
  ],
  magic: [null, null],
  hurl: [
    { n: 1, weapon: "stone", from: 0.36, spread: 0, height: 120 },
    { n: 1, weapon: "fire", from: 0.36, spread: 0, height: 110 },
  ],
  // Ents and trolls alike throw rocks, flatter than an engine does.
  boulder: [
    { n: 1, weapon: "stone", from: 0.36, spread: 0, height: 60 },
    { n: 1, weapon: "stone", from: 0.36, spread: 0, height: 60 },
  ],
};

/** In 1944 both sides have the same: bullets, flat and one after the other, and shells. */
const FIRE: Record<UnitKind, Salvo> = {
  rifles: { n: 2, weapon: "bullet", from: 0.42, spread: 0.2, height: 2 },
  pathfinder: { n: 2, weapon: "bullet", from: 0.5, spread: 0.14, height: 2 },
  heavy: { n: 5, weapon: "bullet", from: 0.3, spread: 0.3, height: 2 },
  marksman: { n: 1, weapon: "bullet", from: 0.62, spread: 0, height: 1 },
  mortar: { n: 1, weapon: "shell", from: 0.36, spread: 0, height: 130 },
  giantLight: { n: 1, weapon: "shell", from: 0.52, spread: 0, height: 5 },
  giantHeavy: { n: 1, weapon: "shell", from: 0.52, spread: 0, height: 5 },
};
/** Suppress: a long burst. */
const BURST: Salvo = { n: 14, weapon: "bullet", from: 0.14, spread: 0.42, height: 3 };

/** What an attack throws or shoots, how many and when: null for teeth and magic. The legionaries throw no axe but a spear. */
export function salvoOf(e: AttackEvent): Salvo | null {
  if (in1944()) return e.suppress ? BURST : FIRE[kindOf(e.unit)];
  const salvo = SALVO[styleOf(e)][e.side];
  return salvo?.weapon === "axe" && theWorld() === "roman" ? { ...salvo, weapon: "spear" } : salvo;
}

export interface Pt {
  x: number;
  y: number;
}

export interface Shot extends Pt {
  weapon: Weapon;
  /** Height above the map. */
  h: number;
  /** Which way it flies. */
  vx: number;
  vy: number;
  vh: number;
  /** Turned this far (degrees), for what tumbles through the air instead of pointing where it goes. */
  spin: number | null;
  opacity: number;
}

export interface Frame {
  shots: Shot[];
  attacker: { dx: number; dy: number };
  target: { dx: number; dy: number; flash: number };
  /** The wizard's lightning: 0, or which of its shapes shows. */
  bolt: number;
  /** Light gathering round a hero, 0 to 1. */
  glow: number;
  /** Dark waves of the Wraith's shriek. */
  rings: (Pt & { r: number; opacity: number })[];
  /** Each from 0 to 1 while it lasts. */
  dust: number;
  shield: number;
  /** Blood, or splinters from a siege engine or an Ent. */
  drops: (Pt & { h: number; r: number })[];
  stains: (Pt & { r: number })[];
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (v: number) => 1 - (1 - v) ** 3;
/** Starts and stops gently, from 0 to 1. */
export const gentle = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
/** A fixed scatter: the same number for the same i, between 0 and 1. */
export const noise = (i: number) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5;
  return v - Math.floor(v);
};

/** The attack `e` at t seconds; A and T are where attacker and target stand on the map. */
export function attackFrame(e: AttackEvent, t: number, A: Pt, T: Pt): Frame {
  const style = styleOf(e);
  const [dx, dy] = [T.x - A.x, T.y - A.y];
  const len = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [dx / len, dy / len];
  const miss = e.result === "miss";
  /** Time since it landed. */
  const u = t - DICE_ROLL;
  const f: Frame = { shots: [], attacker: { dx: 0, dy: 0 }, target: { dx: 0, dy: 0, flash: 0 }, bolt: 0, glow: 0, rings: [], dust: 0, shield: 0, drops: [], stains: [] };

  const salvo = salvoOf(e);
  if (salvo) f.shots = shotsAt(salvo, t, A, { x: dx, y: dy }, miss);

  // The attacker's own move.
  if (style === "ambush" && e.side === 1) {
    // The warg runs up to its prey, bites and comes back, in leaps.
    const reach = Math.max(0, len - 30);
    const g = t < DICE_ROLL ? ease(clamp((t - 0.3) / 0.6)) : 1 - ease(clamp(u / 0.5));
    const leap = g > 0.02 && g < 0.98 ? Math.abs(Math.sin(t * 13)) * 5 : 0;
    f.attacker = { dx: nx * reach * g, dy: ny * reach * g - leap };
  } else if (style === "strike") {
    // A step back, then a lunge with the throw.
    const g = t < 0.34 ? -0.4 * Math.sin(clamp(t / 0.34) * Math.PI) : 1 - clamp((t - 0.34) / 0.4);
    f.attacker = { dx: nx * 9 * g, dy: ny * 9 * g };
  } else if (style !== "magic") {
    const g = 3 * Math.sin(clamp((t - 0.3) / 0.25) * Math.PI);
    f.attacker = { dx: -nx * g, dy: -ny * g };
  } else {
    f.glow = t < DICE_ROLL ? clamp(t / 0.75) : 1 - clamp(u / 0.3);
    if (e.side === 0 && u > -0.06 && u < 0.24) f.bolt = 1 + Math.floor((u + 0.06) / 0.075);
    if (e.side === 1)
      for (let i = 0; i < 4; i++) {
        const q = clamp((t - 0.3 - i * 0.09) / 0.55);
        if (q > 0 && q < 1) f.rings.push({ x: A.x + dx * q, y: A.y + dy * q, r: 7 + q * 20, opacity: Math.sin(q * Math.PI) });
      }
  }
  if (u < 0) return f;

  // It lands.
  if (style === "hurl" || style === "boulder") f.dust = clamp(u / 0.55);
  if (miss) {
    f.target.dx = Math.sin(clamp(u / 0.35) * Math.PI) * 7;
    return f;
  }
  f.target.flash = 1 - clamp(u / 0.18);
  const kick = Math.sin(clamp(u / 0.3) * Math.PI) * 6;
  f.target.dx = nx * kick;
  f.target.dy = ny * kick;
  if (e.result === "cover") {
    f.shield = clamp(u / 0.3);
    return f;
  }
  bleed(f, clamp(u / 0.5, 0.01), Math.atan2(ny, nx), T, wooden(targetSide(e), e.target));
  return f;
}

function shotsAt({ n, weapon, from, spread, height }: Salvo, t: number, A: Pt, way: Pt, miss: boolean): Shot[] {
  const out: Shot[] = [];
  const hail = n > 5;
  for (let i = 0; i < n; i++) {
    const part = n > 1 ? i / (n - 1) : 0;
    const leaves = from + part * spread;
    const lands = DICE_ROLL - (n > 1 ? (1 - part) * spread * 0.5 : 0) + (hail ? noise(i) * 0.12 : 0);
    if (t < leaves) continue;
    const wide = hail ? 26 : 12;
    const off = n > 1 ? { x: (noise(i) - 0.5) * wide * 1.6, y: (noise(i + 9) - 0.5) * wide } : { x: 0, y: 0 };
    // What misses stays in the ground beside the target.
    const stuck = miss || (hail && i % 3 > 0);
    if (stuck) {
      off.x += (i % 2 ? 1 : -1) * (hail ? 4 : 19);
      off.y += 9;
    }
    const q = clamp((t - leaves) / (lands - leaves));
    if (q >= 1 && (!stuck || !sticks(weapon))) continue;
    const at = (p: number) => ({ x: A.x + (way.x + off.x) * p, y: A.y + (way.y + off.y) * p, h: 4 * height * p * (1 - p) + 18 * (1 - p) + (stuck ? 1 : 12) * p });
    const [pos, was] = [at(q), at(q - 0.02)];
    out.push({
      weapon,
      ...pos,
      vx: pos.x - was.x,
      vy: pos.y - was.y,
      vh: pos.h - was.h,
      spin: weapon === "axe" ? q * 1080 : weapon === "stone" ? q * 400 : null,
      opacity: 1 - clamp((t - DICE_ROLL - 0.4) / 0.2),
    });
  }
  return out;
}

/** Drops thrown away from the attacker (b: how far along, 0 to 1), and the stains they leave; splinters leave none. */
function bleed(f: Frame, b: number, way: number, T: Pt, wood: boolean) {
  for (let i = 0; i < 16; i++) {
    const g = way + (noise(i + 40) - 0.5) * 3.6;
    const far = 18 + noise(i + 60) * 24;
    const q = Math.min(1, b / (0.55 + noise(i + 80) * 0.45));
    const r = 1.5 + noise(i + 20) * 1.9;
    const at = { x: T.x + Math.cos(g) * far * ease(q), y: T.y + 4 + Math.sin(g) * far * 0.8 * ease(q) };
    if (q < 1) f.drops.push({ ...at, h: 8 + 120 * noise(i + 5) * q * (1 - q) + 4 * (1 - q), r });
    else if (!wood) f.stains.push({ ...at, r: r * 1.5 });
  }
  if (wood) return;
  // The pool under the unit itself.
  for (let i = 0; i < 4; i++) f.stains.push({ x: T.x + Math.cos(way) * 15 + (noise(i + 3) - 0.5) * 26, y: T.y + 8 + Math.sin(way) * 17 + (noise(i + 13) - 0.5) * 9, r: (4 + noise(i + 23) * 4) * ease(b) });
}

/** Siege engines, Ents, the towers of the Roman world and the tanks of 1944 splinter instead of bleeding. */
export const wooden = (side: Side, id: UnitId) => kindOf(id) === "mortar" || (isGiant(id) && (side === 0 || in1944() || (theWorld() === "roman" && !isElephant(side, id))));

/** Whether the attack lands in flames: the Shadow's do, but not a troll's rock; and in 1944 every shell. */
export const fiery = (e: AttackEvent) => in1944() || (e.side === 1 && styleOf(e) !== "boulder");

/** What flies off a unit that is hit: blood (orc blood is darker), or splinters of an engine, an Ent or a tank. */
export const dropColour = (side: Side, id: UnitId) => (wooden(side, id) ? (in1944() ? "#565b5e" : "#8a5b38") : side === 0 || theWorld() !== "middleEarth" ? "#b01018" : "#650b10");

/** Where a card lay that a hit takes: with the player at this screen (`mine`) or the enemy, in the hand or on which pile. */
export interface Lay {
  mine: boolean;
  pile: "hand" | "discard" | "deck";
  /** Its own number, to find it in the hand. */
  id: number;
}

/** Where a fight takes place on the map. */
export interface Scene {
  fight: Fight;
  A: Pt;
  /** Where the unit of each event stands. */
  T: Pt[];
  /** How large the counter of each of them is there: smaller on a crowded hex. */
  S: number[];
  /** How wide the map is. */
  W: number;
  /**
   * Where the card that each event takes lay: it comes from there (HitFx.tsx). Null where none is taken, and left out in
   * History, where no hand and piles of that moment are on screen: there it comes up out of its unit.
   */
  lay?: (Lay | null)[];
}

export const unitKey = (side: Side, id: UnitId) => `${side}-${id}`;

/** Points along the lightning from a to b; `shape` picks one of its jagged forms. */
export function boltPath(a: Pt, b: Pt, shape: number): Pt[] {
  return Array.from({ length: 8 }, (_, i) => {
    const inner = i > 0 && i < 7;
    return { x: a.x + ((b.x - a.x) * i) / 7 + (inner ? (noise(i + shape * 13) - 0.5) * 24 : 0), y: a.y + ((b.y - a.y) * i) / 7 + (inner ? (noise(i * 3 + shape) - 0.5) * 8 : 0) };
  });
}
