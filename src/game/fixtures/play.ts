// Battles in progress, as this version saves them: on the device (Saved, in
// localStorage "mordaunted:v1") and on the server (a Match, in its Durable
// Object). The next version must open every one of them and play it on (see
// CLAUDE.md).
//
// scripts/previous-saves.mjs has the version before a change play these
// battles in a git worktree (with save.test.ts), and the changed version open
// them (savedBattles.test.ts, oldBattle.test.tsx). CI does that on every pull
// request and before every deploy. `yarn fixture:save` keeps them as a
// fixture, which every later version is tested against too.
//
// Everything here is fixed (seeds, times), so the same version always saves
// the same battles. Keep to the engine's oldest calls (newGame, applyAction,
// the simple computer, createMatch, joinMatch, act): this file also runs with
// the code of versions from before it existed, where a newer call is missing.
import type { Saved } from "../MordauntedGame";
import { Match, act, addPush, createMatch, joinMatch, resign, say, upgradeMatch } from "../../../server/src/match";
import { CONTROL_RULES, ControlRule, SCENARIOS, Side } from "../engine/data";
import { GameState, applyAction, newGame, rulesSince, withControlRule, withRules } from "../engine/engine";
import { aiAction } from "../engine/ai";
import { TUTORIAL_VERSION, newTutorialGame } from "../tutorial";

/** What one version saves: battles on the device and matches on the server, by name. */
export interface SavedBattles {
  /** The version that played them (commit, date and title). */
  from: string;
  battles: Record<string, Saved>;
  matches: Record<string, Match>;
}

/** When the battles begin (ms): fixed, so that a version always saves the same battles. */
const T0 = Date.UTC(2026, 0, 1, 12);
/** Time between two actions (ms). */
const STEP = 20_000;
const LEVELS = ["recruit", "veteran", "commander"];

