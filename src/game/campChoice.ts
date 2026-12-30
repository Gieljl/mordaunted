// The camp remembers what the last battle on this device was started with, so that the next one is one tap away.
// The level, the army against the computer (opponent.ts), the control rule and the Reinforcements (their pickers)
// have a place of their own.

import { Side } from "./engine/data";
import { SCENARIOS } from "./world";
import type { Clock } from "./online";

const KEY = "mordaunted:camp";

export interface CampChoice {
  scenario: string;
  /** A skirmish: against the computer, or two players on this device. */
  opponent: "ai" | "hotseat";
  /** Online: the time for a turn, the army, and whether anyone may take the battle. */
  clock: Clock;
  side: Side | "random";
  open: boolean;
}

/** What was picked for the last battle. Anything this version does not know is as it is on a new device. */
export function storedCampChoice(): CampChoice {
  let kept: Partial<Record<keyof CampChoice, unknown>> = {};
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
  } catch {
    /* no storage, or something else in it */
  }
  return {
    scenario: (SCENARIOS.find((s) => s.id === kept.scenario) ?? SCENARIOS.find((s) => s.status === "tested") ?? SCENARIOS[0]).id,
    opponent: kept.opponent === "hotseat" ? "hotseat" : "ai",
    clock: kept.clock === "async" ? "async" : "realtime",
    side: kept.side === 0 || kept.side === 1 ? kept.side : "random",
    open: kept.open === true,
  };
}

export function storeCampChoice(choice: CampChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    /* not remembered: the next battle starts from the defaults */
  }
}
