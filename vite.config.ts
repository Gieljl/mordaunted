/// <reference types="vitest/config" />
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";

// Served by GitHub Pages as a project site at /<repo>/. BASE_PATH lets the
// workflow pass the path it gets from Pages (or "/" for a custom domain).
const base = process.env.BASE_PATH ?? "/mordaunted/";

// The commit a page was built from, for the reports of errors. In the page and not in the code: a commit that leaves the
// game as it is must not change the names of its files, because players are then asked to restart (versionCheck.ts).
const version: Plugin = {
  name: "version",
  transformIndexHtml: () => (process.env.GITHUB_SHA ? [{ tag: "meta", attrs: { name: "version", content: process.env.GITHUB_SHA.slice(0, 10) }, injectTo: "head" }] : []),
};

/** What the game does without on the device: the statistics page, the picture for a shared link, and the service worker itself. */
const NOT_KEPT = /^(stats\/|assets\/stats-|share\.jpg$|sw\.js$)/;

// The service worker keeps the game on the device, to open without a connection. Here it is told which files that takes.
const offline: Plugin = {
  name: "offline",
  apply: "build",
  writeBundle({ dir }) {
    const files = readdirSync(dir!, { recursive: true, encoding: "utf8" })
      .filter((file) => statSync(path.join(dir!, file)).isFile())
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => !NOT_KEPT.test(file))
      .sort();
    const hash = createHash("sha256");
    for (const file of files) hash.update(file).update(readFileSync(path.join(dir!, file)));
    const worker = path.join(dir!, "sw.js");
    const empty = 'const FILES = [];\nconst VERSION = "";';
    const code = readFileSync(worker, "utf8");
    if (!code.includes(empty)) throw new Error(`sw.js has no place for its files: ${empty}`);
    // A page is kept under the address it is opened at.
    const addresses = files.map((file) => file.replace(/(^|\/)index\.html$/, "$1"));
    writeFileSync(worker, code.replace(empty, `const FILES = ${JSON.stringify(addresses)};\nconst VERSION = "${hash.digest("hex").slice(0, 12)}";`));
  },
};

export default defineConfig({
  base,
  plugins: [react(), version, offline],
  build: {
    outDir: "dist",
    rollupOptions: {
      // The homepage, the game, and the statistics (open only with the statistics token).
      input: {
        home: path.resolve(import.meta.dirname, "index.html"),
        play: path.resolve(import.meta.dirname, "play/index.html"),
        stats: path.resolve(import.meta.dirname, "stats/index.html"),
      },
    },
  },
  test: {
    globals: true,
    // Most tests need no browser: a test file that does (the DOM, localStorage,
    // window) says so in its first line, `// @vitest-environment jsdom`.
    // Setting up jsdom for every file took a third of the test run.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "server/src/**/*.test.ts"],
    // A machine of GitHub is at times twice as slow as the computer a test was written on: one that plays a battle on
    // every battlefield in three seconds then ran into the usual limit of five, and the whole run failed for it.
    testTimeout: 20_000,
    // The tests need no styles, except the one that reads them as text (style.test.ts): without this it reads nothing.
    css: { include: [/\?raw/] },
  },
});
