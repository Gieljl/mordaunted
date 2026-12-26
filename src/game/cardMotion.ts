// How the cards of the hand move: up when chosen, back, away when played, and in when drawn (the last in cardMotion.css).
import * as React from "react";
import "./cardMotion.css";

export type CardMotion = "rise" | "spire" | "flip" | "fold" | "edge" | "stack";
let motion: CardMotion = "rise";
const subs = new Set<() => void>();
export function setCardMotion(m: CardMotion) {
  motion = m;
  document.documentElement.dataset.cards = m;
  subs.forEach((f) => f());
}
export const useCardMotion = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => motion);
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const OUT = "cubic-bezier(.2, .8, .3, 1)";

interface Box { x: number; y: number; w: number; h: number }
const boxOf = (el: Element | null | undefined): Box | null => {
  const r = el?.getBoundingClientRect();
  return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
};
/** An element's own place, without the turn it has in the fan. */
const flat = (el: HTMLElement): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: el.offsetWidth, h: el.offsetHeight };
};
const turn = (el: HTMLElement) => {
  const f = Number(getComputedStyle(el).getPropertyValue("--fan")) || 0;
  return motion === "spire" ? f * 4 : 0;
};

let copies = 0;
/** What a card in the hand leaves behind, to fly on its own: a copy of its face. */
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
  c.style.cssText += `;width:${card.offsetWidth}px;height:${card.offsetHeight}px;transform:none`;
  return c;
}

export interface Flight { done: Promise<unknown>; stop: () => void }
/** Where a card is on its way, and how it goes on from there. */
interface Place extends Box { turn?: number; offset?: number; easing?: string }
let broken: Box | null = null;
/** Animations and loose copies that belong together, and go together when the next move begins. */
class Moves {
  private all: Animation[] = [];
  private loose: HTMLElement[] = [];
  run(el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) {
    const a = el.animate(frames, { fill: "both", ...o });
    this.all.push(a);
    return a;
  }
  /** Lays a copy over the page with its middle at x, y. */
  fly(host: Element, el: HTMLElement, at: Box) {
    el.style.left = `${at.x - at.w / 2}px`;
    el.style.top = `${at.y - at.h / 2}px`;
    host.appendChild(el);
    this.loose.push(el);
    return el;
  }
  flight(el: Element): Flight {
    const stop = () => {
      // Broken off half way: the next move starts from where the card is now, not from where it was going.
      broken = this.all.some((a) => a.playState === "running") ? boxOf(el) : null;
      this.all.forEach((a) => a.cancel());
      this.loose.forEach((e) => e.remove());
    };
    return { done: Promise.all(this.all.map((a) => a.finished)), stop };
  }
  /**
   * The card in the hand and the open card are one card: both go through the same places, the face of the hand card
   * on top, and only that face fades. The open card under it stays solid, so the desk never shows through.
   */
  morph(el: HTMLElement, copy: HTMLElement, copyAt: Box, places: Place[], faces: Keyframe[], o: KeyframeAnimationOptions) {
    const at = flat(el);
    const through = (own: Box) => places.map((b) => ({
      transform: `translate(${b.x - own.x}px, ${b.y - own.y}px) rotate(${b.turn ?? 0}deg) scale(${b.w / own.w}, ${b.h / own.h})`,
      ...(b.offset === undefined ? {} : { offset: b.offset }),
      ...(b.easing ? { easing: b.easing } : {}),
    }));
    this.run(el, through(at), o);
    this.run(copy, through(copyAt), o);
    this.run(copy, faces, o);
  }
}

const host = (el: Element) => el.closest(".md-bottom")!;
const inHand = (el: Element, id: number) => host(el).querySelector<HTMLElement>(`.md-hand [data-id="${id}"]`);
/** The face of the card that lies open, kept for when it is played and has left the hand. */
let face: HTMLElement | null = null;

const REST: Keyframe = { transform: "none", opacity: 1 };
const larger = (b: Box, k: number, dx = 0, dy = 0): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w * k, h: b.h * k });
/** Room round a clipped card for its shadow, which would otherwise jump in at the end. */
const WIDE = -48;
const clip = (bottom: number) => `inset(${WIDE}px ${WIDE}px ${bottom}px ${WIDE}px)`;

const left = (b: Box) => b.x - b.w / 2;
const top = (b: Box) => b.y - b.h / 2;
/**
 * Edge and stack: the card in the hand sticks out over the lower edge of the screen, and is pulled up out of it. Its left upper
 * corner goes from its place in the hand to that of the open card, while its right side opens; nothing is stretched.
 */
