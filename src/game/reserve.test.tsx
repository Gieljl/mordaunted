// @vitest-environment jsdom
// Taking cards from the reserve (Summon, Entmoot), in the whole game: the
// reserve lies on the order itself, a tap picks a card, and Confirm takes them.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { MordauntedGame } from "./MordauntedGame";
import { tapped } from "./ReinforceOrder";
import { RELEASES } from "./news";
import { GameState, newGame, unitOf } from "./engine/engine";
import type { CardType } from "./engine/data";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

let root: HTMLDivElement;
let app: Root;
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const saved = (): GameState => JSON.parse(localStorage.getItem("mordaunted:v1")!).game;
const cards = () => [...root.querySelectorAll<HTMLElement>(".md-reserve-card")];
const tap = (name: string) => click(cards().find((b) => b.getAttribute("aria-label")!.startsWith(`${name}:`)));
const says = () => root.querySelector(".md-order")!.textContent!;
const confirm = () => root.querySelector<HTMLButtonElement>('.md-order [data-tut="confirm"]')!;

/** My orders, with this card in the hand and its order to take cards open. */
async function open(type: CardType, change: (game: GameState) => void = () => {}) {
  const start = newGame("wold", 7);
  const game = structuredClone(start);
  Object.assign(game, { phase: "play", active: 0, bidReady: [true, true] });
  game.players[0].hand = [{ id: 7900, type }, { id: 7901, type: "static" }];
  change(game);
  localStorage.setItem("mordaunted:v1", JSON.stringify({ mode: "hotseat", start, actions: [], game, startedAt: 1, times: [] }));
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
  if (button(/ready/i)) await click(button(/ready/i));
  await click(root.querySelector(`[data-card="${type}"]`));
  await click(root.querySelector('[data-act="reinforce"]'));
  return game;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
});
afterEach(async () => {
  await act(async () => app?.unmount());
  root?.remove();
});

describe("a tap on a card of the reserve", () => {
  it("takes one more of it, and all of it back once there is no room or no card left", () => {
    expect(tapped([], "riflesA", 3, 2)).toEqual(["riflesA"]);
    expect(tapped(["riflesA"], "riflesA", 3, 2)).toEqual(["riflesA", "riflesA"]);
    expect(tapped(["riflesA", "riflesA"], "riflesA", 3, 2)).toEqual([]);
    expect(tapped(["riflesA", "pathA", "riflesA"], "riflesA", 3, 5)).toEqual(["pathA"]);
    expect(tapped(["riflesA", "pathA", "riflesA"], "heavyA", 3, 5)).toEqual(["riflesA", "pathA", "riflesA"]);
  });
  it("changes the card where there is room for one only", () => {
    expect(tapped(["riflesA"], "pathA", 1, 3)).toEqual(["pathA"]);
    expect(tapped(["pathA"], "pathA", 1, 3)).toEqual([]);
  });
});

describe("an order for cards from the reserve", () => {
  it("lies on the open card, beside the map, and not in a popup over it", async () => {
    await open("major");
    expect(root.querySelector(".md-backdrop")).toBeNull();
    expect(cards().length).toBeGreaterThan(5);
    expect(says()).toContain("Pick up to 3 cards.");
    expect(confirm().disabled).toBe(true);
  });

  it("puts the tapped cards on the discard pile", async () => {
    const before = await open("major");
    await tap("Spearmen A");
    await tap("Spearmen A");
    await tap("Rangers A");
    expect(says()).toContain("3 of 3 cards picked.");
    expect([...root.querySelectorAll(".md-reserve-n")].map((b) => b.textContent)).toEqual(["+2", "+1"]);
    await click(confirm());
    const { reserve, discard } = saved().players[0];
    expect(reserve.riflesA).toBe(before.players[0].reserve.riflesA - 2);
    expect(reserve.pathA).toBe(before.players[0].reserve.pathA - 1);
    expect(discard.map((c) => c.type).sort()).toEqual(["pathA", "riflesA", "riflesA"]);
  });

  it("tells how to take another of the same card, and how to put it back", async () => {
    await open("major");
    await tap("Spearmen A");
    expect(says()).toContain("Tap a card again for one more of it.");
    await tap("Spearmen A");
    await tap("Spearmen A");
    expect(says()).toContain("Tap a picked card again to put it back.");
    await tap("Spearmen A");
    expect(says()).toContain("Pick up to 3 cards.");
  });

  it("says that a unit off the board comes once its card is played, and leaves it off", async () => {
    await open("major", (game) => void (unitOf(game, 0, "riflesB").hex = -1));
    await tap("Spearmen B");
    expect(says()).toContain("Spearmen B comes to your camp once you play its card.");
    await click(confirm());
    expect(unitOf(saved(), 0, "riflesB").hex).toBe(-1);
    expect(saved().players[0].discard.map((c) => c.type)).toEqual(["riflesB"]);
  });

  it("puts it in the camp at once in a battle begun before that was the rule, and says so", async () => {
    await open("major", (game) => {
      delete game.joinOnPlay;
      unitOf(game, 0, "riflesB").hex = -1;
    });
    await tap("Spearmen B");
    expect(says()).toContain("Spearmen B comes back at your camp.");
    await click(confirm());
    expect(unitOf(saved(), 0, "riflesB").hex).toBeGreaterThanOrEqual(0);
  });

  it("goes back to the actions of the card with Back and with Escape", async () => {
    await open("major");
    await click(button(/^Back$/));
    expect(cards()).toHaveLength(0);
    await click(root.querySelector('[data-act="reinforce"]'));
    expect(cards().length).toBeGreaterThan(0);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(cards()).toHaveLength(0);
    expect(root.querySelector('[data-act="reinforce"]')).not.toBeNull();
  });
});
