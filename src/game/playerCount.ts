// The number of players on the homepage: once a day, a device with a battle on
// screen tells the server that it plays, and on which day it was counted
// before. That day is all that is kept on the device and all that is sent:
// nothing in it tells one player from another (server/src/active.ts).

import { SERVER } from "./online";

const KEY = "mordaunted:counted";
/** The day this was last tried: no second report while the first is on its way, or without a connection. */
let tried = "";

/** Called whenever something happens in a battle on screen. */
export function countPlayer(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (!SERVER || tried === today) return;
  tried = today;
  try {
    const last = localStorage.getItem(KEY);
    if (last === today) return;
    // A device that keeps nothing would count as a new player every time.
    localStorage.setItem(KEY, last ?? "");
    void fetch(`${SERVER}/stats/player`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ last: last || null }), keepalive: true })
      .then(async (res) => {
        // The server's day, not that of a phone whose clock is wrong.
        if (res.ok) localStorage.setItem(KEY, ((await res.json()) as { day: string }).day);
      })
      .catch(() => undefined);
  } catch {
    /* no storage, or no fetch (tests) */
  }
}
