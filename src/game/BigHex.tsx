/** @jsxImportSource ./words */
import * as React from "react";
import { AsOnMap, CELL, CHOSEN_CELL, Crowd, FICHE, chooses, crowdKey, nameWidth, onTile, overEdge, rowsAsOnMap, widthFor } from "./crowd";
import { Side, TERRAIN, UnitId } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { AimMark, CampMark, NoGiantsMark, PathMark } from "./Glyph";
import { COVER_Y, PENNANT_Y } from "./hexLayout";
import { Board, MapScene, Pennant, TileShield, TokenArt, campMarks, coveredTop, hexCenter, hexPoints, isImmune, messageTop, openHeight } from "./MapView";
import { useTileLook } from "./tiles/look";

/** The middle to a corner of a hex on the map, in its units, and of the tile that is drawn in it. */
const [S, TILE] = [40, 38.8];
/** How large the prints and the marks are drawn on the large hex (px for one unit of the map). */
const PRINT = 1.9;
/** How large a mark is drawn there, and half of what it takes (px): a camp or a target marker, and a path. */
const MARK = PRINT * 0.85;
const [HALF, HALF_PATH] = [13, 14.5];
/** Where a mark lies on a hex of the map that has no place for it (hexLayout.ts). */
const CORNER = { aim: { x: -24, y: -13 }, camp: { x: -24, y: 13 }, path: { x: 24, y: 13 } };
/** What stays free along the edge of the map (px). */
const EDGE = 4;
/** On a map zoomed in the units grow along with their hex, up to this many times their size (as in crowd.css). */
const GROWS = 1.5;

/** One unit's counter on its own, `size` px across: the same drawing as on the map. */
function Fiche({ state, side, id, size = FICHE, ...art }: { state: GameState; side: Side; id: UnitId; immune?: boolean; chosen?: boolean; size?: number }) {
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
  spots: { x: number; y: number }[];
  /** Where its marks lie, from its middle: the target markers, the camps and the paths, as on the map. */
  marks: { x: number; y: number }[];
  /** The names are a size smaller: there was no room for long ones beside each other. */
  small: boolean;
  /** How many times larger the hex is on the map than this one has to be; at least 1. */
  zoomed: number;
  /** The map itself comes near (`bring`): this one is as large as its hex on the map all the way. */
  near?: boolean;
  /** Its pennant and its shield are as the map has them, as large and in their places: not small, in its corners. */
  whole: boolean;
}

/**
 * One hex, lifted out of the map: the tile itself, large, with all that lies on it, and its units at full size, each a
 * button. It lies in a layer that the map moves along with the hex (`place`), over its own place as far as the open
 * part of the map allows: under a message, clear of a panel and the note. It is never smaller than the hex on the map
 * (`--r`): zoomed in that far already, nothing moves and only the names come. A tap on the ground puts it back.
 *
 * `bring`: the map itself comes near instead, until its hex is as large as this one, which then lies on it all the way.
 * It says whether it does: not for a hex that is as large already where the player has the map (`stays`).
 */
