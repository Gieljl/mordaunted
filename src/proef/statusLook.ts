import * as React from "react";
/** De statusbalk van nu, of een van de voorstellen. */
export type StatusLook = "nu" | "stempel" | "scorebord" | "spoor" | "hand";
let look: StatusLook = "stempel";
const subs = new Set<() => void>();
export const setStatusLook = (l: StatusLook) => {
  look = l;
  subs.forEach((f) => f());
};
export const useStatusLook = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => look);
