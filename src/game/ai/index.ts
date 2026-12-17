// The computer opponent. It only ever sees what its side may see (viewFor):
// never the player's hand, the order of a deck or the dice to come.

import { Side } from "../engine/data";
import { Action, GameState, viewFor } from "../engine/engine";
import { chooseBid } from "./bid";
import { planTurn, SearchCfg } from "./planner";
import { WEIGHTS, Weights } from "./evaluate";
import { makeRng } from "./rng";

export interface AiConfig {
  name: string;
  weights: Weights;
  search: SearchCfg;
}

export const STANDARD: AiConfig = {
  name: "standard",
  weights: WEIGHTS,
  // Falling back thins the deck, which the evaluation likes more than is good for it: it gives up hits its units could take.
  search: { width: [8, 4, 2, 1], worlds: 2, skip: ["fallback"] },
};

/** The computer's next action for `side`, or null when it has nothing to do. */
export function computerAction(state: GameState, side: Side, cfg: AiConfig = STANDARD, seed = Date.now()): Action | null {
  const view = viewFor(state, side);
  const rng = makeRng(seed);
  const hand = view.players[side].hand;
  if (view.phase === "bid") return view.bidReady[side] || !hand.length ? null : chooseBid(view, side, cfg.weights, rng);
  if (view.phase !== "play" || view.active !== side || !hand.length) return null;
  return planTurn(view, side, cfg.weights, cfg.search, rng).action;
}
