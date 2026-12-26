import * as React from "react";

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** Four ways to turn the timeline and the log on or off: buttons on the map, buttons under the order, a grip, or one button with a menu. */
export type Variant = "1" | "2" | "3" | "4";
let variant: Variant = "1";
export const setVariant = (v: Variant) => {
  variant = v;
  tell();
};
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));
export const useVariant = () => React.useSyncExternalStore(subscribe, () => variant);

/** What stands under the map while looking back; both off until the player turns them on, and then remembered. */
export interface View {
  time: boolean;
  log: boolean;
}
const KEY = "mordaunted:look-back";
let view: View = { time: false, log: false };
try {
  view = { ...view, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
} catch {
  /* no storage: both off */
}
export const setBackView = (change: Partial<View>) => {
  view = { ...view, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    /* no storage: until the page closes */
  }
  tell();
};
export const useBackView = () => React.useSyncExternalStore(subscribe, () => view);
