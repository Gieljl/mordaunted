// @vitest-environment jsdom
// The enemy's cards on the table: what it plays lies there until its turn ends, and then goes to its discard pile.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { aiAction } from "./engine/ai";
import { applyAction, newGame, type GameState } from "./engine/engine";
import { FoeCards, foeTable, useFoeTable } from "./FoeCards";
import { REST } from "./cardMotion";

let root: HTMLDivElement;
let app: Root;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
beforeEach(() => {
  vi.useFakeTimers();
  root = document.body.appendChild(document.createElement("div"));
  app = createRoot(root);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
  vi.useRealTimers();
});

const Table = ({ game, live = true, id = "a" }: { game: GameState; live?: boolean; id?: string }) => <FoeCards table={useFoeTable(game, 1, id, { live, online: false })!} side={1} open={false} onOpen={() => {}} />;
const show = (game: GameState, props: { live?: boolean; id?: string } = {}) => act(async () => app.render(<Table game={game} {...props} />));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const pile = (of: "deck" | "discard") => Number(root.querySelector(`.md-foe-${of} b`)!.textContent);
const lies = () => root.querySelectorAll(".md-foe-played > span").length;
const leaves = () => !!root.querySelector(".md-foe-leaves");

/** A battle against itself, state after state, from the first card the Shadow plays in a turn until its turn is over. */
function turnOfShadow() {
  let g = newGame("osgiliath", 7, { turnDiscard: true });
  const states: GameState[] = [];
  for (let i = 0; i < 400 && g.phase !== "over"; i++) {
    const side = g.phase === "bid" ? (g.bidReady[0] ? 1 : 0) : g.active;
    const next = applyAction(g, aiAction(g, side)!);
    const [was, now] = [g.players[1].played.length, next.players[1].played.length];
    if (now || was) states.push(next);
    g = next;
    if (was && !now) return states;
  }
  throw new Error("the Shadow played no turn");
}

describe("the enemy's cards", () => {
  it("lie there until its turn ends, with the last one, and then go to its discard pile together", async () => {
    const states = turnOfShadow();
    const [before, after] = states.slice(-2);
    await show(before);
    const played = before.players[1].played.length;
    expect(lies()).toBe(played);
    expect(pile("discard")).toBe(before.players[1].discard.length);
    await show(after);
    // All of them lie there a moment, and count when they have landed.
    expect(lies()).toBe(played + 1);
    expect(leaves()).toBe(false);
    expect(pile("discard")).toBe(before.players[1].discard.length);
    await wait(600 + REST);
    expect(leaves()).toBe(true);
    await wait(480);
    expect(lies()).toBe(0);
    expect(pile("discard")).toBe(after.players[1].discard.length);
    expect(pile("deck")).toBe(after.players[1].deck.length);
  });

  it("show at once how it is in another battle, and where nothing moves", async () => {
    const [before, after] = turnOfShadow().slice(-2);
    for (const props of [{ id: "b" }, { live: false }]) {
      await show(before);
      await show(after, props);
      expect(lies()).toBe(0);
      expect(pile("discard")).toBe(after.players[1].discard.length);
    }
  });

  it("are closed on its piles: only how many there are is told", async () => {
    const [before] = turnOfShadow().slice(-2);
    await show(before);
    const piles = [...root.querySelectorAll('.md-foe-pile[role="img"]')];
    expect(piles.map((p) => p.getAttribute("aria-label"))).toEqual([`Shadow: discard pile, ${pile("discard")} card${pile("discard") === 1 ? "" : "s"}, closed`, `Shadow: draw pile, ${pile("deck")} cards, closed`]);
    expect(root.querySelector(".md-foe-piles .md-small")).toBeNull();
    // Online its bid is not on the table yet, but neither is it in its deck.
    const bids = { ...before, phase: "bid" as const, bidReady: [false, true] as [boolean, boolean] };
    expect(foeTable(bids, 1, true).deck).toBe(before.players[1].deck.length - 1);
  });
});
