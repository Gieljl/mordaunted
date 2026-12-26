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
  setPileStyle("hand");
  localStorage.setItem("mordaunted:v1", JSON.stringify(battles.amonsul));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click([...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? "")));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("the draw and the discard pile", () => {
  it("show how many cards they hold, by the hand unless the player picked another place", async () => {
    expect(pileStyle()).toBe("hand");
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

  it("opens on a tap with every discarded card, each opening its explanation, and closes on the next", async () => {
    await click(pile("discard"));
    expect(root.querySelector(".md-slide-open .md-cardpile-view")).not.toBeNull();
    const cards = [...root.querySelectorAll<HTMLElement>(".md-minicard")];
    expect(cards).toHaveLength(new Set(mine.discard.map((c) => c.type)).size);
    await click(cards[0]);
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    await click(root.querySelector<HTMLElement>('[role="dialog"] [aria-label="Close"]'));
    await click(pile("discard"));
    expect(root.querySelector(".md-slide-open .md-cardpile-view")).toBeNull();
  });
});
