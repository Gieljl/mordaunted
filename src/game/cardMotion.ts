// How the cards of the hand move: pulled up out of the screen's edge when chosen, by a tap or a swipe, back, and away when played.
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
/** The card under the finger, out of the hand: it opens from there. */
let held: HTMLElement | null = null;
const drop = () => {
  held?.remove();
  held = null;
};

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

/** Where each card of the hand lay when the screen was last drawn: its middle and its width, in the layout. */
let places = new Map<string, { x: number; w: number }>();
const placeOf = (card: HTMLElement) => ({ x: card.offsetLeft + card.offsetWidth / 2, w: card.offsetWidth });

/** The chosen card comes up out of the hand and opens. */
export function openCard(el: HTMLElement, id: number): Flight {
  const m = new Moves();
  const card = inHand(el, id);
  const big = boxOf(el);
  if (!card) {
    m.run(el, [{ transform: `translateY(${big.h}px)` }, { transform: "translateY(0)" }], { duration: 260, easing: OUT });
    return m.flight();
  }
  const small = boxOf(held ?? card);
  // The hand has made room for it already: it comes from where it was.
  if (!held) small.x += (places.get(String(id)) ?? placeOf(card)).x - placeOf(card).x;
  drop();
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
  // The hand shows the card again only when it has landed there: when this flight is stopped. Not hidden but see-through:
  // the keyboard goes back to it at once.
  m.run(card, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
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
  const [LIFT, SIZE] = [-Math.min(110, at.y * 0.25), 1.5];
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
  // It hangs over the desk for a moment, then swoops to the pile in a bow, with a tail in the colour of its side.
  const end = boxOf(pile!);
  const k = Math.min(end.w / at.w, end.h / at.h);
  const [dx, dy] = [end.x - at.x, end.y - at.y];
  const bow = (t: number, size = 1) => {
    const x = 2 * (1 - t) * t * (dx * 0.25 + 60) + t * t * dx;
    const y = (1 - t) ** 2 * LIFT + 2 * (1 - t) * t * (LIFT - 110) + t * t * dy;
    // Once round, so that it lands upright, as the card on the pile lies.
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-360 * t * t).toFixed(1)}deg) scale(${((SIZE + (k - SIZE) * t) * size).toFixed(3)})`;
  };
  const steps = Array.from({ length: 13 }, (_, n) => n / 12);
  const swoop: KeyframeAnimationOptions = { duration: 400, easing: "cubic-bezier(.5, 0, .8, .6)", fill: "forwards" };
  const landing = m.run(copy, steps.map((t) => ({ transform: bow(t), opacity: t === 1 ? 0 : 1 })), { ...swoop, delay: 230 });
  for (let n = 1; n <= 7; n++) {
    const dot = document.createElement("i");
    dot.className = "md-tail";
    dot.style.setProperty("--side", face.style.getPropertyValue("--side"));
    m.fly(desk(el), dot, { ...at, w: 34, h: 34 });
    m.run(dot, steps.map((t) => ({ transform: bow(t, 1.15 - n * 0.09), opacity: t === 0 || t === 1 ? 0 : 0.6 - n * 0.06 })), { ...swoop, fill: "both", delay: 230 + n * 28 });
  }
  // The pile gives a little under the card that lands on it.
  landing.onfinish = () => pile!.animate([{ transform: "none" }, { transform: "scale(1.18)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });
  return m.flight();
}

/** A card is also swiped up out of the hand: it follows the finger, and opens when let go high enough. Sideways the hand scrolls. */
export function useCardSwipe(hand: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    let card: HTMLElement | null = null;
    let from = { x: 0, y: 0 };
    let pulled = 0;
    const down = (e: PointerEvent) => {
      const c = (e.target as Element).closest<HTMLElement>(".md-card[aria-pressed]");
      if (!c || !hand.current?.contains(c) || e.button || !e.isPrimary || c.matches(".md-card-dim, .md-hand-off *")) return;
      card = c;
      from = { x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!card) return;
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      if (!held) {
        if (dy > -8 || Math.abs(dx) > -dy) return;
        const at = boxOf(card);
        held = copyOf(card);
        held.classList.add("md-card-held");
        held.style.left = `${left(at)}px`;
        held.style.top = `${top(at)}px`;
        desk(card).appendChild(held);
        card.style.visibility = "hidden";
      }
      held.style.transform = `translate(${dx}px, ${Math.min(dy, 0)}px)`;
    };
    const up = (e: PointerEvent) => {
      const [c, copy] = [card, held];
      card = null;
      if (!c || !copy) return;
      pulled = performance.now();
      if (e.type === "pointerup" && from.y - e.clientY > 40) c.click();
      requestAnimationFrame(() => {
        const show = () => (c.style.visibility = "");
        if (held !== copy || still() || !copy.animate) {
          if (held === copy) drop();
          return show();
        }
        // Not high enough, or the card can't be chosen now: back into the hand.
        held = null;
        const back = copy.animate([{ transform: copy.style.transform }, { transform: "translate(0, 0)" }], { duration: 200, easing: OUT, fill: "forwards" });
        back.onfinish = () => (show(), copy.remove());
      });
    };
    // The click that the browser makes of the same press.
    const click = (e: MouseEvent) => {
      if (!e.isTrusted || performance.now() - pulled > 80) return;
      e.stopPropagation();
      e.preventDefault();
    };
    // On the window: the hand itself comes and goes with the battle.
    window.addEventListener("pointerdown", down);
    window.addEventListener("click", click, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      drop();
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [hand]);
}

/** When a card leaves the hand, comes in, opens or closes, the others glide to their new places instead of jumping there. */
export function useHandGlide(hand: React.RefObject<HTMLElement | null>) {
  const were = React.useRef({ ids: "", open: undefined as string | undefined });
  React.useLayoutEffect(() => {
    const now: typeof places = new Map();
    const cards = [...(hand.current?.querySelectorAll<HTMLElement>(".md-card[data-id]") ?? [])];
    const { ids, open } = were.current;
    were.current = { ids: cards.map((c) => c.dataset.id).join(), open: cards.find((c) => c.matches(".md-card-sel"))?.dataset.id };
    const glide = (were.current.ids !== ids || were.current.open !== open) && !still();
    for (const c of cards) {
      const at = placeOf(c);
      const old = places.get(c.dataset.id!);
      now.set(c.dataset.id!, at);
      // The card that opens or closes has a flight of its own.
      if (ids === were.current.ids && [open, were.current.open].includes(c.dataset.id)) continue;
      // On translate and scale, apart from the transform with which the hand sinks and rises.
      if (glide && old && at.w && typeof c.animate === "function" && (old.x !== at.x || old.w !== at.w))
        c.animate([{ translate: `${old.x - at.x}px 0`, scale: `${old.w / at.w} 1` }, { translate: "0px 0", scale: "1 1" }], { duration: 280, easing: OUT });
    }
    places = now;
  });
}
