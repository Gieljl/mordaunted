// The choice to play with the Reinforcements: each side's giants and their
// commander. Offered when a battle starts, and fixed from then on.

import { useFresh } from "../voorstel/look";
import { GiantMark } from "./Glyph";

const KEY = "mordaunted:reinforcements";

/** What giants are, in a sentence or two. */
const GIANTS_NOTE = "Ents march with the Alliance and trolls with the Shadow. Only another giant can hurt them. They cannot raise banners.";
/** What the choice adds. */
export const REINFORCEMENTS_NOTE = `${GIANTS_NOTE} Each side's reserve gets 3 giants and their commander. The battlefield's setup stays as it is.`;

/** Was the last battle on this device started with the Reinforcements? Without, until they are picked. */
export function storedReinforcements(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function storeReinforcements(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* not remembered: the next battle starts without */
  }
}

/** `always`: the chosen battlefield is only played with them, so there is nothing to choose. `onRules` opens the rulebook's chapter on them. */
export function ReinforcementsPicker({ value, set, always, onRules }: { value: boolean; set: (on: boolean) => void; always: boolean; onRules: () => void }) {
  const fresh = useFresh();
  const rules = (
    <button className="md-btn md-giant-rules" onClick={onRules}>
      <GiantMark size={20} /> Rules for giants
    </button>
  );
  if (always)
    return (
      <>
        <h3>Reinforcements</h3>
        <p className="md-muted md-note">
          <b>Always on this battlefield.</b> {GIANTS_NOTE}
        </p>
        {rules}
      </>
    );
  return (
    <>
      <h3>Reinforcements</h3>
      <div className="md-seg" role="group" aria-label="Reinforcements">
        {[false, true].map((on) => (
          <button key={String(on)} aria-pressed={value === on} className={value === on ? "md-seg-on" : undefined} onClick={() => set(on)}>
            {on ? "Ents and trolls" : "Without"}
          </button>
        ))}
      </div>
      {value && <p className="md-muted md-note">{REINFORCEMENTS_NOTE}</p>}
      {(value || !fresh) && rules}
    </>
  );
}
