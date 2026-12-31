// One online match between two players, as pure functions over plain JSON.
//
// The Durable Object in worker.ts stores a Match and calls these functions;
// keeping them free of Cloudflare APIs lets the rules of online play (invites,
// clocks, hidden information) be tested with vitest like the engine itself.

import { CONTROL_RULES, ControlRule, DEFAULT_CONTROL, SCENARIOS, SIDES, Side, other } from "../../src/game/engine/data";
import { newLines } from "../../src/game/engine/log";
import { Action, GameState, RuleChange, applyAction, canTakeBack, concede, controlRule, mustAct, newGame, rulesSince, takeBack, upgradeState, viewFor, withRules } from "../../src/game/engine/engine";

export type Clock = "realtime" | "async";

/** Realtime: 10 minutes for each turn. Async: 24 hours for each move. */
export const CLOCK_MS: Record<Clock, number> = {
  realtime: 10 * 60 * 1000,
  async: 24 * 60 * 60 * 1000,
};

/** Async play warns a player once when this much of their time is left. */
export const WARN_BEFORE = 60 * 60 * 1000;
const warns = (m: Match) => CLOCK_MS[m.clock] > 2 * WARN_BEFORE;

/** An invite nobody accepts is thrown away after a week; a finished match after 30 days. */
export const INVITE_TTL = 7 * 24 * 60 * 60 * 1000;
export const FINISHED_TTL = 30 * 24 * 60 * 60 * 1000;

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** One chat line between the two players. */
export interface ChatMessage {
  /** Counts up from 1 within a match: tells a client which messages it has seen. */
  id: number;
  side: Side;
  text: string;
  at: number;
}

/** A chat line is at most this long; a match keeps its last CHAT_KEEP lines. */
export const CHAT_MAX = 300;
export const CHAT_KEEP = 200;
/** At most CHAT_BURST lines in CHAT_WINDOW per side, against floods. */
export const CHAT_BURST = 5;
export const CHAT_WINDOW = 10_000;

export interface Match {
  id: string;
  scenarioId: string;
  clock: Clock;
  createdAt: number;
  /** Secret per side: whoever holds it plays that side. null until the guest joins. */
  tokens: [string | null, string | null];
  /** Join key of the invite link, until the guest has used it. */
  invite: string | null;
  /**
   * While set, `invite` lets a player back into this side's seat (opened by the opponent for a player who lost
   * their device or app): it replaces the side's token instead of starting the battle.
   */
  reopened?: Side | null;
  hostSide: Side;
  /** Per side: the name the player gave (no accounts: just how the opponent sees them). */
  names: [string | null, string | null];
  startedAt: number | null;
  state: GameState;
  actions: Action[];
  /** Per side: when its time to act runs out, or null when it is not its move. */
  deadlines: [number | null, number | null];
  /** Per side: which turn its deadline belongs to ("round:phase"), to know when a new turn starts. */
  turnKeys: [string | null, string | null];
  /** Per side: the "one hour left" notice for the current deadline has been sent. */
  warned?: [boolean, boolean];
  /** Seed of the opening position: with `actions` it rebuilds every earlier position (for analysis). */
  seed?: number;
  /** The rules that are newer than the battle, and from which action on it has them. */
  rules?: RuleChange[];
  push: [PushSub[], PushSub[]];
  /** The chat between the players (missing in matches from before the chat). */
  chat?: ChatMessage[];
  /** Per side: this player has muted the opponent's chat (no chat notifications). */
  muted?: [boolean, boolean];
  /** Per side: this player keeps their online status to themselves (missing: shown). */
  hidden?: [boolean, boolean];
  /** How many of the latest orders can be taken back (see canTakeBack), and how many ever were. */
  undo?: number;
  undone?: number;
  /** The most actions the battle has had: an order given again after taking it back starts no fresh clock. */
  peak?: number;
  /** The host waits for any opponent: the battle is on the board of the waiting room until someone takes it. */
  open?: boolean;
  /** After the battle: a player asked for a rematch, in a new battle with the sides swapped. */
  rematch?: { id: string; invite: string; by: Side; taken?: boolean };
  /** How the match ended, once it has. */
  result: null | { winner: Side; by: "victory" | "resign" | "timeout"; at: number };
  updatedAt: number;
}

