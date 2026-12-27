import * as React from "react";
import { hexInWords } from "./HexPicks";
import { hexCenter, turnedMap } from "./MapView";
import { Scenario } from "./engine/data";
import { GameState } from "./engine/engine";

const WAYS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The hex one step further as the map lies: beside it, or in the row above or below, as near as can be to the column `x` it began in. */
export function hexBeyond(sc: Scenario, hex: number, key: string, x: number): number | null {
  const [dx, dy] = WAYS[key];
  const at = hexCenter(sc, hex);
  let best: { hex: number; off: number } | null = null;
  sc.terrain.forEach((terrain, to) => {
    if (!terrain || to === hex) return;
    const c = hexCenter(sc, to);
    const ahead = dx ? (c.x - at.x) * dx : (c.y - at.y) * dy;
    // Along a row only that row; up and down the nearest row that has a hex, there the one nearest to the column.
    if (ahead < 1 || (dx && Math.abs(c.y - at.y) > 1)) return;
    const off = dx ? ahead : Math.round(ahead) * 1000 + Math.abs(c.x - x);
    if (!best || off < best.off) best = { hex: to, off };
  });
  return (best as { hex: number } | null)?.hex ?? null;
}

/**
 * Looking at the map with the keyboard: it is one stop of the Tab key, and the arrow keys there go from hex to hex.
 * What is on the hex shows in its note, as after a tap, and is read out.
 */
export function MapKeys({ sc, state, at, start, turned, onLook }: {
  sc: Scenario;
  state: GameState;
  /** The hex being looked at. */
  at: number | null;
  /** The hex to begin at. */
  start: number;
  /** The map is turned round. */
  turned: boolean;
  onLook: (hex: number) => void;
}) {
  const drawn = turned ? turnedMap(sc) : sc;
  const column = React.useRef<number | null>(null);
  return (
    <div
      className="md-map-keys"
      role="application"
      aria-label="Battlefield. The arrow keys go from hex to hex"
      tabIndex={0}
      onBlur={() => (column.current = null)}
      onKeyDown={(e) => {
        if (!(e.key in WAYS) || e.ctrlKey || e.metaKey || e.altKey) return;
        // In History the arrows step through the battle everywhere but here.
        e.preventDefault();
        if (at === null) return onLook(start);
        if (WAYS[e.key][0]) column.current = null;
        else column.current ??= hexCenter(drawn, at).x;
        const to = hexBeyond(drawn, at, e.key, column.current ?? 0);
        if (to !== null) onLook(to);
      }}
    >
      <span className="md-sr" aria-live="polite">{at !== null && hexInWords(sc, state, at)}</span>
    </div>
  );
}
