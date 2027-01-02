#!/usr/bin/env node
// Screenshots of the game at chosen moments (the trial version, trial/):
//
//   yarn shots                                  your orders, on a phone and on a computer
//   yarn shots --at bid,camp --screen small     other moments and screens
//   yarn shots --tap '[data-card]' --tap '[data-act=move]'
//                                               first tap these, one after the other (CSS selectors)
//   yarn shots --before                         also the version this branch started from, side by side,
//                                               and which pictures are the same, pixel for pixel
//   yarn shots --before <commit>                or another version
//   yarn shots --at camp,orders --with side=1 --titles 'The Alliance,The Shadow'
//                                               the same screens with this added to the address: one picture for each
//                                               moment, every screen and theme of it side by side
//   yarn shots --screen desktop --with phones --titles 'Computer,iPhones'
//                                               on a computer, the game in the iPhones of the trial version (Phones.tsx)
//
//   --at      bid, wait, orders, foe, away, computer, tutorial, camp, battles, end, lost, rematch (trial/main.tsx);
//             style: the style sheet, home: the homepage, or stats: the statistics page, all from top to bottom
//   --map, --side, --round                      the battlefield, your side (0 or 1) and how far the battle is
//   --screen  phone, small, landscape, landscapeLarge, desktop, desktopLarge (trial/browser.mjs)
//   --theme   light, dark
//   --out     the folder for the pictures (default: shots/, not in git)
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { SCREENS, launch, openHome, openPage, openTrial, serve } from "../trial/browser.mjs";
import { ROOT, checkOut, commitBefore, git, removeTree } from "./version-before.mjs";

const args = process.argv.slice(2);
// --before may stand alone: then it is the version this branch started from.
const alone = args.findIndex((a, i) => a === "--before" && (args[i + 1] === undefined || args[i + 1].startsWith("--")));
if (alone >= 0) args[alone] = "--before=";

