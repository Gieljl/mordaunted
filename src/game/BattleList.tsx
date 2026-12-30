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

/** PROPOSAL: how the list of battles looks. The trial version switches between them; one stays. */
export type BattleLook = "now" | "groups" | "boards";
let shown: BattleLook = "now";
const listeners = new Set<() => void>();
export function setBattleLook(look: BattleLook) {
  shown = look;
  listeners.forEach((l) => l());
}
export const useBattleLook = () =>
  React.useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => shown,
  );

type Kind = "mine" | "theirs" | "waiting" | "over";

/** One battle in the list: online, or the skirmish on this device. */
interface Row {
  key: string;
  kind: Kind;
  /** Who is on the other side, or what the battle is without one. */
  foe: string;
  /** Null: both, pass and play. */
  side: Side | null;
  field: string;
  round?: number;
  vp?: [number, number];
  /** The time left for my move. */
  time?: string;
  /** What there is to say of a battle that is not under way. */
  note?: string;
  chat?: boolean;
  gone?: boolean;
  open: () => void;
  forget?: () => void;
}

/** "Brandywine Bridge – The Bridge of Stonebows": in a list the first half says it. */
const shortName = (id: string) => getScenario(id).name.split(" – ")[0];

function rowsOf(skirmish: SavedSummary | null, onResume: () => void, games: OnlineEntry[], now: number, onOpen: (e: OnlineEntry) => void, onForget: (e: OnlineEntry) => void): Row[] {
  const rows = games.map((g): Row => {
    const kind: Kind = g.gone || g.status === "over" ? "over" : g.status === "waiting" ? "waiting" : g.myMove ? "mine" : "theirs";
    return {
      key: g.id,
      kind,
      foe: g.opponent ?? (kind === "waiting" ? (g.open ? "Open to anyone" : "Open invite") : "Unnamed opponent"),
      side: g.side,
      field: shortName(g.scenarioId),
      round: g.round,
      vp: g.vp,
      time: kind === "mine" && g.deadline ? timeLeft(g.deadline, now) : undefined,
      note: g.gone ? "No longer on the server" : kind === "over" ? `${g.won ? "Won" : "Lost"}${g.rematch ? " · rematch?" : ""}` : kind === "waiting" ? (g.open ? "In the waiting room" : undefined) : undefined,
      chat: !g.gone && unreadChat(g),
      gone: g.gone,
      open: () => onOpen(g),
      forget: kind === "waiting" || kind === "over" ? () => onForget(g) : undefined,
    };
  });
  if (skirmish)
    rows.unshift({
      key: "skirmish",
      kind: "mine",
      foe: skirmish.mode === "hotseat" ? "Pass and play" : `Computer · ${LEVEL_INFO[skirmish.level].name}`,
      side: skirmish.me,
      field: shortName(skirmish.scenarioId),
      round: skirmish.round,
      vp: skirmish.vp,
      open: onResume,
    });
  return rows;
}

const inColour = (side: Side | null) => (side === null ? undefined : ({ "--side": SIDES[side].color, "--name": sideInk(side) } as React.CSSProperties));
const leads = (side: Side | null) => (side === null ? "" : `You lead the ${SIDES[side].name}.`);

const Chat = () => (
  <span className="cb-chat">
    <Sign of="chat" size={16} /> New message
  </span>
);
const Time = ({ children }: { children: string }) => (
  <span className="cb-time" aria-label={`${children} left`}>
    <Sign of="clock" size={16} /> {children}
  </span>
);
const Forget = ({ row }: { row: Row }) => (
  <button className="md-icon" onClick={row.forget} aria-label={`Remove the battle on ${row.field} from this list`} title="Remove from this list">
    <Sign of="close" />
  </button>
);
/** The mark of the side I lead, on a plate in its colour. */
const Mine = ({ side }: { side: Side | null }) => (
  <span className="cb-stamp" style={inColour(side)} title={leads(side)}>
    {side === null ? <ActIcon act="orders" size={26} /> : <FactionMark side={side} size={26} />}
  </span>
);

const GROUPS: { kind: Kind; name: string }[] = [
  { kind: "mine", name: "Your move" },
  { kind: "theirs", name: "Their move" },
  { kind: "waiting", name: "Waiting for an opponent" },
  { kind: "over", name: "Finished" },
];

