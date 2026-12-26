// How the cards of the hand move: up when chosen, back, away when played, and in when drawn (the last in cardMotion.css).
import * as React from "react";
import "./cardMotion.css";

export type CardMotion = "rise" | "spire" | "flip" | "fold";
let motion: CardMotion = "rise";
const subs = new Set<() => void>();
export function setCardMotion(m: CardMotion) {
  motion = m;
  document.documentElement.dataset.cards = m;
  subs.forEach((f) => f());
}
export const useCardMotion = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => motion);
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const SPRING = "cubic-bezier(.2, 1.4, .4, 1)";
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
  flight(): Flight {
    const stop = () => {
      this.all.forEach((a) => a.cancel());
      this.loose.forEach((e) => e.remove());
    };
    return { done: Promise.all(this.all.map((a) => a.finished)), stop };
  }
}

const host = (el: Element) => el.closest(".md-bottom")!;
const inHand = (el: Element, id: number) => host(el).querySelector<HTMLElement>(`.md-hand [data-id="${id}"]`);
/** The face of the card that lies open, kept for when it is played and has left the hand. */
let face: HTMLElement | null = null;

/** From the whole open card to where it lies in the hand, stretched. */
const squeezed = (el: HTMLElement, from: Box): Keyframe => {
  const to = flat(el);
  return { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w}, ${from.h / to.h})`, opacity: 0.4 };
};
const REST: Keyframe = { transform: "none", opacity: 1 };

/** The chosen card comes up out of the hand and opens. */
export function openCard(el: HTMLElement, id: number): Flight {
  const m = new Moves();
  const card = inHand(el, id);
  const to = flat(el);
  if (!card) {
    m.run(el, [{ transform: "translateY(60%)", opacity: 0 }, REST], { duration: 220, easing: OUT });
    return m.flight();
  }
  const from = { ...flat(card) };
  const t = turn(card);
  face = copyOf(card);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (motion === "spire") {
    // It springs up, straight and larger, and is the open card before it has landed.
    const copy = m.fly(host(el), face.cloneNode(true) as HTMLElement, from);
    m.run(copy, [
      { transform: `rotate(${t}deg)`, opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.7}px) scale(1.6)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx * 0.8}px, ${dy}px) scale(2)`, opacity: 0 },
    ], { duration: 230, easing: "ease-out" });
    m.run(el, [
      { transform: `translate(${-dx * 0.55}px, ${-dy * 0.5}px) rotate(${t * 0.5}deg) scale(.42)`, opacity: 0 },
      { opacity: 1, offset: 0.4 },
      REST,
    ], { duration: 340, delay: 90, easing: SPRING });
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
      { transform: `translate(${from.x - to.x}px, ${rest + 30}px) scale(${from.w / to.w}, 1)`, clipPath: `inset(0 0 ${rest}px 0)`, opacity: 0.3, easing: OUT },
      { transform: `translate(0, ${rest}px)`, clipPath: `inset(0 0 ${rest}px 0)`, opacity: 1, offset: 0.4, easing: OUT },
      { transform: "none", clipPath: "inset(0 0 0 0)", opacity: 1 },
    ], { duration: 460 });
    el.querySelectorAll(".md-opts > *, .md-bid-btn").forEach((tile, i) =>
      m.run(tile, [{ transform: "perspective(500px) rotateX(-95deg)", transformOrigin: "50% 0" }, { transform: "perspective(500px) rotateX(0deg)", transformOrigin: "50% 0" }], { duration: 240, delay: 170 + i * 40, easing: OUT }),
    );
  } else m.run(el, [squeezed(el, from), REST], { duration: 260, easing: OUT });
  return m.flight();
}

/** The open card goes back to its place in the hand. */
export function closeCard(el: HTMLElement, id: number): Flight {
  const card = inHand(el, id);
  const m = new Moves();
  if (!card) return leave(el, "pile");
  const to = flat(card);
  const from = flat(el);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  if (motion === "spire" || motion === "flip") {
    // The hand shows the card again only when its copy has landed on it.
    m.run(card, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: motion === "flip" ? 280 : 200, fill: "none" });
    const copy = m.fly(host(el), copyOf(card), to);
    if (motion === "spire") {
      m.run(el, [REST, { transform: `translate(${dx * 0.6}px, ${dy * 0.6}px) scale(.4)`, opacity: 0 }], { duration: 130, easing: "ease-in" });
      m.run(copy, [
        { transform: `translate(${-dx * 0.6}px, ${-dy * 0.6}px) scale(1.5)`, opacity: 0 },
        { transform: `rotate(${turn(card)}deg)`, opacity: 1 },
      ], { duration: 200, easing: OUT });
    } else {
      m.run(el, [{ transform: "perspective(900px)" }, { transform: "perspective(900px) scale(.45, .95) rotateY(-90deg)" }], { duration: 130, easing: "ease-in" });
      m.run(copy, [
        { transform: `translate(${-dx}px, ${-dy}px) perspective(900px) scale(1.5) rotateY(90deg)`, opacity: 0 },
        { transform: `translate(${-dx}px, ${-dy}px) perspective(900px) scale(1.5) rotateY(89deg)`, opacity: 1, offset: 0.01 },
        { transform: "translate(0, 0) perspective(900px) scale(1) rotateY(0deg)", opacity: 1 },
      ], { duration: 150, delay: 130, easing: "ease-out" });
    }
  } else if (motion === "fold") {
    const headH = (el.querySelector("header")?.offsetHeight || 46) + 14;
    const rest = Math.max(0, from.h - headH);
    m.run(el, [
      { transform: "none", clipPath: "inset(0 0 0 0)", opacity: 1 },
      { transform: `translate(0, ${rest}px)`, clipPath: `inset(0 0 ${rest}px 0)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx}px, ${rest + 30}px) scale(${to.w / from.w}, 1)`, clipPath: `inset(0 0 ${rest}px 0)`, opacity: 0 },
    ], { duration: 260, easing: "ease-in" });
  } else m.run(el, [REST, squeezed(el, to)], { duration: 180, easing: "ease-in" });
  return m.flight();
}

