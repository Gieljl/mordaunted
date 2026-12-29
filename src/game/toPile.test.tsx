// @vitest-environment jsdom
// The piles on screen while cards are on their way to the discard pile (ToPile.tsx): a card counts once it has landed.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { usePiles } from "./ToPile";
import { aiAction } from "./engine/ai";
import { Action, GameState, applyAction, newGame } from "./engine/engine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia;

type Piles = ReturnType<typeof usePiles>;
const ids = (cards: { id: number }[]) => cards.map((c) => c.id);
const sorted = (cards: { id: number }[]) => ids(cards).sort((a, b) => a - b);

/** The first of my actions in a battle between two computers that is what we look for, with the battle before and after it. */
function find(what: (was: GameState, now: GameState, action: Action) => boolean) {
  for (let seed = 3; seed < 40; seed++) {
    let was = newGame("crossroads", seed);
    while (was.phase !== "over") {
      const side = was.phase === "bid" ? (was.bidReady[0] ? 1 : 0) : was.active;
      const action = aiAction(was, side);
      if (!action) break;
      const now = applyAction(was, action);
      if (side === 0 && was.phase === "play" && now.phase !== "over" && what(was, now, action)) return { was, now };
      was = now;
    }
  }
  throw new Error("No such battle.");
}

describe("the piles while cards fly to the discard pile", () => {
  const root = createRoot(document.createElement("div"));
  let piles: Piles;
  const show = (game: GameState, { covered = false, roundEnds = false, key = "a" } = {}) => {
    const Harness = () => ((piles = usePiles(game, 0, key, { live: true, covered, roundEnds })), null);
    // One and the same component for every state, as the game itself is.
    act(() => root.render(<Table of={Harness} />));
  };
  const Table = ({ of }: { of: () => null }) => of();
  const land = () => act(() => piles.land(piles.flying[0].card.id));
  const mine = (g: GameState) => g.players[0];
  const all = (g: GameState) => [...mine(g).discard, ...mine(g).played];

  beforeEach(() => {
    Element.prototype.animate = (() => ({})) as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate");
    show(newGame("crossroads", 1), { key: "between" });
  });

  it("counts the cards from the reserve and that of the order as each lands, the order's own on top", () => {
    const { was, now } = find((a, b, action) => action.t === "play" && action.act === "reinforce" && b.round === a.round && mine(b).discard.length === mine(a).discard.length + 2);
    show(was);
    expect(piles.flying).toEqual([]);
    show(now);
    const before = all(was).length;
    expect(piles.flying.map((f) => [f.from, f.turn])).toEqual([["reserve", 0], ["reserve", 1], ["order", 0]]);
    for (let n = 0; n <= 3; n++) {
      expect(piles.cards).toHaveLength(before + n);
      if (n < 3) land();
    }
    expect(piles.cards[piles.cards.length - 1].id).toBe(mine(now).played[mine(now).played.length - 1].id);
  });

  it("drops the Dread of a new path on top of the card that opened it", () => {
    const { was, now } = find((a, b, action) => action.t === "play" && action.act === "move" && b.round === a.round && mine(b).discard.length === mine(a).discard.length + 1);
    show(was);
    show(now);
    expect(piles.flying.map((f) => [f.from, f.after])).toEqual([["order", true], ["above", true]]);
    land();
    land();
    expect(piles.cards[piles.cards.length - 1].type).toBe("static");
  });

  it("stay as they were at the end of the round until it has played out, also when the discard pile is shuffled", () => {
    const { was, now } = find((a, b) => b.round > a.round && mine(a).deck.length < 4 && mine(a).hand.length === 1);
    expect(mine(now).discard.length).toBeLessThan(4);
    show(was);
    show(now, { roundEnds: true });
    const end = [...all(was), ...mine(was).hand];
    expect([piles.deck, piles.cards.length]).toEqual([mine(was).deck.length, all(was).length]);
    expect(piles.flying.map((f) => f.from)).toContain("order");
    // The enemy bids meanwhile: another state of the same cards.
    show(structuredClone(now), { roundEnds: true });
    while (piles.flying.length) land();
    expect(piles.deck).toBe(mine(was).deck.length);
    expect(sorted(piles.cards)).toEqual(expect.arrayContaining(sorted(end)));
    show(now);
    expect([piles.deck, ids(piles.cards)]).toEqual([mine(now).deck.length, ids(all(now))]);
    expect(piles.flying).toEqual([]);
  });

  it("shows them at once when something lies over the pile, or another battle opens", () => {
    const { was, now } = find((a, b) => b.round === a.round && mine(b).played.length > mine(a).played.length);
    show(was);
    show(now, { covered: true });
    expect(piles.flying).toEqual([]);
    expect(sorted(piles.cards)).toEqual(sorted(all(now)));
    show(was, { key: "b" });
    expect(piles.flying).toEqual([]);
  });
});
