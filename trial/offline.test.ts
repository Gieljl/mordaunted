// The game without a connection, part of `yarn test:browser`: the site as it is
// built (the development server keeps nothing on the device), opened once with a
// connection and then without. Also what an update does to what is kept, and
// the test version that stands beside the game on the site (/test/).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { build } from "vite";
import { launch, openPage, withPushService } from "./browser.mjs";

const REPO = path.resolve(import.meta.dirname, "..");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

let browser: Browser;
let work: string;
/** Two versions of the game: the server's address is in the code, so the names of its files differ. */
const versions = () => ["one", "two"].map((name) => path.join(work, name));

beforeAll(async () => {
  work = mkdtempSync(path.join(tmpdir(), "mordaunted-offline-"));
  for (const outDir of versions()) {
    process.env.VITE_ONLINE_SERVER = `https://${path.basename(outDir)}.invalid`;
    await build({ configFile: path.join(REPO, "vite.config.ts"), root: REPO, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
  }
  delete process.env.VITE_ONLINE_SERVER;
  // Beside the first one its test version, as a deploy puts it there (deploy.yml).
  // (With the online server that tells of a new test version, which has an address on the site itself here.)
  const built = spawnSync("node", ["scripts/test-version.mjs", "--ref", "HEAD", "--since", "HEAD~1", "--out", path.join(versions()[0], "test")], { cwd: REPO, encoding: "utf8", env: { ...process.env, NODE_ENV: "production", VITE_ONLINE_SERVER: "/mordaunted/server" } });
  if (built.status !== 0) throw new Error(`scripts/test-version.mjs failed:\n${built.stdout}\n${built.stderr}`);
  browser = await launch();
});
afterAll(async () => {
  await browser?.close();
  rmSync(work, { recursive: true, force: true });
});

/** The site, as GitHub Pages serves it. */
async function host(version: string) {
  const site = { root: version, state: "up" as "up" | "slow" | "broken", asked: [] as string[], url: "", hangUp: () => {}, stop: async () => {} };
  const server: Server = createServer((req, res) => {
    const file = new URL(req.url!, "http://site").pathname.replace(/^\/mordaunted\//, "").replace(/(^|\/)$/, "$1index.html");
    site.asked.push(file);
    // Slow: no answer at all.
    if (site.state === "slow") return;
    // The online server, as far as the test version asks it: its key for notifications, and a device that is told or not.
    if (file.startsWith("server/")) return void res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(file === "server/vapid" ? { publicKey: Buffer.alloc(65, 4).toString("base64url") } : { on: file === "server/test/push" }));
    const at = path.join(site.root, file);
    if (site.state === "broken" || !existsSync(at) || !statSync(at).isFile()) return void res.writeHead(site.state === "broken" ? 503 : 404).end("Not here");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(at)] ?? "application/octet-stream", "Cache-Control": "max-age=0" }).end(readFileSync(at));
  });
  await new Promise<void>((ready) => server.listen(0, "localhost", ready));
  site.url = `http://localhost:${(server.address() as AddressInfo).port}/mordaunted/`;
  site.hangUp = () => server.closeAllConnections();
  site.stop = async () => {
    site.hangUp();
    await new Promise((stopped) => server.close(stopped));
  };
  return site;
}

/** The versions of the game that are whole on the device. */
const onDevice = (page: Page) =>
  page.evaluate(async () => {
    const whole: string[] = [];
    for (const name of await caches.keys()) if (name.startsWith("mordaunted-app-") && (await (await caches.open(name)).match(new URL("../__complete", location.href)))) whole.push(name);
    return whole;
  });
const keeps = (page: Page, versions: number) => expect.poll(() => onDevice(page), { timeout: 20_000 }).toHaveLength(versions);

/** The code file of the game that the page runs. */
const runs = (page: Page) => page.evaluate(() => document.querySelector<HTMLScriptElement>('script[src*="/assets/play-"]')!.src.split("/").pop());
const codeOf = (version: string) => /assets\/(play-[\w-]+\.js)/.exec(readFileSync(path.join(version, "play/index.html"), "utf8"))![1];

