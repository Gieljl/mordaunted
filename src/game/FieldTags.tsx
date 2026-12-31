/** @jsxImportSource ./words */
// The labels of a battlefield, where one is chosen and in the rulebook: Beta while it is new, Original after a
// scenario of the board game, and Giants where they always take part.
import type { Scenario } from "./engine/data";
import { giants, say } from "./world";

/** What the label Original says of a battlefield, in one sentence. */
export const ORIGINAL_NOTE = "After a scenario of the board game that inspired Mordaunted.";

export function FieldTags({ sc }: { sc: Scenario }) {
  return (
    <>
      {sc.status === "beta" && <span className="md-beta">Beta</span>}
      {sc.tags.includes("original") && (
        <span className="md-tag" title={ORIGINAL_NOTE}>
          Original
        </span>
      )}
      {sc.tags.includes("giants") && (
        <span className="md-tag" title={`Always played with ${giants.all}`}>
          {say("Giants")}
        </span>
      )}
    </>
  );
}
