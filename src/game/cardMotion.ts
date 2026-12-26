// How the cards of the hand move: pulled up out of the screen's edge when chosen, back, and away when played.
import * as React from "react";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const OUT = "cubic-bezier(.2, .8, .3, 1)";
const EVEN = "cubic-bezier(.4, 0, .2, 1)";
/** Room round a clipped card for its shadow, which would otherwise jump in at the end. */
const WIDE = -48;

/** A place on the screen, by its middle. */
interface Box { x: number; y: number; w: number; h: number }
const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};
const left = (b: Box) => b.x - b.w / 2;
const top = (b: Box) => b.y - b.h / 2;

let copies = 0;
/** A copy of a card's face in the hand, to fly on its own. */
function copyOf(card: HTMLElement): HTMLElement {
  const c = card.cloneNode(true) as HTMLElement;
  c.classList.remove("md-card-sel", "md-card-dealt", "md-card-dim");
  c.classList.add("md-flying");
  // Its emblem is cut out by masks with an id: a copy needs its own, or it takes those of the hidden card.
  const own = `f${++copies}-`;
  c.querySelectorAll("svg").forEach((svg) => (svg.innerHTML = svg.innerHTML.replace(/\bid="/g, `id="${own}`).replace(/url\((&quot;|"|')?#/g, (q) => q + own)));
  c.removeAttribute("data-card");
  c.removeAttribute("data-id");
  c.setAttribute("aria-hidden", "true");
  c.tabIndex = -1;
  c.style.width = `${card.offsetWidth}px`;
  c.style.height = `${card.offsetHeight}px`;
  return c;
}

export interface Flight { done: Promise<unknown>; stop: () => void }
/** Animations and copies that belong together, and go together when the next move begins. */
class Moves {
  private all: Animation[] = [];
  private loose: HTMLElement[] = [];
  run(el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) {
    const a = el.animate(frames, { fill: "both", ...o });
    this.all.push(a);
    return a;
  }
  /** Lays a copy over the page. */
  fly(over: Element, el: HTMLElement, at: Box) {
    el.style.left = `${left(at)}px`;
    el.style.top = `${top(at)}px`;
    over.appendChild(el);
    this.loose.push(el);
    return el;
  }
  flight(): Flight {
    const stop = () => {
      this.all.forEach((a) => a.cancel());
      this.loose.forEach((e) => e.remove());
    };
    return { done: Promise.all(this.all.map((a) => a.finished)), stop };
  }
}

const desk = (el: Element) => el.closest(".md-bottom")!;
const inHand = (el: Element, id: number) => desk(el).querySelector<HTMLElement>(`.md-hand [data-id="${id}"]`);
/** The face of the card that lies open, kept for when it is played and has left the hand. */
let face: HTMLElement | null = null;

/**
 * Between the hand and the open card. The left upper corner goes from its place in the hand to that of the open card,
 * while the right side opens: nothing is stretched, and the card stays solid, so the desk never shows through.
 */
function pull(m: Moves, el: HTMLElement, copy: HTMLElement, small: Box, big: Box, up: boolean, o: KeyframeAnimationOptions) {
  const [dx, dy] = [left(small) - left(big), top(small) - top(big)];
  const order = <T,>(low: T, high: T) => (up ? [low, high] : [high, low]);
  const at = (x: number, y: number): Keyframe => ({ transform: `translate(${x}px, ${y}px)` });
  const side = (right: number): Keyframe => ({ clipPath: `inset(${WIDE}px ${right}px ${WIDE}px ${WIDE}px round 10px)` });
  m.run(el, order({ ...at(dx, dy), ...side(big.w - small.w) }, { ...at(0, 0), ...side(WIDE) }), o);
  m.run(copy, order(at(0, 0), at(-dx, -dy)), o);
  m.run(copy, up ? [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], o);
}

/** The chosen card comes up out of the hand and opens. */
export function openCard(el: HTMLElement, id: number): Flight {
  const m = new Moves();
  const card = inHand(el, id);
  const big = boxOf(el);
  if (!card) {
    m.run(el, [{ transform: `translateY(${big.h}px)` }, { transform: "translateY(0)" }], { duration: 260, easing: OUT });
    return m.flight();
  }
  const small = boxOf(card);
  face = copyOf(card);
  pull(m, el, m.fly(desk(el), face.cloneNode(true) as HTMLElement, small), small, big, true, { duration: 340, easing: OUT });
  return m.flight();
}

/** The open card goes back to its place in the hand. */
export function closeCard(el: HTMLElement, id: number): Flight {
  const card = inHand(el, id);
  if (!card) return leave(el, "pile");
  const m = new Moves();
  const small = boxOf(card);
  // The hand shows the card again only when it has landed there: when this flight is stopped.
  m.run(card, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: 1 });
  pull(m, el, m.fly(desk(el), copyOf(card), small), small, boxOf(el), false, { duration: 240, easing: EVEN });
  return m.flight();
}

/** A played card leaves: to the discard pile, or out of the deck for the reserve. */
export function leave(el: HTMLElement, to: "pile" | "reserve"): Flight {
  const m = new Moves();
  const from = boxOf(el);
  const pile = el.closest(".md-game")?.querySelector<HTMLElement>('[data-pile="discard"]');
  if (!face || (to === "pile" && !pile)) {
    // Down off the screen.
    m.run(el, [{ transform: "translateY(0)" }, { transform: `translateY(${Math.max(from.h, innerHeight - top(from) + 24)}px)` }], { duration: 220, easing: "ease-in" });
    return m.flight();
  }
  const at = { x: from.x, y: from.y, w: parseFloat(face.style.width), h: parseFloat(face.style.height) };
  const copy = m.fly(desk(el), face, at);
  // First it is a card of the hand again, a little larger; the open card goes only when that lies solid over it.
  const [LIFT, SIZE] = [-24, 1.2];
  const shrink = { duration: 200, easing: EVEN };
  const through = (own: Box): Keyframe[] => [
    { transform: `translate(0, 0) scale(${from.w / own.w}, ${from.h / own.h})` },
    { transform: `translate(0, ${LIFT}px) scale(${(at.w * SIZE) / own.w}, ${(at.h * SIZE) / own.h})` },
  ];
  m.run(el, through(from), shrink);
  m.run(copy, through(at), shrink);
  m.run(copy, [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: 200 });
  m.run(el, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0, offset: 0.61 }, { opacity: 0 }], { duration: 200 });
  if (to === "reserve") {
    m.run(copy, [
      { transform: `translate(0, ${LIFT}px) scale(${SIZE})`, opacity: 1 },
      { transform: `translate(0, ${LIFT - 96}px) scale(${SIZE * 0.7})`, opacity: 0 },
    ], { duration: 280, delay: 230, easing: "ease-in", fill: "forwards" });
    return m.flight();
  }
  const end = boxOf(pile!);
  const k = Math.min(end.w / at.w, end.h / at.h);
  const on = (t: number, rest: Keyframe): Keyframe => ({
    transform: `translate(${(end.x - at.x) * t}px, ${LIFT + (end.y - at.y - LIFT) * t}px) scale(${SIZE + (k - SIZE) * t})`,
    opacity: 1,
    ...rest,
  });
  const landing = m.run(copy, [on(0, {}), on(0.92, { offset: 0.92 }), on(1, { opacity: 0 })], { duration: 300, delay: 200, easing: "ease-in-out", fill: "forwards" });
  // The pile gives a little under the card that lands on it.
  landing.onfinish = () => pile!.animate([{ transform: "none" }, { transform: "scale(1.18)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });
  return m.flight();
}

/** When a card leaves the hand or comes in, the others glide to their new places instead of jumping there. */
export function useHandGlide(hand: React.RefObject<HTMLElement | null>) {
  const places = React.useRef(new Map<string, { x: number; w: number }>());
  const were = React.useRef("");
  React.useLayoutEffect(() => {
    const now = new Map<string, { x: number; w: number }>();
    const cards = [...(hand.current?.querySelectorAll<HTMLElement>(".md-card[data-id]") ?? [])];
    const ids = cards.map((c) => c.dataset.id).join();
    const glide = were.current !== ids && !still();
    were.current = ids;
    for (const c of cards) {
      const at = { x: c.offsetLeft + c.offsetWidth / 2, w: c.offsetWidth };
      const old = places.current.get(c.dataset.id!);
      now.set(c.dataset.id!, at);
      // On translate and scale, apart from the transform with which the hand sinks and rises.
      if (glide && old && at.w && typeof c.animate === "function" && (old.x !== at.x || old.w !== at.w))
        c.animate([{ translate: `${old.x - at.x}px 0`, scale: `${old.w / at.w} 1` }, { translate: "0px 0", scale: "1 1" }], { duration: 280, easing: OUT });
    }
    places.current = now;
  });
}
