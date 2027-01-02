/** @jsxImportSource ./words */
import * as React from "react";
import { SmallCard } from "./CardPicture";
import { CARD_TYPES, CardType, Side } from "./engine/data";
import { GameState } from "./engine/engine";
import { Sign } from "./Sign";
import { cardDef, useWorld } from "./world";

/** The cards a side can still take, a stack for each card that has any: in the order of Forces, as the board game sorts them by title. */
export const stacksOf = (game: GameState, side: Side) =>
  // A battle begun before a card came has no count for it.
  CARD_TYPES.flatMap((type) => ((game.players[side].reserve[type] ?? 0) > 0 ? [{ type, n: game.players[side].reserve[type] }] : []));

/** How many cards lie in those stacks together. */
export const supplyCount = (game: GameState, side: Side) => stacksOf(game, side).reduce((sum, s) => sum + s.n, 0);

/**
 * Your reserve as it lies beside the board in the board game: every card a stack of its own, open, with how many are
 * left of it on a tab. A stack is as thick as it has cards, up to four. A tap on one tells what the card does.
 */
export function SupplyStacks({ game, side, onInfo }: { game: GameState; side: Side; onInfo: (t: CardType) => void }) {
  useWorld();
  const stacks = stacksOf(game, side);
  if (!stacks.length) return <p className="md-muted md-stacks-none">No cards left in your reserve.</p>;
  return (
    <ul className="md-stacks" aria-label="Your reserve">
      {stacks.map(({ type, n }) => {
        const { name } = cardDef(type, side);
        return (
          <li key={type}>
            <button className="md-stack" data-type={type} data-n={Math.min(n, 4)} onClick={() => onInfo(type)} aria-label={`${name}: ${n} in reserve. What the card does`} title={`${name}: ${n} in reserve`}>
              <SmallCard type={type} side={side} />
              <b>{n}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The reserve as it lies on the table itself, without a sheet under it: its name lettered over it, and the cross to go back to the map. */
export function SupplyOnTable({ game, side, short, onInfo, onClose }: { game: GameState; side: Side; /** A narrow strip: one word over it. */ short?: boolean; onInfo: (t: CardType) => void; onClose?: () => void }) {
  return (
    <section className="md-supply md-supply-table" aria-label="Your reserve">
      <header>
        <h2>
          {short ? "Reserve" : "Your reserve"} <small>{supplyCount(game, side)}</small>
        </h2>
        {onClose && (
          <button className="md-icon" onClick={onClose} aria-label="Close" title="Back to the map">
            <Sign of="close" />
          </button>
        )}
      </header>
      <div className="md-supply-body">
        <SupplyStacks game={game} side={side} onInfo={onInfo} />
      </div>
    </section>
  );
}

/**
 * A swipe over the battle: from the right edge of the map to the left opens the reserve, and a swipe to the right over
 * the reserve itself (`.md-supply`) puts it back. The edge is a strip of its own (`.md-supply-edge`) and the column of
 * buttons that stands there: a finger that comes down on a button and goes left has not tapped it.
 */
export function useSupplySwipe(box: React.RefObject<HTMLElement | null>, on: boolean, open: boolean, set: (open: boolean) => void) {
  const now = React.useRef({ open, set });
  now.current = { open, set };
  React.useEffect(() => {
    if (!on) return;
    // On the page itself: the battle's box is not there yet while Camp is on screen.
    const el = document;
    let from: { id: number; x: number; y: number; edge: boolean; inside: boolean } | null = null;
    const down = (id: number, x: number, y: number, target: EventTarget | null) => {
      const t = target as Element | null;
      if (!t || !box.current?.contains(t)) return void (from = null);
      from = { id, x, y, edge: !!t?.closest?.(".md-supply-edge, .md-tools, .md-zoom"), inside: !!t?.closest?.(".md-supply") };
    };
    const move = (id: number, x: number, y: number) => {
      if (!from || id !== from.id) return;
      const [dx, dy] = [x - from.x, y - from.y];
      if (Math.abs(dx) < 28 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      if (dx < 0 && from.edge && !now.current.open) now.current.set(true);
      else if (dx > 0 && from.inside && now.current.open) now.current.set(false);
      from = null;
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
