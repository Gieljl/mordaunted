/** @jsxImportSource ./words */
import { RECOVER } from "./engine/data";
import { Unit } from "./engine/engine";

/**
 * In words, why a unit is greyed out and what brings it back: under a tapped hex, and (`ownCard`) under the selected
 * card of that unit. A unit taking cover may still discard its card or fall back: it just cannot act.
 */
export function UnitState({ unit, ownCard }: { unit: Unit; ownCard?: boolean }) {
  if (unit.routed)
    return (
      <span className="md-unit-state">
        <b>Routed</b>:{" "}
        {ownCard
          ? "inactive. Playing this card for an action rallies it where it stands."
          : "inactive until it rallies. It keeps no enemy off an objective and cannot be guided. Playing one of its cards for an action, or reinforcing it, rallies it where it stands."}
      </span>
    );
  if (unit.takingCover)
    return (
      <span className="md-unit-state">
        <b>Taking cover</b>: it cannot act until one of its cards is spent to {RECOVER.name}.
      </span>
    );
  return null;
}
