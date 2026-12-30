// @vitest-environment jsdom
// Other online battles that wait for the player: on the menu button and in the menu of the battle on screen.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battle-before-undo.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";

let root: HTMLDivElement;
let app: Root;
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
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const online = (id: string, more: object) => ({ id, token: "t", side: 0, scenarioId: "crossroads", clock: "async", createdAt: 1, status: "playing", opponent: "Anna", ...more });

/** A battle against the computer on screen, with these battles online. */
async function open(games: object[]) {
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify(battles.crossroads));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  localStorage.setItem("mordaunted:online", JSON.stringify(games));
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
}
const menuButton = () => root.querySelector("[data-tut=menu]")!;

it("counts the battles with a move or an unread chat message, and leads to them", async () => {
  await open([online("a", { myMove: true }), online("b", { foeChat: 3, chatSeen: 1 }), online("c", {}), online("d", { myMove: true, gone: true })]);
  expect(menuButton().textContent).toBe("2");
  expect(menuButton().getAttribute("aria-label")).toBe("Menu, 2 other battles waiting for you");
  await click(menuButton());
  await click(button(/^Other battles2$/));
  expect(root.querySelector("[role=tab][aria-selected=true]")!.textContent).toBe("Battles2");
});

it("shows no number while nothing waits, and no row without other battles", async () => {
  await open([online("c", {})]);
  expect(menuButton().textContent).toBe("");
  await click(menuButton());
  expect(button(/^Other battles$/)).toBeTruthy();
  await act(async () => app.unmount());
  root.remove();
  await open([]);
  await click(menuButton());
  expect(button(/^Other battles/)).toBeUndefined();
});
