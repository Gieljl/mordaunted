// @vitest-environment jsdom
// The scouts' Dash on the battle screen: two hexes, tapped one after the other, that both lie next to the scouts.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { distance, getScenario } from "./engine/data";
import { GameState, cardOptions, newGame, unitOf, waypoints } from "./engine/engine";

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

// The Alliance calls its scouts' Dash "Range Ahead".
const game = newGame("crossroads", 31);
game.phase = "play";
game.active = 0;
game.turnsDone = 0;
game.players[0].hand = [{ id: 7800, type: "pathA" }, { id: 7801, type: "static" }];
game.players[1].hand = [{ id: 7802, type: "static" }];
const scouts = unitOf(game, 0, "pathA");
game.paths[0] = [scouts.hex];
const sc = getScenario("crossroads");
const second = cardOptions(game, 0, game.players[0].hand[0])
  .find((o) => o.act === "move")!
  .targets!.find((h) => distance(sc, scouts.hex, h) === 1 && waypoints(game, scouts, h).length > 0)!;
const first = waypoints(game, scouts, second)[0];

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify({ ...battles.amonsul, game }));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
  await click(root.querySelector('[data-card="pathA"]'));
  await click(button(/Range Ahead/));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("a Dash over two hexes next to the scouts", () => {
  it("enters the hex tapped first, then the second, and opens both", async () => {
    await click(hex(first));
    await click(hex(second));
    // The order is on a card of its own, with the unit that carries it out.
    expect(root.querySelector(".md-order-name")!.textContent).toBe("Range AheadRangers A");
    expect(panel()).toContain("Two hexes, to ");
    expect(panel()).toContain("New paths put 2 Dread");
    await click(button(/^Confirm/));
    expect(unitOf(saved(), 0, "pathA").hex).toBe(second);
    expect(saved().paths[0]).toEqual([scouts.hex, first, second]);
  });

  it("goes straight to the second hex when that is tapped again", async () => {
    await click(hex(first));
    await click(hex(second));
    await click(hex(second));
    expect(panel()).toContain("A new path puts 1 Dread");
    await click(button(/^Confirm/));
    expect(saved().paths[0]).toEqual([scouts.hex, second]);
  });
});