/**
 * A match read back from storage, its battle brought up to this version: a
 * battle begun under an older one can lack units and counts added since
 * (see upgradeState), and goes on under the rules of this version.
 */
export function upgradeMatch(m: Match): Match {
  m.state = upgradeState(m.state);
  const rules = m.result ? null : rulesSince(m.state, m.actions.length);
  if (rules) {
    m.state = withRules(m.state, rules);
    m.rules = [...(m.rules ?? []), rules];
  }
  return m;
}

/** What a player gets to see: their side's view of the game and the match details. */
export interface MatchView {
  id: string;
  side: Side;
  scenarioId: string;
  clock: Clock;
  status: "waiting" | "playing" | "over";
  deadlines: [number | null, number | null];
  result: Match["result"];
  game: GameState;
  /** Goes up with every change to the battle, so a client can tell an old view from a new one. */
  version: number;
  /** Number of actions so far (taking an order back lowers it): what a device has seen of the battle. */
  moves: number;
  /** This player can take back their last order. */
  undo: boolean;
  /** The battle waits on the board of the waiting room. */
  open: boolean;
  /** A rematch was asked for: by this player or the opponent, and whether it was accepted. */
  rematch: null | { mine: boolean; taken: boolean };
  /** This side has a push subscription on file. */
  push: boolean;
  names: [string | null, string | null];
  chat: ChatMessage[];
  /** This side has muted the opponent's chat. */
  muted: boolean;
}

/** A short status of one match, for a player's list of battles. */
export interface MatchSummary {
  id: string;
  side: Side;
  status: MatchView["status"];
  /** It is this player's move. */
  myMove: boolean;
  /** When this player's time for the move runs out. */
  deadline: number | null;
  won: boolean | null;
  /** How far the battle is. */
  round: number;
  opponent: string | null;
  /** Id of the opponent's latest chat line (0: none), to show unread messages. */
  foeChat: number;
  /** The opponent asks for a rematch that this player has not taken up. */
  rematch: boolean;
  updatedAt: number;
}

export class MatchError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface CreateOptions {
  id: string;
  scenarioId: string;
  clock: Clock;
  /** Side the host plays. */
  hostSide: Side;
  hostToken: string;
  hostName?: string | null;
  invite: string;
  seed: number;
  now: number;
  /** The control rule, chosen by the host for the whole battle (missing: the default, from an app before the choice). */
  control?: ControlRule;
  /** Play with the Reinforcements, the giants (missing: without, also from an app before the choice). */
  reinforcements?: boolean;
  /** Any opponent may take the battle, from the waiting room (missing: only whoever gets the link). */
  open?: boolean;
}

export function createMatch(o: CreateOptions): Match {
  if (!SCENARIOS.some((s) => s.id === o.scenarioId)) throw new MatchError("Unknown battlefield.");
  if (!(o.clock in CLOCK_MS)) throw new MatchError("Unknown clock.");
  if (o.hostSide !== 0 && o.hostSide !== 1) throw new MatchError("Unknown side.");
  if (o.control !== undefined && o.control !== null && !(o.control in CONTROL_RULES)) throw new MatchError("Unknown control rule.");
  const tokens: [string | null, string | null] = [null, null];
  tokens[o.hostSide] = o.hostToken;
  return {
    id: o.id,
    scenarioId: o.scenarioId,
    clock: o.clock,
    createdAt: o.now,
    tokens,
    invite: o.invite,
    ...(o.open === true ? { open: true } : {}),
    hostSide: o.hostSide,
    names: o.hostSide === 0 ? [cleanName(o.hostName), null] : [null, cleanName(o.hostName)],
    startedAt: null,
    state: newGame(o.scenarioId, o.seed, { control: o.control ?? DEFAULT_CONTROL, reinforcements: o.reinforcements === true }),
    actions: [],
    deadlines: [null, null],
    turnKeys: [null, null],
    warned: [false, false],
    seed: o.seed,
    push: [[], []],
    result: null,
    updatedAt: o.now,
  };
}

