/** @jsxImportSource ./words */
// The cards on their way out of the draw pile (deal.ts): your own to the hand, and the discard pile that slides onto the draw pile.
import * as React from "react";
import { CardBack, SmallCard } from "./CardPicture";
import { dealCard } from "./cardMotion";
import { type Dealing, FLIGHT } from "./deal";
import type { CardType, Side } from "./engine/data";

function DealtCard({ id, side, back }: { id: number; side: Side; back: boolean }) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const flight = dealCard(box.current!, id, { back, duration: FLIGHT * 1000 });
    flight.done.catch(() => {});
    return flight.stop;
  }, []);
  return (
    <div ref={box} className="md-dealing" aria-hidden="true">
      <span data-back=""><CardBack side={side} /></span>
    </div>
  );
}

/** Your new cards on their way, over the map. */
export const DealtCards = ({ deal, side }: { deal: Dealing; side: Side }) => (
  <>
    {deal.flying.map((id) => (
      <DealtCard key={id} id={id} side={side} back={deal.back} />
    ))}
  </>
);

/** The discard pile slides onto the draw pile beside it, and turns over: yours lies open, with `top` on it, the enemy's closed. */
export const Mixes = ({ side, top }: { side: Side; top?: CardType }) => (
  <span className="md-mixes" data-side={side} aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <span key={i}><CardBack side={side} /></span>
    ))}
    {top && <span className="md-mixes-top"><SmallCard type={top} side={side} /></span>}
  </span>
);