it("opens and plays without a connection, once it has been opened with one", async () => {
  const site = await host(versions()[0]);
  const page = await openPage(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${site.url}play/`);
  await keeps(page, 1);

  await site.stop();
  await page.context().setOffline(true);
  await page.goto(`${site.url}play/?tab=online`);
  // The game says what does and what does not work now.
  await page.getByText("You are offline: online battles need a connection, a skirmish does not.").waitFor();
  await page.locator(".md-tab", { hasText: "Skirmish" }).click();
  await page.getByRole("button", { name: "Start skirmish" }).click();
  // The computer thinks in a file of its own (a worker): a bid, and it answers.
  await page.locator(".md-hand [data-card]").first().click();
  await page.locator('.md-opt[data-tut="bid"]').click();
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("mordaunted:v1")!) as { actions: unknown[] }).actions.length), { timeout: 20_000 }).toBeGreaterThan(1);
  // So is the 3D table.
  await page.getByRole("button", { name: "Show the battle on a 3D table" }).click();
  await page.locator(".md-game canvas").first().waitFor({ timeout: 20_000 });
  // The fonts are the game's own.
  const fonts = await page.evaluate(async () => (await document.fonts.ready, [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, ""))));
  expect(fonts).toContain("Almendra");
  expect(fonts).toContain("Brygada 1918");

  // The battle is there again, and the homepage opens too, with its picture.
  await page.reload();
  await page.locator(".md-hex, .md-tab").first().waitFor();
  await page.goto(site.url);
  await expect.poll(() => page.locator(".hn-board").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await page.context().close();
});

it("opens a new version at once, keeps it, and opens as it is on the device when the site does not answer", async () => {
  const [one, two] = versions();
  const site = await host(one);
  const page = await openPage(browser);
  await page.goto(`${site.url}play/`);
  await keeps(page, 1);
  expect(await runs(page)).toBe(codeOf(one));

  // An update: the next time the game opens it is the new version, and only what changed is fetched.
  site.root = two;
  site.asked = [];
  await page.goto(`${site.url}play/`);
  expect(await runs(page)).toBe(codeOf(two));
  await keeps(page, 2);
  expect(site.asked).toContain(`assets/${codeOf(two)}`);
  expect(site.asked.filter((f) => f.endsWith(".woff2"))).toEqual([]);

  // The site is out of order, or the connection too slow: the version on the device opens.
  for (const state of ["broken", "slow"] as const) {
    site.state = state;
    await page.goto(`${site.url}play/`);
    await page.locator(".md-tab").first().waitFor();
    expect(await runs(page)).toBe(codeOf(two));
  }

  // Yet another version: of the older ones only the last is kept, for a game that is still open in it.
  const three = path.join(work, "three");
  cpSync(two, three, { recursive: true });
  writeFileSync(path.join(three, "sw.js"), readFileSync(path.join(two, "sw.js"), "utf8").replace(/const VERSION = "\w+"/, 'const VERSION = "three"'));
  const before = await onDevice(page);
  site.root = three;
  site.state = "up";
  // What still waited for an answer gets none, as when a phone loses its connection.
  site.hangUp();
  await page.goto(`${site.url}play/`);
  await expect.poll(() => onDevice(page), { timeout: 20_000 }).toEqual([before[1], "mordaunted-app-three"]);
  await page.context().close();
  await site.stop();
});

it("the test version beside the game leaves the player's battle, notifications and the game on the device alone", async () => {
  const site = await host(versions()[0]);
  const page = await openPage(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  await page.context().grantPermissions(["notifications"]);
  await withPushService(page);
  // A player with the game on the device, its notifications on, and a battle in it.
  await page.goto(`${site.url}play/`);
  await keeps(page, 1);
  /** The subscriptions on the device, by the worker they are of. */
  const subscribed = () => page.evaluate(async () => Object.fromEntries(await Promise.all((await navigator.serviceWorker.getRegistrations()).map(async (found) => [new URL(found.scope).pathname, (await found.pushManager.getSubscription())?.endpoint ?? null]))));
  await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(65) })));
  const notified = (await subscribed())["/mordaunted/"];
  expect(notified).toBeTruthy();
  await page.locator(".md-tab", { hasText: "Skirmish" }).click();
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.locator(".md-hand [data-card]").first().click();
  await page.locator('.md-opt[data-tut="bid"]').click();
  const battle = () => page.evaluate(() => localStorage.getItem("mordaunted:v1"));
  await expect.poll(async () => (JSON.parse((await battle())!) as { actions: unknown[] }).actions.length, { timeout: 20_000 }).toBeGreaterThan(1);
  const mine = await battle();

  // The test version opens under the game's service worker, whose scope is the whole site: from the site itself.
  site.asked = [];
  await page.goto(`${site.url}test/`);
  await page.locator(".md-game .md-hex").first().waitFor({ timeout: 30_000 });
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(site.asked).toContain("test/index.html");
  // Its own notification, of a new test version, is off: the game's are not its own. On and off again, it has a worker
  // of its own for /test/ alone, and the player's notifications are as they were.
  const told = page.locator(".tn-tell button");
  await expect.poll(() => told.textContent()).toBe("Turn on");
  await told.click();
  await expect.poll(() => told.textContent()).toBe("Turn off");
  expect(site.asked).toContain("server/test/push");
  const both = await subscribed();
  expect(Object.keys(both).sort()).toEqual(["/mordaunted/", "/mordaunted/test/"]);
  expect(both["/mordaunted/"]).toBe(notified);
  expect(both["/mordaunted/test/"]).not.toBe(notified);
  await told.click();
  await expect.poll(() => told.textContent()).toBe("Turn on");
  expect(site.asked).toContain("server/test/unpush");
  expect(await subscribed()).toEqual({ "/mordaunted/": notified, "/mordaunted/test/": null });
  await page.locator(".tn-close").click();
  // It is another battle, and the game there does not find the player's notifications.
  expect(await battle()).not.toBe(mine);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration())).toBeUndefined();
  await page.locator(".md-hand [data-card]").first().click();
  await page.locator(".md-opt").first().waitFor();

  // Back in the game the battle is as it was left, and the game is still whole on the device.
  await page.goto(`${site.url}play/`);
  await page.locator(".md-hex, .md-tab").first().waitFor();
  expect(await battle()).toBe(mine);
  expect(await onDevice(page)).toHaveLength(1);
  expect((await subscribed())["/mordaunted/"]).toBe(notified);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL.endsWith("/mordaunted/sw.js"))).toBe(true);
  expect(errors).toEqual([]);
  await page.context().close();
  await site.stop();
});
