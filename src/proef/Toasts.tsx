// The toasts of a battle in words, but not all as loud: what came of it stands out, who and where stay small.
import * as React from "react";
import { CARDS, CARD_TYPES, CardType, DIE, SIDES, Scenario, Side, TERRAIN, cardDef } from "../game/engine/data";
import { GameEvent, GameState, isHit } from "../game/engine/engine";
import { DICE_ROLL } from "../game/attackAnim";
import { FactionMark, GlyphShape, PennantIcon, VELLUM } from "../game/Glyph";
import { ActIcon } from "../game/ActIcon";
import { sideInk } from "../game/theme";
import { Look } from "./look";
import "./toasts.css";

type Ev = GameEvent & { n: number };
type Attack = Extract<Ev, { kind: "attack" }>;
const other = (s: Side): Side => (s === 0 ? 1 : 0);
const Svg = ({ children, size = 20, box = 24, label }: { children: React.ReactNode; size?: number; box?: number; label?: string }) => (
  <svg className="tt-svg" viewBox={`0 0 ${box} ${box}`} width={size} height={size} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
/** A unit as its counter on the map, a command or Dread card as a small card. */
export function Tok({ type, side, size = 30, mark }: { type: CardType; side: Side; size?: number; mark?: "gone" | "routed" | "cover" }) {
  const unit = CARDS[type].role === "unit";
  const { color, ink } = SIDES[side];
  return (
    <svg className={`tt-tok${mark === "gone" ? " tt-gone" : ""}`} viewBox="-15 -15 30 30" width={size} height={size} role="img" aria-label={`${SIDES[side].name} ${cardDef(type, side).name}`}>
      {!unit ? (
        <rect x="-10" y="-13.500" width="20" height="27" rx="2.500" fill={VELLUM} stroke={color} strokeWidth="2.200" />
      ) : side === 0 ? (
        <circle r="13.500" fill={VELLUM} stroke={color} strokeWidth="2.500" strokeDasharray={mark === "cover" ? "4 2.500" : undefined} />
      ) : (
        <path d="M-9-13H9L13-9V9L9 13H-9L-13 9V-9Z" fill={VELLUM} stroke={color} strokeWidth="2.500" strokeLinejoin="round" strokeDasharray={mark === "cover" ? "4 2.500" : undefined} />
      )}
      <g transform={unit ? "translate(-9.600 -9.600) scale(.8)" : "translate(-7.800 -7.800) scale(.65)"} color={ink}>
        <GlyphShape type={type} side={side} />
      </g>
      {mark === "gone" && <path d="M-11 11L11-11" stroke="#b0382c" strokeWidth="3.200" strokeLinecap="round" />}
    </svg>
  );
}
/** A card lost, torn across. */
const Torn = () => <Svg size={22} label="Card lost"><path d="M9.500 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h1.500l2-4.500-2.500-3 3-3.500-2-2.500z" fill="currentColor" fillOpacity=".25" /><path d="M14.500 3H17a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3l1.500-4.500-2.500-3 3-3.500-2-2.500z" fill="currentColor" fillOpacity=".25" /></Svg>;
/** A skull: off the board. */
const Skull = () => <Svg label="Off the board"><path d="M12 3a8 8 0 0 0-8 8c0 2.800 1.300 4.600 3 5.700V20h10v-3.300c1.700-1.100 3-2.900 3-5.700a8 8 0 0 0-8-8zM10.500 20v-2M13.500 20v-2" /><circle cx="9" cy="11.500" r="1.500" fill="currentColor" /><circle cx="15" cy="11.500" r="1.500" fill="currentColor" /></Svg>;
/** A white flag: routed. */
const Flag = () => <Svg label="Routed"><path d="M5.500 21.500V3M5.500 4c4-2 7 2 13 0v9c-6 2-9-2-13 0" /></Svg>;
const Shield = () => <Svg label="In cover"><path d="M12 3l7.500 2.500V11c0 5-3 8.500-7.500 10.500C7.500 19.500 4.500 16 4.500 11V5.500z" fill="currentColor" fillOpacity=".22" /></Svg>;
const Tent = () => <Svg label="Camp"><path d="M12 5.500L3 19.500h18zM12 5.500L10.500 3M12 5.500L13.500 3M12 12.500l-3.500 7M12 12.500l3.500 7" /></Svg>;

const ROLLED = new WeakSet<object>();
function useRoll(ev: Attack, again?: boolean) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [rolling, setRolling] = React.useState(!reduce && (again || !ROLLED.has(ev)));
  const throwIt = () => ev.rolls.map(() => Math.floor(Math.random() * DIE));
  const [faces, setFaces] = React.useState(throwIt);
  React.useEffect(() => {
    if (!rolling) return;
    ROLLED.add(ev);
    const spin = window.setInterval(() => setFaces(throwIt()), 80);
    const stop = window.setTimeout(() => setRolling(false), DICE_ROLL * 1000);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
    };
  }, [rolling, ev]);
  return { rolling, faces: rolling ? faces : ev.rolls };
}
const NAMES = CARD_TYPES.flatMap((type) => ([0, 1] as Side[]).map((side) => ({ type, side, name: cardDef(type, side).name }))).sort((a, b) => b.name.length - a.name.length);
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
  state?: GameState;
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
  /** The unit or card it is about. */
  who?: { type: CardType; side: Side };
  /** The picture of what came of it. */
  icon?: React.ReactNode;
}
const RESULT = {
  miss: { head: "Miss", weight: 1, icon: undefined },
  hit: { head: "Hit: 1 card lost", weight: 2, icon: <Torn /> },
  eliminated: { head: "Off the board", weight: 3, icon: <Skull /> },
  routed: { head: "Routed", weight: 3, icon: <Flag /> },
  cover: { head: "In cover", weight: 2, icon: <Shield /> },
} as const;
const cards = (n: number | string) => `+${n} card${Number(n) === 1 ? "" : "s"}`;

