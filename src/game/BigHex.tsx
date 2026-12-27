import * as React from "react";
import { Crowd, FICHE, crowdKey, onTile } from "./crowd";
import { Side, TERRAIN } from "./engine/data";
import { AimMark, CampMark, NoGiantsMark, PathMark } from "./Glyph";
import { COVER_Y, PENNANT_Y } from "./hexLayout";
import { Board, MapScene, Pennant, TileShield, campMarks, coveredTop, hexCenter, hexPoints, isImmune, openHeight } from "./MapView";
import { EDGE, Fiche } from "./UnitFan";

/** The middle to a corner of a hex on the map, in its units, and of the tile that is drawn in it. */
const [S, TILE] = [40, 38.8];
/** How large the prints and the marks are drawn on the large hex (px for one unit of the map). */
const PRINT = 1.9;

interface Plan {
  key: string;
  /** From the middle of the hex on the map to that of the large one. */
  dx: number;
  dy: number;
  r: number;
  /** Its size where it comes from. */
  from: number;
  spots: { x: number; y: number }[];
}

/**
 * One hex, lifted out of the map: the tile itself, large, with all that lies on it, and its units at full size, each a
 * button. It lies in a layer that the map moves along with the hex (`place`), over its own place as far as the open
 * part of the map allows: under a message, clear of a panel and the note. A tap on the ground puts it back.
 */
