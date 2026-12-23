// The tutorial's guide: the step the player is at, a way back to any earlier
// one, and the way out. Three proposals share the same parts (tutorialGuide.ts):
// "bar", at the bottom with the full text; "bubble", a short text beside the
// thing it is about; "trail", a row of steps along the top with the task under it.

import * as React from "react";
import { GameEvent, GameState } from "./engine/engine";
import { CoachText, Figure } from "./Coach";
import { CHAPTERS, TUTORIAL, TutorialStep, chapterOf, stepBefore } from "./tutorial";
import { GuideStyle } from "./tutorialGuide";

interface GuideProps {
  guide: GuideStyle;
  step: TutorialStep;
  index: number;
  /** The furthest step reached: further on than `index` after going back. */
  far: number;
  game: GameState;
  attack: Extract<GameEvent, { kind: "attack" }> | null;
  /** The order the step asks for cannot be given now: the player may go on without it. */
  stuck: boolean;
  /** A card is open: its panel needs the room. */
  busy: boolean;
  /** What the outline points at, as a CSS selector. */
  target: string | null;
  onGo: (step: number) => void;
  onNext: () => void;
  onLeave: () => void;
  onList: () => void;
}

/** Back, what to do now, and Next once there is nothing (more) to do. */
function Controls(p: GuideProps) {
  const before = stepBefore(p.index);
  const last = p.index === TUTORIAL.length - 1;
  const ahead = p.far > p.index;
  const asks = !!p.step.expect;
  const free = (!asks && !p.step.when) || ahead || p.stuck;
  return (
    <div className="md-tutor-nav">
      <button className="md-btn md-tutor-back" disabled={before === null} onClick={() => before !== null && p.onGo(before)} aria-label="Back one step">
        ‹ Back
      </button>
      {p.guide === "trail" ? <span className="md-tutor-gap" /> : <Where index={p.index} onList={p.onList} />}
      {!free && <span className="md-tutor-do">{asks ? "Tap the gold" : "Watch the enemy…"}</span>}
      {free && (
        <button className={`md-btn md-tutor-next${asks ? "" : " md-primary"}`} onClick={p.onNext}>
          {last ? "Finish" : asks || p.step.when ? "Skip ›" : "Next ›"}
        </button>
      )}
    </div>
  );
}

const Close = ({ onLeave }: { onLeave: () => void }) => (
  <button className="md-icon md-tutor-x" onClick={onLeave} aria-label="Leave the tutorial" title="Leave the tutorial">
    ✕
  </button>
);

/** Where the player is: tap it for the list of steps. */
const Where = ({ index, onList }: { index: number; onList: () => void }) => (
  <button className="md-tutor-where" onClick={onList} aria-label={`${CHAPTERS[chapterOf(index)].name}, step ${index + 1} of ${TUTORIAL.length}: all steps`}>
    <b>{CHAPTERS[chapterOf(index)].name}</b>
    <span>
      {index + 1}/{TUTORIAL.length}
    </span>
    <span aria-hidden="true">▾</span>
  </button>
);

/** One bar per chapter, filled as far as the player is. */
const Progress = ({ index }: { index: number }) => (
  <div className="md-tutor-progress" aria-hidden="true">
    {CHAPTERS.map((c, i) => {
      const end = CHAPTERS[i + 1]?.from ?? TUTORIAL.length;
      const done = Math.max(0, Math.min(1, (index + 1 - c.from) / (end - c.from)));
      return (
        <i key={c.name} style={{ flexGrow: end - c.from }}>
          <b style={{ width: `${done * 100}%` }} />
        </i>
      );
    })}
  </div>
);

function Words({ p, brief }: { p: GuideProps; brief: boolean }) {
  return (
    <div className="md-coach-body">
      <p>
        <CoachText text={brief ? p.step.brief : p.step.text} />
      </p>
      {p.step.figure && <Figure step={p.step} game={p.game} attack={p.attack} />}
    </div>
  );
}

// ------------------------------------------------------------ 1: the bar at the bottom

function Bar(p: GuideProps) {
  return (
    <section className={`md-tutor md-tutor-bar${p.busy ? " md-tutor-busy" : ""}`} data-guide aria-label="Tutorial">
      <Progress index={p.index} />
      <header>
        <h3>{p.step.title}</h3>
        <Close onLeave={p.onLeave} />
      </header>
      <div className="md-tutor-text" key={p.index} aria-live="polite">
        <Words p={p} brief={p.busy || innerHeight <= 720} />
      </div>
      <Controls {...p} />
    </section>
  );
}

// ------------------------------------------------------------ 2: a bubble beside the thing itself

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
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
/** Room between the bubble and what it points at, for the arrow. */
const GAP = 16;
const EDGE = 8;

