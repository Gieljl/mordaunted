// How the cards of the hand move: out of the draw pile into it, pulled up out of the screen's edge when chosen, by a tap or a swipe, back, beside the hand when played, and from there to the discard pile.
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
  c.classList.remove("md-card-sel", "md-card-dim");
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
  // The hand shows the card again only when it has landed there: when this flight is stopped.
  m.run(card, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: 1 });
  pull(m, el, m.fly(desk(el), copyOf(card), small), small, boxOf(el), false, { duration: 240, easing: EVEN });
  return m.flight();
}

/**
 * A new card comes to its place in the hand (`el` has its back, `[data-back]`): out of the draw pile, and it turns over on
 * its way. With `back` it is the card of an order that is undone, which lay open beside the hand. From under the edge of the
 * screen where the pile is not in sight, for a sheet lies over it.
 */
export function dealCard(el: HTMLElement, id: number, { back, duration }: { back: boolean; duration: number }): Flight {
  const m = new Moves();
  const card = inHand(el, id);
  if (!card) {
    el.hidden = true;
    return m.flight();
  }
  const front = copyOf(card);
  Object.assign(front.style, { position: "static", visibility: "visible" });
  m.fly(el, front, boxOf(card));
  el.style.width = front.style.width;
  el.style.height = front.style.height;
  const [own, to] = [boxOf(el), boxOf(card)];
  const pile = el.closest(".md-game")!.querySelector('[data-pile="deck"] > i');
  const seen = !back && !!pile && getComputedStyle(pile).visibility !== "hidden";
  let from: Box = { ...to, y: innerHeight + to.h / 2 };
  if (seen) from = boxOf(pile!);
  else if (back) {
    const area = boxOf(card.closest(".md-hand-area")!);
    const lay = desk(el).querySelector(".md-played .md-small");
    from = lay ? boxOf(lay) : { x: left(area) + area.w - 32, y: area.y, w: to.w * 0.6, h: to.h * 0.6 };
  }
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const [kx, ky] = [from.w / own.w, from.h / own.h];
  const turns = (t: number) => (seen ? Math.max(0.04, Math.abs(Math.cos(Math.PI * t))) : 1);
  // From the pile down first and then across, so that it stays clear of the bars; the more so where the desk lies beside the map, on a phone on its side.
  const beside = seen && left(from) >= left(boxOf(desk(el))) + boxOf(desk(el)).w;
  const bend = beside ? dy + to.h * 0.6 : dy * 0.6;
  const at = (t: number) => {
    const across = from.x - own.x + (beside ? t ** 3 : seen ? 0.24 * (1 - t) * t + t * t : t) * dx;
    const down = from.y - own.y + (seen ? 2 * (1 - t) * t * bend + t * t * dy : t * dy);
    return `translate(${across.toFixed(1)}px, ${down.toFixed(1)}px) rotate(${(seen ? -8 * Math.sin(Math.PI * t) : 0).toFixed(1)}deg) scale(${((kx + (1 - kx) * t) * turns(t)).toFixed(3)}, ${(ky + (1 - ky) * t).toFixed(3)})`;
  };
  const o = { duration, easing: seen ? "cubic-bezier(.35, 0, .3, 1)" : OUT };
  m.run(el, Array.from({ length: 25 }, (_, n) => ({ transform: at(n / 24) })), o);
  // Halfway it stands on its side, and shows its face from then on.
  const until = seen ? 0.5 : 0;
  [el.querySelector("[data-back]")!, front].forEach((face, i) => m.run(face, [{ opacity: 1 - i }, { opacity: 1 - i, offset: until }, { opacity: i, offset: until }, { opacity: i }], o));
  return m.flight();
}

/** How long the open card takes to slide away, and the card itself to come up from behind it and drop beside the hand. */
const [AWAY, RISE, DROP] = [220, 240, 340];
/** How long a card flies to the pile: across a computer's screen longer than over a phone's, so that it looks as fast. */
const [SWOOP, FAR] = [440, 620];
const swoops = (way: number) => Math.round(Math.max(SWOOP, Math.min(FAR, SWOOP * Math.sqrt(way / 650))));
/** How long the cards of a turn lie beside the hand once the last one is there, and then how long they take to slide together. */
export const REST = 320;
const GATHER = 150;
/** How long after each other cards from the reserve go. */
const NEXT = 80;
/** From the last order of a turn until its cards lie on the discard pile (s), at the most: a new hand waits for it. */
export const CLEARED = (RISE + DROP + REST + GATHER + FAR) / 1000;
/** How far askew the last cards on the discard pile lie, from the top one down (piles.css): so they lie on each other on their way there too. */
const STACKED = [0, 7, -6];
/** The height of a card of size `own` that comes up from behind something with its edge at `edge`: hidden, and where it hangs, mostly clear of the desk. */
function rise(edge: number, own: { h: number }, desk: Box): [number, number] {
  const hidden = edge + own.h / 2 + 6;
  // On a phone on its side the desk is a column with room for the card.
  if (desk.h > own.h * 1.3) return [hidden, Math.max(top(desk) + own.h / 2 + 12, hidden - 76)];
  return [hidden, Math.max(own.h / 2 + 8, Math.min(hidden - 76, top(desk) - own.h / 2 + 24))];
}

