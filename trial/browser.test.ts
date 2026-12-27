// The game in a real browser (Chrome): `yarn test:browser`, and on every pull
// request. The other tests open the game without a screen (jsdom), where
// nothing has a size or a place. Here a player taps what is on it:
// - every moment of a battle opens on phones and on a computer, without an
//   error, with its cards and buttons in view and none on top of another;
// - an order can be given on every screen, and a whole round played;
// - units that share a hex can each be tapped, on a screen of 320 px too;
// - a battle that an older version saved opens, and the player plays on in it.
import type { Browser, Page } from "playwright-core";
import type { Saved } from "../src/game/MordauntedGame";
import { FIXTURES } from "../src/game/fixtures/sources";
import { SCREENS, launch, openPage, openTrial, serve } from "./browser.mjs";

let browser: Browser;
let site: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => {
  [browser, site] = await Promise.all([launch(), serve()]);
});
afterAll(async () => {
  await browser?.close();
  await site?.close();
});

type Screen = keyof typeof SCREENS;
const screens = Object.keys(SCREENS) as Screen[];

/** Opens a page, runs `play` in it, and fails on any error the game throws meanwhile. */
async function onPage(options: Parameters<typeof openPage>[1], play: (page: Page) => Promise<void>) {
  const page = await openPage(browser, { ...options, offline: true });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  try {
    await play(page);
    expect(errors).toEqual([]);
    expect(await page.locator(".md-crash").count()).toBe(0);
  } finally {
    await page.context().close();
  }
}

/** The battle on this device, as the game keeps it. */
const saved = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem("mordaunted:v1")!));
const orders = async (page: Page) => (await saved(page)).actions.length;

/** The buttons in the bars, on the map and in the hand that are not on the screen. */
const outOfView = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".md-game button")]
      .filter((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      .map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent!.trim(), at: b.getBoundingClientRect() }))
      // A card may stand partly below the edge: enough of it to tap must show.
      .filter(({ at }) => at.width && at.height && (at.left < -1 || at.right > innerWidth + 1 || at.top < -1 || at.top > innerHeight - 30))
      .map(({ name, at }) => `${name} (${[at.left, at.top, at.right, at.bottom].map(Math.round).join(", ")})`),
  );

/** The pairs of buttons that lie over each other (the cards of the hand may, on a small phone). */
const overlapping = (page: Page) =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll(".md-game button:not(.md-hand *)")]
      .filter((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      .map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent!.trim(), at: b.getBoundingClientRect() }));
    return all.flatMap((a, i) =>
      all
        .slice(i + 1)
        .filter((b) => Math.min(a.at.right, b.at.right) - Math.max(a.at.left, b.at.left) > 2 && Math.min(a.at.bottom, b.at.bottom) - Math.max(a.at.top, b.at.top) > 2)
        .map((b) => `${a.name} and ${b.name}`),
    );
  });

/** Taps a marked hex that nothing lies over; false when there is none. */
async function tapMarkedHex(page: Page): Promise<boolean> {
  const at = await page.evaluate(() => {
    for (const mark of document.querySelectorAll(".md-hl-move, .md-hl-attack")) {
      const { left, right, top, bottom } = mark.getBoundingClientRect();
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      if (document.elementFromPoint(x, y)?.closest("[data-hex]")) return { x, y };
    }
    return null;
  });
  if (at) await page.mouse.click(at.x, at.y);
  return !!at;
}

/** Gives one order (or bids) as a player does: a card, one of its actions, a hex where it asks for one, Confirm. Returns which. */
async function giveOrder(page: Page): Promise<string> {
  const before = await orders(page);
  const tried: string[] = [];
  for (const card of await page.locator(".md-hand [data-card]").all()) {
    await card.click();
    await page.locator(".md-opt").first().waitFor();
    // Discard last: every card can.
    for (const act of ["move", "shoot", "mark", "hold"]) {
      const option = page.locator(act === "move" ? '.md-opt[data-act="move"], .md-opt[data-tut="bid"]' : `.md-opt[data-act="${act}"]`).first();
      if (!(await option.isVisible())) continue;
      tried.push(`${await card.getAttribute("data-card")} ${act}`);
      await option.click();
      const confirm = page.locator('[data-tut="confirm"]');
      // The map slides the hexes to choose from into view first.
      for (let i = 0; i < 20 && (await orders(page)) === before; i++) {
        if (await confirm.isEnabled({ timeout: 50 }).catch(() => false)) await confirm.click();
        else await tapMarkedHex(page);
        await page.waitForTimeout(150);
      }
      if ((await orders(page)) > before) return act;
      await page.locator(".md-confirm .md-btn", { hasText: "Back" }).click();
    }
    await page.keyboard.press("Escape");
  }
  throw new Error(`No order could be given (tried: ${tried.join(", ") || "nothing"}).`);
}

/** Plays on until the player has given `n` orders and bids, and returns them; the opponent gets its time in between. */
async function playOn(page: Page, n: number): Promise<string[]> {
  const given: string[] = [];
  while (given.length < n) {
    // Pass and play: the other player takes the device.
    const handover = page.locator(".md-handover button");
    if (await handover.isVisible()) await handover.click();
    const { game, me = 0, mode } = await saved(page);
    if (game.phase === "over") break;
    if (mode !== "hotseat" && !(game.phase === "bid" ? !game.bidReady[me] : game.active === me)) {
      await page.waitForTimeout(250);
      continue;
    }
    given.push(await giveOrder(page));
  }
  return given;
}

