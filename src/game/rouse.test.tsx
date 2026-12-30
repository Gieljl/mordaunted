// @vitest-environment jsdom
// Rouse, in the whole game: one button for the giants, all of them on a hex go
// together, and on that hex drawn large some of them can be left behind.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { GameState, cardOptions, newGame, unitOf } from "./engine/engine";
import { getScenario, neighbors } from "./engine/data";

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
const picks = () => root.querySelectorAll(".md-hl-pick").length;
const rouse = () => root.querySelectorAll('[data-act="advance"]');
/** The giants on the large hex that go. */
const going = () => [...root.querySelectorAll('.md-lift-unit[aria-pressed="true"]')].map((b) => b.getAttribute("aria-label"));

const START = newGame("wold", 7);
/** The Ents' camp, and a hex next to it that they can enter. */
const HOME = 0;
const wold = getScenario("wold");
const free = (h: number) => !!wold.terrain[h] && !wold.noGiants.includes(h);
const NEXT = neighbors(wold, HOME).find(free)!;
const GIANTS = ["giantLight", "giantHeavy1", "giantHeavy2"] as const;

/** My orders, with the Ent Elder in the hand, spearmen next to the Ents, and these giants on their own hex. */
async function open(change: (game: GameState) => void = () => {}) {
  const game = structuredClone(START);
  Object.assign(game, { phase: "play", active: 0, bidReady: [true, true] });
  game.players[0].hand = [{ id: 7900, type: "giantCommander" }];
  for (const id of GIANTS) unitOf(game, 0, id).hex = HOME;
  unitOf(game, 0, "riflesA").hex = NEXT;
  change(game);
  localStorage.setItem("mordaunted:v1", JSON.stringify({ mode: "hotseat", start: START, actions: [], game, startedAt: 1, times: [] }));
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
  if (button(/ready/i)) await click(button(/ready/i));
  await click(root.querySelector('[data-card="giantCommander"]'));
  return game;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("Rouse", () => {
  it("is one button, and moves all giants of the only hex to the hex tapped next", async () => {
    const game = await open();
    expect(cardOptions(game, 0, game.players[0].hand[0]).filter((o) => o.act === "advance").length).toBe(7);
    expect(rouse()).toHaveLength(1);
    expect(rouse()[0].textContent).toContain("Rouse");
    await click(rouse()[0]);
    expect(panel()).toMatch(/Tap a hex for .+, .+ and .+\./);
    await click(hex(NEXT));
    await click(button(/^Confirm/));
    expect(GIANTS.map((id) => unitOf(saved(), 0, id).hex)).toEqual([NEXT, NEXT, NEXT]);
  });

  it("leaves a giant behind that is tapped on the large hex", async () => {
    await open();
    await click(rouse()[0]);
    await click(hex(HOME));
    await vi.waitFor(() => expect(going()).toHaveLength(3));
    await click(root.querySelector('.md-lift [aria-label="Young Ent"]'));
    expect(going()).toHaveLength(2);
    expect(going()).not.toContain("Young Ent");
    await click(button(/^Done$/));
    expect(root.querySelector(".md-lift")).toBeNull();
    expect(panel()).not.toContain("Young Ent");
    await click(hex(NEXT));
    await click(button(/^Confirm/));
    expect(GIANTS.map((id) => unitOf(saved(), 0, id).hex)).toEqual([HOME, NEXT, NEXT]);
  });

  it("goes on only with a giant chosen, and takes a tapped one along again", async () => {
    await open();
    await click(rouse()[0]);
    await click(hex(HOME));
    await vi.waitFor(() => expect(going()).toHaveLength(3));
    for (const b of root.querySelectorAll(".md-lift-unit[aria-pressed]")) await click(b);
    expect(going()).toEqual([]);
    expect(panel()).toContain("Tap who goes.");
    expect(button(/^Done$/)!.disabled).toBe(true);
    await click(root.querySelector('.md-lift [aria-label="Oak Ent X"]'));
    expect(going()).toEqual(["Oak Ent X"]);
    expect(button(/^Done$/)!.disabled).toBe(false);
    // Back only puts the hex back; once more, and the card has its actions again.
    await click(button(/^Back$/));
    expect(panel()).toContain("Tap a hex for Oak Ent X.");
    await click(button(/^Back$/));
    expect(rouse()).toHaveLength(1);
  });

  it("rings the hexes to choose from where giants stand on more than one", async () => {
    await open((game) => {
      const far = wold.terrain.findIndex((_, h) => free(h) && h !== HOME && !neighbors(wold, HOME).includes(h) && game.units.every((u) => u.hex !== h));
      unitOf(game, 0, "giantLight").hex = far;
      unitOf(game, 0, "riflesB").hex = neighbors(wold, far).find((h) => free(h) && h !== HOME)!;
    });
    await click(rouse()[0]);
    expect(picks()).toBe(2);
    expect(panel()).toContain("Tap a hex with a brown ring.");
    const at = unitOf(saved(), 0, "giantLight").hex;
    await click(hex(at));
    expect(panel()).toContain("Tap a hex for Young Ent.");
    // The other hex takes its place, with both giants on it.
    await click(hex(HOME));
    expect(panel()).toMatch(/Tap a hex for .+ and .+\./);
    expect(panel()).not.toContain("Young Ent");
  });

  it("says why when no giant can go", async () => {
    await open((game) => {
      for (const u of game.units) if (u.side === 0 && u.hex >= 0 && !u.id.startsWith("giant")) u.hex = -1;
    });
    expect(rouse()).toHaveLength(0);
    await click(button(/^Rouse$/));
    expect(root.querySelector(".md-why")!.textContent).toContain("next to a hex with a unit of yours");
  });
});