/** A player name: trimmed, single spaces, no control characters, at most 24 characters. */
export function cleanName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const clean = name.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24).trim();
  return clean || null;
}

const namesOf = (m: Match): [string | null, string | null] => m.names ?? [null, null];

/** How a side is called in messages: the player's name with the army, or just the army. */
export const callOf = (m: Match, side: Side) => {
  const name = namesOf(m)[side];
  return name ? `${name} (${SIDES[side].name})` : SIDES[side].name;
};

export const guestSide = (m: Match): Side => other(m.hostSide);

/** The side a token belongs to, or an error. */
export function sideOf(m: Match, token: string | null | undefined): Side {
  if (token) {
    for (const side of [0, 1] as Side[]) if (m.tokens[side] && m.tokens[side] === token) return side;
  }
  throw new MatchError("You are not a player in this battle.", 403);
}

/** What the invite link shows before it is accepted. */
export function invitePreview(m: Match, invite: string) {
  if (!m.invite || m.invite !== invite) throw new MatchError("This invite has already been used or is not valid.", 410);
  const back = m.reopened ?? null;
  const control = controlRule(m.state);
  const reinforcements = !!m.state.reinforcements;
  if (back !== null) return { id: m.id, scenarioId: m.scenarioId, clock: m.clock, control, reinforcements, side: back, host: namesOf(m)[other(back)], rejoin: true };
  return { id: m.id, scenarioId: m.scenarioId, clock: m.clock, control, reinforcements, side: guestSide(m), host: namesOf(m)[m.hostSide] };
}

/**
 * A player opens the opponent's seat again, for an opponent who lost their device or app (and with it their
 * token): a new one-time invite for that seat. Whoever accepts it plays that side; the old token stops working.
 */
export function reopenSeat(m: Match, by: Side, invite: string, now: number): string {
  if (!m.startedAt || m.result) throw new MatchError("Only a battle in progress can be reopened.", 409);
  m.invite = invite;
  m.reopened = other(by);
  m.updatedAt = now;
  return invite;
}

/** The guest accepts the invite: the match starts and the first clocks run. A reopened seat just changes hands. */
export function joinMatch(m: Match, invite: string, token: string, now: number, name?: string | null): Side {
  invitePreview(m, invite);
  const back = m.reopened ?? null;
  if (back !== null) {
    m.tokens[back] = token;
    // Notifications went to the lost device.
    m.push[back] = [];
    if (name) m.names = Object.assign(namesOf(m), { [back]: cleanName(name) }) as Match["names"];
    m.invite = null;
    m.reopened = null;
    m.updatedAt = now;
    return back;
  }
  const side = guestSide(m);
  m.tokens[side] = token;
  m.names = namesOf(m);
  m.names[side] = cleanName(name);
  m.invite = null;
  m.open = false;
  m.startedAt = now;
  updateClocks(m, null, now);
  m.updatedAt = now;
  return side;
}

/** Start or stop each side's clock after the game state changed. */
function updateClocks(m: Match, actor: Side | null, now: number) {
  const s = m.state;
  for (const side of [0, 1] as Side[]) {
    if (s.phase === "over" || !mustAct(s, side)) {
      m.deadlines[side] = null;
      m.turnKeys[side] = null;
      continue;
    }
    const key = `${s.round}:${s.phase}`;
    // A new turn starts the clock afresh. Async play gives a full day for every move.
    const fresh = m.turnKeys[side] !== key || m.deadlines[side] === null || (m.clock === "async" && actor === side && m.actions.length > (m.peak ?? 0));
    if (fresh) {
      m.deadlines[side] = now + CLOCK_MS[m.clock];
      (m.warned ??= [false, false])[side] = false;
    }
    m.turnKeys[side] = key;
  }
}

