// The toasts of a battle in pictures: who, what, and how it ended, on one line.
import * as React from "react";
import { ActionId, CARDS, CARD_TYPES, CardType, DIE, SIDES, Scenario, Side, TERRAIN, cardDef } from "../game/engine/data";
import { GameEvent, GameState, isHit } from "../game/engine/engine";
import { DICE_ROLL } from "../game/attackAnim";
import { ActIcon, ActIconKind, AimMark, FactionMark, GlyphShape, PathMark, PennantIcon, VELLUM } from "../game/Glyph";
import { sideInk } from "../game/theme";
import { Look } from "./look";
import "./toasts.css";

type Ev = GameEvent & { n: number };
type Attack = Extract<Ev, { kind: "attack" }>;
const other = (s: Side): Side => (s === 0 ? 1 : 0);

// ---------------------------------------------------------------- pictures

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
const Svg = ({ children, size = 20, box = 24, label }: { children: React.ReactNode; size?: number; box?: number; label?: string }) => (
  <svg className="tt-svg" viewBox={`0 0 ${box} ${box}`} width={size} height={size} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
/** A card lost, torn across. */
const Torn = () => <Svg size={22} label="Card lost"><path d="M9.500 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h1.500l2-4.500-2.500-3 3-3.500-2-2.500z" fill="currentColor" fillOpacity=".25" /><path d="M14.500 3H17a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3l1.500-4.500-2.500-3 3-3.500-2-2.500z" fill="currentColor" fillOpacity=".25" /></Svg>;
/** A skull: off the board. */
const Skull = () => <Svg label="Off the board"><path d="M12 3a8 8 0 0 0-8 8c0 2.800 1.300 4.600 3 5.700V20h10v-3.300c1.700-1.100 3-2.900 3-5.700a8 8 0 0 0-8-8zM10.500 20v-2M13.500 20v-2" /><circle cx="9" cy="11.500" r="1.500" fill="currentColor" /><circle cx="15" cy="11.500" r="1.500" fill="currentColor" /></Svg>;
/** A white flag: routed. */
const Flag = () => <Svg label="Routed"><path d="M5.500 21.500V3M5.500 4c4-2 7 2 13 0v9c-6 2-9-2-13 0" /></Svg>;
const Shield = () => <Svg label="In cover"><path d="M12 3l7.500 2.500V11c0 5-3 8.500-7.500 10.500C7.500 19.500 4.500 16 4.500 11V5.500z" fill="currentColor" fillOpacity=".22" /></Svg>;
/** An arrow past the target. */
const Wide = () => <Svg label="Miss"><path d="M3 18L18.500 6.500M12.500 5.500l6.500.500-1.500 6.500" /><path d="M4 7.500a5 5 0 0 1 5-3.500M20 16a5 5 0 0 1-5 4" strokeDasharray="1.500 3" /></Svg>;
const Tent = () => <Svg label="Camp"><path d="M12 5.500L3 19.500h18zM12 5.500L10.500 3M12 5.500L13.500 3M12 12.500l-3.500 7M12 12.500l3.500 7" /></Svg>;
const To = () => <Svg size={16}><path d="M4 12h15M12.500 5.500L19 12l-6.500 6.500" /></Svg>;
/** Cards in the hand, on the discard pile, in the deck. */
const CardN = ({ n, dread, label }: { n: string; dread?: Side; label: string }) => (
  <span className="tt-num" role="img" aria-label={label} title={label}>
    {n}
    {dread !== undefined ? <Tok type="static" side={dread} size={26} /> : <Svg size={18}><rect x="6" y="3" width="12" height="18" rx="2" fill="currentColor" fillOpacity=".2" /></Svg>}
  </span>
);
const Paths = ({ n, side }: { n: string; side: Side }) => (
  <span className="tt-num" title={`${n} new paths`}>
    +{n}
    <svg viewBox="-7 -7 14 14" width="22" height="22" role="img" aria-label="new paths"><PathMark x={0} y={0} side={side} title="" scale={1.15} /></svg>
  </span>
);
const Aim = ({ side, off }: { side: Side; off?: boolean }) => (
  <svg viewBox="-10 -10 20 20" width="26" height="26" role="img" aria-label="target marker" className="tt-svg">
    <AimMark side={side} />
    {off && <path d="M-7 7L7-7" stroke="#b0382c" strokeWidth="2.400" strokeLinecap="round" />}
  </svg>
);

// ---------------------------------------------------------------- the dice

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
const RESULT = {
  miss: { icon: <Wide />, word: "Miss" },
  hit: { icon: <Torn />, word: "−1 card" },
  eliminated: { icon: <Skull />, word: "Off board" },
  routed: { icon: <Flag />, word: "Routed" },
  cover: { icon: <Shield />, word: "Cover" },
};
const actOf = (ev: Attack): ActionId => (ev.blast ? "blast" : ev.suppress ? "suppress" : ev.target.startsWith("giant") ? "fell" : "shoot");

function Roll({ ev, again }: { ev: Attack; again?: boolean }) {
  const { rolling, faces } = useRoll(ev, again);
  const { icon, word } = RESULT[ev.result];
  return (
    <span className="tt-roll">
      <span className="tt-need" title={`${ev.need} or more needed, or a 0`}>{ev.need}+</span>
      <span className="tt-dice" aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
        {faces.map((r, i) => (
          <i key={i} className={`md-die${rolling ? " md-die-rolling" : isHit(r, ev.need) ? " md-die-hit" : ""}`}>{r}</i>
        ))}
      </span>
      <b className={`tt-res${ev.result === "miss" ? " tt-miss" : ""}${rolling ? " tt-wait" : ""}`}>
        {icon} {word}
      </b>
    </span>
  );
}

// ---------------------------------------------------------------- the rows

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
  /** Names beside the pictures. */
  names: boolean;
  again?: boolean;
  /** A computer or online battle: "You" is the viewer. */
  you?: boolean;
  state?: GameState;
  /** Beside the hex: only what the map does not show already. */
  small?: boolean;
}
export interface Row {
  key: number;
  hex?: number;
  node: React.ReactNode;
}

