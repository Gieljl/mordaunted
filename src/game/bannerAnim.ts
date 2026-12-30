// What a banner being raised looks like at each moment: the old one comes down,
// a pole goes up, the new one is hoisted, large, and then goes to its place on
// the hex. The score follows it: the side that loses the objective as the old
// one is down, the side that raises as the new one is up. Plain numbers in map
// units, the same for the flat map (BannerFx.tsx) and the 3D table (table3d.ts),
// as returnAnim.ts does for units.

import * as React from "react";
import type { Side } from "./engine/data";
import type { GameState } from "./engine/engine";
import { clamp, ease, fightBetween, gentle } from "./attackAnim";
import { holdFor } from "./offBoard";
import { RETURN_LENGTH } from "./returnAnim";

/** The old banner is down; the new one is up; all lies still again (seconds). */
export const [RAISE_DOWN, RAISE_UP, RAISE_LENGTH] = [0.3, 0.9, 1.65];
/** After this long the last banner of a battle was seen, with its score, and the outcome can come (seconds). */
export const RAISE_END = 2.2;
/** An objective worth more counts on, a point at a time. */
const POINT = 0.18;
/** Banners raised since the position before (online, a few orders at once) follow each other by this much. */
const STAGGER = 0.3;

/** How much larger the banner is while it flies, and how high it goes: less near the top of the map. */
export const FLIES = 2.6;
const HIGH = 34;
export const liftAt = (y: number) => Math.min(HIGH, y - 28);

export interface Raise {
  hex: number;
  /** Whose banner was there. */
  from: Side | undefined;
  to: Side;
  /** When it begins (performance.now()). */
  start: number;
}

export const raiseTime = (r: Raise, now = performance.now()) => (now - r.start) / 1000;
export const raiseEnds = (r: Raise) => r.start + RAISE_LENGTH * 1000;

export interface RaiseFrame {
  /** The old banner: how far it has come down (0 to 1). */
  old: number;
  /** How much of the pole stands (0 to 1). */
  pole: number;
  /** The new banner: how high over its place (1 at the top), how large, and how much of it is seen. */
  up: number;
  size: number;
  shows: number;
  /** How far it is on its way from the pole to its place on the hex (0 to 1). */
  home: number;
  /** How hard it waves, and where in a wave it is. */
  wave: number;
  phase: number;
}

/** The banner t seconds after the order. */
export function raiseFrame(t: number): RaiseFrame {
  /** Part of the way from a to b. */
  const part = (a: number, b: number) => clamp((t - a) / (b - a));
  const hoist = gentle(part(RAISE_DOWN - 0.08, RAISE_UP));
  const home = gentle(part(1.25, RAISE_LENGTH));
  return {
    old: part(0, RAISE_DOWN),
    pole: ease(part(0, RAISE_DOWN)) * (1 - gentle(part(1.2, RAISE_LENGTH - 0.1))),
    up: hoist * (1 - home),
    size: 1 + (FLIES - 1) * ease(part(RAISE_DOWN - 0.08, RAISE_UP)) * (1 - home),
    shows: part(RAISE_DOWN - 0.08, RAISE_DOWN + 0.04),
    home,
    wave: (1 - home) * (1.1 + 1.1 * Math.sin(part(RAISE_DOWN, RAISE_UP + 0.25) * Math.PI)),
    phase: t * 10,
  };
}

/** The cloth of a banner, 12 wide and 15 high round its middle, waving: more towards the end that hangs free. */
export function cloth(wave: number, phase: number): string {
  const sway = (y: number) => (wave * Math.sin(phase - y * 0.32) * (y + 7.5)) / 15;
  const at = (x: number, y: number) => `${(x + sway(y)).toFixed(2)} ${y.toFixed(2)}`;
  const down = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5];
  return `M${down.map((y) => at(6, y)).join("L")}L${at(0, 3.6)}L${[...down].reverse().map((y) => at(-6, y)).join("L")}Z`;
}

/** The banners that fly now where before there was none, or the other side's. A unit that came back to the board for it lands first. */
export function raisesBetween(before: GameState, now: GameState, start: number): Raise[] {
  if (before.scenarioId !== now.scenarioId || now.eventCount < before.eventCount) return [];
  return Object.entries(now.flags)
    .filter(([hex, side]) => before.flags[Number(hex)] !== side)
    .map(([key, side], i) => {
      const hex = Number(key);
      const lands = now.units.some((u) => u.side === side && u.hex === hex && before.units.some((b) => b.side === side && b.id === u.id && b.hex < 0));
      return { hex, from: before.flags[hex], to: side, start: start + (i * STAGGER + (lands ? RETURN_LENGTH : 0)) * 1000 };
    });
}

