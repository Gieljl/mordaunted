import * as React from "react";
import { ActIcon } from "./ActIcon";
import { FactionMark } from "./Glyph";
import type { SavedSummary } from "./Setup";
import { Sign } from "./Sign";
import type { Side } from "./engine/data";
import { type OnlineEntry, timeLeft, unreadChat } from "./online";
import { LEVEL_INFO } from "./opponent";
import { sideInk } from "./theme";
import { SIDES, getScenario } from "./world";

/** What a battle waits for; the list has a group for each, in this order. */
const GROUPS = { mine: "Your move", theirs: "Their move", waiting: "Waiting for an opponent", over: "Finished" };
type Group = keyof typeof GROUPS;

/** One battle in the list. */
export interface BattleRow {
  key: string;
  group: Group;
  /** Who I play against (null: nobody yet, or both sides on this device). */
  foe: string | null;
  /** What it is called without an opponent. */
  title?: string;
  /** The side I lead (null: both, pass and play). */
  side: Side | null;
  field: string;
  /** What there is to say about it: the battlefield, and the round or how it ended. */
  about: string[];
  /** The time left for my move. */
  time?: string;
  chat?: boolean;
  /** Nothing to open: the server no longer has it. */
  gone?: boolean;
  onOpen: () => void;
  /** Take it off the list. */
  onForget?: () => void;
}

/** "Brandywine Bridge – The Bridge of Stonebows": in a list the first half says it. */
const fieldName = (id: string) => getScenario(id).name.split(" – ")[0];
/** The round; a server from before the list showed it does not tell. */
const inRound = (round?: number) => (round ? [`round\u00a0${round}`] : []);

/** The skirmish on this device: it always waits for me. */
export function skirmishRow(s: SavedSummary, onOpen: () => void): BattleRow {
  const ai = s.mode !== "hotseat";
  const field = fieldName(s.scenarioId);
  return {
    key: "skirmish",
    group: "mine",
    foe: ai ? "the computer" : null,
    title: "Pass and play",
    side: s.me,
    field,
    about: [field, ...inRound(s.round), ...(ai ? [LEVEL_INFO[s.level].name] : [])],
    onOpen,
  };
}

export function onlineRow(g: OnlineEntry, now: number, onOpen: (g: OnlineEntry) => void, onForget: (g: OnlineEntry) => void): BattleRow {
  const group: Group = g.gone || g.status === "over" ? "over" : g.status === "waiting" ? "waiting" : g.myMove ? "mine" : "theirs";
  const field = fieldName(g.scenarioId);
  return {
    key: g.id,
    group,
    foe: group === "waiting" ? null : (g.opponent ?? "unnamed opponent"),
    title: g.open ? "Open to anyone" : "Open invite",
    side: g.side,
    field,
    about: g.gone ? ["No longer on the server", field] : group === "over" ? [g.won ? "Won" : "Lost", ...(g.rematch ? ["rematch?"] : []), field] : group === "waiting" ? [field] : [field, ...inRound(g.round)],
    time: group === "mine" && g.deadline ? timeLeft(g.deadline, now) : undefined,
    chat: !g.gone && unreadChat(g),
    gone: g.gone,
    onOpen: () => onOpen(g),
    onForget: group === "waiting" || group === "over" ? () => onForget(g) : undefined,
  };
}

/** The battles on this device in groups: what waits for me stands on top, on a lighter row. */
export function BattleList({ rows }: { rows: BattleRow[] }) {
  return (
    <>
      {(Object.keys(GROUPS) as Group[])
        .filter((group) => rows.some((r) => r.group === group))
        .map((group) => (
          <section key={group} className={`cb-group cb-${group}`} aria-labelledby={`cb-${group}`}>
            <h3 id={`cb-${group}`}>{GROUPS[group]}</h3>
            <ul>
              {rows
                .filter((r) => r.group === group)
                .map((r) => (
                  <Row key={r.key} row={r} />
                ))}
            </ul>
          </section>
        ))}
    </>
  );
}

/** My side, with "You" under it, and beside it who I play against. */
function Row({ row: r }: { row: BattleRow }) {
  return (
    <li>
      <button className="cb-row" data-battle={r.key} onClick={r.onOpen} disabled={r.gone}>
        <span className="cb-you" style={r.side === null ? undefined : ({ "--side": SIDES[r.side].color, "--name": sideInk(r.side) } as React.CSSProperties)} title={r.side === null ? "You lead both armies" : `You lead the ${SIDES[r.side].name}`}>
          <span className="cb-stamp">{r.side === null ? <ActIcon act="orders" size={24} /> : <FactionMark side={r.side} size={24} />}</span>
          <small>{r.side === null ? "Both" : "You"}</small>
        </span>
        <span className="cb-words">
          <span className="cb-name">
            {r.foe === null ? (
              <b>{r.title}</b>
            ) : (
              <>
                <small>vs</small> <b>{r.foe}</b>
              </>
            )}
          </span>
          <span>{r.about.join(" · ")}</span>
          {r.chat && (
            <span className="cb-chat">
              <Sign of="chat" size={16} /> New message
            </span>
          )}
        </span>
        {r.time && (
          <span className="cb-time" aria-label={`${r.time} left`}>
            <Sign of="clock" size={16} /> {r.time}
          </span>
        )}
        {!r.gone && <Sign of="next" size={16} />}
      </button>
      {r.onForget && (
        <button className="md-icon" onClick={r.onForget} aria-label={`Remove the battle on ${r.field} from this list`} title="Remove from this list">
          <Sign of="close" />
        </button>
      )}
    </li>
  );
}
