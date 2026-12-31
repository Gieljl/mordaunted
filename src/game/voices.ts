// What a unit sounds like: on the move, and as it attacks. Which sound belongs
// to it follows from what the screen shows of it in the world chosen
// (attackAnim.ts), and when it sounds from the times of that animation: one
// sound for every die that touches the table, for what leaves the attacker, for
// what lands, and for a counter that is flung off the board.
//
// Every world has every sound, and none of another age: worlds.test.tsx fails on
// a bow in 1944 or a rifle in Middle-earth.

import { type AttackEvent, DICE_ROLL, DICE_STEP, type Weapon, decider, in1944, isBig, isElephant, lateBy, salvoOf, styleOf, targetSide, touches, wooden } from "./attackAnim";
import { type Side, type UnitId, isGiant, kindOf } from "./engine/data";
import { isHit } from "./engine/engine";
import { FLUNG, OFF_LENGTH, TIP } from "./offBoard";
import type { Sfx } from "./sounds";
import { theWorld } from "./world";

/** A sound, when it starts (seconds), and how loud it is beside its usual level (1). */
export type Cue = [sfx: Sfx, at: number, level?: number];

/** What of an attack is seen on this device: without it the sound does not wait for it. */
export interface Seen {
  /** The dice roll over the battlefield. Not where the device asks for no movement: there they lie at once. */
  rolls: boolean;
  /** The attack is played out on the map: what is thrown flies, a beaten unit is flung off the board, a banner goes up. */
  plays: boolean;
}
export const ALL: Seen = { rolls: true, plays: true };

/** A unit on the move: boots, the feet of a giant, wheels or tracks. */
export function moveSound(side: Side, unit: UnitId): Sfx {
  if (isGiant(unit)) return in1944() ? "tracks" : theWorld() === "roman" && !isElephant(side, unit) ? "wheels" : "stomp";
  return kindOf(unit) === "mortar" && !in1944() ? "wheels" : "march";
}

/** Of a volley no more than this many are heard apart. */
const MOST = 8;
/** A die after the one that decided the attack rolls out small and pale: so much softer too. */
const SPARE = 0.5;
/** Each next touch of the table is softer by this. */
const SOFTER = 0.72;
/** Dice of a Blast that touch the table at the same moment are heard this far apart (seconds), and its units after each other by so much. */
const APART = 0.03;
const NEXT_UNIT = 0.08;

type Shown = Pick<AttackEvent, "side" | "unit" | "target" | "suppress" | "blast" | "targetSide" | "result" | "rolls" | "need">;
const as = (e: Shown) => e as AttackEvent;
/** An attacker that runs up to its target: a warg, the elephant, the trackers of the legion. */
const runsUp = (e: Shown) => !salvoOf(as(e)) && styleOf(as(e)) === "ambush";
const lightning = (e: Shown) => styleOf(as(e)) === "magic" && e.side === 0;

/** What is heard as the attack sets off, on the attack's own clock: it lands at DICE_ROLL. */
function leaves(e: Shown): Cue[] {
  const salvo = salvoOf(as(e));
  const style = styleOf(as(e));
  const elephant = isElephant(e.side, e.unit);
  if (!salvo) {
    if (style === "magic") return e.side === 0 ? [["spell", 0.06]] : [[elephant ? "trumpet" : theWorld() === "roman" ? "omen" : "shriek", 0.26]];
    return [[elephant ? "stomp" : theWorld() === "roman" ? "charge" : "growl", 0.32]];
  }
  const { weapon, n, from, spread } = salvo;
  const count = Math.min(n, MOST);
  /** One for each that leaves, as far apart as they are seen to. */
  const each = (sfx: Sfx, level: number, last: Sfx = sfx): Cue[] => Array.from({ length: count }, (_, i) => [i === count - 1 ? last : sfx, from + (count > 1 ? (i / (count - 1)) * spread : 0), level]);
  /** A few together are each a little softer. */
  const level = count > 5 ? 0.5 : count > 2 ? 0.65 : count > 1 ? 0.8 : 1;
  const SOUND: Record<Weapon, () => Cue[]> = {
    // The sound of a throw swells: what is thrown leaves at its loudest.
    spear: () => [["throw", from - 0.07]],
    axe: () => [["throw", from - 0.07]],
    arrow: () => each("bow", level),
    bolt: () => each("crossbow", level),
    // A stone thrower strikes its stop 0.2 s into its sound: then the stone leaves.
    stone: () => (style === "hurl" ? [["sling", from - 0.2]] : [["heave", from - 0.14]]),
    fire: () => [["sling", from - 0.2], ["flame", from]],
    // The last shot of a burst is heard coming back over the field.
    bullet: () => (count > 2 ? each("rattle", count > 5 ? 0.8 : 1, "shot") : each("shot", level)),
    // A mortar's shell whistles down for half a second before it bursts; a tank fires flat.
    shell: () => (style === "hurl" ? [["tube", from], ["incoming", DICE_ROLL - 0.52]] : [["gun", from]]),
  };
  return SOUND[weapon]();
}

