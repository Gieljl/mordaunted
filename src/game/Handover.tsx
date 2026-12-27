import * as React from "react";
import { useDialogFocus } from "./dialogFocus";
import { SIDES, Side } from "./engine/data";
import { GameState } from "./engine/engine";
import { sideInk } from "./theme";

/** Pass and play: the device goes to the player of the other side, before their hand shows. */
export function Handover({ game, side, onReady }: { game: GameState; side: Side; onReady: () => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  return (
    <div className="md-backdrop md-handover">
      <div ref={box} className="md-modal" role="dialog" aria-modal="true" aria-label={`${SIDES[side].name}'s turn`} tabIndex={-1}>
        <div className="md-modal-body">
          <h2 style={{ color: sideInk(side) }}>{SIDES[side].name}'s turn</h2>
          <p>Pass the device to the player of the {SIDES[side].full}. {game.phase === "bid" ? "Time to bid for initiative." : "Time to give orders."}</p>
          <button className="md-btn md-primary md-block" onClick={onReady}>
            I lead the {SIDES[side].name}: show my hand
          </button>
        </div>
      </div>
    </div>
  );
}
