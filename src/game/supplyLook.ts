import * as React from "react";

/**
 * PROPOSAL (2 January 2027): three ways to look at your reserve beside the map. The trial version sets one
 * (`?supply=sheet`, `zoom` or `strip`); without, the game is as it was and has no button for it.
 * - sheet: a sheet slides in from the right over that side of the map, which stays where it lies;
 * - zoom: the map itself glides on to the reserve, which lies on the table right of the board;
 * - strip: the board makes room for a strip of stacks beside it, and stays whole and in use.
 */
export type SupplyLook = "sheet" | "zoom" | "strip";
export const SUPPLY_LOOKS: SupplyLook[] = ["sheet", "zoom", "strip"];
export const isSupplyLook = (v: unknown): v is SupplyLook => SUPPLY_LOOKS.includes(v as SupplyLook);

let look: SupplyLook | null = null;
const listeners = new Set<() => void>();

export const supplyLook = () => look;

export function setSupplyLook(next: SupplyLook | null) {
  look = next;
  for (const l of listeners) l();
}

/** The proposal that is on, kept up to date in a component. */
export function useSupplyLook(): SupplyLook | null {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    supplyLook,
    supplyLook,
  );
}
