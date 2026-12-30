import * as React from "react";
import { ActIcon, type ActIconKind } from "./ActIcon";
import { type Side } from "./engine/data";
import { SIDES } from "./world";
import { Sign } from "./Sign";
import { sideInk } from "./theme";
import "./statusBar.css";

/** The time a side has left online, and whether it is nearly out. */
export interface TimeLeft {
  text: string;
  short: boolean;
}

/** One side of the round: what it is doing, or that it waits or is done. */
export interface SideStatus {
  name: string;
  /** Online: whether the opponent has this battle on screen (null: not known, or no one to tell it about). */
  online: boolean | null;
  /** It is up to this side now. */
  active: boolean;
  /** The order or the step, as on the cards; a check when it is done. */
  icon: ActIconKind | "done";
  text: string;
  time: TimeLeft | null;
}

/** What the bar under the score tells: both sides beside each other, or one thing about the whole battle. */
export type Status =
  | { kind: "sides"; sides: [SideStatus, SideStatus]; viewer: Side }
  | { kind: "whole"; icon: ActIconKind | "lost"; /** Whose colour it has (null: no one's). */ side: Side | null; title: string; detail: string; time: TimeLeft | null };

const Time = ({ time }: { time: TimeLeft | null }) =>
  time && (
    <span className={time.short ? "sb-time sb-short" : "sb-time"} role="timer" aria-live="off" aria-label={`${time.text} left`} title={`${time.text} left`}>
      {time.text}
    </span>
  );
const Picture = ({ icon }: { icon: ActIconKind | "done" | "lost" }) => (icon === "done" ? <Sign of="check" size={24} /> : icon === "lost" ? <Sign of="close" size={24} /> : <ActIcon act={icon} size={28} />);
const inColour = (side: Side) => ({ "--side": SIDES[side].color, "--name": sideInk(side) }) as React.CSSProperties;

/**
 * Under the score of each side what that side is doing: the one to act has a tint of its colour, and the picture of
 * its order on a stamp, as on the cards. Always one height, whatever it says, so that the map below it never moves.
 * The buttons stand with the player's own side.
 */
export function StatusBar({ status, onOpen, children }: { status: Status; /** The battle is over: a tap on its outcome opens the end screen again. */ onOpen?: () => void; children?: React.ReactNode }) {
  if (status.kind === "whole") {
    if (onOpen)
      return (
        <div className="md-prompt sb" data-tut="prompt">
          <div className="sb-whole" style={status.side === null ? undefined : inColour(status.side)}>
            <button className="sb-open" onClick={onOpen} title="Show the end of the battle">
              <span className="sb-stamp"><Picture icon={status.icon} /></span>
              <span className="sb-words">
                <span className="sb-who"><b>{status.title}</b></span>
                <span className="sb-what">{status.detail}</span>
              </span>
              <Sign of="next" size={16} />
            </button>
            {children}
          </div>
        </div>
      );
    return (
      <div className="md-prompt sb" data-tut="prompt">
        <div className="sb-whole" style={status.side === null ? undefined : inColour(status.side)}>
          <span className="sb-stamp"><Picture icon={status.icon} /></span>
          <p className="sb-words" aria-live="polite">
            <span className="sb-who"><b>{status.title}</b> <Time time={status.time} /></span>
            <span className="sb-what">{status.detail}</span>
          </p>
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="md-prompt sb" data-tut="prompt">
      {([0, 1] as Side[]).map((side) => {
        const s = status.sides[side];
        return (
          <div key={side} className={s.active ? "sb-half sb-active" : "sb-half"} style={inColour(side)}>
            <span className="sb-stamp"><Picture icon={s.icon} /></span>
            <p className="sb-words" aria-live="polite">
              <span className="sb-who">
                {s.online !== null && (
                  <i className={s.online ? "sb-dot sb-dot-on" : "sb-dot"} role="img" aria-label={s.online ? "Online" : "Offline"} title={s.online ? `${s.name} is online: they have this battle open` : `${s.name} is offline: they do not have this battle open`} />
                )}
                <b>{s.name}</b> <Time time={s.time} />
              </span>
              <span className="sb-what">{s.text}</span>
            </p>
            {side === status.viewer && children}
          </div>
        );
      })}
    </div>
  );
}

/** The round, between the scores. */
export function RoundMark({ round, cap, over }: { round: number; /** The last round of a battle that ends after so many. */ cap?: number; over: boolean }) {
  const last = cap !== undefined && round >= cap && !over;
  return (
    <span className="md-step-round" data-tut="round" title={cap !== undefined ? `Round ${round} of ${cap}: the battle ends after round ${cap}` : `Round ${round}`}>
      <small>{last ? "Last round" : "Round"}</small>{" "}
      <b>
        {round}
        {cap !== undefined && !last && <small>/{cap}</small>}
      </b>
    </span>
  );
}
