// How good a position is for one side, as a single number. The computer
// knows the goal: the race for victory points, the captures each side's
// infantry can make (how many orders that takes along its paths, and so how
// many rounds, as a unit acts only when its card is drawn), the chance of
// winning outright next turn, the danger of being pinned, the damage the
// enemy can do, and the cards each side has: the hits its units can take and
// the worth of the average card drawn, which Dread and spare cards dilute.

import { CARDS, CARD_TYPES, CardType, Scenario, Side, TERRAIN, UnitKind, distance, goalOf, isGiant, kindOf, neighbors, other } from "../engine/data";
import { GameState, Unit, activeUnits, aimOf, attackOdds, captureBlocked, onPath, scenarioOf, spawnHex } from "../engine/engine";

export interface Weights {
  /** Per victory point a side controls. */
  vp: number;
  /** Closeness to the goal: 10 / (points still needed), times this. */
  goal: number;
  /** Captures to come: per victory point (twice for one taken from the enemy), discounted per round it takes. */
  press: number;
  /**
   * The discount per round a capture is away. The rounds follow from the
   * orders it takes and how often the unit's cards are drawn: a thin deck
   * gets there sooner than one full of Dread and spare cards.
   */
  gamma: number;
  /** Per victory point of objectives on the side's paths that it does not control: its infantry may go there. */
  path: number;
  /** Scouts close to objectives no path reaches yet, per victory point. */
  scout: number;
  /** The chance a side wins on its next turn (by its goal or by pinning), times 10, times this. */
  win: number;
  /** Per infantry unit on the board (at most 3 count). */
  inf: number;
  /** Per card a unit has, as a hit it can take, by kind; each further card counts hpFade times the one before. */
  hp: Record<UnitKind, number>;
  hpFade: number;
  /** A side down to its last infantry. */
  last: number;
  /**
   * Being pinned in the long run: this times pinFade to the power of the
   * hits all its infantry can take together (its cards, plus the hit that
   * takes it off the board), so thin infantry is a risk and a hit on it counts.
   */
  pin: number;
  pinFade: number;
  /** The damage the enemy can do on its next turn. */
  danger: number;
  /**
   * The deck: the worth of the average card drawn, times this. A card's
   * worth is card[kind] for a unit, command for a command card and nothing
   * for Dread, so Dread and spare cards thin out the good ones.
   */
  deck: number;
  card: Record<UnitKind, number>;
  command: number;
  /** Per Dread card owned, on top of what it does to the deck. */
  dread: number;
  /** Holding the initiative token. */
  init: number;
  /** Where the camp can move: per hex between it and the nearest objective the side does not control. */
  camp: number;
  /** Per unit taking cover. */
  cover: number;
  /** Battlefields with a last round: the side that wins when it comes. */
  clock: number;
  /**
   * Tempo, a phase shift: from round 3 on, captures to come, paths and the
   * goal weigh this much more each round, so a battle does not stall.
   */
  tempo: number;
  /** Aggression, as in Wesnoth's AI: the computer's own losses count for (1 - aggression). */
  aggression: number;
  /**
   * Denial: how much the enemy's progress (its captures to come, paths and
   * scouts) counts against the computer's own. Below 1 it would rather
   * advance than spend its orders holding the enemy up. A threat to win
   * next turn always counts in full.
   */
  deny: number;
}

export const WEIGHTS: Weights = {
  vp: 10,
  goal: 4,
  press: 12,
  gamma: 0.8,
  path: 4,
  scout: 2,
  win: 6,
  inf: 10,
  hp: { rifles: 2, pathfinder: 1, heavy: 1.5, marksman: 2, mortar: 1.5, giantLight: 1.5, giantHeavy: 2 },
  hpFade: 0.7,
  last: 25,
  pin: 40,
  pinFade: 0.75,
  danger: 1,
  deck: 12,
  card: { rifles: 3, pathfinder: 1.5, heavy: 2.5, marksman: 2.5, mortar: 2, giantLight: 2, giantHeavy: 2.5 },
  command: 2.5,
  dread: 1,
  init: 3,
  camp: 2,
  cover: 1.5,
  clock: 4,
  tempo: 0.12,
  aggression: 0.3,
  deny: 0.6,
};

/** A won battle: worth more than anything else, and sooner is better. */
export const WIN = 100_000;

