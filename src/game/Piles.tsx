import type * as React from "react";
import { CARD_TYPES, CardType, Side } from "./engine/data";
import { CardBack, CardPicture, SmallCard } from "./CardPicture";
import { Card } from "./engine/engine";
import { SIDES, cardDef } from "./world";
import { FactionMark, Glyph } from "./Glyph";
import { Sheet } from "./Sheet";
import { Sign } from "./Sign";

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

/** What lies on the discard pile: the cards that are in it, and those played this round, which join it when the round ends. */
export function PileView({ discard, played, side, onInfo, onClose }: { discard: Card[]; played: Card[]; side: Side; onInfo: (t: CardType) => void; onClose: () => void }) {
  return (
    <Sheet className="md-cardpile-view" title={`Discard pile · ${discard.length + played.length}`} onClose={onClose}>
      {discard.length > 0 && <PileCards cards={discard} side={side} onInfo={onInfo} />}
      {!discard.length && !played.length && <p className="md-muted">Nothing here yet.</p>}
      {played.length > 0 && (
        <>
          <h4>Played this round · {played.length}</h4>
          <p className="md-muted">A hit cannot take these until the round ends.</p>
          <PileCards cards={played} side={side} onInfo={onInfo} />
        </>
      )}
    </Sheet>
  );
}
