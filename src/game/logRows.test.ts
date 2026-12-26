import { expect, test } from "vitest";
import { applyAction, newGame } from "./engine/engine";
import { aiAction } from "./engine/ai";
import { SCENARIOS, Side } from "./engine/data";
import { battleLog } from "./logRows";

test("every order in the log becomes a row with its unit, and every attack its dice", () => {
  const seen = new Set<string>();
  for (const sc of SCENARIOS) {
    let s = newGame(sc.id, 7);
    for (let n = 0; n < 400 && s.phase !== "over"; n++) {
      const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
      s = applyAction(s, aiAction(s, side)!);
    }
    const rows = battleLog(s.log).flatMap((r) => r.rows);
    expect(rows.filter((r) => r.roll).length).toBe(s.log.filter((e) => e.text.includes("needing")).length);
    expect(rows.filter((r) => r.vp).length).toBe(s.log.filter((e) => e.text.includes("Raise Banner")).length);
    for (const r of rows) {
      if (r.roll) expect(r.roll.result).toBeTruthy();
      seen.add(`${r.who ? "" : "WHOLE "}${r.side} | ${r.what.map((b) => b.text).join("")} | ${r.notes.map((x) => x.map((b) => b.text).join("")).join(" / ")} | ${r.roll?.result ?? ""}`.replace(/\d+/g, "#"));
    }
  }
  expect([...seen].filter((x) => /^WHOLE [01]/.test(x) && !/routed/.test(x))).toEqual([]);
});
