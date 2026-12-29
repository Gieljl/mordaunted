// Units coming back to the board, on the flat map (returnAnim.ts says how).

import * as React from "react";
import { Arrival, returnEnds, returnFrame, returnTime } from "./returnAnim";
import { ease, noise, unitKey } from "./attackAnim";

/** Drawn again on every frame until this moment (performance.now()). */
export function useFrames(end: number) {
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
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

/** The counter itself (children): it falls and bounces, over all that lies on the board. */
export function ReturnMotion({ arrival, children }: { arrival: Arrival; children: React.ReactNode }) {
  useFrames(returnEnds(arrival));
  const t = returnTime(arrival);
  const f = returnFrame(t);
  const { x, y } = arrival.at;
  return (
    <g
      // Higher is nearer to the eye, so larger.
      transform={`translate(${x.toFixed(2)} ${(y - f.h).toFixed(2)}) rotate(${f.tilt.toFixed(1)}) scale(${(1 + f.h / 260).toFixed(3)}) translate(${-x} ${-y})`}
      opacity={t < 0 ? 0 : undefined}
    >
      {children}
    </g>
  );
}

/** Its shadow on the ground and the dust where it lands, under the markers and units. */
export function ReturnFx({ arrivals }: { arrivals: Arrival[] }) {
  useFrames(Math.max(0, ...arrivals.map(returnEnds)));
  return (
    <g pointerEvents="none" className="md-return">
      {arrivals.map((a) => {
        const t = returnTime(a);
        if (t < 0) return null;
        const { h, dust } = returnFrame(t);
        const { x, y } = a.at;
        const wide = a.scale * (1 - h / 260);
        return (
          <g key={unitKey(a.side, a.id)}>
            {h > 1 && <ellipse cx={x + 2} cy={y + 7} rx={20 * wide} ry={14 * wide} fill="#1a1008" fillOpacity={0.36 * (1 - h / 190)} />}
            {dust > 0 &&
              dust < 1 &&
              Array.from({ length: 11 }, (_, i) => {
                const g = (i / 11) * 2 * Math.PI;
                const r = 17 * a.scale + ease(dust) * 19;
                return <circle key={i} cx={x + Math.cos(g) * r} cy={y + 6 + Math.sin(g) * r * 0.7} r={3 + noise(i) * 4} fill="#e6d6ad" fillOpacity={0.9 * (1 - dust)} />;
              })}
          </g>
        );
      })}
    </g>
  );
}
