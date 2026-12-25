// What a unit coming back to the board looks like at each moment, in three
// styles. Plain numbers in map units, the same for the flat map (ReturnFx.tsx)
// and the 3D table (table3d.ts), as attackAnim.ts does for attacks.

import * as React from "react";
import type { Side, UnitId } from "./engine/data";
import type { GameState } from "./engine/engine";
import { Fight, Pt, clamp, ease, gentle, unitKey } from "./attackAnim";

/**
 * "camp": it marches out of its camp mark; "drop": it is put down on the board
 * from above; "card": its card comes up, turns over and is the counter.
 */
export type ReturnStyle = "camp" | "drop" | "card";
/** How long each takes (seconds). */
export const RETURN_LENGTH: Record<ReturnStyle, number> = { camp: 1.2, drop: 0.95, card: 1.65 };
/** A unit that attacks at once is back before its own weapon flies: then it all goes faster. */
const HURRY = 0.4;
/** Units that come back together follow each other by this much. */
const STAGGER = 0.28;

let style: ReturnStyle = "camp";
export const setReturnStyle = (next: ReturnStyle) => void (style = next);

export interface Return {
  side: Side;
  id: UnitId;
  /** The hex it comes back on, also when it marched on in the same action. */
  hex: number;
  style: ReturnStyle;
  /** When it begins (performance.now()), and how much faster than usual it goes. */
  start: number;
  rate: number;
}
/** A return with its places on the map: where the unit ends up, and its camp mark. */
export interface Arrival extends Return {
  at: Pt;
  /** How large it is there: smaller on a crowded hex. */
  scale: number;
  camp: Pt;
}

export const returnTime = (r: Return, now = performance.now()) => ((now - r.start) / 1000) * r.rate;
export const returnEnds = (r: Return) => r.start + (RETURN_LENGTH[r.style] * 1000) / r.rate;

export interface ReturnFrame {
  /** The counter: how far from its place, how high, how large, tipped (degrees) and turned over (0 edge on, 1 face up). */
  dx: number;
  dy: number;
  h: number;
  size: number;
  tilt: number;
  face: number;
  seen: boolean;
  /** Firelight at the camp, 0 to 1. */
  glow: number;
  /** Dust where it lands, and at its heels: 0 to 1 while it lasts. */
  dust: number;
  puffs: (Pt & { r: number; opacity: number })[];
  card: { dy: number; h: number; size: number; face: number; opacity: number } | null;
}

/** The return `r` at t seconds; `way` is how far the camp mark lies from the unit's place. */
export function returnFrame(kind: ReturnStyle, t: number, way: Pt): ReturnFrame {
  const f: ReturnFrame = { dx: 0, dy: 0, h: 0, size: 1, tilt: 0, face: 1, seen: true, glow: 0, dust: 0, puffs: [], card: null };
  if (kind === "camp") {
    f.glow = Math.sin(clamp(t / 0.95) * Math.PI);
    f.seen = t > 0.22;
    const p = clamp((t - 0.22) / 0.78);
    const q = gentle(p);
    Object.assign(f, { dx: way.x * (1 - q), dy: way.y * (1 - q), size: 0.25 + 0.75 * ease(p) });
    // Three steps, each a hop that leans the other way.
    const step = Math.sin(p * 3 * Math.PI);
    f.h = Math.abs(step) * 7;
    f.tilt = step * 9;
    for (const [i, at] of [0.34, 0.67, 1].entries()) {
      const u = (t - 0.22 - at * 0.78) / 0.3;
      if (u <= 0 || u >= 1) continue;
      const g = 1 - gentle(at);
      for (const s of [-1, 1]) f.puffs.push({ x: way.x * g + s * (9 + 9 * u), y: way.y * g + 13 + i, r: 2.5 + 4 * u, opacity: 0.8 * (1 - u) });
    }
  } else if (kind === "drop") {
    const [land, second, still] = [0.36, 0.6, 0.74];
    const arc = (a: number, b: number, high: number) => high * 4 * ((t - a) / (b - a)) * (1 - (t - a) / (b - a));
    f.h = t < land ? 125 * (1 - (t / land) ** 2) : t < second ? arc(land, second, 15) : t < still ? arc(second, still, 4) : 0;
    f.tilt = t < land ? -16 * (1 - t / land) : t < second ? 5 * Math.sin(((t - land) / (second - land)) * Math.PI) : 0;
    f.dust = clamp((t - land) / 0.5);
  } else {
    const [up, turn, over, land] = [0.32, 0.86, 1.14, 1.34];
    const high = 34;
    if (t < (turn + over) / 2) {
      const g = ease(clamp(t / up));
      f.seen = false;
      f.card = { dy: 46 * (1 - g), h: high * g + 2 * Math.sin(t * 5), size: 0.35 + 1.05 * g, face: t < turn ? 1 : Math.cos(((t - turn) / (over - turn)) * Math.PI), opacity: clamp(t / 0.14) };
    } else if (t < over) Object.assign(f, { h: high, face: -Math.cos(((t - turn) / (over - turn)) * Math.PI), size: 1.15 });
    else {
      const p = clamp((t - over) / (land - over));
      Object.assign(f, { h: high * (1 - p * p), size: 1.15 - 0.15 * p });
    }
    f.dust = clamp((t - land) / 0.3);
  }
  return f;
}

/** Units on the board now that were off it before. */
function fresh(before: GameState, now: GameState, fight: Fight | null): Return[] {
  if (before.scenarioId !== now.scenarioId || now.eventCount < before.eventCount) return [];
  const off = new Set(before.units.filter((u) => u.hex < 0).map((u) => unitKey(u.side, u.id)));
  const time = performance.now();
  return now.units
    .filter((u) => u.hex >= 0 && off.has(unitKey(u.side, u.id)))
    .map((u, i) => {
      const moved = now.events.find((e) => e.kind === "move" && e.side === u.side && e.unit === u.id);
      const attacks = !!fight && fight.events[0].unit === u.id && fight.events[0].side === u.side;
      return { side: u.side, id: u.id, hex: moved?.kind === "move" ? moved.from : u.hex, style, start: time + i * STAGGER * 1000, rate: attacks ? RETURN_LENGTH[style] / HURRY : 1 };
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
    if (on && was && analyse) returns = was.analyse && was.state === state ? was.returns : previous ? fresh(previous, shown, fight) : [];
    else if (on && was && !was.analyse) returns = [...was.returns.filter((r) => returnEnds(r) > performance.now() && shown.units.some((u) => u.side === r.side && u.id === r.id && u.hex >= 0)), ...fresh(was.shown, shown, fight)];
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
