import React from "react";
import { SIDES, Side } from "./engine/data";
import { FactionMark, Glyph } from "./Glyph";
import { sideInk } from "./theme";
import { Bit, Line, Row, battleLog, stopsOf } from "./logRows";
import { Sign } from "./Sign";
import { BannerSign, HitSign, isKey } from "./logSigns";
import { useBackView } from "./lookBack";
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
/** Room at both ends for the frame around the order on the map (px). */
const PAD = 8;
/** This near an end of the view (px), the dragged frame takes the timeline along. */
const EDGE = 28;

/**
 * The whole battle on one line: a brown bar with the rounds, and under it a tick per order, the Alliance above
 * and the Shadow below, with a sign at each hit and each banner raised. The frame around the order on the map can be dragged.
 */
function Strip({ rows, steps, at, onGo, missed }: { rows: { row: Row; round: number }[]; steps: number; at: number | null; onGo: (step: number | null) => void; missed: number | null }) {
  const view = React.useRef<HTMLDivElement>(null);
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
      if (rounds[rounds.length - 1]?.round !== round) rounds.push({ round, from: rounds.length ? row.step : 0 });
      if (row.side === null) continue;
      const key = row.vp ? 2 : isKey(row) ? 1 : 0;
      if (key >= (best.get(row.step)?.key ?? 0)) best.set(row.step, { side: row.side, key });
    }
    return { ticks: [...best], rounds };
  }, [rows]);
  const step = Math.max(STEP, (width - 2 * PAD) / steps);
  const now = at ?? steps - 1;
  const x = (n: number) => PAD + n * step;
  const current = [...rounds].reverse().find(({ from }) => from <= now)?.round;

  /** Where the finger is while it drags, and the clock that scrolls on at an end of the view. */
  const drag = React.useRef<{ x: number; timer: number } | null>(null);
  // The order on the map stays in view, in the middle where it can; not while the frame is dragged, or it would slip from under the finger.
  const centre = () => {
    if (view.current && !drag.current) view.current.scrollLeft = x(now + 0.5) - width / 2;
  };
  React.useLayoutEffect(centre, [now, step, width]);
  /** To the order at this place on the screen. */
  const to = (clientX: number) => {
    const { left } = view.current!.getBoundingClientRect();
    const n = Math.floor((clientX - left + view.current!.scrollLeft - PAD) / step);
    onGo(Math.max(0, Math.min(steps - 1, n)));
  };
  /** Some browsers send a click to the strip after a drag, which has by then scrolled. */
  const letGoAt = React.useRef(0);
  const latest = React.useRef(to);
  latest.current = to;
  const release = () => {
    if (drag.current) window.clearInterval(drag.current.timer);
    drag.current = null;
  };
  React.useEffect(() => release, []);
  const letGo = () => {
    release();
    centre();
    letGoAt.current = Date.now();
  };
  const grab = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    release();
    const timer = window.setInterval(() => {
      const box = view.current;
      if (!box || !drag.current) return;
      const { left, right } = box.getBoundingClientRect();
      const was = box.scrollLeft;
      if (drag.current.x < left + EDGE) box.scrollLeft -= step;
      else if (drag.current.x > right - EDGE) box.scrollLeft += step;
      if (box.scrollLeft !== was) latest.current(drag.current.x);
    }, 70);
    drag.current = { x: e.clientX, timer };
    to(e.clientX);
  };
  const dragging = {
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    onPointerDown: grab,
    onPointerMove: (e: React.PointerEvent) => {
      if (!drag.current) return;
      drag.current.x = e.clientX;
      to(e.clientX);
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
  };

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
        <div className="st-strip" style={{ width: 2 * PAD + step * steps }} onClick={(e) => Date.now() - letGoAt.current > 300 && to(e.clientX)}>
          {rounds.map(({ round, from }, i) => {
            const end = rounds[i + 1]?.from ?? steps;
            return <span key={round} className={round === current ? "st-round st-round-on" : "st-round"} style={{ left: x(from), width: (end - from) * step - 2 }} />;
          })}
          {at !== null && <i className="st-here" style={{ left: x(at + 0.5) }} {...dragging} />}
          {ticks.map(([n, { side, key }]) => (
            <span key={n} className={`st-tick st-tick-${side}${missed !== null && n < missed ? " st-tick-old" : ""}`} style={{ left: x(n + 0.5), color: sideInk(side) }}>
              {key === 2 ? <BannerSign size={13} /> : key === 1 ? <HitSign size={12} /> : <i />}
            </span>
          ))}
          <div
            className="st-slider"
            role="slider"
            tabIndex={0}
            aria-label="Moment in the battle"
            aria-valuemin={1}
            aria-valuemax={steps}
            aria-valuenow={now + 1}
            aria-valuetext={at === null ? "Now" : `${current === undefined ? "" : `Round ${current}, `}order ${at + 1} of ${steps}`}
            {...dragging}
          >
            <i className="st-done" style={{ width: x(now + 0.5) }} />
            {rounds.map(({ round, from }, i) => (
              <span key={round} className={round === current ? "st-number st-number-on" : "st-number"} style={{ left: x(from), width: ((rounds[i + 1]?.from ?? steps) - from) * step }}>
                {round}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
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
  onGo: (step: number | null) => void;
  /** Back after being away: the first step that is new to the player. */
  missed?: number | null;
  /** The dice of the n-th attack of the position on the map. */
  dice: (n: number) => React.ReactNode;
}

export function Story({ lines, steps, at, bar, docked, onGo, missed = null, dice }: Props) {
  const rounds = React.useMemo(() => battleLog(lines), [lines]);
  const all = React.useMemo(() => rounds.flatMap(({ round, rows }) => rows.map((row) => ({ row, round }))), [rounds]);
  const stops = React.useMemo(() => stopsOf(rounds, steps), [rounds, steps]);
  const before = at === null ? stops[stops.length - 1] : [...stops].reverse().find((s) => s < at);
  const after = at === null ? undefined : (stops.find((s) => s > at) ?? null);

  // The arrow keys step, wherever the focus is (but on the map and in a row of hexes, where they go from hex to hex).
  const keys = React.useRef({ before, after, onGo });
  keys.current = { before, after, onGo };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element | null)?.closest?.("input, textarea, select") || document.querySelector(".md-backdrop")) return;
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
      <Sign of={of} size={20} />
    </button>
  );

  const time = <Strip rows={all} steps={steps} at={at} onGo={onGo} missed={missed} />;

  /** The first line that is new to the player: above it stands so. */
  const firstNew = missed === null ? undefined : all.find(({ row }) => row.step !== undefined && row.step >= missed)?.row;
  const row = (r: Row, key: React.Key) => {
    const on = at !== null && r.step === at;
    const nth = shown.filter((x) => x.roll).indexOf(r);
    const body = <RowBody row={r} brief={!docked} dice={docked && on && nth >= 0 ? dice(nth) : undefined} />;
    const cls = `bl-row${r.who ? "" : " bl-plain"}${on ? " st-on" : ""}`;
    return (
      <li key={key}>
        {r === firstNew && <p className="st-new">While you were away</p>}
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
        {/* The log marks the order itself, so the order is not told twice: then the timeline stands between the arrows, or nothing at all. */}
        {(withTime || !withLog) && <section className="st st-bar" aria-label="Looking back">
          {arrow(before, "prev", "Previous order")}
          {withTime && withLog ? (
            time
          ) : (
            <div className="bl-row">
              {!first && at !== null && `Order ${at + 1} of ${steps}`}
              {first && (shown.length > 1 && rolls.length ? <RowBody row={{ ...first, roll: undefined }} brief hits={rolls.filter(isKey).length} /> : <RowBody row={first} brief />)}
            </div>
          )}
          {arrow(after, "next", "Next order")}
        </section>}
        {withTime && !withLog && time}
        {withLog && log}
      </div>
    );
  }

  return (
    <section className="st st-docked" aria-label="Battle log">
      {log}
      {steps > 0 && (
        <footer>
          {arrow(before, "prev", "Previous order")}
          {time}
          {arrow(after, "next", "Next order")}
        </footer>
      )}
    </section>
  );
}
