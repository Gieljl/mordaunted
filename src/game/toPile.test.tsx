// @vitest-environment jsdom
// The cards before the player on screen while they are on their way, beside the hand and to the discard pile (ToPile.tsx): a card counts once it has landed.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { REST } from "./cardMotion";
import { usePiles } from "./ToPile";
import { aiAction } from "./engine/ai";
import { Action, GameState, applyAction, newGame } from "./engine/engine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia;

type Piles = ReturnType<typeof usePiles>;
const ids = (cards: { id: number }[]) => cards.map((c) => c.id);
const sorted = (cards: { id: number }[]) => ids(cards).sort((a, b) => a - b);

/** The first action of a side (mine) in a battle between two computers that is what we look for, with the battle before and after it. */
function find(what: (was: GameState, now: GameState, action: Action) => boolean, { side: by = 0, turnDiscard = true } = {}) {
  for (let seed = 3; seed < 40; seed++) {
    let was = newGame("crossroads", seed, { turnDiscard });
    while (was.phase !== "over") {
      const side = was.phase === "bid" ? (was.bidReady[0] ? 1 : 0) : was.active;
      const action = aiAction(was, side);
      if (!action) break;
      const now = applyAction(was, action);
      if (side === by && was.phase === "play" && now.phase !== "over" && what(was, now, action)) return { was, now };
      was = now;
    }
  }
  throw new Error("No such battle.");
}

