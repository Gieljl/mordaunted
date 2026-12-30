// Every order the computer could give now, each with a quick first guess of
// its worth (the prior). The prior only decides which orders are looked at
// closely; the plan itself is judged by evaluate().

import { CARDS, CardType, Side, TERRAIN, UnitId, distance, isGiant, kindOf, other } from "../engine/data";
import {
  Action,
  Card,
  GameState,
  Unit,
  actingUnit,
  activeUnits,
  attackOdds,
  blastTargets,
  cardOptions,
  unitsAt,
  liveUnits,
  newPaths,
  onPath,
  reinforceable,
  scenarioOf,
  scoutCost,
  spawnHex,
  strength,
  unitOf,
  waypoints,
} from "../engine/engine";

export type PlayAction = Extract<Action, { t: "play" }>;

export interface Cand {
  action: PlayAction;
  /** Quick guess of the order's worth, to sort and prune with. */
  prior: number;
  /** Orders with the same key have the same effect (two cards of one type). */
  key: string;
  /** An attack: its chance to hit, for the planner's chance node. */
  chance?: number;
  dice?: number;
}

/** Ways to spend a Reinforce: classic (balanced), infantry first, or firepower first. */
type PickStyle = "classic" | "infantry" | "fire";

function reinforcePicks(state: GameState, side: Side, n: number, style: PickStyle, pool?: CardType[]): CardType[] {
  const reserve = { ...state.players[side].reserve };
  const picks: CardType[] = [];
  const extra: Partial<Record<CardType, number>> = {};
  const isOff = (t: CardType) => CARDS[t].role === "unit" && unitOf(state, side, t as UnitId).hex < 0;
  for (let i = 0; i < n; i++) {
    const choices = reinforceable(state, side, pool).filter((t) => reserve[t] > 0);
    if (!choices.length) break;
    const kind = (t: CardType) => (CARDS[t].role === "unit" ? kindOf(t as UnitId) : null);
    const have = (t: CardType) => strength(state, side, t) + (extra[t] ?? 0);
    const weight = (t: CardType) => {
      // A unit off the board first, unless a card that can bring it there is in the deck already.
      const off = isOff(t) && !extra[t] && !(state.joinOnPlay && have(t)) ? 4 : 0;
      const k = kind(t);
      if (style === "infantry") return have(t) - off - (k === "rifles" ? 10 : 0);
      if (style === "fire") return have(t) - off - (k === "heavy" || k === "marksman" || k === "mortar" || k === "giantLight" || k === "giantHeavy" ? 10 : 0);
      return have(t) - off - (k === "rifles" ? 1.5 : k === "heavy" ? 0.5 : 0);
    };
    choices.sort((a, b) => weight(a) - weight(b));
    picks.push(choices[0]);
    reserve[choices[0]] -= 1;
    extra[choices[0]] = (extra[choices[0]] ?? 0) + 1;
  }
  return picks;
}

const keyOf = (a: PlayAction, type: CardType) =>
  `${type}|${a.act}|${a.hex ?? ""}|${a.target ?? ""}|${a.back ?? ""}|${a.movers?.join(",") ?? a.mover ?? ""}|${a.picks?.join(",") ?? ""}|${a.via ?? ""}`;

/**
 * The ways the scouts' Dash can go to `hex`: on a move of 2 each hex on the
 * way that opens other paths (two ways that open the same are one order); to a
 * hex next to them straight there (undefined), or by way of another hex next to
 * them that this opens as well.
 */
function scoutWays(state: GameState, unit: Unit, hex: number): Array<number | undefined> {
  const ways = waypoints(state, unit, hex);
  const straight = distance(scenarioOf(state), unit.hex, hex) === 1;
  const all: Array<number | undefined> = straight || !ways.length ? [undefined, ...ways] : ways;
  const seen = new Set<string>();
  return all.filter((via) => {
    const opens = newPaths(state, unit, hex, via).join(",");
    if (seen.has(opens)) return false;
    seen.add(opens);
    return true;
  });
}

