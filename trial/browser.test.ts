// The game in a real browser (Chrome): `yarn test:browser`, and on every pull
// request. The other tests open the game without a screen (jsdom), where
// nothing has a size or a place. Here a player taps what is on it:
// - the homepage opens on phones and on a computer, by day and by night;
// - every moment of a battle opens on phones and on a computer, without an
//   error, with its cards and buttons in view and none on top of another;
// - on a phone on its side the map has the height, on a computer nothing lies over it;
// - an order can be given on every screen, and a whole round played;
// - units that share a hex can each be tapped, on a screen of 320 px too;
// - a battle that an older version saved opens, and the player plays on in it.
import type { Browser, Page } from "playwright-core";
import type { Saved } from "../src/game/MordauntedGame";
import { TERRAIN } from "../src/game/engine/data";
import { FIXTURES } from "../src/game/fixtures/sources";
import { SCREENS, launch, openHome, openPage, openTrial, serve } from "./browser.mjs";
// On GitHub each of several machines runs a part of these tests: `it` is a test of this machine's part.
import { describe, it, share } from "./part";

let browser: Browser;
let site: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => {
  if (share()) console.log(`The game in a browser, ${share()}.`);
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

/**
 * Stops the clock of the page. Playwright stops a clock at a time, and not at one that has passed, so this asks for a
 * moment from now. A busy browser may answer later than that: the clock then stands still where it was, and the time it
 * shows there can be asked for. Should it not stand still, a moment further ahead each time.
 */
async function stopClock(page: Page) {
  for (const ahead of [250, 0, 500, 1000, 2000])
    try {
      return await page.clock.pauseAt((await page.evaluate(() => Date.now())) + ahead);
    } catch (e) {
      if (ahead === 2000 || !String(e).includes("to the past")) throw e;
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
      // Forces scrolls in its column where the screen is too low for the longest armies. The reserves lie on the table
      // beside the board, out of sight until the map is brought to them.
      .filter((b) => !b.closest(".md-forces, .md-beside"))
      .map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent!.trim(), at: b.getBoundingClientRect() }))
      // A card may stand partly below the edge: enough of it to tap must show.
      .filter(({ at }) => at.width && at.height && (at.left < -1 || at.right > innerWidth + 1 || at.top < -1 || at.top > innerHeight - 30))
      .map(({ name, at }) => `${name} (${[at.left, at.top, at.right, at.bottom].map(Math.round).join(", ")})`),
  );

/** The pairs of buttons that lie over each other (the cards of the hand may, on a small phone). */
const overlapping = (page: Page) =>
  page.evaluate(() => {
    // (A row of Forces that is scrolled out of its column lies under nothing: it is not on screen. The reserves lie on
    // the table as the board does: what stands over the map stands over them.)
    const all = [...document.querySelectorAll(".md-game button:not(.md-hand *, .md-forces *, .md-beside *)")]
      .filter((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      .map((b) => {
        const { left, top, right, bottom } = b.getBoundingClientRect();
        // The piles hang from under the bar: what the map cuts off of them is not there.
        const cut = b.closest(".md-main")?.getBoundingClientRect();
        return { name: b.getAttribute("aria-label") ?? b.textContent!.trim(), at: { left, right, top: Math.max(top, cut?.top ?? top), bottom } };
      });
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

/**
 * Puts the open sheet away by its cross, once the sheet has slid up and lies still. A tap on a cross that still moves
 * is tried again, and from the second try on the browser first scrolls the cross to another place in its box: the
 * table, which is larger than its box when the map is near, scrolls along, and the map lies elsewhere from then on.
 * On a busy machine a sheet can be that late.
 */
async function closeSheet(page: Page) {
  const cross = page.locator(".md-slide-open").getByRole("button", { name: "Close" });
  await cross.evaluate(async (cross) => {
    let [was, same] = ["", 0];
    while (same < 3) {
      await new Promise(requestAnimationFrame);
      const { left, top, right, bottom } = cross.getBoundingClientRect();
      const now = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight ? `${left} ${top}` : "";
      same = now && now === was ? same + 1 : 0;
      was = now;
    }
  });
  await cross.click();
}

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
  const confirm = page.locator('[data-tut="confirm"]');
  /** Taps the hexes to choose from and Confirm, until the order is given. */
  const giveIt = async () => {
    // The map slides the hexes to choose from into view first.
    for (let i = 0; i < 20 && (await orders(page)) === before; i++) {
      if (await confirm.isEnabled({ timeout: 50 }).catch(() => false)) await confirm.click();
      else await tapMarkedHex(page);
      await page.waitForTimeout(150);
    }
    return (await orders(page)) > before;
  };
  // A routed unit is driven back first, also with no card left in the hand.
  if ((await saved(page)).game.retreat?.length) {
    if (await giveIt()) return "drive back";
    tried.push("drive back");
  }
  for (const card of await page.locator(".md-hand [data-card]").all()) {
    await card.click();
    await page.locator(".md-opt").first().waitFor();
    // Discard last: every card can.
    for (const act of ["move", "shoot", "mark", "hold"]) {
      const option = page.locator(act === "move" ? '.md-opt[data-act="move"], .md-opt[data-tut="bid"]' : `.md-opt[data-act="${act}"]`).first();
      if (!(await option.isVisible())) continue;
      tried.push(`${await card.getAttribute("data-card")} ${act}`);
      await option.click();
      if (await giveIt()) return act;
      await page.locator(".md-order-top .md-btn").click();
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
  for (const at of ["bid", "wait", "orders", "foe", "away", "computer", "rouse", "banner", "reserve", "joins", "pinned", "played", "dice", "supply", "round", "reshuffle", "tutorial", "end", "lost", "rematch"])
    for (const screen of screens)
      it(`${at}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=${at}`);
          // The card of the attack is open over the map until its dice are thrown, and then slides away.
          if (at === "dice") {
            await page.locator(".md-throw").waitFor();
            await expect.poll(() => page.locator("button", { hasText: /^Back$/ }).count(), { timeout: 5000 }).toBe(0);
          }
          // Cards that are being dealt come from outside the screen.
          await expect.poll(() => outOfView(page), { timeout: 5000 }).toEqual([]);
          // The guide of the tutorial lies over the battle, and a card that is open over the hand and the foot of the map.
          if (!["tutorial", "rouse", "banner", "reserve", "joins", "round", "reshuffle"].includes(at)) expect(await overlapping(page)).toEqual([]);
        }));
});

describe.concurrent("the dice of an attack", () => {
  for (const screen of screens)
    for (const [dice, count] of [["1", 1], ["4", 4]] as const)
      it(`lie side by side in sight, clear of the message, the buttons and the target: ${count}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=dice&dice=${dice}`);
          await page.locator(".md-throw").waitFor();
          await expect.poll(() => page.locator(".md-throw-row .md-die-rolls").count(), { timeout: 5000 }).toBe(0);
          expect(await page.locator(".md-throw-row .md-die").count()).toBe(count);
          // The hit is still landing, and the map makes room.
          await page.waitForTimeout(700);
          const [target] = (await saved(page)).game.events.flatMap((e) => (e.kind === "attack" ? [e.to] : []));
          const over = await page.evaluate((target) => {
            const at = (e: Element) => e.getBoundingClientRect();
            const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
            const dice = [...document.querySelectorAll(".md-throw-row .md-die")];
            // (The reserves beside the board are part of the table: where the map draws back for an attack, they come into sight.)
            const beside = [...document.querySelectorAll(`.md-banner .tt, .md-throw small, .md-main button:not(.md-beside *), .md-top, .md-bottom, .md-hex[data-hex="${target}"]`)];
            const outside = dice.filter((d) => at(d).left < 0 || at(d).right > innerWidth || at(d).top < 0);
            return [...outside.map(() => "off the screen"), ...dice.flatMap((d, i) => [...beside, ...dice.slice(i + 1)].filter((b) => (b as HTMLElement).checkVisibility({ visibilityProperty: true }) && meets(at(d), at(b))).map((b) => b.getAttribute("class")))];
          }, target);
          expect(over).toEqual([]);
        }));
});