interface SideInfo {
  total: number;
  /** Cards per type the side owns (deck, hand, discard, played). */
  own: Record<CardType, number>;
  /** Cards per type a hit can take (hand, discard, deck, and what was played: that goes to the discard pile when the turn ends). */
  vul: Record<CardType, number>;
  units: Unit[];
  inf: Unit[];
  /** Infantry off the board or routed that still has cards: playing one brings it back, or rallies it. */
  returnable: number;
}

function sideInfo(state: GameState, side: Side): SideInfo {
  const p = state.players[side];
  const own = Object.fromEntries(CARD_TYPES.map((t) => [t, 0])) as Record<CardType, number>;
  const vul = { ...own };
  for (const pile of [p.hand, p.discard, p.deck])
    for (const c of pile) {
      own[c.type] += 1;
      vul[c.type] += 1;
    }
  for (const c of p.played) {
    own[c.type] += 1;
    if (state.turnDiscard) vul[c.type] += 1;
  }
  const bid = state.bids[side];
  if (bid) {
    own[bid.type] += 1;
    vul[bid.type] += 1;
  }
  let total = 0;
  for (const t of CARD_TYPES) total += own[t];
  // Routed units (the Stalingrad rule) stand on the board but fight and hold nothing until they rally.
  const units = activeUnits(state, side);
  const inf = units.filter((u) => kindOf(u.id) === "rifles");
  const returnable = state.units.filter((u) => u.side === side && (u.hex < 0 || u.routed) && kindOf(u.id) === "rifles" && own[u.id] > 0).length;
  return { total, own, vul, units, inf, returnable };
}

/** The chance a hand of 4 holds at least one card of the type. */
const drawP = (s: SideInfo, type: CardType) => (s.total ? 1 - Math.pow(1 - s.own[type] / s.total, 4) : 0);

/** Orders per round a side can give with `cards` of its cards (4 are drawn each round), at least one every four rounds. */
const rate = (s: SideInfo, cards: number) => Math.max(0.25, s.total ? (4 * cards) / s.total : 0);

/** A unit's cards as the hits it can take: each further card counts hpFade times the one before. */
const hpOf = (w: Weights, kind: UnitKind, cards: number) => (w.hp[kind] * (1 - Math.pow(w.hpFade, cards))) / (1 - w.hpFade);

/** The chance of at least k hits when hits come at rate lambda (Poisson). */
function atLeast(k: number, lambda: number): number {
  let term = Math.exp(-lambda);
  let below = 0;
  for (let i = 0; i < k; i++) {
    below += term;
    term *= lambda / (i + 1);
  }
  return Math.max(0, 1 - below);
}

const neighborCache = new Map<string, number[][]>();
function neighborsOf(sc: Scenario): number[][] {
  let n = neighborCache.get(sc.id);
  if (!n) {
    n = sc.terrain.map((t, hex) => (t ? neighbors(sc, hex) : []));
    neighborCache.set(sc.id, n);
  }
  return n;
}

/**
 * The way an infantry unit has to each hex: its steps, and how many of them
 * go onto hexes no scout has opened yet (each needs a scout's order first).
 * The cheapest way counts a step onto an unopened hex as two orders.
 */
