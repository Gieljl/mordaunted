// @vitest-environment node
import { createRequire } from "node:module";
import { aiAction } from "../../src/game/engine/ai";
import type { Side } from "../../src/game/engine/data";
import { mustAct } from "../../src/game/engine/engine";
import { Match, MatchError, act, createMatch, joinMatch, resign } from "./match";
import { GameRecord, MAX_AGE, SCHEMA_SQL, UPSERT_SQL, cleanCountry, offlineRecord, recordOfMatch, statsAuthorized, summarize, upgradeSql, valuesOf } from "./stats";

const T0 = Date.parse("2026-12-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

const match = (clock: "realtime" | "async" = "realtime"): Match =>
  createMatch({ id: "abcdef", scenarioId: "crossroads", clock, hostSide: 0, hostToken: "host", invite: "inv", seed: 42, now: T0 });

const row = (r: Partial<GameRecord>): GameRecord => ({
  id: Math.random().toString(36).slice(2),
  mode: "ai",
  clock: null,
  level: "veteran",
  scenario: "crossroads",
  createdAt: T0,
  startedAt: T0,
  endedAt: null,
  rounds: null,
  playMs: null,
  winner: null,
  playerSide: null,
  endedBy: null,
  country: null,
  guestCountry: null,
  ...r,
});

describe("statistics: online matches", () => {
  it("records an invite, its start and its end", () => {
    const m = match();
    expect(recordOfMatch(m)).toMatchObject({ id: "abcdef", mode: "online", clock: "realtime", startedAt: null, endedAt: null, rounds: null });
    joinMatch(m, "inv", "guest", T0 + 1000);
    expect(recordOfMatch(m)).toMatchObject({ startedAt: T0 + 1000, rounds: 1, endedAt: null });
    resign(m, 1, T0 + 61_000);
    expect(recordOfMatch(m)).toMatchObject({ endedAt: T0 + 61_000, playMs: 60_000, winner: 0, endedBy: "resign" });
  });

  it("keeps each player's country, from the request that brought it", () => {
    const m = match();
    expect(recordOfMatch(m, { country: "NL" })).toMatchObject({ country: "NL", guestCountry: null });
    joinMatch(m, "inv", "guest", T0);
    expect(recordOfMatch(m, { guestCountry: "BE" })).toMatchObject({ country: null, guestCountry: "BE" });
    expect(recordOfMatch(m)).toMatchObject({ country: null, guestCountry: null });
  });

  it("holds no player data", () => {
    const m = match();
    joinMatch(m, "inv", "guest", T0, "Anna");
    const side: Side = mustAct(m.state, 0) ? 0 : 1;
    act(m, side, aiAction(m.state, side)!, T0 + 5);
    const text = JSON.stringify(recordOfMatch(m));
    for (const secret of ["Anna", "host", "guest", "inv"]) expect(text).not.toContain(`"${secret}"`);
  });
});

describe("statistics: countries", () => {
  it("takes Cloudflare's country codes and nothing else", () => {
    expect(cleanCountry("NL")).toBe("NL");
    expect(cleanCountry("T1")).toBe("T1");
    for (const bad of ["XX", "nl", "NLD", "", null, undefined, 31, "<b>"]) expect(cleanCountry(bad)).toBeNull();
  });
});

describe("statistics: offline reports", () => {
  const ok = { id: "a1b2c3d4e5", mode: "ai", scenario: "crossroads", level: "commander", ageMs: 60_000, rounds: 1, playerSide: 0 };

  it("keeps a start report apart from online ids and dates it by the server's clock", () => {
    const r = offlineRecord(ok, T0);
    expect(r).toMatchObject({ id: "o-a1b2c3d4e5", mode: "ai", level: "commander", createdAt: T0 - 60_000, endedAt: null, winner: null, endedBy: null });
  });

  it("takes the country from the server, never from the report", () => {
    expect(offlineRecord({ ...ok, country: "FR" }, T0)).toMatchObject({ country: null, guestCountry: null });
    expect(offlineRecord({ ...ok, country: "FR" }, T0, "DE")).toMatchObject({ country: "DE" });
  });

  it("takes the result of a finished battle", () => {
    const r = offlineRecord({ ...ok, ended: true, rounds: 6, playMs: 50_000, winner: 1 }, T0);
    expect(r).toMatchObject({ endedAt: T0, rounds: 6, playMs: 50_000, winner: 1, playerSide: 0, endedBy: "victory" });
  });

  it("refuses what is not a battle, and drops values out of range", () => {
    expect(() => offlineRecord({ ...ok, id: "x" }, T0)).toThrow(MatchError);
    expect(() => offlineRecord({ ...ok, mode: "online" }, T0)).toThrow(MatchError);
    expect(() => offlineRecord({ ...ok, scenario: "atlantis" }, T0)).toThrow(MatchError);
    expect(() => offlineRecord(null, T0)).toThrow(MatchError);
    const r = offlineRecord({ ...ok, ended: true, ageMs: MAX_AGE * 2, rounds: 9999, playMs: 10 * DAY, winner: 7, level: "<b>" }, T0);
    expect(r).toMatchObject({ createdAt: T0, rounds: null, playMs: null, winner: null, level: null });
    // Pass and play has no computer opponent and no "player's side".
    expect(offlineRecord({ ...ok, mode: "hotseat" }, T0)).toMatchObject({ level: null, playerSide: null });
  });
});

describe("statistics: storage", () => {
  // node:sqlite (Node 22.13+) runs the same SQL as the Durable Object's SQLite.
  let DatabaseSync: (new (path: string) => { exec(sql: string): void; prepare(sql: string): { run(...v: unknown[]): void; all(): unknown[] } }) | null = null;
  try {
    ({ DatabaseSync } = createRequire(import.meta.url)("node:sqlite"));
  } catch {
    /* older Node: skipped */
  }

  it.skipIf(!DatabaseSync)("fills a row in and never wipes out the end of a battle", () => {
    const db = new DatabaseSync!(":memory:");
    db.exec(SCHEMA_SQL);
    const put = (r: GameRecord) => db.prepare(UPSERT_SQL).run(...valuesOf(r));
    const start = offlineRecord({ id: "battle-123", mode: "ai", scenario: "crossroads", ageMs: 0, rounds: 1 }, T0);
    const end = offlineRecord({ id: "battle-123", mode: "ai", scenario: "crossroads", ageMs: 90_000, ended: true, rounds: 5, playMs: 80_000, winner: 0 }, T0 + 90_000);
    put(start);
    put(end);
    put(start); // reported again, late
    const rows = db.prepare("SELECT * FROM games").all() as GameRecord[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "o-battle-123", rounds: 1, endedAt: T0 + 90_000, playMs: 80_000, winner: 0, endedBy: "victory" });
  });

  it.skipIf(!DatabaseSync)("adds the country columns to a table made before them", () => {
    const db = new DatabaseSync!(":memory:");
    db.exec(
      "CREATE TABLE games (id TEXT PRIMARY KEY, mode TEXT NOT NULL, clock TEXT, level TEXT, scenario TEXT NOT NULL, createdAt INTEGER NOT NULL, startedAt INTEGER, endedAt INTEGER, rounds INTEGER, playMs INTEGER, winner INTEGER, playerSide INTEGER, endedBy TEXT)",
    );
    db.exec("INSERT INTO games (id, mode, scenario, createdAt) VALUES ('old', 'ai', 'crossroads', 1)");
    db.exec(SCHEMA_SQL);
    const columns = () => (db.prepare("PRAGMA table_info(games)").all() as Array<{ name: string }>).map((c) => c.name);
    for (const statement of upgradeSql(columns())) db.exec(statement);
    expect(columns()).toContain("guestCountry");
    expect(upgradeSql(columns())).toEqual([]);
    db.prepare(UPSERT_SQL).run(...valuesOf(row({ id: "new", country: "NL" })));
    const rows = db.prepare("SELECT id, country FROM games ORDER BY id").all();
    expect(rows).toEqual([
      { id: "new", country: "NL" },
      { id: "old", country: null },
    ]);
  });
});

