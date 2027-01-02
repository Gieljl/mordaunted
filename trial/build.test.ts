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
import { PICKS } from "./picks";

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
/**
 * The online server, as far as a test version asks it: what it was asked, and what it answers a device that wants to
 * hear of a new test version (nothing: that it does from now on).
 */
const online = { asked: [] as { path: string; body: unknown }[], refuses: null as { status: number; error: string } | null };
/** The server's public key for notifications: 65 bytes, as a browser wants it. */
const PUBLIC_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");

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
  // (The online server has an address on the site itself here: a deploy gives it the real one.)
  const built = spawnSync("node", ["scripts/test-version.mjs", "--ref", "HEAD", "--since", "HEAD~1", "--out", path.join(work, "test")], { cwd: REPO, encoding: "utf8", env: { ...process.env, NODE_ENV: "production", VITE_TRIAL: "at=orders&map=osgiliath", VITE_ONLINE_SERVER: "/mordaunted/server" } });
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
  server = createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url!, "http://trial");
    if (pathname.startsWith("/mordaunted/server/")) {
      let sent = "";
      for await (const part of req) sent += part;
      const asks = pathname.slice("/mordaunted/server".length);
      online.asked.push({ path: asks, body: sent ? JSON.parse(sent) : null });
      const refused = asks === "/test/push" ? online.refuses : null;
      const answer = refused ? { error: refused.error } : asks === "/vapid" ? { publicKey: PUBLIC_KEY } : { on: asks === "/test/push" };
      return void res.writeHead(refused?.status ?? 200, { "Content-Type": "application/json" }).end(JSON.stringify(answer));
    }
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

  it("names its newest change for the notification of a new test version", () => {
    const version = JSON.parse(readFileSync(path.join(work, "test/version.json"), "utf8")) as { newest: string | null };
    expect(version.newest?.replaceAll("`", "")).toBe(change());
  });

  /**
   * A test has no push service (Chrome gives a private window none), so the browser's part of signing up is stood in
   * for: each worker has a subscription of its own, which lasts as long as the tab.
   */
  const withPushService = (page: Page) =>
    page.addInitScript(() => {
      const key = async (manager: PushManager) => `push:${(await navigator.serviceWorker.getRegistrations()).find((found) => found.pushManager === manager)?.scope}`;
      const made = (name: string) => {
        const json = { endpoint: `https://push.invalid/${encodeURIComponent(name)}`, keys: { p256dh: "key", auth: "secret" } };
        return { ...json, toJSON: () => json, unsubscribe: async () => (sessionStorage.removeItem(name), true) } as unknown as PushSubscription;
      };
      PushManager.prototype.subscribe = async function (options) {
        const name = await key(this);
        sessionStorage.setItem(name, String(new Uint8Array(options!.applicationServerKey as ArrayBuffer).length));
        return made(name);
      };
      PushManager.prototype.getSubscription = async function () {
        const name = await key(this);
        return sessionStorage.getItem(name) ? made(name) : null;
      };
    });

  it("a device asks for a notification of a new test version, and its own worker shows it", async () => {
    const page = await openPage(browser, { screen: "small" });
    try {
      await page.context().grantPermissions(["notifications"]);
      await withPushService(page);
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      // At the foot of the popup, in sight whatever is new: off, with a button that fits beside its sentence.
      const foot = page.locator(".tn-tell");
      const button = foot.getByRole("button");
      await expect.poll(() => button.textContent()).toBe("Turn on");
      expect(await foot.locator("p").first().textContent()).toMatch(/^Get a notification when there is a new test version/);
      const sides = await page.evaluate(() => ["tn", "tn-tell", "tn-tell button"].map((name) => document.querySelector(`.${name}`)!.getBoundingClientRect().toJSON() as DOMRect));
      expect(sides[2].right).toBeLessThanOrEqual(sides[0].right);
      expect(sides[1].bottom).toBeLessThanOrEqual(sides[0].bottom + 1);
      expect(sides[2].height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);

      // A server that does not take the device says why, and it stays off: here too.
      online.asked = [];
      online.refuses = { status: 410, error: "Notifications have lapsed on this device: turn them off and on again." };
      await button.click();
      await expect.poll(() => foot.getByRole("alert").textContent()).toBe(online.refuses.error);
      expect(await button.textContent()).toBe("Turn on");

      // On: the server hears of the device, with the subscription of the test version's own worker.
      online.refuses = null;
      online.asked = [];
      await button.click();
      await expect.poll(() => button.textContent()).toBe("Turn off");
      expect(await foot.getByRole("alert").count()).toBe(0);
      const device = { endpoint: `https://push.invalid/${encodeURIComponent(`push:${test}`)}`, keys: { p256dh: "key", auth: "secret" } };
      expect(online.asked).toEqual([
        { path: "/vapid", body: null },
        { path: "/test/push", body: { subscription: device } },
      ]);
      // (It was signed up with the server's key, whole.)
      expect(await page.evaluate((name) => sessionStorage.getItem(name), `push:${test}`)).toBe("65");
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((found) => [found.scope, found.active?.scriptURL]))).toEqual([[test, `${test}sw.js`]]);
      // The game in the test version finds nothing of it: its Settings are about the game's own notifications.
      expect(await page.evaluate(() => navigator.serviceWorker.getRegistration())).toBeUndefined();

      // A push from the server: the worker shows it, with the icon of the test version.
      const chrome = await page.context().newCDPSession(page);
      const workers = new Map<string, string>();
      chrome.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations.forEach((found) => workers.set(found.scopeURL, found.registrationId)));
      await chrome.send("ServiceWorker.enable");
      await expect.poll(() => workers.get(test)).toBeTruthy();
      const news = { title: "New test version", body: "The reserves lie beside the board", url: test, tag: "mordaunted-test-version" };
      await chrome.send("ServiceWorker.deliverPushMessage", { origin: new URL(test).origin, registrationId: workers.get(test)!, data: JSON.stringify(news) });
      const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.getRegistrations())[0].getNotifications()).map(({ title, body, tag, icon }) => ({ title, body, tag, icon })));
      await expect.poll(shown).toEqual([{ title: news.title, body: news.body, tag: news.tag, icon: `${test}icon-192.png` }]);
      expect(existsSync(path.join(work, "test/icon-192.png"))).toBe(true);

      // The next time the popup opens it is still on, and the server hears of the device again: it may have lost it.
      online.asked = [];
      await page.goto(`${test}?new`);
      await expect.poll(() => button.textContent()).toBe("Turn off");
      await expect.poll(() => online.asked).toEqual([{ path: "/test/push", body: { subscription: device } }]);
      // Off again: on the device, and the server forgets it.
      online.asked = [];
      await button.click();
      await expect.poll(() => button.textContent()).toBe("Turn on");
      expect(online.asked).toEqual([{ path: "/test/unpush", body: { endpoint: device.endpoint } }]);
      expect(await page.evaluate((name) => sessionStorage.getItem(name), `push:${test}`)).toBeNull();
    } finally {
      online.refuses = null;
      await page.context().close();
    }
  });

  it("says how an iPhone gets the notification, where its browser cannot", async () => {
    const page = await openPage(browser, { screen: "phone" });
    try {
      // An iPhone gives notifications to an app on its home screen only: in its browser the popup says how to get there.
      await page.addInitScript(() => Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" }));
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      await expect.poll(() => page.locator(".tn-tell").textContent()).toMatch(/Home Screen/);
      expect(await page.locator(".tn-tell button").count()).toBe(0);
    } finally {
      await page.context().close();
    }
  });

  it("on a phone a tab at the edge opens its menu, with the moments to open the game at", async () => {
    const page = await openPage(browser, { screen: "phone" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
    try {
      await page.goto(test);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      // Not while the popup is open; then at the left edge, small, and clear of the hand and the buttons on the map.
      const tab = page.locator(".tn-tab");
      expect(await tab.count()).toBe(0);
      await page.locator(".tn-close").click();
      const lies = () => tab.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
      const began = await lies();
      expect(began.left).toBe(0);
      expect(began.width).toBeLessThanOrEqual(32);
      expect(began.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(({ left, right, top, bottom }) => [...document.querySelectorAll(".md-hand [data-card], .md-tools button, .md-zoom button, .md-hex")].filter((el) => el.checkVisibility()).map((el) => el.getBoundingClientRect()).filter((r) => r.left < right && r.right > left && r.top < bottom && r.bottom > top).length, began)).toBe(0);
      // A finger drags it out of the way, which opens nothing, and it stays there.
      const { x, y } = { x: began.left + began.width / 2, y: began.top + began.height / 2 };
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 60, { steps: 4 });
      await page.mouse.up();
      expect(await page.locator(".tn").count()).toBe(0);
      expect(Math.round((await lies()).top - began.top)).toBe(-60);
      await page.reload();
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(Math.round((await lies()).top - began.top)).toBe(-60);

      // A tap: the menu, at its moments, with the one the page is at marked.
      await tab.click();
      expect(await page.locator(".tn h2").textContent()).toBe("Open the game at");
      expect(await page.getByRole("tab", { selected: true }).textContent()).toBe("Moments");
      expect(await page.locator(".tn-moments [aria-current]").allTextContents()).toEqual(["Your orders"]);
      expect(await page.locator(".tn-moments li button").count()).toBe(PICKS.flatMap((group) => group.picks).length);
      // What is new is its other page.
      await page.getByRole("tab", { name: "What is new" }).click();
      expect(await page.locator(".tn h3").first().textContent()).toBe(change());
      await page.getByRole("tab", { name: "Moments" }).click();

      // A moment loads the page at it.
      await page.getByRole("button", { name: "Your battles" }).click();
      await page.waitForURL(/[?&]at=battles/);
      await page.locator("[data-battle]").first().waitFor({ timeout: 30_000 });
      expect(await page.locator(".tn").count()).toBe(0);
      // With a battlefield and a side; a moment that only its own get to takes neither.
      await tab.click();
      const [field, side] = [page.locator(".tn-with select").first(), page.locator(".tn-with select").last()];
      await field.selectOption("wold");
      await side.selectOption({ label: "The Shadow" });
      await page.getByRole("button", { name: "A battle in progress" }).click();
      await page.waitForURL(/[?&]at=computer/);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ map: "wold", side: "1", at: "computer" });
      await tab.click();
      expect([await field.inputValue(), await side.inputValue()]).toEqual(["wold", "1"]);
      await page.getByRole("button", { name: "Rouse the Ents" }).click();
      await page.waitForURL(/[?&]at=rouse/);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ at: "rouse" });
      expect(errors).toEqual([]);
    } finally {
      await page.context().close();
    }
  });

  it("opens at every moment of the menu", async () => {
    const page = await openPage(browser, { screen: "phone" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
    // What is on screen once a moment is there: the game, unless it is the camp, the end of a battle or a sheet.
    const there: Record<string, string> = { first: ".md-tab", camp: ".md-tab", battles: ".md-tab", news: ".md-modal", tutorial: "[data-guide]", end: ".be", lost: ".be", rematch: ".be", style: ".trial-sheet", sounds: ".trial-sheet", tiles: ".trial-sheet", stats: ".st-kpis" };
    try {
      for (const pick of PICKS.flatMap((group) => group.picks)) {
        await page.goto(`${test}?${pick.query}`);
        await page.waitForSelector(there[new URLSearchParams(pick.query).get("at")!] ?? GAME, { timeout: 30_000 }).catch(() => errors.push(`${pick.name} is not there`));
        expect(errors, pick.name).toEqual([]);
      }
      // A new player is offered the tutorial, and a new battle begins with a bid.
      await page.goto(`${test}?at=first`);
      await page.locator(".md-primary", { hasText: "tutorial" }).waitFor();
      await page.goto(`${test}?at=start`);
      await page.waitForSelector(GAME, { timeout: 30_000 });
      await page.locator(".tn-close").click().catch(() => undefined);
      await page.locator(".md-hand [data-card]").first().click();
      await page.locator('.md-opt[data-tut="bid"]').waitFor();
      // A moment that no battle gets to on the battlefield that was picked opens on its own.
      await page.goto(`${test}?at=rouse&map=stonering`);
      await page.waitForURL((at) => !at.searchParams.has("map"), { timeout: 30_000 });
      await page.waitForSelector(GAME, { timeout: 30_000 });
      expect(errors).toEqual([]);
    } finally {
      await page.context().close();
    }
  }, 180_000);

  it("on a computer the bar has the same moments, in their groups", async () => {
    const page = await openPage(browser, { screen: "desktop" });
    try {
      await page.goto(test);
      await page.waitForSelector(".tp iframe");
      await page.keyboard.press("Escape");
      // No tab there: the bar has the list.
      expect(await page.locator(".tn-tab").count()).toBe(0);
      const list = page.locator(".tp-moment select");
      expect(await list.locator("optgroup").evaluateAll((groups) => groups.map((group) => (group as HTMLOptGroupElement).label))).toEqual(PICKS.map((group) => group.group));
      expect(await list.inputValue()).toBe("at=orders");
      await list.selectOption({ label: "Your Blast, on more than one unit" });
      await expect.poll(() => page.frames().slice(1).map((frame) => frame.name())).toEqual(["trial-13-mini?map=osgiliath&at=dice&dice=blast", "trial-17?map=osgiliath&at=dice&dice=blast"]);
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