/** A played card leaves: to the discard pile, or out of the deck for the reserve. */
export function leave(el: HTMLElement, to: "pile" | "reserve"): Flight {
  const m = new Moves();
  const from = flat(el);
  const pile = el.closest(".md-game")?.querySelector<HTMLElement>('[data-pile="discard"]');
  const end = boxOf(pile);
  if (motion === "rise" || !face || !end) {
    m.run(el, [REST, { transform: "translateY(60%)", opacity: 0 }], { duration: 180, easing: "ease-in" });
    return m.flight();
  }
  const w = parseFloat(face.style.width);
  const h = parseFloat(face.style.height);
  const at = { x: from.x, y: from.y, w, h };
  m.run(el, [REST, { transform: "scale(.4)", opacity: 0 }], { duration: 130, easing: "ease-in" });
  const copy = m.fly(host(el), face, at);
  if (to === "reserve") {
    m.run(copy, [
      { transform: "scale(1.3)", opacity: 0 },
      { transform: "translateY(-30px) scale(1.3)", opacity: 1, offset: 0.4 },
      { transform: "translateY(-120px) scale(.9)", opacity: 0 },
    ], { duration: 460, easing: "ease-in-out" });
    return m.flight();
  }
  const [dx, dy] = [end.x - at.x, end.y - at.y];
  if (motion === "spire") {
    // It hangs over the desk for a moment, then swoops to the pile in a bow, with a tail of its side's colour.
    const lift = -Math.min(110, at.y * 0.25);
    const bow = (t: number, k = 1) => {
      const s = 1 - t;
      const [cx, cy] = [dx * 0.25 + 60, lift - 110];
      const x = 2 * s * t * cx + t * t * dx;
      const y = s * s * lift + 2 * s * t * cy + t * t * dy;
      return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-200 * t * t).toFixed(1)}deg) scale(${((1.5 - 1.2 * t) * k).toFixed(3)})`;
    };
    const steps = Array.from({ length: 13 }, (_, i) => i / 12);
    m.run(copy, [
      { transform: "scale(.8)", opacity: 0 },
      { transform: bow(0), opacity: 1 },
    ], { duration: 170, easing: SPRING });
    const swoop = { duration: 400, delay: 270, easing: "cubic-bezier(.5, 0, .8, .6)" };
    const fly = m.run(copy, steps.map((t) => ({ transform: bow(t), opacity: t === 1 ? 0 : 1 })), { ...swoop, fill: "forwards" });
    for (let i = 1; i <= 9; i++) {
      const dot = document.createElement("i");
      dot.className = "md-tail";
      dot.style.setProperty("--side", face.style.getPropertyValue("--side"));
      m.fly(host(el), dot, { ...at, w: 34, h: 34 });
      m.run(dot, steps.map((t) => ({ transform: bow(t, 1.1 - i * 0.09), opacity: t === 0 || t === 1 ? 0 : 0.5 - i * 0.045 })), { ...swoop, delay: 270 + i * 16 });
    }
    fly.onfinish = () => hit(pile!);
  } else {
    const spin = motion === "flip" ? " rotateY(180deg)" : "";
    const a = m.run(copy, [
      { transform: "translate(0, 0) perspective(900px) scale(1.2) rotateY(0deg)", opacity: 0 },
      { transform: "translate(0, -24px) perspective(900px) scale(1.2) rotateY(0deg)", opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) perspective(900px) scale(${Math.min(end.w / w, end.h / h).toFixed(2)})${spin || " rotateY(0deg)"}`, opacity: 0.9 },
    ], { duration: 460, easing: "ease-in-out" });
    a.onfinish = () => hit(pile!);
  }
  return m.flight();
}
/** The pile gives a little under the card that lands on it. */
const hit = (pile: HTMLElement) => pile.animate([{ transform: "none" }, { transform: "scale(1.18)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });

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
