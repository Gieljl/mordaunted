// How busy the game is: the battles in progress, and the players and battles
// of the last 7 days, from the server (GET /active, server/src/active.ts).

import type { Active } from "../../server/src/active";
import { SERVER } from "../game/online";

/** A lower number is left out: it would make the game look deserted. */
export const SHOWN_FROM = { running: 3, week: 10 };

const whole = new Intl.NumberFormat("en-GB");

/** What the homepage says, each null when there is nothing to boast of. */
export interface ActiveLines {
  now: string | null;
  week: string | null;
}

export function activeLines({ players, battles, running }: Active): ActiveLines {
  const week = [
    { n: players ?? 0, of: "players" },
    { n: battles, of: "battles" },
  ].filter(({ n }) => n >= SHOWN_FROM.week);
  return {
    now: running >= SHOWN_FROM.running ? `${whole.format(running)} battles in progress` : null,
    week: week.length ? `${week.map(({ n, of }) => `${whole.format(n)} ${of}`).join(" and ")} in the last 7 days` : null,
  };
}

/** Null without a server or a connection, and from a server that does not count yet: the homepage does without. */
export async function askActive(): Promise<ActiveLines | null> {
  if (!SERVER) return null;
  try {
    const res = await fetch(`${SERVER}/active`);
    return res.ok ? activeLines((await res.json()) as Active) : null;
  } catch {
    return null;
  }
}