const sideToMove = (s: GameState): Side => (s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Control rules this version knows, the default first (none before there was a choice). */
function controlRules(): (ControlRule | undefined)[] {
  // Missing in versions from before the choice of control rule.
  const rules = Object.keys((CONTROL_RULES as Record<string, unknown> | undefined) ?? {}) as ControlRule[];
  return rules.length ? rules : [undefined];
}

/** Plays on with the simple computer for both sides until `stop` says so, or the battle ends. */
function playUntil(from: GameState, stop: (s: GameState, orders: number) => boolean, limit = 600) {
  const actions: Saved["actions"] = [];
  let s = from;
  // Orders given in this round so far.
  let orders = 0;
  while (s.phase !== "over" && actions.length < limit && !stop(s, orders)) {
    const action = aiAction(s, sideToMove(s));
    if (!action) break;
    const round = s.round;
    s = applyAction(s, action);
    actions.push(action);
    orders = s.round !== round ? 0 : action.t === "play" ? orders + 1 : orders;
  }
  return { game: s, actions };
}

function saved(mode: Saved["mode"], start: GameState, actions: Saved["actions"], game: GameState, ai?: string): Saved {
  return {
    mode,
    start,
    actions,
    game,
    startedAt: T0,
    times: actions.map((_, i) => T0 + (i + 1) * STEP),
    ...(mode === "ai" ? { ai: ai ?? "veteran" } : {}),
  };
}

/** Where a battle is left: bidding, in the middle of the orders, or a round later. */
const STOPS: { name: string; stop: (s: GameState, orders: number) => boolean }[] = [
  { name: "round 2, one side has bid", stop: (s) => s.round >= 2 && s.phase === "bid" && s.bidReady[0] !== s.bidReady[1] },
  { name: "round 2, orders", stop: (s, orders) => s.round >= 2 && s.phase === "play" && orders >= 3 },
  { name: "round 3, orders", stop: (s, orders) => s.round >= 3 && s.phase === "play" && orders >= 1 },
];

/**
 * A battle on `scenarioId` played until `stop`, from the first seed (from `seed` on) where it gets there
 * before the battle is over.
 */
function reach(scenarioId: string, control: ControlRule | undefined, stop: (s: GameState, orders: number) => boolean, seed: number) {
  for (let n = seed; n < seed + 40; n++) {
    const start = newGame(scenarioId, n, control ? { control } : {});
    const { game, actions } = playUntil(start, stop);
    if (game.phase !== "over" && stop(game, Infinity)) return { start, game, actions };
  }
  return null;
}

/** Battles on the device: every battlefield and control rule, both modes, at every stage of a round. */
function deviceBattles(): Record<string, Saved> {
  const out: Record<string, Saved> = {};
  const rules = controlRules();
  SCENARIOS.forEach((sc, i) => {
    const control = rules[i % rules.length];
    const mode = i % 2 ? "hotseat" : "ai";
    const { name, stop } = STOPS[i % STOPS.length];
    const b = reach(sc.id, control, stop, 1000 + 100 * i);
    if (b) out[`${sc.id}, ${control ?? "one rule"}, ${mode}, ${name}`] = saved(mode, b.start, b.actions, b.game, LEVELS[i % LEVELS.length]);
  });

  // The Stalingrad rule: a routed unit waits to be driven back, and nothing else can be played.
  if (rules.includes("stalingrad")) {
    const b = reach("walledtown", "stalingrad", (s) => !!s.retreat?.length, 1);
    if (b) out["walledtown, stalingrad, ai, a routed unit to drive back"] = saved("ai", b.start, b.actions, b.game, "commander");
  }

  // The control rule changed in the middle of the battle (Settings): the rules list says from which action on.
  if (rules.length > 1 && typeof withControlRule === "function") {
    const start = newGame("crossroads", 77, { control: rules[0] });
    const first = playUntil(start, (s) => s.round >= 2);
    const changed = withControlRule(first.game, rules[1]!);
    const then = playUntil(changed, (s, orders) => s.round >= 2 && s.phase === "play" && orders >= 2);
    out[`crossroads, ${rules[0]} then ${rules[1]}, ai, round 2, orders`] = {
      ...saved("ai", start, [...first.actions, ...then.actions], then.game, "recruit"),
      rules: [{ at: first.actions.length, control: rules[1]! }],
    };
  }

  // A battle begun under older rules that went over to those of this version (loadSaved): the rules list says from where.
  if (typeof rulesSince === "function") {
    const start = newGame("crossroads", 78, { turnDiscard: false, joinOnPlay: false });
    const first = playUntil(start, (s) => s.round >= 2);
    const rules = rulesSince(first.game, first.actions.length)!;
    const then = playUntil(withRules(first.game, rules), (s, orders) => s.round >= 3 && s.phase === "play" && orders >= 2);
    out["crossroads, went over to newer rules, ai, round 3, orders"] = { ...saved("ai", start, [...first.actions, ...then.actions], then.game, "recruit"), rules: [rules] };
  }

  // A battle that is over: the start screen no longer offers it, but loads it.
  {
    const start = newGame("minastirith", 5, {});
    const { game, actions } = playUntil(start, () => false, 2000);
    out["minastirith, ai, over"] = saved("ai", start, actions, game, "veteran");
  }

  // The tutorial, just begun.
  if (typeof newTutorialGame === "function") {
    const start = newTutorialGame();
    out["the tutorial, just begun"] = { ...saved("ai", start, [], start, "classic"), tutorial: { step: 0, mark: 0, v: TUTORIAL_VERSION } };
  }
  return out;
}

/** Plays on with the simple computer through the server, as two players would. */
function playMatch(m: Match, stop: (s: GameState, orders: number) => boolean, now: number): number {
  let orders = 0;
  for (let n = 0; m.state.phase !== "over" && n < 2000 && !stop(m.state, orders); n++) {
    const side = sideToMove(m.state);
    const action = aiAction(m.state, side);
    if (!action) break;
    const round = m.state.round;
    act(m, side, action, (now += STEP));
    orders = m.state.round !== round ? 0 : action.t === "play" ? orders + 1 : orders;
  }
  return now;
}

const PUSH = (n: number) => ({ endpoint: `https://push.example.com/send/${n}`, keys: { p256dh: `key-${n}`, auth: `auth-${n}` } });

/** Matches on the server: waiting for the guest, under way by every control rule, and over. */
function serverMatches(): Record<string, Match> {
  const out: Record<string, Match> = {};
  const rules = controlRules();
  const create = (id: string, scenarioId: string, seed: number, control: ControlRule | undefined, clock: "realtime" | "async" = "async") =>
    createMatch({ id, scenarioId, clock, hostSide: (seed % 2) as Side, hostToken: `host-${id}`, hostName: "Host", invite: `invite-${id}`, seed, now: T0, ...(control ? { control } : {}) });

  out["waiting for the guest"] = create("waiting", "walledtown", 11, rules[0]);

  rules.forEach((control, i) => {
    const scenarioId = ["walledtown", "helmsdeep", "amonsul"][i % 3];
    const m = create(`playing-${i}`, scenarioId, 21 + i, control, i % 2 ? "realtime" : "async");
    joinMatch(m, m.invite!, `guest-${i}`, T0 + STEP, "Guest");
    if (typeof addPush === "function") addPush(m, 0, PUSH(i));
    const now = playMatch(m, STOPS[(i + 1) % STOPS.length].stop, T0 + STEP);
    if (typeof say === "function") say(m, 1, "Good luck!", now);
    out[`${scenarioId}, ${control ?? "one rule"}, ${STOPS[(i + 1) % STOPS.length].name}`] = m;
  });

  // Begun under older rules, and gone over to those of this version (upgradeMatch).
  if (typeof rulesSince === "function") {
    const m = create("newer-rules", "walledtown", 51, rules[0]);
    delete m.state.turnDiscard;
    delete m.state.joinOnPlay;
    joinMatch(m, m.invite!, "guest-newer-rules", T0 + STEP, "Guest");
    const now = playMatch(m, (s) => s.round >= 2, T0 + STEP);
    playMatch(upgradeMatch(m), (s, orders) => s.round >= 3 && s.phase === "play" && orders >= 2, now);
    out["walledtown, went over to newer rules, round 3, orders"] = m;
  }

  {
    const m = create("over", "minastirith", 31, rules[0]);
    joinMatch(m, m.invite!, "guest-over", T0 + STEP, "Guest");
    playMatch(m, () => false, T0 + STEP);
    out["minastirith, over"] = m;
  }
  if (typeof resign === "function") {
    const m = create("resigned", "moria", 41, rules[rules.length - 1]);
    joinMatch(m, m.invite!, "guest-resigned", T0 + STEP, "Guest");
    const now = playMatch(m, (s) => s.round >= 2, T0 + STEP);
    resign(m, 0, now + STEP);
    out["moria, resigned in round 2"] = m;
  }
  return out;
}

/** Every battle this version saves, as it stores them (JSON). */
export function playBattles(from: string): SavedBattles {
  return { from, battles: clone(deviceBattles()), matches: clone(serverMatches()) };
}
