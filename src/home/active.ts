// How busy the game is: the players and battles of the last 7 days, from the
// server (GET /active, server/src/active.ts).

import type { Active } from "../../server/src/active";
import { SERVER } from "../game/online";

/** A lower number is left out: it would make the game look deserted. */
export const SHOWN_FROM = 10;

const whole = new Intl.NumberFormat("en-GB");

/** What the homepage says, or null when there is nothing to boast of. */
export function activeLine({ players, battles }: Active): string | null {
  const parts = [
    { n: players ?? 0, of: "players" },
    { n: battles, of: "battles" },
  ].filter(({ n }) => n >= SHOWN_FROM);
  return parts.length ? `${parts.map(({ n, of }) => `${whole.format(n)} ${of}`).join(" and ")} in the last 7 days` : null;
}

/** Null too without a server or a connection, and from a server that does not count yet: the homepage does without. */
export async function askActive(): Promise<string | null> {
  if (!SERVER) return null;
  try {
    const res = await fetch(`${SERVER}/active`);
    return res.ok ? activeLine((await res.json()) as Active) : null;
  } catch {
    return null;
  }
}
