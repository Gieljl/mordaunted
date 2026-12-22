import * as React from "react";

/**
 * Where the draw and the discard pile lie on the battle screen: the player's
 * choice on this device, kept in localStorage. "hand": one above the other,
 * left of the hand (the default); "map": on the lower left corner of the map;
 * "bar": in a bar above the hand, with signs of what was discarded.
 */
export type PileStyle = "hand" | "map" | "bar";
export const PILE_STYLES: PileStyle[] = ["hand", "map", "bar"];

const KEY = "mordaunted:piles";

function load(): PileStyle {
  try {
    const v = localStorage.getItem(KEY);
    return v === "map" || v === "bar" ? v : "hand";
  } catch {
    return "hand";
  }
}

let style: PileStyle = typeof localStorage === "undefined" ? "hand" : load();
const listeners = new Set<() => void>();

export const pileStyle = () => style;

export function setPileStyle(next: PileStyle) {
  style = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const l of listeners) l();
}

/** The player's place for the piles, kept up to date in a component. */
export function usePileStyle(): PileStyle {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    pileStyle,
    pileStyle,
  );
}
