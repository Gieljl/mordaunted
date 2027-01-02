// The trial version as it is built, part of `yarn test:browser`: what the owner gets to try, as an artifact or from a
// folder. The other tests open it on the development server, which shows the iPhones only when asked, and hands out the
// styles a file at a time where a build puts them together.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser } from "playwright-core";
import { build } from "vite";
import { launch, openPage } from "./browser.mjs";

const REPO = path.resolve(import.meta.dirname, "..");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const GAME = ".md-game .md-hex";

/** Has each style file say at its head which one it is: a build puts them together, in an order of its own. */
const named = {
  postcssPlugin: "named",
  Once(root: { source?: { input: { file?: string } }; prepend(node: unknown): void }, { Comment }: { Comment: new (given: { text: string }) => unknown }) {
    const file = root.source?.input.file;
    if (file) root.prepend(new Comment({ text: `file: ${path.relative(REPO, file).split(path.sep).join("/")}` }));
  },
};
/** The style files in `css`, in the order they come. */
const files = (css: string) => [...css.matchAll(/\/\* file: (\S+) \*\//g)].map((found) => found[1]);

let browser: Browser;
let work: string;
let server: Server;
let url: string;

beforeAll(async () => {
  work = mkdtempSync(path.join(tmpdir(), "mordaunted-trial-"));
  // As `yarn trial:build` builds it: Vite goes by what the test says it runs in, and a page then takes itself for the
  // development server's.
  const ran = process.env.NODE_ENV;
  Object.assign(process.env, { NODE_ENV: "production", VITE_TRIAL: "at=orders&map=osgiliath" });
  // Not made small: a file's name at its head stays in. What goes into which file is the same.
  const given = { mode: "production", logLevel: "error" as const, css: { postcss: { plugins: [named] } } };
  await build({ ...given, configFile: path.join(REPO, "trial/vite.config.ts"), build: { outDir: path.join(work, "trial"), emptyOutDir: true, minify: false } });
  await build({ ...given, configFile: path.join(REPO, "vite.config.ts"), root: REPO, build: { outDir: path.join(work, "site"), emptyOutDir: true, minify: false } });
  delete process.env.VITE_TRIAL;
  process.env.NODE_ENV = ran;
  // The trial version from a folder, under an address of its own: its addresses are relative.
  server = createServer((req, res) => {
    const at = path.join(work, "trial", new URL(req.url!, "http://trial").pathname.replace(/^\/try\//, "").replace(/(^|\/)$/, "$1index.html"));
    if (!existsSync(at) || !statSync(at).isFile()) return void res.writeHead(404).end("Not here");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(at)] ?? "application/octet-stream" }).end(readFileSync(at));
  });
  await new Promise<void>((ready) => server.listen(0, "localhost", ready));
  url = `http://localhost:${(server.address() as AddressInfo).port}/try/`;
  browser = await launch();
});
afterAll(async () => {
  await browser?.close();
  server?.closeAllConnections();
  await new Promise((stopped) => (server ? server.close(stopped) : stopped(undefined)));
  rmSync(work, { recursive: true, force: true });
});

describe("the trial version as it is built", () => {
  it("shows the game in both iPhones on a computer, by itself", async () => {
    const page = await openPage(browser, { screen: "desktop" });
    try {
      await page.goto(url);
      await page.waitForSelector(".tp iframe");
      const frames = page.frames().slice(1);
      for (const frame of frames) await frame.waitForSelector(GAME, { timeout: 30_000 });
      // Each with the moment it was built with.
      expect(await Promise.all(frames.map((frame) => frame.evaluate(() => [window.name, innerWidth])))).toEqual([
        ["trial-13-mini?at=orders&map=osgiliath", 375],
        ["trial-17?at=orders&map=osgiliath", 402],
      ]);
    } finally {
      await page.context().close();
    }
  });

  it("is the game itself on a phone, with its styles in the order the site has them", async () => {
    const page = await openPage(browser, { screen: "phone" });
    try {
      await page.goto(url);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(page.frames()).toHaveLength(1);
      // A later style file may adjust an earlier one: the game on the site has them in one order, and so has it here.
      const sheets = await page.evaluate(() => [...document.styleSheets].map((sheet) => sheet.href && new URL(sheet.href).pathname.replace("/try/", "")).filter(Boolean));
      const here = files(sheets.map((sheet) => readFileSync(path.join(work, "trial", sheet as string), "utf8")).join("\n"));
      const play = readFileSync(path.join(work, "site/play/index.html"), "utf8");
      const there = files([...play.matchAll(/rel="stylesheet"[^>]*href="[^"]*\/(assets\/[^"]+)"/g)].map((link) => readFileSync(path.join(work, "site", link[1]), "utf8")).join("\n"));
      // (The homepage shows "Add to Home" too, so the site has its styles apart and first. They are of that sheet alone.)
      const ofGame = (list: string[]) => list.filter((file) => file.startsWith("src/game/") && file !== "src/game/addToHome.css");
      expect(ofGame(here).length).toBeGreaterThan(4);
      expect(ofGame(here)).toEqual(ofGame(there).filter((file) => here.includes(file)));
    } finally {
      await page.context().close();
    }
  });
});
