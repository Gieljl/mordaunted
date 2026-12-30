// A hit, from the die to the card: a red streak goes from the first die that hits to the unit, and the card it takes comes
// from where it lay, the hand or a pile, to that unit, where the attack destroys it (lostCard.ts). Both cross the whole
// screen, so they are drawn over it, on the flat map and on the 3D table alike.
import * as React from "react";
import { createPortal } from "react-dom";
import { DICE_ROLL, type Lay, type Pt, STREAK, type Scene, clamp, decider, targetSide } from "./attackAnim";
import { LostCard, LostCardBack, useClock } from "./AttackFx";
import { dieId } from "./DiceRoll";
import { isHit } from "./engine/engine";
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

/** The die on the screen: it can lie there twice, over the map and small in the log. */
function dieAt(root: Element, id: string): Pt | null {
  const all = [...root.querySelectorAll(`[data-die="${id}"]`)].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
  return all.length ? seen(all.reduce((a, b) => (b.width > a.width ? b : a))) : null;
}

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

/** `where`: a place on the map of event i, in the box of the map (`box`): the unit, or its card as it arrives (`arrives`). */
export function HitFx({ scene, box, where }: { scene: Scene; box: React.RefObject<HTMLElement | null>; where: (i: number, of: "unit" | "card") => Spot | null }) {
  const t = useClock(scene);
  const { events } = scene.fight;
  const [root, setRoot] = React.useState<Element | null>(null);
  const page = React.useRef<SVGSVGElement>(null);
  /** Where the dice and the cards lie: looked up on every frame until the attack lands, for then the hand and the piles let the cards go. */
  const from = React.useRef<{ dice: (Pt | null)[]; cards: (Place | null)[] }>({ dice: [], cards: [] });
  React.useLayoutEffect(() => setRoot(box.current?.closest(".md-game") ?? null), [box]);
  React.useLayoutEffect(() => {
    if (!root || t >= DICE_ROLL) return;
    from.current = {
      dice: events.map((e) => (e.rolls.some((r) => isHit(r, e.need)) ? dieAt(root, dieId(e, decider(e))) : null)),
      cards: events.map((_, i) => (scene.lay?.[i] ? lies(root, scene.lay[i]!, from.current.cards[i]) : null)),
    };
  }, [root, t, events, scene.lay]);
  if (!root) return null;

  const shows = t >= DICE_ROLL - STREAK && t < DICE_ROLL + FLY;
  const [o, m] = shows ? [page.current?.getBoundingClientRect(), box.current?.getBoundingClientRect()] : [];
  /** From the map's box and from the screen to this drawing. */
  const spot = (i: number, of: "unit" | "card") => {
    const p = o && m && where(i, of);
    return p ? { x: p.x + m!.left - o!.left, y: p.y + m!.top - o!.top, k: p.k } : null;
  };
  const here = <P extends Pt>(p: P): P => ({ ...p, x: p.x - o!.left, y: p.y - o!.top });
  return createPortal(
    <svg ref={page} className="md-hit-fx" aria-hidden="true">
      {events.map((e, i) => {
        const [die, unit] = [from.current.dice[i], spot(i, "unit")];
        return die && unit && <Streak key={i} from={here(die)} to={unit} t={t - DICE_ROLL} />;
      })}
      {events.map((e, i) => {
        const [lay, at, to] = [scene.lay?.[i], from.current.cards[i], spot(i, "card")];
        if (!lay || !at || !to || t < DICE_ROLL) return null;
        const p = clamp((t - DICE_ROLL) / FLY);
        const q = p * p * (3 - 2 * p);
        const a = here(at);
        const size = a.w / CARD_W + (to.k * arrives(e).size - a.w / CARD_W) * q;
        // From a closed pile, and from the enemy's hand, it turns over on its way.
        const face = lay.mine && lay.pile !== "deck" ? 1 : -Math.cos(p * Math.PI);
        const side = targetSide(e);
        return (
          <g key={`card${i}`} className="md-hit-card" transform={`translate(${(a.x + (to.x - a.x) * q).toFixed(1)} ${(a.y + (to.y - a.y) * q).toFixed(1)}) scale(${(size * Math.max(0.03, Math.abs(face))).toFixed(3)} ${size.toFixed(3)})`}>
            {face < 0 ? <LostCardBack side={side} /> : <LostCard side={side} id={e.target} />}
          </g>
        );
      })}
    </svg>,
    root,
  );
}

/** The streak: its head runs ahead and its tail follows. It arrives as the attack lands (t = 0), and is gone in a moment. */
function Streak({ from, to, t }: { from: Pt; to: Pt; t: number }) {
  const p = clamp(1 + t / STREAK);
  const left = 1 - clamp(t / 0.12);
  if (p <= 0 || left <= 0) return null;
  const at = (q: number) => `${(from.x + (to.x - from.x) * q).toFixed(1)} ${(from.y + (to.y - from.y) * q).toFixed(1)}`;
  const d = `M${at(clamp(p * 1.5 - 0.5) ** 1.4)}L${at(p ** 1.4)}`;
  return (
    <g className="md-streak" opacity={left}>
      <path d={d} />
      <path d={d} />
    </g>
  );
}
