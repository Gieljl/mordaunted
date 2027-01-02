// Opens the game in a real browser: for the screenshots (scripts/shots.mjs) and
// for the test in the browser (browser.test.ts). It uses the Chrome of this
// machine (CHROME_PATH names another); nothing is downloaded for it.
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const REPO = path.resolve(import.meta.dirname, "..");

/** The screens the game must fit, in CSS pixels: phones upright and on their side, and a computer. */
export const SCREENS = {
  phone: { width: 390, height: 760, touch: true },
  small: { width: 320, height: 568, touch: true },
  landscape: { width: 780, height: 360, touch: true },
  landscapeLarge: { width: 844, height: 390, touch: true },
  desktop: { width: 1280, height: 800, touch: false },
  desktopLarge: { width: 1920, height: 1080, touch: false },
};

/**
 * Serves the site and the trial version of the checkout in `repo`.
 * @returns {Promise<{ url: string, close: () => Promise<void> }>} the address the pages are under ("…/mordaunted/")
 */
export async function serve(repo = REPO) {
  const server = await createServer({ configFile: path.join(repo, "trial/vite.config.ts"), logLevel: "error", server: { port: 5190, hmr: false, watch: null } });
  await server.listen();
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}

/** Starts Chrome, through this machine's proxy when it has one. */
export function launch() {
  const proxy = process.env.HTTPS_PROXY;
  return chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    ...(proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : {}),
  });
}

/** The newest release note: a player who has seen it gets no What's new over the game. */
const NEWS = /\bid: "([^"]+)"/.exec(readFileSync(path.join(REPO, "src/game/news.ts"), "utf8"))[1];

/**
 * A page as a player has it who knows the game: the tutorial done, the news seen.
 * @param {import("playwright-core").Browser} browser
 * @param {object} [options]
 * @param {keyof typeof SCREENS} [options.screen]
 * @param {"light" | "dark"} [options.theme]
 * @param {number} [options.scale] device pixels per CSS pixel
 * @param {Record<string, string>} [options.storage] more to put in localStorage, such as a battle in "mordaunted:v1"
 * @param {boolean} [options.offline] keep the page to this machine: no server
 */
export async function openPage(browser, { screen = "phone", theme = "light", scale = 1, storage = {}, offline = false } = {}) {
  const { width, height, touch } = SCREENS[screen];
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
    // The proxy signs with a certificate of its own, which Chrome does not know.
    ignoreHTTPSErrors: !!process.env.HTTPS_PROXY,
  });
  if (offline) await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
  await context.addInitScript(
    (kept) => {
      // Once per page: what the game saves later must stay.
      if (sessionStorage.getItem("trial-ready")) return;
      sessionStorage.setItem("trial-ready", "1");
      for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value);
    },
    { "mordaunted:tutorial-done": "1", "mordaunted:news-seen": NEWS, "mordaunted:theme": theme, ...storage },
  );
  return context.newPage();
}

/**
 * Opens the homepage, with its picture and its fonts.
 * @param {import("playwright-core").Page} page
 * @param {string} url
 * @param {{ players: number, battles: number, running: number } | null} [active] what the server says of how many play (null: no answer)
 */
export async function openHome(page, url, active = { players: 86, battles: 214, running: 17 }) {
  await page.route("https://trial.invalid/active", (route) => (active ? route.fulfill({ json: active, headers: { "Access-Control-Allow-Origin": "*" } }) : route.abort()));
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector(".hn-board")?.complete && document.fonts.ready.then(() => true), null, { timeout: 30_000 });
}

/**
 * Gives a page a push service, before it opens. A test has none (Chrome gives a private window none), so the browser's
 * part of signing up for notifications is stood in for: each service worker has a subscription of its own, under
 * "push:<its scope>", which lasts as long as the tab.
 * @param {import("playwright-core").Page} page
 */
export const withPushService = (page) =>
  page.addInitScript(() => {
    const key = async (manager) => `push:${(await navigator.serviceWorker.getRegistrations()).find((found) => found.pushManager === manager)?.scope}`;
    const made = (name) => {
      const json = { endpoint: `https://push.invalid/${encodeURIComponent(name)}`, keys: { p256dh: "key", auth: "secret" } };
      return { ...json, toJSON: () => json, unsubscribe: async () => (sessionStorage.removeItem(name), true) };
    };
    PushManager.prototype.subscribe = async function (options) {
      const name = await key(this);
      // (How long the server's key was: a browser takes one of 65 bytes.)
      sessionStorage.setItem(name, String(new Uint8Array(options.applicationServerKey).length));
      return made(name);
    };
    PushManager.prototype.getSubscription = async function () {
      const name = await key(this);
      return sessionStorage.getItem(name) ? made(name) : null;
    };
  });

/** Opens the trial version at `query` ("at=orders&map=wold") and waits until it is there. */
export async function openTrial(page, url, query) {
  await page.goto(`${url}trial/?${query}`);
  const at = new URLSearchParams(query).get("at");
  // A battle that is over ends with a screen of its own (before that was made, with a popup).
  const there = { camp: ".md-tab", battles: ".md-tab", settings: ".md-tab", style: ".trial-sheet", tiles: ".trial-sheet", sounds: ".trial-sheet", stats: ".st-kpis", end: ".be, .md-modal", lost: ".be, .md-modal", rematch: ".be, .md-modal" };
  const game = there[at] ?? ".md-game .md-hex";
  await page.waitForSelector(`.tp iframe, ${game}`, { timeout: 30_000 });
  // With `phones` a computer shows the game in iPhones (Phones.tsx): it is there once it is in each of them.
  for (const frame of page.frames().slice(1)) await frame.waitForSelector(game, { timeout: 30_000 });
}