const { values } = parseArgs({
  args,
  options: {
    at: { type: "string", default: "orders" },
    screen: { type: "string", default: "phone,desktop" },
    theme: { type: "string", default: "light" },
    map: { type: "string" },
    side: { type: "string" },
    round: { type: "string" },
    tap: { type: "string", multiple: true, default: [] },
    before: { type: "string" },
    with: { type: "string" },
    titles: { type: "string", default: "Before,After" },
    out: { type: "string", default: "shots" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(readFileSync(import.meta.filename, "utf8").split("\n").slice(1, 22).join("\n").replace(/^\/\/ ?/gm, ""));
  process.exit(0);
}
const list = (text) => text.split(",").map((x) => x.trim());
for (const screen of list(values.screen))
  if (!(screen in SCREENS)) {
    console.error(`Unknown screen: ${screen}. Choose from ${Object.keys(SCREENS).join(", ")}.`);
    process.exit(2);
  }

const out = resolve(ROOT, values.out);
mkdirSync(out, { recursive: true });
const browser = await launch();

/** Every picture that was asked for, of the version `site` serves, with `more` in the address. */
async function take(site, suffix, more = "") {
  const jobs = list(values.at).flatMap((at) => list(values.screen).flatMap((screen) => list(values.theme).map((theme) => ({ at, screen, theme }))));
  return Promise.all(
    jobs.map(async ({ at, screen, theme }) => {
      const page = await openPage(browser, { screen, theme, scale: 2 });
      if (at === "home") await openHome(page, site.url);
      else {
        const query = new URLSearchParams({ at, ...Object.fromEntries(["map", "side", "round"].flatMap((k) => (values[k] ? [[k, values[k]]] : []))) });
        await openTrial(page, site.url, more ? `${query}&${more}` : String(query));
        await page.evaluate(() => document.fonts.ready);
        // The style sheet scrolls: a screen as high as all of it.
        if (at === "style" || at === "sounds" || at === "tiles") await page.setViewportSize({ ...page.viewportSize(), height: await page.evaluate(() => document.querySelector(".trial-sheet").scrollHeight) });
        // The messages of the last order come and go; the pictures are of the battle under them.
        if (at !== "stats") await page.waitForTimeout(6000);
      }
      for (const selector of values.tap) {
        await page.locator(selector).locator("visible=true").first().click({ timeout: 5000 });
        await page.waitForTimeout(700);
      }
      const name = [at, screen, ...(theme === "dark" ? [theme] : [])].join("-");
      const file = join(out, `${name}${suffix}.png`);
      // Animations at their end: a message that is only just fading would make two pictures of the same screen differ.
      await page.screenshot({ path: file, animations: "disabled", fullPage: at === "home" || at === "stats" });
      await page.context().close();
      return { name, file, at, screen };
    }),
  );
}

/** Two pictures side by side, each under its title. */
async function sideBySide(left, right, file) {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const img = (f) => `<img src="data:image/png;base64,${readFileSync(f).toString("base64")}">`;
  await page.setContent(`<body style="margin:0"><style>main{display:inline-flex;gap:32px;padding:32px;background:#fff;font:700 40px sans-serif}figure{margin:0}figcaption{margin-bottom:16px}img{display:block}</style><main><figure><figcaption>Before</figcaption>${img(left)}</figure><figure><figcaption>After</figcaption>${img(right)}</figure></main>`);
  await page.locator("main").screenshot({ path: file });
  await page.close();
}

/** Pairs of pictures on one sheet: the upright screens beside each other, the wide ones under them at half their size. */
async function sheet(pairs, file) {
  const titles = list(values.titles);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  const img = ([f, screen], i) => `<figure><figcaption>${titles[i]}</figcaption><img style="width:${SCREENS[screen].width / (SCREENS[screen].width > 500 ? 1.6 : 1)}px" src="data:image/png;base64,${readFileSync(f).toString("base64")}"></figure>`;
  const pair = ({ left, right, screen }) => `<div>${img([left, screen], 0)}${img([right, screen], 1)}</div>`;
  await page.setViewportSize({ width: 1760, height: 1000 });
  await page.setContent(`<body style="margin:0"><style>main{display:flex;flex-wrap:wrap;gap:36px 40px;width:1700px;padding:30px;background:#fff;font:600 20px sans-serif}div{display:flex;gap:16px}figure{margin:0}figcaption{margin-bottom:8px}img{display:block}</style><main>${pairs.map(pair).join("")}</main>`);
  await page.locator("main").screenshot({ path: file });
  await page.close();
}

const sites = [];
const work = mkdtempSync(join(tmpdir(), "mordaunted-shots-"));
const tree = join(work, "tree");
let status = 0;
try {
  sites.push(await serve());
  const now = await take(sites[0], "");
  if (values.before !== undefined) {
    const commit = commitBefore(values.before || undefined);
    console.log(`Before: ${git("log", "-1", "--format=%h %cs %s", commit)}`);
    checkOut(commit, tree);
    // A version whose trial version is not there yet, or does not have these moments, is shown with this one's.
    const main = join(tree, "trial/main.tsx");
    const moments = existsSync(main) ? readFileSync(main, "utf8") : "";
    if (!list(values.at).every((at) => new RegExp(`^  ${at}: "`, "m").test(moments))) cpSync(join(ROOT, "trial"), join(tree, "trial"), { recursive: true });
    sites.push(await serve(tree));
    const before = await take(sites[1], "-before");
    for (const [i, { name, file }] of now.entries()) await sideBySide(before[i].file, file, join(out, `${name}-before-after.png`));
    const same = now.filter(({ file }, i) => readFileSync(file).equals(readFileSync(before[i].file)));
    console.log(`The same, pixel for pixel: ${same.length} of ${now.length}`);
    for (const s of now) if (!same.includes(s)) console.log(`Different: ${s.name}`);
  }
  if (values.with !== undefined) {
    const others = await take(sites[0], "-with", values.with);
    for (const at of list(values.at)) await sheet(now.flatMap(({ file, screen, at: of }, i) => (of === at ? [{ left: file, right: others[i].file, screen }] : [])), join(out, `${at}-with.png`));
  }
  console.log(`${now.map((s) => s.name).join(", ")}: in ${out}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  status = 1;
} finally {
  await browser.close();
  await Promise.all(sites.map((s) => s.close()));
  if (existsSync(tree)) removeTree(tree);
  rmSync(work, { recursive: true, force: true });
}
process.exit(status);