function pull(m: Moves, el: HTMLElement, copy: HTMLElement, small: Box, big: Box, up: boolean, o: KeyframeAnimationOptions) {
  const [dx, dy] = [left(small) - left(big), top(small) - top(big)];
  const order = <T,>(low: T, high: T) => (up ? [low, high] : [high, low]);
  const at = (x: number, y: number): Keyframe => ({ transform: `translate(${x}px, ${y}px)` });
  const side = (right: number): Keyframe => ({ clipPath: `inset(${WIDE}px ${right}px ${WIDE}px ${WIDE}px)` });
  m.run(el, order({ ...at(dx, dy), ...side(big.w - small.w) }, { ...at(0, 0), ...side(WIDE) }), o);
  m.run(copy, order(at(0, 0), at(-dx, -dy)), o);
  m.run(copy, up ? [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], o);
}

/** The chosen card comes up out of the hand and opens. */
export function openCard(el: HTMLElement, id: number): Flight {
  const m = new Moves();
  const card = inHand(el, id);
  const to = flat(el);
  if (!card) {
    m.run(el, [{ transform: "translateY(60%)", opacity: 0 }, REST], { duration: 220, easing: OUT });
    return m.flight(el);
  }
  const from = flat(card);
  const start = broken ?? from;
  const t = broken ? 0 : turn(card);
  face = copyOf(card);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (motion === "spire" || motion === "rise") {
    const copy = m.fly(host(el), face.cloneNode(true) as HTMLElement, from);
    if (motion === "spire") {
      // It springs up, straight and larger, and grows into the open card, a little past its size and back.
      m.morph(el, copy, from, [
        { ...start, turn: t, easing: "ease-out" },
        { ...(broken ?? larger(from, 1.35, dx * 0.12, -Math.min(46, from.h * 0.5))), offset: 0.28, easing: "cubic-bezier(.3, 0, .2, 1)" },
        { ...larger(to, 1.03, 0, -4), offset: 0.78, easing: "ease-in-out" },
        to,
      ], [{ opacity: 1 }, { opacity: 1, offset: 0.28 }, { opacity: 0, offset: 0.43 }, { opacity: 0 }], { duration: 400 });
    } else {
      m.morph(el, copy, from, [{ ...start, easing: OUT }, to], [{ opacity: 1 }, { opacity: 0, offset: 0.24 }, { opacity: 0 }], { duration: 280 });
    }
  } else if (motion === "edge" || motion === "stack") {
    pull(m, el, m.fly(host(el), face.cloneNode(true) as HTMLElement, from), from, to, true, { duration: 340, easing: OUT });
  } else if (motion === "flip") {
    // The card goes up and turns over; its other side is the open card.
    const k = Math.min(1.7, (to.h * 0.95) / from.h);
    const copy = m.fly(host(el), face.cloneNode(true) as HTMLElement, from);
    m.run(copy, [
      { transform: "translate(0, 0) perspective(900px) scale(1) rotateY(0deg)", opacity: 1, easing: "ease-in" },
      { transform: `translate(${dx}px, ${dy}px) perspective(900px) scale(${k}) rotateY(90deg)`, opacity: 1, offset: 0.999 },
      { transform: `translate(${dx}px, ${dy}px) perspective(900px) scale(${k}) rotateY(90deg)`, opacity: 0 },
    ], { duration: 210 });
    const narrow = (from.w * k) / to.w;
    m.run(el, [
      { transform: `perspective(900px) scale(${Math.max(narrow, 0.45)}, .95) rotateY(-90deg)`, opacity: 1 },
      { transform: "perspective(900px) scale(1) rotateY(0deg)", opacity: 1 },
    ], { duration: 260, delay: 210, easing: OUT });
  } else if (motion === "fold") {
    // First only its upper edge, with its name, comes up; then its actions fold open under it.
    const head = el.querySelector("header");
    const headH = head && head.offsetHeight ? head.offsetHeight + 14 : 60;
    const rest = Math.max(0, to.h - headH);
    m.run(el, [
      { transform: `translate(0, ${rest + headH + 24}px)`, clipPath: clip(rest), easing: OUT },
      { transform: `translate(0, ${rest}px)`, clipPath: clip(rest), offset: 0.4, easing: OUT },
      { transform: "translate(0, 0)", clipPath: clip(WIDE) },
    ], { duration: 460 });
    el.querySelectorAll(".md-opts > *, .md-bid-btn").forEach((tile, i) =>
      m.run(tile, [{ transform: "perspective(500px) rotateX(-95deg)", transformOrigin: "50% 0" }, { transform: "perspective(500px) rotateX(0deg)", transformOrigin: "50% 0" }], { duration: 240, delay: 170 + i * 40, easing: OUT }),
    );
  }
  return m.flight(el);
}

