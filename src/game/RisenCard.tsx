import * as React from "react";
import { cardDef, CardType, SIDES, Side } from "./engine/data";
import { Glyph } from "./Glyph";
import { Sign } from "./Sign";
import "./risenCard.css";

const EASE = "cubic-bezier(.25, .8, .3, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** From the card's place in the hand to where it lies open: the start of the way up, and the end of the way back. */
function inHand(el: HTMLElement, id: number): Keyframe {
  const from = el.closest(".md-bottom")?.querySelector(`.md-hand [data-id="${id}"]`)?.getBoundingClientRect();
  const to = el.getBoundingClientRect();
  // Played, so no longer in the hand: it drops off the desk.
  if (!from || !to.width) return { transform: "translateY(60%)", opacity: 0 };
  return { transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.4 };
}

/**
 * The chosen card: it rises out of the hand and lies over it, with its actions on the card itself. On a phone it
 * hides the rest of the hand; put back, by its button or a swipe down, it slides into its place again.
 */
export function RisenCard({ show, id, children }: { show: boolean; id: number | null; children: React.ReactNode }) {
  const last = React.useRef({ id, children });
  if (show) last.current = { id, children };
  const [gone, setGone] = React.useState(!show);
  if (show && gone) setGone(false);
  const box = React.useRef<HTMLDivElement>(null);
  const shownId = last.current.id;

  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el || shownId === null) return;
    // On a wide screen it lies above its own place in the hand, but never over the column beside the map.
    const map = el.closest(".md-game")?.querySelector(".md-main")?.getBoundingClientRect();
    const hand = el.closest(".md-bottom")!.getBoundingClientRect();
    const card = el.closest(".md-bottom")!.querySelector(`.md-hand [data-id="${shownId}"]`)?.getBoundingClientRect();
    if (show && card) el.style.setProperty("--rise-x", `${Math.max((map?.left ?? hand.left) - hand.left + 8, Math.min(card.left - hand.left, hand.width - el.offsetWidth - 8))}px`);
    if (!show) {
      if (!el.animate || still()) return setGone(true);
      const a = el.animate([{ transformOrigin: "0 0", transform: "none", opacity: 1 }, inHand(el, shownId)], { duration: 180, easing: "ease-in", fill: "forwards" });
      a.onfinish = () => setGone(true);
      return () => a.cancel();
    }
    // Up: only now does the tutorial scroll to what it points at, and draw its ring there (Spotlight.tsx).
    const up = () => el.classList.add("md-risen-up");
    if (!el.animate || still()) return up();
    el.classList.remove("md-risen-up");
    const a = el.animate([inHand(el, shownId), { transformOrigin: "0 0", transform: "none", opacity: 1 }], { duration: 260, easing: EASE });
    a.onfinish = up;
    return () => a.cancel();
  }, [show, shownId]);

  if (gone && !show) return null;
  return (
    <div ref={box} className="md-risen" aria-hidden={!show}>
      {last.current.children}
    </div>
  );
}

/** The open card as it looks in the hand, only larger: its initiative, emblem and name, and under them what it can do. */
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
  const from = React.useRef<number | null>(null);
  return (
    <div
      className={`md-panel md-open md-role-${def.role}${slim ? " md-panel-slim" : ""}`}
      style={{ "--side": SIDES[side].color } as React.CSSProperties}
    >
      <header
        onPointerDown={(e) => (from.current = (e.target as Element).closest("button") ? null : e.clientY)}
        onPointerUp={(e) => {
          if (from.current !== null && e.clientY - from.current > 30) onClose();
          from.current = null;
        }}
        onPointerCancel={() => (from.current = null)}
      >
        <span className="md-open-init" title="Initiative" aria-label={`Initiative ${def.initiative}`}>{def.initiative}</span>
        <span className="md-open-glyph"><Glyph type={type} side={side} size={36} /></span>
        <div>
          <b>{def.name}</b>
          {stats}
        </div>
        <button className="md-btn md-info-btn" onClick={onAbout} aria-label={`About ${def.name}`} title={`About ${def.name}: what each of its actions does`}>
          Details
        </button>
        <button className="md-icon" onClick={onClose} aria-label="Deselect card" title="Put the card back in your hand"><Sign of="close" /></button>
      </header>
      {children}
    </div>
  );
}