/**
 * What a siege engine's Blast on `hex` is worth: per unit there, its chance to
 * be hit times the worth of the hit, the enemy's counting for, the side's own
 * against.
 */
export function blastWorth(state: GameState, side: Side, engine: Unit, units: Unit[]): number {
  let worth = 0;
  for (const target of units) {
    // A Blast cannot hurt giants.
    if (isGiant(target.id)) continue;
    const chance = attackOdds(state, engine, target, "blast").chance;
    const left = strength(state, target.side, target.id);
    const value = 26 + (left <= 1 ? 22 : 0) + (kindOf(target.id) === "rifles" ? 8 : 0);
    worth += (target.side === side ? -1.2 : 1) * chance * value;
  }
  return worth;
}

/** All orders the side can give with the cards in its hand, without duplicates. */
export function candidates(state: GameState, side: Side): Cand[] {
  const out = new Map<string, Cand>();
  for (const card of state.players[side].hand) {
    for (const c of cardCandidates(state, side, card)) {
      const known = out.get(c.key);
      if (!known || known.prior < c.prior) out.set(c.key, c);
    }
  }
  return [...out.values()];
}

/** The orders one card offers. */
export function cardCandidates(state: GameState, side: Side, card: Card): Cand[] {
  const sc = scenarioOf(state);
  const foes = activeUnits(state, other(side));
  const out: Cand[] = [];
  const add = (action: PlayAction, prior: number, extra: Partial<Cand> = {}) =>
    out.push({ action, prior, key: keyOf(action, card.type), ...extra });
  const wanted = Object.keys(sc.objectives)
    .map(Number)
    .filter((h) => state.flags[h] !== side);
  const nearest = (hex: number, targets: number[]) => (targets.length ? Math.min(...targets.map((t) => distance(sc, hex, t))) : 0);

  for (const option of cardOptions(state, side, card)) {
    if (!option.enabled) continue;
    const unit = actingUnit(state, side, card, option);
    const base = { t: "play" as const, side, cardId: card.id, act: option.act, back: option.back, mover: option.mover, ...(option.movers ? { movers: option.movers } : {}) };
    switch (option.act) {
      case "hold":
        add({ ...base }, card.type === "static" ? 0 : -6);
        break;
      case "fallback":
        add({ ...base }, -8);
        break;
      case "recover":
        add({ ...base }, 15);
        break;
      case "rally":
        add({ ...base }, 40);
        break;
      case "fix":
        add({ ...base }, 30);
        break;
      case "conceal":
        add({ ...base }, 9);
        break;
      case "push":
        add({ ...base }, kindOf(option.back as UnitId) === "rifles" ? 22 : 16);
        break;
      case "reinforce": {
        const seen = new Set<string>();
        for (const style of ["classic", "infantry", "fire"] as PickStyle[]) {
          const picks = reinforcePicks(state, side, option.spec.n ?? 1, style, option.pool);
          const id = picks.join(",");
          if (!picks.length || seen.has(id)) continue;
          seen.add(id);
          add({ ...base, picks }, (13 + state.round * 0.5) * (1 + 0.3 * (picks.length - 1)) - (style === "classic" ? 0 : 1));
        }
        break;
      }
      case "capture": {
        const value = sc.objectives[unit!.hex];
        const steal = state.flags[unit!.hex] !== undefined;
        add({ ...base }, 60 + 15 * value + (steal ? 15 * value : 0));
        break;
      }
      case "camp": {
        // Closer to the objectives still to be won, for units that come back.
        const now = nearest(spawnHex(state, side), wanted);
        for (const hex of option.targets!) if (nearest(hex, wanted) < now) add({ ...base, hex }, 6 * (now - nearest(hex, wanted)));
        break;
      }
      case "aim": {
        // Only where a Blast would hurt the enemy now; a Blast needs another card, so worth half.
        const hexes = option
          .targets!.map((hex) => ({ hex, v: blastWorth(state, side, unit!, unitsAt(state, hex)) }))
          .filter((h) => h.v > 0)
          .sort((a, b) => b.v - a.v);
        for (const { hex, v } of hexes.slice(0, 3)) add({ ...base, hex }, 0.5 * v - 2);
        break;
      }
      case "blast": {
        const targets = blastTargets(state, side);
        // The planner weighs a hit on the first unit (the enemy's, where there is one) against all missing.
        const chance = attackOdds(state, unit!, targets[0], "blast").chance;
        add({ ...base, hex: option.targets![0] }, blastWorth(state, side, unit!, targets), { chance, dice: targets.length });
        break;
      }
      case "shoot":
      case "suppress":
      case "fell":
        for (const id of option.units!) {
          const target = unitOf(state, other(side), id);
          const odds = attackOdds(state, unit!, target, option.act);
          const left = strength(state, target.side, target.id);
          const lastInfantry =
            kindOf(target.id) === "rifles" && left <= 1 && foes.filter((f) => kindOf(f.id) === "rifles").length === 1;
          // A routed unit with no card left only gets driven back.
          const value =
            option.act === "suppress"
              ? 12 + (kindOf(target.id) === "rifles" ? 6 : 0)
              : target.routed && left === 0
                ? 3
                : 26 + (left <= 1 ? 22 : 0) + (kindOf(target.id) === "rifles" ? 8 : 0) + (lastInfantry ? 40 : 0);
          add({ ...base, target: id }, odds.chance * value, { chance: odds.chance, dice: odds.dice });
        }
        break;
      case "move":
      case "guide":
      case "advance":
        for (const hex of option.targets!) {
          const cover = TERRAIN[sc.terrain[hex]!].cover - TERRAIN[sc.terrain[unit!.hex]!].cover;
          const scouting = kindOf(unit!.id) === "pathfinder" && option.act === "move";
          let score: number;
          if (kindOf(unit!.id) === "rifles") {
            const free = wanted.filter(
              (h) => !liveUnits(state, side).some((u) => u !== unit && u.hex === h && kindOf(u.id) === "rifles"),
            );
            const open = free.filter((h) => onPath(state, side, h));
            const goals = open.length ? open : free.length ? free : wanted;
            score = 12 * (nearest(unit!.hex, goals) - nearest(hex, goals)) + cover;
            if (hex in sc.objectives && state.flags[hex] !== side) score += 10;
          } else {
            const kind = kindOf(unit!.id);
            const ideal = kind === "marksman" || kind === "mortar" ? 4 : kind === "heavy" ? 3 : isGiant(unit!.id) ? 1 : 2;
            const foeHexes = foes.map((f) => f.hex);
            score =
              4 * (Math.abs(nearest(unit!.hex, foeHexes) - ideal) - Math.abs(nearest(hex, foeHexes) - ideal)) + 2 * cover;
            if (scouting) {
              const unscouted = wanted.filter((h) => !onPath(state, side, h));
              score += 10 * (nearest(unit!.hex, unscouted) - nearest(hex, unscouted)) + (onPath(state, side, hex) ? 0 : 4);
            }
          }
          // An Advance moves every giant of the group.
          if (option.movers) score *= option.movers.length;
          // A Dash of 2 goes one way or the other round: each way that opens other paths is an order of its own.
          for (const via of scouting ? scoutWays(state, unit!, hex) : [undefined]) {
            const cost = scouting ? 3 * scoutCost(state, side, newPaths(state, unit!, hex, via).length) : 0;
            add({ ...base, hex, ...(via === undefined ? {} : { via }) }, score - cost - (option.act === "guide" ? 1 : 0));
          }
        }
        break;
    }
  }
  return out;
}
