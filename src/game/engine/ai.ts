// A simple greedy opponent for offline play. It scores every legal
// (card, action, target) and plays the best one.

import { CARDS,
  cardDef, CardType, Side, TERRAIN, UnitId, colOf, distance, isGiant, kindOf, other, rowOf } from "./data";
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
  strength,
  unitOf,
  waypoints,
  spawnHex,
} from "./engine";

interface Scored {
  action: Action;
  score: number;
}

function reinforcePicks(state: GameState, side: Side, n: number, pool?: CardType[]): CardType[] {
  const reserve = { ...state.players[side].reserve };
  const have = (t: CardType) => strength(state, side, t);
  const picks: CardType[] = [];
  const extra: Partial<Record<CardType, number>> = {};
  const isOff = (t: CardType) => CARDS[t].role === "unit" && unitOf(state, side, t as UnitId).hex < 0;
  for (let i = 0; i < n; i++) {
    const choices = reinforceable(state, side, pool).filter(
      (t) => reserve[t] > 0,
    );
    if (!choices.length) break;
    // Units that wait for a card to come to the board first, then strengthen thin units.
    const offBoard = (t: CardType) => (isOff(t) && !extra[t] && !(state.joinOnPlay && have(t)) ? 4 : 0);
    const weight = (t: CardType) =>
      have(t) + (extra[t] ?? 0) - offBoard(t) - (CARDS[t].kind === "rifles" ? 1.5 : CARDS[t].kind === "heavy" ? 0.5 : 0);
    choices.sort((a, b) => weight(a) - weight(b));
    const pick = choices[0];
    picks.push(pick);
    reserve[pick] -= 1;
    extra[pick] = (extra[pick] ?? 0) + 1;
  }
  return picks;
}

/** A Blast at these units: the enemy's hits count for, the side's own against. */
function blastValue(state: GameState, side: Side, engine: Unit, units: Unit[]): number {
  let worth = 0;
  for (const target of units) {
    // A Blast cannot hurt giants.
    if (isGiant(target.id)) continue;
    const chance = attackOdds(state, engine, target, "blast").chance;
    const value = 26 + (strength(state, target.side, target.id) === 1 ? 22 : 0) + (kindOf(target.id) === "rifles" ? 6 : 0);
    worth += (target.side === side ? -1.2 : 1) * chance * value;
  }
  return worth;
}

