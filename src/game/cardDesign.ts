import * as React from "react";

/** Only for the proposal: which design the cards have, by data-design on the page and here. */
export type CardDesign = "regels" | "stempels" | "speelkaart" | "actiekaarten";
let design: CardDesign = "speelkaart";
const subs = new Set<() => void>();
export function setCardDesign(d: CardDesign) {
  design = d;
  document.documentElement.dataset.design = d;
  subs.forEach((f) => f());
}
export const useCardDesign = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => design);
