// What lies before a player on screen: the cards played this turn, beside the hand, and the two piles. And the cards on
// their way: one that is played lands beside the hand, and when the turn ends they go to the discard pile together. A card
// counts where it has landed.
import * as React from "react";
import { flushSync } from "react-dom";
import { SmallCard } from "./CardPicture";
import { From, REST, still, throwCard } from "./cardMotion";
import { Side } from "./engine/data";
import { Card, GameState } from "./engine/engine";

/** A card on its way: from where to where, how many go before it from the same place and how many there are, and whether the order's own card goes first. */
export interface Thrown { card: Card; from: From; to: "table" | "pile"; turn: number; of: number; after: boolean }

/** A card beside the hand; `there`: not while it is on its way, but its place is free for it. */
export interface Laid { card: Card; there: boolean }

/** In this order they come to the discard pile. */
const COMES: From[] = ["reserve", "bid", "above", "table", "order"];
const ids = (cards: Card[] = []) => new Set(cards.map((c) => c.id));

/**
 * The cards before the player as they see them. A card that comes to the table or the discard pile flies there first; and
 * while the last order of a round still plays out (`roundEnds`), the piles are not yet those that the new hand was drawn from.
 */
export function usePiles(game: GameState | null, viewer: Side, key: string, { live, covered, roundEnds }: {
  live: boolean;
  /** Something lies over the cards: they are where they go at once. */
  covered: boolean;
  roundEnds: boolean;
}) {
  const p = game?.players[viewer];
  const seen = React.useRef<{ key: string; p: typeof p; bid: number | undefined }>({ key: "", p: undefined, bid: undefined });
  /** The piles at the end of a round, before the new hand was drawn. */
  const end = React.useRef<{ deck: number; cards: Card[] } | null>(null);
  const flying = React.useRef<Thrown[]>([]);
  /** The turn is over, but on screen these still lie beside the hand: they go once the card of the last order lies there too. */
  const going = React.useRef<Card[]>([]);
  const [, landed] = React.useReducer((n: number) => n + 1, 0);

  if (p && seen.current.p !== p) {
    const { key: was, p: old, bid } = seen.current;
    if (!live || was !== key || !old) [end.current, flying.current, going.current] = [null, [], []];
    else if (!roundEnds || !end.current) {
      const [discarded, played, hand] = [ids(old.discard), ids([...old.played, ...going.current]), ids(old.hand)];
      const from = (c: Card): From => (c.id === bid ? "bid" : played.has(c.id) ? "table" : hand.has(c.id) ? "order" : c.type !== "static" ? "reserve" : "above");
      let pile = p.discard;
      if (roundEnds) {
        // The new hand is drawn already, perhaps from this very pile: what was not in the draw pile lay on it.
        const deck = ids(old.deck);
        const drawn = [...p.deck, ...p.hand];
        const place = (c: Card) => (discarded.has(c.id) ? -1 : COMES.indexOf(from(c)));
        pile = [...pile, ...drawn.filter((c) => !deck.has(c.id))].sort((a, b) => place(a) - place(b));
        end.current = { deck: drawn.filter((c) => deck.has(c.id)).length, cards: pile };
      }
      const fresh = pile.filter((c) => !discarded.has(c.id)).map((card) => ({ card, from: from(card) }));
      const cleared = fresh.filter((f) => f.from === "table" || f.from === "order");
      const laid = p.played.filter((c) => hand.has(c.id));
      const order = [...laid, ...cleared.filter((f) => f.from === "order").map((f) => f.card)];
      const more: Thrown[] = [
        ...order.map((card, turn) => ({ card, from: "order" as const, to: "table" as const, turn, of: order.length, after: false })),
        ...fresh
          .filter((f) => !cleared.includes(f))
          .map((f, i, all) => ({ ...f, to: "pile" as const, turn: all.slice(0, i).filter((g) => g.from === f.from).length, of: all.filter((g) => g.from === f.from).length, after: order.length > 0 })),
      ];
      const moves = !still() && typeof Element.prototype.animate === "function";
      const now = ids([...pile, ...p.played]);
      flying.current = moves ? [...flying.current.filter((f) => now.has(f.card.id)), ...more] : [];
      going.current = moves ? [...going.current.filter((c) => now.has(c.id) && !cleared.some((f) => f.card.id === c.id)), ...cleared.map((f) => f.card)] : [];
    }
    seen.current = { key, p, bid: game!.bids[viewer]?.id };
  }
  if (!roundEnds) end.current = null;
  if (covered || !live) [flying.current, going.current] = [[], []];

  const inFlight = (c: Card) => flying.current.some((f) => f.card.id === c.id);
  // All of them lie there: a moment to see them, and off they go.
  const ready = going.current.length > 0 && !going.current.some(inFlight);
  React.useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      flying.current = [...flying.current, ...going.current.map((card, turn) => ({ card, from: "table" as const, to: "pile" as const, turn, of: going.current.length, after: false }))];
      landed();
    }, REST);
    return () => window.clearTimeout(t);
  }, [ready]);

  const land = React.useCallback((id: number) => {
    const to = flying.current.find((f) => f.card.id === id)?.to;
    flying.current = flying.current.filter((f) => f.card.id !== id);
    if (to === "pile") going.current = going.current.filter((c) => c.id !== id);
    landed();
  }, []);
  const away = ids([...going.current, ...flying.current.map((f) => f.card)]);
  const cards = p ? (end.current?.cards ?? p.discard).filter((c) => !away.has(c.id)) : [];
  const table: Laid[] = [...going.current, ...(p?.played ?? [])].map((card) => ({ card, there: !inFlight(card) }));
  return { deck: end.current?.deck ?? p?.deck.length ?? 0, cards, table, flying: flying.current, land };
}

function ThrownCard({ card, from, to, turn, of, after, side, onLand }: Thrown & { side: Side; onLand: (id: number) => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const flight = throwCard(box.current!, { from, to, turn, of, after });
    // What it lands on takes it over in the same frame.
    flight.done.then(() => flushSync(() => onLand(card.id)), () => {});
    return flight.stop;
  }, []);
  return (
    <div ref={box} className="md-thrown" data-id={card.id} data-type={card.type} aria-hidden="true">
      <SmallCard type={card.type} side={side} />
    </div>
  );
}

/** The cards on their way, over the map and the hand. */
export const ThrownCards = ({ flying, side, onLand }: { flying: Thrown[]; side: Side; onLand: (id: number) => void }) => (
  <>
    {flying.map((f) => (
      <ThrownCard key={`${f.card.id}-${f.to}`} {...f} side={side} onLand={onLand} />
    ))}
  </>
);
