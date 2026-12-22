// The choice to play with the Reinforcements: each side's giants and their
// commander. Offered when a battle starts, and fixed from then on.

const KEY = "mordaunted:reinforcements";

/** What the choice adds, in a sentence or two. */
export const REINFORCEMENTS_NOTE =
  "Ents march with the Alliance and trolls with the Shadow: 3 giants a side, called in by a commander in your deck. Only another giant can hurt them. They cannot raise banners.";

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

export function ReinforcementsPicker({ value, set }: { value: boolean; set: (on: boolean) => void }) {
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
    </>
  );
}
