import * as React from "react";

/**
 * PROPOSAL (2 January 2027): a sign at the edges of the map that a reserve lies past it, in place of the button at the
 * top of the column. The trial version sets one (`?edge=tab`, `cards` or `line`); without, the game has the button.
 * - tab: a parchment tab that sticks out from the edge, as the number does at a pile, with the sign of the reserve and
 *   how many cards it has;
 * - cards: the edges of the reserve's own cards, which stick out from past the edge;
 * - line: a dashed line along the edge with an arrow, as what can be chosen on the map.
 */
export type EdgeLook = "button" | "tab" | "cards" | "line";
export const EDGE_LOOKS: EdgeLook[] = ["button", "tab", "cards", "line"];
export const isEdgeLook = (v: unknown): v is EdgeLook => EDGE_LOOKS.includes(v as EdgeLook);

let look: EdgeLook = "button";
const listeners = new Set<() => void>();

export const edgeLook = () => look;

export function setEdgeLook(next: EdgeLook) {
  look = next;
  for (const l of listeners) l();
}

/** The proposal that is on, kept up to date in a component. */
export function useEdgeLook(): EdgeLook {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    edgeLook,
    edgeLook,
  );
}
