// The computer opponent. It only ever sees what its side may see (viewFor):
// never the player's hand, the order of a deck or the dice to come.
//
// It plays at three levels. The Commander plans its whole turn and always
// gives the order it judges best. The Veteran and the Recruit judge the same
// way but play like people of their skill: they plan less far ahead, choose
// loosely among the good orders (a softmax over their worth, the "logit
// quantal response" model of people), overlook the rarer orders now and then
// and sometimes bid a card they can spare without weighing it. The Recruit is
// rash besides: as the battle goes on it weighs the captures to come ever
// more against everything else (a higher tempo).

import { cardDef, Side } from "../engine/data";
import { Action, GameState, viewFor } from "../engine/engine";
import { driveAction } from "../engine/ai";
import { chooseBid } from "./bid";
import { PlayAction } from "./candidates";
import { Plan, planTurn, SearchCfg } from "./planner";
import { WEIGHTS, WIN, Weights } from "./evaluate";
import { Rng, makeRng, softmaxPick } from "./rng";

export interface AiConfig {
  name: string;
  weights: Weights;
  search: SearchCfg;
  /** Choosing loosely: a softmax over the orders' worth at this temperature (10 is about one victory point). None: always the best. */
  temperature?: number;
  /** The chance to overlook each of the rarer orders (Guide, Push, Conceal) when choosing. */
  blind?: number;
  /** The chance to bid a card it can spare (initiative 6 or less) without weighing the bid. */
  looseBid?: number;
}

export type Level = "recruit" | "veteran" | "commander";

// Falling back thins the deck, which the evaluation likes more than is good for it: it gives up hits its units could take.
const SKIP = ["fallback"];

export const LEVELS: Record<Level, AiConfig> = {
  recruit: { name: "recruit", weights: { ...WEIGHTS, tempo: 0.3 }, search: { width: [3, 2], worlds: 1, skip: SKIP }, temperature: 6, blind: 0.6, looseBid: 0.6 },
  veteran: { name: "veteran", weights: WEIGHTS, search: { width: [6, 3], worlds: 1, skip: SKIP }, temperature: 3, blind: 0.25, looseBid: 0.25 },
  commander: { name: "commander", weights: WEIGHTS, search: { width: [8, 4, 2, 1], worlds: 2, skip: SKIP } },
};

/** The level a battle against the computer is played at, unless the player picked another. */
export const DEFAULT_LEVEL: Level = "veteran";

export const isLevel = (name: unknown): name is Level => typeof name === "string" && Object.prototype.hasOwnProperty.call(LEVELS, name);

/** The computer at full strength. */
export const STANDARD = LEVELS.commander;

/** The computer's next action for `side`, or null when it has nothing to do. */
export function computerAction(state: GameState, side: Side, cfg: AiConfig = STANDARD, seed = Date.now()): Action | null {
  const view = viewFor(state, side);
  const rng = makeRng(seed);
  const hand = view.players[side].hand;
  if (view.phase === "bid") return view.bidReady[side] || !hand.length ? null : bidFor(view, side, cfg, rng);
  // The Stalingrad rule: a routed unit to drive back comes first.
  if (view.retreat?.length) return driveAction(view, side);
  if (view.phase !== "play" || view.active !== side || !hand.length) return null;
  return chooseOrder(planTurn(view, side, cfg.weights, cfg.search, rng), cfg, rng);
}

const RARE = new Set(["guide", "push", "conceal"]);

/** The order to give from a plan: the best one, or at an easier level a loose pick among the good ones. */
export function chooseOrder(plan: Plan, cfg: AiConfig, rng: Rng): PlayAction {
  // A win this turn is seen at every level, and taken at once.
  if ((!cfg.temperature && !cfg.blind) || plan.ranked[0].value > WIN / 2) return plan.action;
  let options = plan.ranked.filter((r) => !(RARE.has(r.cand.action.act) && rng() < (cfg.blind ?? 0)));
  if (!options.length) options = plan.ranked;
  // Orders planned to the end of the turn and first looks are not on the same footing: choose among the planned ones.
  const deep = options.filter((r) => r.deep);
  if (deep.length) options = deep;
  // Like a person, it chooses which card to play and how (march, attack, reinforce...), then the best way to do
  // that: an order that can be given in many ways (many targets, many hexes) is not picked more often for it.
  const best = new Map<string, (typeof options)[number]>();
  for (const r of options) {
    const kind = r.cand.key.split("|").slice(0, 2).join("|");
    const known = best.get(kind);
    if (!known || r.value > known.value) best.set(kind, r);
  }
  return softmaxPick([...best.values()], (r) => r.value, cfg.temperature ?? 0, rng).cand.action;
}

/** The bid: weighed, or at an easier level now and then a card it can spare, at random. */
export function bidFor(view: GameState, side: Side, cfg: AiConfig, rng: Rng): Extract<Action, { t: "bid" }> {
  const bid = chooseBid(view, side, cfg.weights, rng);
  if (!cfg.looseBid || rng() >= cfg.looseBid) return bid;
  const spare = view.players[side].hand.filter((c) => cardDef(c.type, side).initiative <= 6);
  return spare.length ? { t: "bid", side, cardId: spare[Math.floor(rng() * spare.length)].id } : bid;
}