// A card that a hit takes from the hand leaves it as the attack lands, and flies from there to its unit; what the enemy takes from
// its reserve falls onto its discard pile, and counts as it lands.
describe.concurrent("a card comes from where it lay", () => {
  for (const screen of screens) {
    it(`out of the hand to the unit that is hit, ${screen}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        // By a clock of the test's own, from when the battle is on screen: a busy browser can take longer over one
        // frame than the card is on its way, and would never show it.
        await page.clock.install();
        await openTrial(page, site.url, "at=dice&dice=hand");
        await stopClock(page);
        const look = () =>
          page.evaluate(async () => {
            // Once the game has drawn what the last step led to.
            await new Promise((done) => {
              const { port1, port2 } = new MessageChannel();
              port1.onmessage = done;
              port2.postMessage(0);
            });
            const middle = (e: Element) => (({ left, top, width, height }) => [left + width / 2, top + height / 2])(e.getBoundingClientRect());
            const card = document.querySelector(".md-hit-card");
            return { card: card && middle(card), hand: [...document.querySelectorAll(".md-hand [data-id]")].map((e) => ({ id: e.getAttribute("data-id")!, at: middle(e) })) };
          });
        let was = await look();
        let now = was;
        /** Where it is seen on its way. */
        const way: number[][] = [];
        for (let ms = 0; ms < 10_000 && (now.card || now.hand.length === was.hand.length); ms += 25) {
          if (!way.length) was = now;
          await page.clock.runFor(25);
          now = await look();
          if (now.card) way.push(now.card);
        }
        const from = was.hand.find((c) => !now.hand.some((d) => d.id === c.id))!.at;
        const hand = [was.hand.length, now.hand.length];
        expect(way.length).toBeGreaterThan(5);
        expect(hand[1]).toBe(hand[0] - 1);
        // From its place in the hand straight to its unit.
        const e = (await saved(page)).game.events.find((e) => e.kind === "attack" && e.result === "hit");
        const hex = (await page.locator(`.md-hex[data-hex="${e?.kind === "attack" ? e.to : -1}"]`).first().boundingBox())!;
        const to = [hex.x + hex.width / 2, hex.y + hex.height / 2];
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const done = way.map(([x, y]) => ((x - from[0]) * (to[0] - from[0]) + (y - from[1]) * (to[1] - from[1])) / long ** 2);
        const aside = way.map(([x, y]) => Math.abs((x - from[0]) * (to[1] - from[1]) - (y - from[1]) * (to[0] - from[0])) / long);
        expect(done).toEqual([...done].sort((a, b) => a - b));
        expect(done[0]).toBeLessThan(0.6);
        expect(Math.max(...aside)).toBeLessThan(hex.height * 1.5);
      }));

    it(`from the enemy's reserve onto its discard pile, one by one, ${screen}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=supply");
        const { seen, off } = await page.evaluate(async () => {
          const frame = () => new Promise((r) => requestAnimationFrame(r));
          const falls = () => document.querySelectorAll(".md-foe-falls");
          const state = () => `${document.querySelector(".md-foe-discard b")!.textContent} ${falls().length}`;
          while (!falls().length) await frame();
          const seen = [state()];
          // At the end it lies as the top card of the pile does.
          const [way] = falls()[0].getAnimations();
          const now = way.currentTime;
          way.currentTime = Number(way.effect!.getComputedTiming().endTime) - 0.01;
          const [a, b] = [falls()[0], document.querySelector(".md-foe-discard > i > span:last-child")!].map((e) => e.getBoundingClientRect());
          const off = Math.max(...(["left", "top", "right", "bottom"] as const).map((s) => Math.abs(a[s] - b[s])));
          way.currentTime = now;
          while (falls().length) {
            await frame();
            if (seen.at(-1) !== state()) seen.push(state());
          }
          return { seen, off };
        });
        const [n, falls] = seen[0].split(" ").map(Number);
        expect(falls).toBeGreaterThan(1);
        expect(seen).toEqual(Array.from({ length: falls + 1 }, (_, i) => `${n + i} ${falls - i}`));
        expect(off).toBeLessThan(1.5);
      }));
  }
});

describe.concurrent("a pinned side", () => {
  for (const screen of screens)
    for (const side of [0, 1])
      it(`has the word over its score, clear of everything beside it, and a tap explains it, ${screen}, against side ${1 - side}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=pinned&map=walledtown&side=${side}`);
          const word = page.locator(".md-pinned-tag");
          await word.waitFor();
          await page.evaluate(() => Promise.all([document.fonts.ready, ...document.querySelector(".md-pinned-tag")!.getAnimations().map((a) => a.finished)]));
          const { off, over } = await page.evaluate(() => {
            const at = (e: Element) => e.getBoundingClientRect();
            const word = at(document.querySelector(".md-pinned-tag")!);
            const round = at(document.querySelector(".md-step-round > small")!);
            const beside = [...document.querySelectorAll(".md-step-round, .md-init-btn, .md-top .md-icon")].filter((e) => {
              const b = at(e);
              return b.left < word.right && b.right > word.left && b.top < word.bottom && b.bottom > word.top;
            });
            return { off: Math.abs(word.bottom - round.bottom), over: beside.map((e) => e.className) };
          });
          expect(over).toEqual([]);
          expect(off).toBeLessThanOrEqual(1.5);
          await word.click();
          await page.locator(".md-modal").getByText("A pinned side plays on").waitFor();
          expect(await page.locator(".md-modal").getByText("victory points of 10").count()).toBe(1);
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
        const openers = { Forces: ".md-forces-btn", Chat: ".md-chat-btn", Discard: '[data-pile="discard"]', Details: ".md-info-btn" };
        const heads: Record<string, number> = {};
        for (const [title, opener] of Object.entries(openers)) {
          // On a wide screen Forces and the chat stand beside the map.
          if (screen.startsWith("desktop") && (title === "Forces" || title === "Chat")) continue;
          // From here on a card is chosen for an order. (On a phone held upright it takes the place of the buttons on the map.)
          if (title === "Discard") await page.locator(".md-hand [data-card]").first().click();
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
          if (title === "Discard" || title === "Details") await page.locator(".md-risen-up .md-opt").first().waitFor();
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

/** How many hexes have their middle under a card pile of either side, and whether the whole battlefield is in the map's box. */
const underPiles = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const map = box(document.querySelector(".md-map")!);
    const piles = [...document.querySelectorAll(".md-map-piles i, .md-map-piles b, .md-foe-pile > i, .md-foe-pile > b, .md-foe-played .md-small")].map(box).filter((r) => r.width);
    const hexes = [...document.querySelectorAll(".md-map .md-hex")].map(box);
    return {
      piles: piles.length > 0,
      under: hexes.filter((r) => {
        const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
        return piles.some((p) => x > p.left && x < p.right && y > p.top && y < p.bottom);
      }).length,
      whole: hexes.every((r) => r.top >= map.top && r.bottom <= map.bottom),
    };
  });

// On a phone the piles lie at the head of the map, and the buttons down its right side: the battlefield moves aside for them into the room there is.
describe.concurrent("the card piles lie beside the battlefield on a phone", () => {
  for (const screen of ["small", "phone"] as const)
    for (const map of ["osgiliath", "helmsdeep", "wold"])
      it(`${map}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=orders&map=${map}`);
          const clear = () => expect.poll(() => underPiles(page), { timeout: 5000 }).toEqual({ piles: true, under: 0, whole: true });
          await clear();
          // Zoomed in and shown whole again, or turned round, it lies there too.
          await page.locator(".md-map").hover();
          await page.mouse.wheel(0, -400);
          const whole = page.getByRole("button", { name: "Show whole map" });
          await whole.click({ timeout: 5000 });
          await clear();
          await page.locator(".md-map-turn").click({ timeout: 5000 });
          await clear();
          expect(await whole.isDisabled()).toBe(true);
        }));
});

/** The buttons on the map that are in sight: their sizes and right edges, what they say, and whether one lies over another, off the map or under a message. */
const mapButtons = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    // From the top down.
    const buttons = [...document.querySelectorAll<HTMLElement>(".md-tools button, .md-zoom button")].filter((b) => b.checkVisibility({ visibilityProperty: true })).sort((a, b) => box(a).top - box(b).top);
    const boxes = buttons.map(box);
    const main = box(document.querySelector(".md-main")!);
    const messages = [...document.querySelectorAll(".md-banner .tt")].map(box);
    const round = (n: number) => Math.round(n);
    return {
      buttons: buttons.length,
      own: buttons.filter((b) => b.closest(".md-tools")).length,
      sizes: [...new Set(boxes.map((b) => `${round(b.width)}x${round(b.height)}`))],
      rights: [...new Set(boxes.map((b) => round(main.right - b.right)))],
      // Forces, History and Chat stand above the map's own, in one column to the foot of the map.
      order: buttons.map((b) => (b.closest(".md-tools") ? "tools" : "zoom")).join(" ").replace(/(\w+)( \1)+/g, "$1"),
      foot: round(box(document.querySelector(".md-map")!).bottom - Math.max(...boxes.map((b) => b.bottom))),
      words: buttons.map((b) => b.textContent!.trim()).join(""),
      named: buttons.filter((b) => b.getAttribute("aria-label") && b.title).length,
      over: boxes.filter((b, i) => boxes.some((c, j) => j > i && meets(b, c))).length,
      off: boxes.filter((b) => b.top < main.top || b.bottom > main.bottom || b.right > main.right).length,
      messages: messages.length,
      under: boxes.filter((b) => messages.some((m) => meets(m, b))).length,
    };
  });