export function toastNotes(events: Ev[], c: Ctx): Note[] {
  const out: Note[] = [];
  const N = ({ type, side }: { type: CardType; side: Side }) => <b className="tx-name" style={{ "--s": sideInk(side) } as React.CSSProperties}><Tok type={type} side={side} size={22} />{cardDef(type, side).name}</b>;
  const S = ({ side }: { side: Side }) => <b style={{ "--s": sideInk(side) } as React.CSSProperties}>{SIDES[side].name}</b>;
  const ground = (hex: number) => TERRAIN[c.sc.terrain[hex]!].name.toLowerCase();
  /** What the sentence before said of a unit: it is back, it rallied. It goes with that unit's order. */
  let lead: { type: CardType; side: Side; head: string; words: string; n: number } | null = null;
  const flush = () => {
    if (lead) out.push({ key: lead.n, weight: 2, side: lead.side, who: { type: lead.type, side: lead.side }, icon: lead.words === "rallied" ? <Flag /> : <Tent />, head: lead.head, line: <N type={lead.type} side={lead.side} /> });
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
      put({ key: ev.n, weight, side: ev.side, head, icon, who: { type: ev.unit, side: ev.side }, dull: ev.result === "miss", roll: ev, line: <><N type={ev.unit} side={ev.side} /> at {ts === ev.side && <b className="tx-own">its own </b>}<N type={ev.target} side={ts} /></> }, ev.unit);
    } else if (ev.kind === "bid") {
      const v = ([0, 1] as Side[]).map((s) => (ev.types[s] ? cardDef(ev.types[s]!, s).initiative : 0));
      put({ key: ev.n, weight: 2, side: ev.winner, icon: <FactionMark side={ev.winner} size={22} />, head: c.you && ev.winner === c.viewer ? "You go first" : `${SIDES[ev.winner].name} goes first`, line: <><S side={0} /> bid {v[0]}, <S side={1} /> {v[1]}{ev.tie && ": a tie"}</> });
    } else if (ev.kind === "score") {
      put({ key: ev.n, weight: 1, line: <>End of round: <S side={0} /> <b>{ev.held[0]}</b>, <S side={1} /> <b>{ev.held[1]}</b></> });
    } else if (ev.kind === "move") {
      const to = <><N type={ev.unit} side={ev.side} /> to the {ground(ev.to)}</>;
      if (ev.by !== undefined) put({ key: ev.n, weight: 2, side: ev.by, icon: <Flag />, who: { type: ev.unit, side: ev.side }, head: "Driven back", line: to });
      else if (ev.side !== c.viewer || c.again) {
        // Giants that march together: one message.
        if (moved && before?.kind === "move" && before.by === undefined && before.to === ev.to) (moved.line = <><N type={before.unit} side={before.side} />, {to}</>), (moved.key = ev.n);
        else put({ key: ev.n, weight: 1, side: ev.side, who: { type: ev.unit, side: ev.side }, line: to }, ev.unit);
      }
    } else if (ev.kind === "capture") {
      const vp = c.sc.objectives[ev.to];
      put({ key: ev.n, weight: 3, side: ev.side, icon: <PennantIcon value={vp} owner={ev.side} size={26} />, who: { type: ev.unit, side: ev.side }, head: "Banner raised", line: <><N type={ev.unit} side={ev.side} />, worth {vp} VP</> }, ev.unit);
    } else say(ev, before, moved);
  });
  flush();
  return out;

  function say(ev: Extract<Ev, { kind: "other" }>, before: Ev | undefined, moved: Note | undefined) {
    const { side, text, act } = ev;
    const foe = other(side);
    const own = named(text, side);
    const who = own[0];
    const add = (note: Omit<Note, "key" | "side">) => put({ key: ev.n, side, who: who && { type: who, side }, ...note }, who);
    const whole = () => (flush(), void out.push({ key: ev.n, weight: 1, side, line: text }));
    const me = who && <N type={who} side={side} />;
    let m: RegExpMatchArray | null;
    if (!act) {
      if (who && / returns to /.test(text)) return flush(), void (lead = { type: who, side, head: "Back on the board", words: "back from the camp", n: ev.n });
      if (who && / rallies\.$/.test(text)) return flush(), void (lead = { type: who, side, head: "Rallied", words: "rallied", n: ev.n });
      if (/ leaves the .*routed/.test(text)) {
        const ts: Side = /its own/.test(text) ? side : foe;
        const [t] = named(text, ts);
        if (t) return add({ weight: 1, who: { type: t, side: ts }, line: <><N type={t} side={ts} /> not driven back</> });
      }
      if (/yields|resign|time/i.test(text)) return add({ weight: 3, icon: <Flag />, head: text.replace(/\.$/, "") });
      return whole();
    }
    if ((m = text.match(/: \+(\d+) paths?, (?:\+(\d+) Dread)?/)) && who) {
      const head = `+${m[1]} path${m[1] === "1" ? "" : "s"}`;
      const dread = m[2] ? <>, +{m[2]}&nbsp;Dread</> : null;
      if (moved) return void Object.assign(moved, { weight: 2, icon: <ActIcon act="move" size={23} />, head, line: <>{moved.line}{dread}</> });
      return add({ weight: 2, icon: <ActIcon act="move" size={23} />, head, line: <>{me}{dread}</> });
    }
    if (/target marker leaves/.test(text) && who) {
      if (moved) return void Object.assign(moved, { weight: 2, icon: <ActIcon act="aim" size={23} />, head: "Aim lost" });
      return add({ weight: 2, icon: <ActIcon act="aim" size={23} />, head: "Aim lost", line: me });
    }
    if (!who) return whole();
    switch (act) {
      case "hold":
        return add({ weight: 1, line: <><S side={side} /> discards {cardDef(who, side).name}</> });
      case "fallback":
        return add({ weight: 1, line: <>{me} back to the reserve</> });
      case "recover":
        return add({ weight: 1, line: <>{me} out of cover</> });
      case "camp":
        return add({ weight: 2, icon: <Tent />, head: "Camp moved", line: <>{me}, to the {text.match(/camp to the ([^.]+)\./)?.[1]}</> });
      case "push":
        return add({ weight: 2, icon: <ActIcon act="push" size={23} />, head: "Back in the hand", line: own[1] ? <><N type={own[1]} side={side} />, by {me}</> : me });
      case "aim": {
        const units = (text.match(/there now: (.*)\)/)?.[1] ?? "").split(", ").flatMap((x) => ([0, 1] as Side[]).filter((s) => x.startsWith(SIDES[s].name)).flatMap((s) => named(x, s).map((type) => ({ type, side: s }))));
        return add({ weight: 2, icon: <ActIcon act="aim" size={23} />, head: "Taking aim", line: <>{me} at {units.length ? units.map((u, i) => <React.Fragment key={i}>{i ? ", " : ""}<N {...u} /></React.Fragment>) : <>the {text.match(/ to the (.+?), \d+ hexes/)?.[1]}</>}</> });
      }
      case "fix":
        return add({ weight: 2, icon: <Tok type="static" side={side} size={28} mark="gone" />, head: "Dread gone", line: <>{me}{/ 1 card is drawn/.test(text) && " draws 1 card"}</> });
      case "conceal":
        return add({ weight: 2, icon: <Tok type="static" side={foe} size={28} />, head: "+1 Dread", line: <>{me} to the <S side={foe} /></> });
      case "rally":
        return add({ weight: 2, icon: <ActIcon act="rally" size={23} />, head: cards(text.match(/draws (\d+)/)?.[1] ?? 1), line: <>{me} draws</> });
      case "reinforce": {
        const [added, rest = ""] = text.split(" added to the discard pile.");
        const picks = named(added.slice(added.indexOf(". ") + 2), side);
        const kinds = [...new Set(picks)];
        const back = /returns? to/.test(rest);
        const up = /rall(y|ies)\./.test(rest);
        return add({ weight: 2, icon: <ActIcon act="reinforce" size={23} />, head: cards(picks.length), line: <>{kinds.map((t, i) => { const n = picks.filter((x) => x === t).length; return <React.Fragment key={t}>{i ? ", " : ""}{n > 1 && `${n} × `}<N type={t} side={side} /></React.Fragment>; })}{back && ", back on the board"}{up && (back ? " and rallied" : ", rallied")}</> });
      }
      default:
        return whole();
    }
  }
}

