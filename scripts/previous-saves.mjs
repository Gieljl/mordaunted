#!/usr/bin/env node
// Battles in progress outlive every update (CLAUDE.md). This has an older
// version of the game play battles, as it saves them on the device and on the
// server (src/game/fixtures/play.ts), and opens them with this version:
//
//   yarn test:saves                     the version this branch started from (merge base with origin/main)
//   yarn test:saves --ref <commit>      another version
//   yarn fixture:save <name>            keeps the battles of that version as src/game/fixtures/<name>.json,
//                                       which every later version is then tested against too
//
// The older version plays in a git worktree, with its own code. One from
// before play.ts existed gets this version's play.ts and save.test.ts.
// Opening them runs savedBattles.test.ts (engine, computer, server) and
// oldBattle.test.tsx (the whole game on screen), and checks that a change to
// what a battle stores comes with a fixture. CI runs this on every pull request
// and before every deploy.
//
// It also stops at a fixture that is not as the version before had it: those
// are history, and only new ones may come (CLAUDE.md).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, checkOut, commitBefore, git, removeTree, run } from "./version-before.mjs";

const GENERATOR = ["src/game/fixtures/play.ts", "src/game/fixtures/save.test.ts"];
const VITEST = join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "vitest.cmd" : "vitest");

const { values } = parseArgs({
  options: {
    ref: { type: "string" },
    fixture: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(readFileSync(import.meta.filename, "utf8").split("\n").slice(1, 19).join("\n").replace(/^\/\/ ?/gm, ""));
  process.exit(0);
}
if (values.fixture !== undefined && !/^[a-z0-9][a-z0-9-]*$/.test(values.fixture)) {
  console.error("A fixture's name is lower case, digits and hyphens, e.g. battles-before-siege-engines.");
  process.exit(2);
}

const commit = commitBefore(values.ref);
const from = git("log", "-1", "--format=%h %cs %s", commit);
console.log(`Battles saved by ${from}`);

// Compared with the files as they are here, committed or not.
const touched = git("diff", "--name-only", "--no-renames", "--diff-filter=a", commit, "--", "src/game/fixtures/*.json");
if (touched) {
  console.error(`\nThese fixtures are not as that version had them:\n${touched.replace(/^/gm, "  ")}\nThey are battles that players had, so they never change. Put them back (git checkout ${commit.slice(0, 7)} -- <file>); for new battles, save a new one with yarn fixture:save.`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "mordaunted-previous-"));
const tree = join(work, "tree");
const saves = values.fixture ? join(ROOT, "src/game/fixtures", `${values.fixture}.json`) : join(work, "saves.json");
let status = 1;
try {
  checkOut(commit, tree);

  // A version from before play.ts plays with this version's.
  for (const file of GENERATOR)
    if (!existsSync(join(tree, file))) {
      mkdirSync(dirname(join(tree, file)), { recursive: true });
      copyFileSync(join(ROOT, file), join(tree, file));
    }

  const vitest = existsSync(join(tree, "node_modules", ".bin", "vitest")) ? join(tree, "node_modules", ".bin", "vitest") : VITEST;
  run(vitest, ["run", GENERATOR[1]], tree, "Playing its battles", { SAVE_BATTLES: saves, SAVE_BATTLES_FROM: from });
  if (!existsSync(saves)) throw new Error("That version saved no battles.");

  if (values.fixture) {
    console.log(`\nSaved as ${saves.slice(ROOT.length + 1)}. Commit it: every later version is tested against it.`);
    status = 0;
  } else {
    console.log("\nOpening them with this version");
    status = spawnSync(VITEST, ["run", "src/game/savedBattles.test.ts", "src/game/oldBattle.test.tsx", "-t", "the version before this change"], {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, PREVIOUS_SAVES: saves },
    }).status ?? 1;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
} finally {
  removeTree(tree);
  rmSync(work, { recursive: true, force: true });
}
process.exit(status);