export const BigHex = React.forwardRef<HTMLDivElement, { crowd: Crowd; map: MapScene; where: () => { x: number; y: number; r: number } | null; dragged: () => boolean }>(function BigHex({ crowd, map, where, dragged }, ref) {
  const { state, scenario: sc, aims, byHex, immune } = map;
  const { hex } = crowd;
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const layer = React.useRef<HTMLDivElement | null>(null);
  const here = byHex.get(hex) ?? [];
  const terrain = sc.terrain[hex]!;
  const value = sc.objectives[hex];
  const camps = campMarks(sc, !!state.reinforcements, state.camps).get(hex) ?? [];
  const paths = ([0, 1] as Side[]).filter((side) => state.paths[side].includes(hex));
  const aimed = ([0, 1] as Side[]).filter((side) => aims[side] === hex);
  const { cover, hill } = TERRAIN[terrain];
  const key = [crowdKey({ ...crowd, chosen: null }), here.map((u) => `${u.side}${u.id}`)].join();
  React.useLayoutEffect(() => {
    let second = 0;
    const measure = () => {
      const box = layer.current?.closest<HTMLElement>(".md-map");
      const at = where();
      if (!box || !at) return;
      const { width, height } = box.getBoundingClientRect();
      const note = box.closest(".md-main")?.querySelector<HTMLElement>(".md-inspect");
      const foot = Math.min(height, openHeight(box)) - EDGE;
      const sides = here.map((u) => u.side);
      const print = { pennant: value !== undefined || sc.noGiants.includes(hex), shield: cover > 0 || hill !== undefined, marks: camps.length + paths.length + aimed.length > 0 };
      const head = coveredTop(box) + EDGE;
      // The parts of the map to choose from: clear of the buttons on the right or not, under a message or over it, above the note or beside it.
      const parts = [width - 52, width - EDGE].flatMap((right) =>
        [head, EDGE].flatMap((top) => [
          { left: EDGE, right, top, bottom: note ? Math.min(foot, note.offsetTop - EDGE) : foot },
          ...(note ? [{ left: note.offsetLeft + note.offsetWidth + EDGE, right, top, bottom: foot }] : []),
        ]),
      );
      const tried = parts.map((p) => {
        const got = onTile(sides, !!sc.turned, { w: p.right - p.left, h: p.bottom - p.top }, print);
        const [w, h] = [Math.max(got.r * Math.sqrt(3), got.w), Math.max(got.r * 2, got.h)];
        return { p, ...got, w, h, out: Math.max(0, w - (p.right - p.left)) + Math.max(0, h - (p.bottom - p.top)) };
      });
      // The first where all of it fits, else the one where most of it does.
      const best = tried.find((t) => !t.out && !t.tight) ?? tried.reduce((a, b) => (b.out + b.tight < a.out + a.tight ? b : a));
      const { p, r, w, h, spots } = best;
      const within = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
      const x = within(at.x, p.left + w / 2, p.right - w / 2);
      const y = within(at.y, p.top + h / 2, p.bottom - h / 2);
      setPlan({ key, dx: x - at.x, dy: y - at.y, r, from: at.r / r, spots });
    };
    // Two frames on, so that a panel or a note opening at the same moment is measured.
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
    // Measured once for each set of units: the hex stays where it is while you choose on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const p = plan?.key === key ? plan : null;
  const c = hexCenter(sc, hex);
  /** The marks go along the upright edges: a camp and a target marker on the left, a path on the right. */
  const column = (i: number, n: number, side: 1 | -1) => `translate(${(side * ((p!.r * TILE) / S) * 0.866 - side * 15).toFixed(1)} ${((i - (n - 1) / 2) * 24).toFixed(1)}) scale(${PRINT * 0.85})`;
  const left = [...aimed.map((side) => <AimMark key={`aim-${side}`} side={side} />), ...camps.map((m, i) => <CampMark key={`camp-${i}`} side={m.side} camp={m.key} />)];
  const right = [...paths].sort((a, b) => (sc.turned ? a - b : b - a));
  const rim = p ? hexPoints(0, 0, (p.r * TILE) / S) : "";
  return (
    <div
      className="md-fan"
      ref={(el) => {
        layer.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
    >
      {p && (
        <div key={key} className={`md-lift md-fan-${crowd.kind}`} style={{ "--dx": `${p.dx.toFixed(1)}px`, "--dy": `${p.dy.toFixed(1)}px`, "--from": p.from.toFixed(3) } as React.CSSProperties}>
          <svg className="md-lift-tile" width="1" height="1" aria-hidden="true">
            <polygon className="md-lift-shadow" points={rim} transform="translate(0 7)" />
            <clipPath id="md-lift-clip">
              <polygon points={rim} />
            </clipPath>
            <g clipPath="url(#md-lift-clip)">
              <g transform={`scale(${(p.r / S).toFixed(3)}) translate(${-c.x} ${-c.y})`}>
                <Board sc={sc} ground />
              </g>
            </g>
            <polygon className="md-lift-rim-edge" points={rim} />
            <polygon className="md-lift-rim" points={rim} />
            {value !== undefined && (
              <g transform={`translate(0 ${(24 - p.r).toFixed(1)}) scale(${PRINT}) translate(0 ${-PENNANT_Y})`}>
                <Pennant x={0} y={0} value={value} owner={state.flags[hex] as Side | undefined} />
              </g>
            )}
            {value === undefined && sc.noGiants.includes(hex) && (
              <g transform={`translate(0 ${(24 - p.r).toFixed(1)}) scale(${PRINT})`}>
                <NoGiantsMark />
              </g>
            )}
            <g transform={`translate(0 ${(p.r - 22).toFixed(1)}) scale(${PRINT}) translate(0 ${-COVER_Y})`}>
              <TileShield terrain={terrain} x={0} y={0} />
            </g>
            {left.map((mark, i) => (
              <g key={i} transform={column(i, left.length, -1)}>
                {mark}
              </g>
            ))}
            {right.map((side, i) => (
              <g key={side} transform={column(i, right.length, 1)}>
                <PathMark x={0} y={0} side={side} title="" scale={1.3} />
              </g>
            ))}
            <polygon className="md-lift-ground" points={rim} onClick={() => !dragged() && crowd.onClose()} />
          </svg>
          {here.map((u, i) => {
            const choice = crowd.units.find((v) => v.side === u.side && v.id === u.id);
            const style = { "--x": `${p.spots[i].x.toFixed(1)}px`, "--y": `${p.spots[i].y.toFixed(1)}px` } as React.CSSProperties;
            // On this hex, but not one to choose: there, smaller.
            if (!choice)
              return (
                <div key={`${u.side}${u.id}`} className="md-fan-unit md-lift-other" style={style}>
                  <Fiche state={state} side={u.side} id={u.id} size={FICHE * 0.7} />
                </div>
              );
            return (
              <button
                key={`${u.side}${u.id}`}
                className={`md-fan-unit md-fan-${crowd.kind}`}
                style={style}
                aria-pressed={crowd.kind === "attack" ? crowd.chosen === u.id : undefined}
                aria-label={crowd.kind !== "attack" ? choice.name : `${choice.name}, ${choice.note}`}
                onClick={() => !dragged() && crowd.onPick(u.side, u.id)}
              >
                <Fiche state={state} side={u.side} id={u.id} chosen={crowd.chosen === u.id} immune={isImmune(u, immune)} />
                <span>{choice.note}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