function end(m: Match, by: "victory" | "resign" | "timeout", now: number) {
  m.result = { winner: m.state.winner!, by, at: now };
  m.deadlines = [null, null];
  m.turnKeys = [null, null];
}

/** A player's action. Throws a MatchError when it is not allowed. */
export function act(m: Match, side: Side, action: Action, now: number): void {
  if (!m.startedAt) throw new MatchError("Your opponent has not joined yet.", 409);
  if (m.state.phase === "over") throw new MatchError("The battle is over.", 409);
  if (!action || typeof action !== "object" || action.side !== side) throw new MatchError("That is not your army.", 403);
  timeouts(m, now);
  if (m.result) throw new MatchError("Time ran out.", 409);
  let next: GameState;
  try {
    next = applyAction(m.state, action);
  } catch (e) {
    throw new MatchError(e instanceof Error ? e.message : "That action is not allowed.", 409);
  }
  m.undo = canTakeBack(m.state, next) ? (m.undo ?? 0) + 1 : 0;
  m.state = next;
  m.actions.push(action);
  m.updatedAt = now;
  if (next.phase === "over") end(m, "victory", now);
  else updateClocks(m, side, now);
  m.peak = Math.max(m.peak ?? 0, m.actions.length);
}

const mayUndo = (m: Match, side: Side) => !m.result && (m.undo ?? 0) > 0 && m.state.phase === "play" && m.state.active === side;

/** A player takes back their last order. It showed them nothing new (see canTakeBack), and their clock runs on. */
export function undo(m: Match, side: Side, now: number): void {
  timeouts(m, now);
  if (m.result) throw new MatchError("The battle is over.", 409);
  const before = mayUndo(m, side) && m.seed !== undefined ? takeBack(openingOf(m), m.actions, m.state, m.rules) : null;
  if (!before) {
    // An order the engine cannot rebuild is not offered again.
    if (mayUndo(m, side)) m.undo = 0;
    throw new MatchError("That order can no longer be taken back.", 409);
  }
  m.state = before;
  m.actions.pop();
  if (m.rules) m.rules = m.rules.map((r) => ({ ...r, at: Math.min(r.at, m.actions.length) }));
  m.undo = m.undo! - 1;
  m.undone = (m.undone ?? 0) + 1;
  m.updatedAt = now;
}

export function resign(m: Match, side: Side, now: number): void {
  if (!m.startedAt) throw new MatchError("Your opponent has not joined yet.", 409);
  if (m.state.phase === "over") throw new MatchError("The battle is over.", 409);
  m.state = concede(m.state, side, `${SIDES[side].name} yields the field.`);
  m.updatedAt = now;
  end(m, "resign", now);
}

/** End the match when a clock has run out. Returns the side that lost on time, if any. */
export function timeouts(m: Match, now: number): Side | null {
  if (m.result || !m.startedAt) return null;
  // The clock that ran out first decides.
  const late = ([0, 1] as Side[])
    .filter((s) => m.deadlines[s] !== null && m.deadlines[s]! <= now)
    .sort((a, b) => m.deadlines[a]! - m.deadlines[b]!)[0];
  if (late === undefined) return null;
  m.state = concede(m.state, late, `${SIDES[late].name} ran out of time.`);
  m.updatedAt = now;
  end(m, "timeout", now);
  return late;
}