/** The open card has done its work and slides away under the edge. The card itself lands beside the hand (ToPile.tsx), or goes up here to the reserve. */
export function leave(el: HTMLElement, to: "pile" | "reserve"): Flight {
  const m = new Moves();
  const from = boxOf(el);
  m.run(el, [{ transform: "translateY(0)" }, { transform: `translateY(${Math.max(from.h, innerHeight - top(from) + 24)}px)` }], { duration: AWAY, easing: "ease-in" });
  if (to === "pile" || !face) return m.flight();
  const own = { w: parseFloat(face.style.width) * 1.5, h: parseFloat(face.style.height) * 1.5 };
  const [up, hang] = rise(top(from), own, boxOf(desk(el)));
  face.style.zIndex = "auto";
  const copy = m.fly(desk(el), face, { x: from.x, y: 0, w: own.w / 1.5, h: own.h / 1.5 });
  el.before(copy);
  m.run(copy, [{ transform: `translateY(${up}px) scale(1.5)` }, { transform: `translateY(${hang}px) scale(1.5)` }], { duration: RISE, easing: OUT });
  m.run(copy, [
    { transform: `translateY(${hang}px) scale(1.5)`, opacity: 1 },
    { transform: `translateY(${hang - 96}px) scale(1.05)`, opacity: 0 },
  ], { duration: 280, delay: RISE + 30, easing: "ease-in", fill: "forwards" });
  return m.flight();
}


/** Where a card on its way comes from: the open card, beside the hand, your bid in the hand, the reserve on an order, or nowhere on the screen. */
export type From = "order" | "table" | "bid" | "reserve" | "above";

/**
 * A card on its way to its place beside the hand, or to the discard pile. It lands as it lies there, so that nothing jumps:
 * `el` holds the small card, as large as it gets. The `turn`th of `of` from the same place goes a little later, but the cards
 * of a turn go together, as one stack; `after`: the card of the order goes first.
 */
