/**
 * Prototype: how the Captain's Lead (Drive) asks which unit to move. "map": tap the unit on the map; "units": pick it
 * from a row of tokens in the panel. ?lead=units in the address picks one and is remembered on this device.
 */
export type LeadUi = "map" | "units";

const KEY = "mordaunted:lead-ui";

export function leadUi(): LeadUi {
  try {
    const asked = new URLSearchParams(location.search).get("lead");
    if (asked === "map" || asked === "units") localStorage.setItem(KEY, asked);
    return localStorage.getItem(KEY) === "units" ? "units" : "map";
  } catch {
    return "map";
  }
}
