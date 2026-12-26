import * as React from "react";
import { flushSync } from "react-dom";
import { cardDef, CardType, SIDES, Side } from "./engine/data";
import { useCardDesign } from "./cardDesign";
import { CardPicture, cardName } from "./CardPicture";
import { Sign } from "./Sign";
import { closeCard, leave, openCard, still } from "./cardMotion";
import "./cards.css";

/**
 * The chosen card: it rises out of the hand and lies over it, with its actions on the card itself. On a phone it
 * hides the rest of the hand; put back, by its button or a swipe down, it slides into its place again.
 */
export function RisenCard({ show, id, fate, children }: {
  show: boolean;
  id: number | null;
  /** Where a card is that no longer lies open. */
  fate: (id: number) => "hand" | "pile" | "reserve";
  children: React.ReactNode;
}) {
  const last = React.useRef({ id, children });
  if (show) last.current = { id, children };
  const [gone, setGone] = React.useState(!show);
  if (show && gone) setGone(false);
  const box = React.useRef<HTMLDivElement>(null);
  const shownId = last.current.id;

  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el || shownId === null) return;
    // On a wide screen it stands beside the hand, so that another card is one tap away; else over its own place.
    const hand = el.closest(".md-bottom")!;
    const card = hand.querySelector<HTMLElement>(`.md-hand [data-id="${shownId}"]`)?.getBoundingClientRect();
    const end = [...hand.querySelectorAll(".md-hand .md-card")].pop()?.getBoundingClientRect();
    if (show && card && end) {
      const { left, width } = hand.getBoundingClientRect();
      const room = width - el.offsetWidth - 8;
      const beside = end.right - left + 12;
      el.style.setProperty("--rise-x", `${Math.max(8, beside <= room ? beside : Math.min(card.left - left, room))}px`);
    }
    if (!el.animate || still()) {
      if (show) el.classList.add("md-risen-up");
      else setGone(true);
      return;
    }
    const to = fate(shownId);
    const flight = show ? openCard(el, shownId) : to === "hand" ? closeCard(el, shownId) : leave(el, to);
    // Up: only now does the tutorial scroll to what it points at, and draw its ring there (Spotlight.tsx).
    if (show) el.classList.remove("md-risen-up");
    flight.done.then(
      () => {
        // Off the screen first: without its animation it would lie open again for a moment.
        if (!show) flushSync(() => setGone(true));
        flight.stop();
        if (show) el.classList.add("md-risen-up");
      },
      () => {}, // broken off by the next move
    );
    return flight.stop;
  }, [show, shownId]);

  if (gone && !show) return null;
  return (
    <div ref={box} className="md-risen" aria-hidden={!show}>
      {last.current.children}
    </div>
  );
}

/** The open card as it looks in the hand, only larger: its picture with the initiative and name, and under it what it can do. */
export function OpenCard({ type, side, slim, stats, onAbout, onClose, children }: {
  type: CardType;
  side: Side;
  /** While a unit or a hex is chosen on the map: no more than the order needs. */
  slim: boolean;
  stats?: React.ReactNode;
  onAbout: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const def = cardDef(type, side);
  const design = useCardDesign();
  const from = React.useRef<number | null>(null);
  return (
    <div
      className={`md-panel md-open md-role-${def.role}${slim ? " md-panel-slim" : ""}`}
      style={{ "--side": SIDES[side].color } as React.CSSProperties}
      onPointerDown={(e) => {
        const at = e.target as Element;
        from.current = at.closest(".md-open-art, .md-open-top") && !at.closest("button") ? e.clientY : null;
      }}
      onPointerUp={(e) => {
        if (from.current !== null && e.clientY - from.current > 30) onClose();
        from.current = null;
      }}
      onPointerCancel={() => (from.current = null)}
    >
      <div className="md-open-art">
        <span className="md-open-pic">
          <CardPicture type={type} side={side} at={design === "stempels" || design === "speelkaart" ? "beside" : "below"} />
          <span className="md-open-init" title="Initiative" aria-label={`Initiative ${def.initiative}`}>{def.initiative}</span>
        </span>
        <b className="md-open-name" aria-hidden="true">{def.name}</b>
      </div>
      <header className="md-open-top">
        <div>
          {/* the company's letter is on the picture */}
          <b>{cardName(def.name)}</b>
          {stats}
        </div>
        <button className="md-btn md-info-btn" onClick={onAbout} aria-label={`About ${def.name}`} title={`About ${def.name}: what each of its actions does`}>
          Details
        </button>
        <button className="md-icon" onClick={onClose} aria-label="Deselect card" title="Put the card back in your hand"><Sign of="close" /></button>
      </header>
      <div className="md-open-body">{children}</div>
    </div>
  );
}
