// The game without a connection, part of `yarn test:browser`: the site as it is
// built (the development server keeps nothing on the device), opened once with a
// connection and then without. Also what an update does to what is kept.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Page } from "playwright-core";
import { build } from "vite";
import { launch, openPage } from "./browser.mjs";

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
  await page.getByText("You are offline. Online battles need a connection, a skirmish does not.").waitFor();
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