export function toastRows(events: Ev[], c: Ctx): Row[] {
  const rows: Row[] = [];
  const N = ({ type, side }: { type: CardType; side: Side }) => (c.names ? <b style={{ color: sideInk(side) }}>{cardDef(type, side).name}</b> : null);
  const T = (p: { type: CardType; side: Side; mark?: "gone" | "routed" | "cover" }) => (
    <span className="tt-who">
      <Tok {...p} />
      <N type={p.type} side={p.side} />
    </span>
  );
  const Act = ({ act }: { act: ActIconKind }) => <span className="tt-act"><ActIcon act={act} size={19} /></span>;
  /** What a sentence before the order said (it came back, it rallied), shown in front of that order. */
  let lead: { type: CardType; side: Side; icon: React.ReactNode; n: number } | null = null;
  const flush = () => {
    if (!lead) return;
    const l = lead;
    lead = null;
    rows.push({ key: l.n, node: <>{l.icon}<T type={l.type} side={l.side} /></> });
  };
  const push = (ev: Ev, type: CardType | undefined, node: React.ReactNode, hex?: number) => {
    let before: React.ReactNode = null;
    if (lead && lead.type === type) {
      before = lead.icon;
      lead = null;
    } else flush();
    rows.push({ key: ev.n, hex, node: <>{before}{node}</> });
  };
  const add = (ev: Ev, node: React.ReactNode) => {
    const last = rows[rows.length - 1];
    last.node = <>{last.node}{node}</>;
    void ev;
  };
  let blast = 0;
  let marching: Ev | null = null;
  events.forEach((ev, i) => {
    if (ev.kind === "attack") {
      const ts = ev.targetSide ?? other(ev.side);
      const more = ev.blast && blast++ > 0;
      push(ev, ev.unit, c.small ? (
        <>
          {ev.blast && <T type={ev.target} side={ts} />}
          <Roll ev={ev} again={c.again} />
        </>
      ) : (
        <>
          <span className="tt-duel">
            {more ? <i className="tt-gap" /> : <T type={ev.unit} side={ev.side} />}
            <Act act={actOf(ev)} />
            <T type={ev.target} side={ts} />
            {ts === ev.side && <span className="tt-own" title="Its own unit">own</span>}
          </span>
          <Roll ev={ev} again={c.again} />
        </>
      ), ev.to);
    } else if (ev.kind === "bid") {
      const v = ([0, 1] as Side[]).map((s) => (ev.types[s] ? cardDef(ev.types[s]!, s).initiative : 0));
      const chip = (s: Side) => (
        <span className={`tt-bid${ev.winner === s ? " tt-first" : ""}`} style={{ "--c": SIDES[s].color } as React.CSSProperties}>
          <FactionMark side={s} size={17} />{v[s]}
        </span>
      );
      rows.push({ key: ev.n, node: (
        <>
          {chip(0)}
          <b className="tt-vs">{ev.tie ? "=" : v[0] > v[1] ? ">" : "<"}</b>
          {chip(1)}
          <b style={{ color: sideInk(ev.winner) }}>{c.you && ev.winner === c.viewer ? "You go first" : c.names ? `${SIDES[ev.winner].name} goes first` : `${SIDES[ev.winner].name} first`}</b>
        </>
      ) });
    } else if (ev.kind === "score") {
      flush();
      rows.push({ key: ev.n, node: (
        <span className="tt-score">
          <PennantIcon owner={0} size={20} /><b style={{ color: sideInk(0) }}>{ev.held[0]}</b>
          <span className="md-muted">End of round</span>
          <b style={{ color: sideInk(1) }}>{ev.held[1]}</b><PennantIcon owner={1} size={20} />
        </span>
      ) });
    } else if (ev.kind === "move") {
      const ground = TERRAIN[c.sc.terrain[ev.to]!].name;
      if (ev.by !== undefined) {
        push(ev, undefined, <><span className="tt-who"><T type={ev.unit} side={ev.side} /><Flag /></span><Act act="move" />{!c.small && <span>{ground}</span>}</>, ev.to);
      } else if (!c.small && (ev.side !== c.viewer || c.again)) {
        const prev = events[i - 1];
        // Giants that march together: one row.
        if (marching && prev === marching) add(ev, <T type={ev.unit} side={ev.side} />);
        else push(ev, ev.unit, <><T type={ev.unit} side={ev.side} /><Act act="move" /><span>{ground}</span></>, ev.to);
        marching = ev;
      }
    } else if (ev.kind === "capture") {
      const vp = c.state?.players.map((p) => p.vp);
      push(ev, ev.unit, (
        <>
          {!c.small && <T type={ev.unit} side={ev.side} />}
          {!c.small && <Act act="capture" />}
          <span className="tt-raise"><PennantIcon value={c.sc.objectives[ev.to]} owner={ev.side} size={26} /></span>
          {vp && !c.small && <span className="tt-total"><b style={{ color: sideInk(0) }}>{vp[0]}</b> : <b style={{ color: sideInk(1) }}>{vp[1]}</b></span>}
        </>
      ), ev.to);
    } else {
      note(ev);
    }
  });
  flush();
  return rows;

  function note(ev: Extract<Ev, { kind: "other" }>) {
    const { side, text, act } = ev;
    const foe = other(side);
    const own = named(text, side);
    const who = own[0];
    const whole = () => (flush(), rows.push({ key: ev.n, node: text }));
    let m: RegExpMatchArray | null;
    if (!act) {
      if (who && / returns to /.test(text)) return flush(), void (lead = { type: who, side, icon: <span className="tt-from"><Tent /><To /></span>, n: ev.n });
      if (who && / rallies\.$/.test(text)) return flush(), void (lead = { type: who, side, icon: <span className="tt-from"><Flag /><To /></span>, n: ev.n });
      if (/ leaves the /.test(text) && /routed/.test(text)) {
        const ts: Side = /its own/.test(text) ? side : foe;
        const [t] = named(text, ts);
        if (t) return push(ev, undefined, <><T type={t} side={ts} /><Flag /><span>{c.names ? "stays where it is" : "stays"}</span></>);
      }
      if (/yields|resign|time/i.test(text)) return flush(), void rows.push({ key: ev.n, node: <><FactionMark side={side} size={20} /><Flag /><span>{text}</span></> });
      return void whole();
    }
    if ((m = text.match(/: \+(\d+) paths?, (?:\+(\d+) Dread)?/)) && who) {
      const extra = <><Paths n={m[1]} side={side} />{m[2] && <CardN n={`+${m[2]}`} dread={side} label={`${m[2]} Dread on the discard pile`} />}</>;
      // After the move itself, or alone where that was the viewer's own.
      const last = events[events.indexOf(ev) - 1];
      if (last?.kind === "move" && rows.length && rows[rows.length - 1].key === last.n) return add(ev, extra);
      return push(ev, who, <>{!c.small && <T type={who} side={side} />}{extra}</>, last?.kind === "move" ? last.to : undefined);
    }
    if (/target marker leaves/.test(text) && who) {
      const last = events[events.indexOf(ev) - 1];
      if (last?.kind === "move" && rows.length && rows[rows.length - 1].key === last.n) return add(ev, <Aim side={side} off />);
      return push(ev, who, <><T type={who} side={side} /><Aim side={side} off /></>);
    }
    if (!who) return void whole();
    const row = (rest: React.ReactNode) => push(ev, who, <><T type={who} side={side} />{rest}</>);
    switch (act) {
      case "hold":
        return row(<><Act act="hold" /><span>{c.names ? "discarded" : "Discard"}</span></>);
      case "fallback":
        return row(<><Act act="fallback" /><span>{c.names ? "back to the reserve" : "Reserve"}</span></>);
      case "recover":
        return row(<><span className="tt-from"><Shield /><To /></span><Act act="recover" /><span>{c.names ? "out of cover" : "Ready"}</span></>);
      case "camp":
        return row(<><Tent /><To /><span>{(text.match(/camp to the ([^.]+)\./)?.[1] ?? "").replace(/^./, (x) => x.toUpperCase())}</span></>);
      case "push":
        return row(<><Act act="push" />{own[1] && <Tok type={own[1]} side={side} />}<span>{c.names ? "back in the hand" : "to hand"}</span></>);
      case "aim": {
        const there = text.match(/there now: (.*)\)/)?.[1] ?? "";
        const units = there.split(", ").flatMap((x) => ([0, 1] as Side[]).filter((s) => x.startsWith(SIDES[s].name)).flatMap((s) => named(x, s).map((type) => ({ type, side: s }))));
        const ground = text.match(/ to the (.+?), \d+ hexes/)?.[1] ?? "";
        return row(<><To /><Aim side={side} />{units.length ? units.map((u) => <Tok key={u.side + u.type} {...u} />) : <span>{ground.replace(/^./, (x) => x.toUpperCase())}</span>}</>);
      }
      case "fix":
        return row(<><Tok type="static" side={side} mark="gone" />{/ 1 card is drawn/.test(text) && <CardN n="+1" label="1 card drawn" />}</>);
      case "conceal":
        return row(<><To /><CardN n="+1" dread={foe} label={`${SIDES[foe].name} gets a Dread card`} />{c.names && <span>for the {SIDES[foe].name}</span>}</>);
      case "rally":
        return row(<><Act act="rally" /><CardN n={`+${text.match(/draws (\d+)/)?.[1] ?? ""}`} label="Cards drawn" /></>);
      case "reinforce": {
        const [added, rest = ""] = text.split(" added to the discard pile.");
        const picks = named(added.slice(added.indexOf(". ") + 2), side);
        const back = named(rest.split(/ returns? to /)[1] === undefined ? "" : rest.split(/ returns? to /)[0], side);
        const up = named(/ rall(y|ies)\./.test(rest) ? rest.replace(/^.* returns? to [^.]*\./, "") : "", side);
        const kinds = [...new Set(picks)];
        return row(
          <>
            <Act act="reinforce" />
            {kinds.map((t) => <span className="tt-num" key={t}>+{picks.filter((x) => x === t).length}<Tok type={t} side={side} />{c.names && <b style={{ color: sideInk(side) }}>{cardDef(t, side).name}</b>}</span>)}
            {!!back.length && <span className="tt-from"><Tent /><To />{back.map((t) => <Tok key={t} type={t} side={side} />)}</span>}
            {!!up.length && <span className="tt-from"><Flag /><To />{up.map((t) => <Tok key={t} type={t} side={side} />)}</span>}
          </>,
        );
      }
      default:
        return void whole();
    }
  }
}

