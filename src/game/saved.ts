// The battle saved on this device: what is kept of it, reading it back, an order more and an order less.

import { Side } from "./engine/data";
import { Action, GameState, RuleChange, applyAction, canTakeBack, rulesSince, takeBack, upgradeState, withRules } from "./engine/engine";
import { reportError } from "./errorReport";
import { TUTORIAL_VERSION, TutorialProgress } from "./tutorial";

export type Mode = "ai" | "hotseat" | "online";

export const STORAGE_KEY = "mordaunted:v1";

/** A battle on this device, as kept in localStorage (STORAGE_KEY). The next version opens it again: see CLAUDE.md. */
export interface Saved {
  mode: Mode;
  /** Position before the first action; with `actions` it rebuilds any earlier position. */
  start: GameState;
  actions: Action[];
  game: GameState;
  tutorial?: TutorialProgress;
  /** When the battle began and when each action was given (ms): the playing time, kept on this device only. */
  startedAt?: number;
  times?: number[];
  /** The computer opponent that played. */
  ai?: string;
  /** Against the computer: the side the player leads (missing: the Alliance, as in every battle from before there was a choice). */
  me?: Side;
  /** How many of the latest orders can still be taken back (see canTakeBack). */
  undo?: number;
  /** Changes of the rules during the battle: another control rule, or a rule that is newer than the battle. */
  rules?: RuleChange[];
}

export const commit = (prev: Saved, action: Action): Saved => {
  const game = applyAction(prev.game, action);
  return {
    ...prev,
    game,
    undo: canTakeBack(prev.game, game) ? (prev.undo ?? 0) + 1 : 0,
    actions: [...prev.actions, action],
    // Times are kept only while they match the actions one to one (not for battles saved before they were kept).
    times: prev.times && prev.times.length === prev.actions.length ? [...prev.times, Date.now()] : prev.times,
  };
};

/** The battle without its last order (the same battle when that cannot be). */
export function withoutLast(prev: Saved): Saved {
  const game = takeBack(prev.start, prev.actions, prev.game, prev.rules);
  if (!game) return { ...prev, undo: 0 };
  const actions = prev.actions.slice(0, -1);
  return {
    ...prev,
    game,
    actions,
    undo: Math.max(0, (prev.undo ?? 0) - 1),
    times: prev.times?.slice(0, actions.length),
    rules: prev.rules?.map((r) => ({ ...r, at: Math.min(r.at, actions.length) })),
  };
}

export function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    if (!saved.start || !Array.isArray(saved.actions) || !Array.isArray(saved.game?.events) || !Array.isArray(saved.game?.paths)) return null;
    // A tutorial begun under another script: its steps no longer fit the battle, which goes on as a plain one.
    if (saved.tutorial && saved.tutorial.v !== TUTORIAL_VERSION) delete saved.tutorial;
    // A battle begun under an older version: bring it up to this one (units added since, new counts).
    saved.game = upgradeState(saved.game);
    saved.start = upgradeState(saved.start);
    // It goes on under the rules of this version, but for the tutorial: its steps tell what happens under its own.
    const rules = saved.tutorial ? null : rulesSince(saved.game, saved.actions.length);
    if (rules) {
      saved.game = withRules(saved.game, rules);
      saved.rules = [...(saved.rules ?? []), rules];
    }
    return saved;
  } catch (e) {
    // The player finds the camp without a battle to continue: we want to know.
    reportError(e, "page");
    return null;
  }
}
