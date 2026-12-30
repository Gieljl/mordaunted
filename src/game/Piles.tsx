import type * as React from "react";
import { CARD_TYPES, CardType, Side } from "./engine/data";
import { CardBack, CardPicture, SmallCard } from "./CardPicture";
import { Card } from "./engine/engine";
import { SIDES, cardDef } from "./world";
import { FactionMark, Glyph } from "./Glyph";
import { Sheet } from "./Sheet";
import { Sign } from "./Sign";
import { Laid } from "./ToPile";

/** The same cards, counted per type, in the order of the forces table. */
const grouped = (cards: Card[]) =>
  CARD_TYPES.map((type) => ({ type, n: cards.filter((c) => c.type === type).length })).filter((g) => g.n > 0);

/** The draw pile, a neat stack of closed cards: only its number shows, never what is in it. `whole`: as large as a card, with room round it. */
export function DeckPile({ count, side, whole = false }: { count: number; side: Side; whole?: boolean }) {
  return (
    <div className={`md-cardpile md-cardpile-deck${whole ? " md-cardpile-whole" : ""}${count ? "" : " md-cardpile-none"}`} data-pile="deck" role="img" aria-label={`Draw pile: ${count} card${count === 1 ? "" : "s"}`} title={`Draw pile: ${count} cards`}>
      <i>{count > 0 && <CardBack side={side} />}</i>
      <div>
        <b>{count}</b>
        <span>Draw</span>
      </div>
    </div>
  );
}

/** The discard pile, open cards laid down loosely: the newest on top, the ones before it peeping out; a tap shows them all. */
export function DiscardPile({ cards, side, open, whole = false, onOpen }: { cards: Card[]; side: Side; open: boolean; whole?: boolean; onOpen: () => void }) {
  const top = cards[cards.length - 1];
  return (
    <button
      className={`md-cardpile md-cardpile-discard${whole ? " md-cardpile-whole" : ""}${top ? "" : " md-cardpile-none"}`}
      data-pile="discard"
      aria-expanded={open}
      aria-label={`Discard pile: ${cards.length} card${cards.length === 1 ? "" : "s"}. ${open ? "Close" : "Look through it"}`}
      title="Discard pile: tap to look through it"
      onClick={onOpen}
    >
      <i>{whole ? cards.slice(-3).map((c) => <SmallCard key={c.id} type={c.type} side={side} />) : top && <CardPicture type={top.type} side={side} at="plain" />}</i>
      <div>
        <b>{cards.length}</b>
        <span>Discard</span>
      </div>
    </button>
  );
}

/** How far each next card beside the hand lies from the one before it, and how far askew they lie. */
const stepFor = (n: number) => Math.min(30, 60 / Math.max(1, n - 1));
const ASKEW = [-2, 1.5, -1, 2.5];

/** The cards played this turn, over each other beside the hand until the turn ends; a tap shows them all. */
export function PlayedCards({ cards, side, open, onOpen }: { cards: Laid[]; side: Side; open: boolean; onOpen: () => void }) {
  if (!cards.length) return null;
  const n = cards.length;
  return (
    <button
      className="md-played"
      aria-expanded={open}
      aria-label={`Played: ${n} card${n === 1 ? "" : "s"}. ${open ? "Close" : "Look at them"}`}
      title="The cards you played: tap to look at them"
      onClick={onOpen}
      style={{ "--step": `${stepFor(n)}px` } as React.CSSProperties}
    >
      <span>Played</span>
      <i>
        {cards.map(({ card, there }, i) => (
          <span key={card.id} className={there ? undefined : "md-played-comes"} data-id={card.id} data-askew={ASKEW[i % 4]} style={{ rotate: `${ASKEW[i % 4]}deg` }}>
            <SmallCard type={card.type} side={side} />
          </span>
        ))}
      </i>
    </button>
  );
}

/** Both piles in one bar above the hand, with what lies in the discard pile in small signs. */
export function PileBar({ deck, cards, side, open, onOpen }: { deck: number; cards: Card[]; side: Side; open: boolean; onOpen: () => void }) {
  return (
    <div className="md-cardpile-bar">
      <span className="md-bar-deck" style={{ "--side": SIDES[side].color } as React.CSSProperties} data-pile="deck" title={`Draw pile: ${deck} cards`}>
        <i aria-hidden="true"><FactionMark side={side} size={14} /></i> Draw <b>{deck}</b>
      </span>
      <button data-pile="discard" aria-expanded={open} aria-label={`Discard pile: ${cards.length} cards. ${open ? "Close" : "Look through it"}`} onClick={onOpen}>
        Discard <b>{cards.length}</b>
        <span className="md-bar-signs" style={{ color: SIDES[side].color }} aria-hidden="true">
          {grouped(cards).map((g) => (
            <Glyph key={g.type} type={g.type} side={side} size={18} />
          ))}
        </span>
        <em aria-hidden="true"><Sign of={open ? "down" : "up"} /></em>
      </button>
    </div>
  );
}

function PileCards({ cards, side, onInfo }: { cards: Card[]; side: Side; onInfo: (t: CardType) => void }) {
  return (
    <div className="md-cardpile-cards">
      {grouped(cards).map(({ type, n }) => {
        const def = cardDef(type, side);
        return (
          <button key={type} className="md-minicard" onClick={() => onInfo(type)} aria-label={`${n} × ${def.name}: what the card does`}>
            <SmallCard type={type} side={side} />
            {n > 1 && <span className="md-minicard-n">×{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** What lies on the discard pile, or beside the hand (`until`: the turn, or in an older tutorial the round, after which that goes to the discard pile). */
export function PileView({ cards, side, until, whose, onInfo, onClose }: { cards: Card[]; side: Side; until?: "turn" | "round"; /** The enemy's name, for its cards. */ whose?: string; onInfo: (t: CardType) => void; onClose: () => void }) {
  return (
    <Sheet className="md-cardpile-view" title={`${whose ? `${whose} played` : until ? `Played this ${until}` : "Discard pile"} · ${cards.length}`} onClose={onClose}>
      {until && <p className="md-muted">They go to {whose ? "their owner's" : "your"} discard pile when the {until} ends. Until then a hit cannot take them.</p>}
      {cards.length > 0 ? <PileCards cards={cards} side={side} onInfo={onInfo} /> : !until && <p className="md-muted">Nothing here yet.</p>}
    </Sheet>
  );
}
