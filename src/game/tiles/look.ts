import * as React from "react";

/**
 * A proposal, not a setting of the game: the hand the tiles of the map are drawn in. "now" is the game as it is; the
 * other two are the proposals of 1 January 2027, which the trial version shows with `?tiles=print` or `?tiles=above`
 * (and `yarn shots --with tiles=print`). What is chosen stays; the others and this switch then go.
 */
export const TILE_LOOKS = { now: "As it is", print: "Woodcut", above: "From above" } as const;
export type TileLook = keyof typeof TILE_LOOKS;

export const isTileLook = (v: unknown): v is TileLook => typeof v === "string" && v in TILE_LOOKS;

let look: TileLook = "now";
const listeners = new Set<() => void>();

export const tileLook = () => look;

export function setTileLook(next: TileLook) {
  look = next;
  for (const l of listeners) l();
}

/** A part of the page that is drawn in another hand than the rest: the sheet that lays them beside each other. */
export const TileLookContext = React.createContext<TileLook | null>(null);

/** The hand to draw tiles in here. */
export function useTileLook(): TileLook {
  const here = React.useContext(TileLookContext);
  const all = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    tileLook,
    tileLook,
  );
  return here ?? all;
}

/** Numbers between 0 and 1 that follow from where a tile lies: the same tile is drawn the same way every time. */
export function dice(x: number, y: number, k = 0): () => number {
  let a = (Math.imul(Math.round(x * 10) + 7919, 73856093) ^ Math.imul(Math.round(y * 10) + 104729, 19349663) ^ Math.imul(k + 1, 83492791)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
