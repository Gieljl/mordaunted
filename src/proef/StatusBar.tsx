// De statusbalk in vier voorstellen. Alle vier krijgen dezelfde gegevens en tonen die alleen anders.
import * as React from "react";
import { ActIcon, type ActIconKind } from "../game/ActIcon";
import { SIDES, type Side } from "../game/engine/data";
import { FactionMark } from "../game/Glyph";
import { Sign } from "../game/Sign";
import { sideInk } from "../game/theme";
import type { StatusLook } from "./statusLook";
import "./status.css";

export interface Status {
  viewer: Side;
  /** Wie er nu aan zet is; null als de slag voorbij is. */
  turn: Side | null;
  over: boolean;
  /** Wat er nu moet gebeuren, in een paar woorden. */
  icon: ActIconKind;
  title: string;
  detail: string;
  /** Korter, voor een halve balk. */
  brief: string;
  round: number;
  cap: number | null;
  phase: "bid" | "play" | "over";
  /** Per kant: het bod is binnen, en in de bevelen: gespeeld en nog te gaan. */
  bidIn: [boolean, boolean];
  played: [number, number];
  left: [number, number];
  /** De kant die deze ronde begint (in het bieden nog niet bekend). */
  first: Side | null;
  initiative: Side;
  foeName: string;
  /** Online: is de tegenstander er (null: niet online, of onbekend). */
  foeOnline: boolean | null;
  /** Online: de tijd die de speler die aan zet is nog heeft. */
  time: { text: string; short: boolean } | null;
  /** Er is iets met de verbinding. */
  link: string | null;
  buttons: React.ReactNode;
}

const lastRound = (s: Status) => s.cap !== null && s.round >= s.cap;
const roundTitle = (s: Status) => (s.cap !== null ? `Round ${s.round} of ${s.cap}: the battle ends after round ${s.cap}` : `Round ${s.round}`);
const Dot = ({ s }: { s: Status }) =>
  s.foeOnline === null ? null : <i className={s.foeOnline ? "sb-dot sb-on" : "sb-dot"} role="img" aria-label={`${s.foeName} is ${s.foeOnline ? "online" : "offline"}`} title={`${s.foeName} is ${s.foeOnline ? "online: they have this battle open" : "offline: they do not have this battle open"}`} />;
const Time = ({ s, word = " left" }: { s: Status; word?: string }) => (s.time ? <span className={s.time.short ? "sb-time sb-short" : "sb-time"}>{s.time.text}{word}</span> : null);
const Round = ({ s }: { s: Status }) => (
  <span className="sb-round md-step-round" data-tut="round" title={roundTitle(s)}>
    {lastRound(s) ? "Last round" : <>Round {s.round}{s.cap !== null && <small>of {s.cap}</small>}</>}
  </span>
);
const Icon = ({ s, size }: { s: Status; size: number }) => (s.link ? <Sign of="close" size={size} /> : <ActIcon act={s.icon} size={size} />);

