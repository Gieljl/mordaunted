import * as React from "react";

/** Only for the proposal: how the pictures on the cards are printed, by data-style on the page and here. */
export type CardStyle = "nu" | "vlak" | "toon" | "inkt";
let style: CardStyle = "vlak";
const subs = new Set<() => void>();
export function setCardStyle(s: CardStyle) {
  style = s;
  document.documentElement.dataset.style = s;
  subs.forEach((f) => f());
}
export const useCardStyle = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => style);