/** When the Durable Object should wake up next: a clock, or clean-up time. */
export function nextAlarm(m: Match): number {
  if (!m.startedAt) return m.createdAt + INVITE_TTL;
  if (m.result) return m.result.at + FINISHED_TTL;
  const times: number[] = [];
  for (const side of [0, 1] as Side[]) {
    const d = m.deadlines[side];
    if (d === null) continue;
    times.push(d);
    if (warns(m) && !m.warned?.[side]) times.push(d - WARN_BEFORE);
  }
  // Every live match has a running clock; the fallback only guards against a stuck state.
  return times.length ? Math.min(...times) : m.updatedAt + FINISHED_TTL;
}

/**
 * Sides whose clock has less than an hour left and who were not warned yet
 * (async only). Marks them as warned.
 */
export function dueWarnings(m: Match, now: number): Side[] {
  if (m.result || !m.startedAt || !warns(m)) return [];
  const due = ([0, 1] as Side[]).filter((s) => {
    const d = m.deadlines[s];
    return d !== null && now >= d - WARN_BEFORE && now < d && !m.warned?.[s];
  });
  for (const s of due) (m.warned ??= [false, false])[s] = true;
  return due;
}

/** The notice for a player with an hour left. */
export function warningNotice(m: Match, side: Side): { title: string; body: string } {
  const vs = namesOf(m)[other(side)];
  return {
    title: `One hour left${vs ? ` vs ${vs}` : ""}`,
    body: `${m.state.phase === "bid" ? "Place your bid" : "Give your orders"} within the hour, or you lose the battle on time.`,
  };
}

/** The opening position. An online battle has the rules it was created with, but for those that came later (Match.rules). */
const openingOf = (m: Match) => {
  const later = (rule: "turnDiscard" | "joinOnPlay") => !!m.rules?.some((r) => r[rule]);
  return newGame(m.scenarioId, m.seed!, {
    control: controlRule(m.state),
    reinforcements: !!m.state.reinforcements,
    turnDiscard: !!m.state.turnDiscard && !later("turnDiscard"),
    joinOnPlay: !!m.state.joinOnPlay && !later("joinOnPlay"),
  });
};

/**
 * Every earlier position as this side saw it, for analysis: the positions
 * after each action that changed something on the board. Each is the side's
 * own view (viewFor), so nothing hidden at the time is revealed. The log is
 * left out (the live game has it).
 */
export const historyOf = (m: Match, side: Side): GameState[] | null => replayOf(m, side)?.steps ?? null;

/**
 * The same positions, with for each the number of actions it came after and
 * the side that gave the last of them: a player who comes back to the battle
 * sees from there what they missed.
 */
export function replayOf(m: Match, side: Side): { steps: GameState[]; at: number[]; by: Side[] } | null {
  if (m.seed === undefined) return null;
  const steps: GameState[] = [];
  const at: number[] = [];
  const by: Side[] = [];
  let s = openingOf(m);
  // Each position brings only the lines that are new in it, so the log goes over the line once.
  let told: GameState["log"] = [];
  for (const [i, action] of m.actions.entries()) {
    for (const r of m.rules ?? []) if (r.at === i) s = withRules(s, r);
    try {
      s = applyAction(s, action);
    } catch {
      // A battle begun under older rules (other armour or cover) can part ways with them: show what still fits.
      break;
    }
    if (!s.events.length) continue;
    const v = viewFor(s, side);
    v.log = newLines(told, s.log);
    told = s.log;
    steps.push(v);
    at.push(i + 1);
    by.push(action.side);
  }
  // A resignation or timeout ends the game without an action: show that last position too.
  if (m.result && m.result.by !== "victory") {
    const v = viewFor(m.state, side);
    v.log = newLines(told, m.state.log);
    steps.push(v);
    at.push(m.actions.length + 1);
    by.push(other(m.result.winner));
  }
  return { steps, at, by };
}

/** The match is old enough to delete. */
export const expired = (m: Match, now: number) => now >= nextAlarm(m) && (!m.startedAt || !!m.result);

