import React from "react";
import { SIDES, Side } from "../game/engine/data";
import { FactionMark, Glyph } from "../game/Glyph";
import { sideInk } from "../game/theme";
import { Bit, Line, Row, battleLog } from "./battleLog";
import { Sign } from "./Sign";
import { BannerSign, HitSign, isKey } from "./signs";
import { setBackView, useBackView, type Variant } from "./look";
import "./story.css";

const Text = ({ of }: { of: Bit[] }) => (
  <>
    {of.map((bit, i) =>
      bit.side === undefined ? (
        bit.text
      ) : (
        <span key={i} style={{ color: sideInk(bit.side) }}>
          {bit.text}
        </span>
      ),
    )}
  </>
);

const Score = ({ values, bold }: { values: [number, number]; bold?: Side }) => (
  <span className="bl-score">
    {([0, 1] as Side[]).map((side) => (
      <span key={side} style={{ color: sideInk(side), fontWeight: bold === side ? 700 : undefined }} aria-label={`${SIDES[side].name} ${values[side]}`}>
        <FactionMark side={side} size={14} /> {values[side]}
      </span>
    ))}
  </span>
);

function RowBody({ row, dice, brief, hits }: { row: Row; dice?: React.ReactNode; brief?: boolean; hits?: number }) {
  if (row.bids) {
    const { values, first, tie } = row.bids;
    return (
      <>
        <span className="bl-text">
          Initiative: <b style={{ color: sideInk(first) }}>{SIDES[first].name}</b> goes first{tie && ", a tie"}
        </span>
        <Score values={values} bold={first} />
      </>
    );
  }
  if (!row.who)
    return (
      <span className="bl-text">
        <Text of={row.what} />
      </span>
    );
  const { roll } = row;
  const moves = row.what[0]?.text === "Moves";
  return (
    <>
      <span className="bl-icon" style={{ background: SIDES[row.side!].color }}>
        <Glyph type={row.type!} side={row.side!} size={24} />
      </span>
      <span className="bl-text">
        {/* A move is one line, so that attacks and captures stand out. */}
        <span>
          <b style={{ color: sideInk(row.side!) }}>{row.who}</b>
          {moves && " moves"}
        </span>
        {!moves && (
          <span>
            <Text of={row.what} />
          </span>
        )}
        {!brief && row.notes.map((note, i) => (
          <small key={i}>
            <Text of={note} />
          </small>
        ))}
      </span>
      {row.vp && (
        <span className="bl-roll">
          <span className="st-vp">
            <BannerSign size={17} />
            <Score values={row.vp} />
          </span>
          {!brief && <small>victory points</small>}
        </span>
      )}
      {roll && (
        <span className={roll.result === "Miss" ? "bl-roll" : "bl-roll bl-hit"}>
          <b>
            {roll.result !== "Miss" && <HitSign />}
            {roll.result}
          </b>
          {!dice && !brief && (
            <small>
              {roll.dice.join(", ")} for {roll.need}+
            </small>
          )}
        </span>
      )}
      {hits !== undefined && (
        <span className={hits ? "bl-roll bl-hit" : "bl-roll"}>
          <b>
            {hits > 0 && <HitSign />}
            {hits === 0 ? "Miss" : hits === 1 ? "Hit" : `${hits} hits`}
          </b>
        </span>
      )}
      {dice && <span className="st-dice">{dice}</span>}
    </>
  );
}

/** The least room for one order (px): in a long battle the timeline scrolls, so that every sign stays readable. */
const STEP = 12;

