import { CopyRecord, battleRecord } from "./BattleRecord";
import { Modal } from "./Modal";
import type { CampTab } from "./Setup";
import { SIDES, Side, other } from "./engine/data";
import { GameState } from "./engine/engine";
import { playingTimeText } from "./playTime";
import { Mode, Saved } from "./saved";
import { sideInk } from "./theme";

/** The outcome of a battle, over the map once its last attack has played out. */
export function BattleEnd({
  game,
  mode,
  viewer,
  online,
  saved,
  playMs,
  hasOthers,
  foeName,
  rematch,
  onCamp,
  onNew,
  onPlayAgain,
  onClose,
}: {
  game: GameState;
  mode: Mode;
  viewer: Side;
  online: boolean;
  /** The battle saved on this device (not the one on screen when that is online). */
  saved: Saved | null;
  /** How long it was played, if known. */
  playMs: number | null;
  /** There are other online battles to go back to. */
  hasOthers: boolean;
  foeName: string;
  /** Online: a rematch can be asked for, or (`asked`) accepted. */
  rematch: { asked: boolean; text: string; busy: boolean; onRematch: () => void } | null;
  onCamp: (tab?: CampTab) => void;
  /** After the tutorial: to a new battle. */
  onNew: () => void;
  onPlayAgain: (battle: Saved) => void;
  onClose: () => void;
}) {
  return (
    <Modal title={mode === "ai" || online ? (game.winner === viewer ? "Victory" : "Defeat") : `${SIDES[game.winner!].name} wins`} onClose={onClose}>
      <p>
        Final control: <b style={{ color: sideInk(0) }}>{SIDES[0].name} {game.players[0].vp}</b> : <b style={{ color: sideInk(1) }}>{game.players[1].vp} {SIDES[1].name}</b> after {game.round} rounds
        {playMs !== null ? ` and ${playingTimeText(playMs)}` : ""}.
      </p>
      <p className="md-muted">{game.log[game.log.length - 1]?.text}</p>
      <div className="md-row">
        {online ? (
          <>
            <button className={rematch ? "md-btn" : "md-btn md-primary"} onClick={() => onCamp()}>
              Back to camp
            </button>
            {rematch && (
              <button className="md-btn md-primary" disabled={rematch.busy} onClick={rematch.onRematch}>
                {rematch.text}
              </button>
            )}
          </>
        ) : (
          <>
            <button className="md-btn" onClick={() => onCamp(hasOthers ? "battles" : "skirmish")}>
              Back to camp
            </button>
            {saved?.tutorial ? (
              <button className="md-btn md-primary" onClick={onNew}>
                New battle
              </button>
            ) : (
              <button className="md-btn md-primary" onClick={() => onPlayAgain(saved!)}>
                Play again
              </button>
            )}
          </>
        )}
      </div>
      {rematch && (
        <p className="md-muted md-note">
          {rematch.asked ? `${foeName} wants a rematch. ` : ""}In a rematch you swap sides: you lead the {SIDES[other(viewer)].name}.
        </p>
      )}
      {!online && saved && !saved.tutorial && <CopyRecord record={() => battleRecord(saved)} />}
    </Modal>
  );
}
