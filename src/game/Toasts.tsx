/** @jsxImportSource ./words */
// The messages of a battle as slips of the playing cards: a stamp for what was done, what came of it in large, who and where small.
import * as React from "react";
import { CARD_TYPES, CardType, Scenario, Side, TERRAIN, isGiant } from "./engine/data";
import { GameEvent } from "./engine/engine";
import { SIDES, cardDef, onWorld, told } from "./world";
import { type ActIconKind, ActStamp } from "./ActIcon";
import { CardBack, SmallCard } from "./CardPicture";
import { decidedAt } from "./attackAnim";
import { sideInk } from "./theme";
import { DiceInPlace, DiceOnTable, needed, thrownIn, useThrow } from "./DiceRoll";
import "./toasts.css";

type Ev = GameEvent & { n: number };
type Attack = Extract<Ev, { kind: "attack" }>;
const other = (s: Side): Side => (s === 0 ? 1 : 0);
const namesNow = () => CARD_TYPES.flatMap((type) => ([0, 1] as Side[]).map((side) => ({ type, side, name: cardDef(type, side).name }))).sort((a, b) => b.name.length - a.name.length);
let NAMES = namesNow();
onWorld(() => (NAMES = namesNow()));
/** The units and cards of a side named in a sentence, in order. */
function named(text: string, side: Side): CardType[] {
  const out: CardType[] = [];
  for (let i = 0; i < text.length; ) {
    const hit = NAMES.find((n) => n.side === side && text.startsWith(n.name, i));
    if (hit) out.push(hit.type);
    i += hit ? hit.name.length : 1;
  }
  return out;
}

interface Ctx {
  sc: Scenario;
  viewer: Side;
  again?: boolean;
  /** Against the computer: "You" is the viewer. */
  you?: boolean;
}
/** One message. `weight`: 1 in passing, 2 worth a look, 3 changes the battle. */
export interface Note {
  key: number;
  weight: 1 | 2 | 3;
  side?: Side;
  /** What came of it: the words that stand out. */
  head?: React.ReactNode;
  dull?: boolean;
  /** Who and where. */
  line?: React.ReactNode;
  roll?: Attack;
  /** The stamp: what was done, or what came of it. */
  icon?: ActIconKind;
  /** The cards it is about, shown as cards. */
  cards?: { type: CardType; side: Side; dim?: boolean; /** More than one of the same: shown once, with how many. */ n?: number }[];
}
const RESULT = {
  miss: { head: "Miss", weight: 2, icon: undefined },
  hit: { head: "Hit: card lost", weight: 2, icon: undefined },
  eliminated: { head: "Off the board", weight: 3, icon: "gone" },
  routed: { head: "Routed", weight: 3, icon: "routed" },
  cover: { head: "In cover", weight: 2, icon: "cover" },
} as const;
const attackAct = (ev: Attack): ActIconKind => (ev.blast ? "blast" : ev.suppress ? "suppress" : isGiant(ev.target) ? "fell" : "shoot");
const cards = (n: number | string) => `+${n} card${Number(n) === 1 ? "" : "s"}`;

