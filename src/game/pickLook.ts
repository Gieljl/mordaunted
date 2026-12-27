import * as React from "react";

/** How the chosen target of an attack stands out on the large hex: proposals, that the trial version switches between. What is not chosen goes, and so does this switch. */
export type PickLook = "lift" | "stamp" | "light";

let look: PickLook = "lift";
const listeners = new Set<() => void>();
export function setPickLook(next: PickLook) {
  look = next;
  for (const l of listeners) l();
}
export const usePickLook = () =>
  React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => look,
    () => look,
  );
