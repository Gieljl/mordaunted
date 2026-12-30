import * as React from "react";
import { reduceMotion } from "./AttackFx";
import { ATTACK_END, lateBy } from "./attackAnim";
import { RAISE_END, raisesBetween } from "./bannerAnim";
import { GameState } from "./engine/engine";
import { mapLook } from "./mapLook";

/** Whether an attack or a banner that came on screen just now still plays out on the map. */
export function useSettling(game: GameState | null): boolean {
  // The latest event that plays out, and until when it does.
  const latest = game?.events.find((e) => e.kind === "attack" || e.kind === "capture");
  const n = latest?.n ?? 0;
  const seen = React.useRef({ game, n, until: 0 });
  const [settled, setSettled] = React.useState(n);
  if (seen.current.n !== n) {
    const was = seen.current.game;
    // Not in a battle that was only just opened: its last order is not played out.
    const fresh = !!game && !!was && was.scenarioId === game.scenarioId && game.events[0]?.n === was.eventCount + 1 && !reduceMotion();
    const now = performance.now();
    const banner = fresh && latest?.kind === "capture" ? raisesBetween(was, game, now)[0] : undefined;
    const plays = fresh && (latest?.kind === "attack" || (!!banner && mapLook().attacks));
    seen.current = { game, n: plays ? n : settled, until: banner ? banner.start + RAISE_END * 1000 : now + (ATTACK_END + (latest?.kind === "attack" ? lateBy([latest]) : 0)) * 1000 };
  }
  seen.current.game = game;
  const { n: waits, until } = seen.current;
  React.useEffect(() => {
    if (waits === settled) return;
    const t = window.setTimeout(() => setSettled(waits), until - performance.now());
    return () => window.clearTimeout(t);
  }, [waits, settled, until]);
  return waits !== settled;
}
