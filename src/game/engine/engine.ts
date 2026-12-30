// Mordaunted rules engine.
//
// The engine is a pure reducer: applyAction(state, action) returns a new,
// JSON-serialisable state. All randomness comes from a seed stored in the
// state, and every action is one small JSON object. That keeps offline play
// simple and lets an online, turn-based server run the exact same code and
// send each player only viewFor(state, side).

import { LOG_LINES } from "./log";
import {
  ControlRule,
  DEFAULT_CONTROL,
  CONTROL_RULES,
  routs,
  goalOf,
  goalsText,
  campKey,
  ownCamps,
  setupOf,
  AIM_RANGE,
  ActionId,
  ActionSpec,
  armorOf,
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
  GIANT_IDS,
  canEnter,
  isGiant,
  setupWith,
  MOVE_CAMP,
  canMoveCamp,
  coverOf,
  distance,
  isHill,
  kindOf,
  lookName,
  movesFreely,
  squadTypes,
  getScenario,
  neighbors,
  other,
  MIDDLE_EARTH,
  Names,
} from "./data";

export interface Card {
  id: number;
  type: CardType;
}

export interface PlayerState {
  deck: Card[];
  hand: Card[];
  discard: Card[];
  /** Cards played this turn: they lie before their player, and reach the discard pile when the turn ends (GameState.turnDiscard). Bids go there at once. */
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
  /** Driven into cover by a Suppress hit: it must Regroup before it can act again. */
  takingCover: boolean;
  /**
   * The Stalingrad rule only: hit with no card left to lose, the unit is routed instead of leaving the board.
   * It stays on its hex, inactive: it does not keep the enemy off an objective, does not count against a pin
   * and cannot be guided. Reinforce, or playing one of its cards for an action, rallies it where it stands.
   * Left out (not false) when the unit is not routed.
   */
  routed?: boolean;
}

/** The Stalingrad rule: a unit just routed (or hit again while routed) that its attacker may drive back, and where to. */
export interface Retreat {
  /** The routed unit's side (a Blast can rout the attacker's own units too). */
  side: Side;
  unit: UnitId;
  /** The hexes next to it that its own side controls or has a path on. */
  hexes: number[];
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
      result: "miss" | "hit" | "eliminated" | "routed" | "cover";
      /** A siege engine's Blast: at every unit on the hex it aimed at, with no distance in the defence. */
      blast?: boolean;
      /** The side of the unit hit: the enemy's, except where a Blast falls on the attacker's own units. */
      targetSide?: Side;
    }
  /** `via`: the hex a move of 2 passed through on its way. `by`: the side that drove this routed unit back. */
  | { kind: "move"; side: Side; unit: UnitId; from: number; to: number; via?: number; by?: Side }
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
  /**
   * Per side, the hex of its siege engine's target marker, or -1 while it is
   * not on the map. Battles saved before there were siege engines have none.
   */
  aims?: [number, number];
  /** Ids of this round's bid cards: those were not played as orders. */
  bidIds: number[];
  /** Everything that happened as a result of the most recent action. */
  events: Array<GameEvent & { n: number }>;
  eventCount: number;
  log: LogEntry[];
  /** The tutorial only: per side, card types to put on top at the side's first reshuffle, in draw order. */
  restack?: [CardType[], CardType[]];
  /** The battle is played with the Reinforcements (the giants). Left out (not false) when it is not. */
  reinforcements?: boolean;
  /** Where each side's camp is now, once one has moved (Scenario.movingCamp). Left out until then: both are where the battlefield puts them. */
  camps?: [number, number];
  /** The control rule this battle is played by (see ControlRule). Battles saved before there was a choice get the default. */
  control?: ControlRule;
  /**
   * The corrections to a battlefield's setup this battle already has (see
   * SETUP_FIXES): a new battle has them all, a battle begun before one gets
   * it once, in upgradeState. Battles saved before there were any have none.
   */
  fixes?: string[];
  /**
   * The Stalingrad rule: units the order just given routed, which its player may still drive back, the first one
   * now. While one waits, nothing else can be played. Left out when none waits.
   */
  retreat?: Retreat[];
  /**
   * As in Undaunted: the cards a player played go to the discard pile when their turn ends, where a hit can take them.
   * Left out in a battle begun before this was the rule, where they stayed safe until the round ended: such a battle
   * goes over to this rule (rulesSince).
   */
  turnDiscard?: true;
  /**
   * As in Undaunted: Reinforce only puts cards on the discard pile. A unit off the board joins at its camp once one of
   * its cards is played for an action. Left out in a battle begun before this was the rule, where Reinforce put the
   * unit in its camp at once: such a battle goes over to this rule too.
   */
  joinOnPlay?: true;
}

