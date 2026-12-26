import * as React from "react";
/** De toasts van nu, of een van de voorstellen. */
export type Look = "nu" | "kop" | "zin" | "gewicht";
let look: Look = "kop";
const subs = new Set<() => void>();
export const setLook = (l: Look) => {
  look = l;
  subs.forEach((f) => f());
};
export const useLook = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => look);