function scoreCard(state: GameState, side: Side, card: Card): Scored[] {
  const sc = scenarioOf(state);
  const foes = activeUnits(state, other(side));
  const out: Scored[] = [];
  const cardBase = { t: "play" as const, side, cardId: card.id };
  const wanted = Object.keys(sc.objectives)
    .map(Number)
    .filter((h) => state.flags[h] !== side);
  const nearest = (hex: number, targets: number[]) =>
    targets.length ? Math.min(...targets.map((t) => distance(sc, hex, t))) : 0;

  for (const option of cardOptions(state, side, card)) {
    if (!option.enabled) continue;
    const unit = actingUnit(state, side, card, option);
    // Guide is a 1-hex move: score it as such.
    const base = { ...cardBase, back: option.back, mover: option.mover, ...(option.movers ? { movers: option.movers } : {}) };
    const act = option.act === "guide" || option.act === "advance" ? "move" : option.act;
    const at = out.length;
    switch (act) {
      case "hold":
        out.push({ action: { ...base, act: "hold" }, score: 0 });
        break;
      case "fallback":
        // Never worth a real order; the computer keeps its deck whole.
        out.push({ action: { ...base, act: "fallback" }, score: -1 });
        break;
      case "recover":
        out.push({ action: { ...base, act: option.act }, score: 15 });
        break;
      case "rally":
        out.push({ action: { ...base, act: "rally" }, score: 100 });
        break;
      case "fix":
        out.push({ action: { ...base, act: "fix" }, score: 30 });
        break;
      case "conceal":
        out.push({ action: { ...base, act: "conceal" }, score: 9 });
        break;
      case "push":
        // Getting a played card back is worth about one more order.
        out.push({ action: { ...base, act: "push" }, score: kindOf(option.back as UnitId) === "rifles" ? 20 : 16 });
        break;
      case "reinforce":
      {
        const picks = reinforcePicks(state, side, option.spec.n ?? 1, option.pool);
        out.push({ action: { ...base, act: "reinforce", picks }, score: (13 + state.round * 0.5) * (1 + 0.3 * (picks.length - 1)) });
      }
        break;
      case "capture":
        {
          // Control is everything: taking a hex from the enemy swings twice its value.
          const value = sc.objectives[unit!.hex];
          const steal = state.flags[unit!.hex] !== undefined;
          out.push({ action: { ...base, act: option.act }, score: 60 + 15 * value + (steal ? 15 * value : 0) });
        }
        break;
      case "camp":
        for (const hex of option.targets!) {
          const nearer = nearest(spawnHex(state, side), wanted) - nearest(hex, wanted);
          if (nearer > 0) out.push({ action: { ...base, act: "camp", hex }, score: 6 * nearer });
        }
        break;
      case "aim":
        // Aim where a Blast would hurt the enemy most now: worth half a Blast, as that takes another card.
        for (const hex of option.targets!) {
          const worth = blastValue(state, side, unit!, unitsAt(state, hex));
          if (worth > 0) out.push({ action: { ...base, act: "aim", hex }, score: 0.5 * worth - 2 });
        }
        break;
      case "blast":
        out.push({ action: { ...base, act: "blast", hex: option.targets![0] }, score: blastValue(state, side, unit!, blastTargets(state, side)) });
        break;
      case "shoot":
      case "suppress":
      case "fell":
        for (const id of option.units!) {
          const target = unitOf(state, other(side), id);
          const odds = attackOdds(state, unit!, target, act);
          const left = strength(state, target.side, target.id);
          // Taking out the enemy's last infantry on the board pins them.
          const lastInfantry =
            !!scenarioOf(state).pinWins &&
            kindOf(target.id) === "rifles" && left === 1 && foes.filter((f) => kindOf(f.id) === "rifles").length === 1;
          // A routed unit with no card left only gets driven back.
          const value =
            act === "suppress"
              ? 12
              : target.routed && left === 0
                ? 3
                : 26 + (left === 1 ? 22 : 0) + (kindOf(target.id) === "rifles" ? 6 : 0) + (lastInfantry ? 25 : 0);
          out.push({ action: { ...base, act: option.act, target: id }, score: odds.chance * value });
        }
        break;
      case "move":
        for (const hex of option.targets!) {
          const cover = TERRAIN[sc.terrain[hex]!].cover - TERRAIN[sc.terrain[unit!.hex]!].cover;
          const scouting = kindOf(unit!.id) === "pathfinder";
          let score: number;
          if (kindOf(unit!.id) === "rifles") {
            // Head for objectives the Pathfinder has already opened up.
            // Skip objectives another of our Rifles already stands on.
            const free = wanted.filter(
              (h) => !liveUnits(state, side).some((u) => u !== unit && u.hex === h && kindOf(u.id) === "rifles"),
            );
            const open = free.filter((h) => onPath(state, side, h));
            const goals = open.length ? open : free.length ? free : wanted;
            score = 12 * (nearest(unit!.hex, goals) - nearest(hex, goals)) + cover;
            if (hex in sc.objectives && state.flags[hex] !== side) score += 10;
          } else {
            const kind = kindOf(unit!.id);
            const ideal = kind === "marksman" ? 5 : kind === "heavy" || kind === "mortar" ? 4 : isGiant(unit!.id) ? 1 : 2;
            const foeHexes = foes.map((f) => f.hex);
            score =
              4 * (Math.abs(nearest(unit!.hex, foeHexes) - ideal) - Math.abs(nearest(hex, foeHexes) - ideal)) +
              2 * cover;
            if (scouting) {
              // Scouting: open new hexes, above all towards objectives not yet on a path.
              const unscouted = wanted.filter((h) => !onPath(state, side, h));
              score += 10 * (nearest(unit!.hex, unscouted) - nearest(hex, unscouted)) + (onPath(state, side, hex) ? 0 : 4);
            }
          }
          // An Advance moves every giant of the group.
          if (option.movers) score *= option.movers.length;
          // Break ties the same way for both sides (maps mirror top to bottom):
          // prefer moving forward, then the same column choice.
          const forward = side === 0 ? -rowOf(sc, hex) : rowOf(sc, hex);
          score += 0.01 * forward + 0.001 * colOf(sc, hex);
          // A Dash of 2 goes one way or the other round: each way is an order of its own.
          // (A detour to a hex next to the scouts only costs more here, so it is left out.)
          const ways = option.act === "move" && scouting && distance(sc, unit!.hex, hex) === 2 ? waypoints(state, unit!, hex) : [];
          for (const via of ways.length ? ways : [undefined]) {
            // Every new path marker costs a Dread card: scout with purpose.
            const cost = scouting ? 3 * scoutCost(state, side, newPaths(state, unit!, hex, via).length) : 0;
            out.push({ action: { ...base, act: option.act, hex, ...(via === undefined ? {} : { via }) }, score: score - cost });
          }
        }
        break;
    }
    // Guiding spends the Captain's card on a short move: slightly less attractive than a unit's own move.
    if (option.act === "guide") for (let i = at; i < out.length; i++) out[i].score -= 1;
  }
  return out;
}