export function toastNotes(events: Ev[], c: Ctx): Note[] {
  const out: Note[] = [];
  const N = ({ type, side }: { type: CardType; side: Side }) => <b style={{ "--name": sideInk(side) } as React.CSSProperties}>{cardDef(type, side).name}</b>;
  const S = ({ side }: { side: Side }) => <b style={{ "--name": sideInk(side) } as React.CSSProperties}>{SIDES[side].name}</b>;
  const ground = (hex: number) => TERRAIN[c.sc.terrain[hex]!]?.name.toLowerCase() ?? "next hex";
  /** What the sentence before said of a unit: it is back, it rallied. It goes with that unit's order. */
  let lead: { type: CardType; side: Side; head: string; words: string; n: number } | null = null;
  const flush = () => {
    if (lead) out.push({ key: lead.n, weight: 2, side: lead.side, icon: lead.words === "rallied" ? "rally" : "camp", head: lead.head, line: <N type={lead.type} side={lead.side} /> });
    lead = null;
  };
  const put = (note: Note, type?: CardType) => {
    if (lead && lead.type === type) {
      const words = lead.words;
      note.line = <>{note.line}, {words}</>;
      lead = null;
    } else flush();
    out.push(note);
  };
  events.forEach((ev, i) => {
    const before = events[i - 1];
    const last = out[out.length - 1];
    /** The move this sentence belongs to, when it is on screen. */
    const moved = before?.kind === "move" && last?.key === before.n ? last : undefined;
    if (ev.kind === "attack") {
      const ts = ev.targetSide ?? other(ev.side);
      const { head, weight, icon } = RESULT[ev.result];
      put({ key: ev.n, weight, side: ev.side, head, icon: icon ?? attackAct(ev), dull: ev.result === "miss", roll: ev, line: <><N type={ev.unit} side={ev.side} /> at {ts === ev.side && <b className="tt-own">its own </b>}<N type={ev.target} side={ts} /></> }, ev.unit);
    } else if (ev.kind === "bid") {
      const v = ([0, 1] as Side[]).map((s) => (ev.types[s] ? cardDef(ev.types[s]!, s).initiative : 0));
      put({ key: ev.n, weight: 2, side: ev.winner, icon: "bid", cards: ([0, 1] as Side[]).flatMap((s) => (ev.types[s] ? [{ type: ev.types[s]!, side: s, dim: s !== ev.winner }] : [])), head: c.you && ev.winner === c.viewer ? "You go first" : `${SIDES[ev.winner].name} goes first`, line: ev.tie ? <>Both bid {v[0]}: the initiative holder goes first</> : <>{Math.max(v[0]!, v[1]!)} beats {Math.min(v[0]!, v[1]!)}</> });
    } else if (ev.kind === "score") {
      put({ key: ev.n, weight: 1, icon: "capture", line: <>End of round: <S side={0} /> <b>{ev.held[0]}</b>, <S side={1} /> <b>{ev.held[1]}</b></> });
    } else if (ev.kind === "move") {
      const to = <><N type={ev.unit} side={ev.side} /> to the {ground(ev.to)}</>;
      if (ev.by !== undefined) put({ key: ev.n, weight: 2, side: ev.by, icon: "routed", head: "Driven back", line: to });
      else if (ev.side !== c.viewer || c.again) {
        // Giants that march together: one message.
        if (moved && before?.kind === "move" && before.by === undefined && before.to === ev.to) (moved.line = <><N type={before.unit} side={before.side} />, {to}</>), (moved.key = ev.n);
        else put({ key: ev.n, weight: 1, side: ev.side, icon: "move", line: to }, ev.unit);
      }
    } else if (ev.kind === "capture") {
      const vp = c.sc.objectives[ev.to];
      put({ key: ev.n, weight: 3, side: ev.side, icon: "capture", head: "Banner raised", line: <><N type={ev.unit} side={ev.side} />, worth {vp} VP</> }, ev.unit);
    } else say(ev, before, moved);
  });
  flush();
  return out;

  function say(ev: Extract<Ev, { kind: "other" }>, before: Ev | undefined, moved: Note | undefined) {
    const { side, act } = ev;
    const text = told(ev.text);
    const foe = other(side);
    const own = named(text, side);
    const who = own[0];
    const add = (note: Omit<Note, "key" | "side">) => put({ key: ev.n, side, icon: act, ...note }, who);
    const whole = () => (flush(), void out.push({ key: ev.n, weight: 1, side, icon: act, line: text }));
    const me = who && <N type={who} side={side} />;
    let m: RegExpMatchArray | null;
    if (!act) {
      if (who && / returns to /.test(text)) return flush(), void (lead = { type: who, side, head: "Back on the board", words: "back from the camp", n: ev.n });
      if (who && / rallies\.$/.test(text)) return flush(), void (lead = { type: who, side, head: "Rallied", words: "rallied", n: ev.n });
      if (/ leaves the .*routed/.test(text)) {
        const ts: Side = /its own/.test(text) ? side : foe;
        const [t] = named(text, ts);
        if (t) return add({ weight: 1, icon: "routed", line: <><N type={t} side={ts} /> not driven back</> });
      }
      if (/yields|resign|time/i.test(text)) return add({ weight: 3, icon: "routed", head: text.replace(/\.$/, "") });
      return whole();
    }
    if ((m = text.match(/: \+(\d+) paths?, (?:\+(\d+) )?/)) && who) {
      const head = `+${m[1]} path${m[1] === "1" ? "" : "s"}`;
      const dread = m[2] ? <>, +{m[2]}&nbsp;Dread</> : null;
      if (moved) return void Object.assign(moved, { weight: 2, icon: "move", head, line: <>{moved.line}{dread}</> });
      return add({ weight: 2, icon: "move", head, line: <>{me}{dread}</> });
    }
    if (/target marker leaves/.test(text) && who) {
      if (moved) return void Object.assign(moved, { weight: 2, icon: "aim", head: "Aim lost" });
      return add({ weight: 2, icon: "aim", head: "Aim lost", line: me });
    }
    if (!who) return whole();
    switch (act) {
      case "hold":
        return add({ weight: 1, icon: "hold", line: <><S side={side} /> discards {cardDef(who, side).name}</> });
      case "fallback":
        return add({ weight: 1, line: <>{me} back to the reserve</> });
      case "recover":
        return add({ weight: 1, line: <>{me} out of cover</> });
      case "camp":
        return add({ weight: 2, icon: "camp", head: "Camp moved", line: <>{me}, to the {text.match(/camp to the ([^.]+)\./)?.[1]}</> });
      case "push":
        return add({ weight: 2, icon: "push", cards: own[1] ? [{ type: own[1], side }] : undefined, head: "Back in the hand", line: own[1] ? <><N type={own[1]} side={side} />, by {me}</> : me });
      case "aim": {
        const units = (text.match(/there now: (.*)\)/)?.[1] ?? "").split(", ").flatMap((x) => ([0, 1] as Side[]).filter((s) => x.startsWith(SIDES[s].name)).flatMap((s) => named(x, s).map((type) => ({ type, side: s }))));
        return add({ weight: 2, icon: "aim", head: "Taking aim", line: <>{me} at {units.length ? units.map((u, i) => <React.Fragment key={i}>{i ? ", " : ""}<N {...u} /></React.Fragment>) : <>the {text.match(/ to the (.+?), \d+ hexes/)?.[1]}</>}</> });
      }
      case "fix":
        return add({ weight: 2, icon: "fix", head: "Dread gone", line: <>{me}{/ 1 card is drawn/.test(text) && " draws 1 card"}</> });
      case "conceal":
        return add({ weight: 2, icon: "conceal", head: "+1 Dread", line: <>{me} to the <S side={foe} /></> });
      case "rally":
        return add({ weight: 2, icon: "rally", head: cards(text.match(/draws (\d+)/)?.[1] ?? 1), line: <>{me} draws</> });
      case "reinforce": {
        const [added, rest = ""] = text.split(" added to the discard pile.");
        const picks = named(added.slice(added.indexOf(". ") + 2), side);
        const kinds = [...new Set(picks)];
        const back = /returns? to/.test(rest);
        const up = /rall(y|ies)\./.test(rest);
        const many = (t: CardType) => picks.filter((x) => x === t).length;
        const then = [back && "back on the board", up && "rallied"].filter(Boolean).join(" and ");
        // On a phone the pictures say which cards: their names are left out there, and the message is one line high.
        const names = <span className="tt-names">{kinds.map((t, i) => <React.Fragment key={t}>{i ? ", " : ""}<span className="tt-kind">{many(t) > 1 && `${many(t)} × `}<N type={t} side={side} /></span></React.Fragment>)}{then && ", "}</span>;
        return add({ weight: 2, icon: "reinforce", cards: kinds.map((type) => ({ type, side, n: many(type) })), head: cards(picks.length), line: <>{names}{then}</> });
      }
      default:
        return whole();
    }
  }
}

