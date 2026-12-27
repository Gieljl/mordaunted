// Errors at players, for the /stats page: the app reports them with POST
// /stats/error, and the server adds its own. Pure functions, like stats.ts;
// the Stats Durable Object in worker.ts stores the rows.
//
// The same error at many players is one row with a count. A row says what went
// wrong and where in the game, never at whom: no name, token or address, and
// of the browser only its kind. Anyone can send a report, so each field is
// checked and cut to size, and only the KEEP latest errors are kept.

import { SCENARIOS } from "../../src/game/engine/data";
import { MatchError } from "./match";

/** screen: the game could not be drawn, and the player saw "Something went wrong". page: the game went on. */
export type ErrorPlace = "screen" | "page" | "server";

/** One error. A type, not an interface, so it fits SQLite's row type. */
export type ErrorRecord = {
  /** The place and the message, with every number as "#": the same error in another round is still the same. */
  id: string;
  place: ErrorPlace;
  message: string;
  /** Of the last time, like all that follows. */
  stack: string | null;
  battle: string | null;
  browser: string | null;
  /** The commit the site was built from. */
  version: string | null;
  first: number;
  last: number;
  count: number;
};

const COLUMNS = ["id", "place", "message", "stack", "battle", "browser", "version", "first", "last", "count"] as const satisfies ReadonlyArray<keyof ErrorRecord>;

const MAX_MESSAGE = 300;
const MAX_STACK = 3000;

/** Text of at most `max` characters, without what follows ? or # in an address: that can hold an invite or a token. */
function text(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v
    .slice(0, max * 2)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/(\b[a-z][a-z-]*:\/\/[^\s?#()]*)[?#][^\s:()]*/gi, "$1")
    .trim()
    .slice(0, max);
}

/** The kind of browser, from its User-Agent: "Safari 26, iPhone". */
export function browserOf(ua: string | null): string | null {
  if (!ua) return null;
  const device = [/iPhone/, /iPad/, /Android/, /Windows/, /Mac OS X/, /CrOS/, /Linux/].find((d) => d.test(ua))?.source.replace("Mac OS X", "Mac").replace("CrOS", "Chromebook");
  const names: Array<[string, RegExp]> = [
    ["Edge", /Edg\w*\/(\d+)/],
    ["Samsung Internet", /SamsungBrowser\/(\d+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
    ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
    ["Safari", /Version\/(\d+)[^ ]* (?:Mobile\/\w+ )?Safari/],
    // Opened from the Home Screen, or inside another app.
    ["Safari", /iPhone OS (\d+)_|CPU OS (\d+)_/],
  ];
  for (const [name, pattern] of names) {
    const m = ua.match(pattern);
    if (m) return [`${name} ${m[1] ?? m[2]}`, device].filter(Boolean).join(", ");
  }
  return device ?? null;
}

const MODES = ["ai", "hotseat", "tutorial", "online"];
const PHASES = ["bid", "play", "over"];

/** "ai, osgiliath, round 3, play", or null when no battle was on screen. */
function battleOf(input: unknown): string | null {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (!MODES.includes(b.mode as string) || !SCENARIOS.some((s) => s.id === b.scenario)) return null;
  const round = Number.isInteger(b.round) && (b.round as number) > 0 && (b.round as number) < 1000 ? `round ${b.round}` : "";
  return [b.mode, b.scenario, round, PHASES.includes(b.phase as string) ? b.phase : ""].filter(Boolean).join(", ");
}

function errorRecord(place: ErrorPlace, message: string, stack: string, now: number, rest: Partial<ErrorRecord> = {}): ErrorRecord {
  return { id: `${place}: ${message.replace(/\d+/g, "#")}`, place, message, stack: stack || null, battle: null, browser: null, version: null, ...rest, first: now, last: now, count: 1 };
}

/** The row for an error the app reports. Throws a MatchError for input that is not one. */
export function reportedError(input: unknown, userAgent: string | null, now: number): ErrorRecord {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (o.place !== "screen" && o.place !== "page") throw new MatchError("Not a valid place.");
  const message = text(o.message, MAX_MESSAGE);
  if (!message) throw new MatchError("What went wrong?");
  return errorRecord(o.place, message, text(o.stack, MAX_STACK), now, {
    battle: battleOf(o.battle),
    browser: browserOf(userAgent),
    version: typeof o.version === "string" && /^[0-9a-f]{7,40}$/.test(o.version) ? o.version : null,
  });
}

/** The row for an error of the server itself. */
export function serverError(e: unknown, now: number): ErrorRecord {
  const { message, stack } = e instanceof Error ? e : { message: String(e), stack: "" };
  return errorRecord("server", text(message, MAX_MESSAGE) || "Unknown error", text(stack, MAX_STACK), now);
}

// ------------------------------------------------------------------ storage

const KEEP = 100;
const KEEP_DAYS = 30;

export const ERRORS_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS errors (
  id TEXT PRIMARY KEY,
  place TEXT NOT NULL,
  message TEXT NOT NULL,
  stack TEXT,
  battle TEXT,
  browser TEXT,
  version TEXT,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL,
  count INTEGER NOT NULL
)`;

/** Insert an error, or count it once more. */
export const ERROR_SQL =
  `INSERT INTO errors (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")}) ` +
  `ON CONFLICT(id) DO UPDATE SET count = count + 1, ${COLUMNS.filter((c) => c !== "id" && c !== "first" && c !== "count")
    .map((c) => `${c} = excluded.${c}`)
    .join(", ")}`;

export const errorValues = (r: ErrorRecord) => COLUMNS.map((c) => r[c]);

/** An error that has not come back for KEEP_DAYS goes, and so does the oldest when there are more than KEEP. Takes the time it is now. */
export const DROP_ERRORS_SQL = `DELETE FROM errors WHERE last < ? - ${KEEP_DAYS * 24 * 60 * 60 * 1000} OR id NOT IN (SELECT id FROM errors ORDER BY last DESC LIMIT ${KEEP})`;

export const ERRORS_SQL = "SELECT * FROM errors ORDER BY last DESC";
