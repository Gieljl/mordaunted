// The dice of an attack as they are thrown: three proposals (diceLook.ts).
import * as React from "react";
import { DICE_ROLL, DICE_STEP, clamp, noise } from "./attackAnim";
import { Die } from "./Die";
import { type Turn, after, lying, turned } from "./d10";
import { isHit } from "./engine/engine";
import { type DiceLook } from "./diceLook";

/** The attacks whose dice have already rolled on screen: they roll once. */
const ROLLED = new WeakSet<object>();
/** When the i-th die lies still (seconds). */
const restAt = (i: number) => DICE_ROLL + i * DICE_STEP;

/** Seconds since these dice were thrown, on every frame until the last one lies. */
export function useThrow(ev: { rolls: number[] }, again?: boolean): { t: number; done: boolean } {
  const end = restAt(ev.rolls.length - 1) + 0.05;
  const still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [start] = React.useState(() => (still || (!again && ROLLED.has(ev)) ? -1e6 : performance.now()));
  const [t, setT] = React.useState(() => (performance.now() - start) / 1000);
  React.useEffect(() => {
    ROLLED.add(ev);
    let frame = 0;
    const step = () => {
      const now = (performance.now() - start) / 1000;
      setT(now);
      if (now < end) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [ev, start, end]);
  return { t, done: t >= end - 0.05 };
}

interface Roll {
  rolls: number[];
  need: number;
  n: number;
}
const stateAt = (r: Roll, i: number, t: number) => (t < restAt(i) ? "rolls" : isHit(r.rolls[i], r.need) ? "hit" : "miss");

/** A die that has rolled from (dx, dy) px to its place, drawn `size` px wide: where it is at t and how it is turned. */
function rolling(value: number, t: number, rest: number, dx: number, dy: number, size: number, hop: number, seed: number, spin = 1): { style: React.CSSProperties; lift: number; turn: Turn } {
  const p = clamp(t / rest);
  const left = (1 - p) ** 1.8;
  const far = Math.hypot(dx, dy) || 1;
  // It turns as far as it goes: over its own edge, in the way it rolls.
  const turn = after(turned([dy / far, dx / far, 0], (-left * far * spin) / (size * 0.42)), lying(value, (noise(seed) - 0.5) * 0.36));
  return { style: { transform: `translate(${(dx * left).toFixed(1)}px, ${(dy * left).toFixed(1)}px)` }, lift: Math.abs(Math.cos(p * Math.PI * 3.5)) * (1 - p) ** 1.4 * hop, turn };
}

const One = ({ roll, i, t, from, size, hop, spin }: { roll: Roll; i: number; t: number; from: [number, number]; size: number; hop: number; spin?: number }) => {
  const { style, lift, turn } = rolling(roll.rolls[i], t, restAt(i), from[0], from[1], size, hop, roll.n + i * 7, spin);
  const state = stateAt(roll, i, t);
  return (
    <span className={`dr-die dr-${state}`} style={style}>
      <span className="dr-body">
        <i className="dr-shade" style={{ transform: `translateY(${(lift * 0.25).toFixed(1)}px) scale(${(1 - lift / 90).toFixed(2)})` }} />
        <span style={{ transform: `translateY(${(-lift).toFixed(1)}px)` }}>
          <Die value={roll.rolls[i]} turn={turn} state={state} />
        </span>
      </span>
    </span>
  );
};

const said = (r: Roll, done: boolean) => (done ? `Rolled ${r.rolls.join(", ")}: ${r.need} or more needed, or a 0` : "Rolling");
/** The number needed, in words short enough for a heading. */
export const needed = (need: number) => (need > 9 ? "Only a 0 hits" : need === 9 ? "9 or 0 hits" : `${need}+ or 0 hits`);

/** Thrown over the battlefield, large. */
function Field({ roll, t, done, mine }: { roll: Roll; t: number; done: boolean; mine: boolean }) {
  const mid = (roll.rolls.length - 1) / 2;
  return (
    <div className="dr-field">
      <div className="dr-row" role="img" aria-label={said(roll, done)}>
      {roll.rolls.map((_, i) => (
        <One key={i} roll={roll} i={i} t={t} size={54} hop={34} from={mine ? [(i - mid) * -26 - 60 + noise(roll.n + i) * 50, 330 + noise(i + 3) * 60] : [(i - mid) * 30 + 40, -230 - noise(i + 3) * 50]} />
      ))}
      </div>
      <small className="dr-tab">{needed(roll.need)}</small>
    </div>
  );
}

/** Each in a compartment of its own, with what it did under it. */
function Tray({ roll, t, done }: { roll: Roll; t: number; done: boolean }) {
  return (
    <div className="dr-tray" role="img" aria-label={said(roll, done)}>
      {roll.rolls.map((_, i) => {
        const state = stateAt(roll, i, t);
        return (
          <span key={i} className={`dr-well dr-well-${state}`}>
            <span className="dr-pit">
              <One roll={roll} i={i} t={t} size={44} hop={30} from={i % 2 ? [26, -34] : [-26, -34]} spin={4} />
            </span>
            <small>{state === "rolls" ? "\u00a0" : state === "hit" ? "Hit" : "Miss"}</small>
          </span>
        );
      })}
    </div>
  );
}

/** The numbers from low to high, with the 0 last since it always hits: each die rolls along them to its own. */
const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
function Ruler({ roll, t, done }: { roll: Roll; t: number; done: boolean }) {
  return (
    <div className="dr-ruler" role="img" aria-label={said(roll, done)}>
      {ORDER.map((v) => (
        <span key={v} className={isHit(v, roll.need) ? "dr-num dr-num-hit" : "dr-num"}>
          {v}
        </span>
      ))}
      {roll.rolls.map((v, i) => {
        const at = ORDER.indexOf(v);
        const under = roll.rolls.slice(0, i).filter((x) => x === v).length;
        return (
          <span key={i} className="dr-spot" style={{ left: `${at * 10 + 5}%`, "--under": under } as React.CSSProperties}>
            <One roll={roll} i={i} t={t} size={34} hop={16} from={[-(at * 28 + 60), 0]} />
          </span>
        );
      })}
    </div>
  );
}

/** A Blast: one die for each unit, in its own message. */
const Single = ({ roll, t, done }: { roll: Roll; t: number; done: boolean }) => (
  <span className="dr-single" role="img" aria-label={said(roll, done)}>
    <One roll={roll} i={0} t={t} size={38} hop={18} from={[-70, 0]} />
  </span>
);

export function DiceStage({ look, single, ...p }: { look: DiceLook; single: boolean; roll: Roll; t: number; done: boolean; mine: boolean }) {
  if (single) return <Single {...p} />;
  return look === "field" ? <Field {...p} /> : look === "tray" ? <Tray {...p} /> : <Ruler {...p} />;
}
