import * as React from "react";

/**
 * The hand the tiles of the map are drawn in: the player's choice on this device (Settings, Look, Tiles), kept in
 * localStorage. "above": everything seen from above, as a model on the table, which everyone starts with; "print": a
 * woodcut, with the ground seen from above and what stands on it upright. The owner chose both on 1 January 2027. It
 * is only a drawing: the engine, saved battles and the server know nothing of it.
 */
export const TILE_LOOKS = { above: "From above", print: "Woodcut" } as const;
export type TileLook = keyof typeof TILE_LOOKS;

export const isTileLook = (v: unknown): v is TileLook => v === "above" || v === "print";

const KEY = "mordaunted:tiles";

function load(): TileLook {
  try {
    const kept = localStorage.getItem(KEY);
    return isTileLook(kept) ? kept : "above";
  } catch {
    return "above";
  }
}

let look: TileLook = typeof localStorage === "undefined" ? "above" : load();
const listeners = new Set<() => void>();

export const tileLook = () => look;

export function setTileLook(next: TileLook) {
  look = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const l of listeners) l();
}

/** A part of the page that is drawn in another hand than the rest: a choice that shows what it chooses, the sheet that lays both beside each other. */
export const TileLookContext = React.createContext<TileLook | null>(null);

/** The hand to draw tiles in here, kept up to date in a component. */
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
