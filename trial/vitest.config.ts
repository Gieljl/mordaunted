// `yarn test:browser`: the game in Chrome, apart from `yarn test` (which runs in Node and in jsdom, without a screen).
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: import.meta.dirname,
  test: {
    globals: true,
    environment: "node",
    include: ["*.test.ts"],
    testTimeout: 90_000,
    hookTimeout: 60_000,
    // A page at a time for each core or so: more only makes them wait for each other.
    maxConcurrency: 4,
  },
});
