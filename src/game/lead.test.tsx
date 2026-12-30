// @vitest-environment jsdom
// Lead, in the whole game: one button for all units, the unit chosen on the map
// by a tap, the units of one hex on that hex drawn large.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { GameState, cardOptions, unitOf } from "./engine/engine";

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
const hex = (h: number) => root.querySelector(`.md-hex[data-hex="${h}"]`);
const panel = () => root.querySelector(".md-order")!.textContent;
const saved = (): GameState => JSON.parse(localStorage.getItem("mordaunted:v1")!).game;

/** The units on the large hex, by name. */
const large = () => [...root.querySelectorAll(".md-lift-unit")].map((b) => b.getAttribute("aria-label"));
const picks = () => root.querySelectorAll(".md-hl-pick").length;

// Alliance on this battle: Elf Archers A and B on hex 17, Rangers A alone on 9. The Captain's Guide is called "Lead".
const game = structuredClone(battles.walledtown.game) as unknown as GameState;
game.players[0].hand = [{ id: 7900, type: "captain" }];
const options = cardOptions(game, 0, game.players[0].hand[0]).filter((o) => o.act === "guide" && o.enabled);
const hexes = new Set(options.map((o) => unitOf(game, 0, o.mover!).hex));
const to = options.find((o) => o.mover === "pathA")!.targets![0];

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify({ ...battles.walledtown, game }));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
  await click(root.querySelector('[data-card="captain"]'));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("Lead", () => {
  it("is one button, and rings every hex with a unit that can go", async () => {
    expect(root.querySelectorAll('[data-act="guide"]')).toHaveLength(1);
    await click(root.querySelector('[data-act="guide"]'));
    expect(picks()).toBe(hexes.size);
  });

  it("moves the unit tapped on the map to the hex tapped next", async () => {
    await click(root.querySelector('[data-act="guide"]'));
    await click(hex(9));
    expect(panel()).toContain("Tap a hex for Rangers A.");
    // Dashed can be chosen, solid is chosen: the chosen hex trades one for the other.
    const open = root.querySelectorAll(".md-hl-move").length;
    await click(hex(to));
    expect(root.querySelectorAll(".md-hl-move")).toHaveLength(open - 1);
    expect(root.querySelectorAll(".md-hl-done-move")).toHaveLength(1);
    await click(button(/^Confirm/));
    expect(unitOf(saved(), 0, "pathA").hex).toBe(to);
  });

  it("lifts a hex with several units out of the map to choose from, and lets go of a unit whose hex is tapped again", async () => {
    await click(root.querySelector('[data-act="guide"]'));
    await click(hex(17));
    await vi.waitFor(() => expect(large()).toEqual(expect.arrayContaining(["Elf Archers A", "Elf Archers B"])));
    expect(panel()).toContain("Tap the unit to lead");
    await click(root.querySelector('.md-lift [aria-label="Elf Archers B"]'));
    expect(panel()).toContain("Tap a hex for Elf Archers B.");
    expect(large()).toEqual([]);
    // Tapped again: the large hex is back, with no unit chosen.
    await click(hex(17));
    expect(panel()).toContain("Tap the unit to lead");
    await click(hex(17));
    expect(picks()).toBe(hexes.size);
    await click(button(/^Back$/));
    expect(root.querySelector('[data-act="guide"]')).not.toBeNull();
  });
});
