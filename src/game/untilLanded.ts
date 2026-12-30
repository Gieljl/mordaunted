// What an attack takes is not gone before its dice lie still. The map shows the position before the attack until then
// (usePlayback in AttackFx.tsx), and so do the cards: a card that a hit takes lies in the hand or on the pile where it
// lay, the number on that pile stays, and Forces counts it, until the attack lands. Otherwise they give the throw away.
// Then the pile it leaves shows it, with a dip.
import * as React from "react";
import { AttackEvent, DICE_ROLL, fightBetween, targetSide, unitKey } from "./attackAnim";
import { still } from "./cardMotion";
import { CardType, Side, other } from "./engine/data";
import { Card, GameState } from "./engine/engine";

/** A card that still lies where it lay; `after`: the cards that lay before it there, so that it keeps its place. */
export interface Lying {
  card: Card;
  after: number[];
}
/** What the hits of one attack take from a side, by where it lay. */
export interface Losses {
  hand: Lying[];
  discard: Lying[];
  deck: Lying[];
}

const ids = (cards: Card[]) => new Set(cards.map((c) => c.id));
const lying = (pile: Card[], gone: (c: Card, i: number) => boolean): Lying[] => pile.flatMap((card, i) => (gone(card, i) ? [{ card, after: pile.slice(0, i).map((c) => c.id) }] : []));
/** A card that is not told: only that there is one more. */
const unknown = (types: CardType[], from: number): Lying[] => types.map((type, i) => ({ card: { id: from - i, type }, after: [] }));

function lossesOf(before: GameState, after: GameState, side: Side, hits: AttackEvent[]): Losses {
  const types = hits.filter((e) => targetSide(e) === side).map((e): CardType => e.target);
  if (!types.length) return { hand: [], discard: [], deck: [] };
  const [a, b] = [before.players[side], after.players[side]];
  if ([...a.hand, ...a.deck].every((c) => c.id > 0)) {
    // All its cards are told: what is nowhere any more was taken.
    const left = ids([...b.hand, ...b.discard, ...b.deck, ...b.played]);
    const gone = (c: Card) => !left.has(c.id) && types.includes(c.type);
    return { hand: lying(a.hand, gone), discard: lying(a.discard, gone), deck: lying(a.deck, gone) };
  }
  // The enemy online: of its hand and its draw pile only the number of cards is told (viewFor).
  const sameRound = after.round === before.round;
  /** Its own order left its hand first; after the last order of a round every hand is empty. */
  const inHand = Math.min(types.length, Math.max(0, a.hand.length - (hits[0].side === side ? 1 : 0) - (sameRound ? b.hand.length : 0)));
  const there = ids(b.discard);
  // Once the pile is shuffled for a new round: as the rules take them, from the discard pile before the draw pile.
  const taken = new Set<number>();
  for (const type of sameRound ? [] : types.slice(inHand)) {
    const i = a.discard.findIndex((c, k) => c.type === type && !taken.has(k));
    if (i >= 0) taken.add(i);
  }
  const discard = lying(a.discard, (c, i) => (sameRound ? !there.has(c.id) && types.includes(c.type) : taken.has(i)));
  return { hand: unknown(types.slice(0, inHand), -1000), discard, deck: unknown(types.slice(inHand + discard.length), -2000) };
}

/** What these attacks, which led from one position to the next, took from each side; null where nothing was taken. */
export function lossesIn(before: GameState, after: GameState, attacks: AttackEvent[]): [Losses, Losses] | null {
  const hits = attacks.filter((e) => e.result === "hit");
  return hits.length ? [lossesOf(before, after, 0, hits), lossesOf(before, after, 1, hits)] : null;
}
/** The same of the attack between two positions, if that is what happened. */
export const lossesBetween = (before: GameState, after: GameState) => lossesIn(before, after, fightBetween(before, after, 0)?.events ?? []);

