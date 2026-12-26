import * as React from "react";
import { flushSync } from "react-dom";
import { cardDef, CardType, SIDES, Side } from "./engine/data";
import { Glyph } from "./Glyph";
import { Sign } from "./Sign";
import { closeCard, leave, openCard, still, useCardMotion } from "./cardMotion";
import "./risenCard.css";

/**
 * The chosen card: it rises out of the hand and lies over it, with its actions on the card itself. On a phone it
 * hides the rest of the hand; put back, by its button or a swipe down, it slides into its place again.
 */
export function RisenCard({ show, id, fate, aim, children }: {
  show: boolean;
  id: number | null;
  /** Where a card is that no longer lies open. */
  fate: (id: number) => "hand" | "pile" | "reserve";
  /** The hex the order goes to, once chosen. */
  aim: number | null;
  children: React.ReactNode;
}) {
  const motion = useCardMotion();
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
    <>
      <div ref={box} className="md-risen" aria-hidden={!show}>
        {last.current.children}
      </div>
      {show && aim !== null && motion === "spire" && <AimArrow hex={aim} />}
    </>
  );
}

/** Spire: a bow of arrowheads from the open card to the hex its order goes to. It follows the map when that moves. */
function AimArrow({ hex }: { hex: number }) {
  const path = React.useRef<SVGSVGElement>(null);
  React.useEffect(() => {
    let frame = 0;
    let last = "";
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const svg = path.current;
      const to = document.querySelector(`.md-hex[data-hex="${hex}"] polygon`)?.getBoundingClientRect();
      const card = svg?.closest(".md-bottom")?.querySelector(".md-risen")?.getBoundingClientRect();
      if (!svg || !card) return;
      const [x0, y0] = [card.left + card.width / 2, card.top + 4];
      const [x1, y1] = to ? [to.left + to.width / 2, to.top + to.height * 0.7] : [x0, y0];
      const key = [x0, y0, x1, y1].map(Math.round).join();
      if (key === last) return;
      last = key;
      // Up first, then over to the hex.
      const [cx, cy] = [x0 + (x1 - x0) * 0.15, y1 - 0.25 * Math.abs(y0 - y1) - 20];
      const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 17));
      [...svg.children].forEach((c, i) => {
        const t = Math.min(1, (i + 1) / n);
        const s = 1 - t;
        const [x, y] = [s * s * x0 + 2 * s * t * cx + t * t * x1, s * s * y0 + 2 * s * t * cy + t * t * y1];
        const a = (Math.atan2(2 * s * (cy - y0) + 2 * t * (y1 - cy), 2 * s * (cx - x0) + 2 * t * (x1 - cx)) * 180) / Math.PI + 90;
        c.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)}) scale(${i === n - 1 ? 2.2 : 0.9 + 0.5 * t})`);
        (c as SVGElement).style.display = to && i < n ? "" : "none";
      });
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [hex]);
  return (
    <svg ref={path} className="md-aim-arrow" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => <path key={i} d="M0-8L8 6 0 2-8 6z" style={{ display: "none" }} />)}
    </svg>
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
