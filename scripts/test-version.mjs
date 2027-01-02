#!/usr/bin/env node
// The test version: the newest trial version, on the site at /test/, to try a change on a phone or a computer before
// it is in the game. It is the trial version (trial/) of the branch `test`, built with that branch's own code:
//
//   node scripts/test-version.mjs                   the branch `test` as the site's repository has it, into dist/test
//   node scripts/test-version.mjs --ref HEAD        this checkout instead, as it is here
//   node scripts/test-version.mjs --out <folder>    into another folder
//   node scripts/test-version.mjs --since <commit>  what is new is told since that commit, not since origin/main
//
// A deploy of the site runs it after the site is built (.github/workflows/deploy.yml), so /test/ always has the newest
// `test`; a push to `test` asks for such a deploy (.github/workflows/test.yml). Without a branch `test`, or when it has
// nothing that main has not, it is the trial version of this checkout: the game as it is.
//
// The test version is told what is new in it: the commits that main does not have (a merge is none), which it shows in
// a popup as it opens (trial/TestNotes.tsx). A line `Trial: at=reserve&map=osgiliath` in the message of such a commit is
// the moment it opens at, as VITE_TRIAL is for a trial version built by hand: the newest one counts.
//
// With VITE_ONLINE_SERVER (the address of the online server, as the site is built with) a device can ask the test
// version for a notification of a new one (trial/tellMe.ts). The server reads version.json for what to say
// (server/src/testers.ts), once the deploy has told it to look.
//
// When it cannot be built, the folder gets a page that says so, and the script fails: the site itself is deployed all
// the same.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, checkOut, git, removeTree, run } from "./version-before.mjs";

