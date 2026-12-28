import * as React from "react";
import { flushSync } from "react-dom";
import { cardDef, CardType, SIDES, Side } from "./engine/data";
import { CardPicture, cardName } from "./CardPicture";
import { Sign } from "./Sign";
import { closeCard, leave, openCard, still } from "./cardMotion";
import "./cards.css";

/** Lays the open card over its own place in the hand, as far as it fits there; on a wide screen the other cards make room for it (hand.css). */
function place(el: HTMLElement, id: number) {
  const desk = el.closest<HTMLElement>(".md-bottom")!;
  const hand = desk.querySelector<HTMLElement>(".md-hand");
  const card = hand?.querySelector<HTMLElement>(`[data-id="${id}"]`);
  // By its place in the layout: a card on its way there is somewhere else on the screen.
  if (card) el.style.setProperty("--rise-x", `${Math.max(8, Math.min(card.offsetLeft - hand!.scrollLeft, desk.clientWidth - el.offsetWidth - 8))}px`);
}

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
    if (show) place(el, shownId);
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
  // The hand stays in the middle of a window that changes size, and the open card with it.
  React.useEffect(() => {
    if (!show || shownId === null) return;
    const follow = () => box.current && place(box.current, shownId);
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [show, shownId]);

  if (gone && !show) return null;
  return (
    <div ref={box} className="md-risen" aria-hidden={!show}>
      {last.current.children}
    </div>
  );
}

/** The open card as it looks in the hand, only larger: its picture with the initiative and name, and under it what it can do. */
export function OpenCard({ type, side, slim, strip, stats, onAbout, onClose, children }: {
  type: CardType;
  side: Side;
  /** While a unit or a hex is chosen on the map: no more than the order needs. */
  slim: boolean;
  /** In the place of its picture and name. */
  strip?: React.ReactNode;
  stats?: React.ReactNode;
  onAbout: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const def = cardDef(type, side);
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
      {strip ?? <>
      <div className="md-open-art">
        <span className="md-open-pic">
          <CardPicture type={type} side={side} />
          <span className="md-open-init" title="Initiative" aria-label={`Initiative ${def.initiative}`}>{def.initiative}</span>
        </span>
      </div>
      <header className="md-open-top">
        <div>
          {/* the company's letter is on the picture */}
          <b style={{ "--chars": cardName(def.name).length } as React.CSSProperties}>{cardName(def.name)}</b>
          {stats}
        </div>
        <button className="md-btn md-info-btn" onClick={onAbout} aria-label={`About ${def.name}`} title={`About ${def.name}: what each of its actions does`}>
          Details
        </button>
        <button className="md-icon" onClick={onClose} aria-label="Deselect card" title="Put the card back in your hand"><Sign of="close" /></button>
      </header>
      </>}
      <div className="md-open-body">{children}</div>
    </div>
  );
}