/** The open card goes back to its place in the hand. */
export function closeCard(el: HTMLElement, id: number): Flight {
  const card = inHand(el, id);
  const m = new Moves();
  if (!card) return leave(el, "pile");
  const to = flat(card);
  const from = flat(el);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  // The hand shows the card again only when it has landed there: when this flight is stopped.
  if (motion !== "fold") m.run(card, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: 1 });
  if (motion === "spire" || motion === "rise") {
    const copy = m.fly(host(el), copyOf(card), to);
    m.morph(el, copy, to, [{ ...(broken ?? from), easing: "cubic-bezier(.4, 0, .2, 1)" }, { ...to, turn: turn(card) }],
      [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], { duration: motion === "spire" ? 240 : 220 });
  } else if (motion === "edge" || motion === "stack") {
    pull(m, el, m.fly(host(el), copyOf(card), to), to, from, false, { duration: 240, easing: "cubic-bezier(.4, 0, .2, 1)" });
  } else if (motion === "flip") {
    const copy = m.fly(host(el), copyOf(card), to);
    m.run(el, [
      { transform: "perspective(900px) scale(1, 1) rotateY(0deg)", opacity: 1, easing: "ease-in" },
      { transform: "perspective(900px) scale(.45, .95) rotateY(-90deg)", opacity: 1, offset: 0.999 },
      { transform: "perspective(900px) scale(.45, .95) rotateY(-90deg)", opacity: 0 },
    ], { duration: 130 });
    m.run(copy, [
      { transform: `translate(${-dx}px, ${-dy}px) perspective(900px) scale(1.5) rotateY(90deg)`, opacity: 0 },
      { transform: `translate(${-dx}px, ${-dy}px) perspective(900px) scale(1.5) rotateY(89deg)`, opacity: 1, offset: 0.01, easing: "ease-out" },
      { transform: "translate(0, 0) perspective(900px) scale(1) rotateY(0deg)", opacity: 1 },
    ], { duration: 150, delay: 130 });
  } else {
    const headH = (el.querySelector("header")?.offsetHeight || 46) + 14;
    const rest = Math.max(0, from.h - headH);
    m.run(el, [
      { transform: "translate(0, 0)", clipPath: clip(WIDE), easing: "ease-in-out" },
      { transform: `translate(0, ${rest}px)`, clipPath: clip(rest), offset: 0.6, easing: "ease-in" },
      { transform: `translate(0, ${rest + headH + 24}px)`, clipPath: clip(rest) },
    ], { duration: 280 });
  }
  return m.flight(el);
}