// ---------------------------------------------------------------- on screen

function Dice({ ev, rolling, faces }: { ev: Attack; rolling: boolean; faces: number[] }) {
  return (
    <span className="tx-dice" title={`${ev.need} or more needed, or a 0`}>
      <small>{ev.need}+</small>
      <span aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
        {faces.map((r, i) => <i key={i} className={`md-die${rolling ? " md-die-rolling" : isHit(r, ev.need) ? " md-die-hit" : ""}`}>{r}</i>)}
      </span>
    </span>
  );
}
type Style = Exclude<Look, "nu">;
function Shown({ note, look, dice, rolling }: { note: Note; look: Style; dice?: React.ReactNode; rolling?: boolean }) {
  const weight = rolling ? 1 : note.weight;
  // Kop: the counter stands large on the left. Zin: small counters in the sentence. Klein en groot: what came of it as a picture.
  const icon = !rolling && look !== "kop" && note.icon;
  const head = note.head && (
    <span className={`tx-head${note.dull || rolling ? " tx-dull" : ""}`}>
      {icon}
      {rolling ? "Rolling…" : note.head}
    </span>
  );
  const big = look === "kop" && (note.who ? <Tok {...note.who} size={note.head ? 42 : 28} /> : note.icon);
  return (
    <div className={`tx tx-${look} tx-w${weight}${note.head ? "" : " tx-plain"}`} style={note.side === undefined ? undefined : ({ "--c": SIDES[note.side].color } as React.CSSProperties)}>
      {look === "zin" ? (
        <p>{head} {note.line} {dice}</p>
      ) : (
        <>
          {big && <span className="tx-big">{big}</span>}
          <div className="tx-body">
            {(head || dice) && <div className="tx-top">{head}{dice}</div>}
            {note.line && <p>{note.line}</p>}
          </div>
        </>
      )}
    </div>
  );
}
function Rolled({ note, look, again }: { note: Note; look: Style; again?: boolean }) {
  const { rolling, faces } = useRoll(note.roll!, again);
  return <Shown note={note} look={look} rolling={rolling} dice={<Dice ev={note.roll!} rolling={rolling} faces={faces} />} />;
}
export const Notes = ({ notes, look, again }: { notes: Note[]; look: Style; again?: boolean }) => (
  <>{notes.map((n) => (n.roll ? <Rolled key={n.key} note={n} look={look} again={again} /> : <Shown key={n.key} note={n} look={look} />))}</>
);