describe.concurrent("the buttons on the map stand in one column at its bottom right, all as large and without words, in a battle as in History", () => {
  const PHONES: [name: string, width: number, height: number, size: number][] = [["320", 320, 568, 36], ["360", 360, 640, 40], ["390", 390, 760, 40], ["780 on its side", 780, 360, 40], ["568 on its side", 568, 320, 35]];
  for (const [name, width, height, size] of PHONES)
    it(name, ({ expect }) =>
      onPage({ screen: "phone" }, async (page) => {
        await page.setViewportSize({ width, height });
        await openTrial(page, site.url, "at=orders");
        // The message on who goes first, with its two cards, is the widest there is.
        await page.locator(".md-banner .tt-cards").first().waitFor();
        const column = { sizes: [`${size}x${size}`], rights: [8], foot: 8, words: "", over: 0, off: 0, under: 0 };
        const battle = await mapButtons(page);
        // Forces, History and Chat; the compass, the 3D table and the whole map.
        expect(battle).toMatchObject({ ...column, buttons: 6, own: 3, named: 6, order: "tools zoom" });
        expect(battle.messages).toBeGreaterThan(0);
        await page.getByRole("button", { name: "History" }).click();
        await page.getByRole("button", { name: "Timeline" }).waitFor();
        // Forces, Timeline, Log and Chat: the map's own are not shown there.
        expect(await mapButtons(page)).toMatchObject({ ...column, buttons: 4, own: 4, named: 4, order: "tools" });
      }));
});

// The reserves of both sides lie on the table beside the board, as in the board game: out of sight on the whole map, and
// the map goes to them: by a tap on the cards that stick out at their edge, by a swipe from that edge, and by hand as to
// any part of the table. The Alliance's lies left and the Shadow's right, as their scores and piles stand: the player of
// the trial version leads the Alliance.
describe.concurrent("the reserves lie on the table beside the board", () => {
  /**
   * How much of the width of each reserve is in sight (0 to 100), where the map lies, which reserve it has been brought
   * to (told by what stands at the edges), and how many stacks and names of the two lie under a pile, a button or what
   * stands at an edge.
   */
  const table = (page: Page) =>
    page.evaluate(() => {
      const at = (e: Element) => e.getBoundingClientRect();
      // What is in sight of the table: on a phone on its side more than the map's own box.
      const main = at(document.querySelector(".md-main")!);
      const wide = (side: string) => {
        const r = at(document.querySelector(`.md-beside[data-seat="${side}"]`)!);
        return Math.min(r.bottom, main.bottom) > Math.max(r.top, main.top) ? Math.round((100 * Math.max(0, Math.min(r.right, main.right) - Math.max(r.left, main.left))) / r.width) : 0;
      };
      const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const over = [...document.querySelectorAll(".md-foe-pile > i, .md-foe-pile > b, .md-map-piles i, .md-map-piles b, .md-tools button, .md-zoom button, .md-edge")].map(at);
      const lying = [...document.querySelectorAll(".md-beside :is(.md-stack .md-small, h2)")].map(at);
      return {
        left: wide("left"),
        right: wide("right"),
        // (Where its drawing lies and how wide it is: the same before and after it is drawn sharp at a new zoom.)
        map: (({ left, top, width }) => [left, top, width].map(Math.round).join(" "))(at(document.querySelector(".md-map svg")!)),
        // At a reserve its own edge stands empty, and the other one has the way back to the board.
        edges: [...document.querySelectorAll<HTMLElement>(".md-edge")].map((e) => `${e.dataset.where} ${e.dataset.to}`).join(", "),
        under: lying.filter((s) => over.some((o) => meets(s, o))).length,
      };
    });
  const BOARD = "left mine, right foe";
  /** Waits until the map lies still, and returns where. */
  const atRest = async (page: Page) => {
    let was = "";
    for (let i = 0; i < 40; i++) {
      const now = (await table(page)).map;
      if (now === was) return now;
      was = now;
      await page.waitForTimeout(120);
    }
    return was;
  };
  /** Drags the map by hand, with a mouse: so far to the right (px), slowly, so that it is not thrown on. (Not from the column of buttons: see the swipe below.) */
  const drag = async (page: Page, by: number) => {
    const map = (await page.locator(".md-map").boundingBox())!;
    const [x, y] = [map.x + map.width / 2 - by / 2, map.y + map.height * 0.6];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(x + (by * i) / 6, y);
    await page.waitForTimeout(250);
    await page.mouse.up();
  };
  const cards = (page: Page, where: "left" | "right") => page.locator(`.md-edge[data-where="${where}"]`);

  for (const screen of ["phone", "small", "landscape", "desktop"] as Screen[])
    it(`${screen}: out of sight on the whole map, and the map goes to them and back`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=orders");
        await page.locator('.md-beside[data-seat="left"] .md-stack').first().waitFor({ state: "attached" });
        await cards(page, "left").waitFor();
        // The whole map shows the board alone.
        const whole = await table(page);
        expect(whole).toMatchObject({ left: 0, right: 0, edges: BOARD });
        const wholeMap = page.getByRole("button", { name: "Show whole map" });

        // The cards at the left edge bring the map to the player's own, left of the board: under the piles and clear of the buttons.
        await cards(page, "left").click();
        await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ left: 100, right: 0, edges: "right board", under: 0 });
        const atMine = await atRest(page);
        // The piles at the head of the map and the buttons stay where they stand.
        expect(await page.locator(".md-map-piles, .md-foe").first().isVisible()).toBe(true);
        expect(await wholeMap.isVisible()).toBe(true);
        // A stack tells what its card does; with that put away the map is still at the reserve.
        await page.locator('.md-beside[data-seat="left"] .md-stack').first().click();
        await page.locator(".md-slide-open .md-sheet h2").waitFor();
        await closeSheet(page);
        await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ map: atMine, edges: "right board" });
        // The arrow at the other edge: back to where the map lay.
        await page.getByRole("button", { name: "Back to the board" }).click();
        await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ map: whole.map, left: 0, edges: BOARD });

        // By hand, as to any part of the table: the player's own comes into sight, and the whole map is the board alone again.
        const { width } = (await page.locator(".md-map").boundingBox())!;
        await drag(page, 0.6 * width);
        await expect.poll(async () => (await table(page)).left, { timeout: 5000 }).toBeGreaterThan(0);
        expect((await table(page)).edges).toBe(BOARD);
        await wholeMap.click();
        await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ map: whole.map, left: 0, right: 0 });

        // The enemy's lies right of the board: a tap on it where it lies in sight brings the map to it, and Escape back.
        await drag(page, -0.6 * width);
        await expect.poll(async () => (await table(page)).right, { timeout: 5000 }).toBeGreaterThan(0);
        const dragged = await atRest(page);
        // (On a part of it that is in sight and no stack: on a small phone its name lies under the piles by then.)
        const spot = await page.evaluate(() => {
          const r = document.querySelector('.md-beside[data-seat="right"]')!.getBoundingClientRect();
          for (let y = r.top + 4; y < r.bottom; y += 6)
            for (let x = r.left + 4; x < r.right; x += 6) {
              const el = document.elementFromPoint(x, y);
              if (el?.closest('.md-beside[data-seat="right"]') && !el.closest("button")) return { x, y };
            }
          return null;
        });
        expect(spot).not.toBeNull();
        await page.mouse.click(spot!.x, spot!.y);
        await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ right: 100, left: 0, edges: "left board", under: 0 });
        await page.keyboard.press("Escape");
        await expect.poll(async () => (await table(page)).map, { timeout: 5000 }).toBe(dragged);
        // The player who moves the map at a reserve keeps it where they leave it: the cards of both stand at the edges again.
        await wholeMap.click();
        await cards(page, "right").click();
        await expect.poll(async () => (await table(page)).edges, { timeout: 5000 }).toBe("left board");
        await drag(page, 30);
        await expect.poll(async () => (await table(page)).edges, { timeout: 5000 }).toBe(BOARD);
      }));

  // The cards of each reserve stick out at its edge a little under the piles, in the colour of their side, clear of every
  // button and of what the enemy plays down the side of the map on a wide screen. Where the column of buttons leaves less
  // room, on a small phone, they stand nearer to the piles.
  for (const screen of ["phone", "small", "landscape", "desktop"] as Screen[])
    for (const at of ["orders", "foe"])
      it(`the cards at the edges stand a little under the piles, clear of what stands there: ${screen}, ${at}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=${at}`);
          await cards(page, "left").waitFor();
          if (at === "foe") await page.locator(".md-foe-played > span").first().waitFor();
          const stand = () =>
            page.evaluate(() => {
              const at = (e: Element) => e.getBoundingClientRect();
              const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
              const piles = Math.max(...[...document.querySelectorAll(".md-foe-pile > i, .md-foe-pile > b, .md-map-piles i, .md-map-piles b")].map((e) => at(e).bottom));
              const others = [...document.querySelectorAll(".md-game button:not(.md-edge, .md-hand *, .md-forces *, .md-beside *), .md-foe-played")].map(at).filter((r) => r.width > 0);
              const main = at(document.querySelector(".md-main")!);
              return [...document.querySelectorAll<HTMLElement>(".md-edge")].map((e) => {
                const r = at(e);
                const played = [...document.querySelectorAll(".md-foe-played")].map(at).filter((p) => p.left < r.right && p.right > r.left);
                return {
                  where: e.dataset.where,
                  colour: getComputedStyle(e.querySelector(".md-edge-cards i")!).backgroundColor,
                  // How far under the piles, or under what was played where that lies at its edge.
                  under: Math.round(r.top - Math.max(piles, ...played.map((p) => p.bottom))),
                  meets: others.filter((o) => meets(r, o)).length,
                  inSight: r.left >= main.left - 1 && r.right <= main.right + 1 && r.bottom <= main.bottom,
                };
              });
            });
          // So far under the piles where there is the room for it, as on a phone held upright; no nearer than this to anything.
          const [LOWER, CLEAR] = [24, 6];
          const roomy = screen !== "small" && at === "orders";
          await expect
            .poll(async () => (await stand()).map((e) => ({ ...e, under: roomy ? e.under : e.under >= CLEAR && e.under <= LOWER })), { timeout: 5000 })
            .toEqual([
              { where: "left", colour: expect.any(String), under: roomy ? LOWER : true, meets: 0, inSight: true },
              { where: "right", colour: expect.any(String), under: roomy ? LOWER : true, meets: 0, inSight: true },
            ]);
          const [left, right] = await stand();
          expect(left.colour).not.toBe(right.colour);
        }));

  // A finger's swipe, with the moments of its touches given: as quick on a slow machine.
  it("a swipe from the edge of the map throws it on to the reserve past that edge, and a swipe back returns it", ({ expect }) =>
    onPage({ screen: "phone" }, async (page) => {
      await openTrial(page, site.url, "at=orders");
      await page.locator('.md-beside[data-seat="left"] .md-stack').first().waitFor({ state: "attached" });
      await cards(page, "right").waitFor();
      const whole = await table(page);
      const cdp = await page.context().newCDPSession(page);
      const swipe = async (from: { x: number; y: number }, by: number) => {
        const start = Date.now() / 1000;
        const touch = (type: string, i: number, lifted = false) =>
          cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: lifted ? [] : [{ x: from.x + (by * i) / 8, y: from.y, id: 1 }], timestamp: start + i * 0.016 + (lifted ? 0.008 : 0) });
        await touch("touchStart", 0);
        for (let i = 1; i <= 8; i++) await touch("touchMove", i);
        await touch("touchEnd", 8, true);
      };
      const map = (await page.locator(".md-map").boundingBox())!;
      const [left, right] = [map.x + 6, map.x + map.width - 6];
      // From the cards at the right edge to the enemy's, and a swipe to the right back to the board.
      const theirs = (await cards(page, "right").boundingBox())!;
      await swipe({ x: right, y: theirs.y + theirs.height / 2 }, -130);
      await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ right: 100, edges: "left board", under: 0 });
      await swipe({ x: map.x + 60, y: map.y + map.height - 40 }, 130);
      await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ map: whole.map, right: 0, edges: BOARD });
      // From the left edge, anywhere along it, to the player's own, and a swipe to the left back.
      await swipe({ x: left, y: map.y + map.height / 2 }, 130);
      await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ left: 100, right: 0, edges: "right board", under: 0 });
      await swipe({ x: map.x + map.width - 80, y: map.y + map.height - 40 }, -130);
      await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ map: whole.map, left: 0 });
      // A swipe that begins on the column of buttons, which stands at that edge, does as one from the edge itself.
      const forces = (await page.getByRole("button", { name: "Forces", exact: true }).boundingBox())!;
      await swipe({ x: forces.x + forces.width / 2, y: forces.y + forces.height / 2 }, -130);
      await expect.poll(() => table(page), { timeout: 5000 }).toMatchObject({ right: 100, edges: "left board" });
      expect(await page.locator(".md-slide-open").count()).toBe(0);
      // A slow drag from the edge only moves the map.
      await page.getByRole("button", { name: "Show whole map" }).click();
      await drag(page, -60);
      expect((await table(page)).edges).toBe(BOARD);
    }));

  it("on the 3D table, which has no room beside its board, a tap on the cards at an edge opens both as a sheet", ({ expect }) =>
    onPage({ screen: "phone" }, async (page) => {
      await openTrial(page, site.url, "at=orders");
      await page.getByRole("button", { name: "Show the battle on a 3D table" }).click();
      await page.locator(".md-table").waitFor();
      const whose = () => page.locator(".md-slide-open .md-supply-whose").allTextContents();
      await cards(page, "left").click();
      await page.locator(".md-slide-open .md-sheet h2", { hasText: "Reserve" }).waitFor();
      expect(await whose()).toEqual([expect.stringMatching(/^Your reserve \d+$/), expect.stringMatching(/^Enemy reserve \d+$/)]);
      expect(await page.locator(".md-slide-open .md-stack").count()).toBeGreaterThan(10);
      // The reserve whose cards were tapped comes first.
      await closeSheet(page);
      await expect.poll(() => page.locator(".md-slide-open .md-supply").count(), { timeout: 5000 }).toBe(0);
      await cards(page, "right").click();
      await expect.poll(whose, { timeout: 5000 }).toEqual([expect.stringMatching(/^Enemy reserve \d+$/), expect.stringMatching(/^Your reserve \d+$/)]);
    }));
});

