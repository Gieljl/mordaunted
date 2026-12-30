// @vitest-environment jsdom
// What an attack takes lies where it lay until its dice lie still: the piles, the hand and Forces do not give the throw away.
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type AttackEvent, DICE_ROLL, fightBetween, lateBy, targetSide } from "./attackAnim";
import { aiAction } from "./engine/ai";
import { CARD_TYPES, type Side } from "./engine/data";
import { applyAction, type GameState, newGame, strength, viewFor } from "./engine/engine";
import { FoeCards, useFoeTable } from "./FoeCards";
import { REST } from "./cardMotion";
import { beforeItLands, laidBefore, lossesBetween, useUntilLanded, withLying } from "./untilLanded";

/** Battles against themselves: every order with an attack that took a card, with the positions before and after it. */
function hitsIn(seeds: number[], map = "osgiliath") {
  const out: { before: GameState; after: GameState; attacks: AttackEvent[] }[] = [];
  for (const seed of seeds) {
    let g = newGame(map, seed, { turnDiscard: true });
    for (let i = 0; i < 500 && g.phase !== "over"; i++) {
      const next = applyAction(g, aiAction(g, g.phase === "bid" ? (g.bidReady[0] ? 1 : 0) : g.active)!);
      const attacks = fightBetween(g, next, 0)?.events ?? [];
      if (attacks.some((e) => e.result === "hit")) out.push({ before: g, after: next, attacks });
      g = next;
    }
  }
  return out;
}
const HITS = hitsIn([7, 8, 9, 11, 12, 13]);
const SIDES: Side[] = [0, 1];
const sizes = (g: GameState, side: Side) => [g.players[side].hand.length, g.players[side].discard.length, g.players[side].deck.length];

describe("what a hit takes", () => {
  it("is found on the pile it lay on, and nothing else", () => {
    expect(HITS.length).toBeGreaterThan(30);
    // Each way a card can go is among them: out of a hand, a discard pile and a draw pile, and with the last order of a round.
    const from = { hand: 0, discard: 0, deck: 0, round: 0 };
    for (const { before, after, attacks } of HITS) {
      const losses = lossesBetween(before, after)!;
      if (after.round !== before.round) from.round++;
      for (const side of SIDES) {
        const l = losses[side];
        expect(l.hand.length + l.discard.length + l.deck.length).toBe(attacks.filter((e) => e.result === "hit" && targetSide(e) === side).length);
        for (const pile of ["hand", "discard", "deck"] as const) {
          from[pile] += l[pile].length;
          for (const { card } of l[pile]) expect(before.players[side][pile]).toContainEqual(card);
        }
      }
    }
    for (const n of Object.values(from)) expect(n).toBeGreaterThan(0);
  });

  it("still lies there in the position before the attack lands: every unit has as many cards as before, and none more is lost", () => {
    for (const { before, after, attacks } of HITS) {
      const table = beforeItLands(before, after, attacks, lossesBetween(before, after));
      for (const side of SIDES) {
        expect(table.players[side].lost).toEqual(before.players[side].lost);
        for (const type of CARD_TYPES) expect(strength(table, side, type)).toBe(strength(before, side, type));
        // Within a round the piles of the side that is hit are those of before, but for the card of its own order.
        if (after.round === before.round && attacks[0].side !== side) expect(sizes(table, side)).toEqual(sizes(before, side));
      }
      // The units it hit stand as they stood: none is off the board yet.
      for (const e of attacks) {
        const unit = (g: GameState) => g.units.find((u) => u.side === targetSide(e) && u.id === e.target);
        expect(unit(table)).toEqual(unit(before));
      }
    }
  });

  it("is counted on the enemy's piles online too, where its hand and draw pile are not told", () => {
    for (const { before, after } of HITS) {
      for (const viewer of SIDES) {
        const foe: Side = viewer === 0 ? 1 : 0;
        const [told, real] = [lossesBetween(viewFor(before, viewer), viewFor(after, viewer))!, lossesBetween(before, after)!];
        // Its own cards the viewer knows one by one (its draw pile is told in another order).
        const cards = (l: (typeof real)[0]) => [l.hand, l.discard, l.deck].map((pile) => pile.map((x) => x.card));
        expect(cards(told[viewer])).toEqual(cards(real[viewer]));
        const count = (l: (typeof real)[0]) => [l.hand.length, l.discard.length, l.deck.length];
        expect(count(told[foe])).toEqual(count(real[foe]));
      }
    }
  });

  it("tells for each attack where its card comes from, seen from either side", () => {
    for (const { before, after, attacks } of HITS)
      for (const viewer of SIDES) {
        const lay = laidBefore(before, after, attacks, viewer);
        expect(lay.map(Boolean)).toEqual(attacks.map((e) => e.result === "hit"));
        lay.forEach((l, i) => {
          if (!l) return;
          const side = targetSide(attacks[i]);
          expect(l.mine).toBe(side === viewer);
          expect(before.players[side][l.pile]).toContainEqual({ id: l.id, type: attacks[i].target });
        });
        // Online the enemy's cards have no numbers, but it is told which pile it was.
        const online = laidBefore(viewFor(before, viewer), viewFor(after, viewer), attacks, viewer);
        expect(online.map((l) => l && [l.mine, l.pile])).toEqual(lay.map((l) => l && [l.mine, l.pile]));
      }
  });

  it("keeps its place on the pile", () => {
    const cards = [3, 5, 8].map((id) => ({ id, type: "riflesA" as const }));
    const lying = (id: number, after: number[]) => ({ card: { id, type: "riflesB" as const }, after });
    expect(withLying(cards, [lying(9, [3, 5, 8])]).map((c) => c.id)).toEqual([3, 5, 8, 9]);
    expect(withLying(cards, [lying(4, [3])]).map((c) => c.id)).toEqual([3, 4, 5, 8]);
    expect(withLying(cards, [lying(1, [])]).map((c) => c.id)).toEqual([1, 3, 5, 8]);
    // What lay before it has gone meanwhile: after the last of those still there.
    expect(withLying(cards, [lying(7, [3, 6])]).map((c) => c.id)).toEqual([3, 7, 5, 8]);
    expect(withLying(cards, [])).toBe(cards);
  });
});

