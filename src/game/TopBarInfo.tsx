/** @jsxImportSource ./words */
// What the top bar says: a tap on it explains it (the points themselves: ScoreInfo.tsx).

import { FactionMark } from "./Glyph";
import { Modal } from "./Modal";
import { Scenario, Side } from "./engine/data";
import { SIDES, lookName } from "./world";
import { sideInk } from "./theme";

/** A side is pinned: it has no infantry on the board. Stands above what its score means, in the same popup. */
export function PinnedInfo({ sc, side }: { sc: Scenario; side: Side }) {
  return (
    <>
      <p>
        <b style={{ color: sideInk(side) }}>{SIDES[side].name}</b> has no {lookName("rifles", side)} on the board.
      </p>
      <ul className="md-bullets">
        {sc.pinWins ? (
          <li>On this battlefield a pinned side loses at once.</li>
        ) : (
          <li>A pinned side plays on: it loses nothing yet.</li>
        )}
        <li>Reinforce brings infantry back at the camp, and so does playing a card it still has.</li>
        <li>Both sides pinned: most victory points win; on a tie, the initiative.</li>
      </ul>
    </>
  );
}

/** Who holds the initiative, and what it does. `you`: the holder is the player, against the computer. */
export function InitiativeInfo({ sc, holder, you, onClose }: { sc: Scenario; holder: Side; you: boolean; onClose: () => void }) {
  return (
    <Modal title="Initiative" onClose={onClose}>
      <p className="md-init-who">
        <span className="md-init-btn md-init-static" style={{ background: SIDES[holder].color }}>
          <FactionMark side={holder} size={22} />
        </span>
        <b style={{ color: sideInk(holder) }}>{you ? "You hold" : `${SIDES[holder].name} holds`} the initiative.</b>
      </p>
      <ul className="md-bullets">
        <li>Each round both sides bid one card: the highest initiative number gives orders first.</li>
        <li>On a tie, the holder goes first.</li>
        <li>A bid card is discarded; its actions are not used.</li>
        <li>
          On {sc.name}{" "}
          {sc.initiative !== undefined ? (
            <>
              the <b style={{ color: sideInk(sc.initiative) }}>{SIDES[sc.initiative].name}</b> holds it at the start of the battle.
            </>
          ) : (
            <>chance decides who holds it at the start of the battle.</>
          )}
        </li>
      </ul>
    </Modal>
  );
}