/** What it lands with, whatever it does to its target: once, also for all the units of a Blast. `hits`: it does something to one of them. */
function lands(e: Shown, hits: boolean): Cue[] {
  const weapon = salvoOf(as(e))?.weapon;
  if (weapon === "stone") return [[hits ? "crash" : "thud", 0]];
  if (weapon === "fire") return [[hits ? "crash" : "thud", 0], ["flame", 0, 0.7]];
  if (weapon === "shell") return [["blast", 0, hits ? 1 : 0.6]];
  if (lightning(e)) return [["thunder", 0, hits ? 1 : 0.6]];
  if (runsUp(e) && theWorld() !== "roman") return [["bite", 0]];
  if (runsUp(e) && isElephant(e.side, e.unit)) return [["thud", 0]];
  return [];
}

/** What it does to one unit. */
function done(e: Shown): Cue[] {
  const weapon = salvoOf(as(e))?.weapon;
  /** What lands with a sound of its own: the unit is heard under it. */
  const loud = (!!weapon && isBig(weapon)) || lightning(e);
  if (e.result === "miss") return loud ? [] : weapon === "bullet" ? [["whizz", 0]] : weapon || runsUp(e) ? [["miss", 0]] : [];
  // What falls round a unit that ducks: softer where the blow itself is heard.
  if (e.result === "cover") return [[in1944() ? "spatter" : "cover", 0, loud || (!weapon && !runsUp(e)) ? 0.6 : 1]];
  // Steel on a shield, wood that breaks; in 1944 a man who is hit, or the plate of a tank.
  const blow: Sfx = wooden(targetSide(as(e)), e.target) ? (in1944() ? "clang" : "splinter") : in1944() ? "struck" : "hit";
  return [[blow, 0, loud ? 0.7 : 1], ...(e.result === "hit" ? [] : [["fall", 0.16] as Cue])];
}

/**
 * Everything that is heard of one throw of the dice, from the moment they are thrown: one attack, or for a Blast one on
 * every unit of the hex, all at once.
 */
export function attackCues(events: Shown[], seen: Seen = ALL): Cue[] {
  const cues: Cue[] = [];
  const late = lateBy(events);
  /** Where the dice do not roll, what came of them is there at once. */
  const land = seen.rolls ? late + DICE_ROLL : 0;
  events.forEach((e, j) => {
    const decides = decider(e);
    e.rolls.forEach((value, i) => {
      const level = i > decides ? SPARE : 1;
      const rest = DICE_ROLL + i * DICE_STEP;
      if (seen.rolls) touches(rest).forEach((at, k) => cues.push(["dieBounce", at + j * APART, level * SOFTER ** k]));
      if (seen.rolls || i === decides) cues.push([i <= decides && isHit(value, e.need) ? "dieHit" : "dieRest", (seen.rolls ? rest : 0) + j * APART, level]);
    });
  });
  const [first] = events;
  if (seen.rolls && seen.plays) for (const [sfx, at, level] of leaves(first)) cues.push([sfx, late + at, level]);
  for (const [sfx, at, level] of lands(first, events.some((e) => e.result !== "miss"))) cues.push([sfx, land + at, level]);
  events.forEach((e, j) => {
    for (const [sfx, at, level = 1] of done(e)) cues.push([sfx, land + at + j * NEXT_UNIT, level * 0.85 ** j]);
    // Tipped up, flung over the edge, and down beside the board (offBoard.ts).
    if (e.result === "eliminated" && seen.rolls && seen.plays) cues.push(["tip", land + TIP], ["fling", land + FLUNG - 0.05], ["drop", land + OFF_LENGTH - 0.1 + j * NEXT_UNIT]);
  });
  return cues;
}