const best = (items: Scored[]): Scored => items.reduce((a, b) => (b.score > a.score ? b : a));

/** The AI's next action for `side`, or null if it has nothing to do. */
/**
 * The Stalingrad rule: where the side drives the first waiting routed unit, or undefined to leave it where it
 * stands. An enemy unit is driven off an objective, else further from the objectives, where it holds less once it
 * rallies. The side's own unit (hit by its own Blast) is left where it stands.
 */
export function retreatChoice(state: GameState, side: Side): number | undefined {
  const r = state.retreat?.[0];
  if (!r || r.side === side) return undefined;
  const sc = scenarioOf(state);
  const objectives = Object.keys(sc.objectives).map(Number);
  const far = (hex: number) => (objectives.length ? Math.min(...objectives.map((o) => distance(sc, hex, o))) : 0);
  const here = far(unitOf(state, r.side, r.unit).hex);
  const best = [...r.hexes].sort((a, b) => far(b) - far(a) || a - b)[0];
  return best !== undefined && far(best) > here ? best : undefined;
}

/** The Stalingrad rule: the order to deal with a routed unit waiting to be driven back, if the side must. */
export function driveAction(state: GameState, side: Side): Action | null {
  if (state.phase !== "play" || state.active !== side || !state.retreat?.length) return null;
  const hex = retreatChoice(state, side);
  return hex === undefined ? { t: "drive", side } : { t: "drive", side, hex };
}

export function aiAction(state: GameState, side: Side): Action | null {
  const drive = driveAction(state, side);
  if (drive) return drive;
  const hand = state.players[side].hand;
  if (state.phase === "bid") {
    if (state.bidReady[side] || !hand.length) return null;
    // Bid the card we would miss least; break ties with higher initiative.
    const ranked = hand
      .map((card) => ({
        card,
        value: card.type === "static" ? -1 : best(scoreCard(state, side, card)).score,
      }))
      .sort((a, b) => a.value - b.value || cardDef(b.card.type, side).initiative - cardDef(a.card.type, side).initiative);
    return { t: "bid", side, cardId: ranked[0].card.id };
  }
  if (state.phase !== "play" || state.active !== side || !hand.length) return null;
  return best(hand.flatMap((card) => scoreCard(state, side, card))).action;
}
