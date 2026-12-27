#!/usr/bin/env node
// Where an error from the statistics page is in the source: `yarn trace < error.txt`. The site's code is one long
// line, so its stack says little: this puts the file and line of src/ in place of each part of the site it names.
// Needs that version's build in dist/, with source maps (README.md, "Errors").
import { readFileSync, readdirSync } from "node:fs";
import { SourceMap } from "node:module";
import { join, relative, resolve } from "node:path";

const assets = resolve(import.meta.dirname, "../dist/assets");
const maps = new Map(readdirSync(assets).filter((f) => f.endsWith(".js.map")).map((f) => [f.replace(/-[\w-]{8}\.js\.map$/, ""), new SourceMap(JSON.parse(readFileSync(join(assets, f), "utf8")))]));
if (!maps.size) {
  console.error("No source maps in dist/assets: build that version with `npx vite build --sourcemap` first.");
  process.exit(1);
}

const text = readFileSync(0, "utf8");
console.log(
  text.replace(/(?:https?:\/\/[^\s()]*\/)?([\w-]+)-[\w-]{8}\.js:(\d+):(\d+)/g, (found, name, line, column) => {
    const at = maps.get(name)?.findEntry(line - 1, column - 1);
    return at?.originalSource ? `${relative(resolve(import.meta.dirname, ".."), resolve(assets, at.originalSource))}:${at.originalLine + 1}` : found;
  }),
);
