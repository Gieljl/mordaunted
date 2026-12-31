// What a unit coming back to the board looks like at each moment: it is put
// down from above, bounces and throws up dust. Plain numbers in map units, the
// same for the flat map (ReturnFx.tsx) and the 3D table (table3d.ts), as
// attackAnim.ts does for attacks.

import * as React from "react";
import type { Side, UnitId } from "./engine/data";
import type { GameState } from "./engine/engine";
import { Fight, Pt, clamp, unitKey } from "./attackAnim";

/** How long it takes (seconds). */
export const RETURN_LENGTH = 0.95;
/** A unit that attacks at once is back before its own weapon flies: then it all goes faster. */
const HURRY = 0.4;
/** Units that come back together follow each other by this much. */
const STAGGER = 0.28;

export interface Return {
  side: Side;
  id: UnitId;
  /** The hex it comes back on, also when it marched on in the same action. */
  hex: number;
  /** When it begins (performance.now()), and how much faster than usual it goes. */
  start: number;
  rate: number;
}
/** A return with its place on the map, and how large the unit is there: smaller on a crowded hex. */
export interface Arrival extends Return {
  at: Pt;
  scale: number;
}

export const returnTime = (r: Return, now = performance.now()) => ((now - r.start) / 1000) * r.rate;
export const returnEnds = (r: Return) => r.start + (RETURN_LENGTH * 1000) / r.rate;

/** When it lands, comes down from its bounce, and lies still (seconds). */
export const [LAND, SECOND, STILL] = [0.36, 0.6, 0.74];
/** From this high it falls. */
const HIGH = 125;

/** The unit t seconds into its return: how high, how far tipped (degrees), and the dust it throws up (0 to 1 while it lasts). */
export function returnFrame(t: number): { h: number; tilt: number; dust: number } {
  /** Part of the way from a to b. */
  const part = (a: number, b: number) => clamp((t - a) / (b - a));
  const bounce = (p: number, high: number) => high * 4 * p * (1 - p);
  const fall = part(0, LAND);
  return {
    h: fall < 1 ? HIGH * (1 - fall ** 2) : bounce(part(LAND, SECOND), 15) + bounce(part(SECOND, STILL), 4),
    tilt: fall < 1 ? -16 * (1 - fall) : 5 * Math.sin(part(LAND, SECOND) * Math.PI),
    dust: part(LAND, LAND + 0.5),
  };
}

/** Units on the board now that were off it before. */
export function returnsBetween(before: GameState, now: GameState, fight: Pick<Fight, "events"> | null): Return[] {
  if (before.scenarioId !== now.scenarioId || now.eventCount < before.eventCount) return [];
  const off = new Set(before.units.filter((u) => u.hex < 0).map((u) => unitKey(u.side, u.id)));
  const time = performance.now();
  return now.units
    .filter((u) => u.hex >= 0 && off.has(unitKey(u.side, u.id)))
    .map((u, i) => {
      const moved = now.events.find((e) => e.kind === "move" && e.side === u.side && e.unit === u.id);
      const attacks = !!fight && fight.events[0].unit === u.id && fight.events[0].side === u.side;
      return { side: u.side, id: u.id, hex: moved?.kind === "move" ? moved.from : u.hex, start: time + i * STAGGER * 1000, rate: attacks ? RETURN_LENGTH / HURRY : 1 };
    });
}

/**
 * The units coming back to the board in the position shown, and that position
 * with each of them still in its camp until it is back: only then it marches on.
 * `previous` as in usePlayback: in Analyse, the position before this one.
 */
export function useReturns(state: GameState, shown: GameState, fight: Fight | null, on: boolean, previous?: GameState | null): { shown: GameState; returns: Return[] } {
  const analyse = previous !== undefined;
  const seen = React.useRef<{ state: GameState; shown: GameState; analyse: boolean; returns: Return[] } | null>(null);
  const was = seen.current;
  if (!was || was.shown !== shown || was.state !== state || was.analyse !== analyse) {
    let returns: Return[] = [];
    if (on && was && analyse) returns = was.analyse && was.state === state ? was.returns : previous ? returnsBetween(previous, shown, fight) : [];
    else if (on && was && !was.analyse) returns = [...was.returns.filter((r) => returnEnds(r) > performance.now() && shown.units.some((u) => u.side === r.side && u.id === r.id && u.hex >= 0)), ...returnsBetween(was.shown, shown, fight)];
    seen.current = { state, shown, analyse, returns };
  }
  const { returns } = seen.current!;
  const [, done] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!returns.length) return;
    const timers = returns.map((r) => window.setTimeout(done, Math.max(0, returnEnds(r) - performance.now()) + 5));
    return () => timers.forEach(window.clearTimeout);
  }, [returns]);
  const busy = returns.filter((r) => returnEnds(r) > performance.now());
  const key = busy.map((r) => unitKey(r.side, r.id)).join();
  return React.useMemo(() => {
    const away = busy.filter((r) => shown.units.some((u) => u.side === r.side && u.id === r.id && u.hex !== r.hex));
    if (!away.length) return { shown, returns: busy };
    return { returns: busy, shown: { ...shown, units: shown.units.map((u) => ({ ...u, hex: away.find((r) => r.side === u.side && r.id === u.id)?.hex ?? u.hex })) } };
    // The list only changes with its units, or with the position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, returns, key]);
}