interface Place {
  x: number;
  y: number;
  /** The arrow: the side of the bubble it sits on and how far along. */
  arrow: { side: "top" | "bottom"; at: number } | null;
}

/** The spot where a bubble of w × h covers the least of what matters and lies nearest to what it is about. */
function placeFor(w: number, h: number, target: string | null, was: Place | null): Place {
  const aims = target ? rects(target) : [];
  const near = aims.map((r) => ({ l: r.l - 10, t: r.t - GAP, r: r.r + 10, b: r.b + GAP }));
  // Also kept free, if it can be: an open card's panel and the hand.
  const rest = [...rects(".md-panel").map((r) => [r, 4] as const), ...rects(".md-hand").map((r) => [r, 1.5] as const), ...rects(".md-top").map((r) => [r, 1] as const)];
  const mid = aims.length ? aims.reduce((s, r) => s + (r.l + r.r) / 2, 0) / aims.length : innerWidth / 2;
  const maxX = Math.max(EDGE, innerWidth - EDGE - w);
  const maxY = Math.max(EDGE, innerHeight - EDGE - h);
  const xs = [...new Set([Math.max(EDGE, Math.min(maxX, mid - w / 2)), EDGE, maxX])];
  let best = { x: xs[0], y: maxY / 2 };
  let least = Infinity;
  for (const x of xs)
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
  return { ...best, arrow };
}

function Bubble(p: GuideProps) {
  const ref = React.useRef<HTMLElement>(null);
  const [place, setPlace] = React.useState<Place | null>(null);
  const [more, setMore] = React.useState(false);
  React.useEffect(() => setMore(false), [p.index]);
  const { target, index } = p;
  React.useLayoutEffect(() => {
    let last = "";
    let was: Place | null = null;
    const put = () => {
      const el = ref.current;
      if (!el) return;
      const next = placeFor(el.offsetWidth, el.offsetHeight, target, was);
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
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", put);
    };
  }, [target, index, more]);
  return (
    <section ref={ref} className="md-tutor md-tutor-bubble" data-guide aria-label="Tutorial" style={place ? { transform: `translate(${place.x}px, ${place.y}px)` } : { visibility: "hidden" }}>
      {place?.arrow && <i className={`md-tutor-arrow md-tutor-arrow-${place.arrow.side}`} style={{ left: place.arrow.at }} aria-hidden="true" />}
      <header>
        <h3>{p.step.title}</h3>
        <Close onLeave={p.onLeave} />
      </header>
      <div className="md-tutor-text" key={p.index} aria-live="polite">
        <Words p={p} brief={!more} />
        <button className="md-tutor-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
          {more ? "Less" : "More about this"}
        </button>
      </div>
      <Controls {...p} />
    </section>
  );
}

// ------------------------------------------------------------ 3: the trail along the top

function Trail(p: GuideProps) {
  const rail = React.useRef<HTMLOListElement>(null);
  const [more, setMore] = React.useState(false);
  React.useEffect(() => setMore(false), [p.index]);
  React.useLayoutEffect(() => {
    const el = rail.current;
    const on = el?.querySelector<HTMLElement>("[aria-current]");
    // The step before it stays in sight too: the way back.
    if (el && on) el.scrollLeft = on.offsetLeft - Math.min(110, (el.clientWidth - on.offsetWidth) / 2);
  }, [p.index]);
  return (
    <section className="md-tutor md-tutor-trail" data-guide aria-label="Tutorial">
      <header>
        <ol className="md-rail" ref={rail}>
          {TUTORIAL.map((s, i) => {
            const chapter = CHAPTERS.find((c) => c.from === i);
            if (s.when && i !== p.index) return null;
            return (
              <React.Fragment key={i}>
                {chapter && (
                  <li className="md-rail-chapter" aria-hidden="true">
                    {chapter.name}
                  </li>
                )}
                <li>
                  <button
                    className={i === p.index ? "md-rail-on" : i < p.index ? "md-rail-done" : undefined}
                    disabled={i > p.far}
                    aria-current={i === p.index ? "step" : undefined}
                    onClick={() => i !== p.index && p.onGo(i)}
                  >
                    {i < p.index && <span aria-hidden="true">✓ </span>}
                    {s.title}
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
        <Close onLeave={p.onLeave} />
      </header>
      <div className="md-tutor-text" key={p.index} aria-live="polite">
        <Words p={p} brief={!more} />
        <button className="md-tutor-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
          {more ? "Less" : "More about this"}
        </button>
      </div>
      <Controls {...p} />
    </section>
  );
}

export const TutorialGuide = (p: GuideProps) => (p.guide === "bubble" ? <Bubble {...p} /> : p.guide === "trail" ? <Trail {...p} /> : <Bar {...p} />);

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
                    <span aria-hidden="true">{i === index ? "➤" : i < far ? "✓" : ""}</span>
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
