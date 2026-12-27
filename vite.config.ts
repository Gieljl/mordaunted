/// <reference types="vitest/config" />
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

export default defineConfig({
  base,
  plugins: [react(), version],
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
  },
});
