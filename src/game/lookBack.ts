import * as React from "react";

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));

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
