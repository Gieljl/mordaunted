import * as React from "react";
/** De toasts van nu, of het voorstel. */
export type Look = "nu" | "stempel";
let look: Look = "stempel";
const subs = new Set<() => void>();
export const setLook = (l: Look) => {
  look = l;
  subs.forEach((f) => f());
};
export const useLook = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => look);