export function StatusBar({ s, look }: { s: Status; look: Exclude<StatusLook, "nu"> }) {
  const mine = s.turn === s.viewer;
  const colour = { "--c": s.turn === null ? "var(--bark)" : SIDES[s.turn].color } as React.CSSProperties;
  const detail = s.link ?? s.detail;
  const cls = `md-prompt sb sb-${look}${mine ? " sb-mine" : ""}${s.link ? " sb-nolink" : ""}`;

  if (look === "scorebord") {
    const half = (side: Side) => {
      const you = side === s.viewer;
      const on = s.phase === "bid" ? !s.bidIn[side] : s.turn === side;
      const text = s.over ? "" : you && s.link ? s.title
        : you && on ? s.brief
        : s.phase === "bid" ? (on ? "Choosing a bid" : "Bid is in")
        : on ? `${s.left[side]} card${s.left[side] === 1 ? "" : "s"} to go`
        : s.left[side] ? "Goes second" : "Done this round";
      return (
        <div key={side} className={on ? "sb-half sb-lit" : "sb-half"} style={{ "--c": SIDES[side].color, "--i": sideInk(side) } as React.CSSProperties}>
          <span className="sb-who">
            {you ? "You" : <><Dot s={s} />{s.foeName}</>}
            {on && s.time && s.turn === side && <Time s={s} word="" />}
          </span>
          <span className="sb-what">
            {!on && s.phase === "bid" && <Sign of="check" size={14} />}
            {text}
          </span>
          {you && s.buttons}
        </div>
      );
    };
    return (
      <div className={cls} data-tut="prompt">
        <p className="sb-hidden" aria-live="polite">{s.title}. {detail}</p>
        {s.over ? <div className="sb-half sb-lit sb-whole" style={{ "--c": SIDES[s.initiative].color } as React.CSSProperties}><b>{s.title}</b>{s.buttons}</div> : <>{half(0)}{half(1)}</>}
      </div>
    );
  }

  if (look === "spoor") {
    const order: Side[] = s.first === null ? [s.initiative, s.initiative === 0 ? 1 : 0] : [s.first, s.first === 0 ? 1 : 0];
    return (
      <div className={cls} style={colour} data-tut="prompt">
        <p aria-live="polite">
          <b>{s.title}</b>
          <span>{detail}</span>
          <span className="sb-end"><Time s={s} /></span>
          {s.buttons}
        </p>
        <div className="sb-track" aria-hidden="true">
          <Round s={s} />
          <span className={s.phase === "bid" ? "sb-seg sb-at" : "sb-seg sb-past"}>
            <em>Bid</em>
            {([0, 1] as Side[]).map((side) => <i key={side} style={{ color: sideInk(side) }} className={s.bidIn[side] || s.phase !== "bid" ? "sb-full" : ""} />)}
          </span>
          {order.map((side, at) => (
            <span key={side} className={(s.phase === "play" && s.played[side] + s.left[side] > 3 ? "sb-many " : "") + (s.phase === "play" && s.turn === side ? "sb-seg sb-at" : s.phase === "play" && at === 0 && s.turn !== side ? "sb-seg sb-past" : "sb-seg")} style={{ color: sideInk(side) }}>
              <FactionMark side={side} size={14} />
              {Array.from({ length: s.phase === "play" ? s.played[side] + s.left[side] : 3 }, (_, i) => (
                <i key={i} className={s.phase === "play" && i < s.played[side] ? "sb-full" : s.phase === "play" && s.turn === side && i === s.played[side] ? "sb-now" : ""} />
              ))}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (look === "hand") {
    return (
      <div className={cls} style={colour} data-tut="prompt">
        <span className="sb-sign" key={s.icon}><Icon s={s} size={22} /></span>
        <p aria-live="polite">
          <b>{s.title}</b>
          <span>{detail}</span>
        </p>
        <span className="sb-end"><Time s={s} /></span>
        {s.buttons}
      </div>
    );
  }

  return (
    <div className={cls} style={colour} data-tut="prompt">
      <span className="sb-stamp" key={s.icon}><Icon s={s} size={28} /></span>
      <p aria-live="polite">
        <b>{s.title}</b>
        <span>{detail}{s.time && <>{detail && " · "}<Time s={s} /></>}</span>
      </p>
      {s.buttons}
      <span className="sb-side">
        <Round s={s} />
        {s.foeOnline !== null && <small><Dot s={s} />{s.foeName}</small>}
      </span>
    </div>
  );
}

/** In de balk met de punten: de ronde in het midden (scorebord) of als lipje eronder (bij de hand). */
export const RoundMark = ({ s, look }: { s: Status; look: StatusLook }) =>
  look === "scorebord" ? (
    <span className="sb-mid" data-tut="round" title={roundTitle(s)}>
      <small>{lastRound(s) ? "Last" : "Round"}</small>
      <b>{s.round}{s.cap !== null && !lastRound(s) && <small>/{s.cap}</small>}</b>
    </span>
  ) : look === "hand" ? (
    <span className="sb-tab"><Round s={s} /></span>
  ) : null;
