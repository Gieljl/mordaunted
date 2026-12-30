/** @jsxImportSource ./words */
// The choice to play with the Reinforcements: each side's giants and their
// commander. Offered when a battle starts, and fixed from then on.

import { GiantMark } from "./Glyph";
import { giants, inWorld, say } from "./world";

const KEY = "mordaunted:reinforcements";

/** What the choice adds. */
export const reinforcementsNote = () => say("Each side gets 3 giants and their commander in reserve, and only another giant can hurt a giant.");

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
  const rules = (
    <button className="md-btn md-giant-rules" onClick={onRules}>
      <GiantMark size={20} /> {say("Rules for giants")}
    </button>
  );
  if (always)
    return (
      <>
        <h3>Reinforcements</h3>
        <p className="md-muted md-note">
          {inWorld({
            middleEarth: "Always on this battlefield: Ents for the Alliance and trolls for the Shadow, which only another giant can hurt.",
            roman: "Always on this battlefield: towers and a ram or an elephant on each side, which only another colossus can hurt.",
            ww2: "Always on this battlefield: three tanks on each side, which only another tank can hurt.",
          })}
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
            {on ? giants.all : "Without"}
          </button>
        ))}
      </div>
      {value && <p className="md-muted md-note">{reinforcementsNote()}</p>}
      {value && rules}
    </>
  );
}
