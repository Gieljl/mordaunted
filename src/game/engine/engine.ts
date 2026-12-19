// Mordaunted rules engine.
//
// The engine is a pure reducer: applyAction(state, action) returns a new,
// JSON-serialisable state. All randomness comes from a seed stored in the
// state, and every action is one small JSON object. That keeps offline play
// simple and lets an online, turn-based server run the exact same code and
// send each player only viewFor(state, side).

import {
  goalOf,
  goalsText,
  campKey,
  ownCamps,
  ActionId,
  ActionSpec,
  ARMOR,
  CARDS,
  CARD_TYPES,
  CardType,
  DIE,
  cardDef,
  HAND_SIZE,
  HOLD,
  FALL_BACK,
  RECOVER,
  SIDES,
  Scenario,
  Side,
  TERRAIN,
  UNIT_IDS,
  UnitId,
  coverOf,
  distance,
  isHill,
  kindOf,
  lookName,
  movesFreely,
  squadTypes,
  getScenario,
  mirrorHex,
  neighbors,
  other,
} from "./data";

export interface Card {
  id: number;
  type: CardType;
}

export interface PlayerState {
  deck: Card[];
  hand: Card[];
  discard: Card[];
  /** Cards played this round, bids included. They reach the discard pile when the round ends. */
  played: Card[];
  reserve: Record<CardType, number>;
  lost: Record<CardType, number>;
  /** Victory points: the pennant value of the objectives this side controls right now. */
  vp: number;
}

export interface Unit {
  id: UnitId;
  side: Side;
  /** hex index, or -1 once the unit is eliminated */
  hex: number;
  /** Driven into cover by a Suppress hit: its next card must Regroup. */
  takingCover: boolean;
}

export type GameEvent =
  | {
      kind: "bid";
      types: [CardType | null, CardType | null];
      winner: Side;
      /** Both bids were equal: the holder of the initiative token kept it. */
      tie: boolean;
      /** The initiative token changed hands this round. */
      changed: boolean;
    }
  | {
      kind: "attack";
      side: Side;
      unit: UnitId;
      target: UnitId;
      from: number;
      to: number;
      rolls: number[];
      need: number;
      suppress: boolean;
      result: "miss" | "hit" | "eliminated" | "cover";
    }
  /** `via`: the hex a move of 2 passed through on its way. */
  | { kind: "move"; side: Side; unit: UnitId; from: number; to: number; via?: number }
  | { kind: "capture"; side: Side; unit: UnitId; to: number }
  /** Anything else; `act` says which action it was, when it came from a card. */
  | { kind: "other"; side: Side; text: string; act?: ActionId }
  /** End of a round: the victory points each side controls. */
  | { kind: "score"; held: [number, number] };

export interface LogEntry {
  round: number;
  side: Side | null;
  text: string;
}

export interface GameState {
  scenarioId: string;
  round: number;
  phase: "bid" | "play" | "over";
  /** Side whose orders are being played (play phase). */
  active: Side;
  /**
   * Holder of the initiative token: goes first this round and wins the next
   * tied bid. A higher bid takes the token over.
   */
  initiative: Side;
  turnsDone: number;
  bids: [Card | null, Card | null];
  bidReady: [boolean, boolean];
  players: [PlayerState, PlayerState];
  units: Unit[];
  flags: Record<number, Side>;
  seed: number;
  nextCardId: number;
  winner: Side | null;
  /**
   * Pathfinding: per side, the hexes its units may enter. A side starts with
   * its start and spawn hexes and the hexes around them; every hex its
   * Pathfinder enters is added.
   */
  paths: [number[], number[]];
  /** Ids of this round's bid cards: those were not played as orders. */
  bidIds: number[];
  /** Everything that happened as a result of the most recent action. */
  events: Array<GameEvent & { n: number }>;
  eventCount: number;
  log: LogEntry[];
  /** The tutorial only: per side, card types to put on top at the side's first reshuffle, in draw order. */
  restack?: [CardType[], CardType[]];
}

export type Action =
  | { t: "bid"; side: Side; cardId: number }
  | {
      t: "play";
      side: Side;
      cardId: number;
      act: ActionId;
      /** Push: the type of played card to take back into the hand. */
      back?: CardType;
      /** Guide: the friendly unit to move. */
      mover?: UnitId;
      /** Destination of a move. */
      hex?: number;
      /**
       * A move of 2 hexes (the scouts' Dash): the hex it passes through on the
       * way, the first of the two its player taps. Left out, the move goes the
       * way that opens the fewest new paths.
       */
      via?: number;
      /** Enemy unit an attack is aimed at. */
      target?: UnitId;
      picks?: CardType[];
    };

export interface Option {
  /** Unique within one card's options. */
  key: string;
  act: ActionId;
  /** Push: the type of played card it takes back into the hand. */
  back?: CardType;
  /** Guide: the friendly unit it moves. */
  mover?: UnitId;
  spec: ActionSpec;
  enabled: boolean;
  reason?: string;
  needs: "none" | "hex" | "picks";
  /** Hexes to highlight: move destinations, or hexes holding attackable enemies. */
  targets?: number[];
  /** Attackable enemy units (attacks only). */
  units?: UnitId[];
  /** Reinforce: the card types that may be picked. */
  pool?: CardType[];
}

// ---------------------------------------------------------------- helpers

