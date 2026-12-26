// @vitest-environment jsdom
// The compass on the map, in the whole game: a battle saved by an older
// version, played by two on one device, with the Shadow to give orders.
import { act } from "react";
import { createRoot } from "react-dom/client";
import battles from "./fixtures/battles-before-reinforcements.json";
import { Side, getScenario } from "./engine/data";
import { hexCenter, turnedMap } from "./MapView";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";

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

async function battle(active: Side, check: (root: HTMLElement, north: () => boolean) => Promise<void>) {
  localStorage.clear();
  const { ai: _, ...saved } = battles.walledtown;
  localStorage.setItem("mordaunted:v1", JSON.stringify({ ...saved, mode: "hotseat", game: { ...saved.game, active } }));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  const root = document.createElement("div");
  document.body.appendChild(root);
  const app = createRoot(root);
  const sc = getScenario("walledtown");
  const hex = sc.terrain.findIndex((t) => !!t);
  /** Whether the first hex is drawn where it lies with the north at the top; it must be there or opposite. */
  const north = () => {
    const at = root.querySelector(`.md-main .md-map [data-hex="${hex}"] polygon`)!.getAttribute("points")!.split(" ").map((p) => p.split(",").map(Number));
    const y = at.reduce((sum, p) => sum + p[1], 0) / at.length;
    const [up, down] = [hexCenter(sc, hex).y, hexCenter(turnedMap(sc), hex).y];
    expect(Math.min(Math.abs(y - up), Math.abs(y - down))).toBeLessThan(0.5);
    return Math.abs(y - up) < 0.5;
  };
  try {
    await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
    await act(async () => [...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? ""))!.click());
    await check(root, north);
  } finally {
    await act(async () => app.unmount());
    root.remove();
  }
}

describe("the compass on the map", () => {
  it("lets the Shadow play up the screen, and turns the map round and back", () =>
    battle(1, async (root, north) => {
      const compass = () => root.querySelector<HTMLButtonElement>(".md-map-turn")!;
      expect(north()).toBe(false);
      await act(async () => compass().click());
      expect(north()).toBe(true);
      await act(async () => compass().click());
      expect(north()).toBe(false);
    }));

  it("leaves the map as it is for the Alliance, who start in the south", () => battle(0, async (_, north) => expect(north()).toBe(true)));
});
