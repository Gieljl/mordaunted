// The proposals for the dice (trial version only): which one is on.
export type DiceLook = "now" | "field" | "tray" | "ruler";
let look: DiceLook = "now";
export const diceLook = () => look;
export const setDiceLook = (l: DiceLook) => void (look = l);
