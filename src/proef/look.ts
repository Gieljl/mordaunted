import * as React from "react";
/** De toasts van nu, of een van de voorstellen. */
export type Look = "nu" | "strook" | "naam" | "vak" | "stapel";
let look: Look = "strook";
const subs = new Set<() => void>();
export const setLook = (l: Look) => {
  look = l;
  subs.forEach((f) => f());
};
export const useLook = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => look);
