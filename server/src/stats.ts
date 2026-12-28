// Statistics: one row per battle, online or offline, and the summary the
// /stats page shows. Pure functions over plain JSON, like match.ts, so they
// can be tested with vitest; the Stats Durable Object in worker.ts stores the
// rows in SQLite and calls these.
//
// A row holds no player data: no names, chat, tokens or addresses; only the
// country a battle was played from, as Cloudflare places the connection. Online
// battles are recorded by the server itself; offline battles (against the
// computer, pass and play, the tutorial) are reported by the app with
// POST /stats/game, which anyone can call, so its input is checked and capped.

import { SCENARIOS, Side } from "../../src/game/engine/data";
import type { ErrorRecord } from "./errors";
import { MatchError, type Clock, type Match } from "./match";

export type StatsMode = "online" | "ai" | "hotseat" | "tutorial";
export type EndedBy = "victory" | "resign" | "timeout";

/** One battle. A type, not an interface, so it fits SQLite's row type. */
export type GameRecord = {
  /** The match id online; "o-" and the app's battle id offline. */
  id: string;
  mode: StatsMode;
  clock: Clock | null;
  /** The computer opponent's level (against the computer and in the tutorial). */
  level: string | null;
  scenario: string;
  /** Online: when the invite was made. Offline: when the battle began. */
  createdAt: number;
  /** Online: when the invite was accepted. Offline: when the battle began. */
  startedAt: number | null;
  endedAt: number | null;
  rounds: number | null;
  /** Offline: playing time (gaps of over 5 minutes count as 5). Online: from the start to the end. */
  playMs: number | null;
  winner: Side | null;
  /** Against the computer: the side the player had. */
  playerSide: Side | null;
  endedBy: EndedBy | null;
  /** Country code (ISO 3166, or "T1" for Tor) the battle was played from: offline the device, online the host. */
  country: string | null;
  /** Online: the guest's country. */
  guestCountry: string | null;
};

export const COLUMNS = [
  "id",
  "mode",
  "clock",
  "level",
  "scenario",
  "createdAt",
  "startedAt",
  "endedAt",
  "rounds",
  "playMs",
  "winner",
  "playerSide",
  "endedBy",
  "country",
  "guestCountry",
] as const satisfies ReadonlyArray<keyof GameRecord>;

/**
 * A country code as Cloudflare gives it (request.cf.country): two capital letters, or "T1" for Tor. "XX" (not
 * known) and anything else is no country.
 */
export function cleanCountry(v: unknown): string | null {
  return typeof v === "string" && /^([A-Z]{2}|T1)$/.test(v) && v !== "XX" ? v : null;
}

/**
 * The row of an online match, as it stands. The countries are those of the request that made the change (the
 * host's when the match is created, the guest's when they join), not kept in the match itself.
 */
export function recordOfMatch(m: Match, countries: { country?: unknown; guestCountry?: unknown } = {}): GameRecord {
  const endedAt = m.result?.at ?? null;
  return {
    id: m.id,
    mode: "online",
    clock: m.clock,
    level: null,
    scenario: m.scenarioId,
    createdAt: m.createdAt,
    startedAt: m.startedAt,
    endedAt,
    rounds: m.startedAt ? m.state.round : null,
    playMs: m.startedAt && endedAt ? Math.max(0, endedAt - m.startedAt) : null,
    winner: m.result?.winner ?? null,
    playerSide: null,
    endedBy: m.result?.by ?? null,
    country: cleanCountry(countries.country),
    guestCountry: cleanCountry(countries.guestCountry),
  };
}

const DAY = 24 * 60 * 60 * 1000;
/** An offline battle may have begun this long ago (a battle can be left and picked up again later). */
export const MAX_AGE = 365 * DAY;

const side = (v: unknown): Side | null => (v === 0 || v === 1 ? v : null);
const whole = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/**
 * The row for an offline battle the app reports: at the start, and once more
 * when the battle is over. Throws a MatchError for input that is not one.
 * Times come from the server's clock: the app says how long ago the battle
 * began (`ageMs`), so a phone with a wrong clock cannot put it on another day.
 * The country is the server's (request.cf.country), never the app's.
 */
export function offlineRecord(input: unknown, now: number, country: unknown = null): GameRecord {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (typeof o.id !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(o.id)) throw new MatchError("Not a valid battle id.");
  if (o.mode !== "ai" && o.mode !== "hotseat" && o.mode !== "tutorial") throw new MatchError("Not a valid mode.");
  if (typeof o.scenario !== "string" || !SCENARIOS.some((s) => s.id === o.scenario)) throw new MatchError("Unknown battlefield.");
  const age = whole(o.ageMs, 0, MAX_AGE) ?? 0;
  const ended = o.ended === true;
  const level = o.mode !== "hotseat" && typeof o.level === "string" && /^[a-z]{1,16}$/.test(o.level) ? o.level : null;
  const playMs = ended ? whole(o.playMs, 0, Math.min(age, 7 * DAY)) : null;
  return {
    id: `o-${o.id}`,
    mode: o.mode,
    clock: null,
    level,
    scenario: o.scenario,
    createdAt: now - age,
    startedAt: now - age,
    endedAt: ended ? now : null,
    rounds: whole(o.rounds, 1, 500),
    playMs,
    winner: ended ? side(o.winner) : null,
    playerSide: o.mode === "ai" ? side(o.playerSide) : null,
    endedBy: ended ? "victory" : null,
    country: cleanCountry(country),
    guestCountry: null,
  };
}