/** The battles in groups: what waits for me first and on a plate, then what I wait for. */
function Groups({ rows }: { rows: Row[] }) {
  return GROUPS.map(({ kind, name }) => {
    const of = rows.filter((r) => r.kind === kind);
    if (!of.length) return null;
    return (
      <section key={kind} className={`cb-group cb-${kind}`}>
        <h3>{name}</h3>
        <ul className="cb-rows">
          {of.map((r) => (
            <li key={r.key}>
              <button className="cb-row" data-battle={r.key} onClick={r.open} disabled={r.gone}>
                <Mine side={r.side} />
                <span className="cb-words">
                  <b className="cb-name">{r.foe}</b>
                  <span>
                    {r.note && `${r.note} · `}
                    {r.field}
                    {(kind === "mine" || kind === "theirs") && r.round && ` · round ${r.round}`}
                  </span>
                  {r.chat && <Chat />}
                </span>
                {r.time && <Time>{r.time}</Time>}
                <Sign of="next" size={16} />
              </button>
              {r.forget && <Forget row={r} />}
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

/** Half of a battle's score: a side, what it has, and whether it is up to that side. */
function Half({ side, name, vp, active, children }: { side: Side; name: string; vp?: number; active: boolean; children: React.ReactNode }) {
  return (
    <span className={active ? "cb-half cb-active" : "cb-half"} style={inColour(side)}>
      <span className="cb-words">
        <b className="cb-name">{name}</b>
        <span className="cb-what">{children}</span>
      </span>
      {vp !== undefined && <span className="cb-vp">{vp}</span>}
    </span>
  );
}

/** Every battle under way as its own score, as it stands over the battle: I on the left, and whose move it is in the colour of that side. */
function Boards({ rows }: { rows: Row[] }) {
  const under = rows.filter((r) => r.kind === "mine" || r.kind === "theirs");
  const rest = rows.filter((r) => r.kind === "waiting" || r.kind === "over");
  return (
    <>
      <ul className="cb-boards">
        {under.map((r) => {
          const me = r.side ?? 0;
          const foe = (1 - me) as Side;
          const mine = r.kind === "mine";
          return (
            <li key={r.key}>
              <button className={mine ? "cb-board cb-up" : "cb-board"} data-battle={r.key} onClick={r.open}>
                <span className="cb-top">
                  <b className="cb-name">{r.field}</b>
                  {r.chat && (
                    <span className="cb-chat" role="img" aria-label="New message" title="New message">
                      <Sign of="chat" size={16} />
                    </span>
                  )}
                  {r.round && <span>Round {r.round}</span>}
                  <Sign of="next" size={16} />
                </span>
                <span className="cb-score">
                  <Half side={me} name={r.side === null ? SIDES[0].name : "You"} vp={r.vp?.[me]} active={mine}>
                    {mine ? <>Your move{r.time && <Time>{r.time}</Time>}</> : "Waiting"}
                  </Half>
                  <Half side={foe} name={r.side === null ? SIDES[1].name : r.foe.split(" · ")[0]} vp={r.vp?.[foe]} active={!mine}>
                    {mine ? (r.key === "skirmish" ? r.foe.split(" · ")[1] : "Waiting") : "Their move"}
                  </Half>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <ul className="cb-rows cb-rest">
          {rest.map((r) => (
            <li key={r.key} className={`cb-${r.kind}`}>
              <button className="cb-row" data-battle={r.key} onClick={r.open} disabled={r.gone}>
                <span className="cb-words">
                  <b>{r.kind === "waiting" ? "Waiting for an opponent" : r.gone ? `Against ${r.foe}` : `${r.note!.split(" · ")[0]} against ${r.foe}`}</b>
                  <span>{[r.field, r.kind === "waiting" ? r.foe.toLowerCase() : r.gone ? r.note : r.note!.split(" · ")[1]].filter(Boolean).join(" · ")}</span>
                  {r.chat && <Chat />}
                </span>
                <Sign of="next" size={16} />
              </button>
              {r.forget && <Forget row={r} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The battles on this device, under way, waiting for an opponent and finished. */
export function BattleList({ look, skirmish, onResume, games, now, onOpen, onForget }: { look: BattleLook; skirmish: SavedSummary | null; onResume: () => void; games: OnlineEntry[]; now: number; onOpen: (e: OnlineEntry) => void; onForget: (e: OnlineEntry) => void }) {
  const rows = rowsOf(skirmish, onResume, games, now, onOpen, onForget);
  if (!rows.length) return null;
  return <div className="cb">{look === "groups" ? <Groups rows={rows} /> : <Boards rows={rows} />}</div>;
}
