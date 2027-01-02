// What a test version says is new in it (notes.ts), as far as that is told without a screen; build.test.ts opens it.
import { ago, fresh, parts, read } from "./notes";

const change = (id: string) => ({ id, at: "2027-01-02T11:00:00+00:00", title: `Change ${id}`, text: "" });

describe("what is new in a test version", () => {
  it("reads what the build was given, and nothing else", () => {
    expect(read(undefined)).toBeNull();
    expect(read("not notes")).toBeNull();
    expect(read('{"commit":"abc1234"}')).toBeNull();
    expect(read(JSON.stringify({ commit: "abc1234", changes: [change("a"), { id: "b" }] }))).toEqual({ commit: "abc1234", changes: [change("a")] });
  });

  it("is what this device has not shown before", () => {
    const changes = [change("c"), change("b"), change("a")];
    expect(fresh(changes, [])).toEqual(changes);
    expect(fresh(changes, ["a", "b", "from another branch"]).map((c) => c.id)).toEqual(["c"]);
    expect(fresh(changes, ["a", "b", "c"])).toEqual([]);
  });

  it("makes paragraphs and lists of a commit message, whose lines are cut off", () => {
    const text = "The reserves of both sides lie on the table beside the board, as in the board\ngame. The owner chose this.\n\n- Each card of a reserve has a stack of its own, as thick as it has cards up\n  to four.\n- They are part of the table.\n\nNo change to the engine.\n* One more point";
    expect(parts(text)).toEqual([
      { text: "The reserves of both sides lie on the table beside the board, as in the board game. The owner chose this." },
      { list: ["Each card of a reserve has a stack of its own, as thick as it has cards up to four.", "They are part of the table."] },
      { text: "No change to the engine." },
      { list: ["One more point"] },
    ]);
    expect(parts("")).toEqual([]);
  });

  it("says how long ago a change was made, up to a day", () => {
    const now = Date.parse("2027-01-02T12:00:00Z");
    const before = (minutes: number) => ago(now - minutes * 60_000, now);
    expect([before(0), before(1), before(12), before(59), before(60), before(150), before(23 * 60)]).toEqual(["just now", "1 minute ago", "12 minutes ago", "59 minutes ago", "1 hour ago", "3 hours ago", "23 hours ago"]);
    expect([before(24 * 60), before(-5)]).toEqual(["", ""]);
  });
});
