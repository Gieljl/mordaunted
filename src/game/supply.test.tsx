// @vitest-environment jsdom
// The reserves beside the board: a stack for every card a side can still take, with how many are left of it.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MordauntedGame } from "./MordauntedGame";
import { SupplyOnTable, stacksOf, supplyCount } from "./Supply";
import { CARD_TYPES, CardType } from "./engine/data";
import { newGame } from "./engine/engine";
import battles from "./fixtures/battles-before-reinforcements.json";
import { RELEASES } from "./news";
import { setWorld } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("a reserve beside the board", () => {
  const box = document.createElement("div");
  const root = createRoot(box);
  const game = newGame("walledtown", 5);
  const mine = game.players[0];
  const seen: string[] = [];
  const draw = (side: 0 | 1, reach = true) => act(() => root.render(<SupplyOnTable game={game} side={side} mine={side === 0} reach={reach} onInfo={(type) => seen.push(`${side} ${type}`)} />));
  afterAll(() => act(() => root.unmount()));
  afterEach(() => act(() => setWorld("middleEarth")));
  const stacks = () => [...box.querySelectorAll<HTMLElement>(".md-stack")];

  it("has a stack for each card with any left, in the order of Forces, with how many on its tab", () => {
    draw(0);
    const left = CARD_TYPES.filter((type) => mine.reserve[type] > 0);
    expect(left.length).toBeGreaterThan(5);
    expect(stacks().map((s) => s.dataset.type)).toEqual(left);
    expect(stacks().map((s) => s.querySelector("b")!.textContent)).toEqual(left.map((type) => String(mine.reserve[type])));
    expect(box.querySelector("h2")!.textContent).toBe(`Your reserve ${left.reduce((sum, type) => sum + mine.reserve[type], 0)}`);
    expect(supplyCount(game, 0)).toBe(left.reduce((sum, type) => sum + mine.reserve[type], 0));
  });

  it("is as thick as it has cards, up to four", () => {
    draw(0);
    expect(stacks().map((s) => Number(s.dataset.n))).toEqual(stacksOf(game, 0).map((s) => Math.min(4, s.n)));
  });

  it("loses the stack of a card that is taken to the last one", () => {
    const type = stacksOf(game, 0)[0].type;
    const had = mine.reserve[type];
    mine.reserve[type] = 0;
    draw(0);
    expect(stacks().some((s) => s.dataset.type === type)).toBe(false);
    mine.reserve[type] = had;
  });

  it("copes with a battle from before a card came: no count is no stack", () => {
    const old = JSON.parse(JSON.stringify(game)) as typeof game;
    const type = stacksOf(old, 0)[1].type;
    delete (old.players[0].reserve as Partial<Record<CardType, number>>)[type];
    expect(stacksOf(old, 0).some((s) => s.type === type)).toBe(false);
    expect(stacksOf(old, 0)).toHaveLength(stacksOf(game, 0).length - 1);
  });

  it("shows the enemy's as open as the player's own, and tells what a card does at a tap", () => {
    draw(1);
    expect(box.querySelector("h2")!.textContent).toBe(`Enemy reserve ${supplyCount(game, 1)}`);
    expect(stacks()).toHaveLength(stacksOf(game, 1).length);
    act(() => stacks()[0].click());
    draw(0);
    act(() => stacks()[0].click());
    expect(seen).toEqual([`1 ${stacksOf(game, 1)[0].type}`, `0 ${stacksOf(game, 0)[0].type}`]);
  });

  it("keeps its stacks out of the way of the Tab key while it lies out of sight", () => {
    draw(0, false);
    expect(stacks().every((s) => s.tabIndex === -1)).toBe(true);
    draw(0);
    expect(stacks().every((s) => s.tabIndex === 0)).toBe(true);
  });

  it("is the supply in 1944, with the names of that world", () => {
    act(() => setWorld("ww2"));
    draw(0);
    expect(box.querySelector("h2")!.textContent).toMatch(/^Your supply /);
    expect(stacks()[0].getAttribute("aria-label")).not.toMatch(/reserve/i);
  });
});

