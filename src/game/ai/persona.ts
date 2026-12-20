// A simulated person, for the arena only: it chooses its orders and bids with
// the computer's own code and a handicap (it plans less far ahead, chooses
// loosely and overlooks the rarer orders now and then, see index.ts), and
// takes time to think: a base time plus a part that grows with the number of
// choices (Hick-Hyman), plus the taps to enter the order.

import { Side } from "../engine/data";
import { Action, GameState, viewFor } from "../engine/engine";
import { driveAction } from "../engine/ai";
import { WEIGHTS } from "./evaluate";
import { AiConfig, bidFor, chooseOrder } from "./index";
import { planTurn } from "./planner";
import { Rng } from "./rng";

export interface Persona {
  name: string;
  /** How it chooses: the computer's code with this handicap. */
  play: AiConfig;
  /** Seconds: base think time, per log2(choices + 1), per tap. */
  a: number;
  b: number;
  tap: number;
}

/** A person's way of choosing: how loosely (softmax temperature), the chance to overlook a rarer order, how far ahead it plans. */
const human = (name: string, temperature: number, blind: number, width: number[]): AiConfig => ({
  name,
  weights: WEIGHTS,
  search: { width, worlds: 1, skip: ["fallback"] },
  temperature,
  blind,
  looseBid: blind,
});

// People go for the goal: they choose among the good orders, not at random (a temperature of 10 would be close to random play),
// and even a novice sees an order or two ahead (march, then capture).
export const NOVICE: Persona = { name: "novice", play: human("novice", 6, 0.6, [3, 2]), a: 12, b: 3, tap: 1.2 };
export const REGULAR: Persona = { name: "regular", play: human("regular", 3, 0.25, [6, 3]), a: 9, b: 2.5, tap: 1 };
export const EXPERT: Persona = { name: "expert", play: human("expert", 1.5, 0.05, [6, 3, 2]), a: 6, b: 2, tap: 0.8 };
export const PERSONAS = [NOVICE, REGULAR, EXPERT];

export function personaAction(state: GameState, side: Side, p: Persona, rng: Rng): { action: Action; seconds: number } {
  const view = viewFor(state, side);
  const hand = view.players[side].hand;
  if (view.phase === "bid") return { action: bidFor(view, side, p.play, rng), seconds: p.a * 0.6 + p.b * Math.log2(hand.length + 1) + 2 * p.tap };
  const drive = driveAction(view, side);
  if (drive) return { action: drive, seconds: p.a + p.tap };
  const plan = planTurn(view, side, p.play.weights, p.play.search, rng);
  const a = chooseOrder(plan, p.play, rng);
  const taps = 2 + (a.hex !== undefined || a.target !== undefined ? 1 : 0) + (a.picks?.length ?? 0);
  return { action: a, seconds: p.a + p.b * Math.log2(plan.ranked.length + 1) + p.tap * taps };
}
