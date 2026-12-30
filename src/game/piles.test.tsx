// @vitest-environment jsdom
// The draw and the discard pile on the battle screen, in a battle saved by an older version.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { pileStyle, setPileStyle } from "./pileStyle";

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
const click = async (b: HTMLElement | null | undefined) => {
  expect(b).toBeTruthy();
  await act(async () => b!.click());
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const pile = (which: "deck" | "discard") => root.querySelector<HTMLElement>(`[data-pile="${which}"]`);
const mine = battles.amonsul.game.players[0];

beforeEach(async () => {
  localStorage.clear();
  setPileStyle("map");
  localStorage.setItem("mordaunted:v1", JSON.stringify(battles.amonsul));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("the draw and the discard pile", () => {
  it("show how many cards they hold, on the map unless the player picked another place", async () => {
    expect(pileStyle()).toBe("map");
    for (const style of ["hand", "map", "bar"] as const) {
      await act(async () => setPileStyle(style));
      expect(localStorage.getItem("mordaunted:piles")).toBe(style);
      expect(root.querySelectorAll("[data-pile]")).toHaveLength(2);
      expect(pile("deck")!.textContent).toContain(String(mine.deck.length));
      expect(pile("discard")!.textContent).toContain(String(mine.discard.length));
      expect(!!pile("deck")!.closest(".md-hand")).toBe(style === "hand");
      expect(!!pile("deck")!.closest(".md-main")).toBe(style === "map");
    }
  });

  /** The titles of the sheets that lie open over the map. */
  const sheets = () => [...root.querySelectorAll(".md-slide-open .md-sheet h2")].map((h) => h.textContent);
  const cross = () => root.querySelector<HTMLElement>('.md-slide-open .md-sheet [aria-label="Close"]');

  it("lie apart from the cards that are played: those are beside the hand, and a tap shows them", async () => {
    await act(async () => app.unmount());
    const battle = structuredClone(battles.amonsul);
    const me = battle.game.players[0];
    me.played = me.hand.splice(0, 1);
    localStorage.setItem("mordaunted:v1", JSON.stringify(battle));
    app = createRoot(root);
    await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
    await click(root.querySelector("[data-battle=skirmish]"));
    expect(pile("discard")!.querySelector("b")!.textContent).toBe(String(me.discard.length));
    const played = () => root.querySelector<HTMLElement>(".md-played");
    expect([...played()!.querySelectorAll<HTMLElement>("[data-id]")].map((c) => Number(c.dataset.id))).toEqual([me.played[0].id]);
    await click(pile("discard"));
    expect(sheets()).toEqual([`Discard pile · ${me.discard.length}`]);
    // One sheet at a time. This battle began when they lay there until the round ended, and went over to the turn.
    await click(played());
    expect(sheets()).toEqual(["Played this turn · 1"]);
    expect(root.querySelector(".md-slide-open .md-cardpile-view p")!.textContent).toContain("when the turn ends");
    expect(root.querySelectorAll(".md-slide-open .md-minicard")).toHaveLength(1);
    await click(played());
    expect(sheets()).toEqual([]);
  });

  it("opens on a tap with every discarded card, each opening its details, and closes on the next", async () => {
    await click(pile("discard"));
    expect(sheets()).toEqual([`Discard pile · ${mine.discard.length}`]);
    const cards = [...root.querySelectorAll<HTMLElement>(".md-minicard")];
    expect(cards).toHaveLength(new Set(mine.discard.map((c) => c.type)).size);
    await click(cards[0]);
    // One sheet at a time: put away, it shows again what it was opened from.
    expect(sheets()).toHaveLength(1);
    expect(sheets()[0]).toMatch(/^Alliance /);
    await click(cross());
    expect(sheets()).toEqual([`Discard pile · ${mine.discard.length}`]);
    await click(pile("discard"));
    expect(sheets()).toEqual([]);
  });

  it("makes way for Forces, and what was chosen for an order comes back", async () => {
    const forces = () => root.querySelector<HTMLElement>(".md-forces-btn");
    await click(root.querySelector<HTMLElement>(".md-hand [data-card]"));
    expect(root.querySelector('.md-risen[aria-hidden="false"]')).not.toBeNull();
    await click(pile("discard"));
    expect(root.querySelector('.md-risen[aria-hidden="false"]')).toBeNull();
    await click(forces());
    expect(sheets()).toEqual(["Forces"]);
    expect(forces()!.getAttribute("aria-pressed")).toBe("true");
    // Escape puts it away, as it does every sheet.
    await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })));
    expect(sheets()).toEqual([]);
    expect(root.querySelector('.md-risen[aria-hidden="false"]')).not.toBeNull();
  });
});