/** A played card leaves: to the discard pile, or out of the deck for the reserve. */
export function leave(el: HTMLElement, to: "pile" | "reserve"): Flight {
  const m = new Moves();
  const from = flat(el);
  const pile = el.closest(".md-game")?.querySelector<HTMLElement>('[data-pile="discard"]');
  const end = boxOf(pile);
  if (motion === "rise" || !face || !end) {
    // Down off the screen, solid all the way.
    m.run(el, [{ transform: "translate(0, 0)" }, { transform: `translate(0, ${Math.max(from.h, innerHeight - from.y + from.h / 2 + 24)}px)` }], { duration: 220, easing: "ease-in" });
    return m.flight(el);
  }
  const w = parseFloat(face.style.width);
  const h = parseFloat(face.style.height);
  const at = { x: from.x, y: from.y, w, h };
  const copy = m.fly(host(el), face, at);
  // First it is a card of the hand again, larger, over the desk; the open card goes only when that lies solid over it.
  const lift = motion === "spire" ? -Math.min(110, at.y * 0.25) : -24;
  const size = motion === "spire" ? 1.5 : 1.2;
  const shrink = { duration: 200 };
  m.morph(el, copy, at, [{ ...(broken ?? from), easing: "cubic-bezier(.3, 0, .2, 1)" }, larger(at, size, 0, lift)],
    [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], shrink);
  m.run(el, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0, offset: 0.61 }, { opacity: 0 }], shrink);
  if (to === "reserve") {
    m.run(copy, [
      { transform: `translate(0, ${lift}px) scale(${size})`, opacity: 1 },
      { transform: `translate(0, ${lift - 96}px) scale(${size * 0.7})`, opacity: 0 },
    ], { duration: 280, delay: 230, easing: "ease-in", fill: "forwards" });
    return m.flight(el);
  }
  const [dx, dy] = [end.x - at.x, end.y - at.y];
  if (motion === "spire") {
    // It hangs over the desk for a moment, then swoops to the pile in a bow, with a tail of its side's colour.
    const bow = (t: number, k = 1) => {
      const s = 1 - t;
      const [cx, cy] = [dx * 0.25 + 60, lift - 110];
      const x = 2 * s * t * cx + t * t * dx;
      const y = s * s * lift + 2 * s * t * cy + t * t * dy;
      return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-200 * t * t).toFixed(1)}deg) scale(${((1.5 - 1.2 * t) * k).toFixed(3)})`;
    };
    const steps = Array.from({ length: 13 }, (_, i) => i / 12);
    const swoop = { duration: 400, delay: 230, easing: "cubic-bezier(.5, 0, .8, .6)" };
    const fly = m.run(copy, steps.map((t) => ({ transform: bow(t), opacity: t === 1 ? 0 : 1 })), { ...swoop, fill: "forwards" });
    for (let i = 1; i <= 9; i++) {
      const dot = document.createElement("i");
      dot.className = "md-tail";
      dot.style.setProperty("--side", face.style.getPropertyValue("--side"));
      m.fly(host(el), dot, { ...at, w: 34, h: 34 });
      m.run(dot, steps.map((t) => ({ transform: bow(t, 1.1 - i * 0.09), opacity: t === 0 || t === 1 ? 0 : 0.5 - i * 0.045 })), { ...swoop, delay: swoop.delay + i * 16 });
    }
    fly.onfinish = () => hit(pile!);
  } else {
    const k = Math.min(end.w / w, end.h / h);
    const on = (t: number, turned: number, rest: Keyframe = {}): Keyframe => ({
      transform: `translate(${dx * t}px, ${lift + (dy - lift) * t}px) perspective(900px) rotateY(${turned}deg) scale(${size + (k - size) * t})`,
      opacity: 1,
      ...rest,
    });
    // Flip: it turns over on its way, and is swapped for its own front while it stands on its edge.
    const a = m.run(copy, motion === "flip"
      ? [on(0, 0), on(0.5, 90, { offset: 0.5 }), on(0.5, -90, { offset: 0.5 }), on(0.92, -14, { offset: 0.92 }), on(1, 0, { opacity: 0 })]
      : [on(0, 0), on(0.92, 0, { offset: 0.92 }), on(1, 0, { opacity: 0 })],
      { duration: 300, delay: 200, easing: "ease-in-out", fill: "forwards" });
    a.onfinish = () => hit(pile!);
  }
  return m.flight(el);
}
/** The pile gives a little under the card that lands on it. */
const hit = (pile: HTMLElement) => pile.animate([{ transform: "none" }, { transform: "scale(1.18)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });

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
      // On translate and scale, so that the place in the fan (transform) moves along on its own.
      if (glide && old && at.w && typeof c.animate === "function" && (old.x !== at.x || old.w !== at.w))
        c.animate([{ translate: `${old.x - at.x}px 0`, scale: `${old.w / at.w} 1` }, { translate: "0px 0", scale: "1 1" }], { duration: 280, easing: OUT });
    }
    places.current = now;
  });
}

/** Spire: a card is pulled up out of the hand with the finger or the mouse, and opens when let go high enough. */
export function useCardDrag(hand: React.RefObject<HTMLElement | null>, on: boolean) {
  React.useEffect(() => {
    const box = hand.current;
    if (!box || !on) return;
    let card: HTMLElement | null = null;
    let from = { x: 0, y: 0 };
    let pulled = false;
    let swallow = 0;
    const down = (e: PointerEvent) => {
      const c = (e.target as Element).closest<HTMLElement>(".md-card[aria-pressed]");
      if (!c || e.button || c.classList.contains("md-card-dim") || c.closest(".md-hand-off")) return;
      card = c;
      from = { x: e.clientX, y: e.clientY };
      pulled = false;
    };
    const move = (e: PointerEvent) => {
      if (!card) return;
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      if (!pulled && Math.hypot(dx, dy) < 8) return;
      pulled = true;
      card.classList.add("md-card-pulled");
      card.style.transform = `translate(${dx}px, ${Math.min(dy, 12) - 14}px) rotate(${Math.max(-14, Math.min(14, dx * 0.12))}deg) scale(1.2)`;
    };
    const letGo = (e: PointerEvent) => {
      const c = card;
      card = null;
      if (!c || !pulled) return;
      swallow = performance.now();
      c.classList.remove("md-card-pulled");
      // Its place under the finger is where it opens from.
      if (e.type === "pointerup" && from.y - e.clientY > 55) c.click();
      requestAnimationFrame(() => (c.style.transform = ""));
    };
    // The click the browser makes of the same press.
    const click = (e: MouseEvent) => {
      if (e.isTrusted && performance.now() - swallow < 80) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("click", click, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
    return () => {
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("pointercancel", letGo);
    };
  }, [hand, on]);
}
