import * as React from "react";
/** The proposal's switch: today's look, or the new one. The stylesheet reads it as data-look="new" on <html>. */
let fresh = true;
const listeners = new Set<() => void>();
export function setFresh(on: boolean) {
  fresh = on;
  if (on) document.documentElement.dataset.look = "new";
  else delete document.documentElement.dataset.look;
  for (const l of listeners) l();
}
export const useFresh = () => React.useSyncExternalStore((cb) => (listeners.add(cb), () => void listeners.delete(cb)), () => fresh);
/** Shown only in today's look. */
export const Old = ({ children }: { children: React.ReactNode }) => (useFresh() ? null : (children as React.ReactElement));

/** The ground behind an emblem on the start cards. */
export type Design = "vlak" | "houtsnede" | "landschap" | "wapen";
export const isFresh = () => fresh;

/** Four ways to turn the timeline and the log on or off: buttons on the map, buttons under the order, a grip, or one button with a menu. */
export type Variant = "1" | "2" | "3" | "4";
let variant: Variant = "1";
export const setVariant = (v: Variant) => {
  variant = v;
  setFresh(true);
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
  for (const l of listeners) l();
};
export const useBackView = () => React.useSyncExternalStore(subscribe, () => view);