export function viewOf(m: Match, side: Side): MatchView {
  return {
    id: m.id,
    side,
    scenarioId: m.scenarioId,
    clock: m.clock,
    status: m.result ? "over" : m.startedAt ? "playing" : "waiting",
    deadlines: m.deadlines,
    result: m.result,
    game: viewFor(m.state, side),
    version: m.actions.length + 2 * (m.undone ?? 0) + (m.result ? 1 : 0),
    // A resignation or a clock that ran out counts as one more: there is something to see.
    moves: m.actions.length + (m.result && m.result.by !== "victory" ? 1 : 0),
    undo: mayUndo(m, side),
    open: !!m.open,
    rematch: m.rematch ? { mine: m.rematch.by === side, taken: !!m.rematch.taken } : null,
    push: m.push[side].length > 0,
    names: namesOf(m),
    chat: m.chat ?? [],
    muted: !!m.muted?.[side],
  };
}

export function summaryOf(m: Match, side: Side): MatchSummary {
  const status = m.result ? "over" : m.startedAt ? "playing" : "waiting";
  return {
    id: m.id,
    side,
    status,
    myMove: status === "playing" && mustAct(m.state, side),
    deadline: m.deadlines[side],
    won: m.result ? m.result.winner === side : null,
    round: m.state.round,
    opponent: namesOf(m)[other(side)],
    foeChat: [...(m.chat ?? [])].reverse().find((c) => c.side !== side)?.id ?? 0,
    rematch: !!m.rematch && !m.rematch.taken && m.rematch.by !== side,
    updatedAt: m.updatedAt,
  };
}

/** What the new battle of a rematch is: the same battle, with the sides swapped. The asker hosts it. */
export function rematchOptions(m: Match, by: Side) {
  if (!m.result) throw new MatchError("The battle is not over yet.", 409);
  if (m.rematch?.taken) throw new MatchError("The rematch has already begun.", 409);
  return {
    scenarioId: m.scenarioId,
    clock: m.clock,
    side: other(by),
    name: namesOf(m)[by] ?? undefined,
    control: controlRule(m.state),
    reinforcements: !!m.state.reinforcements,
  };
}

/** The notification that the opponent asks for a rematch. */
export const rematchNotice = (m: Match, by: Side) => ({
  title: `${namesOf(m)[by] ?? "Your opponent"} wants a rematch`,
  body: `This time you lead the ${SIDES[by].name}. Open the battle to accept.`,
});

/** What a browser sends as its push subscription, with only what a notification needs: the address and the two keys. */
export function pushSubOf(given: unknown): PushSub {
  const sub = given as Partial<PushSub> | null | undefined;
  if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || typeof sub.keys?.p256dh !== "string" || !sub.keys.p256dh || typeof sub.keys.auth !== "string" || !sub.keys.auth) {
    throw new MatchError("Not a valid push subscription.");
  }
  return { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
}

/** Remember a browser's push subscription for one side (at most 5 devices). */
export function addPush(m: Match, side: Side, given: PushSub): void {
  const sub = pushSubOf(given);
  const list = m.push[side].filter((p) => p.endpoint !== sub.endpoint);
  list.push(sub);
  m.push[side] = list.slice(-5);
}

/** One device stops notifications for its side of this battle. */
export function dropPushFor(m: Match, side: Side, endpoint: string): void {
  if (typeof endpoint !== "string") throw new MatchError("Not a valid push subscription.");
  m.push[side] = m.push[side].filter((p) => p.endpoint !== endpoint);
}

export function dropPush(m: Match, endpoint: string): void {
  for (const side of [0, 1] as Side[]) m.push[side] = m.push[side].filter((p) => p.endpoint !== endpoint);
}

/**
 * The notification for `side` after the opponent did something, from before → after, or null when there is
 * nothing to tell. A player gives all of a round's orders one card at a time, so most actions are not worth a
 * notification: only the one that makes it this side's move (a bid, or its orders) is, and the end of the battle.
 */
