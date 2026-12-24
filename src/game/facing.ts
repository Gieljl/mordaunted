import { Scenario, Side, UNIT_IDS, setupOf } from "./engine/data";
import { hexCenter } from "./MapView";

/**
 * Which way up the battlefield lies on screen. Every battlefield is drawn with
 * the north at the top. A side that starts in the north would play down the
 * screen: for that side the map is turned half round, so that everyone plays
 * up the screen, away from themselves, as at a real table.
 */

/** The middle of a side's units as they start, on the map with the north at the top. */
const startOf = (sc: Scenario, side: Side) => {
  const { starts } = setupOf(sc, side);
  const at = UNIT_IDS.map((id) => starts[id]).filter((hex) => hex >= 0).map((hex) => hexCenter(sc, hex));
  const mean = (k: "x" | "y") => at.reduce((sum, p) => sum + p[k], 0) / Math.max(1, at.length);
  return { x: mean("x"), y: mean("y") };
};

/** This side starts north of the enemy; false where they face each other from the west and the east. */
export function startsAbove(sc: Scenario, side: Side): boolean {
  const [me, foe] = [startOf(sc, side), startOf(sc, side === 0 ? 1 : 0)];
  return foe.y - me.y > Math.abs(foe.x - me.x) / 2;
}

/** The two proposals for turning the map by hand: a compass on the map, or a line in the menu with a setting. */
export type TurnUi = "compass" | "menu";
export const turnUi = (): TurnUi => {
  try {
    return localStorage.getItem("mordaunted:turn-ui") === "menu" ? "menu" : "compass";
  } catch {
    return "compass";
  }
};