/** The screens the enemy is watched on, each with the side that is played. */
const FOE_ENDS = { phone: 0, small: 1, landscape: 0, desktop: 1 } as const;

// The enemy's cards: what it plays lies by its piles, clear of everything beside it, and goes to its discard pile when its turn ends.
describe.concurrent("the enemy's cards lie at the head of the map", () => {
  for (const [screen, side] of Object.entries(FOE_ENDS) as [Screen, 0 | 1][])
    it(`${screen}, playing side ${side}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, `at=foe&side=${side}`);
        const lies = page.locator(".md-foe-played:not(.md-foe-leaves)");
        await expect.poll(() => lies.locator(":scope > span").count(), { timeout: 15000 }).toBeGreaterThan(0);
        const seen = () =>
          page.evaluate(() => {
            const at = (e: Element) => e.getBoundingClientRect();
            const meets = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
            const cards = [...document.querySelectorAll(".md-foe-played .md-small")];
            const beside = [...document.querySelectorAll(".md-foe-pile > i, .md-map-piles i, .md-tools button, .md-zoom button")];
            return { over: cards.flatMap((c) => beside.filter((b) => meets(at(c), at(b)))).length, piles: document.querySelectorAll(".md-foe-pile").length };
          });
        await expect.poll(seen, { timeout: 5000 }).toEqual({ over: 0, piles: 2 });
        // Closed: nothing on its piles says what is in them.
        expect(await page.locator(".md-foe-pile .md-small").count()).toBe(0);
        // A tap shows what it played; the sheet lies over the foot of the map, and its cross closes it.
        await lies.click();
        await page.locator(".md-slide-open .md-sheet h2", { hasText: "played" }).waitFor();
        await closeSheet(page);
      }));
});

describe.concurrent("a message lies clear of the piles and the buttons", () => {
  for (const screen of screens)
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=orders");
        // The message on who goes first, with its two cards, is the widest there is.
        await page.locator(".md-banner .tt-cards").first().waitFor();
        await page.waitForTimeout(600);
        const under = await page.evaluate(() => {
          const at = (e: Element) => e.getBoundingClientRect();
          const messages = [...document.querySelectorAll(".md-banner .tt")].map(at);
          return [...document.querySelectorAll(".md-foe-pile > i, .md-foe-pile > b, .md-map-piles i, .md-map-piles b, .md-tools button, .md-zoom button")]
            .filter((e) => messages.some((m) => m.left < at(e).right - 1 && m.right > at(e).left + 1 && m.top < at(e).bottom - 1 && m.bottom > at(e).top + 1))
            .map((e) => e.parentElement!.className);
        });
        expect(under).toEqual([]);
      }));
});

// A card that is played lands beside the hand, as it lies there. After the last one they go to the discard pile together,
// land as the pile shows them, and count there from then on.
describe.concurrent("played cards lie beside the hand until the turn ends", () => {
  for (const screen of ["phone", "small", "landscape", "desktop"] as Screen[])
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=played");
        // On a phone the open card lies over them.
        const lay = await page.locator(".md-played [data-id]").count();
        await page.locator(".md-hand [data-card]").click();
        const hold = page.locator('.md-risen-up .md-opt[data-act="hold"]');
        await hold.waitFor();
        const seen = await page.evaluate(async () => {
          const pile = document.querySelector('.md-map-piles [data-pile="discard"]')!;
          const count = () => Number(pile.querySelector("b")!.textContent);
          const beside = () => [...document.querySelectorAll<HTMLElement>(".md-played [data-id]")].filter((c) => getComputedStyle(c).visibility === "visible").length;
          const frame = () => new Promise((r) => requestAnimationFrame(r));
          const box = (e: Element) => e.getBoundingClientRect();
          const inView = (r: DOMRect) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
          const off = (a: DOMRect, b: DOMRect) => Math.max(...(["left", "top", "right", "bottom"] as const).map((s) => Math.abs(a[s] - b[s])));
          /** The cards on their way: at `ms`, or at the end. */
          const flight = () => {
            const all = document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest(".md-thrown"));
            const last = Math.max(...all.map((a) => Number(a.effect!.getComputedTiming().endTime)));
            for (const a of all) a.pause();
            return { at: (ms?: number) => all.forEach((a) => (a.currentTime = ms ?? last - 0.01)), go: () => all.forEach((a) => a.play()) };
          };
          const before = count();
          document.querySelector<HTMLElement>('.md-risen .md-opt[data-act="hold"]')!.click();
          while (!document.querySelector(".md-thrown, [data-tut=confirm]")) await frame();
          document.querySelector<HTMLElement>("[data-tut=confirm]")?.click();
          while (!document.querySelector(".md-thrown")) await frame();
          // Hanging over the desk, it is whole in view; at the end it lies in its place beside the hand.
          let card = document.querySelector(".md-thrown .md-small")!;
          let way = flight();
          way.at(239);
          const whole = inView(box(card));
          way.at();
          const place = document.querySelector(`.md-played [data-id="${card.closest<HTMLElement>(".md-thrown")!.dataset.id}"] .md-small`)!;
          const besideOff = off(box(card), box(place));
          const placeInView = inView(box(place));
          way.go();
          while (document.querySelector(".md-thrown")) await frame();
          const during = { n: count(), beside: beside() };
          // Then all of them go, and the last lands on top.
          while (!document.querySelector(".md-thrown")) await frame();
          const going = document.querySelectorAll(".md-thrown").length;
          way = flight();
          // As one stack: halfway they lie on each other.
          way.at(400);
          const middles = [...document.querySelectorAll(".md-thrown .md-small")].map(box).map((r) => [r.left + r.width / 2, r.top + r.height / 2]);
          const apart = Math.max(...middles.map(([x, y]) => Math.hypot(x - middles[0][0], y - middles[0][1])));
          way.at();
          card = document.querySelector(".md-thrown:last-of-type .md-small") ?? card;
          const pileOff = off(box(card), box(pile.querySelector("i")!));
          way.go();
          while (document.querySelector(".md-thrown")) await frame();
          return { before, during, going, after: { n: count(), beside: beside() }, whole, placeInView, besideOff, pileOff, apart };
        });
        const n = seen.before;
        expect(lay).toBe(2);
        expect(seen).toMatchObject({ during: { n, beside: 3 }, going: 3, after: { n: n + 3, beside: 0 }, whole: true, placeInView: true });
        expect(seen.besideOff).toBeLessThan(1.5);
        expect(seen.pileOff).toBeLessThan(1.5);
        expect(seen.apart).toBeLessThan(1.5);
      }));
});

// A new hand comes out of the draw pile, card by card: each starts as the pile lies there and lands on its own place in the
// hand, and the number on the pile goes down with it. When the pile runs out the discard pile slides onto it first.
describe.concurrent("new cards come out of the draw pile", () => {
  for (const at of ["round", "reshuffle"])
    for (const screen of screens)
      it(`${at}, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=${at}`);
          const { seen, slid, starts, ends } = await page.evaluate(async () => {
            const frame = () => new Promise((r) => requestAnimationFrame(r));
            const box = (e: Element) => e.getBoundingClientRect();
            const off = (a: DOMRect, b: DOMRect) => Math.max(...(["left", "top", "right", "bottom"] as const).map((s) => Math.abs(a[s] - b[s])));
            const pile = document.querySelector('.md-map-piles [data-pile="deck"]')!;
            const flights = () => [...document.querySelectorAll<HTMLElement>(".md-dealing")];
            const inHand = () => [...document.querySelectorAll<HTMLElement>(".md-hand [data-id]")].filter((c) => getComputedStyle(c).visibility === "visible").length;
            const n = () => Number(pile.querySelector("b")!.textContent);
            while (!flights().length && !document.querySelector(".md-map-piles .md-mixes")) await frame();
            const [seen, starts, ends]: [string[], number[], number[]] = [[], [], []];
            const known = new Set<Element>();
            let slid = false;
            while (known.size < 4 || flights().length) {
              slid ||= !!document.querySelector(".md-map-piles .md-mixes");
              for (const card of flights().filter((c) => !known.has(c))) {
                known.add(card);
                const [way] = card.getAnimations();
                const now = way.currentTime;
                way.currentTime = 0;
                starts.push(off(box(card), box(pile.querySelector("i")!)));
                way.currentTime = Number(way.effect!.getComputedTiming().endTime) - 0.01;
                ends.push(Math.min(...[...document.querySelectorAll(".md-hand [data-id]")].map((c) => off(box(card), box(c)))));
                way.currentTime = now;
              }
              const state = `${n()} ${inHand()}`;
              if (seen.at(-1) !== state) seen.push(state);
              await frame();
            }
            seen.push(`${n()} ${inHand()}`);
            return { seen, slid, starts, ends };
          });
          const me = (await saved(page)).game.players[0];
          expect(slid).toBe(at === "reshuffle");
          expect(starts).toHaveLength(4);
          expect(Math.max(...starts, ...ends)).toBeLessThan(1.5);
          // The hand fills up and the pile goes down, but for the one time that it is made anew.
          const [piles, hands] = [0, 1].map((i) => seen.map((s) => Number(s.split(" ")[i])));
          expect(hands).toEqual([...hands].sort((a, b) => a - b));
          expect(piles.filter((n, i) => i > 0 && n > piles[i - 1])).toHaveLength(at === "reshuffle" ? 1 : 0);
          expect(seen.at(-1)).toBe(`${me.deck.length} 4`);
        }));
});

// The cards of the reserve lie on the order: whatever is picked and said under them, they stay under the finger.
describe.concurrent("an order for cards from the reserve keeps its height", () => {
  const SIZES: [width: number, height: number][] = [[320, 568], [360, 640], [375, 667], [390, 760], [430, 932], [780, 360], [1280, 800]];
  for (const [width, height] of SIZES)
    it(`${width} x ${height}`, ({ expect }) =>
      onPage({ screen: width < 1000 ? "phone" : "desktop" }, async (page) => {
        await page.setViewportSize({ width, height });
        await openTrial(page, site.url, "at=reserve");
        await page.locator('.md-risen-up .md-opt[data-act="reinforce"]').click();
        await page.locator(".md-reserve-card").first().waitFor();
        // Until the open card has its place.
        await page.waitForTimeout(500);
        const seen = await page.evaluate(async () => {
          const cards = [...document.querySelectorAll<HTMLElement>(".md-reserve-card")];
          const words = document.querySelector<HTMLElement>(".md-order-words")!;
          const seen: { says: string; at: string }[] = [];
          const look = async () => {
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const [order, confirm] = [".md-order", '.md-order [data-tut="confirm"]'].map((s) => document.querySelector(s)!.getBoundingClientRect());
            seen.push({ says: words.innerText, at: [order.top, order.height, cards[0].getBoundingClientRect().top, confirm.top].map(Math.round).join(" ") });
          };
          await look();
          for (const card of cards)
            do {
              card.click();
              await look();
            } while (card.getAttribute("aria-pressed") === "true");
          // Three of one kind each, the last ones off the board.
          for (const card of cards.slice(-4)) (card.click(), await look());
          return seen;
        });
        expect(new Set(seen.map((s) => s.says)).size).toBeGreaterThan(5);
        expect([...new Set(seen.map((s) => s.at))]).toHaveLength(1);
      }));
});

describe.concurrent("To battle fits in its bar, also beside the time that is nearly out", () => {
  const SIZES: [width: number, height: number][] = [[320, 568], [360, 640], [375, 812], [667, 375], [844, 390], [1280, 800]];
  for (const [width, height] of SIZES)
    it(`${width} x ${height}`, ({ expect }) =>
      onPage({ screen: width < 1000 ? "phone" : "desktop" }, async (page) => {
        await page.setViewportSize({ width, height });
        await openTrial(page, site.url, "at=away");
        const button = page.getByRole("button", { name: "To battle" });
        await button.waitFor();
        /** The room round the button in the bar, and what stands before it: nothing over it, and in one line each. */
        const room = () =>
          page.evaluate(() => {
            const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
            const [bar, at, words, time] = [box(".st-looking")!, box(".st-to-battle")!, box(".st-looking p")!, box(".st-looking .sb-short")];
            return {
              air: Math.min(at.top - bar.top, bar.bottom - at.bottom) >= 3 && bar.right - at.right >= 8,
              clear: Math.max(words.right, time?.right ?? 0) < at.left,
              time: !!time && time.height < 20 && time.left >= 0,
            };
          });
        expect(await room()).toEqual({ air: true, clear: true, time: false });
        await page.evaluate(() => (window as unknown as { trial: { setTime(ms: number): void } }).trial.setTime(42 * 60_000));
        await page.locator(".st-looking .sb-short").waitFor();
        expect(await room()).toEqual({ air: true, clear: true, time: true });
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
          // Find players, with the battles in progress on it, and under it how many played this week, on one line.
          const find = page.getByRole("link", { name: /^Find players/ });
          await expect.poll(() => find.innerText(), { timeout: 3000 }).toMatch(/^Find players\s+17 battles in progress$/);
          const week = page.locator(".hn-active");
          expect(await week.innerText()).toBe("86 players and 214 battles in the last 7 days");
          expect((await week.boundingBox())!.height).toBeLessThan(30);
          // Everything it needs is part of the site: it only asks how many play.
          expect([...new Set(elsewhere)]).toEqual(["https://trial.invalid/active"]);
        }));
  it("as high without the numbers", ({ expect }) =>
    onPage({ screen: "phone" }, async (page) => {
      const height = () => page.locator(".hn-table").evaluate((e) => e.getBoundingClientRect().height);
      await openHome(page, site.url);
      await expect.poll(() => page.locator(".hn-active").textContent()).not.toBe("");
      const withLine = await height();
      await page.unroute("https://trial.invalid/active");
      await openHome(page, site.url, null);
      expect(await page.locator(".hn-active").textContent()).toBe("");
      expect(await height()).toBe(withLine);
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

  // What the chosen battlefield is like stands under the row of maps, and Forces shows both armies before the battle.
  for (const screen of screens)
    for (const world of ["", "roman", "ww2"])
      it(`tells what a battlefield is like and shows its forces with every name whole, ${screen}${world && `, ${world}`}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, `at=camp${world && `&world=${world}`}`);
          // All three companies, so every row there is.
          await page.locator('[data-field="brokencitadel"]').click();
          const about = page.locator(".md-field-about");
          await about.scrollIntoViewIfNeeded();
          expect((await about.innerText()).split(/\s+/).length).toBeGreaterThan(15);
          expect(await page.locator(".md-field-about, .md-field-goal").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).length)).toBe(0);
          await page.locator(".md-field-forces").click();
          const popup = page.getByRole("dialog", { name: "Forces" });
          await popup.waitFor();
          const rows = popup.locator(".md-force");
          expect(await rows.count()).toBeGreaterThan(30);
          // Both armies beside each other, within the popup, and no name cut off.
          const { width } = page.viewportSize()!;
          const box = (await popup.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          const [left, right] = await popup.locator("section").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().left));
          expect(right).toBeGreaterThan(left);
          expect(await popup.locator(".md-force-name").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
          // A unit's card opens from there, and closes back to the forces.
          await rows.first().click();
          await page.locator(".md-info").waitFor();
          await page.keyboard.press("Escape");
          await expect.poll(() => page.locator(".md-info").count()).toBe(0);
          expect(await popup.count()).toBe(1);
        }));

  for (const screen of screens)
    it(`finds players, ${screen}`, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=camp&find");
        const popup = page.getByRole("dialog", { name: "Find players" });
        await expect.poll(() => popup.innerText()).toMatch(/Nobody waits for a Realtime battle now/);
        await popup.getByRole("button", { name: "Wait for an opponent" }).click();
        await page.getByText("Your battle is on the board").waitFor({ timeout: 5000 });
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

describe.concurrent("the camp draws the small map of a battlefield once it comes into view", () => {
  for (const screen of ["phone", "desktop"] as const)
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=camp");
        const drawn = (where: string) => page.locator(`${where} .md-map`).count();
        const all = await page.locator(".md-field-tile").count();
        // The chosen one and those beside it: not every battlefield, which made the camp slow to open.
        await expect.poll(() => drawn(".md-field-tile-on")).toBe(1);
        expect(await drawn(".md-fields")).toBeLessThan(all);
        // The last one of the row, once the row is slid to it.
        expect(await drawn(".md-field-tile:last-child")).toBe(0);
        await page.locator(".md-fields").evaluate((row) => (row.scrollLeft = row.scrollWidth));
        await expect.poll(() => drawn(".md-field-tile:last-child")).toBe(1);
        // The chosen one large: only where it is shown, on a wide screen.
        await expect.poll(() => drawn(".md-field-big")).toBe(screen === "desktop" ? 1 : 0);
      }));
});

