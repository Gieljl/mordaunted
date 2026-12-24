// Bidding: going first is worth more when there is something to win or to
// stop this round. The computer weighs, for each card, the chance it wins the
// initiative against what the card would have done as an order.

import { cardDef, Side, other } from "../engine/data";
import { Action, GameState } from "../engine/engine";
import { cardCandidates } from "./candidates";
import { HIT_SEED, missSeed } from "./dice";
import { Weights, evaluate } from "./evaluate";
import { applyAction } from "../engine/engine";
import { Rng, shuffleInPlace } from "./rng";

/** Going first, apart from any threat: about one good order. */
const BASE_INITIATIVE = 8;

export function chooseBid(view: GameState, me: Side, w: Weights, rng: Rng): Extract<Action, { t: "bid" }> {
  const hand = view.players[me].hand;
  const foe = other(me);
  // As if it were our turn now: what each card would add as an order.
  const asTurn = (active: Side): GameState => ({ ...view, phase: "play", active, turnsDone: 0, log: [], events: [], seed: 1 });
  const mine = asTurn(me);
  const base = evaluate(mine, me, w);
  const worth = hand.map((card) => {
    let best = 0;
    for (const c of cardCandidates(mine, me, card)) {
      let v = 0;
      if (c.chance === undefined) v = evaluate(applyAction(mine, c.action), me, w);
      else
        v =
          c.chance * evaluate(applyAction({ ...mine, seed: HIT_SEED }, c.action), me, w) +
          (1 - c.chance) * evaluate(applyAction({ ...mine, seed: missSeed(c.dice ?? 1) }, c.action), me, w);
      best = Math.max(best, v - base);
    }
    return best;
  });
  // What going first is worth: more when threats are in the air (whoever moves next gets to act on them).
  const urgency = Math.max(0, evaluate(mine, me, w) - evaluate(asTurn(foe), me, w));
  const initiative = BASE_INITIATIVE + urgency;

  // The enemy's bid, guessed from the cards it may hold: often its least useful card, sometimes any.
  const pool = [...view.players[foe].hand, ...view.players[foe].deck].map((c) => cardDef(c.type, foe).initiative);
  const size = Math.min(pool.length, view.bidReady[foe] ? view.players[foe].hand.length + 1 : view.players[foe].hand.length);
  const bids: number[] = [];
  for (let i = 0; i < 40 && size > 0; i++) {
    const h = shuffleInPlace([...pool], rng).slice(0, size);
    bids.push(rng() < 0.5 ? Math.min(...h) : h[Math.floor(rng() * h.length)]);
  }
  const winChance = (init: number) =>
    bids.length ? bids.filter((b) => b < init || (b === init && view.initiative === me)).length / bids.length : 1;

  let best = 0;
  let bestValue = -Infinity;
  hand.forEach((card, i) => {
    const v = winChance(cardDef(card.type, me).initiative) * initiative - worth[i];
    if (v > bestValue) {
      bestValue = v;
      best = i;
    }
  });
  return { t: "bid", side: me, cardId: hand[best].id };
}