// ---------------------------------------------------------------- on screen

const inSide = (side?: Side) => (side === undefined ? undefined : ({ "--side": SIDES[side].color } as React.CSSProperties));
function Shown({ note, waits }: { note: Note; waits?: boolean }) {
  const { side, icon, line, cards } = note;
  return (
    <div className={`tt tt-w${note.weight}${note.dull ? " tt-dull" : ""}${waits ? " tt-wait" : ""}`} style={inSide(side)} aria-hidden={waits || undefined}>
      {icon && <ActStamp act={icon} side={side} />}
      <div className="tt-body">
        {note.head && <div className="tt-top"><b className="tt-head">{note.head}</b></div>}
        {line && <p>{line}</p>}
      </div>
      {cards && <span className="tt-cards">{cards.map((c, i) => <span key={i} className={c.dim ? "tt-dim" : undefined}><SmallCard type={c.type} side={c.side} width={36} />{(c.n ?? 1) > 1 && <b className="tt-many" aria-hidden="true">×{c.n}</b>}</span>)}</span>}
    </div>
  );
}
/** An attack: its dice roll over the battlefield to the message, or in it (`inside`) where a Blast has one for every unit. */
function Attacked({ note, inside, mine, foot }: { note: Note; inside: boolean; mine: boolean; foot?: boolean }) {
  const ev = note.roll!;
  const { t, done } = useThrow(ev);
  const dice = thrownIn([ev]);
  const act = done ? note.icon! : attackAct(ev);
  /** The outcome takes the place of "Rolling…". The message is as wide as the wider of the two: nothing jumps when the dice lie. */
  const head = (text: React.ReactNode, on: boolean) => <b className={on ? "tt-head" : "tt-head tt-not-yet"} aria-hidden={!on}>{text}</b>;
  return (
    <>
      <div className={`tt tt-w${done ? note.weight : 2}${!done || note.dull ? " tt-dull" : ""}`} style={inSide(note.side)}>
        <ActStamp key={act} act={act} side={note.side} />
        <div className="tt-body">
          <div className="tt-top">
            <span className="tt-heads">{head("Rolling…", !done)}{head(note.head, done)}</span>
            {inside && <small>{needed(ev.need)}</small>}
          </div>
          <p>{note.line}</p>
        </div>
        {inside && <DiceInPlace dice={dice} t={t} done={done} size={38} />}
      </div>
      {!inside && <DiceOnTable dice={dice} t={t} done={done} mine={mine} foot={foot} />}
    </>
  );
}
/** What an attack led to in the same order, such as the end of the round: it has its place, and is said once the dice have decided it. */
function Later({ note, roll }: { note: Note; roll: Attack }) {
  return <Shown note={note} waits={!useThrow(roll).done} />;
}
/** What just happened: at the foot of the map (`foot`), or on a computer in the bar over it. */
export const BattleToasts = ({ notes, viewer, foot }: { notes: Note[]; viewer?: Side; foot?: boolean }) => {
  const blast = notes.filter((n) => n.roll).length > 1;
  /** The last attack among them, and the one that is decided last. */
  const last = notes.reduce((at, n, i) => (n.roll ? i : at), -1);
  const longest = notes.reduce<Attack | undefined>((a, n) => (n.roll && (!a || decidedAt(n.roll) > decidedAt(a)) ? n.roll : a), undefined);
  return (
    <div className="md-banner" role="status">
      {notes.map((n, i) =>
        n.roll ? <Attacked key={n.key} note={n} inside={blast} mine={n.side === viewer} foot={foot} /> : longest && i > last ? <Later key={n.key} note={n} roll={longest} /> : <Shown key={n.key} note={n} />,
      )}
    </div>
  );
};
/** The dice of an attack in History, thrown over the battlefield again each time it comes on the map. */
export function DiceLookingBack({ attacks, viewer }: { attacks: Attack[]; viewer: Side }) {
  const { t, done } = useThrow(attacks[0], true);
  return (
    <div className="md-banner">
      <DiceOnTable dice={thrownIn(attacks)} t={t} done={done} mine={attacks[0].side === viewer} foot />
    </div>
  );
}