describe("on screen", () => {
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
    vi.unstubAllGlobals();
  });
  const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

  /** The piles of both sides as the game shows them: the viewer's own with `data-pile`, the enemy's as FoeCards draws them. */
  function Piles({ game, viewer, live = true, id = "a" }: { game: GameState; viewer: Side; live?: boolean; id?: string }) {
    const box = React.useRef<HTMLDivElement>(null);
    const held = useUntilLanded(game, viewer, id, live, box);
    const p = (held?.table ?? game).players[viewer];
    const foe: Side = viewer === 0 ? 1 : 0;
    const theirs = useFoeTable(game, foe, id, { live, online: false })!;
    const l = held?.losses?.[foe];
    return (
      <div className="md-game">
        <div ref={box} data-hand={p.hand.map((c) => c.id).join()} />
        <i data-pile="discard">{p.discard.length}</i>
        <i data-pile="deck">{p.deck.length}</i>
        <FoeCards table={l ? { ...theirs, deck: theirs.deck + l.deck.length, discard: theirs.discard + l.discard.length } : theirs} side={foe} open={false} onOpen={() => {}} />
      </div>
    );
  }
  const show = (game: GameState, viewer: Side, props: { live?: boolean; id?: string } = {}) => act(async () => app.render(<Piles game={game} viewer={viewer} {...props} />));
  const shown = () => ({
    hand: root.querySelector("[data-hand]")!.getAttribute("data-hand"),
    mine: ["discard", "deck"].map((of) => Number(root.querySelector(`[data-pile="${of}"]`)!.textContent)),
    foe: ["discard", "deck"].map((of) => Number(root.querySelector(`.md-foe-${of} b`)!.textContent)),
  });
  const of = (g: GameState, side: Side) => [g.players[side].discard.length, g.players[side].deck.length];
  const handOf = (g: GameState, side: Side) => g.players[side].hand.map((c) => c.id).join();
  /** An attack within a round by `by` that takes a card from where it lay with the other side. */
  const taken = (by: Side, pile: "hand" | "discard" | "deck") =>
    HITS.find(({ before, after, attacks }) => after.round === before.round && attacks[0].side === by && attacks.length === 1 && lossesBetween(before, after)![by === 0 ? 1 : 0][pile].length === 1 && after.players[by].played.length > 0)!;

  it("the number on the enemy's pile stays until the dice lie still, and then the pile dips", async () => {
    for (const pile of ["discard", "deck"] as const) {
      const { before, after, attacks } = taken(0, pile);
      const dips: Element[] = [];
      Element.prototype.animate = function (this: Element) {
        dips.push(this);
        return {} as Animation;
      };
      await show(before, 0, { id: pile });
      await show(after, 0, { id: pile });
      expect(shown().foe).toEqual(of(before, 1));
      await wait((DICE_ROLL + lateBy(attacks)) * 1000 - 20);
      expect(shown().foe).toEqual(of(before, 1));
      expect(dips).toEqual([]);
      await wait(90);
      expect(shown().foe).toEqual(of(after, 1));
      expect(dips).toEqual([root.querySelector(`.md-foe-${pile}`)]);
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });

  it("a card of the viewer's own stays in the hand and on the piles that long", async () => {
    for (const pile of ["hand", "discard", "deck"] as const) {
      const { before, after, attacks } = taken(1, pile);
      await show(before, 0, { id: pile });
      await show(after, 0, { id: pile });
      expect(shown().mine).toEqual(of(before, 0));
      expect(shown().hand).toBe(handOf(before, 0));
      await wait((DICE_ROLL + lateBy(attacks)) * 1000 + 70);
      expect(shown().mine).toEqual(of(after, 0));
      expect(shown().hand).toBe(handOf(after, 0));
    }
  });

  it("nothing is kept back where nothing plays out: another battle, History, or a player who asked for less movement", async () => {
    const { before, after } = taken(0, "discard");
    await show(before, 0, { id: "one" });
    await show(after, 0, { id: "other" });
    expect(shown().foe).toEqual(of(after, 1));
    await show(before, 0, { id: "x", live: false });
    await show(after, 0, { id: "x", live: false });
    expect(shown().foe).toEqual(of(after, 1));
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    await show(before, 0, { id: "y" });
    await show(after, 0, { id: "y" });
    expect(shown().foe).toEqual(of(after, 1));
  });

  it("the enemy's piles are those of the round that ends while its last attack plays out, as the viewer's own are", async () => {
    // The Shadow's last order of a round is an attack: the Alliance looks on.
    const last = HITS.find(({ before, after, attacks }) => after.round !== before.round && attacks[0].side === 1 && before.players[1].played.length > 0)!;
    expect(last).toBeTruthy();
    const { before, after } = last;
    const Table = ({ game, roundEnds }: { game: GameState; roundEnds: boolean }) => <FoeCards table={useFoeTable(game, 1, "a", { live: true, online: false, roundEnds })!} side={1} open={false} onOpen={() => {}} />;
    const table = (game: GameState, roundEnds: boolean) => act(async () => app.render(<Table game={game} roundEnds={roundEnds} />));
    const foe = () => ["discard", "deck"].map((of) => Number(root.querySelector(`.md-foe-${of} b`)!.textContent));
    await table(before, false);
    await table(after, true);
    // Its cards of this turn lie there, then go to its discard pile; its draw pile is the one of before.
    expect(foe()).toEqual(of(before, 1));
    await wait(600 + REST + 480 + 20);
    const played = before.players[1].played.length + 1;
    expect(foe()).toEqual([before.players[1].discard.length + played, before.players[1].deck.length]);
    // The new round is on: now its new hand is drawn.
    await table(after, false);
    expect(foe()).toEqual(of(after, 1));
  });
});
