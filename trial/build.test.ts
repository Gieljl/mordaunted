// The trial version as it is built, part of `yarn test:browser`: what the owner gets to try, as an artifact, from a
// folder, or on the site at /test/ (scripts/test-version.mjs). The other tests open it on the development server, which
// shows the phones only when asked, and hands out the styles a file at a time where a build puts them together.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { build } from "vite";
import { launch, openPage } from "./browser.mjs";

const REPO = path.resolve(import.meta.dirname, "..");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".webmanifest": "application/manifest+json" };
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
/** The test version, as it stands on the site beside the game. */
let test: string;
/**
 * Which test version the site has: the one that was built, a newer one, or the newer one only for a page that asks
 * past what the device has kept (as a phone has it that opened /test/ a few minutes before a deploy).
 */
let site: "built" | "newer" | "newer, kept" = "built";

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
  // The test version, as a deploy builds it: this checkout, with its last commit as what is new in it.
  const built = spawnSync("node", ["scripts/test-version.mjs", "--ref", "HEAD", "--since", "HEAD~1", "--out", path.join(work, "test")], { cwd: REPO, encoding: "utf8", env: { ...process.env, NODE_ENV: "production", VITE_TRIAL: "at=orders&map=osgiliath" } });
  if (built.status !== 0) throw new Error(`scripts/test-version.mjs failed:\n${built.stdout}\n${built.stderr}`);
  // A newer one: the same, with another name for its code, which is how a page tells (versionCheck.ts).
  cpSync(path.join(work, "test"), path.join(work, "newer"), { recursive: true });
  const code = /assets\/(main-[\w-]+)\.js/.exec(readFileSync(path.join(work, "newer/index.html"), "utf8"))![1];
  renameSync(path.join(work, `newer/assets/${code}.js`), path.join(work, "newer/assets/main-newer.js"));
  for (const file of readdirSync(path.join(work, "newer"), { recursive: true, encoding: "utf8" }).filter((f) => /\.(html|js)$/.test(f))) {
    const at = path.join(work, "newer", file);
    writeFileSync(at, readFileSync(at, "utf8").replaceAll(`${code}.js`, "main-newer.js"));
  }
  // The trial version from a folder, under an address of its own: its addresses are relative. And the test version,
  // where the site has it: beside the game.
  server = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url!, "http://trial");
    const file = pathname.replace(/^\/(try|mordaunted\/test)\//, "").replace(/(^|\/)$/, "$1index.html");
    const past = searchParams.has("look") || searchParams.has("fresh");
    // (The code of both versions is there, as just after a deploy: the page says which one it is.)
    const folders = pathname.startsWith("/try/") ? ["trial"] : !pathname.startsWith("/mordaunted/test/") ? [] : file !== "index.html" ? ["test", "newer"] : site === "newer" || (site === "newer, kept" && past) ? ["newer"] : ["test"];
    const at = folders.map((folder) => path.join(work, folder, file)).find((found) => existsSync(found) && statSync(found).isFile());
    if (!at) return void res.writeHead(404).end("Not here");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(at)] ?? "application/octet-stream" }).end(readFileSync(at));
  });
  await new Promise<void>((ready) => server.listen(0, "localhost", ready));
  url = `http://localhost:${(server.address() as AddressInfo).port}/try/`;
  test = `http://localhost:${(server.address() as AddressInfo).port}/mordaunted/test/`;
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
      // It was built by hand, without what is new in it: it says nothing of that.
      expect(await page.locator(".tn, .tp-new").count()).toBe(0);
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

