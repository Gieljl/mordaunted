import * as React from "react";

/**
 * How camp marks look on the map: the player's choice on this device, kept
 * in localStorage. All three are small squares, so they take the same room
 * on a hex. "light": a parchment square with the tent and the company's
 * letter on its corner (the default); "solid": the square in the side's
 * colour; "letter": the company's letter itself, no tent.
 */
export type CampStyle = "light" | "solid" | "letter";
export const CAMP_STYLES: CampStyle[] = ["light", "solid", "letter"];

const KEY = "mordaunted:camps";

function load(): CampStyle {
  try {
    const v = localStorage.getItem(KEY);
    return v === "solid" || v === "letter" ? v : "light";
  } catch {
    return "light";
  }
}

let style: CampStyle = typeof localStorage === "undefined" ? "light" : load();
const listeners = new Set<() => void>();

export const campStyle = () => style;

export function setCampStyle(next: CampStyle) {
  style = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const l of listeners) l();
}

/** The player's camp mark style, kept up to date in a component. */
export function useCampStyle(): CampStyle {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    campStyle,
    campStyle,
  );
}
