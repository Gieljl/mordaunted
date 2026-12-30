// @vitest-environment jsdom
// Undo and the choice of army, in the whole game.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battle-before-undo.json";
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

let root: HTMLDivElement;
let app: Root;
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const stored = () => JSON.parse(localStorage.getItem("mordaunted:v1")!);

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify(battles.crossroads));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

it("Undo gives back a card that fell back, on a battle saved before Undo came", async () => {
  await click(root.querySelector("[data-battle=skirmish]"));
  expect(button(/^\s*Undo/)).toBeUndefined();
  const was = stored();
  await click(root.querySelector(".md-hand [data-card='riflesB']"));
  await click(button(/Fall Back/));
  expect(stored().actions).toHaveLength(was.actions.length + 1);
  await click(button(/^\s*Undo/));
  expect(stored().actions).toEqual(was.actions);
  expect(stored().game.players).toEqual(was.game.players);
  expect(stored().times).toHaveLength(was.actions.length);
  expect(button(/^\s*Undo/)).toBeUndefined();
});

it("the player can lead the Shadow against the computer", async () => {
  await click(button(/^Skirmish/));
  await click(button(/^Shadow$/));
  await click(button(/^(Start|Begin|To battle|New)/));
  const yes = button(/^(Abandon|Replace|Start new|Begin|Yes)/);
  if (stored().me !== 1 && yes) await click(yes);
  expect(stored()).toMatchObject({ mode: "ai", me: 1 });
  await act(async () => new Promise((r) => setTimeout(r, 1500)));
  // The computer bids for the Alliance, and waits for the player.
  expect(stored().game.bidReady).toEqual([true, false]);
});
