// The arena: computer opponents and simulated people play each other on the
// battlefields, and it measures who wins, how many rounds a battle lasts,
// how it ends, when the first capture comes, which orders are given and how
// long a battle would take a person. It is a yardstick for every change to
// the computer; run it with `ARENA=… npx vitest run src/game/ai/arena.test.ts`.

import { ControlRule, Side, kindOf, UnitId } from "../engine/data";
import { Action, GameState, applyAction, newGame } from "../engine/engine";
import { aiAction as classicAction } from "../engine/ai";
import { AiConfig, LEVELS, Level, STANDARD, computerAction } from "./index";
import { PERSONAS, Persona, personaAction } from "./persona";
import { makeRng, Rng } from "./rng";

export interface Player {
  name: string;
  /** A person: its time counts as thinking time. A computer: it plays at the app's pace. */
  person: boolean;
  act(state: GameState, side: Side, rng: Rng): { action: Action; seconds?: number };
}

/** The app's pace for the computer: 1.5 s pause and about 1 s of animation per order. */
export const AI_ORDER_SECONDS = 2.5;
/** A new round: cards are dealt with a short animation. */
export const ROUND_SECONDS = 3;

export const classic: Player = {
  name: "classic",
  person: false,
  act: (s, side) => ({ action: classicAction(s, side)! }),
};

export const computer = (cfg: AiConfig = STANDARD): Player => ({
  name: cfg.name,
  person: false,
  act: (s, side, rng) => ({ action: computerAction(s, side, cfg, Math.floor(rng() * 2 ** 31))! }),
});

export const person = (p: Persona): Player => ({
  name: p.name,
  person: true,
  act: (s, side, rng) => personaAction(s, side, p, rng),
});

export const PLAYERS: Record<string, Player> = {
  classic,
  ...Object.fromEntries(Object.values(LEVELS).map((cfg) => [cfg.name, computer(cfg)])),
  ...Object.fromEntries(PERSONAS.map((p) => [p.name, person(p)])),
};

/**
 * A variant of a computer level (the Commander unless "level" says another)
 * for experiments, from JSON: weights, search and handicap to change, e.g.
 * {"w":{"press":25},"skip":["suppress"]} or {"level":"veteran","temperature":14}.
 */
export function variant(name: string, json: string): Player {
  const v = JSON.parse(json) as {
    level?: Level;
    w?: Partial<AiConfig["weights"]>;
    width?: number[];
    worlds?: number;
    skip?: string[];
    temperature?: number;
    blind?: number;
    looseBid?: number;
  };
  const base = v.level ? LEVELS[v.level] : STANDARD;
  return computer({
    ...base,
    name,
    weights: { ...base.weights, ...v.w },
    search: { ...base.search, ...(v.width ? { width: v.width } : {}), ...(v.worlds ? { worlds: v.worlds } : {}), ...(v.skip ? { skip: v.skip } : {}) },
    ...(v.temperature !== undefined ? { temperature: v.temperature } : {}),
    ...(v.blind !== undefined ? { blind: v.blind } : {}),
    ...(v.looseBid !== undefined ? { looseBid: v.looseBid } : {}),
  });
}

export interface GameResult {
  winner: Side;
  rounds: number;
  end: "goal" | "pin" | "cap" | "out";
  firstCapture: number | null;
  captures: number;
  /** Orders given per side, by order (attacks by the attacking kind). */
  orders: [Record<string, number>, Record<string, number>];
  /** A person's thinking and entering time plus the computer's pace, in seconds. */
  seconds: number;
  /** Milliseconds each side spent choosing, and how many choices. */
  ms: [number, number];
  choices: [number, number];
  /** Cards each side owns at the start of round 6 (or at the end, if sooner) and at the end, and its Dread at the end. */
  deck6: [number, number];
  deck: [number, number];
  dread: [number, number];
}

/** All the cards a side owns: hand, deck, discard pile, played and bid. */
export function cardsOwned(s: GameState, side: Side, type?: string): number {
  const p = s.players[side];
  const bid = s.bids[side];
  const piles = [p.hand, p.deck, p.discard, p.played, bid ? [bid] : []];
  return piles.reduce((n, pile) => n + pile.filter((c) => !type || c.type === type).length, 0);
}

