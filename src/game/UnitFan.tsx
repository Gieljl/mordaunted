import * as React from "react";
import { Crowd, FICHE, crowdKey, fanRows, fanSpots } from "./crowd";
import { Side, UnitId } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { TokenArt, coveredTop, isImmune, openHeight } from "./MapView";

/** One unit's counter on its own, FICHE px across: the same drawing as on the map. `chosen` puts a ring round it. */
function Fiche({ state, side, id, immune, chosen }: { state: GameState; side: Side; id: UnitId; immune: boolean; chosen: boolean }) {
  const u = unitOf(state, side, id);
  const size = (FICHE * 46) / 40;
  return (
    <svg className="md-fiche" viewBox="-23 -21.5 46 46" width={size} height={size} aria-hidden="true">
      <TokenArt side={side} id={id} cards={strength(state, side, id)} takingCover={u.takingCover} routed={!!u.routed} immune={immune} />
      {chosen && ["md-crowd-ring-edge", "md-crowd-ring"].map((k) => <rect key={k} className={k} x="-22" y="-20" width="44" height="41" rx={side === 0 ? 22 : 7} />)}
    </svg>
  );
}

/** The least room a counter takes with its name under it: four fit next to each other on 320 px. */
const CELL = { w: 78, h: FICHE + 24 };
/** What stays free along the edge of the map. */
const EDGE = 4;

/** The outline round these points: the shape of the fan, from the hex to its counters. */
function hull(points: { x: number; y: number }[]): string {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: typeof p) => {
    const out: typeof p = [];
    for (const c of list) {
      while (out.length > 1 && (out[out.length - 1].x - out[out.length - 2].x) * (c.y - out[out.length - 2].y) - (out[out.length - 1].y - out[out.length - 2].y) * (c.x - out[out.length - 2].x) <= 0) out.pop();
      out.push(c);
    }
    return out.slice(0, -1);
  };
  return `M${[...half(p), ...half([...p].reverse())].map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join("L")}Z`;
}

/**
 * The counters of one hex, out of it and at full size, each a button. It lies in a layer that the map moves along
 * with the hex (`place`), and measures its room when it opens: under a message, above a panel or the note.
 */
export const UnitFan = React.forwardRef<HTMLDivElement, { crowd: Crowd; state: GameState; immune?: Side | "both"; turned: boolean; where: () => { x: number; y: number; r: number } | null; dragged: () => boolean }>(function UnitFan({ crowd, state, immune, turned, where, dragged }, ref) {
  const [placed, setPlaced] = React.useState<{ key: string; at: { x: number; y: number }[] } | null>(null);
  const layer = React.useRef<HTMLDivElement | null>(null);
  const key = crowdKey({ ...crowd, chosen: null });
  const spots = placed?.key === key ? placed.at : null;
  React.useLayoutEffect(() => {
    let second = 0;
    const measure = () => {
      const box = layer.current?.closest<HTMLElement>(".md-map");
      const at = where();
      if (!box || !at) return;
      const { width, height } = box.getBoundingClientRect();
      const note = box.closest(".md-main")?.querySelector<HTMLElement>(".md-inspect");
      const room = Math.min(height, openHeight(box)) - 6;
      const sides = crowd.units.map((u) => u.side);
      const tall = (rows: number[]) => rows.length * CELL.h + 9;
      const free = note ? note.offsetTop - 6 : room;
      // The two sides share a row only where the map is too low for rows of their own.
      const lines = (right: number) => {
        const [own, shared] = [false, true].map((s) => fanRows(sides, Math.min(5, Math.max(2, Math.floor((right - EDGE) / CELL.w))), turned, s));
        return tall(own.rows) > free - 6 ? shared : own;
      };
      // Clear of the buttons on the right, unless a crowd needs that room too.
      const narrow = lines(width - 52);
      const right = tall(narrow.rows) > free - 6 || Math.max(...narrow.rows) * CELL.w > width - 52 - EDGE ? width - EDGE : width - 52;
      const { rows, order } = lines(right);
      // Above the note; on a low screen, where they do not fit above it, beside it.
      const most = Math.max(...rows);
      const past = note ? note.offsetLeft + note.offsetWidth + 6 : EDGE;
      const beside = !!note && free - 6 < tall(rows) && past + 6 + most * CELL.w <= right;
      const left = beside ? past : EDGE;
      const bottom = beside ? room : Math.min(room, free);
      // Under a message, where that leaves room enough: it goes by itself.
      const under = coveredTop(box) + 6;
      const top = bottom - under >= tall(rows) ? under : 6;
      // A little apart, where the map is wide enough.
      const w = Math.min(88, Math.max(CELL.w, (right - left) / most));
      const spread = fanSpots(rows, { ...CELL, w }, at, at.r, { left, right, top, bottom });
      const out: { x: number; y: number }[] = [];
      order.forEach((i, n) => (out[i] = spread[n]));
      setPlaced({ key, at: out });
    };
    // Two frames on, so that a panel or a note opening at the same moment is measured.
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
    // Measured once for each set of units: a counter that is chosen stays where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div
      className="md-fan"
      ref={(el) => {
        layer.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
    >
      {spots && (
        <React.Fragment key={key}>
          <svg className="md-fan-lines" width="1" height="1" aria-hidden="true">
            <path d={hull([{ x: 0, y: 0 }, ...spots.map((s) => ({ x: s.x, y: s.y - 9 }))])} />
          </svg>
          {crowd.units.map((u, i) => (
            <button
              key={`${u.side}${u.id}`}
              className={`md-fan-unit md-fan-${crowd.kind}`}
              style={{ "--x": `${spots[i].x.toFixed(1)}px`, "--y": `${spots[i].y.toFixed(1)}px` } as React.CSSProperties}
              aria-pressed={crowd.kind === "attack" ? crowd.chosen === u.id : undefined}
              aria-label={crowd.kind !== "attack" ? u.name : `${u.name}, ${u.note}`}
              onClick={() => !dragged() && crowd.onPick(u.side, u.id)}
            >
              <Fiche state={state} side={u.side} id={u.id} chosen={crowd.chosen === u.id} immune={isImmune(unitOf(state, u.side, u.id), immune)} />
              <span>{u.note}</span>
            </button>
          ))}
        </React.Fragment>
      )}
    </div>
  );
});
