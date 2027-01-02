/** @jsxImportSource ./words */
import * as React from "react";
import { SmallCard } from "./CardPicture";
import { CARD_TYPES, CardType, Side } from "./engine/data";
import { GameState } from "./engine/engine";
import { SIDES, cardDef, useWorld } from "./world";
import type { Beside } from "./MapView";
import { Sign } from "./Sign";

/**
 * Whose reserve lies where beside the board: the Alliance's left of it and the Shadow's right, whichever side the player
 * leads, as the score and the piles of both sides stand at the head of the map. The owner chose this on 2 January 2027
 * over the player's own always on the right, for which the score and the piles would have changed sides.
 */
export const RESERVE_AT: Record<Beside, Side> = { left: 0, right: 1 };

/** The cards a side can still take, a stack for each card that has any: in the order of Forces, as the board game sorts them by title. */
export const stacksOf = (game: GameState, side: Side) =>
  // A battle begun before a card came has no count for it.
  CARD_TYPES.flatMap((type) => ((game.players[side].reserve[type] ?? 0) > 0 ? [{ type, n: game.players[side].reserve[type] }] : []));

/** How many cards lie in those stacks together. */
export const supplyCount = (game: GameState, side: Side) => stacksOf(game, side).reduce((sum, s) => sum + s.n, 0);

/**
 * A reserve as it lies beside the board in the board game: every card a stack of its own, open, with how many are left
 * of it on a tab. A stack is as thick as it has cards, up to four. A tap on one tells what the card does. The enemy's
 * lies as open as the player's own (`mine`).
 */
export function SupplyStacks({ game, side, mine, reach = true, onInfo }: { game: GameState; side: Side; mine: boolean; /** Its stacks can be reached with the Tab key: not while it lies out of sight. */ reach?: boolean; onInfo: (t: CardType) => void }) {
  useWorld();
  const stacks = stacksOf(game, side);
  if (!stacks.length) return <p className="md-stacks-none">{mine ? "No cards left in your reserve." : "No cards left in the enemy's reserve."}</p>;
  return (
    <ul className="md-stacks" aria-label={mine ? "Your reserve" : "The enemy's reserve"}>
      {stacks.map(({ type, n }) => {
        const { name } = cardDef(type, side);
        return (
          <li key={type}>
            <button className="md-stack" data-type={type} data-n={Math.min(n, 4)} tabIndex={reach ? 0 : -1} onClick={() => onInfo(type)} aria-label={`${name}: ${n} in reserve. What the card does`} title={`${name}: ${n} in reserve`}>
              <SmallCard type={type} side={side} />
              <b>{n}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A reserve as it lies on the table itself beside the board (`supplies` in MapView.tsx): whose it is lettered over it, with how many cards it has. */
export function SupplyOnTable({ game, side, mine, reach, onInfo }: { game: GameState; side: Side; mine: boolean; reach: boolean; onInfo: (t: CardType) => void }) {
  return (
    <section className="md-supply-table" data-side={side} aria-label={mine ? "Your reserve" : "The enemy's reserve"}>
      <h2>
        {mine ? "Your reserve" : "Enemy reserve"} <small>{supplyCount(game, side)}</small>
      </h2>
      <SupplyStacks game={game} side={side} mine={mine} reach={reach} onInfo={onInfo} />
    </section>
  );
}

/**
 * What stands at an edge of the map of what lies past it: the edges of a reserve's cards, which stick out from past the
 * edge in the colour of their side, just under that side's piles; or, once the map has gone to a reserve, an arrow back to
 * the board. A swipe from that edge brings it in, and so does a tap.
 */
export function EdgeSign({ where, to, side, onGo }: { where: Beside; /** What lies past this edge. */ to: "mine" | "foe" | "board"; side: Side; onGo: () => void }) {
  const name = to === "board" ? "Back to the board" : to === "mine" ? "Your reserve, beside the board" : "The enemy's reserve, beside the board";
  return (
    <button className="md-edge" data-where={where} data-to={to} onClick={onGo} aria-label={name} title={name} data-tut="edge">
      {to === "board" ? <Sign of={where === "right" ? "next" : "prev"} size={16} /> : <EdgeCards where={where} side={side} />}
    </button>
  );
}

/** The edges of a reserve's cards as they stick out from past an edge of the map, in the colour of their side. */
export const EdgeCards = ({ where, side }: { where: Beside; side: Side }) => (
  <span className="md-edge-cards" data-where={where} style={{ "--side": SIDES[side].color } as React.CSSProperties} aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

/**
 * A swipe into the map that begins on what stands over its edge: the column of buttons, at its right edge, and on the
 * 3D table the cards at either edge (on the flat map those are part of the map, which sees the swipe itself). It throws
 * the map on to the reserve past that edge, as a swipe from the edge itself does (MapView.tsx). A finger that comes down
 * on a button and goes on has not tapped it.
 */
export function useSupplySwipe(box: React.RefObject<HTMLElement | null>, on: boolean, swiped: (from: Beside) => void) {
  const now = React.useRef(swiped);
  now.current = swiped;
  React.useEffect(() => {
    if (!on) return;
    // On the page itself: the battle's box is not there yet while Camp is on screen.
    const el = document;
    let from: { id: number; x: number; y: number; edge: Beside } | null = null;
    const down = (id: number, x: number, y: number, target: EventTarget | null) => {
      const t = target as Element | null;
      const edge = !t || !box.current?.contains(t) ? null : t.closest?.(".md-tools, .md-zoom") ? "right" : ((t.closest?.(".md-edges-over .md-edge")?.getAttribute("data-where") as Beside | null) ?? null);
      from = edge && { id, x, y, edge };
    };
    const move = (id: number, x: number, y: number) => {
      if (!from || id !== from.id) return;
      const [dx, dy] = [(x - from.x) * (from.edge === "right" ? -1 : 1), y - from.y];
      if (dx < 28 || dx < 1.5 * Math.abs(dy)) return;
      const { edge } = from;
      from = null;
      now.current(edge);
    };
    const up = () => void (from = null);
    // Fingers go through touch events, as on the map: the dependable way on every phone.
    const touchStart = (e: TouchEvent) => e.touches.length === 1 && down(e.changedTouches[0].identifier, e.changedTouches[0].clientX, e.changedTouches[0].clientY, e.target);
    const touchMove = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) move(e.changedTouches[i].identifier, e.changedTouches[i].clientX, e.changedTouches[i].clientY);
    };
    const mouse = (e: PointerEvent) => e.pointerType !== "touch";
    const pointerDown = (e: PointerEvent) => mouse(e) && down(e.pointerId, e.clientX, e.clientY, e.target);
    const pointerMove = (e: PointerEvent) => mouse(e) && move(e.pointerId, e.clientX, e.clientY);
    el.addEventListener("touchstart", touchStart, { capture: true, passive: true });
    el.addEventListener("touchmove", touchMove, { capture: true, passive: true });
    el.addEventListener("touchend", up, true);
    el.addEventListener("touchcancel", up, true);
    el.addEventListener("pointerdown", pointerDown, true);
    el.addEventListener("pointermove", pointerMove, true);
    el.addEventListener("pointerup", up, true);
    return () => {
      el.removeEventListener("touchstart", touchStart, true);
      el.removeEventListener("touchmove", touchMove, true);
      el.removeEventListener("touchend", up, true);
      el.removeEventListener("touchcancel", up, true);
      el.removeEventListener("pointerdown", pointerDown, true);
      el.removeEventListener("pointermove", pointerMove, true);
      el.removeEventListener("pointerup", up, true);
    };
  }, [box, on]);
}