export function playGame(map: string, seed: number, players: [Player, Player], maxRounds = Number(process.env.ARENA_MAX_ROUNDS ?? 60)): GameResult {
  let s = newGame(map, seed, { control: process.env.ARENA_CONTROL as ControlRule | undefined, reinforcements: !!process.env.ARENA_REINFORCEMENTS });
  const rng = makeRng(seed ^ 0x5bd1e995);
  const res: GameResult = {
    winner: 0,
    rounds: 0,
    end: "goal",
    firstCapture: null,
    captures: 0,
    orders: [{}, {}],
    seconds: 0,
    ms: [0, 0],
    choices: [0, 0],
    deck6: [0, 0],
    deck: [0, 0],
    dread: [0, 0],
  };
  let deck6: [number, number] | null = null;
  while (s.phase !== "over" && s.round <= maxRounds) {
    const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
    const round = s.round;
    const t0 = performance.now();
    const { action, seconds } = players[side].act(s, side, rng);
    res.ms[side] += performance.now() - t0;
    res.choices[side] += 1;
    if (action.t === "play") {
      const kind = action.act === "shoot" || action.act === "suppress" || action.act === "fell" ? `${action.act}:${kindOf(unitType(s, side, action))}` : action.act;
      res.orders[side][kind] = (res.orders[side][kind] ?? 0) + 1;
    }
    if (players[side].person) res.seconds += seconds ?? 0;
    else if (action.t === "play") res.seconds += AI_ORDER_SECONDS;
    s = applyAction(s, action);
    for (const e of s.events) {
      if (e.kind !== "capture") continue;
      res.captures += 1;
      res.firstCapture ??= s.round;
    }
    if (s.round !== round) res.seconds += ROUND_SECONDS;
    if (s.round === 6 && !deck6) deck6 = [cardsOwned(s, 0), cardsOwned(s, 1)];
  }
  res.rounds = s.round;
  res.deck = [cardsOwned(s, 0), cardsOwned(s, 1)];
  res.deck6 = deck6 ?? res.deck;
  res.dread = [cardsOwned(s, 0, "static"), cardsOwned(s, 1, "static")];
  if (s.phase !== "over") {
    res.winner = s.players[0].vp >= s.players[1].vp ? 0 : 1;
    res.end = "cap";
    return res;
  }
  res.winner = s.winner!;
  const text = s.log[s.log.length - 1]?.text ?? "";
  res.end = text.includes("pinned") ? "pin" : text.includes("Round limit") ? "cap" : text.includes("no units left") ? "out" : "goal";
  return res;
}

/** The unit an order is given with: the card's own unit, or the one Guide moves. */
function unitType(s: GameState, side: Side, a: Extract<Action, { t: "play" }>): UnitId {
  if (a.mover) return a.mover;
  return s.players[side].hand.find((c) => c.id === a.cardId)!.type as UnitId;
}

export interface MatchReport {
  title: string;
  games: number;
  /** Share of battles the first player won (it plays each side half the time). */
  firstWins: number;
  firstWinsBySide: [number, number];
  rounds: { median: number; p10: number; p90: number; mean: number };
  ends: Record<string, number>;
  firstCapture: number | null;
  captures: number;
  minutes: { median: number; p90: number } | null;
  msPerChoice: [number, number];
  orders: [Record<string, number>, Record<string, number>];
  /** Per player, the mean cards owned at round 6 and at the end, and the mean Dread at the end. */
  deck6: [number, number];
  deck: [number, number];
  dread: [number, number];
}

const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

