import * as React from "react";
import { ActStamp } from "./ActIcon";
import { usePickLook } from "./pickLook";
import { Crowd, FICHE, crowdKey, onTile } from "./crowd";
import { Side, TERRAIN, UnitId } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { AimMark, CampMark, NoGiantsMark, PathMark } from "./Glyph";
import { COVER_Y, PENNANT_Y } from "./hexLayout";
import { Board, MapScene, Pennant, TileShield, TokenArt, campMarks, coveredTop, hexCenter, hexPoints, isImmune, openHeight } from "./MapView";

/** The middle to a corner of a hex on the map, in its units, and of the tile that is drawn in it. */
const [S, TILE] = [40, 38.8];
/** How large the prints and the marks are drawn on the large hex (px for one unit of the map). */
const PRINT = 1.9;
/** What stays free along the edge of the map (px). */
const EDGE = 4;
/** On a map zoomed in the units grow along with their hex, up to this many times their size (as in crowd.css). */
const GROWS = 1.5;

/** One unit's counter on its own, `size` px across: the same drawing as on the map. */
function Fiche({ state, side, id, size = FICHE, ...art }: { state: GameState; side: Side; id: UnitId; immune?: boolean; size?: number }) {
  const u = unitOf(state, side, id);
  const px = (size * 46) / 40;
  return (
    <svg className="md-fiche" viewBox="-23 -21.5 46 46" width={px} height={px} aria-hidden="true">
      <TokenArt side={side} id={id} cards={strength(state, side, id)} takingCover={u.takingCover} routed={!!u.routed} {...art} />
    </svg>
  );
}

interface Plan {
  /** The hex and its units that this is for. */
  key: string;
  /** From the middle of the hex on the map to that of the large one. */
  dx: number;
  dy: number;
  r: number;
  /** Its size where it comes from; null: it is that large on the map already, and stays in its place. */
  from: number | null;
  /** How far the units stand from its middle then, to be in sight all of them. */
  ux: number;
  uy: number;
  /** How many times as large it is then as it had to be. */
  zoom: number;
  spots: { x: number; y: number }[];
}

/**
 * One hex, lifted out of the map: the tile itself, large, with all that lies on it, and its units at full size, each a
 * button. It lies in a layer that the map moves along with the hex (`place`), over its own place as far as the open
 * part of the map allows: under a message, clear of a panel and the note. It is never smaller than the hex on the map
 * (`--r`): zoomed in that far already, nothing moves and only the names come. A tap on the ground puts it back.
 */
