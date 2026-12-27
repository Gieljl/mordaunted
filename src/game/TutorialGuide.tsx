// The tutorial's guide: a bubble beside the thing the step is about, with a
// all the player has to know (and "Good to know" for what can wait), a way back to any
// earlier step, and the way out.

import * as React from "react";
import { GameEvent, GameState } from "./engine/engine";
import { CoachText, Figure } from "./Coach";
import { CHAPTERS, TUTORIAL, TutorialStep, chapterOf, stepBefore } from "./tutorial";
import { Sign } from "./Sign";
import { useGuideFocus } from "./turnFocus";

interface GuideProps {
  step: TutorialStep;
  index: number;
  /** The furthest step reached: further on than `index` after going back. */
  far: number;
  game: GameState;
  attack: Extract<GameEvent, { kind: "attack" }> | null;
  /** The order the step asks for cannot be given now: the player may go on without it. */
  stuck: boolean;
  /** What the outline points at, as a CSS selector. */
  target: string | null;
  onGo: (step: number) => void;
  onNext: () => void;
  onLeave: () => void;
  onList: () => void;
}

/** Back, what to do now, and Next once there is nothing (more) to do. */
function Controls(p: GuideProps & { away: boolean }) {
  const before = stepBefore(p.index);
  const last = p.index === TUTORIAL.length - 1;
  const ahead = p.far > p.index;
  const asks = !!p.step.expect;
  const free = (!asks && !p.step.when) || ahead || p.stuck;
  return (
    <div className="md-tutor-nav">
      <button className="md-btn md-tutor-back" disabled={before === null} onClick={() => before !== null && p.onGo(before)} aria-label="Back one step">
        <Sign of="prev" /> Back
      </button>
      <Where index={p.index} onList={p.onList} />
      {!free && <span className="md-tutor-do">{!asks ? "Watch…" : p.away ? "Slide the map" : "Tap the gold"}</span>}
      {free && (
        <button className={`md-btn md-tutor-next${asks ? "" : " md-primary"}`} onClick={p.onNext}>
          {last ? "Finish" : <>{asks || p.step.when ? "Skip" : "Next"} <Sign of="next" /></>}
        </button>
      )}
    </div>
  );
}

const Close = ({ onLeave }: { onLeave: () => void }) => (
  <button className="md-icon md-tutor-x" onClick={onLeave} aria-label="Leave the tutorial" title="Leave the tutorial">
    <Sign of="close" />
  </button>
);

/** Where the player is: tap it for the list of steps. */
const Where = ({ index, onList }: { index: number; onList: () => void }) => (
  <button className="md-tutor-where" onClick={onList} aria-label={`${CHAPTERS[chapterOf(index)].name}, step ${index + 1} of ${TUTORIAL.length}: all steps`}>
    <b>{CHAPTERS[chapterOf(index)].name}</b>
    <span>
      {index + 1}/{TUTORIAL.length}
    </span>
    <span aria-hidden="true"><Sign of="down" /></span>
  </button>
);

