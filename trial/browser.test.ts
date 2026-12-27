// The game in a real browser (Chrome): `yarn test:browser`, and on every pull
// request. The other tests open the game without a screen (jsdom), where
// nothing has a size or a place. Here a player taps what is on it:
// - the homepage opens on phones and on a computer, by day and by night;
// - every moment of a battle opens on phones and on a computer, without an
//   error, with its cards and buttons in view and none on top of another;
// - on a phone on its side the map has the height, on a computer nothing lies over it;
// - an order can be given on every screen, and a whole round played;
// - a whole turn is played with only the keyboard, no focus gets behind a
//   popup, and it shows where it is on every ground, by day and by night;
// - a battle that an older version saved opens, and the player plays on in it.
import type { Browser, Page } from "playwright-core";
import type { Saved } from "../src/game/MordauntedGame";
import { FIXTURES } from "../src/game/fixtures/sources";
import { SCREENS, launch, openHome, openPage, openTrial, serve } from "./browser.mjs";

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

/** The buttons in the bars, on the map and in the hand that are not on the screen. (Forces beside the map is a list that scrolls.) */
const outOfView = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".md-game button:not(.md-dock-body *)")]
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

/** How much of the height of the screen the map has (0 to 1), how wide a hex is, and whether an open card lies over the map. */
const mapRoom = (page: Page) =>
  page.evaluate(() => {
    const map = document.querySelector(".md-map")!.getBoundingClientRect();
    const card = document.querySelector('.md-risen[aria-hidden="false"]')?.getBoundingClientRect();
    return {
      height: map.height / innerHeight,
      hex: document.querySelector(".md-map .md-hex polygon")!.getBoundingClientRect().width,
      covered: !!card && card.left < map.right && card.right > map.left && card.top < map.bottom && card.bottom > map.top,
    };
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

/**
 * How well the focus shows on the page as it is drawn: what its line changes there with a contrast of at least 3 to 1,
 * as a share of a line of 2 px all around it. A line that is cut off, or that lies on its own colour, does not count.
 */
async function lineAround(page: Page, at: { x: number; y: number; width: number; height: number }): Promise<number> {
  const { width, height } = page.viewportSize()!;
  const [x, y] = [Math.max(0, Math.floor(at.x - 7)), Math.max(0, Math.floor(at.y - 7))];
  const clip = { x, y, width: Math.min(width, Math.ceil(at.x + at.width + 7)) - x, height: Math.min(height, Math.ceil(at.y + at.height + 7)) - y };
  if (clip.width <= 0 || clip.height <= 0) return 0;
  const shot = async () => (await page.screenshot({ clip })).toString("base64");
  const withLine = await shot();
  const style = await page.addStyleTag({ content: ":focus-visible { outline: none !important; box-shadow: none !important; }" });
  const without = await shot();
  await style.evaluate((s) => (s as HTMLElement).remove());
  const changed = await page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
          canvas.drawImage(image, 0, 0);
          return canvas.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      const light = (d: Uint8ClampedArray, i: number) => 0.2126 * linear(d[i]) + 0.7152 * linear(d[i + 1]) + 0.0722 * linear(d[i + 2]) + 0.05;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        const [p, q] = [light(a, i), light(b, i)];
        if (Math.max(p, q) / Math.min(p, q) >= 3) n++;
      }
      return n;
    },
    [withLine, without],
  );
  return changed / (4 * (at.width + at.height));
}

/** Tab, until what has the focus fits the selector; false when it does not come there. */
async function tabTo(page: Page, selector: string, tries = 60): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await page.evaluate((s) => document.activeElement!.matches(s), selector)) return true;
    await page.keyboard.press("Tab");
  }
  return false;
}

