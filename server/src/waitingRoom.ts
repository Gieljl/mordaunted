// The board of the waiting room: battles whose host plays any opponent, until
// someone takes them. Pure functions, like match.ts; the Durable Object in
// worker.ts keeps the list.

import type { ControlRule, Side } from "../../src/game/engine/data";
import { controlRule } from "../../src/game/engine/engine";
import { Clock, INVITE_TTL, Match, ONLINE_FOR, guestSide } from "./match";

/** A battle on the board, as every visitor sees it. The invite takes the open seat, once. */
export interface OpenBattle {
  id: string;
  invite: string;
  host: string | null;
  scenarioId: string;
  clock: Clock;
  /** The side that is still free. */
  side: Side;
  control: ControlRule;
  reinforcements: boolean;
  createdAt: number;
}

/** The same, with what only the server knows. */
export interface Posting extends OpenBattle {
  /** When the host was last there (0: gone from the screen). */
  seen: number;
  /** A hash that tells hosts apart, for the limit; never sent to anyone. */
  sender: string;
}

/** One player holds at most this many places on the board, and the board shows at most BOARD_MAX battles. */
export const OPEN_PER_SENDER = 5;
export const BOARD_MAX = 100;

export const postingOf = (m: Match, sender: string, now: number): Posting => ({
  id: m.id,
  invite: m.invite!,
  host: m.names[m.hostSide],
  scenarioId: m.scenarioId,
  clock: m.clock,
  side: guestSide(m),
  control: controlRule(m.state),
  reinforcements: !!m.state.reinforcements,
  createdAt: m.createdAt,
  seen: now,
  sender,
});

export const outdated = (p: Posting, now: number) => now >= p.createdAt + INVITE_TTL;

/**
 * Is the battle up for taking? In realtime the clock starts at once, so its
 * host must be there; an async host hears of an opponent by notification.
 */
export const takeable = (p: Posting, now: number) => !outdated(p, now) && (p.clock === "async" || now - p.seen < ONLINE_FOR);

/** The board: the newest battle first. */
export function board(all: Posting[], now: number): OpenBattle[] {
  return all
    .filter((p) => takeable(p, now))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, BOARD_MAX)
    .map(({ seen: _seen, sender: _sender, ...open }) => open);
}

export const roomFor = (all: Posting[], sender: string, now: number) => all.filter((p) => p.sender === sender && takeable(p, now)).length < OPEN_PER_SENDER;