// The test version stands on the site beside the game (/test/), on the device that has the player's own battles.
describe("the test version on the site", () => {
  /** The last change: what the test version says is new in it. (No merge, which a pull request is tested as.) */
  const change = () => execFileSync("git", ["log", "-1", "--no-merges", "--format=%s", "HEAD~1..HEAD"], { cwd: REPO, encoding: "utf8" }).trim().replaceAll("`", "");
  /** What the device itself keeps, past the names the trial version has for its own things. */
  const kept = (page: Page) =>
    page.evaluate(() => {
      const real = document.body.appendChild(document.createElement("iframe")).contentWindow!.localStorage;
      return Object.fromEntries(Object.keys(real).map((key) => [key, real.getItem(key)]));
    });

  it("says which commit it is", () => {
    const version = JSON.parse(readFileSync(path.join(work, "test/version.json"), "utf8")) as { commit: string; changes: number };
    expect(execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" })).toContain(version.commit);
    expect(version.changes).toBeGreaterThan(0);
  });

  it("says what is new as it opens, once, and leaves the player's own battles alone", async () => {
    const page = await openPage(browser, { screen: "phone", storage: { "mordaunted:v1": "my battle", "mordaunted:online": "my battles online" } });
    try {
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(await page.locator(".tn h2").textContent()).toBe("New in this test version");
      expect(await page.locator(".tn h3").first().textContent()).toBe(change());
      // The game's own things are as they were, and the battle of the trial version is kept under another name.
      const device = await kept(page);
      expect(device).toMatchObject({ "mordaunted:v1": "my battle", "mordaunted:online": "my battles online" });
      expect(JSON.parse(device["trial/mordaunted:online"]!)).toHaveLength(1);
      // Nothing of the game takes a tap while it is there; the cross closes it, and then the game does.
      await page.locator(".tn-close").click();
      expect(await page.locator(".tn").count()).toBe(0);
      await page.locator(".md-hand [data-card]").first().click();
      await page.locator(".md-opt").first().waitFor();
      // The next time there is nothing new.
      await page.reload();
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(await page.locator(".tn").count()).toBe(0);
      expect((await kept(page))["mordaunted:v1"]).toBe("my battle");
    } finally {
      await page.context().close();
    }
  });

  it("is an app of its own on the home screen of a phone, with its own name and icon", async () => {
    // Its page names the files; the page in a phone on a computer does not, and neither does a trial version built by hand.
    const named = (file: string) => [...readFileSync(path.join(work, file), "utf8").matchAll(/<link rel="(manifest|icon|apple-touch-icon)"/g)].map((found) => found[1]);
    expect(named("test/index.html")).toEqual(["manifest", "icon", "apple-touch-icon"]);
    expect(named("test/phone.html")).toEqual([]);
    expect(named("trial/index.html")).toEqual([]);
    const game = JSON.parse(readFileSync(path.join(REPO, "public/manifest.webmanifest"), "utf8")) as { name: string; short_name: string };
    const page = await openPage(browser, { screen: "phone" });
    try {
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      // Chrome reads it and finds nothing wrong with it, but that a test has no home screen.
      const chrome = await page.context().newCDPSession(page);
      const { url: at, errors, data } = await chrome.send("Page.getAppManifest");
      expect(errors).toEqual([]);
      const { installabilityErrors } = await chrome.send("Page.getInstallabilityErrors");
      expect(installabilityErrors.map((error) => error.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
      const app = JSON.parse(data!) as { name: string; short_name: string; start_url: string; scope: string; display: string; icons: { src: string; sizes: string; purpose: string }[] };
      // Not the game: another name, which fits under an icon, and it opens at /test/, wherever the site stands.
      expect([game.name, game.short_name]).not.toContain(app.name);
      expect([game.name, game.short_name]).not.toContain(app.short_name);
      expect(app.short_name.length).toBeLessThanOrEqual(12);
      expect(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content")).toBe(app.short_name);
      expect([new URL(app.start_url, at).href, new URL(app.scope, at).href, app.display]).toEqual([test, test, "standalone"]);
      // Its icons are there, each as large as it says, and none is the game's.
      const touch = await page.locator('link[rel="apple-touch-icon"]').evaluate((link: HTMLLinkElement) => link.href);
      const icons = [...app.icons.map((icon) => ({ ...icon, src: new URL(icon.src, at).href })), { src: touch, sizes: "180x180", purpose: "any" }];
      expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual(["180x180 any", "192x192 any", "512x512 any", "512x512 maskable"]);
      for (const icon of icons) {
        const drawn = await page.evaluate(async (src) => {
          const picture = await createImageBitmap(await (await fetch(src)).blob());
          return `${picture.width}x${picture.height}`;
        }, icon.src);
        expect(drawn, icon.src).toBe(icon.sizes);
        const file = path.basename(new URL(icon.src).pathname);
        expect(readFileSync(path.join(work, "test", file)).equals(readFileSync(path.join(REPO, "public/icons", file))), file).toBe(false);
      }
    } finally {
      await page.context().close();
    }
  });

  it("keeps its cross on a small phone, whatever a commit says", async () => {
    const page = await openPage(browser, { screen: "small" });
    try {
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      // A word too long for the screen, as an address or the name of a file is, and as a merge has two of.
      await page.locator(".tn h3").first().evaluate((title) => (title.textContent = `Merge ${"18d561de4a".repeat(4)} into ${"787fb80c7c".repeat(4)}`));
      await page.locator(".tn article").first().evaluate((change) => (change.appendChild(document.createElement("p")).textContent = `See https://example.invalid/${"a-long-address/".repeat(8)}`));
      const { popup, cross, wide, width } = await page.evaluate(() => {
        const sides = (selector: string) => {
          const { left, right } = document.querySelector(selector)!.getBoundingClientRect();
          return { left, right };
        };
        const text = document.querySelector(".tn-body")!;
        return { popup: sides(".tn"), cross: sides(".tn-close"), wide: text.scrollWidth - text.clientWidth, width: innerWidth };
      });
      expect(popup.left).toBeGreaterThanOrEqual(0);
      expect(popup.right).toBeLessThanOrEqual(width);
      expect(cross.right).toBeLessThanOrEqual(popup.right);
      // Nothing to slide sideways for.
      expect(wide).toBe(0);
      await page.locator(".tn-close").click();
      expect(await page.locator(".tn").count()).toBe(0);
    } finally {
      await page.context().close();
    }
  });

  it("on a computer it lies over the phones, and a button shows it again", async () => {
    const page = await openPage(browser, { screen: "desktop" });
    try {
      await page.goto(test);
      await page.waitForSelector(".tp iframe");
      for (const frame of page.frames().slice(1)) await frame.waitForSelector(GAME, { timeout: 30_000 });
      expect(await page.locator(".tn").count()).toBe(1);
      for (const frame of page.frames().slice(1)) expect(await frame.locator(".tn").count()).toBe(0);
      // The button counts what has not been seen.
      const button = page.getByRole("button", { name: /^What is new/ });
      expect(await button.locator("b").textContent()).toMatch(/^[1-9]/);
      await page.keyboard.press("Escape");
      expect(await page.locator(".tn").count()).toBe(0);
      expect(await button.locator("b").count()).toBe(0);
      await button.click();
      expect(await page.locator(".tn h3").first().textContent()).toBe(change());
    } finally {
      await page.context().close();
    }
  });

  it("can be closed in the tutorial, which takes no other tap", async () => {
    const page = await openPage(browser, { screen: "phone" });
    try {
      await page.goto(`${test}?at=tutorial`);
      await page.waitForSelector("[data-guide]", { timeout: 30_000 });
      await page.locator(".tn-close").click();
      expect(await page.locator(".tn").count()).toBe(0);
    } finally {
      await page.context().close();
    }
  });

  it("a page the device had kept goes to the newer version by itself", async () => {
    const page = await openPage(browser, { screen: "phone" });
    try {
      site = "newer, kept";
      await page.goto(test);
      await page.waitForURL(/[?&]fresh=/, { timeout: 30_000 });
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(await page.evaluate(() => [...document.scripts].map((script) => script.src))).toContainEqual(expect.stringContaining("main-newer.js"));
      // It opens at the moment it was built for, as before.
      expect(await page.locator(".md-hand [data-card]").count()).toBe(3);
      expect(await page.locator(".tn-newer").count()).toBe(0);
    } finally {
      site = "built";
      await page.context().close();
    }
  });

  it("says when there is a newer version while it is open, and loads it", async () => {
    const page = await openPage(browser, { screen: "phone" });
    try {
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      await page.locator(".tn-close").click();
      site = "newer";
      // (It looks again when the player comes back to the page, and every so often.)
      await page.waitForTimeout(5200);
      await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
      await page.getByRole("button", { name: "Load it" }).click();
      await page.waitForURL(/[?&]fresh=/);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(await page.evaluate(() => [...document.scripts].map((script) => script.src))).toContainEqual(expect.stringContaining("main-newer.js"));
    } finally {
      site = "built";
      await page.context().close();
    }
  });
});
