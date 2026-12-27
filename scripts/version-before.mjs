// The version before a change, in a git worktree: for scripts/previous-saves.mjs
// (it plays battles there) and scripts/shots.mjs (it takes pictures of it).
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "..");

export const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
export const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};

export function run(cmd, args, cwd, what, env = {}) {
  console.log(`\n${what} (${cmd.replace(ROOT, ".")} ${args.join(" ")})`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${what} failed.`);
}

/** The commit `wanted` names, by default where this branch left main; ends the script when there is none. */
export function commitBefore(wanted) {
  const ref = wanted ?? tryGit("merge-base", "HEAD", "origin/main") ?? tryGit("merge-base", "HEAD", "main") ?? "HEAD";
  const commit = tryGit("rev-parse", "--verify", `${ref}^{commit}`);
  if (!commit) {
    console.error(`Unknown version: ${ref}. Fetch it first (git fetch origin main), or name another with --ref.`);
    process.exit(2);
  }
  return commit;
}

/** Puts that version in the folder `tree`, with its packages: this version's when they are the same, else its own. */
export function checkOut(commit, tree) {
  git("worktree", "add", "--detach", "--force", tree, commit);
  const lock = tryGit("show", `${commit}:yarn.lock`);
  if (lock !== null && lock === readFileSync(join(ROOT, "yarn.lock"), "utf8").trim()) symlinkSync(join(ROOT, "node_modules"), join(tree, "node_modules"), "junction");
  else run("yarn", ["install", "--frozen-lockfile", "--prefer-offline", "--ignore-scripts"], tree, "Installing its packages");
}

export function removeTree(tree) {
  tryGit("worktree", "remove", "--force", tree);
  tryGit("worktree", "prune");
}
