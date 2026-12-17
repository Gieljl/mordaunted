// A simulated person, for the arena only: it judges positions like the
// computer but chooses loosely (a softmax over the orders' worth, the
// "logit quantal response" model), overlooks the rarer orders now and then,
// and takes time to think: a base time plus a part that grows with the
// number of choices (Hick-Hyman), plus the taps to enter the order.

import { CARDS, Side } from "../engine/data";
import { Action, GameState, viewFor } from "../engine/engine";
import { chooseBid } from "./bid";
import { WEIGHTS } from "./evaluate";
import { planTurn } from "./planner";
import { STANDARD } from "./index";
import { Rng, softmaxPick } from "./rng";

export interface Persona {
  name: string;
  /** Softmax temperature over the orders' worth (10 is about one victory point): higher plays looser. */
  T: number;
  /** Chance to overlook each of the rarer orders (Guide, Push, Conceal, Fix). Like the computer, it does not fall back. */
  blind: number;
  /** Orders planned ahead in its turn: 1 looks only at the order itself. */
  depth: number;
  /** Seconds: base think time, per log2(choices + 1), per tap. */
  a: number;
  b: number;
  tap: number;
}

export const NOVICE: Persona = { name: "novice", T: 25, blind: 0.6, depth: 1, a: 12, b: 3, tap: 1.2 };
export const REGULAR: Persona = { name: "regular", T: 10, blind: 0.25, depth: 2, a: 9, b: 2.5, tap: 1 };
export const EXPERT: Persona = { name: "expert", T: 3, blind: 0.05, depth: 3, a: 6, b: 2, tap: 0.8 };
export const PERSONAS = [NOVICE, REGULAR, EXPERT];

const RARE = new Set(["guide", "push", "conceal", "fix"]);

export function personaAction(state: GameState, side: Side, p: Persona, rng: Rng): { action: Action; seconds: number } {
  const view = viewFor(state, side);
  const hand = view.players[side].hand;
  if (view.phase === "bid") {
    // Bidding: the expert weighs it like the computer; the others bid a card they can spare, loosely.
    const bid = chooseBid(view, side, WEIGHTS, rng);
    const loose = rng() < p.blind ? hand[Math.floor(rng() * hand.length)] : null;
    const cardId = loose && CARDS[loose.type].initiative <= 6 ? loose.id : bid.cardId;
    return { action: { t: "bid", side, cardId }, seconds: p.a * 0.6 + p.b * Math.log2(hand.length + 1) + 2 * p.tap };
  }
  const width = [6, 3, 2, 1].slice(0, Math.max(1, p.depth));
  const plan = planTurn(view, side, WEIGHTS, { width: p.depth > 1 ? width : [0], worlds: 1, skip: STANDARD.search.skip }, rng);
  let options = plan.ranked.filter((r) => !(RARE.has(r.cand.action.act) && rng() < p.blind));
  if (!options.length) options = plan.ranked;
  // Deep values and first looks are not on the same footing: choose among the deep ones when there are.
  const deep = options.filter((r) => r.deep);
  const pick = softmaxPick(deep.length ? deep : options, (r) => r.value, p.T, rng);
  const a = pick.cand.action;
  const taps = 2 + (a.hex !== undefined || a.target !== undefined ? 1 : 0) + (a.picks?.length ?? 0);
  return { action: a, seconds: p.a + p.b * Math.log2(plan.ranked.length + 1) + p.tap * taps };
}
