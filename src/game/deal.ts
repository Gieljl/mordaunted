// New cards come out of the draw pile, one by one: yours fly to the hand (DealFx.tsx), the enemy's go up out of the picture
// (FoeCards.tsx). The number on the pile counts down with each of them. When it runs out, the discard pile slides onto it first.
import * as React from "react";
import { still } from "./cardMotion";
import { Side, other } from "./engine/data";
import { GameState } from "./engine/engine";
import { lossesBetween } from "./untilLanded";

/** How long after each other the cards leave the pile (s). */
const STEP = 0.16;
/** How long one flies to the hand, the discard pile slides over, and a card of the enemy goes up (s). */
export const FLIGHT = 0.5;
export const SLIDE = 0.5;
export const RISES = 0.42;
/** A moment between the last card of the old pile, the slide and the first card of the new one (s). */
const PAUSE = 0.12;
/** The enemy draws once the card with which it does lies there (s). */
const FOE_DRAWS = 0.6;

/** When each of `n` cards leaves the pile, and when the discard pile slides onto it because it holds only the `first` of them (s after the deal begins). */
export function dealTimes(n: number, first: number): { leaves: number[]; mixes: number | null } {
  const early = Math.min(n, first);
  const mixes = first >= n ? null : first && first * STEP + PAUSE;
  return { leaves: Array.from({ length: n }, (_, i) => (i < early ? i * STEP : mixes! + SLIDE + PAUSE + (i - first) * STEP)), mixes };
}

/** From the start of a deal until its last card lies in the hand (s). */
export const dealtIn = (n: number, first: number) => (n ? dealTimes(n, first).leaves[n - 1] + FLIGHT : 0);

/** New cards in the player's hand, as `useRoundCues` finds them. */
export interface NewCards {
  /** Changes every time. */
  batch: number;
  /** Their numbers, in the order in which they come. */
  order: Map<number, number>;
  /** How many of them the draw pile still held: for the rest the discard pile was shuffled. */
  first: number;
  /** When the first one comes (s from now). */
  start: number;
  /** They are the hand of a new round: the enemy draws one too. */
  newRound: boolean;
  /** No new card but one that Undo gives back: it lay beside the hand. */
  back: boolean;
}

interface Plan { id: number; at: number; n: number; ids: number[]; first: number; back: boolean; leaves: number[]; mixes: number | null }

/** The cards of one side on their way, and what its piles show meanwhile. */
export interface Dealing {
  id: number;
  /** How many cards lie on the draw pile now, when it holds `deck` after the deal. */
  deck: (deck: number) => number;
  /** How many still lie on the discard pile that is to be shuffled into it; null when that has been done, or is not needed. */
  discard: (deck: number) => number | null;
  /** The discard pile slides onto the draw pile now. */
  mixes: boolean;
  back: boolean;
  /** The cards that fly to the hand now, and all that are not there yet. */
  flying: number[];
  away: Set<number>;
  /** The how-manieth cards go up now: the enemy's are not told. */
  rises: number[];
}

function dealing(plan: Plan | null, now: number): Dealing | null {
  if (!plan) return null;
  const { id, n, ids, first, back, leaves, mixes } = plan;
  const t = (now - plan.at) / 1000;
  if (t >= leaves[n - 1] + FLIGHT) return null;
  const left = leaves.filter((l) => l <= t).length;
  const mixed = mixes === null || t >= mixes + SLIDE;
  const slides = !mixed && t >= mixes;
  return {
    id,
    deck: (deck) => (back ? deck : mixed ? deck + n - left : first - left),
    discard: (deck) => (mixed ? null : slides ? 0 : deck + n - first),
    mixes: slides,
    back,
    flying: ids.filter((_, i) => t >= leaves[i] && t < leaves[i] + FLIGHT),
    away: new Set(ids.filter((_, i) => t < leaves[i] + FLIGHT)),
    rises: leaves.flatMap((l, i) => (t >= l && t < l + RISES ? [i] : [])),
  };
}

/** How many cards the enemy drew with an order in its turn, and how many of those its draw pile still held. */
function foeDraws(was: GameState, now: GameState, foe: Side): [number, number] {
  if (was.phase !== "play" || now.phase !== "play" || was.round !== now.round || now.eventCount <= was.eventCount) return [0, 0];
  const lost = lossesBetween(was, now)?.[foe];
  const [deck, discard] = [was.players[foe].deck.length - (lost?.deck.length ?? 0), was.players[foe].discard.length - (lost?.discard.length ?? 0)];
  const after = now.players[foe].deck.length;
  // Only a shuffle makes its draw pile grow.
  return after > deck ? [deck + discard - after, deck] : [deck - after, deck];
}

/** The new cards of both sides on their way out of the draw piles; null where none are. */
export function useDeal(game: GameState | null, viewer: Side, key: string, cards: NewCards, live: boolean): { mine: Dealing | null; foe: Dealing | null } {
  const seen = React.useRef<{ key: string; game: GameState | null; batch: number }>({ key: "", game: null, batch: 0 });
  const plans = React.useRef<{ mine: Plan | null; foe: Plan | null }>({ mine: null, foe: null });
  const count = React.useRef(0);
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  const now = performance.now();
  const { key: was, game: old, batch: last } = seen.current;
  if (was !== key || !live) plans.current = { mine: null, foe: null };
  const { batch, order, first, start, newRound, back } = cards;
  // Worked out while rendering, so that a new card is never seen in the hand before it has come there.
  if (game && live && (old !== game || last !== batch) && !still() && typeof Element.prototype.animate === "function") {
    const foe = other(viewer);
    const plan = (at: number, n: number, first: number, ids: number[] = [], back = false): Plan => ({ id: ++count.current, at: now + at * 1000, n, ids, first, back, ...dealTimes(n, first) });
    const before = was === key && old !== game ? old : null;
    const deals = last !== batch && order.size > 0;
    if (deals) plans.current.mine = plan(start, order.size, first, [...order.keys()], back);
    if (deals && newRound) {
      // Its bid may have left its hand already.
      const n = game.players[foe].hand.length + (game.bidReady[foe] && game.players[foe].hand.length ? 1 : 0);
      const lost = before && lossesBetween(before, game)?.[foe].deck.length;
      if (n) plans.current.foe = plan(start, n, before ? before.players[foe].deck.length - (lost ?? 0) : n);
    } else if (before) {
      const [n, first] = foeDraws(before, game, foe);
      if (n > 0) plans.current.foe = plan(FOE_DRAWS, n, first);
    }
  }
  seen.current = live ? { key, game, batch } : { key, game, batch: last };
  const { mine, foe } = plans.current;
  // Draws again whenever a card leaves or lands, and when the discard pile slides over.
  React.useEffect(() => {
    const at = (p: Plan | null) => (p ? [...p.leaves.flatMap((l) => [l, l + RISES, l + FLIGHT]), ...(p.mixes === null ? [] : [p.mixes, p.mixes + SLIDE])].map((s) => p.at + s * 1000 - performance.now()) : []);
    const timers = [...at(mine), ...at(foe)].filter((ms) => ms > 0).map((ms) => window.setTimeout(again, ms + 1));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [mine, foe]);
  return { mine: dealing(mine, now), foe: dealing(foe, now) };
}