/** The pile with what still lies on it: each card after the last of those that lay before it. */
export function withLying(pile: Card[], back: Lying[]): Card[] {
  if (!back.length) return pile;
  const out = [...pile];
  for (const { card, after } of back) {
    const before = new Set(after);
    let at = 0;
    out.forEach((c, i) => {
      if (before.has(c.id)) at = i + 1;
    });
    out.splice(at, 0, card);
  }
  return out;
}

/** The position with everything the attack takes still there: the cards where they lay, the units it hit as they stood. */
export function beforeItLands(before: GameState, after: GameState, attacks: AttackEvent[], losses: [Losses, Losses] | null): GameState {
  const stood = new Map(before.units.map((u) => [unitKey(u.side, u.id), u]));
  const hit = new Set(attacks.map((e) => unitKey(targetSide(e), e.target)));
  return {
    ...after,
    units: after.units.map((u) => (hit.has(unitKey(u.side, u.id)) ? (stood.get(unitKey(u.side, u.id)) ?? u) : u)),
    players: after.players.map((p, side) => {
      const l = losses?.[side];
      if (!l) return p;
      const lost = { ...p.lost };
      for (const { card } of [...l.hand, ...l.discard, ...l.deck]) lost[card.type] = Math.max(0, lost[card.type] - 1);
      return { ...p, hand: withLying(p.hand, l.hand), discard: withLying(p.discard, l.discard), deck: withLying(p.deck, l.deck), lost };
    }) as GameState["players"],
  };
}

/** The dice are drawn a frame or two after their time: the piles follow them, never the other way round (ms). */
const AFTER = 50;

/** A pile gives a card up: it dips, as it gives a little under one that lands (cardMotion.ts). */
const dip = (pile: Element) => pile.animate?.([{ transform: "none" }, { transform: "scale(0.86)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });

interface Held {
  id: number;
  /** When the attack lands (performance.now()). */
  lands: number;
  losses: [Losses, Losses] | null;
  table: GameState;
}

/**
 * While an attack has not landed: the position with what it takes still there (`table`), and what that is for each side
 * (`losses`). Null once the dice lie still, where nothing plays out, and in another battle. `within`: an element of the
 * game on screen, to find the piles that dip when the attack lands.
 */
export function useUntilLanded(game: GameState | null, viewer: Side, key: string, live: boolean, within: React.RefObject<Element | null>): { table: GameState; losses: [Losses, Losses] | null } | null {
  const seen = React.useRef<{ key: string; game: GameState | null }>({ key: "", game: null });
  const held = React.useRef<Held | null>(null);
  const count = React.useRef(0);
  const [, landed] = React.useReducer((n: number) => n + 1, 0);
  // Worked out while rendering, so that the outcome never shows for even one frame.
  if (game && seen.current.game !== game) {
    const { key: was, game: old } = seen.current;
    seen.current = { key, game };
    // The same position once more (an online battle asks for it regularly) lets the attack play on.
    const again = was === key && !!old && old.eventCount === game.eventCount && old.scenarioId === game.scenarioId;
    if (!again) {
      const fight = live && was === key && old && !still() ? fightBetween(old, game, performance.now()) : null;
      const losses = fight && lossesIn(old!, game, fight.events);
      held.current = fight ? { id: ++count.current, lands: fight.start + DICE_ROLL * 1000 + AFTER, losses, table: beforeItLands(old!, game, fight.events, losses) } : null;
    }
  }
  if (!game || !live) held.current = null;
  const id = held.current?.id;
  React.useEffect(() => {
    const now = held.current;
    if (!now || now.id !== id) return;
    const t = window.setTimeout(() => {
      if (held.current?.id !== id) return;
      held.current = null;
      landed();
      const root = within.current?.closest(".md-game");
      const piles = (side: Side, pile: "deck" | "discard") => root?.querySelectorAll(side === viewer ? `[data-pile="${pile}"]` : `.md-foe-${pile}`) ?? [];
      for (const side of [viewer, other(viewer)])
        for (const pile of ["discard", "deck"] as const) if (now.losses?.[side][pile].length) piles(side, pile).forEach(dip);
    }, Math.max(0, now.lands - performance.now()));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return held.current && { table: held.current.table, losses: held.current.losses };
}