/** The same order without a mouse or a finger: only keys, from where the focus is after the order before. */
async function giveOrderByKeys(page: Page): Promise<string> {
  const before = await orders(page);
  const given = () => page.waitForFunction((n) => JSON.parse(localStorage.getItem("mordaunted:v1")!).actions.length > n, before, { timeout: 5000 });
  /** The focus goes along with each choice by itself: no Tab is needed for that. */
  const goesTo = (selector: string) => page.waitForFunction((s) => document.activeElement!.matches(s), selector, { timeout: 5000 });
  const cards = await page.locator(".md-hand [aria-pressed]").count();
  for (let n = 0; n < cards; n++) {
    expect(await tabTo(page, `.md-hand [data-id="${await page.locator(".md-hand [aria-pressed]").nth(n).getAttribute("data-id")}"]`)).toBe(true);
    await page.keyboard.press("Enter");
    await goesTo(".md-opt");
    if (await page.evaluate(() => document.activeElement!.matches('[data-tut="bid"]'))) {
      await page.keyboard.press("Enter");
      await given();
      return "bid";
    }
    // An order that asks for a hex, if this card has one: its last hex, by the arrow keys, and Confirm.
    if (await page.locator('.md-opt[data-act="move"]:not(.md-opt-off)').count()) {
      expect(await tabTo(page, '.md-opt[data-act="move"]:not(.md-opt-off)')).toBe(true);
      await page.keyboard.press("Enter");
      await goesTo("[data-pick]");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await goesTo('[data-pick][aria-pressed="true"]');
      expect(await tabTo(page, '[data-tut="confirm"]')).toBe(true);
      await page.keyboard.press("Enter");
      await given();
      return "move";
    }
    // Back to the card in the hand, and on to the next one.
    await page.keyboard.press("Escape");
    await goesTo(".md-hand [data-id]");
  }
  // None can move: discard one.
  await page.keyboard.press("Enter");
  await goesTo(".md-opt");
  expect(await tabTo(page, '.md-opt[data-act="hold"]')).toBe(true);
  await page.keyboard.press("Enter");
  if ((await orders(page)) === before && (await tabTo(page, '[data-tut="confirm"]', 12))) await page.keyboard.press("Enter");
  await given();
  return "hold";
}

/** Plays on until the player has given `n` orders and bids, and returns them; the opponent gets its time in between. */
async function playOn(page: Page, n: number, give = giveOrder): Promise<string[]> {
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
    given.push(await give(page));
  }
  return given;
}

// ---------------------------------------------------------------- the tests

// Tests that run at the same time: expect.poll has to come from the test itself.
describe.concurrent("every moment of a battle opens", () => {
  for (const at of ["bid", "wait", "orders", "foe", "computer", "tutorial", "end", "lost", "rematch"])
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

describe.concurrent("the end of a battle", () => {
  for (const screen of screens)
    it(`leaves the battlefield in view, closes and opens again, ${screen}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=lost");
        /** The hexes that are not wholly on the map, or lie under the end screen. */
        const hidden = () =>
          page.evaluate(() => {
            const map = document.querySelector(".md-map")!.getBoundingClientRect();
            return [...document.querySelectorAll("[data-hex]")]
              .filter((hex) => {
                const at = hex.getBoundingClientRect();
                return at.left < map.left - 2 || at.right > map.right + 2 || at.top < map.top - 2 || at.bottom > map.bottom + 2;
              })
              .map((hex) => hex.getAttribute("data-hex"));
          });
        await expect.poll(hidden, { timeout: 5000 }).toEqual([]);
        await page.locator(".be-close").click();
        await expect.poll(() => page.locator(".be").count()).toBe(0);
        // The hand and the buttons of the map are back.
        expect(await overlapping(page)).toEqual([]);
        await page.locator(".sb-open").click();
        await page.locator(".be").waitFor();
        await page.getByRole("button", { name: "Last order in History" }).click();
        await page.locator(".st-history").waitFor();
      }));
});

// What belongs to the battle comes over the map in a sheet (Sheet.tsx), each with the same head.
describe.concurrent("the sheets of a battle", () => {
  for (const screen of screens)
    it(`look alike, open one at a time and leave the order as it was, ${screen}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=orders");
        const open = page.locator('.md-main > .md-slide:not([aria-hidden="true"]) > .md-sheet');
        const openers = { Discard: '[data-pile="discard"]', Details: ".md-info-btn", Forces: ".md-forces-btn", Chat: ".md-chat-btn" };
        const heads: Record<string, number> = {};
        for (const [title, opener] of Object.entries(openers)) {
          // On a wide screen Forces and the chat stand beside the map.
          if (screen.startsWith("desktop") && (title === "Forces" || title === "Chat")) continue;
          // From here on a card is chosen for an order (on a wide screen it lies over the piles).
          if (title === "Details") await page.locator(".md-hand [data-card]").first().click();
          await page.locator(opener).filter({ visible: true }).first().click();
          await expect.poll(() => open.count()).toBe(1);
          if (title !== "Details") expect(await open.locator("h2").textContent()).toContain(title);
          // Its cross, and in the chat Send, are in sight once it has slid up.
          await expect.poll(() => outOfView(page), { timeout: 3000 }).not.toContainEqual(expect.stringMatching(/^(Close|Send) /));
          if (title === "Chat") {
            const foot = () => open.locator(".md-chat-form input").evaluate((field) => field.getBoundingClientRect().bottom - innerHeight);
            await expect.poll(foot, { timeout: 3000 }).toBeLessThanOrEqual(0);
          }
          heads[title] = Math.round((await open.locator("header").boundingBox())!.height);
          await open.getByRole("button", { name: "Close" }).click();
          await expect.poll(() => open.count()).toBe(0);
          // The card chosen for an order is there again.
          if (title !== "Discard") await page.locator(".md-risen-up .md-opt").first().waitFor();
        }
        expect(heads).toEqual(Object.fromEntries(Object.keys(heads).map((title) => [title, heads.Discard])));
      }));
});

