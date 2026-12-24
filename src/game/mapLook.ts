import * as React from "react";

/**
 * How the battle map looks: the player's choices on this device, kept in
 * localStorage.
 */
export interface MapLook {
  /** The battle on a 3D table instead of the flat map. */
  table: boolean;
  /** Unit counters cut from wood, about as thick as a poker chip; off: flat, printed counters. */
  raised: boolean;
  /** Attacks play out on the map: arrows fly, a unit that is hit loses a card. */
  attacks: boolean;
  /** The north always at the top; off: the player's own side at the bottom. */
  northUp: boolean;
}

const KEY = "mordaunted:map";
const DEFAULT: MapLook = { table: false, raised: true, attacks: true, northUp: false };

function load(): MapLook {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<MapLook> | null;
    const is = (k: keyof MapLook) => (typeof v?.[k] === "boolean" ? v[k] : DEFAULT[k]);
    return { table: is("table"), raised: is("raised"), attacks: is("attacks"), northUp: is("northUp") };
  } catch {
    return DEFAULT;
  }
}

let look: MapLook = typeof localStorage === "undefined" ? DEFAULT : load();
const listeners = new Set<() => void>();

export const mapLook = () => look;

export function setMapLook(next: Partial<MapLook>) {
  look = { ...look, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const l of listeners) l();
}

/** The player's choices, kept up to date in a component. */
export function useMapLook(): MapLook {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    mapLook,
    mapLook,
  );
}
