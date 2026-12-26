// Other timelines for the same battle: the units in a row, how the points went, and the rounds alone.
import React from "react";
import { SIDES, Side } from "../game/engine/data";
import { FactionMark, Glyph } from "../game/Glyph";
import { sideInk } from "../game/theme";
import type { Row } from "./battleLog";
import { BannerSign, HitSign, isKey } from "./signs";

export interface TimelineProps {
  rows: { row: Row; round: number }[];
  steps: number;
  at: number | null;
  /** The victory points of both sides at each step, and the most the timeline has to show. */
  points: [number, number][];
  top: number;
  onGo: (step: number | null) => void;
}

/** Per round its orders, each once: an attack on several units is one order. */
function byRound(rows: TimelineProps["rows"]) {
  const rounds: { round: number; orders: { step: number; row: Row; key: 0 | 1 | 2 }[] }[] = [];
  for (const { row, round } of rows) {
    if (row.step === undefined) continue;
    let r = rounds[rounds.length - 1];
    if (r?.round !== round) rounds.push((r = { round, orders: [] }));
    const key = row.vp ? 2 : isKey(row) ? 1 : 0;
    const last = r.orders[r.orders.length - 1];
    if (last?.step !== row.step) r.orders.push({ step: row.step, row, key });
    else {
      if (key > last.key) last.key = key;
      // The step before the first bids also tells of the battlefield.
      if (!last.row.type && (row.type || row.bids)) last.row = row;
    }
  }
  return rounds;
}

/** Keeps the marked child in the middle of a row that scrolls. */
function useCentred(at: number | null) {
  const view = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const box = view.current;
    const on = box?.querySelector<HTMLElement>("[data-on]");
    if (!box || !on) return;
    box.scrollLeft += on.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - on.offsetWidth) / 2;
  }, [at]);
  return view;
}

/** A tile per order with the unit that gave it, and its hit or banner below. */
export function UnitLine({ rows, steps, at, onGo }: TimelineProps) {
  const rounds = React.useMemo(() => byRound(rows), [rows]);
  const now = at ?? steps - 1;
  const view = useCentred(now);
  return (
    <div className="st-time">
      <span className="st-word">Round</span>
      <div className="st-view st-units" ref={view}>
        {rounds.map(({ round, orders }) => (
          <section key={round} className={orders.some((o) => o.step === now) ? "st-field st-field-on" : "st-field"}>
            <b>{round}</b>
            <div>
              {orders.map(({ step, row, key }) => {
                const side = row.side ?? row.bids?.first;
                return (
                  <button key={step} data-on={step === now || undefined} aria-pressed={step === now} aria-label={row.who ?? "Initiative"} onClick={() => onGo(step)}>
                    <i className={row.type ? undefined : "st-coin"} style={{ background: side === undefined ? "var(--bark)" : SIDES[side].color }}>
                      {row.type ? <Glyph type={row.type} side={row.side!} size={22} /> : side !== undefined && <FactionMark side={side} size={15} />}
                    </i>
                    <span>{key === 2 ? <BannerSign size={13} /> : key === 1 ? <HitSign size={13} /> : null}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** How the points went: a line per side over the whole battle, always in view. */
export function PointLine({ rows, steps, at, points, top, onGo }: TimelineProps) {
  const rounds = React.useMemo(() => byRound(rows), [rows]);
  const ref = React.useRef<HTMLDivElement>(null);
  const now = at ?? steps - 1;
  const pct = (step: number) => `${(step / steps) * 100}%`;
  const y = (vp: number, side: Side) => 42 - (vp / top) * 36 + (side ? 1 : -1);
  const path = (side: Side) => points.map((p, i) => `${i ? "V" : `M0 ${y(p[side], side)}V`}${y(p[side], side)}H${i + 1}`).join("");
  const to = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    onGo(Math.max(0, Math.min(steps - 1, Math.floor(((x - r.left) / r.width) * steps))));
  };
  // A number for each round while there is room, else for every second, third…
  const every = Math.ceil(rounds.length / 13);
  return (
    <div className="st-time">
      <div className="st-sides st-points">
        <span>Round</span>
        {([0, 1] as Side[]).map((side) => (
          <b key={side} style={{ color: sideInk(side) }} aria-label={`${SIDES[side].name} ${points[now]?.[side] ?? 0}`}>
            <FactionMark side={side} size={15} /> {points[now]?.[side] ?? 0}
          </b>
        ))}
      </div>
      <div
        ref={ref}
        className="st-chart"
        role="slider"
        tabIndex={0}
        aria-label="Moment in the battle"
        aria-valuemin={1}
        aria-valuemax={steps}
        aria-valuenow={now + 1}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          to(e.clientX);
        }}
        onPointerMove={(e) => e.buttons === 1 && to(e.clientX)}
      >
        {rounds.map(({ round, orders }, i) => {
          const from = orders[0].step;
          const end = rounds[i + 1]?.orders[0].step ?? steps;
          const on = now >= from && now < end;
          return (
            <span key={round} className={on ? "st-round st-round-on" : "st-round"} style={{ left: pct(from), width: `calc(${pct(end - from)} - 1px)` }}>
              {(on || (i % every === 0 && Math.abs(i - rounds.findIndex((r) => r.orders.some((o) => o.step >= now))) >= every)) && round}
            </span>
          );
        })}
        <svg viewBox={`0 0 ${steps} 46`} preserveAspectRatio="none" aria-hidden="true">
          {([1, 0] as Side[]).map((side) => (
            <path key={side} d={path(side)} fill="none" stroke={sideInk(side)} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          ))}
        </svg>
        <i className="st-at" style={{ left: pct(now + 0.5) }} />
        {([0, 1] as Side[]).map((side) => (
          <i key={side} className="st-knob" style={{ left: pct(now + 0.5), top: 18 + y(points[now]?.[side] ?? 0, side), background: sideInk(side) }} />
        ))}
      </div>
    </div>
  );
}

/** Only the rounds: a tap goes to where a round begins, and its bar fills with every order. */
export function RoundLine({ rows, steps, at, onGo }: TimelineProps) {
  const rounds = React.useMemo(() => byRound(rows), [rows]);
  const now = at ?? steps - 1;
  const view = useCentred(now);
  return (
    <div className="st-time">
      <span className="st-word">Round</span>
      <div className="st-view st-rounds" ref={view}>
        {rounds.map(({ round, orders }) => {
          const n = orders.findIndex((o) => o.step === now);
          return (
            <button key={round} data-on={n >= 0 || undefined} aria-pressed={n >= 0} aria-label={`Round ${round}`} onClick={() => onGo(orders[0].step)}>
              {round}
              {n >= 0 && (
                <i>
                  <i style={{ width: `${((n + 1) / orders.length) * 100}%` }} />
                </i>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