/**
 * The banners being raised in the position shown. `previous` as in usePlayback:
 * in History, the position before this one.
 */
export function useRaises(state: GameState, shown: GameState, on: boolean, previous?: GameState | null): Raise[] {
  const analyse = previous !== undefined;
  const seen = React.useRef<{ state: GameState; shown: GameState; analyse: boolean; raises: Raise[] } | null>(null);
  const was = seen.current;
  const now = performance.now();
  if (!was || was.shown !== shown || was.state !== state || was.analyse !== analyse) {
    let raises: Raise[] = [];
    if (on && was && analyse) raises = was.analyse && was.state === state ? was.raises : previous ? raisesBetween(previous, state, now) : [];
    else if (on && was && !was.analyse) raises = [...was.raises.filter((r) => raiseEnds(r) > now && shown.flags[r.hex] === r.to), ...raisesBetween(was.shown, shown, now)];
    seen.current = { state, shown, analyse, raises };
  }
  const { raises } = seen.current!;
  const [, done] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!raises.length) return;
    const timers = raises.map((r) => window.setTimeout(done, Math.max(0, raiseEnds(r) - performance.now()) + 5));
    return () => timers.forEach(window.clearTimeout);
  }, [raises]);
  const busy = raises.filter((r) => raiseEnds(r) > performance.now());
  const key = busy.map((r) => r.hex).join();
  // The list only changes with its banners.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useMemo(() => busy, [raises, key]);
}

type Points = [number, number];
/** The score on its way from one position to the next, with the banner that brings it. */
export interface Count {
  start: number;
  from: Points;
  to: Points;
}

/** The score t seconds after the order: down as the old banner is down, then up, a point at a time. */
export function pointsAt({ from, to }: Count, t: number): Points {
  const one = (side: Side) => {
    if (to[side] <= from[side]) return t < RAISE_DOWN ? from[side] : to[side];
    return t < RAISE_UP ? from[side] : Math.min(to[side], from[side] + 1 + Math.floor((t - RAISE_UP) / POINT));
  };
  return [one(0), one(1)];
}
const counted = ({ from, to }: Count) => RAISE_UP + POINT * Math.max(0, to[0] - from[0], to[1] - from[1]);

const pointsOf = (s: GameState): Points => [s.players[0].vp, s.players[1].vp];

/** The score to show, and which of the two just changed with a banner: that number goes along with it. */
export function useScore(state: GameState | null, on: boolean, previous?: GameState | null): { points: Points; counts: [boolean, boolean] } {
  const analyse = previous !== undefined;
  const seen = React.useRef<{ state: GameState | null; analyse: boolean; count: Count | null }>({ state: null, analyse: false, count: null });
  const was = seen.current;
  if (was.state !== state || was.analyse !== analyse) {
    const here = was.analyse === analyse ? was.state : null;
    // The same position once more (an online battle asks for it regularly) lets the score count on.
    const same = !!here && !!state && here.scenarioId === state.scenarioId && here.eventCount === state.eventCount;
    const before = analyse ? (was.state ? previous : null) : here;
    let count: Count | null = null;
    if (same) count = was.count;
    else if (on && state && before) {
      const now = performance.now();
      const fight = fightBetween(before, state, now);
      // The map shows what follows on an attack once its dice lie still.
      const [first] = raisesBetween(before, state, fight ? fight.start + holdFor(fight) * 1000 : now);
      if (first) count = { start: first.start, from: pointsOf(before), to: pointsOf(state) };
      else if (was.count && pointsOf(state).join() === was.count.to.join()) count = was.count;
    }
    seen.current = { state, analyse, count };
  }
  const { count } = seen.current;
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!count) return;
    const steps = [RAISE_DOWN];
    for (let t = RAISE_UP; t <= counted(count) + 0.001; t += POINT) steps.push(t);
    const timers = [...steps, counted(count) + 0.4].map((t) => window.setTimeout(tick, Math.max(0, count.start + t * 1000 - performance.now()) + 5));
    return () => timers.forEach(window.clearTimeout);
  }, [count]);
  const still: [boolean, boolean] = [false, false];
  if (!state) return { points: [0, 0], counts: still };
  const t = count ? (performance.now() - count.start) / 1000 : Infinity;
  if (!count || t >= counted(count) + 0.4) return { points: pointsOf(state), counts: still };
  const points = pointsAt(count, t);
  return { points, counts: [points[0] !== count.from[0], points[1] !== count.from[1]] };
}
