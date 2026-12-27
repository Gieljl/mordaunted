// @vitest-environment node
import { createRequire } from "node:module";
import { DROP_ERRORS_SQL, ERRORS_SCHEMA_SQL, ERRORS_SQL, ERROR_SQL, ErrorRecord, browserOf, errorValues, reportedError, serverError } from "./errors";

const T0 = Date.parse("2026-12-27T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const report = (o: object = {}, now = T0) => reportedError({ place: "screen", message: "No unit riflesC in this battle", ...o }, null, now);

describe("errors at players", () => {
  it("say what went wrong, in which kind of battle and browser", () => {
    const battle = { mode: "ai", scenario: "osgiliath", round: 3, phase: "play" };
    expect(reportedError({ place: "page", message: "x is undefined", stack: "at a (b.js:1:2)", battle, version: "0123abc" }, `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, T0)).toEqual({
      id: "page: x is undefined",
      place: "page",
      message: "x is undefined",
      stack: "at a (b.js:1:2)",
      battle: "ai, osgiliath, round 3, play",
      browser: "Safari 26, iPhone",
      version: "0123abc",
      first: T0,
      last: T0,
      count: 1,
    });
  });

  it("hold no invite and no token, and are cut to size", () => {
    const r = report({ message: `Not at https://x.nl/play/?game=abc&join=secret, ${"a".repeat(5000)}`, stack: "global code@https://x.nl/play/?join=secret:10:5\nb@https://x.nl/c.js#secret:1:2" });
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(r.stack).toBe("global code@https://x.nl/play/:10:5\nb@https://x.nl/c.js:1:2");
    expect(r.message.length).toBeLessThanOrEqual(300);
  });

  it("are refused, or lose a field, when it is not what the app sends", () => {
    for (const bad of [null, "text", {}, { place: "server", message: "x" }, { place: "page", message: " " }]) expect(() => reportedError(bad, null, T0)).toThrow();
    expect(report({ battle: { mode: "ai", scenario: "<b>" }, version: "<b>", stack: 5 })).toMatchObject({ battle: null, version: null, stack: null });
  });

  it("know the usual browsers", () => {
    const chrome = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
    expect(browserOf(chrome)).toBe("Chrome 143, Android");
    expect(browserOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0")).toBe("Edge 143, Windows");
    expect(browserOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15")).toBe("Safari 26, Mac");
    // From the Home Screen.
    expect(browserOf(`${IPHONE} Mobile/15E148`)).toBe("Safari 18, iPhone");
    expect(browserOf(null)).toBeNull();
  });

  it("of the server are noted too", () => {
    expect(serverError(new Error("No such hex"), T0)).toMatchObject({ id: "server: No such hex", place: "server", message: "No such hex" });
    expect(serverError("text", T0)).toMatchObject({ message: "text", stack: null });
  });
});

describe("the table of errors", () => {
  // node:sqlite (Node 22.13+) runs the same SQL as the Durable Object's SQLite.
  let DatabaseSync: (new (path: string) => { exec(sql: string): void; prepare(sql: string): { run(...v: unknown[]): void; all(): unknown[] } }) | null = null;
  try {
    ({ DatabaseSync } = createRequire(import.meta.url)("node:sqlite"));
  } catch {
    /* older Node: skipped */
  }
  const table = () => {
    const db = new DatabaseSync!(":memory:");
    db.exec(ERRORS_SCHEMA_SQL);
    return {
      put(r: ErrorRecord) {
        db.prepare(ERROR_SQL).run(...errorValues(r));
        db.prepare(DROP_ERRORS_SQL).run(r.last);
      },
      all: () => db.prepare(ERRORS_SQL).all() as ErrorRecord[],
    };
  };

  it.skipIf(!DatabaseSync)("counts the same error once more, whatever the numbers in it", () => {
    const errors = table();
    errors.put(report({ message: "No hex 12", version: "aaaaaaa" }));
    errors.put(report({ message: "No hex 7", version: "bbbbbbb" }, T0 + DAY));
    errors.put(report({ message: "Another" }, T0 + 2 * DAY));
    expect(errors.all()).toMatchObject([
      { message: "Another", count: 1 },
      { message: "No hex 7", version: "bbbbbbb", first: T0, last: T0 + DAY, count: 2 },
    ]);
  });

  it.skipIf(!DatabaseSync)("lets go of what stays away for a month, and of the oldest over a hundred", () => {
    const errors = table();
    errors.put(report({ message: "Long ago" }));
    errors.put(report({ message: "Today" }, T0 + 31 * DAY));
    expect(errors.all().map((e) => e.message)).toEqual(["Today"]);
    for (let i = 0; i < 120; i++) errors.put(report({ message: `Error ${"x".repeat(i)}` }, T0 + 31 * DAY + i));
    expect(errors.all()).toHaveLength(100);
    expect(errors.all()[0].message).toBe(`Error ${"x".repeat(119)}`);
  });
});
