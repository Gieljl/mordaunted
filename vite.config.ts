/// <reference types="vitest/config" />
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Served by GitHub Pages as a project site at /<repo>/. BASE_PATH lets the
// workflow pass the path it gets from Pages (or "/" for a custom domain).
const base = process.env.BASE_PATH ?? "/mordaunted/";

export default defineConfig({
  base,
  plugins: [react()],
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
