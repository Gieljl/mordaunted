import * as React from "react";
import { ARMOR, CARDS, SIDES, SQUAD_INK, Scenario, Side, TERRAIN, cardDef, colOf, mirrorHex, neighbors, rowOf } from "./engine/data";
import { GameState, Unit, strength } from "./engine/engine";
import { GlyphShape, PathMark } from "./Glyph";
import { COVER_Y, HexLayout, STAR_GAP, STAR_R, STAR_Y, layoutHex } from "./hexLayout";

const S = 40;
const HEX_W = Math.sqrt(3) * S;
const PAD = 6;

export const hexCenter = (sc: Scenario, hex: number) => {
  const r = rowOf(sc, hex);
  return { x: PAD + HEX_W * (colOf(sc, hex) + 0.5 + 0.5 * (r & 1)), y: PAD + S + 1.5 * S * r };
};

const hexPoints = (cx: number, cy: number, size: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (30 + 60 * i);
    return `${(cx + size * Math.cos(a)).toFixed(1)},${(cy + size * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

/** Deterministic jitter so each hex's art differs a little but never flickers. */
const jitter = (x: number, y: number, k: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

/** A small tree: a round deciduous crown or a pointed pine, with a trunk. */
function Tree({ x, y, s = 1, pine }: { x: number; y: number; s?: number; pine?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="9.5" rx="6" ry="1.8" fill="#1d2416" opacity="0.35" />
      <path d="M0 9V3" stroke="#4a3622" strokeWidth="1.8" strokeLinecap="round" />
      {pine ? (
        <path d="M0 -9L6 2H2.5L7 6H-7L-2.5 2H-6Z" fill="#3e5230" stroke="#24301c" strokeWidth="0.8" strokeLinejoin="round" />
      ) : (
        <>
          <circle cx="0" cy="-1" r="6.5" fill="#4e6436" stroke="#2a361d" strokeWidth="0.8" />
          <circle cx="-2" cy="-3" r="2.6" fill="#62784a" />
        </>
      )}
    </g>
  );
}

function TerrainArt({ terrain, x, y }: { terrain: string; x: number; y: number }) {
  switch (terrain) {
    case "plains":
      // A few tufts of grass.
      return (
        <g className="md-art" stroke="#7d7446" strokeWidth="1.1" strokeLinecap="round" fill="none">
          {[0, 1, 2].map((k) => {
            const dx = (jitter(x, y, k) - 0.5) * 36;
            const dy = (jitter(x, y, k + 5) - 0.5) * 24;
            return <path key={k} d={`M${x + dx - 3} ${y + dy}l1.5 -4M${x + dx} ${y + dy}v-5M${x + dx + 3} ${y + dy}l-1.5 -4`} />;
          })}
        </g>
      );
    case "woods":
      return (
        <g pointerEvents="none">
          <Tree x={x - 17} y={y - 4} s={1.05} />
          <Tree x={x + 15} y={y - 9} s={1.15} pine />
          <Tree x={x - 2} y={y - 19} s={0.95} pine />
          <Tree x={x + 4} y={y + 6} s={0.8} />
        </g>
      );
    case "ridge":
      // Rolling hills with hatched slopes.
      return (
        <g pointerEvents="none">
          <path d={`M${x - 30} ${y + 6}Q${x - 14} ${y - 18} ${x + 2} ${y + 6}Z`} fill="#a98a55" />
          <path d={`M${x - 8} ${y + 8}Q${x + 12} ${y - 24} ${x + 31} ${y + 8}Z`} fill="#9c7d4a" />
          <g stroke="#5e4626" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.7">
            <path d={`M${x - 30} ${y + 6}Q${x - 14} ${y - 18} ${x + 2} ${y + 6}`} />
            <path d={`M${x - 8} ${y + 8}Q${x + 12} ${y - 24} ${x + 31} ${y + 8}`} />
            <path d={`M${x + 16} ${y - 5}l3 6M${x + 20} ${y - 3}l3 6M${x + 24} ${y}l2.5 5M${x - 10} ${y - 2}l3 5M${x - 6} ${y + 1}l2.5 4`} />
          </g>
        </g>
      );
    case "ruins":
      // Broken walls, a fallen arch and a lone column.
      return (
        <g pointerEvents="none" stroke="#3f3a30" strokeWidth="1" strokeLinejoin="round">
          <path d={`M${x - 26} ${y + 6}V${y - 8}l3 -3v-3h5v6h3v10z`} fill="#8d8572" />
          <path d={`M${x - 26} ${y - 2}h14M${x - 22} ${y + 2}h7`} fill="none" opacity="0.6" />
          <path d={`M${x + 4} ${y + 8}V${y - 10}A9 9 0 0 1 ${x + 22} ${y - 10}V${y - 4}l-2 2V${y + 8}h-4V${y - 9}A5 5 0 0 0 ${x + 8} ${y - 9}V${y + 8}z`} fill="#9b927d" />
          <path d={`M${x - 6} ${y + 9}V${y - 16}h5V${y - 13}l-1 2v20z`} fill="#a9a08a" />
          <path d={`M${x - 8} ${y - 16}h9`} strokeWidth="1.6" />
          <ellipse cx={x - 14} cy={y + 12} rx="4" ry="2" fill="#7f7764" />
          <rect x={x + 20} y={y + 9} width="6" height="3.5" rx="1" fill="#7f7764" transform={`rotate(-15 ${x + 23} ${y + 10})`} />
        </g>
      );
    default:
      return null;
  }
}

type Pt = { x: number; y: number };
const isRiver = (t: string | null) => t === "water" || t === "bridge";

/**
 * Where the stream leaves a hex: the middle of each edge shared with another
 * stream hex. A stream end that meets no other stream runs straight on to the
 * opposite edge, so it flows off the map or fades out instead of stopping.
 */
function riverEnds(sc: Scenario, hex: number): Pt[] {
  const c = hexCenter(sc, hex);
  const mid = (n: number) => {
    const o = hexCenter(sc, n);
    return { x: (c.x + o.x) / 2, y: (c.y + o.y) / 2 };
  };
  const ends = neighbors(sc, hex).filter((n) => isRiver(sc.terrain[n])).map(mid);
  if (ends.length === 1) ends.push({ x: 2 * c.x - ends[0].x, y: 2 * c.y - ends[0].y });
  if (ends.length === 0) ends.push({ x: c.x - HEX_W / 2, y: c.y }, { x: c.x + HEX_W / 2, y: c.y });
  return ends;
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const unit = (v: Pt): Pt => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};
const cubic = (p: Pt[], t: number): Pt => {
  const u = 1 - t;
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x, y: a * p[0].y + b * p[1].y + c * p[2].y + d * p[3].y };
};
const cubicD = (p: Pt[], t: number): Pt => {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p[1].x - p[0].x) + 6 * u * t * (p[2].x - p[1].x) + 3 * t * t * (p[3].x - p[2].x),
    y: 3 * u * u * (p[1].y - p[0].y) + 6 * u * t * (p[2].y - p[1].y) + 3 * t * t * (p[3].y - p[2].y),
  };
};
const fmt = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/** Width of a stream where it crosses a tile edge, the same on both tiles so they join. */
const EDGE_W = 8.5;

/**
 * One winding stretch of stream from edge midpoint a, through the hex centre
 * c, to edge midpoint b. It meanders and swells or narrows between the edges,
 * with uneven banks; at the edges it is EDGE_W wide and square to the edge.
 * With `still` it crosses the centre straight and narrow, under a bridge.
 */
function streamStretch(a: Pt, c: Pt, b: Pt, seed: number, still: boolean) {
  const T = unit(sub(b, a));
  const k = 0.45 * Math.hypot(c.x - a.x, c.y - a.y);
  const segA = [a, { x: a.x + (c.x - a.x) * 0.45, y: a.y + (c.y - a.y) * 0.45 }, { x: c.x - T.x * k, y: c.y - T.y * k }, c];
  const segB = [c, { x: c.x + T.x * k, y: c.y + T.y * k }, { x: b.x + (c.x - b.x) * 0.45, y: b.y + (c.y - b.y) * 0.45 }, b];
  const j = (n: number) => jitter(seed, n * 1.7, n);
  const meander = (j(1) - 0.5) * 13;
  const bow = still ? 0 : (j(2) - 0.5) * 11;
  const wMid = still ? 7.5 : 5 + j(3) * 11;
  const ph = [j(4), j(5), j(6), j(7)].map((v) => v * Math.PI * 2);
  const left: Pt[] = [];
  const right: Pt[] = [];
  const mid: { p: Pt; n: Pt; t: Pt; w: number }[] = [];
  const N = 36;
  for (let i = 0; i <= N; i++) {
    const g = i / N;
    const seg = g <= 0.5 ? segA : segB;
    const t = g <= 0.5 ? g * 2 : g * 2 - 1;
    const p = cubic(seg, t);
    const d = unit(cubicD(seg, t));
    const n = { x: -d.y, y: d.x };
    const env = Math.sin(Math.PI * g);
    const off = meander * Math.sin(2 * Math.PI * g) + bow * env;
    const w = EDGE_W + (wMid - EDGE_W) * env;
    const hl = Math.max(2.2, w / 2 + env * (1.1 * Math.sin(5 * Math.PI * g + ph[0]) + 0.5 * Math.sin(11 * Math.PI * g + ph[1])));
    const hr = Math.max(2.2, w / 2 + env * (1.1 * Math.sin(5 * Math.PI * g + ph[2]) + 0.5 * Math.sin(11 * Math.PI * g + ph[3])));
    const q = { x: p.x + n.x * off, y: p.y + n.y * off };
    left.push({ x: q.x + n.x * hl, y: q.y + n.y * hl });
    right.push({ x: q.x - n.x * hr, y: q.y - n.y * hr });
    mid.push({ p: q, n, t: d, w: hl + hr });
  }
  const bank = `M${left.map(fmt).join("L")}L${right.reverse().map(fmt).join("L")}Z`;
  // A few ripples where the water is wide, never a line down the middle.
  const ripples = [0.2, 0.5, 0.8]
    .filter((g) => !(still && g === 0.5))
    .map((g, i) => mid[Math.round(g * N)])
    .filter((m) => m.w >= 7.5)
    .map((m, i) => {
      const side = (i % 2 ? 1 : -1) * m.w * 0.16;
      const o = { x: m.p.x + m.n.x * side, y: m.p.y + m.n.y * side };
      const s0 = { x: o.x - m.t.x * 3.2, y: o.y - m.t.y * 3.2 };
      const s1 = { x: o.x + m.t.x * 3.2, y: o.y + m.t.y * 3.2 };
      return `M${fmt(s0)}Q${fmt({ x: o.x + m.n.x * 1.3, y: o.y + m.n.y * 1.3 })} ${fmt(s1)}`;
    })
    .join("");
  return { bank, ripples };
}

/**
 * A small winding stream across a field hex, with an old footbridge on bridge
 * hexes. Decoration only. It runs through the middle of the tile and is cut
 * off at the tile's edge, where it meets the stream on the next tile.
 */
function Stream({ sc, hex, bridge }: { sc: Scenario; hex: number; bridge: boolean }) {
  const c = hexCenter(sc, hex);
  const ends = riverEnds(sc, hex);
  // Pair each end with the next one; a lone pair is the usual case.
  const pairs: [Pt, Pt][] = ends.length === 2 ? [[ends[0], ends[1]]] : ends.map((e) => [e, { x: 2 * c.x - e.x, y: 2 * c.y - e.y }] as [Pt, Pt]);
  const stretches = pairs.map(([a, b], i) => streamStretch(a, c, b, hex * 7.31 + i, bridge));
  const T = unit(sub(pairs[0][1], pairs[0][0]));
  const angle = (Math.atan2(T.y, T.x) * 180) / Math.PI;
  const clip = `md-tile-${hex}`;
  return (
    <g pointerEvents="none">
      <clipPath id={clip}>
        <polygon points={hexPoints(c.x, c.y, S - 1.5)} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {stretches.map((st, i) => (
          <g key={i}>
            <path d={st.bank} fill="#8f8658" fillOpacity="0.35" stroke="#8f8658" strokeOpacity="0.35" strokeWidth="5" strokeLinejoin="round" />
            <path d={st.bank} fill="#5b8794" stroke="#2c3f44" strokeWidth="1" strokeLinejoin="round" />
            <path d={st.ripples} fill="none" stroke="#d3e4df" strokeWidth="0.9" strokeLinecap="round" opacity="0.85" />
          </g>
        ))}
      </g>
      {bridge && (
        // A small old footbridge across the stream.
        <g transform={`translate(${c.x} ${c.y}) rotate(${angle.toFixed(1)})`}>
          <ellipse cx="0" cy="0" rx="11" ry="15" fill="#1d2416" opacity="0.22" />
          <path d="M-7 -14Q0 -11.5 7 -14V14Q0 11.5 -7 14Z" fill="#9a8c70" stroke="#4b3f2c" strokeWidth="1.2" strokeLinejoin="round" />
          {[-9, -4.5, 0, 4.5, 9].map((y) => (
            <path key={y} d={`M-7 ${y}h14`} stroke="#6f6249" strokeWidth="0.8" />
          ))}
          <path d="M-7.5 -14.5V14.5M7.5 -14.5V14.5" stroke="#3b3122" strokeWidth="2" strokeLinecap="round" />
          {[-14.5, 14.5].map((y) => (
            <g key={y} fill="#5a4b35">
              <circle cx="-7.5" cy={y} r="1.8" />
              <circle cx="7.5" cy={y} r="1.8" />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}

/** A five-pointed star centred on (cx, cy). */
const starPath = (cx: number, cy: number, R: number, r: number) =>
  "M" +
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const l = i % 2 ? r : R;
    return `${(cx + l * Math.cos(a)).toFixed(2)} ${(cy + l * Math.sin(a)).toFixed(2)}`;
  }).join("L") +
  "Z";

/** Objective value printed at the top of the tile: one gilded star per victory point, in the holder's colour once taken. */
function Stars({ x, y, value, owner }: { x: number; y: number; value: number; owner: Side | undefined }) {
  return (
    <g pointerEvents="none">
      {Array.from({ length: value }, (_, i) => {
        const cx = x + (i - (value - 1) / 2) * STAR_GAP;
        return (
          <g key={i}>
            <path d={starPath(cx, y + STAR_Y, STAR_R, STAR_R * 0.46)} fill={owner === undefined ? "#d2a541" : SIDES[owner].color} stroke="#2b1f12" strokeWidth="1.1" strokeLinejoin="round" />
            <path d={starPath(cx - 0.8, y + STAR_Y - 0.9, STAR_R * 0.42, STAR_R * 0.2)} fill="#fff" opacity={owner === undefined ? 0.45 : 0.3} />
          </g>
        );
      })}
    </g>
  );
}

/** Cover bonus printed at the bottom of the tile, on a small shield. */
function CoverShield({ x, y, cover }: { x: number; y: number; cover: number }) {
  return (
    <g transform={`translate(${x} ${y + COVER_Y})`} pointerEvents="none">
      <path d="M-7.5 -8.5H7.5V-0.5C7.5 4.5 3.6 7.4 0 9C-3.6 7.4 -7.5 4.5 -7.5 -0.5Z" fill="#efe2bc" stroke="#2b1f12" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M-5.2 -6.3H5.2" stroke="#2b1f12" strokeWidth="0.6" opacity="0.5" />
      <text y="3" textAnchor="middle" className="md-cover">
        +{cover}
      </text>
    </g>
  );
}

export interface MapProps {
  state: GameState;
  scenario: Scenario;
  /** Hexes the player may tap for the pending action. */
  targets: number[];
  targetKind: "move" | "attack" | null;
  chosenHex: number | null;
  /** Hex of the unit whose card is selected. */
  focusHex: number | null;
  inspectHex: number | null;
  onHexTap: (hex: number) => void;
}

interface View {
  x: number;
  y: number;
  k: number;
}

export function MapView(props: MapProps) {
  const { state, scenario: sc, targets, targetKind, chosenHex, focusHex, inspectHex, onHexTap } = props;
  const W = HEX_W * (sc.cols + 0.5) + PAD * 2;
  const H = 1.5 * S * (sc.rows - 1) + 2 * S + PAD * 2;
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [view, setView] = React.useState<View>({ x: 0, y: 0, k: 1 });
  const pointers = React.useRef(new Map<number, { x: number; y: number }>());
  const dragged = React.useRef(false);
  const moved = React.useRef(0);

  const clamp = React.useCallback(
    (v: View): View => {
      const k = Math.min(4, Math.max(1, v.k));
      return { k, x: Math.min(0, Math.max(W - k * W, v.x)), y: Math.min(0, Math.max(H - k * H, v.y)) };
    },
    [W, H],
  );

  /** Screen pixels -> viewBox units. */
  const toLocal = (clientX: number, clientY: number) => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM()!;
    return { x: (clientX - m.e) / m.a, y: (clientY - m.f) / m.d, scale: 1 / m.a };
  };

  const zoomAt = React.useCallback(
    (px: number, py: number, factor: number) =>
      setView((v) => {
        const k = Math.min(4, Math.max(1, v.k * factor));
        return clamp({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
      }),
    [clamp],
  );

  React.useEffect(() => {
    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = toLocal(e.clientX, e.clientY);
      zoomAt(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (pointers.current.size === 0) {
      dragged.current = false;
      moved.current = 0;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const all = pointers.current;
    if (all.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 8) dragged.current = true;
      if (dragged.current) {
        const { scale } = toLocal(0, 0);
        setView((v) => clamp({ ...v, x: v.x + dx * scale, y: v.y + dy * scale }));
      }
    } else if (all.size === 2) {
      dragged.current = true;
      const [a, b] = [...all.entries()].map(([id, p]) => ({ id, ...p }));
      const o = a.id === e.pointerId ? b : a;
      const before = Math.hypot(prev.x - o.x, prev.y - o.y);
      const after = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (before > 0) {
        const mid = toLocal((e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
        zoomAt(mid.x, mid.y, after / before);
      }
    }
    all.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  const tap = (hex: number) => {
    if (!dragged.current) onHexTap(hex);
  };

  const targetSet = new Set(targets);
  // Spawn hexes: side 0 at the bottom, side 1 mirrored at the top.
  const spawns: Array<[number, Side]> = [
    [sc.spawn, 0],
    [mirrorHex(sc, sc.spawn), 1],
  ];
  const ev = state.events.find((e) => e.kind === "move" || e.kind === "attack");
  const trail =
    ev && (ev.kind === "move" || ev.kind === "attack")
      ? { a: hexCenter(sc, ev.from), b: hexCenter(sc, ev.to), attack: ev.kind === "attack", side: ev.side }
      : null;

  // Lay out every hex so that no token, marker or print hides another: units
  // in the middle, markers in the free corners, all shrinking when crowded.
  const { byHex, layouts } = React.useMemo(() => {
    const byHex = new Map<number, Unit[]>();
    for (const u of state.units) if (u.hex >= 0) byHex.set(u.hex, [...(byHex.get(u.hex) ?? []), u]);
    const camps = new Set([sc.spawn, mirrorHex(sc, sc.spawn)]);
    const layouts = new Map<number, HexLayout>();
    sc.terrain.forEach((terrain, hex) => {
      if (!terrain) return;
      const value = sc.objectives[hex];
      layouts.set(
        hex,
        layoutHex({
          units: (byHex.get(hex) ?? []).map((u) => ({ side: u.side, takingCover: !!u.takingCover })),
          stars: value ?? 0,
          cover: TERRAIN[terrain].cover,
          flag: value !== undefined && state.flags[hex] !== undefined,
          camp: camps.has(hex),
          paths: ([0, 1] as Side[]).filter((side) => state.paths[side].includes(hex)),
        }),
      );
    });
    return { byHex, layouts };
  }, [state.units, state.flags, state.paths, sc]);

  return (
    <div className="md-map">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        role="img"
        aria-label="Battlefield map"
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {sc.terrain.map((terrain, hex) => {
            if (!terrain) return null;
            const { x, y } = hexCenter(sc, hex);
            const cover = TERRAIN[terrain].cover;
            const value = sc.objectives[hex];
            const owner = state.flags[hex] as Side | undefined;
            const isTarget = targetSet.has(hex);
            return (
              <g key={hex} onClick={() => tap(hex)} className={isTarget ? "md-hex md-hex-target" : "md-hex"}>
                <polygon points={hexPoints(x, y, S - 1.5)} className={`md-t-${isRiver(terrain) ? "plains" : terrain}`} />
                <TerrainArt terrain={isRiver(terrain) ? "plains" : terrain} x={x} y={y} />
                {isRiver(terrain) && <Stream sc={sc} hex={hex} bridge={terrain === "bridge"} />}
                {value !== undefined && (
                  <polygon
                    points={hexPoints(x, y, S - 5)}
                    fill="none"
                    stroke={owner === undefined ? "#3a3526" : SIDES[owner].color}
                    strokeWidth={owner === undefined ? 2.5 : 5}
                    strokeDasharray={owner === undefined ? "6 4" : undefined}
                  />
                )}
                {cover > 0 && <CoverShield x={x} y={y} cover={cover} />}
                {value !== undefined && <Stars x={x} y={y} value={value} owner={owner} />}
                {isTarget && (
                  <polygon
                    points={hexPoints(x, y, S - 4)}
                    className={targetKind === "attack" ? "md-hl md-hl-attack" : "md-hl md-hl-move"}
                  />
                )}
                {hex === focusHex && <polygon points={hexPoints(x, y, S - 3)} className="md-hl md-hl-focus" />}
                {hex === inspectHex && <polygon points={hexPoints(x, y, S - 3)} className="md-hl md-hl-inspect" />}
                {hex === chosenHex && <polygon points={hexPoints(x, y, S - 3)} className="md-hl md-hl-chosen" />}
              </g>
            );
          })}

          {spawns.map(([hex, side]) => {
            const { x, y } = hexCenter(sc, hex);
            return (
              <g key={`spawn-${side}`} pointerEvents="none">
                <polygon points={hexPoints(x, y, S - 7)} fill="none" stroke={SIDES[side].color} strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
              </g>
            );
          })}

          {/* Markers on the tiles: banners, camps and path marks, each in a free spot. */}
          {[...layouts].map(([hex, l]) => {
            const { x, y } = hexCenter(sc, hex);
            const owner = state.flags[hex] as Side | undefined;
            const campSide = spawns.find(([h]) => h === hex)?.[1];
            const paths = ([0, 1] as Side[]).filter((side) => state.paths[side].includes(hex));
            return (
              <g key={`mk-${hex}`} pointerEvents="none">
                {l.flag && owner !== undefined && (
                  // The banner stays on the hex after the units leave: it shows who controls it.
                  <g transform={`translate(${(x + l.flag.x).toFixed(1)} ${(y + l.flag.y).toFixed(1)}) scale(${l.flag.s.toFixed(2)})`}>
                    <title>{`${SIDES[owner].name} banner: controls this objective`}</title>
                    <path d="M-5 11V-11" stroke="#2b1f12" strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M-4 -11h12l-3 4.5l3 4.5h-12z" fill={SIDES[owner].color} stroke="#2b1f12" strokeWidth="1.2" strokeLinejoin="round" />
                  </g>
                )}
                {l.camp && campSide !== undefined && (
                  <g transform={`translate(${(x + l.camp.x).toFixed(1)} ${(y + l.camp.y).toFixed(1)}) scale(${(0.8 * l.camp.s).toFixed(2)})`}>
                    <title>{`${SIDES[campSide].name} camp: reinforced units return here`}</title>
                    <circle r="9" fill={SIDES[campSide].color} stroke="#10130f" strokeWidth="1.5" />
                    {/* A tent: the camp where reinforced units return. */}
                    <path d="M-6 5L0 -5.5L6 5Z" fill="#fff" />
                    <path d="M-2 5L0 0.5L2 5Z" fill={SIDES[campSide].dark} />
                    <path d="M0 -5.5V-7.5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
                  </g>
                )}
                {paths.map((side, i) => (
                  <PathMark
                    key={side}
                    x={x + l.paths[i].x}
                    y={y + l.paths[i].y}
                    scale={l.paths[i].s}
                    side={side}
                    color={SIDES[side].color}
                    title={`${SIDES[side].name} path: opened by their scouts`}
                  />
                ))}
              </g>
            );
          })}

          {trail && (
            <g key={ev!.n} className="md-trail" pointerEvents="none">
              <line
                x1={trail.a.x}
                y1={trail.a.y}
                x2={trail.b.x}
                y2={trail.b.y}
                stroke={trail.attack ? "#c21f1f" : SIDES[trail.side].dark}
                strokeWidth="4"
                strokeDasharray={trail.attack ? "3 7" : undefined}
                strokeLinecap="round"
              />
              <circle cx={trail.b.x} cy={trail.b.y} r="6" fill={trail.attack ? "#c21f1f" : SIDES[trail.side].dark} />
            </g>
          )}

          {state.units
            .filter((u) => u.hex >= 0)
            .map((u) => {
              const c = hexCenter(sc, u.hex);
              const at = layouts.get(u.hex)!.units[byHex.get(u.hex)!.indexOf(u)];
              const slot = { scale: at.s };
              const x = c.x + at.x;
              const y = c.y + at.y;
              const n = strength(state, u.side, u.id);
              const side = SIDES[u.side];
              const squad = CARDS[u.id].squad;
              const pillW = n * 7 + 5;
              return (
                <g
                  key={`${u.side}-${u.id}`}
                  className="md-token"
                  style={{ transform: `translate(${x}px, ${y}px) scale(${slot.scale})` }}
                  pointerEvents="none"
                >
                  {u.takingCover && <circle r="25" fill="none" stroke="#111" strokeWidth="5" strokeDasharray="5 5" />}
                  {u.takingCover && <circle r="25" fill="none" stroke="#ffd84a" strokeWidth="3" strokeDasharray="5 5" />}
                  {/* Side colour fills the token: the emblem on the top half, company and armour below. */}
                  {u.side === 0 ? (
                    <circle r="20" fill={side.color} stroke="#10130f" strokeWidth="2.5" />
                  ) : (
                    <rect x="-19" y="-19" width="38" height="38" rx="3" fill={side.color} stroke="#10130f" strokeWidth="2.5" />
                  )}
                  <g transform="translate(-9.5 -17) scale(0.8)" color="#fff">
                    <GlyphShape type={u.id} side={u.side} noTag />
                  </g>
                  {squad && (
                    <g>
                      <circle cx="-6.5" cy="8.5" r="6.2" fill="#fff" stroke="#10130f" strokeWidth="0.8" />
                      <text x="-6.5" y="12" textAnchor="middle" className="md-tok-letter" fill={SQUAD_INK[squad]}>
                        {squad}
                      </text>
                    </g>
                  )}
                  <g transform={`translate(${squad ? 6.5 : 0} 8.5)`}>
                    <path d="M-5.6 -6.4H5.6V-0.5C5.6 3.6 2.6 6 0 7.2C-2.6 6 -5.6 3.6 -5.6 -0.5Z" fill="#fff" stroke="#10130f" strokeWidth="0.8" strokeLinejoin="round" />
                    <text x="0" y="3" textAnchor="middle" className="md-tok-armor">
                      {ARMOR[u.id]}
                    </text>
                  </g>
                  <rect x={-pillW / 2} y="19" width={pillW} height="9" rx="4.5" fill="#10130f" />
                  {Array.from({ length: n }, (_, i) => (
                    <circle key={i} cx={-((n - 1) * 7) / 2 + i * 7} cy="23.5" r="2.3" fill="#fff" />
                  ))}
                  {u.takingCover && (
                    <g>
                      <rect x="2" y="-29" width="36" height="12" rx="3" fill="#ffd84a" stroke="#111" />
                      <text x="20" y="-19.6" textAnchor="middle" className="md-pin">
                        COVER
                      </text>
                    </g>
                  )}
                  <title>{`${side.name} ${cardDef(u.id, u.side).name}`}</title>
                </g>
              );
            })}
        </g>
      </svg>
      <div className="md-zoom">
        <button onClick={() => zoomAt(W / 2, H / 2, 1.4)} aria-label="Zoom in">+</button>
        <button onClick={() => zoomAt(W / 2, H / 2, 1 / 1.4)} aria-label="Zoom out">−</button>
        <button onClick={() => setView({ x: 0, y: 0, k: 1 })} aria-label="Show whole map" disabled={view.k === 1}>
          ⤢
        </button>
      </div>
    </div>
  );
}