// On its side a phone has little height: the bars and the hand stand beside the map, on the widest battlefield too.
describe.concurrent("a phone on its side leaves the height to the map", () => {
  for (const screen of screens.filter((s) => s.startsWith("landscape")))
    for (const map of ["osgiliath", "crossroads", "minastirith"])
      it(`${map}, ${screen}`, () =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=orders&map=${map}`);
          const card = page.locator(".md-hand [data-card]").first();
          await card.click();
          await page.locator(".md-risen-up .md-opt").first().waitFor();
          const { height, hex, covered } = await mapRoom(page);
          expect(height).toBeGreaterThanOrEqual(0.75);
          expect(hex).toBeGreaterThanOrEqual(48);
          expect(covered).toBe(false);
          // Every action of the card can be tapped without scrolling it.
          expect(await outOfView(page)).toEqual([]);
        }));
});

/** On a computer: the hexes that are not whole in sight on the map, and what lies over the map or beside it that should not. */
const onTheDesk = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const map = box(document.querySelector(".md-main")!);
    const inMap = (r: DOMRect) => r.left > map.left - 1 && r.right < map.right + 1 && r.top > map.top - 1 && r.bottom < map.bottom + 1;
    const cards = [...document.querySelectorAll(".md-hand .md-card")].map(box);
    const open = document.querySelector('.md-risen[aria-hidden="false"]');
    return {
      messages: document.querySelectorAll(".md-banner .tt").length,
      overMap: [...document.querySelectorAll(".md-banner .tt")].filter((t) => box(t).bottom > map.top + 1).length,
      hidden: [...document.querySelectorAll(".md-map .md-hex polygon")].filter((h) => !inMap(box(h))).length,
      /** How far the middle of the hand is from that of the map. */
      aside: Math.abs((cards[0].left + cards.at(-1)!.right) / 2 - (map.left + map.right) / 2),
      open: open && { left: box(open).left - map.left, right: map.right - box(open).right },
      /** The cards of the hand that the open one lies over. */
      covered: open ? [...document.querySelectorAll(".md-hand .md-card:not(.md-card-sel)")].map(box).filter((c) => c.right > box(open).left + 1 && c.left < box(open).right - 1).length : 0,
    };
  });

// A computer has the room: nothing has to lie over anything else.
describe.concurrent("a computer has a place for everything", () => {
  for (const screen of screens.filter((s) => s.startsWith("desktop")))
    for (const map of ["osgiliath", "crossroads", "helmsdeep"])
      it(`${map}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=computer&map=${map}`);
          // The message of the last order is above the map, and the hand in the middle under it.
          const first = await onTheDesk(page);
          expect(first).toMatchObject({ overMap: 0, hidden: 0 });
          expect(first.messages).toBeGreaterThan(0);
          expect(first.aside).toBeLessThan(2);
          for (const card of await page.locator(".md-hand [data-card]").all()) {
            await card.click();
            await page.locator(".md-risen-up .md-opt").first().waitFor();
            // The open card stays over the map's column, and every other card can still be tapped.
            const { open, covered } = await onTheDesk(page);
            expect(open!.left).toBeGreaterThanOrEqual(0);
            expect(open!.right).toBeGreaterThanOrEqual(0);
            expect(covered).toBe(0);
          }
          // Back in the hand, or played: the map lies again where it was.
          await page.keyboard.press("Escape");
          await expect.poll(async () => (await onTheDesk(page)).hidden, { timeout: 3000 }).toBe(0);
          await giveOrder(page);
          await expect.poll(async () => (await onTheDesk(page)).hidden, { timeout: 5000 }).toBe(0);
          expect((await onTheDesk(page)).overMap).toBe(0);
        }));
});

describe.concurrent("the homepage opens", () => {
  for (const screen of screens)
    for (const theme of ["light", "dark"] as const)
      it(`${screen}, ${theme}`, ({ expect }) =>
        onPage({ screen, theme }, async (page) => {
          const elsewhere: string[] = [];
          page.on("request", (r) => new URL(r.url()).hostname === "localhost" || elsewhere.push(r.url()));
          await openHome(page, site.url);
          // The board and the ways to play are in view at once, and nothing sticks out to the side.
          const { width, height } = SCREENS[screen];
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
          for (const card of await page.locator(".hn-card").all()) {
            const at = (await card.boundingBox())!;
            expect(at.x).toBeGreaterThanOrEqual(0);
            expect(at.x + at.width).toBeLessThanOrEqual(width);
            expect(at.y + at.height).toBeLessThanOrEqual(Math.max(height, 400));
          }
          // The strip: four pictures, each with its words, all of it on the page.
          const steps = await page.locator(".md-strip li").all();
          expect(steps).toHaveLength(4);
          for (const step of steps) {
            const words = (await step.locator("p").boundingBox())!;
            expect(words.width).toBeGreaterThan(120);
            expect(words.x + words.width).toBeLessThanOrEqual(width);
          }
          // Everything it needs is part of the site.
          expect(elsewhere).toEqual([]);
        }));
});

describe.concurrent("the camp", () => {
  for (const screen of screens)
    it(`has the start of a battle in sight without scrolling, ${screen}`, () =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=camp");
        const asked: string[][] = [];
        for (const [tab, name] of [["skirmish", "Start skirmish"], ["online", "Create invite"]]) {
          await page.locator(`#md-camp-${tab}`).click();
          const button = (await page.getByRole("button", { name }).boundingBox())!;
          const { width, height } = page.viewportSize()!;
          expect(button.x).toBeGreaterThanOrEqual(0);
          expect(button.x + button.width).toBeLessThanOrEqual(width);
          expect(button.y + button.height).toBeLessThanOrEqual(height);
          // Nothing is wider than the screen, and the line above the button is whole.
          expect(await page.evaluate(() => [".md-camp-page", ".md-start-line span"].filter((s) => document.querySelector(s)!.scrollWidth > document.querySelector(s)!.clientWidth))).toEqual([]);
          asked.push(await page.locator(".md-camp-opts h3").allTextContents());
        }
        // Both tabs ask the same things in the same order.
        const both = ["Battlefield", "Your army", "Opponent", "Reinforcements", "Control rule"];
        for (const heads of asked) expect(heads.filter((h) => both.includes(h))).toEqual(both);
      }));

  it("starts an online battle, and remembers how", () =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=camp");
      await page.locator("#md-camp-online").click();
      for (const pick of ["Async", "Anyone", "Shadow"]) await page.getByRole("button", { name: pick, exact: true }).click();
      await page.getByRole("button", { name: "To the waiting room" }).click();
      await page.getByRole("button", { name: "Back to your battles" }).click();
      await page.locator("#md-camp-online").click();
      expect(await page.locator(".md-start").innerText()).toMatch(/Shadow · Async\s+To the waiting room/);
    }));
});

