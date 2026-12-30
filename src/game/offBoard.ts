// How a unit goes off the board: one side of its counter is tipped up, as by a
// finger under its edge, and then it is flung over the nearest edge, turning
// over and over. Plain numbers in map units, the same for the flat map
// (AttackFx.tsx) and the 3D table (table3d.ts).

import type { GameEvent } from "./engine/engine";
import { ATTACK_DONE, DICE_ROLL, Fight, Scene, clamp, ease, gentle } from "./attackAnim";

/** When it begins to tip up, stands on its edge, and is flung away: seconds after the attack lands. */
const [TIP, UP, FLUNG] = [0.12, 0.44, 0.62];
/** From the moment the attack lands until it is gone (seconds). */
export const OFF_LENGTH = 1.35;

const thrownOff = (events: GameEvent[]) => events.some((e) => e.kind === "attack" && e.result === "eliminated");
/** When (seconds) the map may show the new position: as the dice fall, or once a beaten unit has gone off the board. */
export const holdFor = (fight: Fight) => DICE_ROLL + (thrownOff(fight.events) ? OFF_LENGTH : 0);
/** How long (seconds) the computer waits with its next order after these events: a unit goes off the board before anything else happens. */
export const paceAfter = (events: GameEvent[]) => (thrownOff(events) ? DICE_ROLL + OFF_LENGTH + 0.2 : ATTACK_DONE);

/** Tipped up this far (degrees) when it is let go, and turned this much further in the air. */
const TIPPED = 58;
const TURNS = 520;
/** Half the width of a counter. */
const HALF = 19.4;
/** It comes up to this size, however small a crowded hex makes it: near the eye, so that it is seen going. */
const NEAR = 1.3;
/** So far past the edge of the board it goes, and this far it flies at least. */
const PAST = 70;
const LEAST = 150;

export interface OffFrame {
  /** From the unit's place: to the right and down the map, and above it. */
  x: number;
  y: number;
  h: number;
  /** Turned over this far (degrees): 0 flat, 90 on its edge, 180 upside down. The edge away from where it goes comes up first. */
  lean: number;
  /** How large its counter is, as `scale` is on its hex. */
  size: number;
  opacity: number;
  /** Dust where it is flung away, 0 to 1 while it lasts. */
  dust: number;
}

/** How a unit goes: to the left or the right (-1 or 1), how far it is to the edge of the board, and how far down the map it drifts. */
export interface Off {
  way: number;
  edge: number;
  drift: number;
}

/** Away from the attacker, or over the other edge where that is much nearer. */
export function offWay({ A, T, W }: Pick<Scene, "A" | "T" | "W">, i: number): Off {
  const { x, y } = T[i];
  const [dx, dy] = [x - A.x, y - A.y];
  const away = dx < 0 ? -1 : 1;
  const edge = (way: number) => (way < 0 ? x : W - x);
  const way = edge(away) > W * 0.6 ? -away : away;
  // Several units thrown off by one Blast go apart.
  return { way, edge: edge(way), drift: (40 * dy) / (Math.hypot(dx, dy) || 1) + (i - (T.length - 1) / 2) * 34 };
}

/** The unit `t` seconds after the attack landed; `scale` is how large its counter is on its hex. */
export function offFrame({ way, edge, drift }: Off, t: number, scale: number): OffFrame {
  const large = Math.max(scale, NEAR);
  // It rests on the edge on the side where it goes, and that stays where it lies.
  const tipped = (lean: number, size: number) => ({ x: way * HALF * (scale - size * Math.cos((lean * Math.PI) / 180)), h: HALF * size * Math.sin((lean * Math.PI) / 180) });
  if (t < FLUNG) {
    const up = ease(clamp((t - TIP) / (UP - TIP)));
    // Up, and a little back before the throw.
    const lean = TIPPED * (up - 0.16 * gentle(clamp((t - UP) / (FLUNG - UP))));
    const size = scale + (large - scale) * up;
    return { ...tipped(lean, size), y: 0, lean, size, opacity: 1, dust: 0 };
  }
  const p = clamp((t - FLUNG) / (OFF_LENGTH - FLUNG));
  const from = 0.84 * TIPPED;
  const start = tipped(from, large);
  const far = Math.max(LEAST, edge + PAST);
  const x = start.x + (way * far - start.x) * p;
  // Past the edge there is no table under it any more.
  const fall = Math.max(0, Math.abs(x) - edge) / (far - edge);
  return {
    x,
    y: drift * p,
    h: start.h * (1 - p) + (46 + far * 0.1) * 4 * p * (1 - p) - 46 * fall ** 2,
    lean: from + TURNS * p,
    size: large,
    opacity: 1 - clamp((p - 0.86) / 0.14),
    dust: clamp((t - FLUNG) / 0.42),
  };
}
