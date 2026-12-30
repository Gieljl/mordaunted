import { Side } from "./engine/data";
import { GameState } from "./engine/engine";
import { SIDES } from "./world";
import { sideInk } from "./theme";

/** Pass and play: the device goes to the player of the other side, before their hand shows. */
export function Handover({ game, side, onReady }: { game: GameState; side: Side; onReady: () => void }) {
  return (
    <div className="md-backdrop md-handover">
      <div className="md-modal">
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
