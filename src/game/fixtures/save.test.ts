// Saves the battles of play.ts as this version plays them, only when asked:
//   SAVE_BATTLES=/tmp/saves.json npx vitest run src/game/fixtures/save.test.ts
// scripts/previous-saves.mjs runs it in a git worktree of the version before a
// change; SAVE_BATTLES_FROM names that version in what it saves.
import { writeFileSync } from "node:fs";
import { playBattles } from "./play";

const out = process.env.SAVE_BATTLES;

describe.skipIf(!out)("save battles", () => {
  it("plays the battles of this version and saves them", () => {
    writeFileSync(out!, `${JSON.stringify(playBattles(process.env.SAVE_BATTLES_FROM ?? "an unnamed version"))}\n`);
  }, 120_000);
});