describe.concurrent("the style sheet shows every colour and fits", () => {
  for (const screen of screens)
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=style");
        await expect.poll(() => page.locator(".trial-colours figure").count()).toBeGreaterThan(60);
        expect(await page.evaluate(() => document.querySelector(".trial-sheet")!.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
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

describe.concurrent("only the keyboard", () => {
  for (const screen of screens)
    it(`plays a turn against the computer from the bid to the last order, ${screen}`, () =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=computer");
        // First the orders that are left in this round; then a whole one, and the bid after it shows that it is over.
        const given: string[] = [];
        while (given.filter((g) => g === "bid").length < 2) given.push(...(await playOn(page, 1, giveOrderByKeys)));
        expect(given.length - given.indexOf("bid")).toBe(5);
        expect(given).toContain("move");
      }));

  it("starts a battle in the camp, and bids", () =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=camp");
      expect(await tabTo(page, "#md-camp-skirmish")).toBe(true);
      await page.keyboard.press("Enter");
      expect(await tabTo(page, ".md-start .md-primary")).toBe(true);
      await page.keyboard.press("Enter");
      await page.waitForSelector(".md-game .md-hand [data-id]");
      expect(await playOn(page, 1, giveOrderByKeys)).toEqual(["bid"]);
    }));

  /** What opens over the battle, by the button it opens with (one after the other), and the moment it is there. */
  const OVER: [name: string, at: string, buttons: string[], only?: Screen[]][] = [
    ["the menu", "orders", [".md-menu-btn"]],
    ["Settings", "orders", [".md-menu-btn", ".md-menu button:nth-child(2)"]],
    ["the rulebook", "orders", ['[data-tut="rulebook"]']],
    ["about the score", "orders", [".md-score-btn"]],
    ["the discard pile", "orders", [".md-cardpile-discard"]],
    ["Details of a card", "orders", [".md-hand [data-id]", ".md-info-btn"]],
    ["Forces", "orders", [".md-forces-btn"], ["phone", "landscape"]],
    ["the chat", "foe", [".md-chat-btn"], ["phone", "landscape"]],
  ];
  for (const [name, at, buttons, only = ["phone", "desktop"] as Screen[]] of OVER)
    for (const screen of only)
      it(`never comes behind ${name}, ${screen}`, () =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=${at}`);
          for (const button of buttons) {
            expect(await tabTo(page, button), button).toBe(true);
            await page.keyboard.press("Enter");
          }
          const open = '[aria-modal="true"]:not([aria-hidden="true"])';
          const inside = () => page.evaluate((s) => !!document.activeElement!.closest(s), open);
          await expect.poll(inside, { timeout: 5000 }).toBe(true);
          const stops = await page.locator(`${open} :is(button, input, summary)`).count();
          for (const key of ["Tab", "Shift+Tab"])
            for (let i = 0; i < Math.min(stops, 25) + 2; i++) {
              await page.keyboard.press(key);
              expect(await inside(), `${key} ${i + 1}`).toBe(true);
            }
          await page.keyboard.press("Escape");
          await expect.poll(() => page.locator(open).count(), { timeout: 5000 }).toBe(0);
          // Back at the button that opened it (Settings: the menu's, which made way for it).
          expect(await page.evaluate((b) => b.some((s) => document.activeElement!.matches(s)), buttons)).toBe(true);
        }));

  it("comes back to the unit in Forces whose Details it read", ({ expect }) =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=orders");
      expect(await tabTo(page, ".md-forces-btn")).toBe(true);
      await page.keyboard.press("Enter");
      expect(await tabTo(page, "li:nth-child(3) .md-force-name, tr:nth-child(3) .md-force-name")).toBe(true);
      const at = () => page.evaluate(() => document.activeElement!.textContent);
      const unit = await at();
      await page.keyboard.press("Enter");
      await page.locator(".md-slide-open .md-info, .md-slide-open [class*=info]").first().waitFor();
      expect(await at()).not.toBe(unit);
      await page.keyboard.press("Escape");
      await expect.poll(at, { timeout: 5000 }).toBe(unit);
    }));

  for (const theme of ["light", "dark"] as const)
    for (const [name, at, ...taps] of [["the battle", "orders"], ["an open card", "orders", ".md-hand [data-id]"], ["the camp", "camp"], ["the menu", "computer", ".md-menu-btn"], ["the tutorial", "tutorial"]])
      it(`shows where it is in ${name}, ${theme}`, () =>
        onPage({ theme }, async (page) => {
          await page.emulateMedia({ reducedMotion: "reduce" });
          await openTrial(page, site.url, `at=${at}`);
          for (const tap of taps) await page.locator(tap).first().click();
          await page.waitForTimeout(500);
          const faint: string[] = [];
          const seen = new Set<string>();
          for (let i = 0; i < 40; i++) {
            await page.keyboard.press("Tab");
            const stop = await page.evaluate((i) => {
              const el = document.activeElement as HTMLElement;
              if (el === document.body) return null;
              el.dataset.stop ??= String(i);
              const { x, y, width, height } = el.getBoundingClientRect();
              return { id: el.dataset.stop, name: (el.getAttribute("aria-label") ?? el.textContent!).trim().slice(0, 40), x, y, width, height };
            }, i);
            if (!stop) continue;
            if (seen.has(stop.id)) break;
            seen.add(stop.id);
            const share = await lineAround(page, stop);
            if (share < 0.4) faint.push(`${stop.name}: ${share.toFixed(2)}`);
          }
          expect(seen.size).toBeGreaterThan(4);
          expect(faint).toEqual([]);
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
