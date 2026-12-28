// How busy the game is: the battles in progress, and the players and battles of
// the last 7 days, which the homepage shows to everyone. Pure functions and SQL, like stats.ts; the
// Stats Durable Object in worker.ts keeps the counts.
//
// There are no accounts, and nothing is kept that tells one player from
// another. A device that plays reports itself once a day with only the day it
// was counted on before. The server moves it from that day to today, so every
// device stands in one day, its latest, and the days of a week add up to the
// players of that week.

import { dayOf } from "./stats";

export interface Active {
  /** Devices that had a battle on screen (null: not counted for a whole week yet). */
  players: number | null;
  /** Battles begun, online and offline: the last 7 days of the statistics page. */
  battles: number;
  /**
   * Battles in progress: online every one that is not over (a clock ends those nobody plays on), offline those begun in
   * the last day and not finished. The server does not hear of an offline battle that a player leaves for good.
   */
  running: number;
}

const DAY = 24 * 60 * 60 * 1000;
export const ACTIVE_DAYS = 7;

/** Per day (UTC): the devices that played on it and not since. Day after day is kept, also at 0: the first one tells since when. */
export const PLAYERS_SCHEMA_SQL = "CREATE TABLE IF NOT EXISTS players (day TEXT PRIMARY KEY, n INTEGER NOT NULL)";
/** Every visit to the homepage counts the battles: this way it reads only those of the week. */
export const STARTED_INDEX_SQL = "CREATE INDEX IF NOT EXISTS games_started ON games (startedAt)";

/** The same for the online battles that are not over, which may have begun long before. */
export const RUNNING_INDEX_SQL = "CREATE INDEX IF NOT EXISTS games_running ON games (startedAt) WHERE mode = 'online' AND endedAt IS NULL";

export const ADD_PLAYER_SQL = "INSERT INTO players (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1";
export const DROP_PLAYER_SQL = "UPDATE players SET n = n - 1 WHERE day = ? AND n > 0";

/** The day a device says it was counted on before. The app sends it, so anything else is no day: a new player. */
export function countedOn(input: unknown): string | null {
  const last = (input as { last?: unknown } | null)?.last;
  return typeof last === "string" && /^\d{4}-\d\d-\d\d$/.test(last) ? last : null;
}

/** What to do for a device that plays now and was counted on `last` before. */
export function moveOf(last: string | null, now: number): { today: string; add: boolean; drop: string | null } {
  const today = dayOf(now);
  return { today, add: last !== today, drop: last !== null && last < today ? last : null };
}

export const ACTIVE_SQL = `SELECT
  (SELECT COUNT(*) FROM games WHERE startedAt > ?) AS battles,
  (SELECT COUNT(*) FROM games WHERE mode = 'online' AND endedAt IS NULL AND startedAt > 0)
    + (SELECT COUNT(*) FROM games WHERE mode <> 'online' AND endedAt IS NULL AND startedAt > ?) AS running,
  (SELECT COALESCE(SUM(n), 0) FROM players WHERE day >= ?) AS players,
  (SELECT MIN(day) FROM players) AS since`;
export type ActiveRow = { battles: number; running: number; players: number; since: string | null };

/** The first of the last 7 days, today included. */
const firstDay = (now: number) => dayOf(now - (ACTIVE_DAYS - 1) * DAY);
export const activeSince = (now: number): [battles: number, offline: number, players: string] => [now - ACTIVE_DAYS * DAY, now - DAY, firstDay(now)];

export const activeOf = (r: ActiveRow, now: number): Active => ({ battles: r.battles, running: r.running, players: r.since !== null && r.since <= firstDay(now) ? r.players : null });