export const BigHex = React.forwardRef<HTMLDivElement, { crowd: Crowd; map: MapScene; where: () => { x: number; y: number; r: number } | null; dragged: () => boolean; bring?: (to: { x: number; y: number }, r: number, stays: boolean) => boolean }>(function BigHex(
  { crowd, map, where, dragged, bring },
  ref,
) {
  const { state, scenario: sc, aims, byHex, immune, layouts } = map;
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
  /** The dense forest seen from above is dark: black letters need more paper over it. */
  const dark = useTileLook() === "above" && terrain === "forest";
  const key = [hex, ...here.map((u) => `${u.side}${u.id}`)].join();
  const measured = crowdKey({ ...crowd, chosen: [] });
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
      // Where the map itself comes near, the prints of the hex are those of the map, as large as on the hexes round it.
      const print = { pennant: value !== undefined || sc.noGiants.includes(hex), shield: cover > 0 || hill !== undefined, asOnMap: !!bring };
      // The hex as it lies on the map: its units in their rows, each mark in its own place.
      const lies = layouts.get(hex);
      const under = (u: (typeof here)[number]) => {
        const choice = crowd.units.find((v) => v.side === u.side && v.id === u.id);
        return !choice ? 0 : crowd.kind === "attack" ? 21 : nameWidth(choice.note) / 2 + 2;
      };
      const asOnMap: AsOnMap | undefined = lies && {
        rows: rowsAsOnMap(lies.units),
        marks: [
          ...aimed.map((_, i) => ({ ...(lies.aims[i] ?? CORNER.aim), half: HALF })),
          ...camps.map((_, i) => ({ ...(lies.camps[i] ?? CORNER.camp), half: HALF })),
          ...paths.map((_, i) => ({ ...(lies.paths[i] ?? CORNER.path), half: HALF_PATH })),
        ],
        labels: here.map(under),
        hill: hill !== undefined,
      };
      const head = coveredTop(box) + EDGE;
      // The column of buttons on the right, while it is in sight.
      const buttons = [...(box.closest(".md-main")?.querySelectorAll<HTMLElement>(".md-tools button, .md-zoom button") ?? [])].filter((b) => getComputedStyle(b).visibility !== "hidden").map((b) => b.getBoundingClientRect().left);
      const beside = buttons.length ? Math.min(width - EDGE, Math.min(...buttons) - box.getBoundingClientRect().left - EDGE) : width - EDGE;
      // Above the message at the foot, where there is one.
      const over = Math.min(foot, messageTop(box) - EDGE);
      // The parts of the map to choose from: beside the buttons or under them, above a message or over it, under the piles or over them,
      // above the note or beside it.
      const parts = [beside, width - EDGE].flatMap((right) =>
        [over, foot].flatMap((bottom) =>
          [head, EDGE].flatMap((top) => [
            { left: EDGE, right, top, bottom: note ? Math.min(bottom, note.offsetTop - EDGE) : bottom },
            ...(note ? [{ left: note.offsetLeft + note.offsetWidth + EDGE, right, top, bottom }] : []),
          ]),
        ),
      );
      const cell = chooses(crowd) ? CHOSEN_CELL : CELL;
      const tryAll = (w: number, small: boolean) =>
        parts.map((p) => {
          const got = onTile(sides, !!sc.turned, { w: p.right - p.left, h: p.bottom - p.top }, print, { ...cell, w }, asOnMap);
          const [width, height] = [Math.max(got.r * Math.sqrt(3), got.w), Math.max(got.r * 2, got.h)];
          return { p, small, ...got, units: { w: got.w, h: got.h }, w: width, h: height, out: Math.max(0, width - (p.right - p.left)) + Math.max(0, height - (p.bottom - p.top)) };
        });
      // Long names beside each other take more room; a map without it has them a size smaller.
      const names = crowd.kind === "attack" ? { w: cell.w, fits: true } : widthFor(crowd.units.map((u) => u.note));
      const wide = tryAll(names.w, false);
      const tried = names.fits ? wide : tryAll(cell.w, true);
      // The first where all of it fits, each mark in its own place, else the one where most of it does.
      const all = (t: (typeof wide)[number]) => !t.out && !t.tight;
      const placed = (t: (typeof wide)[number]) => all(t) && !t.crowded;
      const best = wide.find(placed) ?? tried.find(placed) ?? wide.find(all) ?? tried.find(all) ?? tried.reduce((a, b) => (b.out + b.tight < a.out + a.tight ? b : a));
      const { p, r, w, h, spots, marks, small, whole } = best;
      const within = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
      const to = (w: number, h: number) => ({ dx: within(at.x, p.left + w / 2, p.right - w / 2) - at.x, dy: within(at.y, p.top + h / 2, p.bottom - h / 2) - at.y });
      const zoomed = at.r / r;
      const by = Math.min(GROWS, Math.max(1, zoomed));
      // Where units are chosen with room for the edge round a chosen one, which stands higher.
      const units = to(best.units.w * by, (best.units.h + (chooses(crowd) ? 16 : 0)) * by);
      // As large on the map already: there it stays, unless too little of it is in sight for its units.
      const stays = zoomed > 0.95 && Math.hypot(units.dx, units.dy) < at.r * 0.45;
      // The map itself comes near, until the hex is this large in the middle of the part that is open.
      if (bring?.({ x: (p.left + p.right) / 2, y: (p.top + p.bottom) / 2 }, r, stays)) setPlan({ key, r, spots, marks, small, whole, zoomed: 1, dx: 0, dy: 0, from: null, ux: 0, uy: 0, near: true });
      else if (stays) setPlan({ key, r, spots, marks, small, whole, zoomed: Math.max(1, zoomed), dx: 0, dy: 0, from: null, ux: units.dx, uy: units.dy });
      else setPlan({ key, r, spots, marks, small, whole, zoomed: Math.max(1, zoomed), ...to(w * Math.max(1, zoomed), h * Math.max(1, zoomed)), from: zoomed, ux: 0, uy: 0 });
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
  /** The marks, in the order of their places (`marks`): where they lie on the map. */
  const marks = [
    ...aimed.map((side) => <AimMark key={`aim-${side}`} side={side} />),
    ...camps.map((m, i) => <CampMark key={`camp-${i}`} side={m.side} camp={m.key} />),
    ...paths.map((side) => <PathMark key={`path-${side}`} x={0} y={0} side={side} title="" scale={1.3} />),
  ];
  const rim = p ? hexPoints(0, 0, (p.r * TILE) / S) : "";
  /** The prints of the tile as the map has them: as large, and in their places. */
  const asOnMap = p ? `scale(${(p.r / S).toFixed(3)})` : "";
  /** Does the name of this unit run over the edge? Measured in the size of the hex, in which the units grow less than it does. */
  const off = (spot: { x: number; y: number }, name: string) => {
    const by = Math.min(GROWS, p!.zoomed) / p!.zoomed;
    return overEdge((p!.r * TILE) / S, { x: p!.ux / p!.zoomed + spot.x * by, y: p!.uy / p!.zoomed + spot.y * by }, name, by);
  };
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
        <div key={key} className={`md-lift md-lift-${crowd.kind}${p.from === null ? " md-lift-stays" : ""}${p.near ? " md-lift-near" : ""}${p.small ? " md-lift-small" : ""}`} style={{ "--dx": `${p.dx.toFixed(1)}px`, "--dy": `${p.dy.toFixed(1)}px`, "--least": p.r.toFixed(1), "--from": (p.from ?? 1).toFixed(3), "--ux": `${p.ux.toFixed(1)}px`, "--uy": `${p.uy.toFixed(1)}px` } as React.CSSProperties}>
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
            <polygon className={`md-lift-paper${dark ? " md-lift-dark" : ""}`} points={rim} />
            <polygon className="md-lift-rim-edge" points={rim} />
            <polygon className="md-lift-rim" points={rim} />
            {value !== undefined && (
              <g transform={p.whole ? asOnMap : `translate(0 ${(24 - p.r).toFixed(1)}) scale(${PRINT}) translate(0 ${-PENNANT_Y})`}>
                <Pennant x={0} y={0} value={value} owner={state.flags[hex] as Side | undefined} />
              </g>
            )}
            {value === undefined && sc.noGiants.includes(hex) && (
              <g transform={p.whole ? `${asOnMap} translate(0 ${PENNANT_Y})` : `translate(0 ${(24 - p.r).toFixed(1)}) scale(${PRINT})`}>
                <NoGiantsMark />
              </g>
            )}
            <g transform={p.whole ? asOnMap : `translate(0 ${(p.r - 22).toFixed(1)}) scale(${PRINT}) translate(0 ${-COVER_Y})`}>
              <TileShield terrain={terrain} x={0} y={0} />
            </g>
            {marks.map(
              (mark, i) =>
                p.marks[i] && (
                  <g key={mark.key} transform={`translate(${p.marks[i].x} ${p.marks[i].y}) scale(${MARK})`}>
                    {mark}
                  </g>
                ),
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
                  aria-pressed={chooses(crowd) ? crowd.chosen.includes(u.id) : undefined}
                  aria-label={crowd.kind !== "attack" ? choice.name : `${choice.name}, ${choice.note}`}
                  onClick={() => !dragged() && crowd.onPick(u.side, u.id)}
                >
                  <Fiche state={state} side={u.side} id={u.id} immune={isImmune(u, immune)} chosen={chooses(crowd) && crowd.chosen.includes(u.id)} />
                  {crowd.kind === "attack" ? <span>{choice.note}</span> : <b className={`md-lift-name${off(p.spots[i], choice.note) ? " md-lift-off" : ""}`}>{choice.note}</b>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
