/** @jsxImportSource ./words */
// The dice of an attack as they are thrown. They roll over the battlefield, large, and come to rest one after the other:
// a hit turns red, a miss pale. The owner chose this on 30 December 2026. The first that hits decides the attack: those after
// it roll out small and pale, whatever they show.
import * as React from "react";
import { DICE_ROLL, DICE_STEP, clamp, decidedAt, decider, noise } from "./attackAnim";
import { Die } from "./Die";
import { type Turn, after, lying, turned } from "./d10";
import { isHit } from "./engine/engine";

/** The attacks whose dice have already rolled on screen: they roll once. */
const ROLLED = new WeakSet<object>();

/**
 * Seconds since these dice were thrown, on every frame until the last one lies, and whether the attack is decided. An attack
 * rolls once; with `again` every time it comes on screen (History), along with the map.
 */
export function useThrow(ev: { rolls: number[]; need: number }, again?: boolean): { t: number; done: boolean } {
  const end = DICE_ROLL + (Math.max(1, ev.rolls.length) - 1) * DICE_STEP;
  const [start] = React.useState(() => {
    const still = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    return still || (!again && ROLLED.has(ev)) ? -Infinity : performance.now();
  });
  const since = () => (performance.now() - start) / 1000;
  const [t, setT] = React.useState(since);
  React.useEffect(() => {
    ROLLED.add(ev);
    if (since() >= end) return;
    let frame = requestAnimationFrame(function step() {
      // One look at the clock: with a second one it could stop just before the last die lies.
      const now = since();
      setT(now);
      if (now < end) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev, start, end]);
  return { t, done: t >= decidedAt(ev) };
}

/** One die of a throw. */
export interface Thrown {
  /** Which die of which attack: the streak to the unit finds it on the screen by this (HitFx.tsx). */
  id: string;
  value: number;
  need: number;
  /** When it lies still (seconds). */
  rest: number;
  /** Tells it from the others: how it leans, and where it comes from. */
  seed: number;
  /** Another die decides the attack before this one lies still, at this moment (seconds): from then on it no longer counts. */
  spare?: number;
}
export const dieId = (e: { n: number }, i: number) => `${e.n}-${i}`;
/** The dice of one attack, or of a Blast: one for every unit, all at once. */
export const thrownIn = (events: { n: number; rolls: number[]; need: number }[]): Thrown[] =>
  events.flatMap((e) => e.rolls.map((value, i) => ({ id: dieId(e, i), value, need: e.need, rest: DICE_ROLL + i * DICE_STEP, seed: e.n + i * 7, spare: i > decider(e) ? decidedAt(e) : undefined })));

/** Where a die is on its way (dx, dy px from its place), how high it bounces, and how it is turned at t. */
export function rolling(die: Thrown, t: number, from: [number, number], size: number): { x: number; y: number; lift: number; turn: Turn } {
  const p = clamp(t / die.rest);
  const left = (1 - p) ** 1.8;
  const far = Math.hypot(...from) || 1;
  // It turns as far as it goes, over its own edge in the way it rolls.
  const turn = after(turned([from[1] / far, from[0] / far, 0], (-left * far) / (size * 0.42)), lying(die.value, (noise(die.seed) - 0.5) * 0.36));
  return { x: from[0] * left, y: from[1] * left, lift: Math.abs(Math.cos(p * Math.PI * 3.5)) * (1 - p) ** 1.4 * size * 0.6, turn };
}

/** A die that rolls to its place, with its shadow on the table. `size` is how wide it is drawn (--die-size). */
export function RollingDie({ die, t, from, size }: { die: Thrown; t: number; from: [number, number]; size: number }) {
  const { x, y, lift, turn } = rolling(die, t, from, size);
  const state = t < die.rest ? "rolls" : isHit(die.value, die.need) ? "hit" : "miss";
  const px = (n: number) => `${n.toFixed(1)}px`;
  return (
    <span className={`md-roller md-roller-${state}${die.spare !== undefined && t >= die.spare ? " md-roller-spare" : ""}`} data-die={die.id} style={{ transform: `translate(${px(x)}, ${px(y)})` }}>
      <span>
        <i style={{ transform: `translateY(${px(lift / 4)}) scale(${(1 - lift / 90).toFixed(2)})` }} />
        <span style={{ transform: `translateY(${px(-lift)})` }}>
          <Die value={die.value} turn={turn} state={state} />
        </span>
      </span>
    </span>
  );
}

/** The numbers that hit, in a few words: "7+ or 0 hits". */
export const needed = (need: number) => (need > 9 ? "Only a 0 hits" : need === 9 ? "9 or 0 hits" : `${need}+ or 0 hits`);
/** What a screen reader says of them. */
const said = (dice: Thrown[], done: boolean) => (done ? `Rolled ${dice.map((d) => d.value).join(", ")}` : "Rolling");

/**
 * Thrown over the battlefield: from your own side of the table (`mine`), or from the enemy's. Under them what hits.
 * They come to rest by the message: at the foot of the map (`foot`), where the enemy's have the longer way, or at its head.
 */
export function DiceOnTable({ dice, t, done, mine, foot }: { dice: Thrown[]; t: number; done: boolean; mine: boolean; foot?: boolean }) {
  const mid = (dice.length - 1) / 2;
  const need = dice.every((d) => d.need === dice[0].need) ? dice[0].need : undefined;
  /** The side of the table across the map from the message has the long way. */
  const far = foot ? !mine : mine;
  /** From where a die rolls (px from its place): spread a little, each its own way. */
  const from = (d: Thrown, i: number): [number, number] =>
    mine ? [(i - mid) * -26 - 60 + noise(d.seed) * 50, (far ? 330 : 230) + noise(i + 3) * 60] : [(i - mid) * 30 + 40, (far ? -330 : -230) - noise(i + 3) * 50];
  return (
    <div className="md-throw">
      <span className="md-throw-row" role="img" aria-label={said(dice, done)}>
        {dice.map((d, i) => (
          <RollingDie key={i} die={d} t={t} size={54} from={from(d, i)} />
        ))}
      </span>
      {need !== undefined && <small>{needed(need)}</small>}
    </div>
  );
}

/** Rolling in their place, small: in History on a computer, and for each unit under a Blast. */
export const DiceInPlace = ({ dice, t, done, size }: { dice: Thrown[]; t: number; done: boolean; size: number }) => (
  <span className="md-dice" role="img" aria-label={said(dice, done)}>
    {dice.map((d, i) => (
      <RollingDie key={i} die={d} t={t} size={size} from={[-70, 0]} />
    ))}
  </span>
);