describe("the cards before the player while they fly", () => {
  const root = createRoot(document.createElement("div"));
  let piles: Piles;
  const show = (game: GameState, { covered = false, roundEnds = false, key = "a" } = {}) => {
    const Harness = () => ((piles = usePiles(game, 0, key, { live: true, covered, roundEnds })), null);
    // One and the same component for every state, as the game itself is.
    act(() => root.render(<Table of={Harness} />));
  };
  const Table = ({ of }: { of: () => null }) => of();
  const land = () => act(() => piles.land(piles.flying[0].card.id));
  const rest = () => act(() => void vi.advanceTimersByTime(REST));
  const mine = (g: GameState) => g.players[0];
  /** What lies beside the hand: the cards that are there, and then those on their way. */
  const beside = () => [ids(piles.table.filter((t) => t.there).map((t) => t.card)), ids(piles.table.filter((t) => !t.there).map((t) => t.card))];
  const ways = () => piles.flying.map((f) => [f.from, f.to, f.turn]);
  /** How many go together. */
  const together = () => piles.flying.map((f) => f.of);
  const goesOn = (a: GameState, b: GameState) => b.round === a.round && b.active === a.active;

  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.animate = (() => ({})) as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate");
    show(newGame("crossroads", 1), { key: "between" });
    vi.useRealTimers();
  });

  it("lays the card of an order beside the hand, and only what it brings from the reserve on the discard pile", () => {
    const { was, now } = find((a, b, action) => action.t === "play" && action.act === "reinforce" && goesOn(a, b) && mine(b).discard.length === mine(a).discard.length + 2);
    show(was);
    expect(piles.flying).toEqual([]);
    show(now);
    const card = mine(now).played.at(-1)!.id;
    expect(ways()).toEqual([["order", "table", 0], ["reserve", "pile", 0], ["reserve", "pile", 1]]);
    expect(together()).toEqual([1, 2, 2]);
    expect(beside()).toEqual([ids(mine(was).played), [card]]);
    land();
    expect(beside()).toEqual([ids(mine(now).played), []]);
    for (let n = 0; n <= 2; n++) {
      expect(piles.cards).toHaveLength(mine(was).discard.length + n);
      if (n < 2) land();
    }
    // There it stays while the turn goes on.
    rest();
    expect([piles.flying, ids(piles.cards)]).toEqual([[], ids(mine(now).discard)]);
  });

  it("drops the Dread of a new path on the discard pile after the card that opened it", () => {
    const { was, now } = find((a, b, action) => action.t === "play" && action.act === "move" && goesOn(a, b) && mine(b).discard.length === mine(a).discard.length + 1);
    show(was);
    show(now);
    expect(piles.flying.map((f) => [f.from, f.to, f.after])).toEqual([["order", "table", false], ["above", "pile", true]]);
    land();
    land();
    expect(piles.cards.at(-1)!.type).toBe("static");
  });

  it("clears the cards of a turn to the discard pile together, once the last one has been seen beside the hand", () => {
    const { was, now } = find((a, b) => b.round === a.round && b.active === 1 && mine(a).played.length === 2 && mine(b).discard.length === mine(a).discard.length + 3);
    const turn = [...ids(mine(was).played), ...ids(mine(was).hand)];
    show(was);
    show(now);
    expect(ways()).toEqual([["order", "table", 0]]);
    expect(beside()).toEqual([turn.slice(0, 2), turn.slice(2)]);
    land();
    expect([beside(), ids(piles.cards)]).toEqual([[turn, []], ids(mine(was).discard)]);
    // The enemy gives an order meanwhile: another state of the same cards.
    show(structuredClone(now));
    rest();
    expect(ways()).toEqual([["table", "pile", 0], ["table", "pile", 1], ["table", "pile", 2]]);
    expect(together()).toEqual([3, 3, 3]);
    expect(beside()).toEqual([[], turn]);
    land();
    expect([beside(), piles.cards.length]).toEqual([[[], turn.slice(1)], mine(was).discard.length + 1]);
    land();
    land();
    expect([piles.table, ids(piles.cards)]).toEqual([[], ids(mine(now).discard)]);
  });

  it("clears them when the round ends in a battle from before that, played on by its own rule", () => {
    const { was, now } = find((a, b) => b.round > a.round && mine(a).played.length > 1, { side: 1, turnDiscard: false });
    show(was);
    expect(beside()).toEqual([ids(mine(was).played), []]);
    show(now, { roundEnds: true });
    expect(piles.flying).toEqual([]);
    rest();
    expect(ways().map(([from, to]) => `${from} ${to}`)).toEqual(mine(was).played.map(() => "table pile"));
    while (piles.flying.length) land();
    expect(piles.table).toEqual([]);
  });

  it("stay as they were at the end of the round until it has played out, also when the discard pile is shuffled", () => {
    const { was, now } = find((a, b) => b.round > a.round && mine(a).deck.length < 4 && mine(a).hand.length === 1);
    expect(mine(now).discard.length).toBeLessThan(4);
    show(was);
    show(now, { roundEnds: true });
    const end = [...mine(was).discard, ...mine(was).played, ...mine(was).hand];
    expect([piles.deck, piles.cards.length]).toEqual([mine(was).deck.length, mine(was).discard.length]);
    expect(piles.flying.map((f) => f.from)).toContain("order");
    // The enemy bids meanwhile: another state of the same cards.
    show(structuredClone(now), { roundEnds: true });
    while (piles.flying.length) land();
    rest();
    while (piles.flying.length) land();
    expect(piles.deck).toBe(mine(was).deck.length);
    expect(sorted(piles.cards)).toEqual(expect.arrayContaining(sorted(end)));
    show(now);
    expect([piles.deck, ids(piles.cards), piles.table]).toEqual([mine(now).deck.length, ids(mine(now).discard), []]);
    expect(piles.flying).toEqual([]);
  });

  it("shows them at once when something lies over them, or another battle opens", () => {
    const { was, now } = find((a, b) => goesOn(a, b) && mine(b).played.length > mine(a).played.length);
    show(was);
    show(now, { covered: true });
    expect(piles.flying).toEqual([]);
    expect([beside(), ids(piles.cards)]).toEqual([[ids(mine(now).played), []], ids(mine(now).discard)]);
    show(was, { key: "b" });
    expect(piles.flying).toEqual([]);
  });
});