export type Action =
  | { t: "bid"; side: Side; cardId: number }
  /** The Stalingrad rule: drive the first waiting routed unit back to `hex`, or leave it where it stands (no hex). */
  | { t: "drive"; side: Side; hex?: number }
  | {
      t: "play";
      side: Side;
      cardId: number;
      act: ActionId;
      /** Push: the type of played card to take back into the hand. */
      back?: CardType;
      /** Guide: the friendly unit to move. */
      mover?: UnitId;
      /** Advance: the giants to move together, all on one hex, in card order (as the option lists them). */
      movers?: UnitId[];
      /** Destination of a move. */
      hex?: number;
      /**
       * A move of 2 hexes (the scouts' Dash): the hex it passes through on the
       * way, the first of the two its player taps. Left out, the move goes
       * straight to a hex next to the unit, or else the way that opens the
       * fewest new paths.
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
  /** Advance: the giants it moves together (mover is the first of them). */
  movers?: UnitId[];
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

/** The control rule the battle is played by. */
export const controlRule = (state: GameState): ControlRule => state.control ?? DEFAULT_CONTROL;

/**
 * Enemy units keep this side's infantry from capturing the objective. Normandy: any enemy unit on it.
 * North Africa and Stalingrad: an enemy unit on an objective the enemy controls. A routed unit holds nothing.
 */
export function captureBlocked(state: GameState, side: Side, hex: number): boolean {
  if (!unitsAt(state, hex).some((u) => u.side !== side && !u.routed)) return false;
  return controlRule(state) === "normandy" || state.flags[hex] === other(side);
}

/** The Stalingrad rule: the unit was hit with no card left to lose, and stands where it is, inactive, until it rallies. */
export const isRouted = (unit: Unit): boolean => !!unit.routed;

/** The side's units on the board that are not routed: the ones that hold objectives and keep a side from being pinned. */
export const activeUnits = (state: GameState, side: Side): Unit[] => liveUnits(state, side).filter((u) => !u.routed);

/** Where a routed unit may be driven back: a hex next to it that its own side controls or has a path on. */
export function retreatHexes(state: GameState, unit: Unit): number[] {
  const sc = scenarioOf(state);
  if (unit.hex < 0) return [];
  return neighbors(sc, unit.hex).filter((h) => canEnter(sc, unit.id, h) && (onPath(state, unit.side, h) || state.flags[h] === unit.side));
}

/**
 * The battle goes on under another control rule, from the next order on (a choice outside the game, so no event).
 * Leaving the Stalingrad rule, routed units leave the board, as a unit with no card left does under the others:
 * a card they still have brings them back at the camp.
 */
export function withControlRule(prev: GameState, rule: ControlRule): GameState {
  if (!(rule in CONTROL_RULES) || controlRule(prev) === rule) return prev;
  const state: GameState = JSON.parse(JSON.stringify(prev));
  state.control = rule;
  state.events = [];
  log(state, null, `From now on the ${CONTROL_RULES[rule].name} rule decides control: ${CONTROL_RULES[rule].short}`);
  if (!routs(rule)) {
    const gone = state.units.filter((u) => u.routed);
    for (const u of gone) {
      delete u.routed;
      u.hex = -1;
      u.takingCover = false;
    }
    if (gone.length) log(state, null, `Routed units leave the board: ${gone.map((u) => unitName(u.side, u.id)).join(", ")}.`);
    if (state.retreat) {
      delete state.retreat;
      if (state.phase === "play") advance(state);
    }
  }
  return state;
}

/**
 * A battle saved by an older version of the game, brought up to the shape
 * this version expects. Battles in progress live on players' devices and on
 * the server, so every game state that is loaded goes through here: a saved
 * battle, a view or history the server sends, a match the server reads back.
 *
 * A unit added to the game since the battle began (the siege engine, the giants) joins
 * off the board, with no cards and none in the reserve: the battle plays on
 * as it began, without it. Counts and fields added since start empty. A battle
 * from before the choice of control rule plays on under the default, Normandy.
 * Fields left out when there is nothing to say (a routed unit, a routed unit
 * waiting to be driven back) need nothing: an older battle has none.
 * A state that already has everything comes back as it is.
 */
/**
 * Corrections to a battlefield's setup after battles on it had begun: each
 * one is put right once in a battle in progress, by upgradeState, and then
 * noted in GameState.fixes so it is never applied again (by then the same
 * thing may have come about in play).
 */
const SETUP_FIXES: { id: string; scenario: string; apply: (state: GameState) => void }[] = [
  {
    // Osgiliath: the southern fort, where the Shadow's Catapult starts and camps, gave the Shadow a path mark there.
    id: "osgiliath-fort-path",
    scenario: "osgiliath",
    apply: (state) => {
      const sc = scenarioOf(state);
      const hexes = setupOf(sc, 1).unscouted;
      state.paths[1] = state.paths[1].filter((hex) => !hexes.includes(hex));
    },
  },
];
const FIX_IDS = SETUP_FIXES.map((f) => f.id);

/** Put right in a battle in progress the setup corrections it does not have yet. */
function applyFixes(state: GameState): GameState {
  const due = SETUP_FIXES.filter((f) => !state.fixes?.includes(f.id));
  if (!due.length) return state;
  const next: GameState = { ...state, paths: [[...state.paths[0]], [...state.paths[1]]], fixes: [...(state.fixes ?? []), ...due.map((f) => f.id)] };
  for (const f of due) if (f.scenario === state.scenarioId) f.apply(next);
  return next;
}

export function upgradeState(state: GameState): GameState {
  return applyFixes(upgradeNames(upgradeFields(state)));
}

/**
 * Units that have another name now. The log is kept in sentences, and History reads the names in them, so they get
 * the new ones there. In this order: what became a "Stone Troll X" must not be read as an old Stone Troll.
 */
const RENAMED: [RegExp, string][] = [
  [/\bOak Ent\b(?! [XY]\b)/g, "Oak Ent X"],
  [/\bAsh Ent\b/g, "Oak Ent Y"],
  [/\bStone Troll\b(?! [XY]\b)/g, "Stone Troll Y"],
  [/\bCave Troll\b/g, "Stone Troll X"],
];
const renamed = (text: string) => RENAMED.reduce((t, [was, is]) => t.replace(was, is), text);

function upgradeNames(state: GameState): GameState {
  const anew = <T extends object>(lines: T[]) => lines.map((line) => ("text" in line && typeof line.text === "string" ? { ...line, text: renamed(line.text) } : line));
  const old = (lines?: object[]) => lines?.some((line) => "text" in line && typeof line.text === "string" && renamed(line.text) !== line.text);
  if (!old(state.log) && !old(state.events)) return state;
  return {
    ...state,
    log: anew(state.log),
    events: anew(state.events),
  };
}

function upgradeFields(state: GameState): GameState {
  const missing: Unit[] = [];
  for (const side of [0, 1] as Side[])
    for (const id of UNIT_IDS) if (!state.units.some((u) => u.side === side && u.id === id)) missing.push({ id, side, hex: -1, takingCover: false });
  const counted = (p: PlayerState) => CARD_TYPES.every((t) => typeof p.reserve?.[t] === "number" && typeof p.lost?.[t] === "number");
  const control = state.control && state.control in CONTROL_RULES ? state.control : DEFAULT_CONTROL;
  if (!missing.length && state.players.every(counted) && Array.isArray(state.aims) && state.control === control) return state;
  return {
    ...state,
    control,
    units: [...state.units, ...missing],
    players: state.players.map((p) => ({ ...p, reserve: { ...zeroCounts(), ...p.reserve }, lost: { ...zeroCounts(), ...p.lost } })) as [PlayerState, PlayerState],
    aims: Array.isArray(state.aims) ? state.aims : [-1, -1],
  };
}

/** The hex of the side's target marker, or -1 while it is not on the map. */
export const aimOf = (state: GameState, side: Side): number => state.aims?.[side] ?? -1;

function setAim(state: GameState, side: Side, hex: number) {
  state.aims ??= [-1, -1];
  state.aims[side] = hex;
}

/**
 * Who a side's Blast attacks, in order: every unit on the hex with its target
 * marker, the enemy's first, then its own, each side's in card order. Giants
 * are left out: a Blast cannot hurt them.
 */
export function blastTargets(state: GameState, side: Side): Unit[] {
  const hex = aimOf(state, side);
  if (hex < 0) return [];
  const here = unitsAt(state, hex).filter((u) => !isGiant(u.id));
  const order = (u: Unit) => UNIT_IDS.indexOf(u.id);
  return [...here.filter((u) => u.side !== side).sort((a, b) => order(a) - order(b)), ...here.filter((u) => u.side === side).sort((a, b) => order(a) - order(b))];
}

/** Hexes a siege engine on `from` may aim at: on the map, AIM_RANGE or more hexes away. */
export function aimHexes(state: GameState, from: number): number[] {
  const sc = scenarioOf(state);
  return sc.terrain.flatMap((t, hex) => (t && distance(sc, from, hex) >= AIM_RANGE ? [hex] : []));
}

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
  if (state.log.length > LOG_LINES) state.log.splice(0, state.log.length - LOG_LINES);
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
 * The hexes a move of 2 can pass through on its way to `to`: those next to
 * both the unit's hex and `to` that the unit may enter (at most two of them).
 * `to` lies 2 hexes away, or for scouts also right next to them: their Dash may
 * enter two hexes that both lie next to where they start. Enemies do not block
 * the way.
 */
export function waypoints(state: GameState, unit: Unit, to: number): number[] {
  const sc = scenarioOf(state);
  const dist = distance(sc, unit.hex, to);
  if (dist !== 2 && !(dist === 1 && kindOf(unit.id) === "pathfinder")) return [];
  const free = movesFreely(unit.id);
  return neighbors(sc, unit.hex).filter(
    (n) => distance(sc, n, to) === 1 && canEnter(sc, unit.id, n) && (free || onPath(state, unit.side, n)),
  );
}

/**
 * The hexes a move enters, in order: [to], or [via, to] for a move of 2. The
 * player chooses the hex it passes through (`via`); without one, a hex next to
 * the unit is entered straight away, and one 2 hexes away by the way that opens
 * the fewest new paths (the first such hex on a tie).
 */
export function routeOf(state: GameState, unit: Unit, to: number, via?: number): number[] {
  const ways = waypoints(state, unit, to);
  if (!ways.length) return [to];
  if (via !== undefined && ways.includes(via)) return [via, to];
  if (distance(scenarioOf(state), unit.hex, to) === 1) return [to];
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
  /** The control rule (otherwise the default, Normandy). */
  control?: ControlRule;
  /** Play with the Reinforcements: each side gets its giants and their commander. */
  reinforcements?: boolean;
  /** False: played cards reach the discard pile only when the round ends, as in a battle begun before GameState.turnDiscard until it goes over to it. */
  turnDiscard?: boolean;
  /** False: Reinforce puts a unit off the board in its camp at once, as in a battle begun before GameState.joinOnPlay until it goes over to it. */
  joinOnPlay?: boolean;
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
  // Some battlefields are always played with the giants.
  const giants = !!(options.reinforcements || sc.giants);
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
    aims: [-1, -1],
    bidIds: [],
    events: [],
    eventCount: 0,
    log: [],
    control: options.control && options.control in CONTROL_RULES ? options.control : DEFAULT_CONTROL,
    ...(giants ? { reinforcements: true } : {}),
    ...(options.turnDiscard === false ? {} : { turnDiscard: true as const }),
    ...(options.joinOnPlay === false ? {} : { joinOnPlay: true as const }),
    // A new battle is set up right: it needs none of the corrections.
    fixes: [...FIX_IDS],
    ...(options.restacks ? { restack: [[...options.restacks[0]], [...options.restacks[1]]] as [CardType[], CardType[]] } : {}),
  };
  for (const side of [0, 1] as Side[]) {
    // This side's setup: its own, or the mirror image of the other side's.
    const setup = setupWith(sc, side, giants);
    const deck: Card[] = [];
    for (const type of CARD_TYPES) {
      for (let i = 0; i < (setup.deck[type] ?? 0); i++) deck.push({ id: state.nextCardId++, type });
    }
    shuffle(state, deck);
    if (options.stacks) stackDeck(deck, options.stacks[side]);
    state.players[side] = {
      deck,
      hand: [],
      discard: [],
      played: [],
      reserve: { ...zeroCounts(), ...setup.reserve },
      lost: zeroCounts(),
      vp: 0,
    };
    const add = (hex: number) => {
      if (!state.paths[side].includes(hex)) state.paths[side].push(hex);
    };
    for (const id of UNIT_IDS) {
      // -1: the unit starts off the board and joins at its camp when one of its cards is played.
      const hex = setup.starts[id];
      state.units.push({ id, side, hex, takingCover: false });
      if (hex >= 0) add(hex);
    }
    for (const hex of new Set([setup.spawn, ...Object.values(setup.camps)])) add(hex);
    // Hexes the battlefield leaves unscouted, although a unit starts or camps there.
    state.paths[side] = state.paths[side].filter((hex) => !setup.unscouted.includes(hex));
    if (setup.paths) {
      // The battlefield marks the starting paths.
      for (const hex of setup.paths) add(hex);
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
    for (const hex of setup.held) state.flags[hex] = side;
  }
  updateVp(state);
  // Chance is always asked, so a map that names the holder deals the same cards and dice.
  const coin: Side = rand(state) < 0.5 ? 0 : 1;
  state.initiative = options.initiative ?? sc.initiative ?? coin;
  const [a, b] = [state.players[0].vp, state.players[1].vp];
  log(
    state,
    null,
    (sc.targets ? `${sc.name}: ${goalsText(sc)}` : `${sc.name}: control ${sc.target} victory points to win.`) +
      (a === b ? (a ? ` Each side starts with ${a} VP.` : "") : ` ${SIDES[0].name} starts with ${a} VP, ${SIDES[1].name} with ${b}.`) +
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
        if (seen.has(n) || !canEnter(sc, unit.id, n)) continue;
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
  /** Distance counts in the defence: not against a siege engine's Blast. */
  ranged: boolean;
}

/** A d10 (0-9) hits on a 0, whatever the defence, or when it reaches the defence. */
export const isHit = (roll: number, need: number) => roll === 0 || roll >= need;

/**
 * To hit, a d10 (0-9) must roll at least the target's defence: its armour,
 * plus the cover of its hex, plus the distance in hexes (the attacker's own
 * hex not counted, the defender's hex counted). A 0 always hits. A hill gives
 * less cover when the attacker stands on a hill too (see coverOf). Against a
 * siege engine's Blast the distance adds nothing: it is 0 in the sum.
 */
export function attackOdds(state: GameState, attacker: Unit, target: Unit, act: "shoot" | "suppress" | "blast" | "fell"): Odds {
  const sc = scenarioOf(state);
  const spec = cardDef(attacker.id, attacker.side).actions.find((a) => a.id === act);
  const dice = spec?.dice ?? 1;
  const armor = armorOf(target.id, target.side);
  const cover = coverOf(sc, target.hex, attacker.hex);
  const hillToHill = isHill(sc.terrain[target.hex]) && isHill(sc.terrain[attacker.hex]);
  const ranged = act !== "blast";
  const dist = ranged ? distance(sc, attacker.hex, target.hex) : 0;
  const need = armor + cover + dist;
  // Faces 1-9 that reach the defence, plus the 0 that always hits.
  const faces = Math.min(DIE, 1 + Math.max(0, DIE - Math.max(1, need)));
  const chance = 1 - Math.pow(1 - faces / DIE, dice);
  return { dice, need, chance, armor, cover, dist, hillToHill, ranged };
}

/** The side's spawn hex: where a unit off the board returns to it (see campHex where each company has its own camp). */
export function spawnHex(state: GameState, side: Side): number {
  return state.camps?.[side] ?? setupOf(scenarioOf(state), side).spawn;
}

/** The camp where this unit returns to the board: its company's (or the hero's), which is the spawn hex unless the battlefield gives it one of its own. */
export function campHex(state: GameState, side: Side, id: UnitId): number {
  return state.camps?.[side] ?? setupOf(scenarioOf(state), side).camps[campKey(id)];
}

/** Reserve card types the side may currently bring in (optionally only from `pool`). */
export function reinforceable(state: GameState, side: Side, pool?: CardType[]): CardType[] {
  const p = state.players[side];
  return CARD_TYPES.filter((type) => {
    // A battle saved before a card type existed has no count for it: none in the reserve.
    if (type === "static" || !(p.reserve[type] > 0)) return false;
    if (pool && !pool.includes(type)) return false;
    return true;
  });
}

/**
 * Pinned: the side has no infantry (the only units that can capture) on the
 * board, routed infantry not counted. Checked after every order: a pinned side
 * loses at once, and when both are pinned the most victory points win (the
 * initiative breaks a tie).
 */
export function isPinned(state: GameState, side: Side): boolean {
  return !activeUnits(state, side).some((u) => kindOf(u.id) === "rifles");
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
function unitOptions(state: GameState, side: Side, unit: Unit, specs: ActionSpec[], names: Names): Option[] {
  const sc = scenarioOf(state);
  // Off the board: its card still gives its own orders, carried out from the camp, where the
  // unit comes back as the order is played (enemies on the camp do not keep it out).
  if (unit.hex < 0) {
    const back = atCamp(state, unit);
    const there: GameState = { ...state, units: state.units.map((u) => (u.side === side && u.id === unit.id ? back : u)) };
    return unitOptions(there, side, back, specs, names);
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
      case "suppress":
      case "fell": {
        // No range limit: distance only makes the shot harder (see attackOdds).
        // Giants are hurt by Fell alone, and Fell hurts nothing else.
        const onBoard = liveUnits(state, other(side));
        if (!onBoard.length) return off("No enemy on the board.", "hex");
        let enemies = onBoard.filter((e) => isGiant(e.id) === (spec.id === "fell"));
        if (!enemies.length) return off(spec.id === "fell" ? names.say("No enemy giant on the board.") : names.giantRule(other(side)), "hex");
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
      case "aim": {
        // Any hex far enough away, except the one the marker is on already.
        const targets = aimHexes(state, unit.hex).filter((h) => h !== aimOf(state, side));
        return targets.length
          ? { key: "aim", act: "aim", spec, enabled: true, needs: "hex", targets }
          : off(`No hex ${AIM_RANGE} or more hexes away.`, "hex");
      }
      case "blast": {
        const hex = aimOf(state, side);
        if (hex < 0) return off(`Your target marker is not on the map: ${names.actName(unit.id, "aim", side)} first.`, "hex");
        if (!blastTargets(state, side).length) return off(unitsAt(state, hex).length ? names.say("Only giants on the hex with your target marker: a Blast cannot hurt them.") : "No unit on the hex with your target marker.", "hex");
        return { key: "blast", act: "blast", spec, enabled: true, needs: "hex", targets: [hex] };
      }
      case "capture": {
        if (!(unit.hex in sc.objectives)) return off("Not standing on an objective.");
        if (state.flags[unit.hex] === side) return off("You already hold this objective.");
        if (captureBlocked(state, side, unit.hex))
          return off(
            controlRule(state) === "normandy"
              ? "An enemy unit stands on this objective: drive every enemy unit off first."
              : "The enemy controls this objective and has a unit on it: drive it off first.",
          );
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

/** Every choice of one or more units that stand on the same hex, the largest groups first. */
function groupsOnOneHex(units: Unit[]): Unit[][] {
  const out: Unit[][] = [];
  for (const hex of new Set(units.map((u) => u.hex))) {
    const here = units.filter((u) => u.hex === hex);
    for (let mask = 1; mask < 1 << here.length; mask++) out.push(here.filter((_, i) => mask & (1 << i)));
  }
  return out.sort((a, b) => b.length - a.length);
}

/**
 * Every action the given card offers right now, including disabled ones. The
 * screen asks for them in the words of the world it shows (src/game/world.ts);
 * the log takes those of MIDDLE_EARTH, always.
 */
export function cardOptions(state: GameState, side: Side, card: Card, names: Names = MIDDLE_EARTH): Option[] {
  const { cardDef } = names;
  const def = cardDef(card.type, side);
  const p = state.players[side];
  const hold: Option = { key: "hold", act: "hold", spec: HOLD, enabled: true, needs: "none" };
  const fallBack: Option = { key: "fallback", act: "fallback", spec: FALL_BACK, enabled: true, needs: "none" };
  if (def.role === "dead") return [hold];
  if (def.role === "unit") return [...unitOptions(state, side, unitOf(state, side, card.type as UnitId), def.actions, names), hold, fallBack];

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
        const pool = def.squad ? squadTypes(def.squad) : def.type === "giantCommander" ? GIANT_IDS : undefined;
        options.push(
          reinforceable(state, side, pool).length
            ? { key: "reinforce", act: "reinforce", spec, enabled: true, needs: "picks", pool }
            : off(def.type === "giantCommander" ? names.say("No giant cards in your reserve.") : pool ? `No company ${def.squad} cards in your reserve.` : "Your reserve is empty.", "picks"),
        );
        break;
      }
      case "guide": {
        // One option per friendly unit on the board (a routed unit cannot be led).
        const movable = activeUnits(state, side).filter((u) => !u.takingCover);
        if (!movable.length) {
          options.push(off("No unit can be moved.", "hex"));
          break;
        }
        for (const u of movable) {
          // Led or driven, every unit keeps to tiles your side has scouted (your paths) or controls, scouts and the hero too.
          const targets = neighbors(scenarioOf(state), u.hex).filter(
            (h) => canEnter(scenarioOf(state), u.id, h) && (onPath(state, side, h) || state.flags[h] === side),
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
      case "advance": {
        // One option per group of giants on one hex: any number of them move together, to a hex next to it
        // with a friendly unit on it. No path is needed: the unit there shows the way.
        const sc = scenarioOf(state);
        const giants = activeUnits(state, side).filter((u) => isGiant(u.id));
        if (!giants.length) {
          options.push(off(names.say("None of your giants is on the board."), "hex"));
          break;
        }
        for (const group of groupsOnOneHex(giants)) {
          const targets = neighbors(sc, group[0].hex).filter(
            (h) => group.every((u) => canEnter(sc, u.id, h)) && activeUnits(state, side).some((u) => u.hex === h),
          );
          const names = group.map((u) => cardDef(u.id, side).name);
          const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
          const ids = group.map((u) => u.id);
          options.push({
            key: `advance-${ids.join("-")}`,
            act: "advance",
            mover: ids[0],
            movers: ids,
            spec: { ...spec, name: `${spec.name}: ${who}`, text: `Move ${who} 1 hex${ids.length > 1 ? " together" : ""}, to a hex where you have a unit, on your paths or not.` },
            needs: "hex",
            ...(targets.length ? { enabled: true, targets } : { enabled: false, reason: "No unit of yours on a hex next to it." }),
          });
        }
        break;
      }
      case "push": {
        // One option per squad card type played this turn (bids do not count).
        const types = [
          ...new Set(
            p.played.filter((c) => CARDS[c.type].squad === def.squad && !state.bidIds.includes(c.id)).map((c) => c.type),
          ),
        ];
        if (!types.length) {
          options.push(off(`Play a company ${def.squad} card this turn first.`));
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
  const sc = scenarioOf(state);
  if (canMoveCamp(sc, card.type)) {
    // To any objective under the side's banner but the one its camp stands on.
    const targets = Object.keys(sc.objectives).map(Number).filter((h) => state.flags[h] === side && h !== spawnHex(state, side));
    options.push({
      key: "camp",
      act: "camp",
      spec: MOVE_CAMP,
      needs: "hex",
      ...(targets.length ? { enabled: true, targets } : { enabled: false, reason: "You control no other objective to move your camp to." }),
    });
  }
  options.push(hold, fallBack);
  return options;
}

// ---------------------------------------------------------------- reducer

export function applyAction(prev: GameState, action: Action): GameState {
  const state: GameState = JSON.parse(JSON.stringify(prev));
  if (state.phase === "over") throw new Error("The game is over.");
  state.events = [];
  if (action.t === "drive") return drive(state, action);
  if (state.retreat?.length) throw new Error("First decide where the routed unit goes.");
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
    (o) => o.act === action.act && o.back === action.back && o.mover === action.mover && (o.movers ?? []).join() === (action.movers ?? []).join(),
  );
  if (!option || !option.enabled) throw new Error(option?.reason ?? "That action is not available.");
  if (option.units) {
    if (!action.target || !option.units.includes(action.target)) throw new Error("Invalid target.");
  } else if (option.needs === "hex" && !option.targets!.includes(action.hex ?? -1)) {
    throw new Error("Invalid destination.");
  }
  if (action.via !== undefined) {
    // Only a move of 2 has a hex on the way, and it must lie next to both its start and its end.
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
    } else if (unit.routed) {
      // A routed unit rallies where it stands when one of its cards is played for an action.
      delete unit.routed;
      const text = `${unitName(action.side, unit.id)} rallies.`;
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
  // A routed unit to drive back: the same player decides that first.
  if (state.retreat?.length) return state;
  advance(state);
  return state;
}

/** The Stalingrad rule: the attacker drives the first waiting routed unit back 1 hex, or leaves it. */
function drive(state: GameState, action: Extract<Action, { t: "drive" }>): GameState {
  const next = state.retreat?.[0];
  if (state.phase !== "play" || !next) throw new Error("No routed unit to drive back.");
  if (state.active !== action.side) throw new Error("It is not your turn.");
  if (action.hex !== undefined && !next.hexes.includes(action.hex)) throw new Error("The routed unit cannot be driven there.");
  const unit = unitOf(state, next.side, next.unit);
  const who = `${next.side === action.side ? "its own " : ""}routed ${unitName(next.side, next.unit)}`;
  if (action.hex === undefined) {
    const text = `${SIDES[action.side].name} leaves the ${who} where they stand.`;
    log(state, action.side, text);
    emit(state, { kind: "other", side: action.side, text });
  } else {
    const from = unit.hex;
    unit.hex = action.hex;
    const ground = TERRAIN[scenarioOf(state).terrain[action.hex]!].name.toLowerCase();
    log(state, action.side, `${SIDES[action.side].name} drives the ${who} back to the ${ground}.`);
    emit(state, { kind: "move", side: next.side, unit: next.unit, from, to: action.hex, by: action.side });
  }
  state.retreat!.shift();
  if (!state.retreat!.length) {
    delete state.retreat;
    advance(state);
  }
  return state;
}

/**
 * Where pinning is a goal (Scenario.pinWins), it ends the battle at once: a
 * side with no infantry on the board loses, whoever's order it was. Both pinned, on every battlefield: the most victory points win, and on a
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
      `Both sides are pinned: no infantry on the board${routs(controlRule(state)) ? " that is not routed" : ""}. ` +
        (a === b ? `Equal victory points: the initiative decides.` : `${SIDES[leader].name} controls the most victory points.`),
    );
    return true;
  }
  // As in Undaunted, a pinned side plays on unless the battlefield makes pinning a goal.
  if (!scenarioOf(state).pinWins) return false;
  for (const side of [0, 1] as Side[]) {
    if (pin[side]) {
      finish(state, other(side), `${SIDES[side].name} is pinned: no ${lookName("rifles", side)} left on the board${routs(controlRule(state)) ? " that are not routed" : ""}.`);
      return true;
    }
  }
  return false;
}

function resolveBids(state: GameState) {
  const init = (side: Side) => (state.bids[side] ? cardDef(state.bids[side]!.type, side).initiative : 0);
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
      // A siege engine that moves loses its aim: its target marker leaves the map.
      if (kindOf(unit!.id) === "mortar" && aimOf(state, side) >= 0) {
        setAim(state, side, -1);
        note(`${unitName(side, unit!.id)} has moved: its target marker leaves the map.`);
      }
      if (marks) {
        const name = unitName(side, unit!.id);
        note(`${name}: +${marks} path${marks === 1 ? "" : "s"}, ` + (dread ? `+${dread} Dread on the discard pile.` : `no Dread left in the supply.`));
      }
      return;
    }
    case "advance": {
      const giants = option.movers!.map((id) => unitOf(state, side, id));
      log(state, side, `${who}: ${spec.name}, 1 hex.`);
      for (const giant of giants) {
        const from = giant.hex;
        giant.hex = action.hex!;
        emit(state, { kind: "move", side, unit: giant.id, from, to: giant.hex });
      }
      return;
    }
    case "camp": {
      const camps: [number, number] = [spawnHex(state, 0), spawnHex(state, 1)];
      camps[side] = action.hex!;
      state.camps = camps;
      note(`${who} moves the camp to the ${TERRAIN[sc.terrain[action.hex!]!].name.toLowerCase()}. ${SIDES[side].name} units return there from now on.`);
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
    case "suppress":
    case "fell": {
      const target = unitOf(state, other(side), action.target!);
      const odds = attackOdds(state, unit!, target, action.act);
      const rolls = Array.from({ length: odds.dice }, () => Math.floor(rand(state) * DIE));
      const hit = rolls.some((r) => isHit(r, odds.need));
      const to = target.hex;
      const wasRouted = !!target.routed;
      let result: "miss" | "hit" | "eliminated" | "routed" | "cover" = "miss";
      if (hit && action.act === "suppress") {
        target.takingCover = true;
        result = "cover";
      } else if (hit) {
        result = casualty(state, target);
      }
      const outcome = {
        miss: "misses",
        hit: "hits: one card removed",
        eliminated: "hits: no card left, unit leaves the board",
        routed: wasRouted ? "hits: no card left, the unit stays routed" : "hits: no card left, the unit is routed",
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
      if (result === "routed") offerRetreat(state, target);
      return;
    }
    case "aim": {
      const before = aimOf(state, side);
      setAim(state, side, action.hex!);
      const ground = TERRAIN[sc.terrain[action.hex!]!].name.toLowerCase();
      const there = unitsAt(state, action.hex!);
      note(
        `${who}: ${spec.name}. The target marker ${before >= 0 ? "moves" : "goes"} to the ${ground}, ${distance(sc, unit!.hex, action.hex!)} hexes away` +
          (there.length ? ` (there now: ${there.map((u) => unitName(u.side, u.id)).join(", ")}).` : "."),
      );
      return;
    }
    case "blast": {
      // Every unit on the hex, the enemy's first, then the attacker's own: an attack of its own at each.
      const targets = blastTargets(state, side);
      const hex = aimOf(state, side);
      log(state, side, `${who}: ${spec.name} on the ${TERRAIN[sc.terrain[hex]!].name.toLowerCase()} with the target marker, at ${targets.length} unit${targets.length === 1 ? "" : "s"}.`);
      for (const target of targets) {
        const odds = attackOdds(state, unit!, target, "blast");
        const rolls = Array.from({ length: odds.dice }, () => Math.floor(rand(state) * DIE));
        const hit = rolls.some((r) => isHit(r, odds.need));
        const own = target.side === side;
        const wasRouted = !!target.routed;
        const result: "miss" | "hit" | "eliminated" | "routed" = hit ? casualty(state, target) : "miss";
        const outcome = {
          miss: "misses",
          hit: "hits: one card removed",
          eliminated: "hits: no card left, unit leaves the board",
          routed: wasRouted ? "hits: no card left, the unit stays routed" : "hits: no card left, the unit is routed",
        }[result];
        log(
          state,
          side,
          `${who}: ${spec.name} at ${own ? "its own " : ""}${unitName(target.side, target.id)} [${rolls.join(", ")}] needing ${odds.need}+ (no distance; 0 always hits), ${outcome}.`,
        );
        emit(state, {
          kind: "attack",
          side,
          unit: unit!.id,
          target: target.id,
          targetSide: target.side,
          from: unit!.hex,
          to: hex,
          rolls,
          need: odds.need,
          suppress: false,
          blast: true,
          result,
        });
        if (result === "routed") offerRetreat(state, target);
      }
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
      const rallied: string[] = [];
      for (const type of picks) {
        if (!reinforceable(state, side, option.pool).includes(type)) throw new Error("That card is not in your reserve.");
        p.reserve[type] -= 1;
        p.discard.push({ id: state.nextCardId++, type });
        if (CARDS[type].role === "unit") {
          const back = unitOf(state, side, type as UnitId);
          if (back.hex < 0) {
            // The unit joins when its card is played, not now (but see joinOnPlay).
            if (state.joinOnPlay) continue;
            back.hex = campHex(state, side, back.id);
            back.takingCover = false;
            returned.push(cardDef(type, side).name);
          } else if (back.routed) {
            // A new card rallies a routed unit where it stands, as Bolster does in Undaunted: Stalingrad.
            delete back.routed;
            if (!rallied.includes(cardDef(type, side).name)) rallied.push(cardDef(type, side).name);
          }
        }
      }
      note(
        `${who}: ${spec.name}. ${picks.map((t) => cardDef(t, side).name).join(", ")} added to the discard pile.` +
          (returned.length ? ` ${returned.join(" and ")} ${returned.length > 1 ? `return to ${ownCamps(scenarioOf(state)) ? "their camps" : "the camp"}` : `returns to ${campWords(state)}`}.` : "") +
          (rallied.length ? ` ${rallied.join(" and ")} rall${rallied.length > 1 ? "y" : "ies"}.` : ""),
      );
      return;
    }
  }
}

/**
 * Remove one card of the unit from its owner, looking first in the hand, then
 * the discard pile, then the deck: "hit". Cards still lying before their player
 * are safe: in their own turn, or all round in a battle without turnDiscard.
 * If none is found the unit leaves the board ("eliminated"), or under the
 * Stalingrad rule it is routed where it stands ("routed", also when it already was).
 */
function casualty(state: GameState, target: Unit): "hit" | "eliminated" | "routed" {
  const p = state.players[target.side];
  for (const pile of [p.hand, p.discard, p.deck]) {
    const i = pile.findIndex((c) => c.type === target.id);
    if (i >= 0) {
      pile.splice(i, 1);
      p.lost[target.id] += 1;
      return "hit";
    }
  }
  target.takingCover = false;
  // A siege engine that routs or leaves the board aims at nothing: its target marker goes.
  if (kindOf(target.id) === "mortar") setAim(state, target.side, -1);
  if (routs(controlRule(state))) {
    // Routed: it stays, inactive. Its safe cards stay its own: playing one rallies it, as Reinforce does.
    target.routed = true;
    return "routed";
  }
  // No card to remove: the unit leaves the board. Its safe cards
  // stay its own: playing one of them later brings it back at the camp.
  target.hex = -1;
  return "eliminated";
}

/** The Stalingrad rule: a routed unit with somewhere to go waits for its attacker to drive it back, or leave it. */
function offerRetreat(state: GameState, target: Unit) {
  const hexes = retreatHexes(state, target);
  if (hexes.length) (state.retreat ??= []).push({ side: target.side, unit: target.id, hexes });
}

/** The cards a player played go from before them to their discard pile. */
function clearTable(p: PlayerState) {
  p.discard.push(...p.played);
  p.played = [];
}

function advance(state: GameState) {
  while (state.phase === "play") {
    const p = state.players[state.active];
    if (p.hand.length > 0) return;
    if (state.turnDiscard) clearTable(p);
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
  if (!state.turnDiscard) state.players.forEach(clearTable);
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
  delete state.retreat;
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

/**
 * A change of the rules during a battle, which holds from the action with index `at` on. History and Undo play the
 * battle again from its start, so they have to know from where.
 */
export interface RuleChange {
  at: number;
  /** Another control rule, which the player chose. */
  control?: ControlRule;
  /** The battle goes over to GameState.turnDiscard, or to GameState.joinOnPlay. */
  turnDiscard?: true;
  joinOnPlay?: true;
}

/** The battle goes on under changed rules. */
export function withRules(prev: GameState, change: RuleChange): GameState {
  let state = change.control ? withControlRule(prev, change.control) : prev;
  if (change.joinOnPlay && !state.joinOnPlay) state = { ...state, joinOnPlay: true };
  if (change.turnDiscard && !state.turnDiscard) {
    state = { ...state, turnDiscard: true, players: state.players.map((p) => ({ ...p, discard: [...p.discard], played: [...p.played] })) as [PlayerState, PlayerState] };
    // Who already had its turn in this round lays its cards aside now: the end of the round no longer does it.
    if (state.phase === "play") clearTable(state.players[other(state.active)]);
  }
  return state;
}

/**
 * What changes when a battle begun under older rules goes over to those of this version, after `at` actions; null when
 * it has them already, or is over. The one who loads the battle keeps the change with it: loadSaved on the device,
 * upgradeMatch on the server.
 */
export function rulesSince(state: GameState, at: number): RuleChange | null {
  if (state.phase === "over" || (state.turnDiscard && state.joinOnPlay)) return null;
  return { at, ...(state.turnDiscard ? {} : { turnDiscard: true }), ...(state.joinOnPlay ? {} : { joinOnPlay: true }) };
}

/**
 * Can the order that led from `before` to `after` still be taken back? Only
 * while it showed its player nothing new: no dice were rolled and no card was
 * drawn (both change the seed or the deck), and the same side is still giving
 * its orders. Neither a bid nor the last order of a turn can be taken back.
 */
export function canTakeBack(before: GameState, after: GameState): boolean {
  if (before.phase !== "play" || after.phase !== "play") return false;
  if (before.round !== after.round || before.active !== after.active || before.seed !== after.seed) return false;
  return before.players[after.active].deck.length === after.players[after.active].deck.length;
}

/**
 * The battle without its last action, rebuilt from the start. Null when the
 * actions no longer lead to the battle as it is now (one begun under older
 * rules can part ways with them): then nothing is taken back. The count of
 * events goes on, so that whatever follows is seen as new.
 */
export function takeBack(start: GameState, actions: Action[], now: GameState, rules: RuleChange[] = []): GameState | null {
  if (!actions.length) return null;
  const last = actions.length - 1;
  try {
    let before = start;
    const changed = (s: GameState, at: number) => rules.filter((r) => r.at === at).reduce(withRules, s);
    for (let i = 0; i <= last; i++) {
      before = changed(before, i);
      if (i < last) before = applyAction(before, actions[i]);
    }
    const again = changed(applyAction(before, actions[last]), last + 1);
    const board = (s: GameState) => JSON.stringify([s.round, s.active, s.seed, s.units, s.players, s.flags]);
    if (board(again) !== board(now) || !canTakeBack(before, again)) return null;
    // Rules that changed after the order hold for the one that is given instead of it.
    return { ...changed(before, last + 1), events: [], eventCount: now.eventCount };
  } catch {
    return null;
  }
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