export function throwCard(el: HTMLElement, { from, to, turn, of, after }: { from: From; to: "table" | "pile"; turn: number; of: number; after: boolean }): Flight {
  const m = new Moves();
  const game = el.closest(".md-game")!;
  /** Its place beside the hand: where it goes, or comes from. */
  const slot = game.querySelector<HTMLElement>(`.md-played [data-id="${el.dataset.id}"] .md-small`);
  const pile = to === "table" ? slot : game.querySelector<HTMLElement>('[data-pile="discard"]');
  if (!pile) return m.flight();
  const own = boxOf(el);
  /** The middle of a card that lies a little askew, and its size as if it lay straight. */
  const lying = (card: HTMLElement): Box => ({ ...boxOf(card), w: card.offsetWidth, h: card.offsetHeight });
  const end = to === "table" ? lying(pile) : boxOf(pile);
  const k = Math.min(end.w / own.w, end.h / own.h);
  /** Beside the hand and on the map lie whole cards, and it stays; a smaller pile only shows that there is one more. */
  const stays = to === "table" || pile.matches(".md-cardpile-whole") ? 1 : 0;
  const askew = slot ? parseFloat(slot.parentElement!.dataset.askew ?? "0") : 0;
  const at = (x: number, y: number, size: number, turned = 0) => `translate(${(x - own.x).toFixed(1)}px, ${(y - own.y).toFixed(1)}px) rotate(${turned.toFixed(1)}deg) scale(${size.toFixed(3)})`;

  if (from === "above") {
    const delay = (after ? RISE + DROP + 60 : 0) + turn * 130;
    m.run(el, [{ transform: at(end.x + 14, end.y - 84, k * 1.7, 14), opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: at(end.x, end.y, k), opacity: stays }], { duration: 300, delay, easing: "cubic-bezier(.4, 0, .5, 1)" }).onfinish = () => give(pile);
    m.run(el.querySelector(".md-init")!, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
    return m.flight();
  }

  const table = desk(el);
  const [area, panel] = [boxOf(table), table.querySelector<HTMLElement>(".md-risen")];
  const picked = from === "reserve" ? panel?.querySelector(`.md-reserve-card[data-type="${el.dataset.type}"] .md-small`) : null;
  let [x, y, size, delay] = [panel ? boxOf(panel).x : area.x, 0, 1, turn * NEXT];
  /** How far it is turned at the start and the end. */
  let [lay, lies] = [0, to === "table" ? askew : 0];
  if (from === "table" && slot) {
    // They slide together where they lie, in the middle.
    const row = [...game.querySelectorAll<HTMLElement>(".md-played .md-played-comes .md-small")].map(lying);
    const b = lying(slot);
    const [first, last] = [row[0] ?? b, row.at(-1) ?? b];
    size = b.w / own.w;
    lay = lies = STACKED[of - 1 - turn] ?? 0;
    [x, y, delay] = [(first.x + last.x) / 2, (first.y + last.y) / 2, GATHER];
    m.run(el, [{ transform: at(b.x, b.y, size, askew) }, { transform: at(x, y, size, lay) }], { duration: GATHER, easing: EVEN });
  } else if (picked) {
    // Off the order, from where it was picked, over everything.
    const b = boxOf(picked);
    [x, y, size] = [b.x, b.y, b.w / own.w];
    el.style.zIndex = "var(--layer-flight)";
  } else {
    // Up from behind the open card, which slides away; or out of the hand, as your bid does.
    let [up, hang] = rise(top(panel ? boxOf(panel) : area), own, area);
    const place = from === "bid" || !panel ? places.get(el.dataset.id!) : undefined;
    if (place) {
      const hand = table.querySelector(".md-hand")!;
      x = left(area) + place.x - hand.scrollLeft;
      size = place.w / own.w;
      up = top(boxOf(hand)) + 4 + (own.h * size) / 2;
    }
    // Beside the edge of the screen it hangs whole.
    const clear = Math.max(own.w / 2 + 12, Math.min(x, innerWidth - own.w / 2 - 12));
    m.run(el, [{ transform: at(x, up, size) }, { transform: at(clear, hang, 1) }], { duration: RISE, delay, easing: OUT });
    [x, y, size] = [clear, hang, 1];
    delay += RISE;
  }

  // Then to the pile in a bow, leaning into it a little.
  const [dx, dy] = [end.x - x, end.y - y];
  const side = Math.sign(dx);
  // From a desk beside the map, on a phone on its side, first over the map: above the hand it would go under the bars.
  const [bendX, bendY] = to === "pile" && left(end) >= left(area) + area.w ? [dx * 0.9, dy * 0.2] : [dx * 0.25 - side * Math.min(60, Math.abs(dx) * 0.4), Math.min(-70, dy - 70)];
  const bow = (t: number) => {
    const across = 2 * (1 - t) * t * bendX + t * t * dx;
    const down = 2 * (1 - t) * t * bendY + t * t * dy;
    return at(x + across, y + down, size + (k - size) * t, side * 16 * Math.sin(Math.PI * t) + lay + (lies - lay) * t);
  };
  const swoop: KeyframeAnimationOptions = { duration: to === "table" ? DROP : swoops(Math.hypot(dx, dy)), delay, easing: "cubic-bezier(.45, 0, .6, .9)", fill: picked ? "both" : "forwards" };
  m.run(el, Array.from({ length: 25 }, (_, n) => ({ transform: bow(n / 24), opacity: n === 24 ? stays : 1 })), swoop).onfinish = () => {
    if (from !== "table" || turn === of - 1) give(pile);
  };
  // Played or discarded it shows no initiative, and its picture is a little larger.
  const played = { opacity: 0, transform: "translateY(-9%) scale(1.22)" };
  const part: KeyframeAnimationOptions = from === "table" ? { ...swoop, fill: "both" } : swoop;
  const as = (name: "opacity" | "transform", fresh: string | number) => (from === "table" ? played[name] : fresh);
  m.run(el.querySelector(".md-init")!, [{ opacity: as("opacity", 1) }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], part);
  m.run(el.querySelector(".md-pic")!, [{ transform: as("transform", "none") }, { transform: as("transform", "none"), offset: 0.4 }, { transform: played.transform }], part);
  m.run(el.querySelector(".md-small")!, [{ borderRadius: from === "table" ? `${(9 / size).toFixed(1)}px` : "9px" }, { borderRadius: `${(9 / k).toFixed(1)}px` }], part);
  return m.flight();
}
/** The pile gives a little under the card that lands on it. */
export const give = (pile: HTMLElement) => pile.animate?.([{ transform: "none" }, { transform: "scale(1.12)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });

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
