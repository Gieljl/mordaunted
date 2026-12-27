// Against the computer: its level and the side the player leads, as last picked on this device.

import { DEFAULT_LEVEL, Level, isLevel } from "./ai/index";
import { Side } from "./engine/data";

/** The side led against the computer the last time, offered again. */
export const ARMY_KEY = "mordaunted:army";
export const storedArmy = (): Side | "random" => {
  try {
    const raw = localStorage.getItem(ARMY_KEY);
    return raw === "1" ? 1 : raw === "random" ? "random" : 0;
  } catch {
    return 0;
  }
};

/** The levels of the computer opponent, easiest first, as the player picks them. */
export const LEVEL_ORDER: Level[] = ["recruit", "veteran", "commander"];
export const LEVEL_INFO: Record<Level, { name: string; note: string }> = {
  recruit: { name: "Recruit", note: "It looks only a short way ahead, often picks a lesser order and grows rash as the battle goes on: for your first battles." },
  veteran: { name: "Veteran", note: "A fair fight: it knows the goal and plays well, but not without mistakes." },
  commander: { name: "Commander", note: "Full strength: it plans each turn to the end and always gives the best order it sees." },
};
/** The level a battle against the computer is played at: the one it was started at (older battles: the default). */
export const levelOf = (saved: { ai?: string } | null | undefined): Level => (isLevel(saved?.ai) ? saved.ai : DEFAULT_LEVEL);

export const LEVEL_KEY = "mordaunted:level";
/** The level last picked on this device, for the next battle. */
export function storedLevel(): Level {
  try {
    const level = localStorage.getItem(LEVEL_KEY);
    return isLevel(level) ? level : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}