function rand(state: GameState): number {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(state: GameState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const zeroCounts = () => Object.fromEntries(CARD_TYPES.map((t) => [t, 0])) as Record<CardType, number>;

export const scenarioOf = (state: GameState): Scenario => getScenario(state.scenarioId);

export const unitOf = (state: GameState, side: Side, id: UnitId): Unit =>
  state.units.find((u) => u.side === side && u.id === id)!;

export const unitsAt = (state: GameState, hex: number): Unit[] => state.units.filter((u) => u.hex === hex);

export const liveUnits = (state: GameState, side: Side): Unit[] =>
  state.units.filter((u) => u.side === side && u.hex >= 0);

/** Cards of a type the player still owns (deck, hand, discard, pending bid). */
export function strength(state: GameState, side: Side, type: CardType): number {
  const p = state.players[side];
  const count = (cards: Card[]) => cards.filter((c) => c.type === type).length;
  return count(p.deck) + count(p.hand) + count(p.discard) + count(p.played) + (state.bids[side]?.type === type ? 1 : 0);
}

function log(state: GameState, side: Side | null, text: string) {
  state.log.push({ round: state.round, side, text });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

function emit(state: GameState, event: GameEvent) {
  state.eventCount += 1;
  state.events.push({ ...event, n: state.eventCount });
}

const unitName = (side: Side, id: UnitId) => `${SIDES[side].name} ${cardDef(id, side).name}`;

/** The unit an option acts with: the guided unit or the card's own unit. */
export function actingUnit(state: GameState, side: Side, card: Card, option: Option): Unit | null {
  if (option.mover) return unitOf(state, side, option.mover);
  if (CARDS[card.type].role !== "unit") return null;
  const unit = unitOf(state, side, card.type as UnitId);
  // A unit off the board acts from its camp: that is where playing one of its actions brings it back.
  return unit.hex < 0 && returns(option.act) ? atCamp(state, unit) : unit;
}

/** Playing one of these with a card of a unit that is off the board brings the unit back at its camp. */
const returns = (act: ActionId) => act !== "hold" && act !== "fallback";

/** The unit as it stands once it is back at its camp, on the board and out of cover. */
const atCamp = (state: GameState, unit: Unit): Unit => ({ ...unit, hex: campHex(state, unit.side, unit.id), takingCover: false });

/** How the log names where a unit returns: the camp, or its own where each company has one. */
const campWords = (state: GameState) => (ownCamps(scenarioOf(state)) ? "its camp" : "the camp");

/** May units of this side enter the hex? Pathfinders go anywhere, the rest follow their paths. */
export const onPath = (state: GameState, side: Side, hex: number): boolean => state.paths[side].includes(hex);

/**
 * The hexes a move can pass through on its way to a hex 2 away: those next to
 * both the unit's hex and `to` that the unit may enter (one or two of them).
 * Empty when `to` is not 2 hexes away. Enemies do not block the way.
 */
export function waypoints(state: GameState, unit: Unit, to: number): number[] {
  const sc = scenarioOf(state);
  if (distance(sc, unit.hex, to) !== 2) return [];
  const free = movesFreely(unit.id);
  return neighbors(sc, unit.hex).filter(
    (n) => distance(sc, n, to) === 1 && TERRAIN[sc.terrain[n]!].passable && (free || onPath(state, unit.side, n)),
  );
}

/**
 * The hexes a move enters, in order: [to], or [via, to] for a move of 2. The
 * player chooses the hex it passes through (`via`); without one, the way that
 * opens the fewest new paths (the first such hex on a tie).
 */
export function routeOf(state: GameState, unit: Unit, to: number, via?: number): number[] {
  const ways = waypoints(state, unit, to);
  if (!ways.length) return [to];
  if (via !== undefined && ways.includes(via)) return [via, to];
  return [ways.find((h) => onPath(state, unit.side, h)) ?? ways[0], to];
}

/**
 * The hexes that become new paths when a Pathfinder moves to `to` (through
 * `via`, on a move of 2): every hex it enters on its route that is not a path
 * yet. Only those it enters: not the other way around.
 */
export function newPaths(state: GameState, unit: Unit, to: number, via?: number): number[] {
  return routeOf(state, unit, to, via).filter((hex) => !state.paths[unit.side].includes(hex));
}

/**
 * Dread a scouting move costs: 1 per new path marker, from the side's own
 * supply onto its discard pile, but never more than the supply holds.
 */
export const scoutCost = (state: GameState, side: Side, marks: number) => Math.min(marks, state.players[side].reserve.static);

/** Mark the hexes a Pathfinder enters on its route and pay 1 Dread per new marker. Returns [markers, Dread taken]. */
function scout(state: GameState, unit: Unit, to: number, via?: number): [number, number] {
  const fresh = newPaths(state, unit, to, via);
  state.paths[unit.side].push(...fresh);
  let dread = 0;
  for (let i = 0; i < fresh.length; i++) if (addStatic(state, unit.side)) dread += 1;
  return [fresh.length, dread];
}

/** Move 1 Dread from the side's supply to its discard pile (Conceal, scouting). Returns false if the supply is empty. */
function addStatic(state: GameState, side: Side): boolean {
  const p = state.players[side];
  if (p.reserve.static <= 0) return false;
  p.reserve.static -= 1;
  p.discard.push({ id: state.nextCardId++, type: "static" });
  return true;
}

/** Put a unit on a new hex, through `via` on a move of 2; a Pathfinder scouts its route. Returns [new path markers, Dread taken]. */
function relocate(state: GameState, unit: Unit, to: number, via?: number): [number, number] {
  const cost: [number, number] = kindOf(unit.id) === "pathfinder" ? scout(state, unit, to, via) : [0, 0];
  unit.hex = to;
  return cost;
}

// ---------------------------------------------------------------- setup

export interface SetupOptions {
  /** Per side, card types to put on top of the deck, in draw order (used by the tutorial). */
  stacks?: [CardType[], CardType[]];
  /** Per side, card types to put on top when the discard pile is first shuffled into a new deck (used by the tutorial). */
  restacks?: [CardType[], CardType[]];
  /** Who holds the initiative token at the start (otherwise the battlefield's choice, or chance). */
  initiative?: Side;
}

/** Move cards of the given types to the top of the deck so they are drawn in that order. */
function stackDeck(deck: Card[], order: CardType[]) {
  const top: Card[] = [];
  for (const type of order) {
    const i = deck.findIndex((c) => c.type === type);
    if (i >= 0) top.push(deck.splice(i, 1)[0]);
  }
  // The deck is drawn from the end.
  deck.push(...top.reverse());
}

export function newGame(scenarioId: string, seed: number, options: SetupOptions = {}): GameState {
  const sc = getScenario(scenarioId);
  const state: GameState = {
    scenarioId: sc.id,
    round: 1,
    phase: "bid",
    active: 0,
    initiative: 0,
    turnsDone: 0,
    bids: [null, null],
    bidReady: [false, false],
    players: [null as unknown as PlayerState, null as unknown as PlayerState],
    units: [],
    flags: {},
    seed: seed | 0,
    nextCardId: 1,
    winner: null,
    paths: [[], []],
    bidIds: [],
    events: [],
    eventCount: 0,
    log: [],
    ...(options.restacks ? { restack: [[...options.restacks[0]], [...options.restacks[1]]] as [CardType[], CardType[]] } : {}),
  };
  for (const side of [0, 1] as Side[]) {
    const deck: Card[] = [];
    for (const type of CARD_TYPES) {
      for (let i = 0; i < (sc.deck[type] ?? 0); i++) deck.push({ id: state.nextCardId++, type });
    }
    shuffle(state, deck);
    if (options.stacks) stackDeck(deck, options.stacks[side]);
    state.players[side] = {
      deck,
      hand: [],
      discard: [],
      played: [],
      reserve: { ...zeroCounts(), ...sc.reserve },
      lost: zeroCounts(),
      vp: 0,
    };
    const mine = (hex: number) => (side === 0 ? hex : mirrorHex(sc, hex));
    const add = (hex: number) => {
      if (!state.paths[side].includes(hex)) state.paths[side].push(hex);
    };
    for (const id of UNIT_IDS) {
      const start = sc.starts[id];
      // -1: the unit starts off the board and joins at the spawn hex (through Reinforce, or by playing its card).
      const hex = start < 0 ? -1 : mine(start);
      state.units.push({ id, side, hex, takingCover: false });
      if (hex >= 0) add(hex);
    }
    for (const hex of new Set([sc.spawn, ...Object.values(sc.camps)])) add(mine(hex));
    if (sc.paths) {
      // The battlefield marks the starting paths.
      for (const hex of sc.paths) add(mine(hex));
    } else {
      // A ring of paths around the start and spawn hexes, so every unit can make
      // its first moves before a Pathfinder has scouted further.
      for (const hex of [...state.paths[side]]) {
        for (const n of neighbors(sc, hex)) {
          if (TERRAIN[sc.terrain[n]!].passable) add(n);
        }
      }
    }
    // Objectives this side controls from the start: its banners already fly there.
    for (const hex of sc.held) state.flags[mine(hex)] = side;
  }
  updateVp(state);
  // Chance is always asked, so a map that names the holder deals the same cards and dice.
  const coin: Side = rand(state) < 0.5 ? 0 : 1;
  state.initiative = options.initiative ?? sc.initiative ?? coin;
  const start = state.players[0].vp;
  log(
    state,
    null,
    (sc.targets ? `${sc.name}: ${goalsText(sc)}` : `${sc.name}: control ${sc.target} victory points to win.`) +
      (start ? ` Each side starts with ${start} VP.` : "") +
      (sc.initiative !== undefined ? ` ${SIDES[sc.initiative].name} holds the initiative.` : ""),
  );
  startRound(state);
  return state;
}

function draw(state: GameState, side: Side, n: number): number {
  const p = state.players[side];
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (p.deck.length === 0) {
      if (p.discard.length === 0) break;
      p.deck = shuffle(state, p.discard);
      p.discard = [];
      if (state.restack?.[side].length) {
        stackDeck(p.deck, state.restack[side]);
        state.restack[side] = [];
      }
    }
    p.hand.push(p.deck.pop()!);
    drawn++;
  }
  return drawn;
}

function startRound(state: GameState) {
  state.phase = "bid";
  state.bids = [null, null];
  state.turnsDone = 0;
  for (const side of [0, 1] as Side[]) {
    draw(state, side, HAND_SIZE);
    state.bidReady[side] = state.players[side].hand.length === 0;
  }
  if (state.bidReady[0] && state.bidReady[1]) resolveBids(state);
}

// ---------------------------------------------------------------- queries

/**
 * Hexes a unit can end a move on, moving at most `steps` hexes. Except for the
 * Pathfinder, a unit only moves over hexes on its side's paths.
 */
export function reachable(state: GameState, unit: Unit, steps: number): number[] {
  const free = movesFreely(unit.id);
  const sc = scenarioOf(state);
  const seen = new Map<number, number>([[unit.hex, 0]]);
  let frontier = [unit.hex];
  for (let d = 1; d <= steps; d++) {
    const next: number[] = [];
    for (const hex of frontier) {
      for (const n of neighbors(sc, hex)) {
        if (seen.has(n) || !TERRAIN[sc.terrain[n]!].passable) continue;
        if (!free && !onPath(state, unit.side, n)) continue;
        seen.set(n, d);
        // Any number of units may share a hex, and enemies do not block a move.
        next.push(n);
      }
    }
    frontier = next;
  }
  return [...seen.keys()].filter((h) => h !== unit.hex);
}

export interface Odds {
  dice: number;
  need: number;
  chance: number;
  armor: number;
  cover: number;
  /** Hexes to the target, the target's hex included. */
  dist: number;
  /** Attacker and target both stand on a hill: the target's hill gives less cover. */
  hillToHill: boolean;
}

/** A d10 (0-9) hits on a 0, whatever the defence, or when it reaches the defence. */
export const isHit = (roll: number, need: number) => roll === 0 || roll >= need;

/**
 * To hit, a d10 (0-9) must roll at least the target's defence: its armour,
 * plus the cover of its hex, plus the distance in hexes (the attacker's own
 * hex not counted, the defender's hex counted). A 0 always hits. A hill gives
 * less cover when the attacker stands on a hill too (see coverOf).
 */
export function attackOdds(state: GameState, attacker: Unit, target: Unit, act: "shoot" | "suppress"): Odds {
  const sc = scenarioOf(state);
  const spec = CARDS[attacker.id].actions.find((a) => a.id === act)!;
  const dice = spec.dice ?? 1;
  const armor = ARMOR[target.id];
  const cover = coverOf(sc, target.hex, attacker.hex);
  const hillToHill = isHill(sc.terrain[target.hex]) && isHill(sc.terrain[attacker.hex]);
  const dist = distance(sc, attacker.hex, target.hex);
  const need = armor + cover + dist;
  // Faces 1-9 that reach the defence, plus the 0 that always hits.
  const faces = Math.min(DIE, 1 + Math.max(0, DIE - Math.max(1, need)));
  const chance = 1 - Math.pow(1 - faces / DIE, dice);
  return { dice, need, chance, armor, cover, dist, hillToHill };
}

/** The side's spawn hex: where a reinforced unit returns to the board (see campHex where each company has its own camp). */
export function spawnHex(state: GameState, side: Side): number {
  const sc = scenarioOf(state);
  return side === 0 ? sc.spawn : mirrorHex(sc, sc.spawn);
}

/** The camp where this unit returns to the board: its company's (or the hero's), which is the spawn hex unless the battlefield gives it one of its own. */
export function campHex(state: GameState, side: Side, id: UnitId): number {
  const sc = scenarioOf(state);
  const hex = sc.camps[campKey(id)];
  return side === 0 ? hex : mirrorHex(sc, hex);
}

/** Reserve card types the side may currently bring in (optionally only from `pool`). */
export function reinforceable(state: GameState, side: Side, pool?: CardType[]): CardType[] {
  const p = state.players[side];
  return CARD_TYPES.filter((type) => {
    if (type === "static" || p.reserve[type] <= 0) return false;
    if (pool && !pool.includes(type)) return false;
    // A unit that is off the board comes back at the camp, even with enemies standing on it.
    return true;
  });
}

/**
 * Pinned: the side has no infantry (the only units that can capture) on the
 * board. Checked after every order: a pinned side loses at once, and when both
 * are pinned the most victory points win (the initiative breaks a tie).
 */
export function isPinned(state: GameState, side: Side): boolean {
  return !liveUnits(state, side).some((u) => kindOf(u.id) === "rifles");
}

/**
 * A side is beaten when it has no units on the board and none can come back:
 * not by playing a card it still has, nor through Reinforce from the reserve.
 */
function defeated(state: GameState, side: Side): boolean {
  if (liveUnits(state, side).length > 0) return false;
  const p = state.players[side];
  return !UNIT_IDS.some((id) => p.reserve[id] > 0 || strength(state, side, id) > 0);
}

/** Options of one unit's own actions (used by unit cards and by Push). */
function unitOptions(state: GameState, side: Side, unit: Unit, specs: ActionSpec[]): Option[] {
  const sc = scenarioOf(state);
  // Off the board: its card still gives its own orders, carried out from the camp, where the
  // unit comes back as the order is played (enemies on the camp do not keep it out).
  if (unit.hex < 0) {
    const back = atCamp(state, unit);
    const there: GameState = { ...state, units: state.units.map((u) => (u.side === side && u.id === unit.id ? back : u)) };
    return unitOptions(there, side, back, specs);
  }
  if (unit.takingCover) return [{ key: "recover", act: "recover", spec: RECOVER, enabled: true, needs: "none" }];
  return specs.map((spec): Option => {
    const off = (reason: string, needs: Option["needs"] = "none"): Option => ({
      key: spec.id,
      act: spec.id,
      spec,
      enabled: false,
      reason,
      needs,
    });
    switch (spec.id) {
      case "move": {
        const targets = reachable(state, unit, spec.n ?? 1);
        return targets.length
          ? { key: "move", act: "move", spec, enabled: true, needs: "hex", targets }
          : off(movesFreely(unit.id) ? "No free hex in reach." : "No free hex on your paths in reach.", "hex");
      }
      case "shoot":
      case "suppress": {
        // No range limit: distance only makes the shot harder (see attackOdds).
        let enemies = liveUnits(state, other(side));
        if (!enemies.length) return off("No enemy on the board.", "hex");
        if (spec.id === "suppress") {
          enemies = enemies.filter((e) => !e.takingCover);
          if (!enemies.length) return off("Every enemy is already taking cover.", "hex");
        }
        return {
          key: spec.id,
          act: spec.id,
          spec,
          enabled: true,
          needs: "hex",
          targets: [...new Set(enemies.map((e) => e.hex))],
          units: enemies.map((e) => e.id),
        };
      }
      case "capture": {
        if (!(unit.hex in sc.objectives)) return off("Not standing on an objective.");
        if (state.flags[unit.hex] === side) return off("You already hold this objective.");
        return { key: "capture", act: "capture", spec, enabled: true, needs: "none" };
      }
      case "fix":
        return state.players[side].hand.some((c) => c.type === "static")
          ? { key: "fix", act: "fix", spec, enabled: true, needs: "none" }
          : off("No Dread in your hand.");
      case "conceal":
        return state.players[other(side)].reserve.static > 0
          ? { key: "conceal", act: "conceal", spec, enabled: true, needs: "none" }
          : off("The enemy's Dread supply is empty.");
      default:
        return off("Not available.");
    }
  });
}

/** Every action the given card offers right now, including disabled ones. */
export function cardOptions(state: GameState, side: Side, card: Card): Option[] {
  const def = cardDef(card.type, side);
  const p = state.players[side];
  const hold: Option = { key: "hold", act: "hold", spec: HOLD, enabled: true, needs: "none" };
  const fallBack: Option = { key: "fallback", act: "fallback", spec: FALL_BACK, enabled: true, needs: "none" };
  if (def.role === "dead") return [hold];
  if (def.role === "unit") return [...unitOptions(state, side, unitOf(state, side, card.type as UnitId), def.actions), hold, fallBack];

  const options: Option[] = [];
  for (const spec of def.actions) {
    const off = (reason: string, needs: Option["needs"] = "none"): Option => ({
      key: spec.id,
      act: spec.id,
      spec,
      enabled: false,
      reason,
      needs,
    });
    switch (spec.id) {
      case "rally":
        options.push(
          p.deck.length + p.discard.length > 0
            ? { key: "rally", act: "rally", spec, enabled: true, needs: "none" }
            : off("No cards left to draw."),
        );
        break;
      case "reinforce": {
        // An Adjutant only brings in cards of its own squad.
        const pool = def.squad ? squadTypes(def.squad) : undefined;
        options.push(
          reinforceable(state, side, pool).length
            ? { key: "reinforce", act: "reinforce", spec, enabled: true, needs: "picks", pool }
            : off(pool ? `No company ${def.squad} cards in your reserve.` : "Your reserve is empty.", "picks"),
        );
        break;
      }
      case "guide": {
        // One option per friendly unit on the board.
        const movable = liveUnits(state, side).filter((u) => !u.takingCover);
        if (!movable.length) {
          options.push(off("No unit can be moved.", "hex"));
          break;
        }
        for (const u of movable) {
          // Led or driven, every unit keeps to tiles your side has scouted (your paths) or controls, scouts and the hero too.
          const targets = neighbors(scenarioOf(state), u.hex).filter(
            (h) => TERRAIN[scenarioOf(state).terrain[h]!].passable && (onPath(state, side, h) || state.flags[h] === side),
          );
          const who = cardDef(u.id, side).name;
          const guided: ActionSpec = { ...spec, name: `${spec.name} ${who}`, text: `Move ${who} 1 hex, onto your paths or a hex under your banner. It marks no new paths.` };
          options.push(
            targets.length
              ? { key: `guide-${u.id}`, act: "guide", mover: u.id, spec: guided, enabled: true, needs: "hex", targets }
              : { key: `guide-${u.id}`, act: "guide", mover: u.id, spec: guided, enabled: false, needs: "hex", reason: "No hex next to it on your paths or under your banner." },
          );
        }
        break;
      }
      case "push": {
        // One option per squad card type played this round (bids do not count).
        const types = [
          ...new Set(
            p.played.filter((c) => CARDS[c.type].squad === def.squad && !state.bidIds.includes(c.id)).map((c) => c.type),
          ),
        ];
        if (!types.length) {
          options.push(off(`Play a company ${def.squad} card this round first.`));
          break;
        }
        for (const type of types) {
          options.push({
            key: `push-${type}`,
            act: "push",
            back: type,
            spec: {
              ...spec,
              name: `${spec.name} ${cardDef(type, side).name}`,
              text: `Take a ${cardDef(type, side).name} card you played back into your hand, to play it again.`,
            },
            enabled: true,
            needs: "none",
          });
        }
        break;
      }
      default:
        options.push(off("Not available."));
    }
  }
  options.push(hold, fallBack);
  return options;
}

// ---------------------------------------------------------------- reducer

export function applyAction(prev: GameState, action: Action): GameState {
  const state: GameState = JSON.parse(JSON.stringify(prev));
  if (state.phase === "over") throw new Error("The game is over.");
  state.events = [];
  const p = state.players[action.side];
  const index = p.hand.findIndex((c) => c.id === action.cardId);
  if (index < 0) throw new Error("That card is not in your hand.");

  if (action.t === "bid") {
    if (state.phase !== "bid") throw new Error("Not the bid phase.");
    if (state.bidReady[action.side]) throw new Error("You have already bid.");
    state.bids[action.side] = p.hand.splice(index, 1)[0];
    state.bidReady[action.side] = true;
    if (state.bidReady[0] && state.bidReady[1]) resolveBids(state);
    return state;
  }

  if (state.phase !== "play" || state.active !== action.side) throw new Error("It is not your turn.");
  const card = p.hand[index];
  const option = cardOptions(state, action.side, card).find(
    (o) => o.act === action.act && o.back === action.back && o.mover === action.mover,
  );
  if (!option || !option.enabled) throw new Error(option?.reason ?? "That action is not available.");
  if (option.units) {
    if (!action.target || !option.units.includes(action.target)) throw new Error("Invalid target.");
  } else if (option.needs === "hex" && !option.targets!.includes(action.hex ?? -1)) {
    throw new Error("Invalid destination.");
  }
  if (action.via !== undefined) {
    // Only a move of 2 has a hex on the way, and it must lie between the two.
    const mover = option.act === "move" ? actingUnit(state, action.side, card, option) : null;
    if (!mover || !waypoints(state, mover, action.hex!).includes(action.via)) throw new Error("Invalid route.");
  }

  p.hand.splice(index, 1);
  if (CARDS[card.type].role === "unit" && returns(action.act)) {
    const unit = unitOf(state, action.side, card.type as UnitId);
    if (unit.hex < 0) {
      unit.hex = campHex(state, action.side, unit.id);
      unit.takingCover = false;
      const text = `${unitName(action.side, unit.id)} returns to ${campWords(state)}.`;
      log(state, action.side, text);
      emit(state, { kind: "other", side: action.side, text });
    }
  }
  resolve(state, action, card, option);
  // A card that falls back goes to the reserve, not to the played pile.
  if (action.act !== "fallback") p.played.push(card);

  // Reaching the goal ends the battle at once, without finishing the round.
  const sc = scenarioOf(state);
  for (const side of [0, 1] as Side[]) {
    const vp = state.players[side].vp;
    const target = goalOf(sc, side);
    if (target !== null && vp >= target) return finish(state, side, `${SIDES[side].name} controls ${vp} victory points, the goal.`);
  }
  if (pinnedEnd(state)) return state;
  for (const side of [0, 1] as Side[]) {
    if (defeated(state, side)) return finish(state, other(side), `${SIDES[side].name} has no units left.`);
  }
  advance(state);
  return state;
}

/**
 * Pinning ends the battle at once: a side with no infantry on the board loses,
 * whoever's order it was. Both pinned: the most victory points win, and on a
 * tie the holder of the initiative. Returns true when the battle is over.
 */
function pinnedEnd(state: GameState): boolean {
  const pin = [isPinned(state, 0), isPinned(state, 1)];
  if (pin[0] && pin[1]) {
    const [a, b] = [state.players[0].vp, state.players[1].vp];
    const leader: Side = a === b ? state.initiative : a > b ? 0 : 1;
    finish(
      state,
      leader,
      `Both sides are pinned: no infantry on the board. ` +
        (a === b ? `Equal victory points: the initiative decides.` : `${SIDES[leader].name} controls the most victory points.`),
    );
    return true;
  }
  for (const side of [0, 1] as Side[]) {
    if (pin[side]) {
      finish(state, other(side), `${SIDES[side].name} is pinned: no ${lookName("rifles", side)} left on the board.`);
      return true;
    }
  }
  return false;
}

function resolveBids(state: GameState) {
  const init = (side: Side) => (state.bids[side] ? CARDS[state.bids[side]!.type].initiative : 0);
  const a = init(0);
  const b = init(1);
  const before = state.initiative;
  if (a !== b) state.initiative = a > b ? 0 : 1;
  state.bidIds = [];
  // Bid cards go straight to the discard pile: not safe like played cards, so a hit can take one.
  for (const side of [0, 1] as Side[]) {
    if (state.bids[side]) {
      state.players[side].discard.push(state.bids[side]!);
      state.bidIds.push(state.bids[side]!.id);
    }
  }
  const types: [CardType | null, CardType | null] = [state.bids[0]?.type ?? null, state.bids[1]?.type ?? null];
  state.bids = [null, null];
  log(
    state,
    null,
    `Initiative: ${SIDES[0].name} ${a} vs ${SIDES[1].name} ${b}. ${SIDES[state.initiative].name} goes first${
      a === b ? " (tie: keeps the initiative token)" : state.initiative !== before ? " and takes the initiative token" : ""
    }.`,
  );
  emit(state, { kind: "bid", types, winner: state.initiative, tie: a === b, changed: state.initiative !== before });
  state.phase = "play";
  state.active = state.initiative;
  state.turnsDone = 0;
  advance(state);
}

function resolve(state: GameState, action: Extract<Action, { t: "play" }>, card: Card, option: Option) {
  const side = action.side;
  const p = state.players[side];
  const sc = scenarioOf(state);
  const def = cardDef(card.type, side);
  const unit = actingUnit(state, side, card, option);
  const spec = option.spec;
  const who = unit && def.role === "unit" ? unitName(side, unit.id) : `${SIDES[side].name} ${def.name}`;
  const note = (text: string) => {
    log(state, side, text);
    emit(state, { kind: "other", side, text, act: action.act });
  };

  switch (action.act) {
    case "hold":
      note(`${SIDES[side].name} discards ${def.name}.`);
      return;
    case "fallback": {
      p.reserve[card.type] += 1;
      // A unit whose last card falls back stays on the board with no cards: it leaves only when hit.
      note(`${SIDES[side].name}: ${def.name} falls back to the reserve.`);
      return;
    }
    case "recover":
      unit!.takingCover = false;
      note(`${who} regroups and leaves cover.`);
      return;
    case "move":
    case "guide": {
      const from = unit!.hex;
      let [marks, dread] = [0, 0];
      // A move of 2 goes through the hex its player chose (or the way that opens the fewest new paths).
      const route = action.act === "move" ? routeOf(state, unit!, action.hex!, action.via) : [action.hex!];
      // A guided unit only goes where your side has been: it marks no new paths.
      if (action.act === "guide") unit!.hex = action.hex!;
      else [marks, dread] = relocate(state, unit!, action.hex!, route.length > 1 ? route[0] : undefined);
      log(state, side, action.act === "guide" ? `${who}: ${spec.name}, 1 hex.` : `${who} moves.`);
      emit(state, { kind: "move", side, unit: unit!.id, from, to: unit!.hex, ...(route.length > 1 ? { via: route[0] } : {}) });
      if (marks) {
        const name = unitName(side, unit!.id);
        note(`${name}: +${marks} path${marks === 1 ? "" : "s"}, ` + (dread ? `+${dread} Dread on the discard pile.` : `no Dread left in the supply.`));
      }
      return;
    }
    case "push": {
      const i = p.played.findIndex((c) => c.type === option.back && !state.bidIds.includes(c.id));
      p.hand.push(...p.played.splice(i, 1));
      note(`${who}: ${spec.name}. The card goes back into the hand, to play again.`);
      return;
    }
    case "capture": {
      const value = sc.objectives[unit!.hex];
      const before = state.flags[unit!.hex];
      state.flags[unit!.hex] = side;
      updateVp(state);
      log(
        state,
        side,
        `${who}: ${spec.name} on an objective worth ${value}` +
          (before === undefined ? "" : `, taken from ${SIDES[before].name}, who loses ${value} VP`) +
          `. ${SIDES[0].name} ${state.players[0].vp} VP, ${SIDES[1].name} ${state.players[1].vp} VP.`,
      );
      emit(state, { kind: "capture", side, unit: unit!.id, to: unit!.hex });
      return;
    }
    case "shoot":
    case "suppress": {
      const target = unitOf(state, other(side), action.target!);
      const odds = attackOdds(state, unit!, target, action.act);
      const rolls = Array.from({ length: odds.dice }, () => Math.floor(rand(state) * DIE));
      const hit = rolls.some((r) => isHit(r, odds.need));
      const to = target.hex;
      let result: "miss" | "hit" | "eliminated" | "cover" = "miss";
      if (hit && action.act === "suppress") {
        target.takingCover = true;
        result = "cover";
      } else if (hit) {
        result = casualty(state, target) ? "eliminated" : "hit";
      }
      const outcome = {
        miss: "misses",
        hit: "hits: one card removed",
        eliminated: "hits: no card left, unit leaves the board",
        cover: "drives the target into cover",
      }[result];
      log(
        state,
        side,
        `${who}: ${spec.name} at ${unitName(target.side, target.id)} [${rolls.join(", ")}] needing ${odds.need}+ (0 always hits), ${outcome}.`,
      );
      emit(state, {
        kind: "attack",
        side,
        unit: unit!.id,
        target: target.id,
        from: unit!.hex,
        to,
        rolls,
        need: odds.need,
        suppress: action.act === "suppress",
        result,
      });
      return;
    }
    case "fix": {
      const i = p.hand.findIndex((c) => c.type === "static");
      // The Dread leaves the game for good: it does not return to the supply.
      p.hand.splice(i, 1);
      p.lost.static += 1;
      const n = draw(state, side, spec.n ?? 1);
      note(`${who}: ${spec.name}. A Dread card leaves the game${n ? " and 1 card is drawn" : ""}.`);
      return;
    }
    case "conceal":
      addStatic(state, other(side));
      note(`${who}: ${spec.name}. ${SIDES[other(side)].name} gets a Dread card on the discard pile.`);
      return;
    case "rally": {
      const n = draw(state, side, spec.n ?? 1);
      note(`${who}: ${spec.name}. ${SIDES[side].name} draws ${n} card${n === 1 ? "" : "s"}.`);
      return;
    }
    case "reinforce": {
      const picks = action.picks ?? [];
      if (picks.length < 1 || picks.length > (spec.n ?? 1)) throw new Error("Pick the right number of cards.");
      const returned: string[] = [];
      for (const type of picks) {
        if (!reinforceable(state, side, option.pool).includes(type)) throw new Error("That card is not in your reserve.");
        p.reserve[type] -= 1;
        p.discard.push({ id: state.nextCardId++, type });
        if (CARDS[type].role === "unit") {
          const back = unitOf(state, side, type as UnitId);
          if (back.hex < 0) {
            back.hex = campHex(state, side, back.id);
            back.takingCover = false;
            returned.push(cardDef(type, side).name);
          }
        }
      }
      note(
        `${who}: ${spec.name}. ${picks.map((t) => cardDef(t, side).name).join(", ")} added to the discard pile.` +
          (returned.length ? ` ${returned.join(" and ")} ${returned.length > 1 ? `return to ${ownCamps(scenarioOf(state)) ? "their camps" : "the camp"}` : `returns to ${campWords(state)}`}.` : ""),
      );
      return;
    }
  }
}

/**
 * Remove one card of the unit from its owner, looking first in the hand, then
 * the discard pile, then the deck (cards played this round are safe). If none
 * is found the unit leaves the board; returns true in that case.
 */
function casualty(state: GameState, target: Unit): boolean {
  const p = state.players[target.side];
  for (const pile of [p.hand, p.discard, p.deck]) {
    const i = pile.findIndex((c) => c.type === target.id);
    if (i >= 0) {
      pile.splice(i, 1);
      p.lost[target.id] += 1;
      return false;
    }
  }
  // No card to remove: the unit leaves the board. Its safe cards (played this round)
  // stay its own: playing one of them later brings it back at the camp, as Reinforce does.
  target.hex = -1;
  target.takingCover = false;
  return true;
}

function advance(state: GameState) {
  while (state.phase === "play") {
    const p = state.players[state.active];
    if (p.hand.length > 0) return;
    state.turnsDone += 1;
    if (state.turnsDone >= 2) {
      endRound(state);
      return;
    }
    state.active = other(state.active);
  }
}

/** Victory points follow control: each side has the pennant value of the objectives it holds. */
function updateVp(state: GameState) {
  const sc = scenarioOf(state);
  const held: [number, number] = [0, 0];
  for (const [hex, side] of Object.entries(state.flags)) held[side] += sc.objectives[Number(hex)];
  state.players[0].vp = held[0];
  state.players[1].vp = held[1];
}

function endRound(state: GameState) {
  // Cards played this round reach the discard pile only now (bids went there at once).
  for (const p of state.players) {
    p.discard.push(...p.played);
    p.played = [];
  }
  // No points are scored here: victory points are the objectives a side
  // controls, and reaching the goal already ended the battle during play.
  const [a, b] = [state.players[0].vp, state.players[1].vp];
  log(state, null, `End of round ${state.round}: ${SIDES[0].name} controls ${a} VP, ${SIDES[1].name} ${b} VP.`);
  emit(state, { kind: "score", held: [a, b] });
  // No round limit, except on a battlefield that sets its own last round.
  const sc = scenarioOf(state);
  if (sc.roundCap !== undefined && state.round >= sc.roundCap) {
    const leader: Side = a === b ? state.initiative : a > b ? 0 : 1;
    if (sc.capWinner !== undefined) finish(state, sc.capWinner, `Round limit reached. ${SIDES[sc.capWinner].name} held out.`);
    else finish(state, leader, `Round limit reached. ${SIDES[leader].name} leads.`);
    return;
  }
  state.round += 1;
  startRound(state);
}

function finish(state: GameState, winner: Side, text: string): GameState {
  state.phase = "over";
  state.winner = winner;
  log(state, null, `${text} ${SIDES[winner].name} wins.`);
  return state;
}

/**
 * End the game in favour of the other side without playing on: used online
 * when a player resigns or lets the clock run out.
 */
export function concede(prev: GameState, side: Side, text: string): GameState {
  const state: GameState = JSON.parse(JSON.stringify(prev));
  if (state.phase === "over") return state;
  state.events = [];
  emit(state, { kind: "other", side, text });
  return finish(state, other(side), text);
}

/** Does this side have to act now: bid, or give orders? */
export function mustAct(state: GameState, side: Side): boolean {
  if (state.phase === "bid") return !state.bidReady[side];
  return state.phase === "play" && state.active === side;
}

// ---------------------------------------------------------------- views

/**
 * What one side is allowed to know. An online server sends this instead of
 * the full state. How many cards of each type the enemy still has is public
 * (the dots under its tokens), but not which of them are in its hand, the
 * order of its deck or its pending bid: those cards are pooled, sorted by
 * type and renumbered. The seed is removed, so the future cannot be computed.
 */
export function viewFor(state: GameState, side: Side): GameState {
  const view: GameState = JSON.parse(JSON.stringify(state));
  const foe = other(side);
  const p = view.players[foe];
  const pool = [...p.hand, ...p.deck, ...(view.bids[foe] ? [view.bids[foe]!] : [])]
    .map((c) => c.type)
    .sort((a, b) => CARD_TYPES.indexOf(a) - CARD_TYPES.indexOf(b))
    .map((type, i): Card => ({ id: -1 - i, type }));
  p.hand = pool.slice(0, p.hand.length);
  p.deck = pool.slice(p.hand.length);
  view.bids[foe] = null;
  view.players[side].deck = [...view.players[side].deck].sort((x, y) => x.id - y.id);
  view.seed = 0;
  return view;
}
