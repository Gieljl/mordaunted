// Units coming back to the board, on the flat map (returnAnim.ts says how).

import * as React from "react";
import { Arrival, returnEnds, returnFrame, returnTime } from "./returnAnim";
import { ease, noise } from "./attackAnim";
import { LostCard } from "./AttackFx";

/** Again on every frame until the last of these returns is over. */
function useFrames(list: Arrival[]) {
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  const end = Math.max(0, ...list.map(returnEnds));
  React.useEffect(() => {
    let frame = 0;
    const step = () => {
      tick();
      frame = performance.now() < end ? requestAnimationFrame(step) : 0;
    };
    if (end) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [end]);
}

const frameOf = (a: Arrival) => returnFrame(a.style, returnTime(a), { x: a.camp.x - a.at.x, y: a.camp.y - a.at.y });

/** The counter's own part: it walks, falls or turns over. */
export function ReturnMotion({ arrival, children }: { arrival?: Arrival; children: React.ReactNode }) {
  useFrames(arrival ? [arrival] : []);
  if (!arrival) return <g>{children}</g>;
  const f = frameOf(arrival);
  const { x, y } = arrival.at;
  // Higher is nearer to the eye, so larger.
  const size = f.size * (1 + f.h / 260);
  return (
    <g transform={`translate(${(x + f.dx).toFixed(2)} ${(y + f.dy - f.h).toFixed(2)}) rotate(${f.tilt.toFixed(1)}) scale(${Math.max(0.02, size * f.face).toFixed(3)} ${size.toFixed(3)}) translate(${-x} ${-y})`} opacity={f.seen ? undefined : 0}>
      {children}
    </g>
  );
}

/** What goes with it: shadow, firelight and dust under the units, the card over them. */
export function ReturnFx({ arrivals, part }: { arrivals: Arrival[]; part: "under" | "over" }) {
  useFrames(arrivals);
  return (
    <g pointerEvents="none" className="md-return">
      {arrivals.map((a) => {
        if (returnTime(a) < 0) return null;
        const f = frameOf(a);
        const { x, y } = a.at;
        const key = `${a.side}-${a.id}`;
        if (part === "over")
          return f.card ? (
            <g key={key} transform={`translate(${x} ${(y + f.card.dy - f.card.h).toFixed(1)}) scale(${Math.max(0.02, f.card.size * f.card.face).toFixed(3)} ${f.card.size.toFixed(3)})`} opacity={f.card.opacity}>
              <LostCard side={a.side} id={a.id} />
            </g>
          ) : null;
        const lifted = f.card ? f.card.h : f.h;
        const wide = f.size * a.scale * (1 - lifted / 260);
        return (
          <g key={key}>
            {f.glow > 0 && [22, 15, 9].map((r) => <circle key={r} cx={a.camp.x} cy={a.camp.y} r={r * (0.6 + 0.4 * f.glow)} fill="#ffb52e" fillOpacity={0.32 * f.glow} />)}
            {lifted > 1 && <ellipse cx={x + f.dx + 2} cy={y + f.dy + 7} rx={20 * wide} ry={14 * wide} fill="#1a1008" fillOpacity={0.36 * (1 - lifted / 190)} />}
            {f.puffs.map((p, i) => (
              <circle key={i} cx={x + p.x} cy={y + p.y} r={p.r} fill="#e6d6ad" fillOpacity={p.opacity} />
            ))}
            {f.dust > 0 &&
              f.dust < 1 &&
              Array.from({ length: 11 }, (_, i) => {
                const g = (i / 11) * 2 * Math.PI;
                const r = 17 * a.scale + ease(f.dust) * 19;
                return <circle key={`d${i}`} cx={x + Math.cos(g) * r} cy={y + 6 + Math.sin(g) * r * 0.7} r={3 + noise(i) * 4} fill="#e6d6ad" fillOpacity={0.9 * (1 - f.dust)} />;
              })}
          </g>
        );
      })}
    </g>
  );
}
