// @vitest-environment jsdom
// New cards on their way out of the draw piles (deal.ts): the numbers on the piles go with them, and a shuffle is seen.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { useRoundCues } from "./battleSound";
import { Dealing, FLIGHT, SLIDE, dealTimes, dealtIn, useDeal } from "./deal";
import { aiAction } from "./engine/ai";
import { GameState, applyAction, newGame } from "./engine/engine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let still = false;
window.matchMedia = ((query: string) => ({ matches: still, media: query })) as typeof window.matchMedia;

/** The first step in a battle between two computers that is what we look for, with the battle before and after it. */
function step(what: (was: GameState, now: GameState) => boolean): [GameState, GameState] {
  for (let seed = 3; seed < 60; seed++) {
    let was = newGame("osgiliath", seed, { turnDiscard: true });
    for (let i = 0; i < 400 && was.phase !== "over"; i++) {
      const now = applyAction(was, aiAction(was, was.phase === "bid" ? (was.bidReady[0] ? 1 : 0) : was.active)!);
      if (now.phase !== "over" && what(was, now)) return [was, now];
      was = now;
    }
  }
  throw new Error("No such battle.");
}
const lies = (g: GameState, side: 0 | 1) => g.players[side].deck.length;
const newRound = (a: GameState, b: GameState) => b.round > a.round && !b.events.some((e) => e.kind === "attack");
const inHand = (g: GameState) => g.players[0].hand.map((c) => c.id);

describe("when the cards leave the pile", () => {
  it("one after the other, as long as it holds them", () => {
    const { leaves, mixes } = dealTimes(4, 7);
    expect(mixes).toBeNull();
    expect(leaves).toEqual([...leaves].sort((a, b) => a - b));
    expect(new Set(leaves).size).toBe(4);
    expect(dealtIn(4, 7)).toBeCloseTo(leaves[3] + FLIGHT);
    expect([dealTimes(0, 0).leaves, dealtIn(0, 0)]).toEqual([[], 0]);
  });
  it("and the rest once the discard pile has slid over", () => {
    for (const first of [0, 1, 3]) {
      const { leaves, mixes } = dealTimes(4, first);
      expect(leaves.filter((l) => l < mixes!)).toHaveLength(first);
      expect(leaves.filter((l) => l > mixes! + SLIDE)).toHaveLength(4 - first);
    }
  });
});

describe("the new cards", () => {
  const root = createRoot(document.createElement("div"));
  let mine: Dealing | null;
  let foe: Dealing | null;
  let start: number;
  let undone: boolean;
  const Table = ({ game, live, id }: { game: GameState; live: boolean; id: string }) => {
    const cues = useRoundCues(game, 0, id, false, live);
    [start, undone] = [cues.cards.start, cues.cards.back];
    ({ mine, foe } = useDeal(game, 0, id, cues.cards, live));
    return null;
  };
  const show = (game: GameState, { live = true, id = "a" } = {}) => act(() => root.render(<Table game={game} live={live} id={id} />));
  const wait = (s: number) => act(() => void vi.advanceTimersByTime(Math.round(s * 1000)));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    Element.prototype.animate = (() => ({})) as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => {
    still = false;
    Reflect.deleteProperty(Element.prototype, "animate");
    show(newGame("crossroads", 1), { id: "between" });
    vi.useRealTimers();
  });

  it("of a new round leave the pile one by one, and are in the hand once they have landed", () => {
    const [was, now] = step((a, b) => newRound(a, b) && lies(a, 0) > 4 && lies(a, 1) > 4);
    show(was);
    expect([mine, foe]).toEqual([null, null]);
    show(now);
    // The last round plays out first: no card has come yet.
    expect([...mine!.away]).toEqual(inHand(now));
    expect([mine!.flying, mine!.deck(lies(now, 0)), foe!.deck(lies(now, 1))]).toEqual([[], lies(was, 0), lies(was, 1)]);
    wait(start + 0.01);
    for (let i = 0; i < 4; i++) {
      expect(mine!.flying).toEqual(inHand(now).slice(0, i + 1));
      expect([mine!.deck(lies(now, 0)), foe!.deck(lies(now, 1))]).toEqual([lies(was, 0) - i - 1, lies(was, 1) - i - 1]);
      expect(foe!.rises).toContain(i);
      wait(dealTimes(4, 9).leaves[1]);
    }
    expect(mine!.away.size).toBeLessThan(4);
    wait(FLIGHT);
    expect([mine, foe]).toEqual([null, null]);
  });

  it("come from the shuffled discard pile when the draw pile runs out", () => {
    const [was, now] = step((a, b) => newRound(a, b) && lies(a, 0) > 0 && lies(a, 0) < 4);
    const [first, all] = [lies(was, 0), lies(now, 0) + 4];
    const { leaves, mixes } = dealTimes(4, first);
    show(was);
    show(now);
    wait(start + mixes! - 0.01);
    // The old pile is dealt, and the discard pile still lies there.
    expect([mine!.deck(lies(now, 0)), mine!.discard(lies(now, 0)), mine!.mixes]).toEqual([0, all - first, false]);
    wait(0.03);
    expect([mine!.deck(lies(now, 0)), mine!.discard(lies(now, 0)), mine!.mixes]).toEqual([0, 0, true]);
    wait(SLIDE);
    expect([mine!.deck(lies(now, 0)), mine!.discard(lies(now, 0)), mine!.mixes]).toEqual([all - first, null, false]);
    wait(leaves[3] - mixes! - SLIDE);
    expect(mine!.deck(lies(now, 0))).toBe(lies(now, 0));
  });

  it("that an order draws go too, for both sides", () => {
    for (const side of [0, 1] as const) {
      const drew = (a: GameState, b: GameState) => a.phase === "play" && b.phase === "play" && a.round === b.round && a.active === side && b.active === side && lies(a, side) - lies(b, side) === 2 && !b.events.some((e) => e.kind === "attack");
      const [was, now] = step(drew);
      const id = `draws ${side}`;
      show(was, { id });
      show(now, { id });
      wait(0.7);
      const [own, other] = side ? [foe, mine] : [mine, foe];
      expect(other).toBeNull();
      expect(own!.deck(lies(now, side))).toBeLessThan(lies(was, side));
      if (!side) expect([...mine!.away].every((c) => inHand(now).includes(c) && !inHand(was).includes(c))).toBe(true);
      wait(1);
      expect(own === mine ? mine : foe).toBeNull();
    }
  });

  it("do not come from the pile when Undo gives a card back", () => {
    const [was, now] = step((a, b) => a.phase === "play" && a.active === 0 && b.active === 0 && b.players[0].played.length === 1 && lies(a, 0) === lies(b, 0));
    show(now);
    show(was);
    expect(undone).toBe(true);
    expect(mine!.flying).toEqual([now.players[0].played[0].id]);
    expect(mine!.deck(lies(was, 0))).toBe(lies(was, 0));
    wait(FLIGHT + 0.01);
    expect(mine).toBeNull();
  });

  it("are there at once in another battle, while looking back, and where nothing moves", () => {
    const [was, now] = step(newRound);
    show(was);
    show(now, { id: "b" });
    expect([mine, foe]).toEqual([null, null]);
    show(was, { id: "c" });
    show(now, { id: "c", live: false });
    expect([mine, foe]).toEqual([null, null]);
    still = true;
    show(was, { id: "d" });
    show(now, { id: "d" });
    expect([mine, foe]).toEqual([null, null]);
  });
});
