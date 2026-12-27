import * as React from "react";
import { BannerStamp } from "./ActIcon";
import { CopyRecord, battleRecord } from "./BattleRecord";
import { FactionMark } from "./Glyph";
import { useEscape } from "./Modal";
import type { CampTab } from "./Setup";
import { Sign } from "./Sign";
import { SIDES, Side, other } from "./engine/data";
import { GameState } from "./engine/engine";
import { lastMove } from "./lastMove";
import { useEndFocus } from "./turnFocus";
import { playingTimeText } from "./playTime";
import { Mode, Saved } from "./saved";
import { sideInk } from "./theme";

/**
 * The end of a battle, where the hand was: the battlefield stays in view above it (beside it on a phone on its side),
 * with the last order on it.
 */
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
  covered,
  onCamp,
  onNew,
  onPlayAgain,
  onHistory,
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
  /** Something lies over it that Escape closes first. */
  covered: boolean;
  onCamp: (tab?: CampTab) => void;
  /** After the tutorial: to a new battle. */
  onNew: () => void;
  onPlayAgain: (battle: Saved) => void;
  /** To the last order in History. */
  onHistory: () => void;
  onClose: () => void;
}) {
  useEscape(() => !covered && (onClose(), true));
  const box = React.useRef<HTMLElement>(null);
  useEndFocus(box);
  const winner = game.winner!;
  /** One player looks at it, who won or lost; at one device both do. */
  const mine = mode === "ai" || online;
  const lost = mine && winner !== viewer;
  const title = mine ? (lost ? "Defeat" : "Victory") : `${SIDES[winner].name} wins`;
  const points = (side: Side) => (
    <span className="be-side" style={{ color: sideInk(side) }}>
      <span className="be-seal" style={{ background: SIDES[side].color }}>
        <FactionMark side={side} size={16} />
      </span>
      {game.players[side].vp}
    </span>
  );
  return (
    <section ref={box} className="be" aria-label={title} tabIndex={-1}>
      <BannerStamp side={mine ? viewer : winner} down={lost} />
      <div className="be-head">
        <h2>{title}</h2>
        <p className="be-score" role="img" aria-label={([0, 1] as Side[]).map((side) => `${SIDES[side].name} ${game.players[side].vp}`).join(", ")}>
          {points(0)}
          <i>:</i>
          {points(1)}
        </p>
        <p className="be-when">
          {game.round} round{game.round === 1 ? "" : "s"}
          {playMs !== null ? `, ${playingTimeText(playMs)}` : ""}
        </p>
      </div>
      <button className="md-icon be-close" onClick={onClose} aria-label="Close" title="Close: look at the battlefield">
        <Sign of="close" />
      </button>
      <p className="be-move">
        {lastMove(game).bits.map((b, i) =>
          b.side === undefined ? (
            b.text
          ) : (
            <b key={i} style={{ color: sideInk(b.side) }}>
              {b.text}
            </b>
          ),
        )}
      </p>
      <div className="be-acts">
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
        {rematch && (
          <p className="md-muted">
            {rematch.asked ? `${foeName} wants a rematch. ` : ""}In a rematch you swap sides: you lead the {SIDES[other(viewer)].name}.
          </p>
        )}
      </div>
      <div className="be-more">
        <button className="be-row" onClick={onHistory} title="Look back at the battle, from its last order">
          Last order in History
          <Sign of="next" size={16} />
        </button>
        {!online && saved && !saved.tutorial && <CopyRecord record={() => battleRecord(saved)} />}
      </div>
    </section>
  );
}