export function notice(m: Match, side: Side, before: GameState): { title: string; body: string } | null {
  const s = m.state;
  const foe = callOf(m, other(side));
  const vs = namesOf(m)[other(side)];
  if (m.result) {
    const won = m.result.winner === side;
    const how = m.result.by === "timeout" ? (won ? `${foe} ran out of time.` : "Your time ran out.") : m.result.by === "resign" ? (won ? `${foe} yielded the field.` : "") : "";
    return { title: `${won ? "Victory" : "Defeat"}${vs ? ` vs ${vs}` : ""}${won ? "!" : ""}`, body: how || s.log[s.log.length - 1]?.text || "The battle is over." };
  }
  // Still the opponent's move, or still this side's own (the opponent's bid while this side's is open too).
  if (!mustAct(s, side) || mustAct(before, side)) return null;
  // The log keeps its last 200 lines, so compare the last line rather than the length.
  const last = s.log[s.log.length - 1];
  const changed = JSON.stringify(last) !== JSON.stringify(before.log[before.log.length - 1]);
  const fallback = s.phase === "bid" ? "Place your bid." : "Give your orders.";
  return { title: `${s.phase === "bid" ? "Your bid" : "Your turn"}${vs ? ` vs ${vs}` : ""}`, body: changed && last ? last.text : fallback };
}

// ------------------------------------------------------------------ online or not

/** One open connection of a player: whether the app is on screen there, and when it was last heard from. */
export interface Presence {
  visible: boolean;
  /** Missing on a connection from before this was kept. */
  at?: number;
}

/**
 * The app pings every 30 seconds. A phone that loses its signal does not close its connection, so one that
 * missed two pings no longer counts.
 */
export const ONLINE_FOR = 75_000;

/** A player is online while one of their devices has this battle on screen. */
export const isOnline = (connections: Presence[], now: number) => connections.some((c) => c.visible && now - (c.at ?? 0) < ONLINE_FOR);

/** Show or hide this side's online status. True when that is a change. */
export function setHidden(m: Match, side: Side, hidden: boolean): boolean {
  if (!!m.hidden?.[side] === hidden) return false;
  (m.hidden ??= [false, false])[side] = hidden;
  return true;
}

/** What a player hears of the opponent's status: null when either of them has it turned off. */
export const presenceFor = (m: Match, foeOnline: boolean): boolean | null => (m.hidden?.some(Boolean) ? null : foeOnline);

// ------------------------------------------------------------------ chat

/** A chat line: no control characters, single spaces, at most CHAT_MAX characters. */
export function cleanChat(text: unknown): string {
  if (typeof text !== "string") return "";
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX).trim();
}

/** A player says something. Throws a MatchError when it is not allowed. */
export function say(m: Match, side: Side, text: unknown, now: number): ChatMessage {
  if (!m.startedAt) throw new MatchError("Your opponent has not joined yet.", 409);
  const clean = cleanChat(text);
  if (!clean) throw new MatchError("Write a message first.");
  const chat = (m.chat ??= []);
  const recent = chat.filter((c) => c.side === side && c.at > now - CHAT_WINDOW).length;
  if (recent >= CHAT_BURST) throw new MatchError("Slow down a little: wait a few seconds before the next message.", 429);
  const msg: ChatMessage = { id: (chat[chat.length - 1]?.id ?? 0) + 1, side, text: clean, at: now };
  chat.push(msg);
  if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
  return msg;
}

/** Mute or unmute the opponent's chat for this side. */
export function setMuted(m: Match, side: Side, muted: boolean): void {
  (m.muted ??= [false, false])[side] = !!muted;
}

/** The notification for a chat line, unless the receiver has muted the sender. */
export function chatNotice(m: Match, msg: ChatMessage): { title: string; body: string } | null {
  if (m.muted?.[other(msg.side)]) return null;
  return { title: namesOf(m)[msg.side] ?? SIDES[msg.side].name, body: msg.text };
}