/** The whole battle on one line: a tick per order, the Alliance above and the Shadow below, with a sign at each hit and each banner raised. */
function Strip({ rows, steps, at, onGo }: { rows: { row: Row; round: number }[]; steps: number; at: number | null; onGo: (step: number | null) => void }) {
  const view = React.useRef<HTMLDivElement>(null);
  const track = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(300);
  React.useLayoutEffect(() => {
    const measure = () => setWidth(view.current?.clientWidth || 300);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(view.current!);
    return () => ro.disconnect();
  }, []);
  const { ticks, rounds } = React.useMemo(() => {
    const best = new Map<number, { side: Side; key: 0 | 1 | 2 }>();
    const rounds: { round: number; from: number }[] = [];
    for (const { row, round } of rows) {
      if (row.step === undefined) continue;
      if (rounds[rounds.length - 1]?.round !== round) rounds.push({ round, from: row.step });
      if (row.side === null) continue;
      const key = row.vp ? 2 : isKey(row) ? 1 : 0;
      if (key >= (best.get(row.step)?.key ?? 0)) best.set(row.step, { side: row.side, key });
    }
    return { ticks: [...best], rounds };
  }, [rows]);
  const step = Math.max(STEP, width / steps);
  const scrolls = step * steps > width + 1;
  const now = at ?? steps - 1;
  // The order on the map stays in view, in the middle where it can.
  React.useLayoutEffect(() => {
    if (view.current) view.current.scrollLeft = (now + 0.5) * step - width / 2;
  }, [now, step, width]);
  const to = (x: number) => onGo(Math.max(0, Math.min(steps - 1, Math.floor((x - track.current!.getBoundingClientRect().left) / step))));
  return (
    <div className="st-time">
      <div className="st-sides" aria-hidden="true">
        <span>Round</span>
        {([0, 1] as Side[]).map((side) => (
          <i key={side} style={{ color: sideInk(side) }}>
            <FactionMark side={side} size={15} />
          </i>
        ))}
      </div>
      <div className="st-view" ref={view}>
        <div
          ref={track}
          className={scrolls ? "st-strip st-scrolls" : "st-strip"}
          style={{ width: scrolls ? step * steps : undefined }}
          role="slider"
          tabIndex={0}
          aria-label="Moment in the battle"
          aria-valuemin={1}
          aria-valuemax={steps}
          aria-valuenow={now + 1}
          aria-valuetext={at === null ? "Now" : `Order ${at + 1} of ${steps}`}
          onClick={(e) => to(e.clientX)}
          // The whole battle in view: drag along it. Longer: a drag scrolls, a tap picks.
          onPointerMove={(e) => !scrolls && e.buttons === 1 && to(e.clientX)}
        >
          {rounds.map(({ round, from }, i) => {
            const end = rounds[i + 1]?.from ?? steps;
            return (
              <span key={round} className={now >= from && now < end ? "st-round st-round-on" : "st-round"} style={{ left: from * step, width: (end - from) * step - 2 }}>
                {round}
              </span>
            );
          })}
          {at !== null && <i className="st-here" style={{ left: (at + 0.5) * step }} />}
          {ticks.map(([n, { side, key }]) => (
            <span key={n} className={`st-tick st-tick-${side}`} style={{ left: (n + 0.5) * step, color: sideInk(side) }}>
              {key === 2 ? <BannerSign size={13} /> : key === 1 ? <HitSign size={12} /> : <i />}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A grip to pull the panel up or down: the order alone, with the timeline, with the log as well. */
function Grip() {
  const view = useBackView();
  const stage = view.log ? 2 : view.time ? 1 : 0;
  const to = (n: number) => setBackView({ time: n > 0, log: n > 1 });
  const from = React.useRef<{ y: number; stage: number; moved: boolean } | null>(null);
  return (
    <button
      className="st-grip"
      aria-label={["Show the timeline", "Show the log", "Show less"][stage]}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        from.current = { y: e.clientY, stage, moved: false };
      }}
      onPointerMove={(e) => {
        const start = from.current;
        if (!start || !e.buttons) return;
        const n = Math.max(0, Math.min(2, start.stage + Math.round((start.y - e.clientY) / 60)));
        if (n !== stage) {
          start.moved = true;
          to(n);
        }
      }}
      // A tap opens one step further, and from the last step closes.
      onClick={() => {
        if (!from.current?.moved) to((stage + 1) % 3);
        from.current = null;
      }}
    >
      <i />
    </button>
  );
}

interface Props {
  lines: Line[];
  steps: number;
  /** The position on the map, or null: the battle as it is now. */
  at: number | null;
  /** Only the order on the map with an arrow either side; else the list. */
  bar: boolean;
  /** In a column of its own beside the map: room for the dice and the timeline. */
  docked: boolean;
  /** How the player turns the timeline and the log on or off, on a phone. */
  variant: Variant;
  onGo: (step: number | null) => void;
  onClose: () => void;
  /** The dice of the n-th attack of the position on the map. */
  dice: (n: number) => React.ReactNode;
}

export function Story({ lines, steps, at, bar, docked, variant, onGo, onClose, dice }: Props) {
  const rounds = React.useMemo(() => battleLog(lines), [lines]);
  const all = React.useMemo(() => rounds.flatMap(({ round, rows }) => rows.map((row) => ({ row, round }))), [rounds]);
  const stops = React.useMemo(() => {
    const seen = all.flatMap(({ row }) => (row.step === undefined ? [] : [row.step]));
    // Online the lines do not know their positions: then every position is a stop.
    return seen.length ? [...new Set(seen)] : Array.from({ length: steps }, (_, i) => i);
  }, [all, steps]);
  const before = at === null ? stops[stops.length - 1] : [...stops].reverse().find((s) => s < at);
  const after = at === null ? undefined : (stops.find((s) => s > at) ?? null);

  // The arrow keys step, wherever the focus is.
  const keys = React.useRef({ before, after, onGo });
  keys.current = { before, after, onGo };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element | null)?.closest?.("input, textarea, select") || document.querySelector(".md-backdrop")) return;
      const to = e.key === "ArrowLeft" ? keys.current.before : e.key === "ArrowRight" ? keys.current.after : undefined;
      if (to === undefined) return;
      e.preventDefault();
      keys.current.onGo(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const view = useBackView();
  // The order on the map stays in the middle of the list; live, the list ends at the latest.
  const list = React.useRef<HTMLDivElement>(null);
  const count = all.length;
  React.useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const row = at === null ? null : box.querySelector<HTMLElement>('[aria-current="step"]');
    if (at === null) box.scrollTop = box.scrollHeight;
    else if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.offsetHeight) / 2;
  }, [at, bar, count, view.log]);

  const shown = all.flatMap(({ row }) => (row.step !== undefined && row.step === at ? [row] : []));
  const arrow = (to: number | null | undefined, of: "prev" | "next", name: string) => (
    <button className="md-icon" disabled={to === undefined} onClick={() => onGo(to!)} aria-label={name} title={name}>
      <Sign of={of} size={24} />
    </button>
  );

  const time = <Strip rows={all} steps={steps} at={at} onGo={onGo} />;

  const row = (r: Row, key: React.Key) => {
    const on = at !== null && r.step === at;
    const nth = shown.filter((x) => x.roll).indexOf(r);
    const body = <RowBody row={r} brief={!docked} dice={docked && on && nth >= 0 ? dice(nth) : undefined} />;
    const cls = `bl-row${r.who ? "" : " bl-plain"}${on ? " st-on" : ""}`;
    return (
      <li key={key}>
        {r.step === undefined ? (
          <div className={cls}>{body}</div>
        ) : (
          <button className={cls} aria-current={on ? "step" : undefined} onClick={() => onGo(r.step!)}>
            {body}
          </button>
        )}
      </li>
    );
  };

  const log = (
    <div className="bl" ref={list}>
      {rounds.map(({ round, vp, rows }) => (
        <section key={round}>
          <h3>
            Round {round}
            {vp && (
              <span className="bl-vp">
                <Score values={vp} /> VP
              </span>
            )}
          </h3>
          <ol>{rows.map(row)}</ol>
        </section>
      ))}
    </div>
  );

  if (bar) {
    const withTime = docked || view.time;
    const withLog = !docked && view.log;
    // One order can roll at several units: then the number of hits.
    const rolls = shown.filter((r) => r.roll);
    const first = shown[0];
    return (
      <div className={`st st-with-strip${withLog ? " st-with-log" : ""}`}>
        {!docked && variant === "3" && <Grip />}
        <section className="st st-bar" aria-label="Looking back">
          {arrow(before, "prev", "Previous order")}
          {/* The log marks the order itself: then the timeline has its place between the arrows. */}
          {withTime && withLog ? (
            time
          ) : (
            <div className="bl-row">
              {first && (shown.length > 1 && rolls.length ? <RowBody row={{ ...first, roll: undefined }} brief hits={rolls.filter(isKey).length} /> : <RowBody row={first} brief />)}
            </div>
          )}
          {arrow(after, "next", "Next order")}
        </section>
        {withTime && !withLog && time}
        {!docked && variant === "2" && (
          <div className="st-pick">
            <button aria-pressed={view.time} onClick={() => setBackView({ time: !view.time })}>
              <Sign of="timeline" size={20} /> Timeline
            </button>
            <button aria-pressed={view.log} onClick={() => setBackView({ log: !view.log })}>
              <Sign of="log" size={20} /> Log
            </button>
          </div>
        )}
        {withLog && log}
      </div>
    );
  }

  return (
    <section className={`st${docked ? " st-docked" : ""}`} aria-label="Battle log">
      {!docked && (
        <header>
          <b className="md-sheet-title">Battle log</b>
          <button className="md-icon" onClick={onClose} aria-label="Close log" title="Close the log">
            <Sign of="close" size={20} />
          </button>
        </header>
      )}
      {log}
      {docked && steps > 0 && (
        <footer>
          {arrow(before, "prev", "Previous order")}
          {time}
          {arrow(after, "next", "Next order")}
        </footer>
      )}
    </section>
  );
}