// ---------------------------------------------------------------- where they stand

export const Strip = ({ rows, className = "" }: { rows: Row[]; className?: string }) => (
  <div className={`tt ${className}`}>{rows.map((r) => <div className="tt-row" key={r.key}>{r.node}</div>)}</div>
);

/** The new toasts over the map, in the look chosen. */
export function BattleToasts({ look, events, id, ctx }: { look: Look; events: Ev[]; id: string; ctx: Omit<Ctx, "names" | "small"> }) {
  const names = look === "naam";
  const rows = toastRows(events, { ...ctx, names });
  // The stack: the last three messages, each with its own time.
  const [past, setPast] = React.useState<{ id: string; rows: Row[]; at: number }[]>([]);
  const now = React.useRef({ id, rows });
  React.useEffect(() => {
    const was = now.current;
    if (was.id !== id && was.rows.length) setPast((p) => [{ ...was, at: Date.now() }, ...p].slice(0, 2));
    now.current = { id, rows };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  React.useEffect(() => {
    if (!past.length) return;
    const t = window.setTimeout(() => setPast((p) => p.slice(0, -1)), 5000);
    return () => window.clearTimeout(t);
  }, [past]);
  if (look === "vak") return <AtHex rows={toastRows(events, { ...ctx, names, small: true })} full={rows} id={id} />;
  if (look === "stapel")
    return (
      <div className="md-banner tt-over tt-stack" role="status">
        {rows.length > 0 && <Strip key={id} rows={rows} className="tt-new" />}
        {past.filter((p) => p.id !== id).map((p, i) => <Strip key={p.id} rows={p.rows} className={`tt-old tt-old-${i + 1}`} />)}
      </div>
    );
  return rows.length ? <div key={id} className="md-banner tt-over" role="status"><Strip rows={rows} /></div> : null;
}

/** Beside the hex it happened on; what has no place on the map, or on the 3D table, stays at the top. */
function AtHex({ rows, full, id }: { rows: Row[]; full: Row[]; id: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [flat, setFlat] = React.useState(true);
  const hexes = [...new Set(rows.flatMap((r) => (r.hex === undefined ? [] : [r.hex])))];
  const key = `${id}|${hexes.join()}`;
  React.useEffect(() => {
    let raf = 0;
    const until = performance.now() + 9000;
    const place = () => {
      const main = ref.current?.closest(".md-main");
      if (!main) return;
      const box = main.getBoundingClientRect();
      const there = !!main.querySelector("[data-hex]");
      setFlat(there);
      ref.current!.querySelectorAll<HTMLElement>("[data-at]").forEach((el) => {
        const r = main.querySelector(`.md-hex[data-hex="${el.dataset.at}"]`)?.getBoundingClientRect();
        if (!r) return;
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        const x = Math.min(Math.max(r.left + r.width / 2 - box.left - w / 2, 6), box.width - w - 6);
        // Above the hex, or below it at the top edge.
        const above = r.top - box.top - h - 4;
        el.style.transform = `translate(${x}px, ${above > 4 ? above : r.bottom - box.top + 4}px)`;
        el.dataset.below = above > 4 ? "" : "1";
        el.style.setProperty("--tip", `${r.left + r.width / 2 - box.left - x}px`);
        el.style.visibility = "visible";
      });
      if (performance.now() < until) raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [key]);
  const top = flat ? rows.filter((r) => r.hex === undefined) : full;
  return (
    <div ref={ref} className="tt-map" role="status" key={id}>
      {top.length > 0 && <div className="md-banner tt-over"><Strip rows={top} /></div>}
      {flat && hexes.map((h) => (
        <div className="tt-at" data-at={h} key={h}><Strip rows={rows.filter((r) => r.hex === h)} /></div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the other messages

export const RoundToast = ({ round, first, reshuffled }: { round: number; first: boolean; reshuffled: boolean }) => (
  <div className="tt-round" aria-label={`Round ${round}. ${first ? "The battle begins. " : ""}Draw 4 cards.${reshuffled ? " Your discard pile is shuffled into a new deck." : ""}`}>
    <b>Round {round}</b>
    <span>
      <i>+4 <Svg size={20}><path d="M4 7.500l7.500-2.500 4.500 12.500L8.500 20zM12.500 5.500L19 5v13h-3" fill="currentColor" fillOpacity=".2" /></Svg></i>
      {reshuffled && <i><Svg size={20}><path d="M4 7h3.500c5 0 5 10 10 10H20M4 17h3.500c1.800 0 2.900-1.300 3.700-3M13.800 9.500C14.700 8 15.800 7 17.500 7H20M17.500 4L20.500 7l-3 3M17.500 14l3 3-3 3" /></Svg> New deck</i>}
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
