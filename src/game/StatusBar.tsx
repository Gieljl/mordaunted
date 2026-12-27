import * as React from "react";
import { ActIcon, type ActIconKind } from "./ActIcon";
import { SIDES, type Side } from "./engine/data";
import { Sign } from "./Sign";
import "./statusBar.css";

/** What the bar under the score tells: whose turn it is, what to do now, how long there is for it, and the round. */
export interface Status {
  /** The side to act; null once the battle is over. */
  turn: Side | null;
  /** It is up to the player on this screen. */
  mine: boolean;
  /** The order or the step, as the stamp shows it. */
  icon: ActIconKind;
  title: string;
  detail: string;
  /** Online: the time left for the side to act, and whether it is nearly out. */
  time: { text: string; short: boolean } | null;
  /** Online: the connection is gone, and title and detail tell about that. */
  lost: boolean;
  round: number;
  /** The last round of a battle that ends after so many rounds. */
  cap?: number;
  /** Online: the opponent, and whether they have this battle on screen (null: not known). */
  foe: { name: string; online: boolean | null } | null;
}

/**
 * One line of fixed height, whatever it says, so that the map below it never moves. The stamp has the colour of the
 * side to act and the picture of the order, as on the cards; an hourglass while the other side is at it.
 */
export function StatusBar({ status: s, children }: { status: Status; children?: React.ReactNode }) {
  const last = s.cap !== undefined && s.round >= s.cap && s.turn !== null;
  const plain = s.turn === null || s.lost;
  return (
    <div className={s.mine ? "md-prompt sb sb-mine" : "md-prompt sb"} data-tut="prompt">
      <span className={plain ? "sb-stamp sb-stamp-plain" : "sb-stamp"} style={plain ? undefined : ({ "--side": SIDES[s.turn!].color } as React.CSSProperties)}>
        {s.lost ? <Sign of="close" size={26} /> : <ActIcon act={s.icon} size={30} />}
      </span>
      <p aria-live="polite">
        <b>{s.title}</b>
        <span className="sb-line">
          <span>{s.detail}</span>
          {s.time && (
            <span className={s.time.short ? "sb-time sb-short" : "sb-time"} role="timer" aria-live="off">
              {s.time.text} left
            </span>
          )}
        </span>
      </p>
      {children}
      <div className="sb-side">
        <span className="md-step-round" data-tut="round" title={s.cap !== undefined ? `Round ${s.round} of ${s.cap}: the battle ends after round ${s.cap}` : `Round ${s.round}`}>
          {last ? "Last round" : <>Round {s.round}{s.cap !== undefined && <small> of {s.cap}</small>}</>}
        </span>
        {s.foe && (
          <span className="sb-foe" title={s.foe.online === null ? undefined : s.foe.online ? `${s.foe.name} is online: they have this battle open` : `${s.foe.name} is offline: they do not have this battle open`}>
            {s.foe.online !== null && <i className={s.foe.online ? "sb-dot sb-dot-on" : "sb-dot"} role="img" aria-label={s.foe.online ? "Online" : "Offline"} />}
            <span>{s.foe.name}</span>
          </span>
        )}
      </div>
    </div>
  );
}
