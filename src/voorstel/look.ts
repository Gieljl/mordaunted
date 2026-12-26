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

/** Four timelines under the map: ticks, units, points, or the rounds alone. */
export type Variant = "b1" | "b2" | "b3" | "b4";
let variant: Variant = "b1";
export const setVariant = (v: Variant) => {
  variant = v;
  setFresh(true);
};
export const useVariant = () => React.useSyncExternalStore((cb) => (listeners.add(cb), () => void listeners.delete(cb)), () => variant);
