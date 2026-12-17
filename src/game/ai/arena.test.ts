// Runs the arena only when asked, so the normal test run stays fast:
//   ARENA="standard:classic:walledtown:40,regular:standard:walledtown:40" npx vitest run src/game/ai/arena.test.ts
// Each entry is first:second:battlefield:games. The report goes to ARENA_OUT
// (default: arena-report.md in the system's temp folder).

import { appendFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PLAYERS, REPORT_HEADER, match, orderMix, reportRow, variant } from "./arena";

// ARENA_VARIANT='{"w":{"press":25}}' adds a player "variant" with those changes.
if (process.env.ARENA_VARIANT) PLAYERS.variant = variant("variant", process.env.ARENA_VARIANT);

const spec = process.env.ARENA;
const out = process.env.ARENA_OUT ?? join(tmpdir(), "arena-report.md");

describe.skipIf(!spec)("arena", () => {
  it("plays the matches", () => {
    writeFileSync(out, `${REPORT_HEADER}\n`);
    const mixes: string[] = [];
    for (const entry of spec!.split(",")) {
      const [a, b, map = "walledtown", games = "40"] = entry.trim().split(":");
      if (!PLAYERS[a] || !PLAYERS[b]) throw new Error(`Unknown player in ${entry}: ${Object.keys(PLAYERS).join(", ")}`);
      const r = match(map, PLAYERS[a], PLAYERS[b], Number(games));
      appendFileSync(out, `${reportRow(r)}\n`);
      mixes.push(orderMix(r));
    }
    appendFileSync(out, `\nOrders:\n${mixes.join("\n")}\n`);
  }, 24 * 3600 * 1000);
});
