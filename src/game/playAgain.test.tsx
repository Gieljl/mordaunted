// @vitest-environment jsdom
// The end of a battle on this device: the same battle again with one tap.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { MordauntedGame } from "./MordauntedGame";
import { aiAction } from "./engine/ai";
import { SCENARIOS, type Side, other } from "./engine/data";
import { type GameState, applyAction, newGame } from "./engine/engine";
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
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const stored = () => JSON.parse(localStorage.getItem("mordaunted:v1")!);

afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

/** A battle whose last round has one card left to play: once that is discarded, it ends. */
function lastCard(): GameState {
  const capped = SCENARIOS.find((sc) => sc.roundCap !== undefined)!;
  for (let seed = 1; seed < 200; seed++) {
    let state = newGame(capped.id, seed, { control: "stalingrad", reinforcements: true });
    while (state.phase !== "over") {
      const side: Side = state.phase === "bid" ? (state.bidReady[0] ? 1 : 0) : state.active;
      const cards = [0, 1].map((s) => state.players[s as Side].hand.length);
      if (state.round === capped.roundCap && state.phase === "play" && !state.retreat && cards[side] === 1 && !cards[other(side)]) return state;
      state = applyAction(state, aiAction(state, side)!);
    }
  }
  throw new Error("no battle came down to its last card");
}

it("Play again begins the same battle anew: battlefield, rules, opponent and army", async () => {
  const start = lastCard();
  const me = start.active;
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify({ mode: "ai", ai: "recruit", me, start, actions: [], game: start, startedAt: 1, times: [] }));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
  await click(root.querySelector(".md-hand .md-card"));
  await click(button(/^Discard/));
  expect(stored().game.phase).toBe("over");
  await vi.waitFor(() => expect(button(/^\s*Play again/)).toBeDefined(), { timeout: 6000 });
  expect(button(/^\s*New battle/)).toBeUndefined();

  await click(button(/^\s*Play again/));
  const again = stored();
  expect(again).toMatchObject({ mode: "ai", ai: "recruit", me });
  // The computer may have bid already.
  expect(again.actions.filter((a: { side: Side }) => a.side === me)).toEqual([]);
  expect(again.game).toMatchObject({ scenarioId: start.scenarioId, control: "stalingrad", reinforcements: true, round: 1, phase: "bid" });
  expect(again.start.round).toBe(1);
  expect(again.startedAt).toBeGreaterThan(1);
  expect(button(/^\s*Play again/)).toBeUndefined();
  expect(root.querySelectorAll(".md-hand .md-card")).toHaveLength(4);
}, 20_000);