// ---------------------------------------------------------------- the other messages

/** A new round: the cards that are drawn, on their faces, and the round. */
export const RoundToast = ({ round, first, reshuffled, side }: { round: number; first: boolean; reshuffled: boolean; side: Side }) => (
  <div className="md-round-banner" aria-live="polite" aria-label={`Round ${round}. ${first ? "The battle begins. " : ""}Draw 4 cards.${reshuffled ? " Your discard pile is shuffled into a new deck." : ""}`}>
    <span className="tt-fan" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <i key={i} style={{ "--i": i - 1.5 } as React.CSSProperties}>
          <CardBack side={side} />
        </i>
      ))}
    </span>
    <b>Round {round}</b>
    <small>{reshuffled ? "4 new cards, from a new deck" : "4 new cards"}</small>
  </div>
);
/** History, tapped before there is anything to look back on. */
export const NoHistoryToast = () => (
  <div className="md-chat-toast md-no-history" role="status">
    <ActStamp act="history" />
    <span className="tt-said">
      <b>No history yet</b>
      <span>Opens after the first bids</span>
    </span>
  </div>
);
export const ChatToast = ({ side, name, text, onOpen }: { side: Side; name: string; text: string; onOpen: () => void }) => (
  <button className="md-chat-toast" onClick={onOpen} aria-label={`New message from ${name}: ${text}. Open the chat`} translate="no">
    <ActStamp act="chat" side={side} />
    <span className="tt-said">
      <b style={{ color: sideInk(side) }} translate="no">{name}</b>
      <span translate="no">{text}</span>
    </span>
  </button>
);
