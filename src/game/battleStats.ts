// Statistics for the /stats page: the app tells the server when an offline
// battle (against the computer, pass and play, the tutorial) begins and when
// it is over. Online battles the server records by itself.
//
// A report holds no player data and nothing that tells devices apart: the
// battlefield, the mode, the computer's level, the round, the playing time and
// who won. Its id comes from the battle itself (its seed and start time), so
// nothing new is stored on the device, and a report sent twice counts once.

import type { GameState } from "./engine/engine";
import { SERVER } from "./online";
import { playingTime } from "./playTime";

/** What the game keeps of an offline battle (the parts a report needs). */
export interface ReportedBattle {
  mode: "ai" | "hotseat" | "online";
  start: Pick<GameState, "seed">;
  game: Pick<GameState, "scenarioId" | "round" | "phase" | "winner">;
  tutorial?: unknown;
  startedAt?: number;
  times?: number[];
  ai?: string;
  /** Against the computer: the player's side (missing: the first). */
  me?: 0 | 1;
}

/** The battle's id for the statistics, or null for a battle saved before start times were kept. */
export function battleId(b: Pick<ReportedBattle, "start" | "startedAt">): string | null {
  if (!b.startedAt) return null;
  return `${(b.start.seed >>> 0).toString(36)}-${b.startedAt.toString(36)}`;
}

/** The body of POST /stats/game, or null when the battle is not reported (online, or too old to have an id). */
export function battleReport(b: ReportedBattle, now: number) {
  const id = battleId(b);
  if (!id || b.mode === "online") return null;
  const ended = b.game.phase === "over";
  return {
    id,
    mode: b.tutorial ? "tutorial" : b.mode,
    scenario: b.game.scenarioId,
    level: b.mode === "ai" ? (b.ai ?? null) : null,
    ageMs: Math.max(0, now - b.startedAt!),
    rounds: b.game.round,
    ended,
    ...(ended ? { winner: b.game.winner, playMs: playingTime(b) } : {}),
    // Against the computer: which side the player led.
    ...(b.mode === "ai" ? { playerSide: b.me ?? 0 } : {}),
  };
}

/** What the app last saw of the battle on this device: which one, and whether it was over. */
export type Seen = { id: string | null; over: boolean } | null;

/**
 * Is a report due, now that the battle on this device is `b` (it was `before`)? When a battle begins (a new one
 * without actions yet), and when it ends while on screen. A finished battle opened again is not reported again.
 */
export function reportDue(before: Seen, b: Pick<ReportedBattle, "start" | "startedAt" | "game"> & { actions: unknown[] }): { due: boolean; seen: Seen } {
  const id = battleId(b);
  const over = b.game.phase === "over";
  const fresh = before?.id !== id && b.actions.length === 0;
  const ended = over && before?.id === id && !before.over;
  return { due: fresh || ended, seen: { id, over } };
}

/** Send the report; a failure is ignored (statistics never get in the way of play). */
export function reportBattle(b: ReportedBattle): void {
  const body = battleReport(b, Date.now());
  if (!SERVER || !body) return;
  try {
    void fetch(`${SERVER}/stats/game`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* no fetch (tests) */
  }
}