function ordersTo(state: GameState, sc: Scenario, side: Side, from: number): Map<number, { steps: number; unscouted: number }> {
  const nb = neighborsOf(sc);
  const cost = new Map<number, number>([[from, 0]]);
  const way = new Map<number, { steps: number; unscouted: number }>([[from, { steps: 0, unscouted: 0 }]]);
  // The maps are small: a few rounds of relaxation settle it.
  let frontier = [from];
  while (frontier.length) {
    const next: number[] = [];
    for (const h of frontier) {
      const c = cost.get(h)!;
      if (c >= 6) continue;
      const here = way.get(h)!;
      for (const n of nb[h]) {
        if (!TERRAIN[sc.terrain[n]!].passable) continue;
        const open = onPath(state, side, n);
        const step = c + (open ? 1 : 2);
        if (step < (cost.get(n) ?? Infinity)) {
          cost.set(n, step);
          way.set(n, { steps: here.steps + 1, unscouted: here.unscouted + (open ? 0 : 1) });
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return way;
}

/** The parts of the evaluation, per side, for tuning and tests. */
export type Parts = Record<string, number>;

export function evaluate(state: GameState, me: Side, w: Weights = WEIGHTS, parts?: Parts): number {
  if (state.phase === "over") return state.winner === me ? WIN - state.round * 100 : -WIN + state.round * 100;
  const sc = scenarioOf(state);
  const info: [SideInfo, SideInfo] = [sideInfo(state, 0), sideInfo(state, 1)];
  const next: Side | null = state.phase === "play" ? state.active : null;
  const weight = (x: Side) => (next === null ? 0.8 : next === x ? 1 : 0.6);
  const objectives = Object.keys(sc.objectives).map(Number);

  const tempo = 1 + w.tempo * Math.max(0, state.round - 2);
  const score = [0, 0];
  const capWin = [0, 0];
  const pinRisk = [0, 0];

  for (const x of [0, 1] as Side[]) {
    const y = other(x);
    const I = info[x];
    const p = state.players[x];
    const goal = goalOf(sc, x);
    // The computer's own losses weigh less when it is aggressive.
    const careful = x === me ? 1 - w.aggression : 1;
    // The enemy's progress counts for less when the computer would rather advance.
    const progress = x === me ? 1 : w.deny;
    const add = (k: string, v: number) => {
      score[x] += v;
      if (parts) parts[`${x}.${k}`] = (parts[`${x}.${k}`] ?? 0) + v;
    };

    // The race for victory points.
    add("vp", w.vp * p.vp * (goal === null ? 0.3 : 1));
    if (goal !== null) add("goal", (tempo * w.goal * 10) / Math.max(1, goal - p.vp));

    // Captures to come: each infantry unit towards the objective it can take soonest
    // (discounted per order), two units at most and not on the same objective.
    const pairs: Array<{ o: number; v: number }> = [];
    const scouts = I.units.filter((u) => kindOf(u.id) === "pathfinder" && I.own[u.id] > 0);
    const scoutRate = rate(I, scouts.reduce((n, u) => n + I.own[u.id], 0));
    // Dashes (2 hexes each) the nearest scout needs to open the way to an objective: it has to get there first.
    const dashes = (o: number, unscouted: number) =>
      unscouted ? Math.max(Math.ceil(unscouted / 2), Math.min(4, ...scouts.map((u) => Math.ceil(distance(sc, u.hex, o) / 2)))) : 0;
    for (const u of I.inf) {
      if (!I.own[u.id]) continue;
      const p1 = drawP(I, u.id) * (u.takingCover ? 0.3 : 1);
      const reach = ordersTo(state, sc, x, u.hex);
      const infRate = rate(I, I.own[u.id]);
      const options: Array<{ o: number; v: number }> = [];
      for (const o of objectives) {
        if (state.flags[o] === x) continue;
        const r = reach.get(o);
        if (r === undefined) continue;
        const steps = r.steps;
        const value = sc.objectives[o];
        // Enemy units keep it from being captured (see the control rule): they have to be driven off first, a round at least.
        const guarded = captureBlocked(state, x, o);
        const rounds = (steps + 1 + (u.takingCover ? 1 : 0) + (guarded ? 1 : 0)) / infRate + dashes(o, r.unscouted) / scoutRate;
        options.push({ o, v: value * (state.flags[o] === y ? 2 : 1) * Math.pow(w.gamma, rounds) });
        // Next turn: on the objective it needs one card of its own; a step away, two (or a Push). Not while it is held.
        const chance = guarded ? 0 : steps === 0 ? p1 : steps === 1 ? p1 * 0.35 : 0;
        if (chance && goal !== null && p.vp + value >= goal) capWin[x] = Math.max(capWin[x], chance);
      }
      options.sort((a, b) => b.v - a.v);
      pairs.push(...options.slice(0, 2));
    }
    pairs.sort((a, b) => b.v - a.v);
    const first = pairs[0];
    const second = pairs.find((q) => q.o !== first?.o);
    add("press", progress * tempo * w.press * ((first?.v ?? 0) + (second?.v ?? 0)));

    // Paths: objectives its infantry may enter soon, and scouts on their way to open more.
    const near = (o: number, d: number) => I.inf.some((u) => distance(sc, u.hex, o) <= d);
    for (const o of objectives) if (state.flags[o] !== x && onPath(state, x, o) && near(o, 3)) add("path", progress * tempo * w.path * sc.objectives[o]);
    for (const u of I.units) {
      if (kindOf(u.id) !== "pathfinder" || !I.own[u.id]) continue;
      let best = 0;
      for (const o of objectives) {
        if (state.flags[o] === x || onPath(state, x, o) || !near(o, 4)) continue;
        best = Math.max(best, sc.objectives[o] * Math.pow(w.gamma, Math.ceil(distance(sc, u.hex, o) / 2)));
      }
      add("scout", progress * tempo * w.scout * best);
    }

    // Infantry: the only units that capture, and the ones that keep a side from being pinned.
    add("inf", w.inf * Math.min(3, I.inf.length) + 0.5 * w.inf * Math.min(1, I.returnable));
    if (I.inf.length + Math.min(1, I.returnable) <= 1) add("last", -w.last);
    const infHits = I.inf.reduce((n, u) => n + I.vul[u.id] + 1, 0) + Math.min(1, I.returnable);
    add("pin", -careful * w.pin * Math.pow(w.pinFade, infHits));

    // Cards: the hits each unit can take, and the worth of the average card drawn.
    let worth = 0;
    for (const t of CARD_TYPES) {
      if (!I.own[t]) continue;
      const k = worthAs(t, x);
      if (k) add("hp", careful * hpOf(w, k, I.own[t]));
      worth += I.own[t] * (k ? w.card[k] : t === "static" ? 0 : w.command);
    }
    add("deck", (w.deck * worth) / Math.max(1, I.total));
    add("dread", -w.dread * I.own.static);

    if (state.initiative === x) add("init", w.init);
    add("cover", -w.cover * I.units.filter((u) => u.takingCover).length);
    if (sc.movingCamp) {
      const open = objectives.filter((o) => state.flags[o] !== x);
      if (open.length) add("camp", -w.camp * Math.min(...open.map((o) => distance(sc, spawnHex(state, x), o))));
    }
    if (sc.roundCap !== undefined && sc.capWinner === x) add("clock", w.clock * 10 * Math.pow(state.round / sc.roundCap, 2));

    // The damage the enemy can do next turn: its best attacks, one per shooter, the three best.
    // A siege engine hits only the hex with its target marker, but every unit there.
    const Y = info[y];
    const lastInf = I.inf.length === 1 && I.returnable === 0 ? I.inf[0] : null;
    const attacks: number[] = [];
    let pinLambda = 0;
    for (const a of Y.units) {
      if (a.takingCover || !Y.own[a.id]) continue;
      const pa = drawP(Y, a.id);
      const aim = kindOf(a.id) === "mortar" ? aimOf(state, y) : null;
      if (aim === -1) continue;
      let best = 0;
      for (const t of I.units) {
        if (aim !== null && t.hex !== aim) continue;
        // Only another giant can hurt a giant.
        const giant = isGiant(t.id);
        if (giant && !isGiant(a.id)) continue;
        const chance = attackOdds(state, a, t, aim !== null ? "blast" : giant ? "fell" : "shoot").chance;
        const k = worthAs(t.id, x)!;
        // A hit takes a card: one hit less to take, and a card less in the deck.
        let value = hpOf(w, k, I.own[t.id]) - hpOf(w, k, Math.max(0, I.own[t.id] - 1)) + (w.deck * w.card[k]) / Math.max(1, I.total);
        if (!I.vul[t.id]) value += k === "rifles" ? w.inf : 2 * w.card[k];
        best = aim !== null ? best + chance * value : Math.max(best, chance * value);
        if (t === lastInf) pinLambda += pa * chance;
      }
      attacks.push(pa * best);
    }
    attacks.sort((a, b) => b - a);
    add("danger", -careful * w.danger * weight(y) * ((attacks[0] ?? 0) + (attacks[1] ?? 0) + (attacks[2] ?? 0)));
    // Where a pinned side plays on, losing the last infantry does not lose the battle.
    if (lastInf && sc.pinWins) pinRisk[x] = atLeast(I.vul[lastInf.id] + 1, pinLambda);
  }

  // The chance each side wins outright on its next turn: by its goal, or by pinning the other.
  for (const x of [0, 1] as Side[]) {
    const chance = 1 - (1 - capWin[x]) * (1 - pinRisk[other(x)]);
    score[x] += w.win * 10 * weight(x) * chance;
    if (parts) parts[`${x}.win`] = w.win * 10 * weight(x) * chance;
  }
  return score[me] - score[other(me)];
}

/** The kind whose worth a card has. The Shadow's Olog is worth a heavy giant, not a light one. */
const worthAs = (t: CardType, side: Side): UnitKind | null => (t === "giantLight" && side === 1 ? "giantHeavy" : CARDS[t].kind ?? null);
