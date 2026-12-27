import * as React from "react";
import { reduceMotion } from "./AttackFx";
import { ATTACK_END } from "./attackAnim";
import { GameState } from "./engine/engine";

/** Whether an attack that came on screen just now still plays out on the map. */
export function useSettling(game: GameState | null): boolean {
  const attack = game?.events.find((e) => e.kind === "attack")?.n ?? 0;
  const seen = React.useRef({ game, attack });
  const [settled, setSettled] = React.useState(attack);
  if (seen.current.attack !== attack) {
    // Not in a battle that was only just opened: its last attack is not played out.
    const fresh = !!game && seen.current.game?.scenarioId === game.scenarioId && game.events[0]?.n === seen.current.game.eventCount + 1 && !reduceMotion();
    seen.current = { game, attack: fresh ? attack : settled };
  }
  seen.current.game = game;
  const waits = seen.current.attack;
  React.useEffect(() => {
    if (waits === settled) return;
    const t = window.setTimeout(() => setSettled(waits), ATTACK_END * 1000);
    return () => window.clearTimeout(t);
  }, [waits, settled]);
  return waits !== settled;
}