/** Play a match: `games` battles, the first player taking each side in turn. */
export function match(map: string, a: Player, b: Player, games: number, seed0 = 1): MatchReport {
  const results: Array<GameResult & { aSide: Side }> = [];
  for (let g = 0; g < games; g++) {
    const aSide: Side = g % 2 === 0 ? 0 : 1;
    const players: [Player, Player] = aSide === 0 ? [a, b] : [b, a];
    results.push({ ...playGame(map, (seed0 + g) * 7919 + 13, players), aSide });
  }
  const rounds = results.map((r) => r.rounds);
  const ends: Record<string, number> = {};
  for (const r of results) ends[r.end] = (ends[r.end] ?? 0) + 1;
  const caps = results.map((r) => r.firstCapture).filter((x): x is number => x !== null);
  const people = a.person || b.person;
  const ms: [number, number] = [0, 0];
  const n: [number, number] = [0, 0];
  const orders: [Record<string, number>, Record<string, number>] = [{}, {}];
  const deck6: [number, number] = [0, 0];
  const deck: [number, number] = [0, 0];
  const dread: [number, number] = [0, 0];
  for (const r of results) {
    for (const side of [0, 1] as Side[]) {
      const who = side === r.aSide ? 0 : 1;
      ms[who] += r.ms[side];
      n[who] += r.choices[side];
      deck6[who] += r.deck6[side] / games;
      deck[who] += r.deck[side] / games;
      dread[who] += r.dread[side] / games;
      for (const [k, v] of Object.entries(r.orders[side])) orders[who][k] = (orders[who][k] ?? 0) + v;
    }
  }
  const bySide = (side: Side) => {
    const own = results.filter((r) => r.aSide === side);
    return own.length ? own.filter((r) => r.winner === side).length / own.length : 0;
  };
  return {
    title: `${a.name} vs ${b.name} on ${map}`,
    games,
    firstWins: results.filter((r) => r.winner === r.aSide).length / games,
    firstWinsBySide: [bySide(0), bySide(1)],
    rounds: { median: quantile(rounds, 0.5), p10: quantile(rounds, 0.1), p90: quantile(rounds, 0.9), mean: rounds.reduce((x, y) => x + y, 0) / games },
    ends,
    firstCapture: caps.length ? quantile(caps, 0.5) : null,
    captures: results.reduce((x, r) => x + r.captures, 0) / games,
    minutes: people
      ? { median: quantile(results.map((r) => r.seconds / 60), 0.5), p90: quantile(results.map((r) => r.seconds / 60), 0.9) }
      : null,
    msPerChoice: [ms[0] / Math.max(1, n[0]), ms[1] / Math.max(1, n[1])],
    orders,
    deck6,
    deck,
    dread,
  };
}

const pct = (x: number) => `${Math.round(100 * x)}%`;

/** One line per match, as a Markdown table row. */
export function reportRow(r: MatchReport): string {
  const ends = Object.entries(r.ends)
    .sort((x, y) => y[1] - x[1])
    .map(([k, v]) => `${k} ${pct(v / r.games)}`)
    .join(", ");
  return `| ${r.title} | ${r.games} | ${pct(r.firstWins)} (${pct(r.firstWinsBySide[0])}/${pct(r.firstWinsBySide[1])}) | ${r.rounds.median} (${r.rounds.p10}–${r.rounds.p90}) | ${ends} | ${r.firstCapture ?? "–"} | ${r.captures.toFixed(1)} | ${r.minutes ? `${r.minutes.median.toFixed(0)} (${r.minutes.p90.toFixed(0)})` : "–"} | ${r.msPerChoice.map((m) => m.toFixed(1)).join(" / ")} | ${[0, 1].map((i) => `${r.deck6[i].toFixed(0)}→${r.deck[i].toFixed(0)} (${r.dread[i].toFixed(1)})`).join(" / ")} |`;
}

export const REPORT_HEADER =
  "| Match | Games | First player wins (as Alliance/Shadow) | Rounds median (p10–p90) | Ends | First capture | Captures | Minutes median (p90) | ms per choice | Cards r6→end (Dread) |\n|---|---|---|---|---|---|---|---|---|---|";

/** The order mix of each player in a match, as shares. */
export function orderMix(r: MatchReport): string {
  return r.orders
    .map((o, i) => {
      const total = Object.values(o).reduce((x, y) => x + y, 0) || 1;
      const parts = Object.entries(o)
        .sort((x, y) => y[1] - x[1])
        .map(([k, v]) => `${k} ${pct(v / total)}`)
        .join(", ");
      return `${i === 0 ? r.title.split(" vs ")[0] : r.title.split(" vs ")[1].split(" on ")[0]}: ${parts}`;
    })
    .join("\n");
}