// ---------------------------------------------------------------- the tests

// Tests that run at the same time: expect.poll has to come from the test itself.
describe.concurrent("every moment of a battle opens", () => {
  for (const at of ["bid", "wait", "orders", "foe", "computer", "tutorial"])
    for (const screen of screens)
      it(`${at}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=${at}`);
          // Cards that are being dealt come from outside the screen.
          await expect.poll(() => outOfView(page), { timeout: 5000 }).toEqual([]);
          // The guide of the tutorial lies over the battle.
          if (at !== "tutorial") expect(await overlapping(page)).toEqual([]);
        }));
});

describe.concurrent("a player gives orders", () => {
  for (const screen of screens)
    it(`against the computer, ${screen}`, () =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=computer");
        // At least one of them on the map, with a hex to choose.
        expect(await playOn(page, 2)).toContain("move");
      }));

  it("leading the Shadow", () =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=computer&side=1");
      await playOn(page, 2);
    }));

  it("in a new battle, from the camp into round 2", () =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=camp");
      await page.getByRole("button", { name: "Start skirmish" }).click();
      // A bid and three orders, and the bid of round 2.
      await playOn(page, 5);
      expect((await saved(page)).game.round).toBe(2);
    }));
});

/** The units fanned out beside their hex that a finger cannot tap: smaller than 44 px, off the screen, or under something. */
const hardToTap = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".md-fan-unit")].flatMap((b) => {
      const { left, top, width, height, right, bottom } = b.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      // The 44 px that a finger needs, round the middle of the button.
      const free = [[0, 0], [-21, -21], [21, -21], [-21, 21], [21, 21]].every(([dx, dy]) => b.contains(document.elementFromPoint(x + dx, y + dy)));
      const fits = left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
      return width >= 44 && height >= 44 && fits && free ? [] : [`${b.getAttribute("aria-label")} (${[left, top, right, bottom].map(Math.round).join(", ")})`];
    }),
  );

describe.concurrent("units on one hex can be tapped", () => {
  // The Wold in round 8 has seven units on one hex.
  for (const battle of ["map=entwash&round=2", "map=wold&round=8"])
    for (const screen of ["small", "landscape"] as const)
      it(`${battle}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=computer&${battle}`);
          const { game } = await saved(page);
          const units = game.units.filter((u) => u.hex >= 0);
          const crowds = [...new Set(units.map((u) => u.hex))].map((hex) => ({ hex, n: units.filter((u) => u.hex === hex).length })).filter(({ n }) => n > 1);
          expect(crowds.length).toBeGreaterThan(1);
          for (const { hex, n } of crowds) {
            // Not by a tap on its place: a hex may lie under the buttons on the map until the map is slid.
            await page.locator(`.md-hex[data-hex="${hex}"]`).dispatchEvent("click");
            await expect.poll(() => page.locator(".md-fan-unit").count()).toBe(n);
            await expect.poll(() => hardToTap(page)).toEqual([]);
            await page.locator(`.md-hex[data-hex="${hex}"]`).dispatchEvent("click");
            await expect.poll(() => page.locator(".md-fan-unit").count()).toBe(0);
          }
        }));

  it("the target of an attack, small", ({ expect }) =>
    onPage({ screen: "small" }, async (page) => {
      await openTrial(page, site.url, "at=computer&map=entwash&round=2");
      const before = await orders(page);
      await page.locator('.md-hand [data-card="pathB"]').click();
      await page.locator('.md-opt[data-act="shoot"]').click();
      await page.locator('.md-hex[data-hex="0"]').dispatchEvent("click");
      const units = page.locator(".md-fan-unit");
      await expect.poll(() => units.count()).toBe(4);
      await expect.poll(() => hardToTap(page)).toEqual([]);
      const target = units.nth(2);
      expect(await target.getAttribute("aria-pressed")).toBe("false");
      await target.click();
      expect(await target.getAttribute("aria-pressed")).toBe("true");
      const { game } = await saved(page);
      const third = game.units.filter((u) => u.side === 1 && u.hex === 0)[2];
      await page.locator('[data-tut="confirm"]').click();
      await expect.poll(() => orders(page)).toBeGreaterThan(before);
      expect((await saved(page)).actions[before]).toMatchObject({ act: "shoot", target: third.id });
    }));
});

describe.concurrent("a battle of an older version is played on", () => {
  for (const source of FIXTURES)
    for (const [name, battle] of source.battles.filter(([, b]) => b.game.phase !== "over" && !b.tutorial))
      it(`${source.name}: ${name}`, () =>
        onPage({ storage: { "mordaunted:v1": JSON.stringify(battle) } }, async (page) => {
          await page.goto(`${site.url}play/`);
          await page.getByRole("button", { name: /Continue/ }).click();
          await page.waitForSelector(".md-game .md-hex");
          await playOn(page, 2);
          // What was there is still the start of it.
          expect((await saved(page)).actions.slice(0, battle.actions.length)).toEqual(battle.actions);
        }));
});