export const BigHex = React.forwardRef<HTMLDivElement, { crowd: Crowd; map: MapScene; where: () => { x: number; y: number; r: number } | null; dragged: () => boolean }>(function BigHex({ crowd, map, where, dragged }, ref) {
  const { state, scenario: sc, aims, byHex, immune } = map;
  const { hex } = crowd;
  const pick = usePickLook();
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const layer = React.useRef<HTMLDivElement | null>(null);
  const here = byHex.get(hex) ?? [];
  const terrain = sc.terrain[hex]!;
  const value = sc.objectives[hex];
  const camps = campMarks(sc, !!state.reinforcements, state.camps).get(hex) ?? [];
  const paths = ([0, 1] as Side[]).filter((side) => state.paths[side].includes(hex));
  const aimed = ([0, 1] as Side[]).filter((side) => aims[side] === hex);
  const { cover, hill } = TERRAIN[terrain];
  const key = [hex, ...here.map((u) => `${u.side}${u.id}`)].join();
  const measured = crowdKey({ ...crowd, chosen: null });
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
        return { p, ...got, units: { w: got.w, h: got.h }, w, h, out: Math.max(0, w - (p.right - p.left)) + Math.max(0, h - (p.bottom - p.top)) };
      });
      // The first where all of it fits, else the one where most of it does.
      const best = tried.find((t) => !t.out && !t.tight) ?? tried.reduce((a, b) => (b.out + b.tight < a.out + a.tight ? b : a));
      const { p, r, w, h, spots } = best;
      const within = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
      const to = (w: number, h: number) => ({ dx: within(at.x, p.left + w / 2, p.right - w / 2) - at.x, dy: within(at.y, p.top + h / 2, p.bottom - h / 2) - at.y });
      const zoomed = at.r / r;
      const by = Math.min(GROWS, Math.max(1, zoomed));
      const units = to(best.units.w * by, best.units.h * by);
      // As large on the map already: there it stays, unless too little of it is in sight for its units.
      if (zoomed > 0.95 && Math.hypot(units.dx, units.dy) < at.r * 0.45) setPlan({ key, r, spots, dx: 0, dy: 0, from: null, ux: units.dx, uy: units.dy, zoom: Math.max(1, zoomed) });
      else setPlan({ key, r, spots, ...to(w * Math.max(1, zoomed), h * Math.max(1, zoomed)), from: zoomed, ux: 0, uy: 0, zoom: Math.max(1, zoomed) });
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
  }, [key, measured]);
  const p = plan?.key === key ? plan : null;
  const c = hexCenter(sc, hex);
  /** The marks go along the upright edges: a camp and a target marker on the left, a path on the right. */
  const column = (i: number, n: number, side: 1 | -1) => `translate(${(side * ((p!.r * TILE) / S) * 0.866 - side * 15).toFixed(1)} ${((i - (n - 1) / 2) * 24).toFixed(1)}) scale(${PRINT * 0.85})`;
  const left = [...aimed.map((side) => <AimMark key={`aim-${side}`} side={side} />), ...camps.map((m, i) => <CampMark key={`camp-${i}`} side={m.side} camp={m.key} />)];
  const right = [...paths].sort((a, b) => (sc.turned ? a - b : b - a));
  /** Where the chosen target stands. */
  const at = p && crowd.chosen ? p.spots[here.findIndex((u) => u.id === crowd.chosen && crowd.units.some((v) => v.side === u.side && v.id === u.id))] : undefined;
  const by = p ? Math.min(GROWS, p.zoom) : 1;
  const rim = p ? hexPoints(0, 0, (p.r * TILE) / S) : "";
  return (
    <div
      className="md-lift-layer"
      ref={(el) => {
        layer.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
    >
      {p && (
        <div key={key} className={`md-lift md-lift-${crowd.kind} md-pick-${pick}${p.from === null ? " md-lift-stays" : ""}`} style={{ "--dx": `${p.dx.toFixed(1)}px`, "--dy": `${p.dy.toFixed(1)}px`, "--least": p.r.toFixed(1), "--from": (p.from ?? 1).toFixed(3), "--ux": `${p.ux.toFixed(1)}px`, "--uy": `${p.uy.toFixed(1)}px` } as React.CSSProperties}>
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
            {pick === "light" && at && (
              <g className="md-pick-shade">
                <mask id="md-pick-light" maskUnits="userSpaceOnUse" x="-600" y="-600" width="1200" height="1200">
                  <polygon points={rim} transform="scale(0.972)" fill="white" />
                  <circle cx={(p.ux + at.x * by) / p.zoom} cy={(p.uy + (at.y + 1) * by) / p.zoom} r={(47 * by) / p.zoom} fill="black" />
                </mask>
                <polygon points={rim} mask="url(#md-pick-light)" />
              </g>
            )}
            <polygon className="md-lift-ground" points={rim} onClick={() => !dragged() && crowd.onClose()} />
          </svg>
          <div className="md-lift-units">
            {here.map((u, i) => {
              const choice = crowd.units.find((v) => v.side === u.side && v.id === u.id);
              const style = { "--x": `${p.spots[i].x.toFixed(1)}px`, "--y": `${p.spots[i].y.toFixed(1)}px` } as React.CSSProperties;
              // On this hex, but not one to choose: there, smaller.
              if (!choice)
                return (
                  <div key={`${u.side}${u.id}`} className="md-lift-unit md-lift-other" style={style}>
                    <Fiche state={state} side={u.side} id={u.id} size={FICHE * 0.7} />
                  </div>
                );
              return (
                <button
                  key={`${u.side}${u.id}`}
                  className="md-lift-unit"
                  style={style}
                  aria-pressed={crowd.kind === "attack" ? crowd.chosen === u.id : undefined}
                  aria-label={crowd.kind !== "attack" ? choice.name : `${choice.name}, ${choice.note}`}
                  onClick={() => !dragged() && crowd.onPick(u.side, u.id)}
                >
                  <Fiche state={state} side={u.side} id={u.id} immune={isImmune(u, immune)} />
                  {crowd.chosen === u.id && pick === "stamp" && <ActStamp act={crowd.act ?? "shoot"} />}
                  <span>{choice.note}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
