// The computer plans its whole turn: a side plays all its cards in a row, so
// it looks at the orders it could give now and the ones that could follow
// (move, Push, capture), weighs every attack's hit and miss with the real
// odds, and judges where each line ends with evaluate(). It only ever sees
// its own view: the enemy's hidden cards are dealt at random ("worlds").

import { Side, other } from "../engine/data";
import { GameState, applyAction } from "../engine/engine";
import { driveAction } from "../engine/ai";
import { Cand, PlayAction, candidates } from "./candidates";
import { HIT_SEED, missSeed } from "./dice";
import { Weights, evaluate } from "./evaluate";
import { Rng, shuffleInPlace } from "./rng";

export interface SearchCfg {
  /**
   * Orders looked at further per step of the turn: width[0] for the order
   * given now (picked from all of them by a first look), then the next ones.
   * The turn is planned width.length orders deep.
   */
  width: number[];
  /** Deals of the hidden cards to plan in: more smooths out the cards a Rally or Fix draws. */
  worlds: number;
  /** Orders this computer never gives (a simpler opponent, or a test). */
  skip?: string[];
}

/** A copy of the view with the hidden cards dealt at random: the enemy's hand and deck, our own deck and the dice. */
export function determinize(view: GameState, me: Side, rng: Rng): GameState {
  const s: GameState = { ...view, log: [], events: [], players: [{ ...view.players[0] }, { ...view.players[1] }] };
  const foe = s.players[other(me)];
  const pool = shuffleInPlace([...foe.hand, ...foe.deck], rng);
  foe.hand = pool.slice(0, view.players[other(me)].hand.length);
  foe.deck = pool.slice(foe.hand.length);
  s.players[me].deck = shuffleInPlace([...s.players[me].deck], rng);
  s.seed = Math.floor(rng() * 2 ** 31);
  return s;
}

interface Ctx {
  me: Side;
  w: Weights;
  cfg: SearchCfg;
  /** Positions computed: a measure of the work done. */
  steps: number;
}

/** The Stalingrad rule: a routed unit waiting to be driven back is dealt with as the computer would, and the turn plans on. */
function settle(s: GameState): GameState {
  let next = s;
  for (let drive = driveAction(next, next.active); drive; drive = driveAction(next, next.active)) next = applyAction(next, drive);
  return next;
}

/** What can come of an order: an attack hits or misses, anything else has one result. */
function outcomes(ctx: Ctx, s: GameState, c: Cand): Array<[number, GameState]> {
  ctx.steps += 1;
  if (c.chance === undefined) return [[1, settle(applyAction(s, c.action))]];
  const out: Array<[number, GameState]> = [];
  if (c.chance > 0.001) out.push([c.chance, settle(applyAction({ ...s, seed: HIT_SEED }, c.action))]);
  if (c.chance < 0.999) out.push([1 - c.chance, settle(applyAction({ ...s, seed: missSeed(c.dice ?? 1) }, c.action))]);
  ctx.steps += out.length - 1;
  return out;
}

/** The order's worth: its results weighed by their chance, each followed by the best rest of the turn. */
function q(ctx: Ctx, s: GameState, c: Cand, depth: number): number {
  let v = 0;
  for (const [p, next] of outcomes(ctx, s, c)) v += p * value(ctx, next, depth + 1);
  return v;
}

function value(ctx: Ctx, s: GameState, depth: number): number {
  if (s.phase !== "play" || s.active !== ctx.me || depth >= ctx.cfg.width.length) return evaluate(s, ctx.me, ctx.w);
  const cands = allowed(ctx.cfg, candidates(s, ctx.me))
    .sort((a, b) => b.prior - a.prior)
    .slice(0, ctx.cfg.width[depth]);
  let best = -Infinity;
  for (const c of cands) best = Math.max(best, q(ctx, s, c, depth));
  return best === -Infinity ? evaluate(s, ctx.me, ctx.w) : best;
}

/** The candidates minus the orders the configuration skips (never all of them). */
function allowed(cfg: SearchCfg, cands: Cand[]): Cand[] {
  if (!cfg.skip?.length) return cands;
  const kept = cands.filter((c) => !cfg.skip!.includes(c.action.act));
  return kept.length ? kept : cands;
}

export interface Plan {
  action: PlayAction;
  /** Every order looked at, best first, with its worth (deep for the best few, a first look for the rest). */
  ranked: Array<{ cand: Cand; value: number; deep: boolean }>;
  steps: number;
}

/** The best order to give now, planning the rest of the turn. */
export function planTurn(view: GameState, me: Side, w: Weights, cfg: SearchCfg, rng: Rng): Plan {
  const draws = view.players[me].hand.some((c) => c.type === "major" || c.type.startsWith("path"));
  const worlds = Array.from({ length: Math.max(1, draws ? cfg.worlds : 1) }, () => determinize(view, me, rng));
  const ctx: Ctx = { me, w, cfg, steps: 0 };
  const cands = allowed(cfg, candidates(worlds[0], me));
  const mean = (f: (s: GameState) => number) => worlds.reduce((sum, s) => sum + f(s), 0) / worlds.length;
  // A first look at every order: the position right after it.
  const ranked = cands.map((cand) => ({
    cand,
    value: mean((s) => outcomes(ctx, s, cand).reduce((v, [p, next]) => v + p * evaluate(next, me, w), 0)),
    deep: false,
  }));
  ranked.sort((a, b) => b.value - a.value);
  // A closer look at the best few: the rest of the turn after them.
  for (const r of ranked.slice(0, cfg.width[0] ?? 1)) {
    r.value = mean((s) => q(ctx, s, r.cand, 0));
    r.deep = true;
  }
  ranked.sort((a, b) => Number(b.deep) - Number(a.deep) || b.value - a.value);
  return { action: ranked[0].cand.action, ranked, steps: ctx.steps };
}