describe("statistics: summary", () => {
  const rows: GameRecord[] = [
    // Online: an invite nobody accepted, a realtime battle won on time, an async battle still going.
    row({ mode: "online", clock: "realtime", level: null, startedAt: null }),
    row({ mode: "online", clock: "realtime", level: null, endedAt: T0 + 30 * 60_000, rounds: 4, playMs: 30 * 60_000, winner: 1, endedBy: "timeout" }),
    row({ mode: "online", clock: "async", level: null, scenario: "riverline", createdAt: T0 - 3 * DAY, startedAt: T0 - 3 * DAY }),
    // Against the computer: two finished (one won), one given up.
    row({ endedAt: T0, rounds: 6, playMs: 20 * 60_000, winner: 0, playerSide: 0, endedBy: "victory" }),
    row({ level: "recruit", endedAt: T0, rounds: 8, playMs: 40 * 60_000, winner: 1, playerSide: 0, endedBy: "victory" }),
    row({ level: "recruit" }),
    // The tutorial does not count for the battlefields.
    row({ mode: "tutorial", level: "classic", scenario: "walledtown", endedAt: T0, rounds: 5, winner: 0, endedBy: "victory" }),
  ];
  const s = summarize(rows, T0 + 60_000);

  it("counts battles, online and offline", () => {
    expect(s.totals).toEqual({ games: 6, finished: 4, online: 2, offline: 4, last7Days: 6, last30Days: 6 });
    expect(s.online).toEqual({ invites: 3, accepted: 2, endedBy: { victory: 0, resign: 0, timeout: 1 } });
    expect(s.since).toBe(T0 - 3 * DAY);
  });

  it("gives the length of finished battles per mode", () => {
    const ai = s.modes.find((m) => m.mode === "ai")!;
    expect(ai).toMatchObject({ games: 3, finished: 2, avgRounds: 7, avgMs: 30 * 60_000, medianMs: 30 * 60_000 });
    expect(s.modes.find((m) => m.mode === "online-async")).toMatchObject({ games: 1, finished: 0, avgRounds: null, medianMs: null });
    expect(s.modes.map((m) => m.mode)).toEqual(["online-realtime", "online-async", "ai", "tutorial"]);
  });

  it("shows how the player does against each level, easiest first", () => {
    expect(s.levels).toEqual([
      { level: "recruit", games: 2, finished: 1, playerWins: 0 },
      { level: "veteran", games: 1, finished: 1, playerWins: 1 },
    ]);
  });

  it("shows which side wins each battlefield, without the tutorial", () => {
    expect(s.battlefields.map((b) => b.scenario)).toEqual(["crossroads", "riverline"]);
    expect(s.battlefields[0]).toMatchObject({ games: 4, finished: 3, wins: [1, 2] });
  });

  it("counts battles per day for the last 30 days", () => {
    expect(s.daily).toHaveLength(30);
    expect(s.daily[29]).toMatchObject({ day: "2026-12-10", online: 1, offline: 4 });
    expect(s.daily[26]).toMatchObject({ day: "2026-12-07", online: 1, offline: 0 });
  });

  it("tells for each day where its battles were played from", () => {
    const on = (days: number, r: Partial<GameRecord>) => row({ createdAt: T0 - days * DAY, startedAt: T0 - days * DAY, ...r });
    const { daily } = summarize(
      [
        on(0, { country: "NL" }),
        on(0, { country: "NL", mode: "hotseat" }),
        on(0, {}), // no country known
        // Online: between two countries it counts for both, within one once; it belongs to the day it was accepted.
        on(3, { mode: "online", clock: "async", country: "NL", guestCountry: "BE", startedAt: T0 }),
        on(1, { mode: "online", clock: "async", country: "DE", guestCountry: "DE" }),
        on(1, { mode: "online", clock: "async", country: "US", startedAt: null }), // nobody accepted it
        on(40, { country: "FR" }), // too long ago
      ],
      T0,
    );
    expect(daily[29]).toEqual({ day: "2026-12-10", online: 1, offline: 3, countries: { NL: 3, BE: 1 }, unknownCountry: 1 });
    expect(daily[28]).toEqual({ day: "2026-12-09", online: 1, offline: 0, countries: { DE: 1 }, unknownCountry: 0 });
    expect(daily.slice(0, 28).every((d) => !Object.keys(d.countries!).length && !d.unknownCountry)).toBe(true);
  });

  it("tells where battles were played from", () => {
    const s2 = summarize(
      [
        row({ country: "NL" }),
        row({ country: "NL", mode: "hotseat" }),
        row({ country: "BE" }),
        row({}), // from before countries were recorded
        // Online: between two countries, within one, one side not known, and an invite nobody accepted.
        row({ mode: "online", clock: "async", country: "NL", guestCountry: "BE" }),
        row({ mode: "online", clock: "async", country: "DE", guestCountry: "DE" }),
        row({ mode: "online", clock: "async", country: "NL", guestCountry: null }),
        row({ mode: "online", clock: "async", country: "US", startedAt: null }),
      ],
      T0,
    );
    expect(s2.countries).toEqual([
      { country: "NL", online: 2, offline: 2 },
      { country: "BE", online: 1, offline: 1 },
      { country: "DE", online: 1, offline: 0 },
    ]);
    expect(s2.unknownCountry).toBe(1);
    expect(s2.international).toEqual({ battles: 1, known: 2 });
  });

  it("is empty without battles", () => {
    const e = summarize([], T0);
    expect(e.totals.games).toBe(0);
    expect(e.modes).toEqual([]);
    expect(e.since).toBeNull();
  });
});

describe("statistics: access", () => {
  const token = "k7GQ2mX9pL4vR8sT1wY6zA3bC5dE0fH2jN";

  it("opens only for the exact token", async () => {
    expect(await statsAuthorized(`Bearer ${token}`, token)).toBe(true);
    expect(await statsAuthorized(token, token)).toBe(true);
    expect(await statsAuthorized(`Bearer ${token.slice(0, -1)}`, token)).toBe(false);
    expect(await statsAuthorized(`Bearer ${token}x`, token)).toBe(false);
    expect(await statsAuthorized(null, token)).toBe(false);
    expect(await statsAuthorized("Bearer ", token)).toBe(false);
  });

  it("stays closed without a token, or with one that is too short", async () => {
    expect(await statsAuthorized("Bearer ", undefined)).toBe(false);
    expect(await statsAuthorized("Bearer ", "")).toBe(false);
    expect(await statsAuthorized("Bearer short", "short")).toBe(false);
  });
});
