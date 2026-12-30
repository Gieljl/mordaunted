// @vitest-environment jsdom
// The enemy's cards on the table: what it plays lies there until its turn ends, and then goes to its discard pile. What comes there from elsewhere falls from above.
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
const falls = () => [...root.querySelectorAll(".md-foe-falls")];
const leaves = () => !!root.querySelector(".md-foe-leaves");

/** Battles against themselves: the first step that is what we look for, with the position before and after it. */
function step(what: (before: GameState, after: GameState) => boolean): [GameState, GameState] {
  for (let seed = 7; seed < 40; seed++) {
    let g = newGame("osgiliath", seed, { turnDiscard: true });
    for (let i = 0; i < 400 && g.phase !== "over"; i++) {
      const next = applyAction(g, aiAction(g, g.phase === "bid" ? (g.bidReady[0] ? 1 : 0) : g.active)!);
      if (what(g, next)) return [g, next];
      g = next;
    }
  }
  throw new Error("no such step");
}
const reserve = (g: GameState) => Object.values(g.players[1].reserve).reduce((a, b) => a + b, 0);
const piled = (g: GameState) => g.players[1].discard.length;
/** The last order of a turn of the Shadow, which takes `n` cards from its reserve. */
const lastOrder = (n: number) => step((a, b) => a.players[1].played.length > 0 && !b.players[1].played.length && a.round === b.round && reserve(a) - reserve(b) === n);

describe("the enemy's cards", () => {
  it("lie there until its turn ends, with the last one, and then go to its discard pile together", async () => {
    const [before, after] = lastOrder(0);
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
    const [before, after] = lastOrder(2);
    for (const props of [{ id: "b" }, { live: false }]) {
      await show(before);
      await show(after, props);
      expect(lies()).toBe(0);
      expect(falls()).toEqual([]);
      expect(pile("discard")).toBe(after.players[1].discard.length);
    }
  });

  it("from its reserve fall on its discard pile one by one, and count there as they land", async () => {
    const [before, after] = step((a, b) => a.players[1].played.length > 0 && b.players[1].played.length > a.players[1].played.length && reserve(a) - reserve(b) === 2);
    await show(before);
    await show(after);
    expect([falls().length, pile("discard")]).toEqual([2, piled(before)]);
    // First the card of the order lies there.
    await wait(600 + 420 - 20);
    expect([falls().length, pile("discard")]).toEqual([2, piled(before)]);
    await wait(30);
    expect([falls().length, pile("discard")]).toEqual([1, piled(before) + 1]);
    await wait(200);
    expect([falls().length, pile("discard")]).toEqual([0, piled(after)]);
  });

  it("from its reserve lie there before those of its turn, when that ends with them", async () => {
    const [before, after] = lastOrder(2);
    const n = before.players[1].played.length + 1;
    await show(before);
    await show(after);
    await wait(600 + 420 + 200 - 20);
    expect([falls().length, pile("discard"), leaves()]).toEqual([1, piled(before) + 1, false]);
    await wait(40);
    expect([falls().length, pile("discard"), leaves(), lies()]).toEqual([0, piled(before) + 2, true, n]);
    await wait(480);
    expect([pile("discard"), lies()]).toEqual([piled(after), 0]);
  });

  it("the Dread it is given and its bid come from above too", async () => {
    const dread = step((a, b) => a.round === b.round && b.players[1].played.length > 0 && a.players[1].reserve.static - b.players[1].reserve.static === 1 && reserve(a) - reserve(b) === 1);
    const bid = step((a, b) => a.phase === "bid" && b.phase === "play" && a.round > 1);
    for (const [before, after] of [dread, bid]) {
      const id = `${before.eventCount}`;
      await show(before, { id });
      await show(after, { id });
      expect([falls().length, pile("discard")]).toEqual([1, piled(before)]);
      expect(falls()[0].querySelector(".md-small")).not.toBeNull();
      await wait(1030);
      expect([falls().length, pile("discard")]).toEqual([0, piled(before) + 1]);
    }
  });

  it("are closed on its piles: only how many there are is told", async () => {
    const [before] = lastOrder(0);
    await show(before);
    const piles = [...root.querySelectorAll('.md-foe-pile[role="img"]')];
    expect(piles.map((p) => p.getAttribute("aria-label"))).toEqual([`Shadow: discard pile, ${pile("discard")} card${pile("discard") === 1 ? "" : "s"}, closed`, `Shadow: draw pile, ${pile("deck")} cards, closed`]);
    expect(root.querySelector(".md-foe-piles .md-small")).toBeNull();
    // Online its bid is not on the table yet, but neither is it in its deck.
    const bids = { ...before, phase: "bid" as const, bidReady: [false, true] as [boolean, boolean] };
    expect(foeTable(bids, 1, true).deck).toBe(before.players[1].deck.length - 1);
  });
});