describe.concurrent("the tile sheet shows every kind of tile in both hands and fits", () => {
  for (const screen of ["small", "desktop"] as const)
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=tiles");
        const kinds = Object.keys(TERRAIN).length;
        expect(await page.locator(".trial-patch").count()).toBe(2 * kinds);
        for (const look of ["above", "print"]) expect(await page.locator(`.trial-patch > [data-tiles="${look}"]`).count()).toBe(kinds);
        expect(await page.evaluate(() => document.querySelector(".trial-sheet")!.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      }));
});

describe.concurrent("the sound sheet plays every sound and fits", () => {
  for (const screen of ["small", "desktop"] as const)
    it(screen, ({ expect }) =>
      onPage({ screen }, async (page) => {
        await openTrial(page, site.url, "at=sounds");
        expect(await page.evaluate(() => document.querySelector(".trial-sheet")!.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        // Each world, and in it an attack of every unit, every call and every sound by its name: none fails to play.
        for (const world of ["Roman", "1944", "Middle-earth"]) {
          await page.getByRole("button", { name: world, exact: true }).click();
          const sounds = page.locator(".trial-sheet .md-btn");
          const count = await sounds.count();
          expect(count).toBeGreaterThan(90);
          for (let i = 0; i < count; i++) await sounds.nth(i).click();
        }
      }));
});

// With `phones` in its address (and in every build) the trial version shows the game on a computer as a phone has it (Phones.tsx).
describe.concurrent("a computer shows the game in phones", () => {
  /** The screens on the page: which, what room the game has in each, how high a card is at least, and where the bar at the top begins. */
  const shown = (page: Page) =>
    Promise.all(
      page
        .frames()
        .slice(1)
        .map((frame) =>
          frame
            .evaluate(() => {
              const [card, top] = [document.querySelector(".md-hand .md-card"), document.querySelector(".md-top button")];
              return card && top ? { name: window.name.split("?")[0], width: innerWidth, height: innerHeight, card: getComputedStyle(card).minHeight, left: top.getBoundingClientRect().left } : null;
            })
            // (A frame that is only just there, or on its way out.)
            .catch(() => null),
        ),
    );

  it("an iPhone 13 mini and an iPhone 17 beside each other, each with a battle of its own", ({ expect }) =>
    onPage({ screen: "desktop" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones");
      // What a web app on the Home Screen has of each: the screen under the status bar. A card stands higher for the line at its foot.
      expect(await shown(page)).toMatchObject([
        { name: "trial-13-mini", width: 375, height: 762, card: "112px" },
        { name: "trial-17", width: 402, height: 812, card: "112px" },
      ]);
      // Both are on the screen whole, at one scale.
      const phones = await page.locator(".tp-phone").evaluateAll((all) => all.map((phone) => phone.getBoundingClientRect().toJSON() as DOMRect));
      for (const { left, right, top, bottom } of phones) expect(left >= 0 && right <= 1280 && top > 44 && bottom <= 800, `${left}, ${top}, ${right}, ${bottom}`).toBe(true);
      expect(phones[0].width / phones[1].width).toBeCloseTo((375 + 24) / (402 + 24), 2);
      // A card picked up in the one lies in the hand of the other.
      const [mini, large] = page.frames().slice(1);
      await mini.locator(".md-hand [data-card]").first().click();
      await mini.locator(".md-opt").first().waitFor();
      expect(await large.locator(".md-opt").count()).toBe(0);
      expect(await page.locator(".md-game").count()).toBe(0);
    }));

  it("on their side the game keeps clear of the camera, and the battle goes on", ({ expect }) =>
    onPage({ screen: "desktopLarge" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones");
      const frames = page.frames().slice(1);
      for (const frame of frames) await frame.evaluate(() => ((window as { before?: boolean }).before = true));
      await page.getByRole("button", { name: "On its side" }).click();
      await expect.poll(async () => (await shown(page)).map((s) => s && [s.name, s.width, s.height])).toEqual([
        ["trial-13-mini", 812, 375],
        ["trial-17", 874, 402],
      ]);
      const [mini, large] = await shown(page);
      expect(mini!.left).toBeGreaterThanOrEqual(50);
      expect(large!.left).toBeGreaterThanOrEqual(62);
      // The same pages as before: a phone that is turned keeps its battle.
      for (const frame of frames) expect(await frame.evaluate(() => (window as { before?: boolean }).before)).toBe(true);
    }));

  it("one alone, the computer's own screen, and another moment", ({ expect }) =>
    onPage({ screen: "desktop" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones=17");
      expect((await shown(page)).map((s) => s?.name)).toEqual(["trial-17"]);
      await page.getByRole("button", { name: "Computer" }).click();
      await expect.poll(async () => (await shown(page)).map((s) => s && [s.name, s.width, s.card])).toEqual([["trial-computer", 1280, "96px"]]);
      await page.getByLabel("Moment").selectOption({ label: "The camp, without battles" });
      await page.frameLocator("iframe").locator(".md-tab").first().waitFor();
      expect(await page.frameLocator("iframe").locator(".md-game").count()).toBe(0);
    }));

  it("a Galaxy S25 and a Pixel 9: the page between Android's bars, upright and on its side", ({ expect }) =>
    onPage({ screen: "desktopLarge" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones=androids");
      // What a web app from the home screen has of each: the screen between the status bar and the bar for gestures. No
      // line lies over the page, so a card is as high as on a computer.
      expect(await shown(page)).toMatchObject([
        { name: "trial-s25", width: 360, height: 726, card: "96px" },
        { name: "trial-pixel-9", width: 412, height: 859, card: "96px" },
      ]);
      const frames = page.frames().slice(1);
      for (const frame of frames) await frame.evaluate(() => ((window as { before?: boolean }).before = true));
      await page.getByRole("button", { name: "On its side" }).click();
      // The camera has a strip of its own at the left end, and the status bar lies over the whole page.
      await expect.poll(async () => (await shown(page)).map((s) => s && [s.name, s.width, s.height])).toEqual([
        ["trial-s25", 750, 312],
        ["trial-pixel-9", 883, 364],
      ]);
      // An iPhone beside them: the phones that were there keep their battle.
      await page.getByRole("button", { name: "iPhone 17" }).click();
      await expect.poll(async () => (await shown(page)).map((s) => s?.name).sort()).toEqual(["trial-17", "trial-pixel-9", "trial-s25"]);
      expect(await page.locator(".tp figcaption").allTextContents()).toEqual([expect.stringContaining("iPhone 17"), expect.stringContaining("Galaxy S25"), expect.stringContaining("Pixel 9")]);
      for (const frame of frames) expect(await frame.evaluate(() => (window as { before?: boolean }).before)).toBe(true);
      // Without any phone it is the computer's own screen, and what was chosen is kept for the next time.
      for (const name of ["iPhone 17", "Galaxy S25", "Pixel 9"]) await page.getByRole("button", { name }).click();
      await expect.poll(async () => (await shown(page)).map((s) => s?.name)).toEqual(["trial-computer"]);
      await page.getByRole("button", { name: "Pixel 9" }).click();
      await openTrial(page, site.url, "at=orders&phones");
      expect((await shown(page)).map((s) => s?.name)).toEqual(["trial-pixel-9"]);
    }));

  it("the status bar has the colours of the game, by night too", ({ expect }) =>
    onPage({ screen: "desktop", theme: "dark" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones=13-mini");
      const game = await page.frames()[1].evaluate(() => ({ theme: document.documentElement.dataset.theme, bar: getComputedStyle(document.documentElement).getPropertyValue("--vellum").trim() }));
      expect(game.theme).toBe("dark");
      await expect.poll(() => page.locator(".tp figure").evaluate((phone) => phone.style.getPropertyValue("--tp-bar"))).toBe(game.bar);
    }));

  it("a phone shows the game itself", ({ expect }) =>
    onPage({ screen: "phone" }, async (page) => {
      await openTrial(page, site.url, "at=orders&phones");
      expect(await page.locator(".tp").count()).toBe(0);
      expect(page.frames()).toHaveLength(1);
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

  it("on a map drawn as a woodcut", ({ expect }) =>
    onPage({}, async (page) => {
      await openTrial(page, site.url, "at=computer&tiles=print");
      expect(await page.locator('.md-map [data-tiles="print"]').count()).toBeGreaterThan(0);
      expect(await playOn(page, 2)).toContain("move");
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

/** The units on the large hex that a finger cannot tap: smaller than 44 px, off the screen, or under something. */
const hardToTap = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".md-lift-unit")].flatMap((b) => {
      const { left, top, width, height, right, bottom } = b.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      // The 44 px that a finger needs, round the middle of the button.
      const free = [[0, 0], [-21, -21], [21, -21], [-21, 21], [21, 21]].every(([dx, dy]) => b.contains(document.elementFromPoint(x + dx, y + dy)));
      const fits = left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
      return width >= 44 && height >= 44 && fits && free ? [] : [`${b.getAttribute("aria-label")} (${[left, top, right, bottom].map(Math.round).join(", ")})`];
    }),
  );

/** Where a thing on the map lies: its middle and its height. */
const placeOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2, height };
  });

/**
 * Waits until the map lies still: it glides to a hex that comes large, and back from it. Still is the same place three
 * times over with frames drawn in between. The same place twice in a tenth of a second is not: where the other pages
 * keep the computer busy, a page can go that long without drawing a frame, before a glide begins or in the middle of it.
 */
async function still(page: Page) {
  const lies = async () => JSON.stringify(await placeOf(page, ".md-hex"));
  const drawn = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  let last = await lies();
  let same = 0;
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(60);
    await drawn();
    const now = await lies();
    same = now === last ? same + 1 : 0;
    if (same === 2) return;
    last = now;
  }
  throw new Error("The map keeps moving");
}

// The map itself zooms in on the hex; with "Hex only" in Settings, Look, the hex alone comes out of the map.
for (const zoom of ["map", "hex"] as const)
  describe.concurrent(`units on one hex can be tapped, ${zoom === "map" ? "the map zooms in on it" : "the hex comes out of the map"}`, () => {
    const at = (battle: string) => `at=computer&${battle}&zoom=${zoom}`;
    // The Wold in round 8 has seven units on one hex.
    for (const battle of ["map=entwash&round=2", "map=wold&round=8"])
      for (const screen of ["small", "landscape"] as const)
        it(`${battle}, ${screen}`, ({ expect }) =>
          onPage({ screen }, async (page) => {
            await openTrial(page, site.url, at(battle));
            const { game } = await saved(page);
            const units = game.units.filter((u) => u.hex >= 0);
            const crowds = [...new Set(units.map((u) => u.hex))].map((hex) => ({ hex, n: units.filter((u) => u.hex === hex).length })).filter(({ n }) => n > 1);
            expect(crowds.length).toBeGreaterThan(1);
            for (const { hex, n } of crowds) {
              // Not by a tap on its place: a hex may lie under the buttons on the map until the map is slid.
              await page.locator(`.md-hex[data-hex="${hex}"]`).dispatchEvent("click");
              await expect.poll(() => page.locator(".md-lift-unit").count()).toBe(n);
              await expect.poll(() => hardToTap(page)).toEqual([]);
              await page.locator(`.md-hex[data-hex="${hex}"]`).dispatchEvent("click");
              await expect.poll(() => page.locator(".md-lift-unit").count()).toBe(0);
            }
          }));

    for (const screen of ["small", "phone", "landscape", "desktop"] as const)
      it(`a tap beside the large hex puts it back, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, at("map=entwash&round=2"));
          /** A place on the map that shows, beside every hex or on another one without units. */
          const spot = (what: "beside" | "empty") =>
            page.evaluate((what) => {
              const box = document.querySelector(".md-map")!.getBoundingClientRect();
              const middle = (e: Element) => {
                const r = e.getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
              };
              const units = [...document.querySelectorAll(".md-token")].map(middle);
              const empty = (hex: Element) => {
                const m = middle(hex.querySelector("polygon") ?? hex);
                return !units.some((u) => Math.hypot(u.x - m.x, u.y - m.y) < m.w / 2);
              };
              for (let y = box.bottom - 6; y > box.top; y -= 7)
                for (let x = box.left + 6; x < box.right; x += 7) {
                  const at = document.elementFromPoint(x, y);
                  if (!at?.closest(".md-map") || at.closest("button, .md-lift-layer")) continue;
                  const hex = at.closest(".md-hex");
                  if (what === "empty" ? hex && empty(hex) : !hex) return { x, y };
                }
              throw new Error(`Nothing on the map to tap: ${what}`);
            }, what);
          const large = page.locator(".md-lift");
          const hex = '.md-hex[data-hex="1"]';
          const lay = await placeOf(page, hex);
          for (const what of ["beside", "empty", "ground"] as const) {
            await page.locator(hex).dispatchEvent("click");
            await expect.poll(() => large.count()).toBe(1);
            await still(page);
            if (what === "ground") await page.locator(".md-lift-ground").dispatchEvent("click");
            else {
              const { x, y } = await spot(what);
              await page.mouse.click(x, y);
            }
            await expect.poll(() => large.count(), { message: what }).toBe(0);
            expect(await page.locator(".md-inspect").count()).toBe(0);
            // The map lies as it lay: where it came near, it has gone back.
            await still(page);
            const now = await placeOf(page, hex);
            for (const k of ["x", "y", "height"] as const) expect(Math.abs(now[k] - lay[k]), `${what}, ${k}`).toBeLessThan(1.5);
          }
          // A tap on another hex with units goes straight on to that hex: no tap in between to put the first one back.
          await page.locator(hex).dispatchEvent("click");
          await expect.poll(() => large.count()).toBe(1);
          const first = await large.textContent();
          await page.locator('.md-hex[data-hex="0"]').dispatchEvent("click");
          await expect.poll(() => large.textContent().catch(() => first), { message: "on to another hex" }).not.toBe(first);
          expect(await large.count()).toBe(1);
          await page.locator(".md-lift-ground").dispatchEvent("click");
          await expect.poll(() => large.count()).toBe(0);
          // In an attack too: then no hex is chosen, and a tap on another target chooses that at once.
          await page.locator('.md-hand [data-card="pathB"]').click();
          await page.locator('.md-opt[data-act="shoot"]').click();
          await page.locator('.md-hex[data-hex="0"]').dispatchEvent("click");
          await expect.poll(() => large.count()).toBe(1);
          await still(page);
          const { x, y } = await spot("beside");
          await page.mouse.click(x, y);
          await expect.poll(() => large.count()).toBe(0);
          expect(await page.locator('[data-tut="confirm"]').isEnabled()).toBe(false);
          await page.locator('.md-hex[data-hex="0"]').dispatchEvent("click");
          await expect.poll(() => large.count()).toBe(1);
          await page.locator(hex).dispatchEvent("click");
          await expect.poll(() => page.locator(".md-order").textContent()).toContain("Warg Riders C");
          expect(await page.locator('[data-tut="confirm"]').isEnabled()).toBe(true);
        }));

    for (const screen of ["phone", "landscape", "desktop"] as const)
      it(`a hex that is large already stays in its place, ${screen}`, ({ expect }) =>
        onPage({ screen }, async (page) => {
          await openTrial(page, site.url, at("map=entwash&round=2"));
          const hex = '.md-hex[data-hex="1"]';
          const moves = () => page.locator(".md-lift").evaluate((el) => el.getAnimations().length > 0 || !el.classList.contains("md-lift-stays"));
          const lay = await placeOf(page, hex);
          await page.locator(hex).dispatchEvent("click");
          await expect.poll(() => page.locator(".md-lift").count()).toBe(1);
          if (zoom === "hex") {
            // The hex alone comes out of the map, which lies as it lay.
            expect(await moves()).toBe(true);
            await still(page);
            expect((await placeOf(page, hex)).height).toBeCloseTo(lay.height, 0);
          } else {
            // The map itself comes near: the hex on it is the large one.
            await still(page);
            const [tile, large] = [await placeOf(page, hex), await placeOf(page, ".md-lift-rim")];
            expect(tile.height).toBeGreaterThan(lay.height * 1.2);
            for (const k of ["x", "y", "height"] as const) expect(Math.abs(tile[k] - large[k]), k).toBeLessThan(k === "height" ? 14 : 3);
          }
          await page.locator(".md-lift-ground").dispatchEvent("click");
          await still(page);
          // The wheel zooms in on the hex; tapped now, it is there at once, where it was and as large.
          const from = await placeOf(page, hex);
          await page.mouse.move(from.x, from.y);
          for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
          await expect.poll(async () => (await placeOf(page, hex)).height).toBeGreaterThan(240);
          await still(page);
          const zoomed = await placeOf(page, hex);
          await page.locator(hex).dispatchEvent("click");
          await expect.poll(() => page.locator(".md-lift").count()).toBe(1);
          expect(await moves()).toBe(false);
          await still(page);
          const [tile, large] = [await placeOf(page, hex), await placeOf(page, ".md-lift-rim")];
          for (const k of ["x", "y", "height"] as const) {
            expect(Math.abs(tile[k] - large[k]), k).toBeLessThan(k === "height" ? 14 : 3);
            expect(Math.abs(tile[k] - zoomed[k]), `the map, ${k}`).toBeLessThan(1.5);
          }
          await expect.poll(() => hardToTap(page)).toEqual([]);
          // Let go of, the map stays where the player left it.
          await page.locator(".md-lift-ground").dispatchEvent("click");
          await still(page);
          expect((await placeOf(page, hex)).height).toBeCloseTo(zoomed.height, 0);
        }));

    it("the target of an attack, small", ({ expect }) =>
      onPage({ screen: "small" }, async (page) => {
        await openTrial(page, site.url, at("map=entwash&round=2"));
        const before = await orders(page);
        await page.locator('.md-hand [data-card="pathB"]').click();
        await page.locator('.md-opt[data-act="shoot"]').click();
        await page.locator('.md-hex[data-hex="0"]').dispatchEvent("click");
        const units = page.locator(".md-lift-unit");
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

    if (zoom === "map")
      it("a tap on the map counts while it still glides to a hex, phone", ({ expect }) =>
        onPage({ screen: "phone" }, async (page) => {
          await openTrial(page, site.url, at("map=entwash&round=2"));
          const large = page.locator(".md-lift");
          const lay = await placeOf(page, '.md-hex[data-hex="0"]');
          await page.locator('.md-hex[data-hex="1"]').dispatchEvent("click");
          // The tap, in the frame in which the hex comes large: the map is on its way then. It is given on the other
          // hex itself, not by a place on the screen, which that hex has left by the time a slow machine taps there.
          const tapped = await page.evaluate(
            () =>
              new Promise<{ first: string; height: number }>((done) => {
                const frame = () => {
                  const large = document.querySelector(".md-lift");
                  if (!large) return void requestAnimationFrame(frame);
                  const hex = document.querySelector('.md-hex[data-hex="0"] polygon')!;
                  const { left, top, width, height } = hex.getBoundingClientRect();
                  const at = { clientX: left + width / 2, clientY: top + height / 2, bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0 };
                  hex.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1 }));
                  hex.dispatchEvent(new PointerEvent("pointerup", at));
                  hex.dispatchEvent(new MouseEvent("click", at));
                  done({ first: large.textContent ?? "", height });
                };
                requestAnimationFrame(frame);
              }),
          );
          await expect.poll(() => large.textContent().catch(() => tapped.first), { message: "on to another hex" }).not.toBe(tapped.first);
          // And the map goes all the way to that hex, which it had not reached when it was tapped.
          await still(page);
          const now = await placeOf(page, '.md-hex[data-hex="0"] polygon');
          expect(now.height).toBeGreaterThan(lay.height * 1.2);
          expect(tapped.height, "tapped while the map was on its way").toBeLessThan(now.height * 0.9);
        }));

    if (zoom === "map")
      for (const screen of ["small", "phone", "landscape"] as const)
        it(`the map goes on to the hex beside the one it came near for, ${screen}`, ({ expect }) =>
          onPage({ screen }, async (page) => {
            // Two hexes beside each other with two units each: the second is as large already when it is tapped.
            await openTrial(page, site.url, at("map=wold&round=8"));
            const large = page.locator(".md-lift");
            // Once the message of the round is out of sight: while it lies at the foot of the map, less of the map is open.
            await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".md-at-foot > *")].every((m) => getComputedStyle(m).opacity === "0")), { timeout: 20000 }).toBe(true);
            await page.locator('.md-hex[data-hex="2"]').dispatchEvent("click");
            await expect.poll(() => large.count()).toBe(1);
            await still(page);
            const first = await large.textContent();
            const came = await placeOf(page, ".md-lift-rim");
            await page.locator('.md-hex[data-hex="7"]').dispatchEvent("click");
            await expect.poll(() => large.textContent().catch(() => first), { message: "on to another hex" }).not.toBe(first);
            // It comes to where the first one lay, in the open part of the map: it does not stay under the buttons.
            await expect.poll(async () => Math.abs((await placeOf(page, ".md-lift-rim")).x - came.x)).toBeLessThan(3);
            await still(page);
            const [tile, next] = [await placeOf(page, '.md-hex[data-hex="7"] polygon'), await placeOf(page, ".md-lift-rim")];
            for (const k of ["x", "y"] as const) expect(Math.abs(next[k] - tile[k]), `the hex under it, ${k}`).toBeLessThan(3);
            await expect.poll(() => hardToTap(page)).toEqual([]);
          }));
  });

describe.concurrent("a battle of an older version is played on", () => {
  for (const source of FIXTURES)
    for (const [name, battle] of source.battles.filter(([, b]) => b.game.phase !== "over" && !b.tutorial))
      it(`${source.name}: ${name}`, () =>
        onPage({ storage: { "mordaunted:v1": JSON.stringify(battle) } }, async (page) => {
          await page.goto(`${site.url}play/`);
          await page.locator("[data-battle=skirmish]").click();
          await page.waitForSelector(".md-game .md-hex");
          await playOn(page, 2);
          // What was there is still the start of it.
          expect((await saved(page)).actions.slice(0, battle.actions.length)).toEqual(battle.actions);
        }));
});