/** The new toasts over the map, in the look chosen. */
export function BattleToasts({ look, events, id, ctx }: { look: Look; events: Ev[]; id: string; ctx: Ctx }) {
  const notes = toastNotes(events, ctx);
  if (!notes.length || look === "nu") return null;
  return <div key={id} className="md-banner tx-over" role="status"><Notes notes={notes} look={look} again={ctx.again} /></div>;
}

// ---------------------------------------------------------------- the other messages

export const RoundToast = ({ round, first, reshuffled }: { round: number; first: boolean; reshuffled: boolean }) => (
  <div className="tt-round" aria-label={`Round ${round}. ${first ? "The battle begins. " : ""}Draw 4 cards.${reshuffled ? " Your discard pile is shuffled into a new deck." : ""}`}>
    <b>Round {round}</b>
    <span>
      <i>4 new cards</i>
      {reshuffled && <i>New deck</i>}
    </span>
  </div>
);
export const NoHistoryToast = () => <><Svg size={22}><path d="M4 12a8 8 0 1 0 2.600-5.900M4 3.500v4h4M12 8v4.500l3 2" /></Svg><span>Opens after the first bids</span></>;
export const ChatToast = ({ side, name, text }: { side: Side; name: string; text: string }) => (
  <>
    <span className="tt-chat" style={{ color: sideInk(side) }}><Svg size={22}><path d="M6 4.500h12A2.500 2.500 0 0 1 20.500 7v7a2.500 2.500 0 0 1-2.500 2.500h-6l-4.500 4v-4H6A2.500 2.500 0 0 1 3.500 14V7A2.500 2.500 0 0 1 6 4.500zM8 10.500h8" /></Svg></span>
    <span className="tt-clip"><b style={{ color: sideInk(side) }}>{name}</b> {text}</span>
  </>
);
export const NoLink = () => <Svg size={22}><path d="M3 9.500a13 13 0 0 1 18 0M6.500 13.500a8 8 0 0 1 11 0M10 17a3 3 0 0 1 4 0M4 3.500l16 17" /></Svg>;
