// @vitest-environment node
import { createRequire } from "node:module";
import { ACTIVE_SQL, ADD_PLAYER_SQL, ActiveRow, DROP_PLAYER_SQL, PLAYERS_SCHEMA_SQL, RUNNING_INDEX_SQL, STARTED_INDEX_SQL, activeOf, activeSince, countedOn, moveOf } from "./active";
import { GameRecord, SCHEMA_SQL, UPSERT_SQL, offlineRecord, summarize, valuesOf } from "./stats";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-12-10T12:00:00Z");

describe("players and battles of the last 7 days", () => {
  it("moves a device from its last day to today", () => {
    expect(moveOf(null, T0)).toEqual({ today: "2026-12-10", add: true, drop: null });
    expect(moveOf("2026-12-07", T0)).toEqual({ today: "2026-12-10", add: true, drop: "2026-12-07" });
    // Reported again on the same day, or by something that makes days up.
    expect(moveOf("2026-12-10", T0)).toEqual({ today: "2026-12-10", add: false, drop: null });
    expect(moveOf("2027-01-01", T0)).toEqual({ today: "2026-12-10", add: true, drop: null });
  });

  it("takes only a day from the app", () => {
    expect(countedOn({ last: "2026-12-07" })).toBe("2026-12-07");
    for (const bad of [null, 5, {}, { last: null }, { last: "" }, { last: 20261207 }, { last: "yesterday" }, { last: "2026-12-07'; --" }]) expect(countedOn(bad)).toBeNull();
  });

  // node:sqlite (Node 22.13+) runs the same SQL as the Durable Object's SQLite.
  type Database = { exec(sql: string): void; prepare(sql: string): { run(...v: unknown[]): void; all(...v: unknown[]): unknown[] } };
  let DatabaseSync: (new (path: string) => Database) | null = null;
  try {
    ({ DatabaseSync } = createRequire(import.meta.url)("node:sqlite"));
  } catch {
    /* older Node: skipped */
  }

  /** The statistics as the Durable Object keeps them. */
  function open() {
    const db = new DatabaseSync!(":memory:");
    for (const sql of [SCHEMA_SQL, PLAYERS_SCHEMA_SQL, STARTED_INDEX_SQL, RUNNING_INDEX_SQL]) db.exec(sql);
    return {
      play(last: string | null, now: number): string {
        const { today, add, drop } = moveOf(last, now);
        if (drop) db.prepare(DROP_PLAYER_SQL).run(drop);
        if (add) db.prepare(ADD_PLAYER_SQL).run(today);
        return today;
      },
      battle: (r: GameRecord) => db.prepare(UPSERT_SQL).run(...valuesOf(r)),
      battles: () => db.prepare("SELECT * FROM games").all() as GameRecord[],
      plan: () => (db.prepare(`EXPLAIN QUERY PLAN ${ACTIVE_SQL}`).all(...activeSince(T0)) as Array<{ detail: string }>).map((r) => r.detail),
      active: (now: number) => activeOf(db.prepare(ACTIVE_SQL).all(...activeSince(now))[0] as ActiveRow, now),
    };
  }

  it.skipIf(!DatabaseSync)("counts a device once, however often it plays", () => {
    const stats = open();
    expect(stats.active(T0)).toEqual({ players: null, battles: 0, running: 0 });
    // Anna plays every day, Bert on the first and the third, Carla only on the first.
    let anna: string | null = null;
    for (let d = 0; d < 7; d++) anna = stats.play(stats.play(anna, T0 + d * DAY), T0 + d * DAY);
    const bert = stats.play(null, T0);
    stats.play(bert, T0 + 2 * DAY);
    stats.play(null, T0);
    // Not before it was counted for a whole week: too low a number until then.
    expect(stats.active(T0 + 5 * DAY).players).toBeNull();
    expect(stats.active(T0 + 6 * DAY).players).toBe(3);
    // Carla's day is out of the week, then Bert's, then Anna's.
    expect(stats.active(T0 + 7 * DAY).players).toBe(2);
    expect(stats.active(T0 + 9 * DAY).players).toBe(1);
    expect(stats.active(T0 + 20 * DAY).players).toBe(0);
    // Anna comes back.
    stats.play(anna, T0 + 20 * DAY);
    expect(stats.active(T0 + 20 * DAY).players).toBe(1);
  });

  it.skipIf(!DatabaseSync)("never counts below nobody on a day", () => {
    const stats = open();
    stats.play(null, T0);
    for (let i = 0; i < 3; i++) stats.play("2026-12-10", T0 + DAY);
    expect(stats.active(T0 + 6 * DAY).players).toBe(3);
  });

  it.skipIf(!DatabaseSync)("counts the same battles as the statistics page", () => {
    const stats = open();
    const report = (id: string, daysAgo: number) => offlineRecord({ id, mode: "ai", scenario: "crossroads", ageMs: daysAgo * DAY }, T0);
    for (const [id, daysAgo] of [["battle-now", 0], ["battle-this-week", 6.9], ["battle-before", 7.1]] as const) stats.battle(report(id, daysAgo));
    stats.battle({ ...report("battle-online", 1), id: "online", mode: "online" });
    // An invite nobody took yet.
    stats.battle({ ...report("battle-invite", 1), id: "invite", mode: "online", startedAt: null });
    expect(stats.active(T0).battles).toBe(3);
    expect(summarize(stats.battles(), T0).totals.last7Days).toBe(3);
  });

  it.skipIf(!DatabaseSync)("counts the battles in progress", () => {
    const stats = open();
    const battle = (id: string, daysAgo: number, more: Partial<GameRecord> = {}) =>
      stats.battle({ ...offlineRecord({ id: `battle-${id}`, mode: "ai", scenario: "crossroads", ageMs: daysAgo * DAY }, T0), ...more });
    const online = { mode: "online", clock: "async" } as const;
    battle("online", 1, online);
    battle("online-long", 40, online);
    battle("online-over", 1, { ...online, endedAt: T0 });
    battle("online-invite", 1, { ...online, startedAt: null });
    battle("today", 0.5);
    battle("today-over", 0.5, { endedAt: T0 });
    // Left for good, as far as anyone knows.
    battle("offline-old", 2);
    expect(stats.active(T0).running).toBe(3);
    // The clock ran out: the battle is over.
    battle("online", 1, { ...online, endedAt: T0 + 1, endedBy: "timeout" });
    expect(stats.active(T0).running).toBe(2);
  });

  it.skipIf(!DatabaseSync)("reads only the battles it counts, not all there ever were", () => {
    expect(open().plan().filter((d) => /^SCAN games/.test(d))).toEqual([]);
  });
});
