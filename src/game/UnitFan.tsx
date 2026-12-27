import * as React from "react";
import { Crowd, FICHE, crowdKey, fanRows, fanSpots } from "./crowd";
import { Side, UnitId } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { TokenArt, coveredTop, isImmune, openHeight } from "./MapView";

/** One unit's counter on its own, `size` px across: the same drawing as on the map. */
export function Fiche({ state, side, id, size, immune, ring }: { state: GameState; side: Side; id: UnitId; size: number; immune?: boolean; ring?: Crowd["kind"] }) {
  const u = unitOf(state, side, id);
  return (
    <svg className="md-fiche" viewBox="-23 -21.5 46 46" width={(size * 46) / 40} height={(size * 46) / 40} aria-hidden="true">
      <TokenArt side={side} id={id} cards={strength(state, side, id)} takingCover={u.takingCover} routed={!!u.routed} immune={immune} />
      {ring && <Ring side={side} kind={ring} />}
    </svg>
  );
}

/** Round a chosen counter: one solid line in the colour of the choice, between two thin white ones, as on a chosen hex. */
export const Ring = ({ side, kind }: { side: Side; kind: Crowd["kind"] }) => (
  <>
    {["md-crowd-ring-edge", `md-crowd-ring md-crowd-ring-${kind}`].map((k) => (
      <rect key={k} className={k} x="-22" y="-20" width="44" height="41" rx={side === 0 ? 22 : 7} />
    ))}
  </>
);

/** The width a counter takes with its name under it, and its height with that line. */
const CELL = { w: 74, h: FICHE + 24 };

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
  const [spots, setSpots] = React.useState<{ x: number; y: number }[] | null>(null);
  const layer = React.useRef<HTMLDivElement | null>(null);
  const key = crowdKey({ ...crowd, chosen: null });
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
      const lines = (right: number) => fanRows(sides, Math.min(5, Math.max(2, Math.floor((right - 6) / CELL.w))), turned);
      const tall = (rows: number[]) => rows.length * CELL.h + 9;
      // Clear of the buttons on the right, unless a crowd needs that room too.
      const narrow = lines(width - 52);
      const free = note ? note.offsetTop - 6 : room;
      const right = tall(narrow.rows) > free - 6 || Math.max(...narrow.rows) * CELL.w > width - 58 ? width - 6 : width - 52;
      const { rows, order } = lines(right);
      // Above the note; on a low screen, where they do not fit above it, beside it.
      const beside = !!note && free - 6 < tall(rows) && note.offsetLeft + note.offsetWidth + 12 + Math.max(...rows) * CELL.w <= right;
      const bottom = beside ? room : Math.min(room, free);
      // Under a message, where that leaves room enough: it goes by itself.
      const under = coveredTop(box) + 6;
      const top = bottom - under >= tall(rows) ? under : 6;
      const placed = fanSpots(rows, CELL, at, at.r, { left: beside ? note.offsetLeft + note.offsetWidth + 6 : 6, right, top, bottom });
      const out: { x: number; y: number }[] = [];
      order.forEach((i, n) => (out[i] = placed[n]));
      setSpots(out);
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
      {spots && spots.length === crowd.units.length && (
        <React.Fragment key={key}>
          <svg className="md-fan-lines" width="1" height="1" aria-hidden="true">
            <path d={hull([{ x: 0, y: 0 }, ...spots.map((s) => ({ x: s.x, y: s.y - 9 }))])} />
          </svg>
          {crowd.units.map((u, i) => (
            <button
              key={`${u.side}${u.id}`}
              className={`md-fan-unit md-fan-${crowd.kind}`}
              style={{ "--x": `${spots[i].x.toFixed(1)}px`, "--y": `${spots[i].y.toFixed(1)}px` } as React.CSSProperties}
              aria-pressed={crowd.kind === "look" ? undefined : crowd.chosen === u.id}
              aria-label={crowd.kind !== "attack" ? u.name : `${u.name}, ${u.note}`}
              onClick={() => !dragged() && crowd.onPick(u.side, u.id)}
            >
              <Fiche state={state} side={u.side} id={u.id} size={FICHE} ring={crowd.kind !== "look" && crowd.chosen === u.id ? crowd.kind : undefined} immune={isImmune(unitOf(state, u.side, u.id), immune)} />
              <span>{u.note}</span>
            </button>
          ))}
        </React.Fragment>
      )}
    </div>
  );
});