const { values } = parseArgs({
  options: {
    ref: { type: "string" },
    out: { type: "string", default: "dist/test" },
    since: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(readFileSync(import.meta.filename, "utf8").split("\n").slice(1, 23).join("\n").replace(/^\/\/ ?/gm, ""));
  process.exit(0);
}

const out = resolve(ROOT, values.out);
/** As many changes as a popup is read for; a branch that has more is told of its newest. */
const MOST = 30;
/** Lines at the foot of a commit message that are not for the reader. */
const FOOT = /^(Co-authored-by|Signed-off-by|Claude-Session|Trial):.*$/gim;

/** What git answers, or null when it cannot: without its complaint, where that is no news (a branch that is not there). */
const tryGit = (...args) => {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};
const commitOf = (ref) => tryGit("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);

/** The branches as the site's repository has them, with all their commits: a deploy has only the last two of main. */
function fetchBranches() {
  for (const branch of ["main", "test"]) {
    const shallow = git("rev-parse", "--is-shallow-repository") === "true";
    tryGit("fetch", "--no-tags", "--quiet", ...(shallow ? ["--unshallow"] : []), "origin", `+refs/heads/${branch}:refs/remotes/origin/${branch}`);
  }
}

/** True when `commit` has nothing that `base` has not: it is part of it, or was put into it as one commit. */
function addsNothing(base, commit) {
  if (tryGit("merge-base", "--is-ancestor", commit, base) !== null) return true;
  // Merged into it, it leaves it as it is. (A git that cannot tell, or two that do not go together: then it adds something.)
  const merged = tryGit("merge-tree", "--write-tree", base, commit);
  return merged !== null && merged.split("\n")[0] === git("rev-parse", `${base}^{tree}`);
}

/** The commits of `commit` that `base` does not have, the newest first, and the moment the newest of them opens at. */
function changesOf(base, commit) {
  // (Not a merge: what it brings in is there commit by commit, and main itself is nothing new.)
  const log = git("log", `--max-count=${MOST}`, "--no-merges", "--format=%h%x1f%cI%x1f%s%x1f%b%x1e", base ? `${base}..${commit}` : commit, ...(base ? [] : ["-1"]));
  const commits = log
    .split("\x1e")
    .map((entry) => entry.trim().split("\x1f"))
    .filter((fields) => fields.length === 4);
  const opens = commits.map(([, , , body]) => /^Trial:\s*(\S+)\s*$/im.exec(body)?.[1]).find(Boolean);
  const changes = commits.map(([id, at, title, body]) => ({
    id,
    at,
    title,
    text: body
      .replace(FOOT, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, 3000),
  }));
  return { changes, opens };
}

/** A page for /test/ when there is no test version: what went wrong, and where to read more. */
function sorry(commit, error) {
  const runAt = process.env.GITHUB_RUN_ID && `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const plain = (text) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, "index.html"),
    `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Mordaunted: test version</title>
    <meta name="robots" content="noindex" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body style="margin:0;padding:24px;background:#d6c295;color:#241a10;font:18px/1.45 Georgia,serif">
    <h1 style="font-size:26px">The test version could not be built</h1>
    <p>${plain(tryGit("log", "-1", "--format=%h %s", commit) ?? commit)}</p>
    <p>${plain(String(error.message ?? error))}</p>
    ${runAt ? `<p><a style="color:inherit" href="${runAt}">What the build said</a></p>` : ""}
  </body>
</html>
`,
  );
}

if (!values.ref) fetchBranches();
const head = git("rev-parse", "HEAD");
const since = commitOf(values.since ?? "origin/main") ?? commitOf("main");
let commit = commitOf(values.ref ?? "origin/test");
if (!commit && values.ref) {
  console.error(`Unknown version: ${values.ref}.`);
  process.exit(2);
}
if (!commit) {
  console.log("There is no branch `test`: the test version is the trial version of this checkout.");
  commit = head;
} else if (!values.ref && since && addsNothing(since, commit)) {
  console.log("The branch `test` has nothing that main has not: the test version is the trial version of this checkout.");
  commit = head;
}

const { changes, opens } = since && addsNothing(since, commit) ? { changes: [], opens: undefined } : changesOf(since, commit);
const short = git("rev-parse", "--short", commit);
console.log(`The test version: ${git("log", "-1", "--format=%h %cs %s", commit)}`);
console.log(changes.length ? `New in it:\n${changes.map((c) => `  ${c.id} ${c.title}`).join("\n")}` : "Nothing in it that main does not have.");
if (opens) console.log(`It opens at ${opens}`);

const work = mkdtempSync(join(tmpdir(), "mordaunted-test-"));
const tree = join(work, "tree");
let status = 1;
try {
  // This checkout is built as it is here; another version in a folder of its own, with its own code and packages.
  if (commit !== head) checkOut(commit, tree);
  // Here Vite lets no second build of the trial version begin while one is at work. This one has a folder of its own
  // and is in no other's way: two tests build it at the same time.
  run("yarn", commit === head ? ["trial:build", "--bypass-lock"] : ["trial:build"], commit === head ? ROOT : tree, "Building the test version", {
    TRIAL_OUT: out,
    // An app of its own on the home screen of a phone, with its own name and icon (trial/app/).
    TRIAL_APP: "1",
    VITE_TRIAL_NOTES: JSON.stringify({ commit: short, changes }),
    // The online server, for the notification of a new test version. (Not under the name the game has for it: the
    // game in a trial version plays on a server inside the page.)
    ...(process.env.VITE_ONLINE_SERVER ? { VITE_TRIAL_SERVER: process.env.VITE_ONLINE_SERVER } : {}),
    ...(opens ? { VITE_TRIAL: opens } : {}),
  });
  if (!existsSync(join(out, "index.html"))) throw new Error(`The build left no page in ${out}.`);
  // For a look from outside: which commit is there, and the first line of its newest change, which the server puts in
  // the notification of a new test version. (Not in the page: a deploy that changes nothing in it is no newer version.)
  writeFileSync(join(out, "version.json"), `${JSON.stringify({ commit: short, changes: changes.length, newest: changes[0]?.title ?? null, built: new Date().toISOString() }, null, 2)}\n`);
  console.log(`\nThe test version is in ${out}`);
  status = 0;
} catch (e) {
  console.error(`\n${e.message}`);
  sorry(commit, e);
} finally {
  if (commit !== head) removeTree(tree);
  rmSync(work, { recursive: true, force: true });
}
process.exit(status);
