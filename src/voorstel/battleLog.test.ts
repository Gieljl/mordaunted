import { expect, test } from "vitest";
import { applyAction, newGame } from "../game/engine/engine";
import { aiAction } from "../game/engine/ai";
import { SCENARIOS, Side } from "../game/engine/data";
import { battleLog } from "./battleLog";

test("every order in the log becomes a row with its unit, and every attack its dice", async () => {
  const seen = new Set<string>();
  for (const sc of SCENARIOS) {
    let s = newGame(sc.id, 7);
    for (let n = 0; n < 400 && s.phase !== "over"; n++) {
      const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
      s = applyAction(s, aiAction(s, side)!);
    }
    const rows = battleLog(s.log).flatMap((r) => r.rows);
    expect(rows.filter((r) => r.roll).length).toBe(s.log.filter((e) => e.text.includes("needing")).length);
    for (const r of rows) {
      if (r.roll) expect(r.roll.result).toBeTruthy();
      seen.add(`${r.who ? "" : "WHOLE "}${r.side} | ${r.what.map((b) => b.text).join("")} | ${r.notes.map((x) => x.map((b) => b.text).join("")).join(" / ")} | ${r.roll?.result ?? ""}`.replace(/\d+/g, "#"));
    }
  }
  if (process.env.SHOW) (await import("node:fs")).writeFileSync(process.env.SHOW, [...seen].sort().join("\n"));
  expect([...seen].filter((x) => /^WHOLE [01]/.test(x) && !/routed/.test(x))).toEqual([]);
});
