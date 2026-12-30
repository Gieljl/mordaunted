// @vitest-environment jsdom
// The order to drive a routed unit back (the Stalingrad rule): on a card as every order that waits for Confirm, though no card in the hand gives it.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { neighbors, getScenario, TERRAIN } from "./engine/data";
import { GameState, newGame, unitOf } from "./engine/engine";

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
const order = () => root.querySelector(".md-order")!;
const saved = (): GameState => JSON.parse(localStorage.getItem("mordaunted:v1")!).game;

const game = newGame("crossroads", 31, { control: "stalingrad" });
game.phase = "play";
game.active = 0;
game.turnsDone = 0;
game.players[0].hand = [{ id: 7800, type: "pathA" }];
game.players[1].hand = [{ id: 7802, type: "static" }];
const sc = getScenario("crossroads");
const routed = unitOf(game, 1, "riflesA");
routed.hex = Number(Object.keys(sc.objectives)[0]);
routed.routed = true;
const back = neighbors(sc, routed.hex).filter((h) => TERRAIN[sc.terrain[h]!].passable)[0];
game.retreat = [{ side: 1, unit: "riflesA", hexes: [back] }];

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
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("driving a routed unit back", () => {
  it("names the order and the unit, and waits for a hex", async () => {
    expect(order().querySelector(".md-order-name")!.textContent).toBe("Drive BackOrc Warband A");
    expect((button(/^Confirm/) as HTMLButtonElement).disabled).toBe(true);
    await click(hex(back));
    expect(order().textContent).toContain(`Back to ${TERRAIN[sc.terrain[back]!].name}`);
    await click(button(/^Confirm/));
    expect(unitOf(saved(), 1, "riflesA").hex).toBe(back);
    expect(saved().retreat).toBeUndefined();
  });

  it("can leave the unit where it stands", async () => {
    await click(button(/^Leave them$/));
    expect(unitOf(saved(), 1, "riflesA").hex).toBe(routed.hex);
    expect(saved().retreat).toBeUndefined();
  });
});
