import * as React from "react";
import { CARD_TYPES, CardType, SIDES, Side, cardDef } from "./engine/data";
import { Card } from "./engine/engine";
import { FactionMark, Glyph } from "./Glyph";

/** Where the draw and the discard pile lie. Four proposals; one stays. */
export type PileStyle = "stack" | "sides" | "map" | "strip";
export function pileStyle(): PileStyle {
  try {
    const v = localStorage.getItem("mordaunted:piles");
    return v === "sides" || v === "map" || v === "strip" ? v : "stack";
  } catch {
    return "stack";
  }
}

/** The same cards, counted per type, in the order of the forces table. */
const grouped = (cards: Card[]) =>
  CARD_TYPES.map((type) => ({ type, n: cards.filter((c) => c.type === type).length })).filter((g) => g.n > 0);

/** The draw pile: only its number shows, never what is in it. */
export function DeckPile({ count, side }: { count: number; side: Side }) {
  return (
    <div className={`md-pile md-pile-deck${count ? "" : " md-pile-none"}`} data-pile="deck" role="img" aria-label={`Draw pile: ${count} card${count === 1 ? "" : "s"}`} title={`Draw pile: ${count} cards`}>
      <FactionMark side={side} size={20} />
      <b>{count}</b>
      <span>Draw</span>
    </div>
  );
}

/** The discard pile: its newest card lies on top; a tap shows them all. */
export function DiscardPile({ cards, side, open, onOpen }: { cards: Card[]; side: Side; open: boolean; onOpen: () => void }) {
  const top = cards[cards.length - 1];
  return (
    <button
      className={`md-pile md-pile-discard${top ? "" : " md-pile-none"}`}
      style={{ "--side": SIDES[side].color } as React.CSSProperties}
      data-pile="discard"
      aria-expanded={open}
      aria-label={`Discard pile: ${cards.length} card${cards.length === 1 ? "" : "s"}. ${open ? "Close" : "Look through it"}`}
      title="Discard pile: tap to look through it"
      onClick={onOpen}
    >
      {top && <Glyph type={top.type} side={side} size={20} />}
      <b>{cards.length}</b>
      <span>Discard</span>
    </button>
  );
}

/** Both piles on one line above the hand, with what lies in the discard pile in small signs. */
export function PileStrip({ deck, cards, side, open, onOpen }: { deck: number; cards: Card[]; side: Side; open: boolean; onOpen: () => void }) {
  return (
    <div className="md-pile-strip">
      <span className="md-strip-deck" data-pile="deck" title={`Draw pile: ${deck} cards`}>
        <i aria-hidden="true"><FactionMark side={side} size={14} /></i> Draw <b>{deck}</b>
      </span>
      <button data-pile="discard" aria-expanded={open} aria-label={`Discard pile: ${cards.length} cards. ${open ? "Close" : "Look through it"}`} onClick={onOpen}>
        Discard <b>{cards.length}</b>
        <span className="md-strip-signs" style={{ color: SIDES[side].color }} aria-hidden="true">
          {grouped(cards).map((g) => (
            <Glyph key={g.type} type={g.type} side={side} size={18} />
          ))}
        </span>
        <em aria-hidden="true">{open ? "▾" : "▴"}</em>
      </button>
    </div>
  );
}

function PileCards({ cards, side, easy, onInfo }: { cards: Card[]; side: Side; easy: boolean; onInfo: (t: CardType) => void }) {
  return (
    <div className={`md-pile-cards${easy ? " md-pile-cards-easy" : ""}`}>
      {grouped(cards).map(({ type, n }) => {
        const def = cardDef(type, side);
        return (
          <button key={type} className={`md-minicard md-role-${def.role}`} style={{ "--side": SIDES[side].color } as React.CSSProperties} onClick={() => onInfo(type)} aria-label={`${n} × ${def.name}: what the card does`}>
            <span className="md-minicard-top">
              <i>{def.initiative}</i>
              <Glyph type={type} side={side} size={24} />
            </span>
            <b>{def.name}</b>
            {easy && <small>{def.actions.map((a) => a.name).join(" · ") || "No action"}</small>}
            {n > 1 && <span className="md-minicard-n">×{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** What lies in the discard pile, and what joins it when the round ends. */
export function PileView({ discard, played, deck, side, easy, onInfo, onClose }: { discard: Card[]; played: Card[]; deck: number; side: Side; easy: boolean; onInfo: (t: CardType) => void; onClose: () => void }) {
  return (
    <div className="md-panel md-pile-view">
      <header>
        <b className="md-sheet-title">Discard pile · {discard.length}</b>
        <button className="md-icon" onClick={onClose} aria-label="Close discard pile" title="Close">✕</button>
      </header>
      {easy && <p className="md-muted">When your draw pile ({deck} left) runs out, these cards are shuffled into a new one. Tap a card to see what it does.</p>}
      {discard.length ? <PileCards cards={discard} side={side} easy={easy} onInfo={onInfo} /> : <p className="md-muted">Nothing here yet.</p>}
      {played.length > 0 && (
        <>
          <h4>Played this round · {played.length}</h4>
          {easy && <p className="md-muted">These join the discard pile when the round ends.</p>}
          <PileCards cards={played} side={side} easy={easy} onInfo={onInfo} />
        </>
      )}
    </div>
  );
}
