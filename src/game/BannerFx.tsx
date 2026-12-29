// A banner being raised, on the flat map (bannerAnim.ts says how).

import type { Side } from "./engine/data";
import { PENNANT_Y } from "./hexLayout";
import { Pennant } from "./MapView";
import { Raise, cloth, liftAt, raiseEnds, raiseFrame, raiseTime } from "./bannerAnim";
import { useFrames } from "./ReturnFx";

/** The colours of the pole, as on the pieces of the map. */
const [INK, WOOD, GOLD] = ["#1d150c", "#8a5b38", "#e0b64c"];

/** `banners`: each with the middle of its hex, and what the objective is worth. Over everything on the board. */
export function BannerFx({ banners }: { banners: (Raise & { x: number; y: number; value: number })[] }) {
  useFrames(Math.max(0, ...banners.map(raiseEnds)));
  return (
    <g pointerEvents="none" className="md-raise">
      {banners.map((b) => {
        const f = raiseFrame(raiseTime(b));
        const at = b.y + PENNANT_Y;
        const lift = liftAt(at);
        // The new banner hangs from a bar that goes up the pole.
        const y = at + 5 * (1 - f.up) * (1 - f.home) - lift * f.up;
        const foot = at + 9;
        const top = foot - (lift + 9 + 7.5 * 2.6 + 4) * f.pole;
        return (
          <g key={b.hex}>
            {f.old < 1 && (
              <g opacity={1 - f.old} transform={`translate(0 ${(7 * f.old).toFixed(2)})`}>
                <Pennant x={b.x} y={b.y} value={b.value} owner={b.from as Side | undefined} />
              </g>
            )}
            {f.pole > 0.02 && (
              <g strokeLinecap="round">
                <ellipse cx={b.x} cy={foot} rx="6" ry="2.6" fill={INK} fillOpacity={0.3 * f.pole} />
                <path d={`M${b.x} ${foot}V${top.toFixed(2)}`} stroke={INK} strokeWidth="4.2" />
                <path d={`M${b.x} ${foot}V${top.toFixed(2)}`} stroke={WOOD} strokeWidth="2.4" />
                <circle cx={b.x} cy={top} r="3" fill={GOLD} stroke={INK} strokeWidth="0.9" />
              </g>
            )}
            {f.shows > 0 && (
              <g opacity={f.shows} transform={`translate(${b.x} ${y.toFixed(2)}) scale(${f.size.toFixed(3)})`}>
                <path d="M-7.4 -7.5H7.4" stroke={INK} strokeWidth="2.1" strokeLinecap="round" opacity={1 - f.home} />
                <path d="M-7.2 -7.5H7.2" stroke={GOLD} strokeWidth="1" strokeLinecap="round" opacity={1 - f.home} />
                <Pennant x={0} y={-PENNANT_Y} value={b.value} owner={b.to} cloth={cloth(f.wave, f.phase)} />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