// In the whole game: a battle saved by an older version, which has both reserves on the table beside its board.
describe("the reserves in a battle", () => {
  beforeAll(() => {
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView ??= () => {};
  });

  async function battle(check: (root: HTMLElement) => Promise<void>) {
    localStorage.clear();
    const { ai: _, ...saved } = battles.walledtown;
    localStorage.setItem("mordaunted:v1", JSON.stringify({ ...saved, mode: "hotseat" }));
    localStorage.setItem("mordaunted:tutorial-done", "1");
    localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
    const root = document.createElement("div");
    document.body.appendChild(root);
    const app = createRoot(root);
    try {
      await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
      await act(async () => root.querySelector<HTMLElement>("[data-battle=skirmish]")!.click());
      await check(root);
    } finally {
      await act(async () => app.unmount());
      root.remove();
    }
  }
  const button = (root: HTMLElement) => root.querySelector<HTMLButtonElement>(".md-tools .md-supply-btn");
  const lying = (root: HTMLElement, side: "mine" | "foe") => [...root.querySelectorAll<HTMLElement>(`.md-map .md-beside[data-side="${side}"] .md-stack`)];

  it("lie on the table on both sides of the board, the enemy's as open as the player's own", () =>
    battle(async (root) => {
      const { game } = battles.walledtown as unknown as { game: Parameters<typeof stacksOf>[0] };
      const viewer = game.active;
      expect(lying(root, "mine").map((s) => s.dataset.type)).toEqual(stacksOf(game, viewer).map((s) => s.type));
      expect(lying(root, "foe").map((s) => s.dataset.type)).toEqual(stacksOf(game, viewer === 0 ? 1 : 0).map((s) => s.type));
      // The enemy's lies left of the board, before the player's own.
      expect([...root.querySelectorAll<HTMLElement>(".md-map .md-beside")].map((b) => b.dataset.side)).toEqual(["foe", "mine"]);
    }));

  it("has a button that brings the map to the player's own and back, and a stack tells what its card does", () =>
    battle(async (root) => {
      expect(button(root)!.getAttribute("aria-pressed")).toBe("false");
      expect(lying(root, "mine").every((s) => s.tabIndex === -1)).toBe(true);
      await act(async () => button(root)!.click());
      expect(button(root)!.getAttribute("aria-pressed")).toBe("true");
      expect(lying(root, "mine").every((s) => s.tabIndex === 0)).toBe(true);
      // Its details lie over it as a sheet; putting them away leaves the map at the reserve.
      await act(async () => lying(root, "mine")[0].click());
      expect(root.querySelector(".md-main .md-sheet h2")!.textContent).toContain(lying(root, "mine")[0].getAttribute("aria-label")!.split(":")[0]);
      await act(async () => root.querySelector<HTMLElement>(".md-main .md-sheet header button")!.click());
      expect(button(root)!.getAttribute("aria-pressed")).toBe("true");
      await act(async () => button(root)!.click());
      expect(button(root)!.getAttribute("aria-pressed")).toBe("false");
    }));

  it("goes back from it when a card of the hand is picked, and Escape does too", () =>
    battle(async (root) => {
      await act(async () => button(root)!.click());
      await act(async () => root.querySelector<HTMLElement>(".md-hand [data-card]")!.click());
      expect(button(root)!.getAttribute("aria-pressed")).toBe("false");
      expect(root.querySelector('.md-risen[aria-hidden="false"]')).not.toBeNull();
      await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      await act(async () => button(root)!.click());
      expect(button(root)!.getAttribute("aria-pressed")).toBe("true");
      await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      expect(button(root)!.getAttribute("aria-pressed")).toBe("false");
    }));

  it("keeps them on the table in History, as they lay then, without the button", () =>
    battle(async (root) => {
      await act(async () => root.querySelector<HTMLElement>('.md-tools button[aria-label="History"]')!.click());
      expect(button(root)).toBeNull();
      expect(lying(root, "mine").length).toBeGreaterThan(0);
      expect(lying(root, "foe").length).toBeGreaterThan(0);
    }));
});