/**
 * Insert a row, or fill in the one with the same id: a value already there is
 * kept where the new row has none, so the report from the start of a battle
 * never wipes out its end.
 */
export const UPSERT_SQL =
  `INSERT INTO games (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")}) ` +
  `ON CONFLICT(id) DO UPDATE SET ${COLUMNS.filter((c) => c !== "id")
    .map((c) => `${c} = COALESCE(excluded.${c}, ${c})`)
    .join(", ")}`;

export const SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  clock TEXT,
  level TEXT,
  scenario TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  startedAt INTEGER,
  endedAt INTEGER,
  rounds INTEGER,
  playMs INTEGER,
  winner INTEGER,
  playerSide INTEGER,
  endedBy TEXT,
  country TEXT,
  guestCountry TEXT
)`;

/** Columns added after the first version of the table, for a table made before them. */
const ADDED: Array<[column: string, type: string]> = [
  ["country", "TEXT"],
  ["guestCountry", "TEXT"],
];

/** The statements that bring a table with these columns up to date (none for a new table). */
export const upgradeSql = (columns: string[]) => ADDED.filter(([c]) => !columns.includes(c)).map(([c, type]) => `ALTER TABLE games ADD COLUMN ${c} ${type}`);

export const valuesOf = (r: GameRecord) => COLUMNS.map((c) => r[c]);

// ------------------------------------------------------------------ summary

export type ModeKey = "online-realtime" | "online-async" | "ai" | "hotseat" | "tutorial";

export interface Lengths {
  /** Battles begun (online: invites that were accepted). */
  games: number;
  /** Battles that came to an end. */
  finished: number;
  /** Of the finished battles. */
  avgRounds: number | null;
  avgMs: number | null;
  medianMs: number | null;
}

export interface StatsDay {
  /** YYYY-MM-DD. */
  day: string;
  online: number;
  offline: number;
  /** Battles with a player there, per country code, counted as `countries` below (missing from a server before it). */
  countries?: Record<string, number>;
  /** Battles of that day with no known country. */
  unknownCountry?: number;
}

export interface StatsSummary {
  generatedAt: number;
  /** When the first battle was recorded. */
  since: number | null;
  totals: { games: number; finished: number; online: number; offline: number; last7Days: number; last30Days: number };
  modes: Array<{ mode: ModeKey } & Lengths>;
  online: { invites: number; accepted: number; endedBy: Record<EndedBy, number> };
  /** Against the computer, per level: how often the player won. */
  levels: Array<{ level: string; games: number; finished: number; playerWins: number }>;
  battlefields: Array<{ scenario: string; games: number; finished: number; wins: [number, number]; avgRounds: number | null }>;
  /** Battles begun per day (UTC), the last DAYS days, oldest first. */
  daily: StatsDay[];
  /**
   * Where battles were played from, most first: per country, the battles with a player there (an online battle
   * between two countries counts for both).
   */
  countries: Array<{ country: string; online: number; offline: number }>;
  /** Battles with no known country (from before countries were recorded, or not known to Cloudflare). */
  unknownCountry: number;
  /** Online battles whose two players were in different countries, of those where both are known. */
  international: { battles: number; known: number };
  /** Errors at players and on the server, the latest first (missing from a server before them). */
  errors?: ErrorRecord[];
}

export const DAYS = 30;
const MODE_ORDER: ModeKey[] = ["online-realtime", "online-async", "ai", "hotseat", "tutorial"];
const LEVEL_ORDER = ["recruit", "veteran", "commander"];

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
/** The countries a battle was played from: one, or online also two; none when not known. */
const countriesOf = (r: GameRecord) => [...new Set([r.country, r.mode === "online" ? r.guestCountry : null].filter((c): c is string => !!c))];
const nums = (xs: Array<number | null>) => xs.filter((x): x is number => typeof x === "number");

const modeOf = (r: GameRecord): ModeKey => (r.mode === "online" ? (r.clock === "async" ? "online-async" : "online-realtime") : r.mode);
/** When a battle began: an online invite counts from when it was accepted. */
const begunAt = (r: GameRecord) => (r.mode === "online" ? r.startedAt : r.startedAt ?? r.createdAt);
export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

function lengths(rows: GameRecord[]): Lengths {
  const done = rows.filter((r) => r.endedAt !== null);
  const times = nums(done.map((r) => r.playMs));
  return {
    games: rows.length,
    finished: done.length,
    avgRounds: avg(nums(done.map((r) => r.rounds))),
    avgMs: avg(times),
    medianMs: median(times),
  };
}

/** What the /stats page shows, from all rows. */
export function summarize(all: GameRecord[], now: number): StatsSummary {
  // A battle counts once it has begun: an online invite nobody accepted is only an invite.
  const games = all.filter((r) => begunAt(r) !== null);
  const online = all.filter((r) => r.mode === "online");
  const since = all.length ? Math.min(...all.map((r) => r.createdAt)) : null;
  const within = (days: number) => games.filter((r) => begunAt(r)! > now - days * DAY).length;

  const modes = MODE_ORDER.map((mode) => ({ mode, ...lengths(games.filter((r) => modeOf(r) === mode)) })).filter((m) => m.games > 0);

  const endedBy: Record<EndedBy, number> = { victory: 0, resign: 0, timeout: 0 };
  for (const r of online) if (r.endedBy) endedBy[r.endedBy] += 1;

  const vsAi = games.filter((r) => r.mode === "ai");
  const levelNames = [...new Set(vsAi.map((r) => r.level ?? "unknown"))].sort(
    (a, b) => (LEVEL_ORDER.indexOf(a) + 1 || 99) - (LEVEL_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const levels = levelNames.map((level) => {
    const rows = vsAi.filter((r) => (r.level ?? "unknown") === level);
    const done = rows.filter((r) => r.endedAt !== null);
    return { level, games: rows.length, finished: done.length, playerWins: done.filter((r) => r.winner !== null && r.winner === (r.playerSide ?? 0)).length };
  });

  // The tutorial is scripted: it says nothing about how a battlefield plays.
  const real = games.filter((r) => r.mode !== "tutorial");
  const order = SCENARIOS.map((s) => s.id);
  const battlefields = [...new Set(real.map((r) => r.scenario))]
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map((scenario) => {
      const rows = real.filter((r) => r.scenario === scenario);
      const done = rows.filter((r) => r.endedAt !== null);
      const wins: [number, number] = [0, 0];
      for (const r of done) if (r.winner !== null) wins[r.winner] += 1;
      return { scenario, games: rows.length, finished: done.length, wins, avgRounds: avg(nums(done.map((r) => r.rounds))) };
    });

  const today = Date.parse(dayOf(now));
  const daily = Array.from({ length: DAYS }, (_, i) => ({ day: dayOf(today - (DAYS - 1 - i) * DAY), online: 0, offline: 0, countries: {} as Record<string, number>, unknownCountry: 0 }));
  const byDay = new Map(daily.map((d) => [d.day, d]));
  for (const r of games) {
    const d = byDay.get(dayOf(begunAt(r)!));
    if (!d) continue;
    d[r.mode === "online" ? "online" : "offline"] += 1;
    const here = countriesOf(r);
    if (!here.length) d.unknownCountry += 1;
    for (const country of here) d.countries[country] = (d.countries[country] ?? 0) + 1;
  }

  const byCountry = new Map<string, { country: string; online: number; offline: number }>();
  let unknownCountry = 0;
  const international = { battles: 0, known: 0 };
  for (const r of games) {
    const online = r.mode === "online";
    const here = countriesOf(r);
    if (!here.length) unknownCountry += 1;
    for (const country of here) {
      const entry = byCountry.get(country) ?? { country, online: 0, offline: 0 };
      entry[online ? "online" : "offline"] += 1;
      byCountry.set(country, entry);
    }
    if (online && r.country && r.guestCountry) {
      international.known += 1;
      if (r.country !== r.guestCountry) international.battles += 1;
    }
  }
  const countries = [...byCountry.values()].sort((a, b) => b.online + b.offline - (a.online + a.offline) || a.country.localeCompare(b.country));

  return {
    generatedAt: now,
    since,
    totals: {
      games: games.length,
      finished: games.filter((r) => r.endedAt !== null).length,
      online: games.filter((r) => r.mode === "online").length,
      offline: games.filter((r) => r.mode !== "online").length,
      last7Days: within(7),
      last30Days: within(30),
    },
    modes,
    online: { invites: online.length, accepted: online.filter((r) => r.startedAt !== null).length, endedBy },
    levels,
    battlefields,
    daily,
    countries,
    unknownCountry,
    international,
  };
}

// ------------------------------------------------------------------ access

/**
 * The statistics token must be at least this long: a short one is treated as
 * no token at all, and the statistics stay closed.
 */
export const MIN_TOKEN = 32;

/**
 * Does the Authorization header carry the statistics token? Both are hashed
 * before they are compared, so the comparison takes the same time whatever
 * the input, and says nothing about how much of the token was right.
 */
export async function statsAuthorized(header: string | null, secret: string | undefined): Promise<boolean> {
  if (!secret || secret.trim().length < MIN_TOKEN) return false;
  const given = header?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!given) return false;
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(given), hash(secret.trim())]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Offline reports one sender (by a hash of their address) may send in an hour: two per battle, so plenty. */
export const REPORTS_PER_HOUR = 60;
