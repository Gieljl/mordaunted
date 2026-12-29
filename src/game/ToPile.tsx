// What lies on a player's two piles on screen, and the cards on their way to the discard pile: a card counts there once it has landed.
import * as React from "react";
import { flushSync } from "react-dom";
import { SmallCard } from "./CardPicture";
import { From, still, throwCard } from "./cardMotion";
import { Side } from "./engine/data";
import { Card, GameState } from "./engine/engine";

/** A card on its way: where it comes from, how many go before it from the same place, and whether the order's own card goes first. */
export interface Thrown { card: Card; from: From; turn: number; after: boolean }

/** The discard pile as it lies there: the cards played this round lie on it too, though they only join it when the round ends. */
const lying = (p: GameState["players"][0]): Card[] => [...p.discard, ...p.played];

/**
 * Both piles as the player sees them. A card that reaches the discard pile flies there first; and while the last order
 * of a round still plays out (`roundEnds`), the piles are not yet those that the new hand was drawn from.
 */
export function usePiles(game: GameState | null, viewer: Side, key: string, { live, covered, roundEnds }: {
  live: boolean;
  /** Something lies over the discard pile: cards land there at once. */
  covered: boolean;
  roundEnds: boolean;
}) {
  const p = game?.players[viewer];
  const seen = React.useRef<{ key: string; p: typeof p; bid: number | undefined; pile: Card[] }>({ key: "", p: undefined, bid: undefined, pile: [] });
  /** The piles at the end of a round, before the new hand was drawn. */
  const end = React.useRef<{ deck: number; cards: Card[] } | null>(null);
  const flying = React.useRef<Thrown[]>([]);
  /** The order in which cards came to the pile. */
  const came = React.useRef({ last: 0, at: new Map<number, number>() });
  const [, landed] = React.useReducer((n: number) => n + 1, 0);

  if (p && seen.current.p !== p) {
    const { key: was, p: old, bid, pile } = seen.current;
    if (!live || was !== key || !old) [end.current, flying.current, came.current] = [null, [], { last: 0, at: new Map() }];
    else if (!roundEnds || !end.current) {
      let now = lying(p);
      if (roundEnds) {
        // The new hand is drawn already, perhaps from this very pile: what was not in the draw pile lay on it.
        const deck = new Set(old.deck.map((c) => c.id));
        const drawn = [...p.deck, ...p.hand];
        now = [...now, ...drawn.filter((c) => !deck.has(c.id))];
        end.current = { deck: drawn.filter((c) => deck.has(c.id)).length, cards: now };
      }
      const had = new Set(pile.map((c) => c.id));
      const from = (c: Card): From => (c.id === bid ? "bid" : old.hand.some((h) => h.id === c.id) ? "order" : c.type !== "static" ? "reserve" : "above");
      const fresh = now.filter((c) => !had.has(c.id)).map((card) => ({ card, from: from(card) }));
      // As they land: what an order brings from the reserve, the order's own card, and Dread on top.
      const when = (f: { from: From }) => ["reserve", "bid", "order", "above"].indexOf(f.from);
      fresh.sort((a, b) => when(a) - when(b));
      for (const { card } of fresh) came.current.at.set(card.id, ++came.current.last);
      const after = fresh.some((f) => f.from === "order");
      const more = fresh.map((f, i) => ({ ...f, after, turn: fresh.slice(0, i).filter((g) => g.from === f.from).length }));
      const moves = !still() && typeof Element.prototype.animate === "function";
      flying.current = moves ? [...flying.current.filter((f) => now.some((c) => c.id === f.card.id)), ...more] : [];
    }
    seen.current = { key, p, bid: game!.bids[viewer]?.id, pile: lying(p) };
  }
  if (!roundEnds) end.current = null;
  if (covered || !live) flying.current = [];

  const land = React.useCallback((id: number) => {
    flying.current = flying.current.filter((f) => f.card.id !== id);
    landed();
  }, []);
  const pile = p ? (end.current?.cards ?? lying(p)) : [];
  const at = (c: Card) => came.current.at.get(c.id) ?? 0;
  const cards = pile.filter((c) => !flying.current.some((f) => f.card.id === c.id)).sort((a, b) => at(a) - at(b));
  return { deck: end.current?.deck ?? p?.deck.length ?? 0, cards, flying: flying.current, land };
}

function ThrownCard({ card, from, turn, after, side, onLand }: Thrown & { side: Side; onLand: (id: number) => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const flight = throwCard(box.current!, { from, turn, after });
    // The pile takes it over in the same frame.
    flight.done.then(() => flushSync(() => onLand(card.id)), () => {});
    return flight.stop;
  }, []);
  return (
    <div ref={box} className="md-thrown" data-id={card.id} data-type={card.type} aria-hidden="true">
      <SmallCard type={card.type} side={side} />
    </div>
  );
}

/** The cards on their way to the discard pile, over the map. */
export const ThrownCards = ({ flying, side, onLand }: { flying: Thrown[]; side: Side; onLand: (id: number) => void }) => (
  <>
    {flying.map((f) => (
      <ThrownCard key={f.card.id} {...f} side={side} onLand={onLand} />
    ))}
  </>
);