function Words({ p, more }: { p: GuideProps; more: boolean }) {
  return (
    <div className="md-coach-body">
      <p>
        <CoachText text={p.step.text} />
      </p>
      {p.step.figure && <Figure step={p.step} game={p.game} attack={p.attack} />}
      {more && p.step.more && (
        <p className="md-tutor-extra">
          <CoachText text={p.step.more} />
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------ where the bubble goes

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}
const rectOf = (el: Element): Rect | null => {
  const b = el.getBoundingClientRect();
  return b.width && b.height && b.right > 0 && b.bottom > 0 && b.left < innerWidth && b.top < innerHeight ? { l: b.left, t: b.top, r: b.right, b: b.bottom } : null;
};
const rects = (selector: string) => [...document.querySelectorAll(selector)].map(rectOf).filter((r): r is Rect => !!r);
/** What the step points at, as far as it is in sight: a hex counts while its middle lies in the open part of the map. */
function aimsAt(selector: string): { aims: Rect[]; away: boolean } {
  const map = rects(".md-map")[0];
  const panels = rects(".md-main .md-panel, .md-risen");
  const inSight = (r: Rect) => {
    const [x, y] = [(r.l + r.r) / 2, (r.t + r.b) / 2];
    const inside = (b: Rect) => x > b.l && x < b.r && y > b.t && y < b.b;
    return !!map && inside(map) && !panels.some(inside);
  };
  const all = [...document.querySelectorAll(selector)];
  const aims = all.flatMap((el) => {
    const r = rectOf(el);
    return r && (!el.closest(".md-map") || inSight(r)) ? [r] : [];
  });
  return { aims, away: all.length > 0 && !aims.length };
}
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
/** Room between the bubble and what it points at, for the arrow. */
const GAP = 16;
const EDGE = 8;
/** A screen wider than high: at its foot the bubble keeps to the left, beside the map instead of under it. */
const sideways = () => innerWidth > innerHeight;

interface Place {
  x: number;
  y: number;
  /** The arrow: the side of the bubble it sits on and how far along. */
  arrow: { side: "top" | "bottom"; at: number } | null;
  /** What the step is about has slid off the map's part of the screen. */
  away: boolean;
}

/**
 * The spot where a bubble of w × h covers the least of what matters and lies
 * nearest to what it is about. `held`: it stays where it was, and only its
 * arrow follows. `watching`: the enemy gives its orders, and the bubble keeps
 * to the foot of the screen, over the hand: clear of the bar and the messages
 * above the map that tell them, and of the units that move.
 */
function placeFor(w: number, h: number, target: string | null, was: Place | null, held: boolean, watching: boolean): Place {
  if (watching) return { x: sideways() ? EDGE : Math.max(EDGE, (innerWidth - w) / 2), y: Math.max(EDGE, innerHeight - EDGE - h), arrow: null, away: false };
  const { aims, away } = target ? aimsAt(target) : { aims: [], away: false };
  const near = aims.map((r) => ({ l: r.l - 10, t: r.t - GAP, r: r.r + 10, b: r.b + GAP }));
  // Also kept free, if it can be: the message of what just happened, an open card's panel and the hand.
  const rest = [
    ...rects(".md-banner").map((r) => [r, 6] as const),
    ...rects(".md-panel").map((r) => [r, 4] as const), ...rects(".md-hand").map((r) => [r, 1.5] as const), ...rects(".md-top").map((r) => [r, 1] as const)];
  const mid = aims.length ? aims.reduce((s, r) => s + (r.l + r.r) / 2, 0) / aims.length : innerWidth / 2;
  const maxX = Math.max(EDGE, innerWidth - EDGE - w);
  const maxY = Math.max(EDGE, innerHeight - EDGE - h);
  const xs = [...new Set([Math.max(EDGE, Math.min(maxX, mid - w / 2)), EDGE, maxX])];
  let best = { x: xs[0], y: maxY / 2 };
  let least = Infinity;
  if (held && was) best = { x: Math.min(was.x, maxX), y: Math.min(was.y, maxY) };
  else for (const x of xs)
    for (let y = EDGE; y <= maxY; y += 4) {
      const me = { l: x, t: y, r: x + w, b: y + h };
      let cost = near.reduce((s, r) => s + overlap(me, r) * 12, 0) + rest.reduce((s, [r, k]) => s + overlap(me, r) * k, 0);
      if (aims.length) cost += Math.min(...aims.map((r) => Math.max(0, r.t - me.b, me.t - r.b) + Math.max(0, r.l - me.r, me.l - r.r))) * 40;
      else cost += Math.abs(y - maxY * 0.45) * 40;
      if (was) cost += (Math.abs(x - was.x) + Math.abs(y - was.y)) * 3;
      if (cost < least) ((least = cost), (best = { x, y }));
    }
  // The arrow points at the nearest thing straight above or below.
  let arrow: Place["arrow"] = null;
  let gap = 160;
  for (const r of aims) {
    const cx = Math.max(best.x + 18, Math.min(best.x + w - 18, (r.l + r.r) / 2));
    if (cx < r.l || cx > r.r) continue;
    const over = best.y - r.b;
    const under = r.t - (best.y + h);
    if (over >= 0 && over < gap) ((gap = over), (arrow = { side: "top", at: cx - best.x }));
    if (under >= 0 && under < gap) ((gap = under), (arrow = { side: "bottom", at: cx - best.x }));
  }
  return { ...best, arrow, away };
}

/** One step of the tutorial, in its bubble. */
export function TutorialGuide(p: GuideProps) {
  const ref = React.useRef<HTMLElement>(null);
  const [place, setPlace] = React.useState<Place | null>(null);
  const [more, setMore] = React.useState(false);
  React.useEffect(() => setMore(false), [p.index]);
  const { target, index } = p;
  const watching = !!p.step.when;
  useGuideFocus(ref, index, p.step.expect ? target : null);
  React.useLayoutEffect(() => {
    let last = "";
    let was: Place | null = null;
    // Once the player slides the map, the bubble keeps still: it would otherwise follow the hex it was meant to uncover.
    let held = false;
    let down: [number, number] | null = null;
    const put = () => {
      const el = ref.current;
      if (!el) return;
      const next = placeFor(el.offsetWidth, el.offsetHeight, target, was, held, watching);
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      was = next;
      setPlace(next);
    };
    put();
    // Panels slide in, cards are dealt, the map settles: look again while the step is up.
    const timer = window.setInterval(put, 150);
    window.addEventListener("resize", put);
    const press = (e: PointerEvent) => (down = (e.target as Element | null)?.closest?.(".md-map") ? [e.clientX, e.clientY] : null);
    const move = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) held = true;
    };
    const lift = () => (down = null);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", lift, true);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", lift, true);
      window.clearInterval(timer);
      window.removeEventListener("resize", put);
    };
  }, [target, index, more, watching]);
  return (
    <section ref={ref} className={watching && !sideways() ? "md-tutor md-tutor-foot" : "md-tutor"} data-guide aria-label="Tutorial" style={place ? { transform: `translate(${place.x}px, ${place.y}px)` } : { visibility: "hidden" }}>
      {place?.arrow && <i className={`md-tutor-arrow md-tutor-arrow-${place.arrow.side}`} style={{ left: place.arrow.at }} aria-hidden="true" />}
      <header>
        <h3>{p.step.title}</h3>
        <Close onLeave={p.onLeave} />
      </header>
      <div className="md-tutor-text" key={p.index} aria-live="polite">
        <Words p={p} more={more} />
        {p.step.more && (
          <button className="md-tutor-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
            {more ? "Less" : "Good to know"} <Sign of={more ? "up" : "down"} size={11} />
          </button>
        )}
      </div>
      <Controls {...p} away={!!place?.away} />
    </section>
  );
}

/** Every step by chapter: the ones reached can be tapped. */
export function StepList({ index, far, onGo }: { index: number; far: number; onGo: (step: number) => void }) {
  const here = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    here.current?.scrollIntoView?.({ block: "center" });
  }, []);
  return (
    <div className="md-steplist">
      {CHAPTERS.map((c, n) => (
        <section key={c.name}>
          <h3>{c.name}</h3>
          <ol>
            {TUTORIAL.map((s, i) =>
              // A step that only waits for the enemy is nothing to go back to.
              chapterOf(i) !== n || s.when ? null : (
                <li key={i}>
                  <button ref={i === index ? here : undefined} disabled={i > far} aria-current={i === index ? "step" : undefined} onClick={() => onGo(i)}>
                    <span aria-hidden="true">{i === index ? <Sign of="here" /> : i < far ? <Sign of="check" /> : null}</span>
                    {s.title}
                  </button>
                </li>
              ),
            )}
          </ol>
        </section>
      ))}
    </div>
  );
}
