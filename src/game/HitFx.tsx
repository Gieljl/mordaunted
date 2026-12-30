// The card that a hit takes comes from where it lay, the hand or a pile, to its unit, where the attack destroys it
// (lostCard.ts). It crosses the whole screen, so it is drawn over it, on the flat map and on the 3D table alike.
import * as React from "react";
import { createPortal } from "react-dom";
import { DICE_ROLL, type Lay, type Pt, type Scene, clamp, targetSide } from "./attackAnim";
import { LostCard, LostCardBack, useClock } from "./AttackFx";
import { FLY, arrives } from "./lostCard";

/** A place on the map as it lies in its box (CSS px), and how large one unit of the map is there. */
export interface Spot extends Pt {
  k: number;
}
/** A place on the screen: its middle, and how wide a card lies there. */
interface Place extends Pt {
  w: number;
}
/** How a card is made: 24 by 33. */
const [CARD_W, CARD_H] = [24, 33];

const seen = (r: DOMRect): Place => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.min(r.width, (r.height * CARD_W) / CARD_H) });

/** Where the card lies. The enemy's hand is over the edge of the screen, above its piles, as the player's own is below. */
function lies(root: Element, { mine, pile, id }: Lay, was: Place | null | undefined): Place {
  const all = root.getBoundingClientRect();
  if (pile === "hand" && !mine) {
    const piles = root.querySelector(".md-foe-discard")?.getBoundingClientRect();
    const w = (piles?.width || 34) * 1.7;
    return { x: piles ? piles.left + piles.width / 2 : all.left + all.width / 2, y: all.top - (w * CARD_H) / CARD_W, w };
  }
  const el = root.querySelector(pile === "hand" ? `.md-hand [data-id="${id}"]` : mine ? `[data-pile="${pile}"]` : `.md-foe-${pile} > i`);
  const r = el?.getBoundingClientRect();
  // It may be gone from there a moment before this drawing follows.
  return r?.width ? seen(r) : was ?? { x: all.left + all.width / 2, y: mine ? all.bottom + 60 : all.top - 60, w: 50 };
}

/** `where`: the place on the map where the card of event i arrives (`arrives`), in the box of the map (`box`). */
export function HitFx({ scene, box, where }: { scene: Scene; box: React.RefObject<HTMLElement | null>; where: (i: number) => Spot | null }) {
  const t = useClock(scene);
  const { events } = scene.fight;
  const [root, setRoot] = React.useState<Element | null>(null);
  const page = React.useRef<SVGSVGElement>(null);
  /** Where the cards lie: looked up on every frame until the attack lands, for then the hand and the piles let them go. */
  const from = React.useRef<(Place | null)[]>([]);
  React.useLayoutEffect(() => setRoot(box.current?.closest(".md-game") ?? null), [box]);
  React.useLayoutEffect(() => {
    if (!root || t >= DICE_ROLL) return;
    from.current = events.map((_, i) => (scene.lay?.[i] ? lies(root, scene.lay[i]!, from.current[i]) : null));
  }, [root, t, events, scene.lay]);
  if (!root) return null;

  const shows = t >= DICE_ROLL && t < DICE_ROLL + FLY;
  const [o, m] = shows ? [page.current?.getBoundingClientRect(), box.current?.getBoundingClientRect()] : [];
  /** From the map's box and from the screen to this drawing. */
  const spot = (i: number) => {
    const p = o && m && where(i);
    return p ? { x: p.x + m!.left - o!.left, y: p.y + m!.top - o!.top, k: p.k } : null;
  };
  const here = <P extends Pt>(p: P): P => ({ ...p, x: p.x - o!.left, y: p.y - o!.top });
  return createPortal(
    <svg ref={page} className="md-hit-fx" aria-hidden="true">
      {events.map((e, i) => {
        const [lay, at, to] = [scene.lay?.[i], from.current[i], spot(i)];
        if (!lay || !at || !to) return null;
        const p = clamp((t - DICE_ROLL) / FLY);
        const q = p * p * (3 - 2 * p);
        const a = here(at);
        const size = a.w / CARD_W + (to.k * arrives(e).size - a.w / CARD_W) * q;
        // From a closed pile, and from the enemy's hand, it turns over on its way.
        const face = lay.mine && lay.pile !== "deck" ? 1 : -Math.cos(p * Math.PI);
        const side = targetSide(e);
        return (
          <g key={i} className="md-hit-card" transform={`translate(${(a.x + (to.x - a.x) * q).toFixed(1)} ${(a.y + (to.y - a.y) * q).toFixed(1)}) scale(${(size * Math.max(0.03, Math.abs(face))).toFixed(3)} ${size.toFixed(3)})`}>
            {face < 0 ? <LostCardBack side={side} /> : <LostCard side={side} id={e.target} />}
          </g>
        );
      })}
    </svg>,
    root,
  );
}
