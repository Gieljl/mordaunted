/** @jsxImportSource ./words */
import * as React from "react";
import { armorOf, isGiant, CampKey, HEX_EDGES, HexEdge, LETTER_COLORS, Scenario, Side, TERRAIN, Terrain, UnitId, UNIT_IDS, campKey, campSites, colOf, neighbors, ownCamps, letterOf, rowOf, setupOf, setupWith } from "./engine/data";
import { GameState, Unit, aimOf, strength } from "./engine/engine";
import { SIDES, actName, cardDef, say, theLook } from "./world";
import { AttackFx, OffMotion, RISES, UnitMotion, goesOff, reduceMotion, usePlayback } from "./AttackFx";
import { HitFx } from "./HitFx";
import { arrives, cardSpot, lostReach } from "./lostCard";
import { laidBefore } from "./untilLanded";
import { ReturnFx, ReturnMotion } from "./ReturnFx";
import { Arrival, Return, useReturns } from "./returnAnim";
import { Raise, useRaises } from "./bannerAnim";
import { BannerFx } from "./BannerFx";
import { ATTACK_END, Fight, Scene, gentle, targetSide } from "./attackAnim";
import { AimMark, CampMark, GiantSign, NoGiantsMark, GlyphShape, PathMark, VELLUM } from "./Glyph";
import { COVER_Y, HILL_SHIELDS, HexLayout, PENNANT_Y, WALL_RADIUS, layoutHex } from "./hexLayout";
import { setMapLook, useMapLook } from "./mapLook";
import { Compass, Sign } from "./Sign";
import { Crowd, crowdKey } from "./crowd";
import { BigHex } from "./BigHex";
import { type TileLook, TileLookContext, useTileLook } from "./tiles/look";
import { AboveTown, aboveArt } from "./tiles/above";
import { PrintTown, printArt } from "./tiles/print";

const S = 40;
const HEX_W = Math.sqrt(3) * S;
const PAD = 6;
/** Tiles stop just short of the hex: the dark sheet shows through as a seam, with no drawn outline. */
const TILE = S - 1.2;

/** Unit tokens: a parchment counter, 40 across, with a rim in the side's colour. */
const RIM = 3.2;
const TOKEN_R = 19.9 - RIM / 2;
const TOKEN_H = 18.9 - RIM / 2;
const INNER_R = TOKEN_R - RIM / 2 - 2.4;
const INNER_H = TOKEN_H - RIM / 2 - 2.4;
/** A square of half-size h with its corners cut by c. */
const chamfer = (h: number, c: number) => `M${-h + c} ${-h}H${h - c}L${h} ${-h + c}V${h - c}L${h - c} ${h}H${-h + c}L${-h} ${h - c}V${-h + c}Z`;
/** The armour shield on a token (the tile's cover shield at 60%). */
const ARMOUR_SHIELD = "M-3.6 -3Q-1.44 -3.18 0 -4.02Q1.44 -3.18 3.6 -3V-0.18C3.6 2.16 1.98 3.36 0 4.02C-1.98 3.36 -3.6 2.16 -3.6 -0.18Z";
/** One dot per card, in an arc (or row) just inside the bottom of the rim. */
function cardDots(side: Side, n: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const off = i - (n - 1) / 2;
    if (side === 1) return [off * Math.min(3.9, 20 / Math.max(1, n - 1)), INNER_H];
    const a = (off * 3.9) / INNER_R;
    return [INNER_R * Math.sin(a), INNER_R * Math.cos(a)];
  });
}

export const hexCenter = (sc: Scenario, hex: number) => {
  const r = rowOf(sc, hex);
  const at = { x: PAD + HEX_W * (colOf(sc, hex) + 0.5 + 0.5 * (r & 1)), y: PAD + S + 1.5 * S * r };
  if (!sc.turned) return at;
  const { W, H } = mapSize(sc);
  return { x: W - at.x, y: H - at.y };
};

const turnedMaps = new WeakMap<Scenario, Scenario>();
/**
 * The battlefield turned half round, for drawing only: the hexes keep their
 * numbers and change places, the roads and walls turn with them, and
 * everything drawn on a hex stays upright.
 */
export function turnedMap(sc: Scenario): Scenario {
  let out = turnedMaps.get(sc);
  if (!out) {
    const { W, H } = mapSize(sc);
    const across = (e: HexEdge) => HEX_EDGES[(HEX_EDGES.indexOf(e) + 3) % 6];
    out = {
      ...sc,
      turned: true,
      roads: sc.roads.map((road) => road.map(([x, y]) => [W - x, H - y] as [number, number])),
      walls: sc.walls.map((w) => ({ ...w, edges: w.edges.map(across), gate: w.gate && across(w.gate) })),
    };
    turnedMaps.set(sc, out);
  }
  return out;
}

export const hexPoints = (cx: number, cy: number, size: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (30 + 60 * i);
    return `${(cx + size * Math.cos(a)).toFixed(1)},${(cy + size * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

/** Deterministic jitter so each hex's art differs a little but never flickers. */
const jitter = (x: number, y: number, k: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * A stone wall along some edges of a hex, just inside the tile: blocks in
 * the stone, a round tower at each corner and the ends, and a gate between
 * two square towers.
 */
/** Just inside the tile (TILE - 4.6): the layout keeps markers clear of it. */
const WALL_R = WALL_RADIUS;
function HexWall({ x, y, edges, gate }: { x: number; y: number; edges: HexEdge[]; gate?: HexEdge }) {
  // Vertex k lies at 30 + 60k degrees (k = 0 lower right, clockwise); edge k runs from vertex k - 1 to vertex k.
  const vertex = (k: number): Pt => {
    const a = ((30 + 60 * (((k % 6) + 6) % 6)) * Math.PI) / 180;
    return { x: x + WALL_R * Math.cos(a), y: y + WALL_R * Math.sin(a) };
  };
  const lerp = (p: Pt, q: Pt, t: number): Pt => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  // Runs of neighbouring edges, each as a line of points, split at the gate.
  const idx = edges.map((e) => HEX_EDGES.indexOf(e)).sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const k of idx) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === k - 1) last.push(k);
    else runs.push([k]);
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][runs[runs.length - 1].length - 1] === 5) runs[0] = [...runs.pop()!, ...runs[0]];
  const lines: Pt[][] = [];
  const corners: Pt[] = [];
  const gates: { a: Pt; b: Pt }[] = [];
  const GAP = 0.17;
  for (const run of runs) {
    let line: Pt[] = [vertex(run[0] - 1)];
    run.forEach((k, i) => {
      const p = vertex(k - 1);
      const q = vertex(k);
      if (HEX_EDGES[k] === gate) {
        const a = lerp(p, q, 0.5 - GAP);
        const b = lerp(p, q, 0.5 + GAP);
        line.push(a);
        lines.push(line);
        gates.push({ a, b });
        line = [b];
      }
      line.push(q);
      if (i < run.length - 1) corners.push(q);
    });
    lines.push(line);
    corners.push(vertex(run[0] - 1), vertex(run[run.length - 1]));
  }
  const d = lines.map((l) => `M${l.map(fmt).join("L")}`).join("");
  const angle = (a: Pt, b: Pt) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return (
    <g pointerEvents="none">
      <path d={d} fill="none" stroke="#3f3a30" strokeWidth="6.6" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#b6ad95" strokeWidth="4.8" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#857c68" strokeWidth="4.8" strokeDasharray="0.7 3.3" />
      {corners.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r="4.4" fill="#a9a08a" stroke="#3f3a30" strokeWidth="0.9" />
          <circle cx={c.x} cy={c.y} r="2.3" fill="#857c68" />
        </g>
      ))}
      {gates.map(({ a, b }, i) => (
        <g key={i}>
          {[a, b].map((p, j) => (
            <rect key={j} x={p.x - 3.4} y={p.y - 3.4} width="6.8" height="6.8" rx="0.8" fill="#a9a08a" stroke="#3f3a30" strokeWidth="0.9" transform={`rotate(${angle(a, b).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`} />
          ))}
        </g>
      ))}
    </g>
  );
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
  const inL: Pt[] = [];
  const inR: Pt[] = [];
  const mid: { p: Pt; n: Pt; t: Pt; w: number; hl: number; hr: number }[] = [];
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
    inL.push({ x: q.x + n.x * hl * 0.42, y: q.y + n.y * hl * 0.42 });
    inR.push({ x: q.x - n.x * hr * 0.42, y: q.y - n.y * hr * 0.42 });
    mid.push({ p: q, n, t: d, w: hl + hr, hl, hr });
  }
  const bank = `M${left.map(fmt).join("L")}L${right.reverse().map(fmt).join("L")}Z`;
  const inner = `M${inL.map(fmt).join("L")}L${inR.reverse().map(fmt).join("L")}Z`;
  // Bushes on the banks, now on one side, now on the other.
  const bushes = [0.3, 0.68].map((g, i) => {
    const m = mid[Math.round(g * N)];
    const sgn = (i + Math.round(j(8))) % 2 ? 1 : -1;
    const h = (sgn > 0 ? m.hl : m.hr) + 4;
    return { x: m.p.x + m.n.x * h * sgn, y: m.p.y + m.n.y * h * sgn, a: (Math.atan2(m.t.y, m.t.x) * 180) / Math.PI, k: j(9 + i) };
  });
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
  return { bank, inner, ripples, bushes };
}

/** A clump of three or four bushes on a stream bank, lying along the stream (at angle a degrees). */
function Bush({ x, y, a, k }: { x: number; y: number; a: number; k: number }) {
  const blobs = [
    [-3.6, 0.4, 2.6],
    [0, -0.6, 3.1],
    [3.4, 0.6, 2.4],
    [1.2, 1.8, 2],
  ].slice(0, k > 0.5 ? 4 : 3);
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)}) scale(1.25)`}>
      {blobs.map(([bx, by, r], i) => (
        <circle key={i} cx={bx + 0.6} cy={by + 0.9} r={r} fill="#4f5a33" opacity="0.35" />
      ))}
      {blobs.map(([bx, by, r], i) => (
        <circle key={i} cx={bx} cy={by} r={r} fill={i % 2 ? "#8a9558" : "#7b874d"} />
      ))}
      {blobs.map(([bx, by, r], i) => (
        <circle key={i} cx={bx - r * 0.3} cy={by - r * 0.35} r={r * 0.4} fill="#a3ad6e" opacity="0.8" />
      ))}
    </g>
  );
}

/** An old bridge: a grey stone slab across the stream, one edge catching the light. */
function StoneBridge() {
  return (
    <g>
      <rect x="-7.5" y="-15" width="16" height="31" rx="2" fill="#3a3a2a" opacity="0.18" />
      <rect x="-7" y="-15.5" width="14" height="31" rx="1.2" fill="#a9a497" stroke="#6f6a5d" strokeWidth="0.6" />
      <path d="M-5.2 -15.2V15.2" stroke="#d9d4c5" strokeWidth="1.4" />
      <path d="M5.2 -15.2V15.2" stroke="#8a8578" strokeWidth="1.4" />
      <path d="M-3.8 -6.5h7.6M-3.8 4h7.6" stroke="#8f8a7d" strokeWidth="0.5" opacity="0.7" />
    </g>
  );
}

/**
 * A small winding stream across a field hex, painted in soft colours so it
 * stays in the background: an earthy bank, water that is lighter in the
 * middle, bushes along the banks, and an old stone bridge on bridge hexes.
 * Decoration only. It runs through the middle of the tile and is cut off at
 * the tile's edge, where it meets the stream on the next tile.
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
        <polygon points={hexPoints(c.x, c.y, TILE)} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {stretches.map((st, i) => (
          <g key={i}>
            <path d={st.bank} fill="#8c7a4c" fillOpacity="0.4" stroke="#8c7a4c" strokeOpacity="0.4" strokeWidth="4.5" strokeLinejoin="round" />
            <path d={st.bank} fill="#72a09d" stroke="#5f8a86" strokeWidth="0.6" strokeLinejoin="round" />
            <path d={st.inner} fill="#93bfb6" />
            <path d={st.ripples} fill="none" stroke="#e6f0ea" strokeWidth="0.7" strokeLinecap="round" opacity="0.5" />
            {!bridge && st.bushes.map((b, k) => <Bush key={k} {...b} />)}
          </g>
        ))}
      </g>
      {bridge && (
        // Laid a little askew across the stream.
        <g transform={`translate(${c.x} ${c.y}) rotate(${(angle + 18).toFixed(1)})`}>
          <StoneBridge />
        </g>
      )}
    </g>
  );
}

/**
 * Objective value on a pennant hanging at the top of the tile: neutral
 * vellum while nobody holds it, the holder's colour once they raise their
 * banner there.
 */
export function Pennant({ x, y, value, owner, cloth = "M-6 -7.5H6V7.5L0 3.6L-6 7.5Z" }: { x: number; y: number; value: number; owner: Side | undefined; cloth?: string }) {
  const held = owner !== undefined;
  return (
    <g transform={`translate(${x} ${y + PENNANT_Y})`} pointerEvents="none">
      <path d={cloth} fill="#1d150c" opacity="0.25" transform="translate(0.8 1)" />
      <path
        d={cloth}
        fill={held ? SIDES[owner].color : "#eee2bf"}
        stroke={held ? SIDES[owner].dark : "#5b4a31"}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <text y="1.7" textAnchor="middle" className="md-obj" fill={held ? "#fff" : "#2b1f12"}>
        {value}
      </text>
    </g>
  );
}

const SHIELD = "M-6 -5Q-2.4 -5.3 0 -6.7Q2.4 -5.3 6 -5V-0.3C6 3.6 3.3 5.6 0 6.7C-3.3 5.6 -6 3.6 -6 -0.3Z";

/** Ink of the cover shields: their outline and their number. */
const SHIELD_INK = "#2b1f12";

/**
 * One cover shield, centred on x, y at scale s: shaded and see-through, as
 * printed on the tile, or white (a hill's cover against an attacker on a
 * hill). A shaded shield lying over another one first fills itself with the
 * tile's `ground`, so that neither the shield behind it nor the drawing of the tile shows through.
 */
function Shield({ x, y, s = 1, value, white, ground }: { x: number; y: number; s?: number; value: number; white?: boolean; ground?: Terrain }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {ground && <path d={SHIELD} className={`md-t-${ground} md-shield-ground`} />}
      <path
        d={SHIELD}
        fill={white ? "#f1e6c6" : SHIELD_INK}
        fillOpacity={white ? 1 : 0.14}
        stroke={SHIELD_INK}
        strokeOpacity="0.62"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <text y="2.5" textAnchor="middle" className="md-cover">
        {value}
      </text>
    </g>
  );
}

/**
 * Cover bonus printed on the tile: a shield with the bonus. A hill has a
 * second, white shield tucked behind it: its cover against an attacker on a
 * hill.
 */
function CoverShield({ x, y, cover, hill, ground }: { x: number; y: number; cover: number; hill?: number; ground: Terrain }) {
  if (hill === undefined) {
    return (
      <g pointerEvents="none">
        <Shield x={x} y={y + COVER_Y} value={cover} ground={ground} />
      </g>
    );
  }
  const { x: dx, y: dy, s } = HILL_SHIELDS;
  return (
    <g pointerEvents="none">
      <title>{`Cover +${cover}, or +${hill} against an attacker on a hill`}</title>
      <Shield x={x + dx} y={y + dy} s={s} value={hill} white />
      <Shield x={x - dx} y={y + dy} s={s} value={cover} ground={ground} />
    </g>
  );
}

/** The ground of a hex tile, centred on x, y. */
const Ground = ({ terrain, x, y }: { terrain: Terrain; x: number; y: number }) => (
  <polygon points={hexPoints(x, y, TILE)} className={`md-t-${isRiver(terrain) ? "plains" : terrain}`} />
);

/** The cover shields printed on a tile of this terrain, if any. */
export function TileShield({ terrain, x, y }: { terrain: Terrain; x: number; y: number }) {
  const t = TERRAIN[terrain];
  return t.cover > 0 || t.hill !== undefined ? <CoverShield x={x} y={y} cover={t.cover} hill={t.hill} ground={terrain} /> : null;
}

/** The drawing on a tile in the hand they are drawn in (tiles/): what lies flat on it and what stands on that. `free` says where no road runs. */
function tileArt(look: TileLook, terrain: Terrain, x: number, y: number, free?: (x: number, y: number) => boolean) {
  return (look === "print" ? printArt : aboveArt)(isRiver(terrain) ? "plains" : terrain, x, y, free);
}

/**
 * One hex tile of the map on its own, centred on x, y: the ground, its art and
 * its cover shield. The rulebook and the coach draw their pictures with it; its
 * inked edge sets it off from the page, which is about as light.
 */
export function HexTile({ terrain, x, y, scale = 1 }: { terrain: Terrain; x: number; y: number; scale?: number }) {
  // Where a tile lies says where its grass, trees and houses stand; at 0, 0 every tile would be the same one.
  const [ax, ay] = [x + 137, y + 53];
  const look = useTileLook();
  const clip = React.useId().replace(/:/g, "");
  const art = tileArt(look, terrain, ax, ay);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} data-tiles={look}>
      <clipPath id={clip}>
        <polygon points={hexPoints(0, 0, TILE)} />
      </clipPath>
      <Ground terrain={terrain} x={0} y={0} />
      <g clipPath={`url(#${clip})`}>
        <g transform={`translate(${-ax} ${-ay})`}>
          {art.land}
          {art.out}
          {terrain === "town" && <TownArt centres={[{ x: ax, y: ay }]} />}
        </g>
      </g>
      <polygon points={hexPoints(0, 0, TILE)} className="md-tile-edge" />
      <TileShield terrain={terrain} x={0} y={0} />
    </g>
  );
}

/** One tile in the hand named, as a small picture beside its name: what a choice of that hand looks like. */
export function TileSample({ look, terrain, size = 32 }: { look: TileLook; terrain: Terrain; size?: number }) {
  return (
    <svg viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`} width={size} height={size} aria-hidden="true" className="md-tile-sample">
      <TileLookContext.Provider value={look}>
        <HexTile terrain={terrain} x={0} y={0} />
      </TileLookContext.Provider>
    </svg>
  );
}

/** Points along the roads of a battlefield, a few units apart: where nothing may stand. */
function roadPoints(sc: Scenario): Pt[] {
  const out: Pt[] = [];
  for (const road of sc.roads) {
    const pts = road.map(([x, y]) => ({ x, y }));
    for (let i = 0; i < pts.length - 1; i++) {
      const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      const seg = [p1, { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }, p2];
      const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 3));
      for (let k = 0; k <= n; k++) out.push(cubic(seg, k / n));
    }
  }
  return out;
}

/** A road through points: a smooth curve (Catmull-Rom). */
function roadPath(points: Pt[]): string {
  if (points.length < 2) return "";
  let d = `M${fmt(points[0])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`;
  }
  return d;
}

/** A town over one or more neighbouring hexes, behind its wooden palisade, in the hand the tiles are drawn in. */
function TownArt({ centres }: { centres: Pt[] }) {
  return useTileLook() === "print" ? <PrintTown centres={centres} /> : <AboveTown centres={centres} />;
}

/** Groups of neighbouring town hexes: each group is one town inside one palisade. */
function townGroups(sc: Scenario): number[][] {
  const seen = new Set<number>();
  const groups: number[][] = [];
  sc.terrain.forEach((t, hex) => {
    if (t !== "town" || seen.has(hex)) return;
    const group: number[] = [];
    const todo = [hex];
    seen.add(hex);
    while (todo.length) {
      const h = todo.pop()!;
      group.push(h);
      for (const n of neighbors(sc, h)) {
        if (sc.terrain[n] === "town" && !seen.has(n)) {
          seen.add(n);
          todo.push(n);
        }
      }
    }
    groups.push(group);
  });
  return groups;
}

/**
 * A unit token, centred on 0,0: a parchment counter with a rim in its side's
 * colour (round for the Alliance, a tile with cut corners for the Shadow),
 * the emblem, company letter and armour, and one dot per card.
 */
/** A greyed-out counter: a unit taking cover, or routed (the Stalingrad rule), until it regroups or rallies. */
const GREY_FACE = "#dcd7cd";
const GREY_INK = "#948e84";
const GREY_LETTER = "#b5afa5";
const GREY_RIM = "#a39d92";
/** Darker than the rim, so a greyed-out unit's cards can still be counted. */
const GREY_DOT = "#77726a";
const ROUTED_BAND = "#4a4038";

/** The band across a routed unit's token, inside its rim. `clip` is the id of the token's own shape. */
function RoutedBand({ clip }: { clip: string }) {
  return (
    <g clipPath={`url(#${clip})`}>
      <g transform="rotate(28)">
        <rect x="-30" y="-4.4" width="60" height="8.8" fill={ROUTED_BAND} stroke="#241a10" strokeWidth="0.6" />
        <text y="2.3" textAnchor="middle" className="md-tok-band">
          ROUTED
        </text>
      </g>
    </g>
  );
}

export interface TokenProps {
  side: Side;
  id: UnitId;
  cards: number;
  takingCover?: boolean;
  routed?: boolean;
  /** A giant that the attack being aimed cannot hurt: faded, its sign barred. */
  immune?: boolean;
  /** Picked: a light edge round the whole of it. */
  chosen?: boolean;
}

/** The sides of a raised counter, lit from the left: light, plain and dark of its side's colour. */
const WOOD = [
  ["#5a8bd0", "#3d6fb6", "#1d3a66"],
  ["#c9503f", "#b0382c", "#5c1711"],
];
const GREY_WOOD = ["#bdb7ab", "#a39d92", "#77726a"];
/** How much of a raised counter's side shows, and how far its top face is foreshortened: together it takes the room of a flat one. */
const RAISE = 4;
const SLANT = 0.85;

/** The outline of a round counter as it is seen: the far edge of its face, the near edge of its foot. */
const round = (r: number, slant: number, top: number, bottom: number) => `M${-r} ${top}A${r} ${r * slant} 0 0 1 ${r} ${top}V${bottom}A${r} ${r * slant} 0 0 1 ${-r} ${bottom}Z`;
/** Round the counter that is chosen: the light edge of cardboard that the large hex has, in the counter's own shape. */
const ChosenEdge = ({ d }: { d: string }) => (
  <>
    <path className="md-tok-chosen-edge" d={d} />
    <path className="md-tok-chosen" d={d} />
    <path className="md-tok-chosen-line" d={d} />
  </>
);

/**
 * A unit counter: cut from wood, about as thick as a poker chip, or flat where the player chose so.
 * Taking cover greys the whole of it out, rim and dots too; routed also puts a ROUTED band across it.
 */
export function TokenArt(props: TokenProps) {
  const { side, id, takingCover, routed, chosen } = props;
  const { raised } = useMapLook();
  const wood = `md-wood-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const title = <title>{`${SIDES[side].name} ${cardDef(id, side).name}${routed ? " (routed)" : ""}${takingCover ? " (taking cover)" : ""}`}</title>;
  // A plain shape below the counter is its shadow: much cheaper to draw than a filter.
  if (!raised)
    return (
      <>
        {side === 0 ? (
          <circle cy="1.8" r={TOKEN_R + RIM / 2 + 0.5} fill="#241a10" fillOpacity="0.3" />
        ) : (
          <path d={chamfer(TOKEN_H + RIM / 2 + 0.5, 5.4)} transform="translate(0 1.8)" fill="#241a10" fillOpacity="0.3" />
        )}
        {chosen && <ChosenEdge d={side === 0 ? round(TOKEN_R + RIM / 2, 1, 0, 0) : chamfer(TOKEN_H + RIM / 2, 5)} />}
        <TokenFace {...props} />
        {title}
      </>
    );
  const [top, bottom] = [-RAISE / 2, RAISE / 2];
  const [w, cut, low] = [TOKEN_H + RIM / 2, (TOKEN_H + RIM / 2 - 5) * SLANT, (TOKEN_H + RIM / 2) * SLANT];
  const r = TOKEN_R + RIM / 2;
  return (
    <>
      <defs>
        <linearGradient id={wood}>
          {(takingCover || routed ? GREY_WOOD : WOOD[side]).map((c, i) => (
            <stop key={c} offset={[0, 0.35, 1][i]} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      {/* The shadow: the counter's own shape, a little to the right and below. */}
      {side === 0 ? (
        <ellipse cx="3" cy="6" rx="20.5" ry="15.5" fill="#1a1008" fillOpacity="0.32" />
      ) : (
        <path d={chamfer(w, 5)} transform={`translate(2.6 ${bottom + 2.6}) scale(1 ${SLANT})`} fill="#1a1008" fillOpacity="0.32" />
      )}
      {chosen && (
        <ChosenEdge d={side === 0 ? round(r, SLANT, top, bottom) : `M${-w} ${top - cut}L${-w + 5} ${top - low}H${w - 5}L${w} ${top - cut}V${bottom + cut}L${w - 5} ${bottom + low}H${-w + 5}L${-w} ${bottom + cut}Z`} />
      )}
      <path
        d={side === 0 ? `M${-r} ${top}V${bottom}A${r} ${r * SLANT} 0 0 0 ${r} ${bottom}V${top}Z` : `M${-w} ${top}V${bottom + cut}L${-w + 5} ${bottom + low}H${w - 5}L${w} ${bottom + cut}V${top}Z`}
        fill={`url(#${wood})`}
      />
      <g transform={`translate(0 ${top}) scale(1 ${SLANT})`}>
        <TokenFace {...props} />
      </g>
      {title}
    </>
  );
}

/** The layers a counter is drawn in when it is turned over, from its back to its face: together its thickness. */
const LAYERS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
/** A counter turned over in the air: `lean` 0 flat, 90 on its edge, 180 upside down. The edge away from `way` (-1 or 1) comes up first. */
export function TokenTurned({ lean, way, ...props }: TokenProps & { lean: number; way: number }) {
  const { raised } = useMapLook();
  const { side, takingCover, routed } = props;
  const [, plain, dark] = takingCover || routed ? GREY_WOOD : WOOD[side];
  const [cos, sin] = [Math.cos((lean * Math.PI) / 180), Math.sin((lean * Math.PI) / 180)];
  const [thick, slant] = raised ? [RAISE / RISES, SLANT] : [1.6, 1];
  /** Lying `c` above the middle of the counter. */
  const layer = (c: number) => `matrix(${cos.toFixed(4)} ${(RISES * way * sin).toFixed(4)} 0 ${slant} ${(way * c * sin).toFixed(2)} ${(-RISES * c * cos).toFixed(2)})`;
  const shape = (fill: string, stroke?: string) =>
    side === 0 ? <circle r={TOKEN_R + RIM / 2} fill={fill} stroke={stroke} strokeWidth="0.8" /> : <path d={chamfer(TOKEN_H + RIM / 2, 5)} fill={fill} stroke={stroke} strokeWidth="0.8" />;
  // What is farthest from the eye first: with the face up its back, and the other way round.
  const front = cos > 0;
  return (
    <>
      {(front ? LAYERS : [...LAYERS].reverse()).map((k) => (
        <g key={k} transform={layer((k - 0.5) * thick)}>
          {shape(k === 0 ? plain : dark, k === 0 ? dark : undefined)}
        </g>
      ))}
      {front && (
        <g transform={layer(thick / 2)}>
          <TokenFace {...props} />
        </g>
      )}
    </>
  );
}

/** The printed face of a counter: rim, emblem, letter, armour and one dot per card. */
export function TokenFace({ side, id, cards, takingCover, routed, immune }: TokenProps) {
  const grey = routed || takingCover;
  const look = grey ? { ...SIDES[side], color: GREY_RIM, ink: GREY_INK } : SIDES[side];
  const face = grey ? GREY_FACE : VELLUM;
  const letter = letterOf(id);
  // Below the emblem: the letter, the giants' sign and the armour, as many of them as it has.
  const giant = isGiant(id);
  const [atLetter, atSign, atArmour] = letter && giant ? [-9, 0, 9] : [-5, -5, letter || giant ? 5 : 0];
  const clip = `md-tok-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      {routed && (
        <defs>
          {/* The face inside the rim: the rim stays whole around the band. */}
          <clipPath id={clip}>{side === 0 ? <circle r={TOKEN_R - RIM / 2} /> : <path d={chamfer(TOKEN_H - RIM / 2, 5 - (RIM / 2) * (2 - Math.SQRT2))} />}</clipPath>
        </defs>
      )}
      {side === 0 ? (
        <circle r={TOKEN_R} fill={face} stroke={look.color} strokeWidth={RIM} />
      ) : (
        <path d={chamfer(TOKEN_H, 5)} fill={face} stroke={look.color} strokeWidth={RIM} strokeLinejoin="round" />
      )}
      {/* The emblem on the top half; letter and armour below. */}
      <g transform="translate(-6.75 -11.35) scale(0.5625)" color={look.ink}>
        <GlyphShape type={id} side={side} noTag />
      </g>
      {letter && (
        <g opacity={grey ? 0.55 : undefined}>
          <circle cx={atLetter} cy="7" r="3.9" fill={grey ? GREY_LETTER : LETTER_COLORS[letter]} />
          <text x={atLetter} y="9.03" textAnchor="middle" className="md-tok-letter">
            {letter}
          </text>
        </g>
      )}
      {giant && (
        <g transform={`translate(${atSign} 7)`}>
          <GiantSign />
        </g>
      )}
      <g transform={`translate(${atArmour} 7)`} color={look.ink}>
        <path d={ARMOUR_SHIELD} fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
        <text y="1.74" textAnchor="middle" className="md-tok-armor" fill="currentColor">
          {armorOf(id, side)}
        </text>
      </g>
      {/* One dot per card, just inside the bottom of the rim. */}
      {cardDots(side, cards).map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.35" fill={grey ? GREY_DOT : look.color} />
      ))}
      {routed && <RoutedBand clip={clip} />}
      {immune && (
        <g>
          {side === 0 ? <circle r={TOKEN_R} fill={VELLUM} fillOpacity="0.6" /> : <path d={chamfer(TOKEN_H, 5)} fill={VELLUM} fillOpacity="0.6" />}
          <g transform="scale(2.1)">
            <GiantSign />
            <path d="M-3.4 3.4L3.4 -3.4" stroke="#fff" strokeWidth="2.2" />
            <path d="M-3.4 3.4L3.4 -3.4" stroke="#b0382c" strokeWidth="1.2" />
          </g>
        </g>
      )}
    </>
  );
}

export interface MapProps {
  state: GameState;
  scenario: Scenario;
  /** Hexes the player may tap for the pending action. */
  targets: number[];
  targetKind: "move" | "attack" | null;
  /** Hexes of your units to choose from (Lead): a dashed brown ring. */
  picks?: number[];
  chosenHex: number | null;
  /**
   * The way the pending move goes, from the unit's hex through every hex it
   * enters (the scouts' Dash of 2: the hex on the way, then the one it ends on).
   */
  route?: number[];
  /** The giants the attack being aimed cannot hurt: those of one side, or of both. */
  immune?: Side | "both";
  /** Hex of the unit whose card is selected. */
  focusHex: number | null;
  /** Bring the focus hex into view when it changes and lies out of sight or under a panel (on the player's own turn). */
  followFocus?: boolean;
  inspectHex: number | null;
  /** A tap on the map: on this hex, or beside the board (null). */
  onHexTap: (hex: number | null) => void;
  /** The units of one hex, shown large enough to read and to tap. */
  crowd?: Crowd | null;
  /** The tutorial: whenever this changes, the map shows the whole battlefield again. */
  wholeAt?: number;
  /** A picture of the battlefield (the picker, the rulebook): no buttons on it. */
  still?: boolean;
  /** Offer the 3D table: a button on the map switches to it and back. */
  table?: boolean;
  /**
   * In Analyse: the position before this one (null for the first). Every attack
   * that comes on screen then plays out, and its line stays until the next step.
   */
  previous?: GameState | null;
  /** Whose hand and piles lie on the screen: a card that a hit takes comes from there. Left out in Analyse, where they are not those of that moment. */
  viewer?: Side;
  /** The battle is over: the line of its last order stays on the map. */
  lineStays?: boolean;
  /** On a computer: made room for a card or an attack, the map goes back to where it lay when that is over. */
  settles?: boolean;
  /** Draw the battlefield turned half round, the south at the top. */
  turned?: boolean;
  /** Offers a compass on the map that turns it round. */
  onTurn?: () => void;
  /** The reserves of both sides, which lie on the table beside the board. Only the flat map has them. */
  supplies?: Supplies | null;
}

/** What both forms of the map draw: the props, with the position to show and the attack being played out on it. */
export interface MapScene extends MapProps {
  /** The attack being played out; null when there is none, or the player has the animations off. */
  scene: Scene | null;
  /** Units on their way back to the board. */
  arrivals: Arrival[];
  /** Banners being raised. */
  raises: Raise[];
  /** The latest attack, also with the animations off: its hexes come into view. */
  clash: Clash | null;
  /** The last move or attack, drawn as a line; null for none. */
  trail: Line | null;
  /** Where each side's target marker lies (-1: not on the map). */
  aims: [number, number];
  byHex: Map<number, Unit[]>;
  layouts: Map<number, HexLayout>;
  /** The button that switches between the flat map and the 3D table. */
  toggle: React.ReactNode;
}

/**
 * On a computer (`settles`) the map goes back to where it lay before it made room, by `back`: once no unit, hex or
 * target is chosen any more, and an attack has played out.
 */
export function useSettle({ settles, focusHex, picks, targets, clash }: MapScene, back: () => void) {
  const idle = !!settles && (focusHex === null || focusHex < 0) && !picks?.length && !targets.length;
  React.useEffect(() => {
    if (!idle) return;
    // Not at once: the order just given may bring an attack.
    const t = window.setTimeout(back, Math.max(100, clash ? clash.start + ATTACK_END * 1000 - performance.now() : 0));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle, clash?.id]);
}

/** What the line on the map shows: the events it is looked up in, and for an attack how it goes away. */
export interface Line {
  events: GameState["events"];
  /** With the end of the attack that plays out, later (an attack that was not played out), or not at all. */
  ends: "attack" | "later" | null;
}
/** The line of an attack that was not played out goes with the message about it (.md-banner): after this long (ms). */
const LINE_MS = 7600;

/**
 * The line for the last move or attack. That of an attack is there from its
 * start until it has played out, the same for every attack, whatever follows.
 * A move, and in Analyse an attack too, keeps its line until the next action.
 */
function useLine(shown: GameState, fight: Fight | null, last: Fight | null, keep: boolean): Line | null {
  const [gone, setGone] = React.useState(0);
  const attack = shown.events.find((e) => e.kind === "move" || e.kind === "attack");
  const n = !fight && !keep && attack?.kind === "attack" ? attack.n : 0;
  const played = !!n && !reduceMotion() && last?.count === shown.eventCount;
  React.useEffect(() => {
    if (!n || played) return;
    const t = window.setTimeout(() => setGone(n), LINE_MS);
    return () => window.clearTimeout(t);
  }, [n, played]);
  return React.useMemo(() => {
    if (fight) return { events: fight.events, ends: keep ? null : "attack" };
    if (played || (n && gone === n)) return null;
    return { events: shown.events, ends: n ? "later" : null };
  }, [fight, keep, played, n, gone, shown.events]);
}

/** An attack that plays out: its number, when it began (performance.now), and the hexes of the attacker and the target. */
export interface Clash {
  id: number;
  start: number;
  from: number;
  to: number;
  /** The room the lost card needs on both sides of the target. */
  reach: number;
}
/** The map slides this long (ms) to bring an attack into view: calmly, and before the dice lie still. */
export const CLASH_MS = 650;
/** Where message and panel leave too little room, the flat map becomes this small at most to show the whole attack. */
const LEAST = 0.55;
/** The lost card flies this far above the middle of its hex (map units): it must stay in sight too. */
export const CARD_ROOM = 84;

/** The size of the drawing of a battlefield. */
export const mapSize = (sc: Scenario) => ({ W: HEX_W * (sc.cols + 0.5) + PAD * 2, H: 1.5 * S * (sc.rows - 1) + 2 * S + PAD * 2 });
/** The hex at a point of the drawing, or null beside the board. */
export function hexAt(sc: Scenario, x: number, y: number): number | null {
  let best: { hex: number; d: number } | null = null;
  sc.terrain.forEach((terrain, hex) => {
    if (!terrain) return;
    const c = hexCenter(sc, hex);
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < S && (!best || d < best.d)) best = { hex, d };
  });
  return (best as { hex: number } | null)?.hex ?? null;
}

/**
 * How far down the map's box is not covered by a panel slid up over it (CSS px from its top),
 * measured without the panel's slide. On a phone on its side the hand and its card are beside the map: they cover nothing.
 */
export function openHeight(el: HTMLElement): number {
  const r = el.getBoundingClientRect();
  let bottom = r.height;
  const host = el.closest(".md-main") ?? el.parentElement;
  for (const s of host?.querySelectorAll<HTMLElement>('.md-slide-bottom[aria-hidden="false"]') ?? []) {
    const p = (s.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    if (!p) continue;
    const top = p.bottom - s.offsetHeight - r.top;
    if (top > 0 && top < bottom) bottom = top;
  }
  // The chosen card, risen out of the hand under the map (or beside it).
  const risen = el.closest(".md-game")?.querySelector<HTMLElement>('.md-risen[aria-hidden="false"]');
  const desk = (risen?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
  const from = desk && risen ? desk.left + risen.offsetLeft : 0;
  if (risen && desk && from < r.right && from + risen.offsetWidth > r.left) {
    const top = desk.top + risen.offsetTop - r.top;
    if (top > 0 && top < bottom) bottom = top;
  }
  // The tutorial's guide at the foot of the screen, while the enemy gives its orders.
  const foot = document.querySelector<HTMLElement>(".md-tutor-foot");
  if (foot) {
    const top = window.innerHeight - foot.offsetHeight - r.top;
    if (top > 0 && top < bottom) bottom = top;
  }
  return bottom;
}

/** How far down the head of the map's box is taken (CSS px from its top): by the card piles on a phone held upright, by the dice of an attack on a computer. */
export function coveredTop(el: HTMLElement): number {
  // On a computer the message is in the bar, and only its dice lie on the map.
  const dice = el.closest(".md-root")?.querySelector(".md-messages .md-throw");
  if (dice) return Math.max(0, dice.getBoundingClientRect().bottom - el.getBoundingClientRect().top);
  // On a phone the piles lie there, as wide as the map (--head in piles.css).
  return Math.max(0, Number.parseFloat(getComputedStyle(el).getPropertyValue("--head")) || 0);
}

/**
 * How far down the map's box is free of the message of what just happened, which lies at its foot on a phone with its dice
 * (CSS px from its top): the whole box without one, or once it has faded.
 */
export function messageTop(el: HTMLElement): number {
  const { top, height } = el.getBoundingClientRect();
  const foot = el.closest(".md-main")?.querySelector<HTMLElement>(":scope > .md-at-foot");
  const banner = foot?.querySelector<HTMLElement>(".md-banner");
  // (It stays where it was once it has faded: md-fade in toasts.css.)
  const faded = banner?.getAnimations?.().some((a) => (a as CSSAnimation).animationName === "md-fade" && a.playState === "finished");
  if (!foot || !banner || faded) return height;
  // Its place in the layout, without the rise it comes in with.
  const frame = (foot.offsetParent ?? foot).getBoundingClientRect();
  return Math.min(height, Math.max(0, frame.top + foot.offsetTop + banner.offsetTop - top));
}

/** The card piles at the head of the map: the enemy's are always there. */
const pilesOver = (el: HTMLElement) => el.closest(".md-main")?.querySelector(":scope > .md-foe");
/** The part of a hex, from its middle, where its units and markers lie. */
const HEX_FACE = 0.75 * S;
/** What stays free beside the edge that a map has moved to (CSS px). */
const EDGE_ROOM = 4;
/**
 * How far above the middle of its box the whole map lies (CSS px), below it where that is less than 0. The card piles at
 * its head and the buttons at its foot lie on it: it moves into the room left free on either side as far as that hides less of its hexes.
 */
function clearOfCorners(el: HTMLElement, sc: Scenario): number {
  const box = el.getBoundingClientRect();
  const over = [...(el.closest(".md-main")?.querySelectorAll(".md-map-piles i, .md-map-piles b, .md-foe-pile > i, .md-foe-pile > b, .md-tools button, .md-zoom button") ?? [])].map((e) => e.getBoundingClientRect());
  const { W, H } = mapSize(sc);
  const fit = Math.min(box.width / W, box.height / H);
  const [left, top] = [box.left + (box.width - W * fit) / 2, box.top + (box.height - H * fit) / 2];
  const hexes = sc.terrain.flatMap((terrain, hex) => (terrain ? [hexCenter(sc, hex)] : [])).map((c) => ({ x: left + c.x * fit, y: top + c.y * fit }));
  const r = HEX_FACE * fit;
  const shared = (from: number, to: number, at: number) => Math.max(0, Math.min(to, at + r) - Math.max(from, at - r));
  const hidden = (up: number) => hexes.reduce((all, c) => over.reduce((sum, o) => sum + shared(o.left, o.right, c.x) * shared(o.top, o.bottom, c.y - up), all), 0);
  const above = Math.min(...hexes.map((c) => c.y)) - S * fit - EDGE_ROOM - box.top;
  const below = box.bottom - Math.max(...hexes.map((c) => c.y)) - S * fit - EDGE_ROOM;
  let best = { up: 0, hides: hidden(0) };
  for (let by = 1; by <= Math.max(above, below) && best.hides; by++)
    for (const up of [by, -by]) {
      if (up > above || -up > below) continue;
      const hides = hidden(up);
      // (By more than the rounding of the sum: else it moves for nothing.)
      if (hides < best.hides - 0.5) best = { up, hides };
    }
  return best.up;
}

interface View {
  x: number;
  y: number;
  k: number;
}

/**
 * A reserve beside the board: the one left of it or the one right of it. The Alliance's lies left and the Shadow's right,
 * whichever side the player leads: as the score and the piles of both sides stand at the head of the map.
 */
export type Beside = "left" | "right";
const BESIDES: Beside[] = ["left", "right"];
/**
 * The reserves of both sides as they lie on the table beside the board, as in the board game: part of the table, so the
 * player drags and zooms the map to them as to any part of it. "Show the whole map" shows the board alone: they lie just
 * out of sight then.
 */
export interface Supplies {
  /** Changes when what they show does. */
  key: string;
  left: React.ReactNode;
  right: React.ReactNode;
  /** How many stacks the larger one has: both are laid out alike. */
  stacks: number;
  /** The one the map has been brought to, by a tap on the cards at that edge or a swipe from it: the map glides there, and back from it. */
  at: Beside | null;
  /** The map is to go to one (a swipe from that edge, a tap on it where it lies in sight), or has left it (null): the player moved the map. */
  go: (to: Beside | null) => void;
  /** What stands at the left and the right edge of the map of what lies past it: the cards of a reserve, or the way back to the board. */
  edges: { left: React.ReactNode; right: React.ReactNode } | null;
}

/** The whole map, so many pixels above the middle of its box (clearOfCorners). */
const wholeView = (raised: number): View => ({ x: 0, y: -raised, k: 1 });
const isWhole = (v: View, raised: number) => v.k <= 1.001 && Math.abs(v.x) < 1 && Math.abs(v.y + raised) < 1;

/** Along each axis the map keeps covering this part of its box, however far it is pulled aside. */
const KEEP = 0.4;
/** A swiped map glides on, slowing down by a factor e every this many ms, */
const GLIDE_MS = 325;
/** until it is slower than this (px per ms); never thrown faster than GLIDE_MAX. */
const GLIDE_MIN = 0.05;
const GLIDE_MAX = 4;

/** Quick at first, and then to rest. */
const settleDown = (p: number) => 1 - Math.pow(1 - p, 3);
/** How long the map takes to bring a hex near, and to go back (ms). */
const NEAR_MS = 380;
/** How near it comes for that at most, in times its size in its box: the player's own zoom stops at 4. */
const NEAREST = 6;
/**
 * A reserve beside the board. On a phone the map comes this near for it, as for a hex, and it is life-size then; a box
 * from BESIDE_WIDE px wide has room for it as it is, and the map only slides aside.
 */
const BESIDE_ZOOM = 1.6;
const BESIDE_WIDE = 600;
/** The part of the box in which the board stays in sight beside it, at least. */
const BESIDE_STRIP = 0.22;
/** Between the board (or the edge of the box, where the board is narrower) and a reserve, on the whole map (px), and round a reserve the map has gone to. */
const BESIDE_GAP = 10;
const BESIDE_PAD = 8;
/** Its stacks (px, life-size; style/supply.css): how wide one is at least and at most, the room between two, what a row takes under its cards, and its name above them. */
const STACK_MIN = 44;
const STACK_MAX = 60;
const STACK_GAP = 12;
const STACK_ROW = 28;
const STACK_HEAD = 40;
/** A swipe that throws the map on to a reserve starts this near the edge of the box (px), goes this far and is this fast (px per ms). */
const SWIPE_EDGE = 24;
const SWIPE_FAR = 28;
const SWIPE_FAST = 0.3;
/**
 * What stands at an edge of the map of what lies past it (style/supply.css): its width and half its height (px), how far
 * under the card piles it stands where it has the room (the owner asked for it a little lower than right under them, on
 * 2 January 2027), and how far it keeps from what lies at its edge at the least.
 */
const EDGE_WIDE = 20;
const EDGE_HALF = 32;
const EDGE_DROP = 24;
const EDGE_CLEAR = 6;

/** How a reserve is laid out: so many stacks beside each other, each so wide, at the zoom where it is life-size; and how large that makes it (CSS px). */
interface BesideLay {
  cols: number;
  stack: number;
  k: number;
  w: number;
  h: number;
  /** How far down each edge of the box the cards of a reserve stick out (px): a little under the card piles, and under what the enemy played where that lies down the side of the map. */
  edge: Record<Beside, number>;
  /** How far left of the box the table is in sight (px), on a phone on its side: what stands at that edge stands at the edge of the table. */
  out: number;
  /** How far in from the right edge the cards there stand (px): beside the column of buttons, where that begins as high as they do. */
  aside: number;
}

/**
 * What lies over the corners of the map's box where a reserve comes to lie (CSS px): how far down the card piles reach
 * over the box, how far in the column of buttons, and where the cards at each edge begin (`head`): a little under the
 * piles of both sides (which stand beside the box on a phone on its side), nearer to them where the column of buttons
 * leaves less room, and at its own edge under what the enemy played where that lies down the side of the map. `out`: how
 * far left of the box the table is in sight.
 */
function roomBeside(el: HTMLElement, out = 0) {
  const box = el.getBoundingClientRect();
  const all = (which: string) => [...(el.closest(".md-main")?.querySelectorAll(which) ?? [])].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
  const over = (which: string) => all(which).filter((r) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom);
  const PILES = ".md-map-piles i, .md-map-piles b, .md-foe-pile > i, .md-foe-pile > b";
  const piles = Math.max(0, ...all(PILES).map((r) => r.bottom - box.top));
  const played = all(".md-foe-played");
  const tools = over(".md-tools button, .md-zoom button");
  // The column of buttons where it stands at the right edge of the box: the cards there end above it.
  const column = tools.filter((r) => r.right > box.right - EDGE_WIDE);
  const room = Math.min(Infinity, ...column.map((r) => r.top - box.top)) - piles - 2 * EDGE_HALF - EDGE_CLEAR;
  const drop = Math.max(EDGE_CLEAR, Math.min(EDGE_DROP, room));
  const under = (x: number) => Math.max(piles + drop, ...played.filter((r) => r.left < x + EDGE_WIDE && r.right > x).map((r) => r.bottom - box.top + EDGE_CLEAR));
  const head = { left: under(box.left - out), right: under(box.right - EDGE_WIDE) };
  // Where the column begins that high all the same, the cards there stand beside it.
  const inWay = column.filter((r) => r.top - box.top < head.right + 2 * EDGE_HALF + EDGE_CLEAR);
  return {
    top: Math.max(0, ...over(PILES).map((r) => r.bottom - box.top)),
    right: Math.max(0, ...tools.map((r) => box.right - r.left)),
    head,
    aside: Math.max(0, ...inWay.map((r) => Math.round(box.right - r.left))),
  };
}

/**
 * Lay a reserve of so many stacks out for a box: as few beside each other as leaves them all in sight under the piles, at
 * their largest; where they cannot all be, as many beside each other as can be read, and the player drags the map for the rest.
 */
function layBeside(w: number, h: number, room: ReturnType<typeof roomBeside>, stacks: number, out = 0): BesideLay {
  const k = w >= BESIDE_WIDE ? 1 : BESIDE_ZOOM;
  const strip = Math.max(56, Math.round(w * BESIDE_STRIP));
  const [wide, high] = [w - strip - k * BESIDE_GAP - room.right - BESIDE_PAD, h - room.top - 2 * BESIDE_PAD];
  const n = Math.max(1, stacks);
  const tall = (cols: number, stack: number) => STACK_HEAD + Math.ceil(n / cols) * (stack * 1.4 + STACK_ROW);
  let best = { cols: 1, stack: STACK_MIN };
  for (let cols = 1; cols <= n; cols++) {
    const stack = Math.min(STACK_MAX, Math.floor((wide - (cols - 1) * STACK_GAP) / cols));
    if (stack < STACK_MIN) break;
    best = { cols, stack };
    if (tall(cols, stack) <= high) break;
  }
  const edge = { left: Math.round(room.head.left + EDGE_HALF), right: Math.round(room.head.right + EDGE_HALF) };
  return { ...best, k, w: best.cols * best.stack + (best.cols - 1) * STACK_GAP, h: tall(best.cols, best.stack), edge, out, aside: room.aside };
}

/**
 * The 3D table has no room beside its board, but the cards of the reserves stick out at its edges as on the flat map:
 * there a tap on them opens both reserves as a sheet. They stand over the table's box, just under the card piles.
 */
function EdgesOver({ edges }: { edges: NonNullable<Supplies["edges"]> }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [at, setAt] = React.useState<{ y: Record<Beside, number>; left: number; right: number } | null>(null);
  const measure = React.useRef(() => {});
  measure.current = () => {
    const main = ref.current?.closest<HTMLElement>(".md-main");
    const map = main?.querySelector<HTMLElement>(":scope > .md-map");
    if (!main || !map) return;
    const [m, b] = [main.getBoundingClientRect(), map.getBoundingClientRect()];
    const { head, aside } = roomBeside(map);
    const y = (seat: Beside) => Math.round(b.top - m.top + head[seat] + EDGE_HALF);
    const next = { y: { left: y("left"), right: y("right") }, left: Math.round(b.left - m.left), right: Math.round(m.right - b.right) + aside };
    if (!at || next.y.left !== at.y.left || next.y.right !== at.y.right || next.left !== at.left || next.right !== at.right) setAt(next);
  };
  // (The piles are laid out by then: they come and go with the battle.)
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => measure.current());
    return () => cancelAnimationFrame(frame);
  });
  React.useEffect(() => {
    const again = () => measure.current();
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, []);
  return (
    <div ref={ref} className="md-edges md-edges-over" style={at ? ({ "--edge-y-left": `${at.y.left}px`, "--edge-y-right": `${at.y.right}px`, "--edge-left": `${at.left}px`, "--edge-right": `${at.right}px` } as React.CSSProperties) : { visibility: "hidden" }}>
      {edges.left}
      {edges.right}
    </div>
  );
}

const NO_TARGETS: number[] = [];

/**
 * The terrain: tiles, their roads, art, streams, towns and cover shields, in
 * layers so a road or a town can cross from one tile to the next. The drawing of a
 * tile (tiles/) fills it and is cut off at its edge: what lies flat is under the
 * roads, what stands on it over them, and nothing stands on a road. It never
 * changes during a battle, so it renders once; taps reach the map through the
 * data-hex attribute of each tile. `ground`: only the ground and what stands on it, for a tap that goes elsewhere.
 */
export const Board = React.memo(function Board({ sc, ground }: { sc: Scenario; ground?: boolean }) {
  const hexes = sc.terrain.flatMap((terrain, hex) => (terrain ? [{ terrain, hex, ...hexCenter(sc, hex) }] : []));
  // All roads in one path, so that where they meet they do not darken.
  const roads = sc.roads.map((road) => roadPath(road.map(([x, y]) => ({ x, y })))).join("");
  const look = useTileLook();
  const arts = React.useMemo(() => {
    const way = roadPoints(sc);
    const free = (x: number, y: number) => way.every((p) => Math.hypot(p.x - x, p.y - y) > 7.5);
    return hexes.map(({ terrain, x, y }) => tileArt(look, terrain, x, y, free));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, sc]);
  const cut = (hex: number) => `md-cut-${sc.id}${sc.turned ? "t" : ""}-${hex}`;
  return (
    <g data-tiles={look}>
      {hexes.map(({ terrain, hex, x, y }) => (
        <g key={hex} data-hex={ground ? undefined : hex} className="md-hex">
          <Ground terrain={terrain} x={x} y={y} />
        </g>
      ))}
      <g pointerEvents="none">
        {hexes.map(({ hex, x, y }, i) => (
          <React.Fragment key={hex}>
            <clipPath id={cut(hex)}>
              <polygon points={hexPoints(x, y, TILE)} />
            </clipPath>
            <g clipPath={`url(#${cut(hex)})`}>{arts[i].land}</g>
          </React.Fragment>
        ))}
        {roads && (
          // A worn sandy track, soft at its edges. Like the streams, roads stop
          // at the edge of each tile: the seams between the tiles stay clear.
          <>
            <clipPath id={`md-tiles-${sc.id}`}>
              {hexes.map(({ hex, x, y }) => (
                <polygon key={hex} points={hexPoints(x, y, TILE)} />
              ))}
            </clipPath>
            <g clipPath={`url(#md-tiles-${sc.id})`}>
              <path d={roads} className="md-road-edge" />
              <path d={roads} className="md-road" />
            </g>
          </>
        )}
        {hexes.map(({ terrain, hex, x, y }, i) => (
          <React.Fragment key={hex}>
            {isRiver(terrain) && <Stream sc={sc} hex={hex} bridge={terrain === "bridge"} />}
            <g clipPath={`url(#${cut(hex)})`}>{arts[i].out}</g>
          </React.Fragment>
        ))}
        {townGroups(sc).map((group) => (
          <TownArt key={group[0]} centres={group.map((hex) => hexCenter(sc, hex))} />
        ))}
        {sc.walls.map((w) => (
          <HexWall key={w.hex} {...hexCenter(sc, w.hex)} edges={w.edges} gate={w.gate} />
        ))}
        {!ground && hexes.map(({ terrain, hex, x, y }) => (
          <TileShield key={hex} terrain={terrain} x={x} y={y} />
        ))}
        {!ground && sc.noGiants.map((hex) => {
          const { x, y } = hexCenter(sc, hex);
          return (
            <g key={hex} transform={`translate(${x} ${y + PENNANT_Y})`}>
              <NoGiantsMark />
            </g>
          );
        })}
        {/* In a dark theme: a shade over the tiles, one path for them all. */}
        <path className="md-map-dim" d={hexes.map(({ x, y }) => `M${hexPoints(x, y, TILE)}Z`).join("")} />
      </g>
    </g>
  );
});

/** The objectives' pennants, in the colour of the side that controls each; not the ones being raised (BannerFx.tsx). */
const Pennants = React.memo(function Pennants({ sc, flags, raises }: { sc: Scenario; flags: GameState["flags"]; raises: Raise[] }) {
  return (
    <g pointerEvents="none">
      {Object.entries(sc.objectives).map(([key, value]) => {
        const hex = Number(key);
        if (raises.some((r) => r.hex === hex)) return null;
        const { x, y } = hexCenter(sc, hex);
        return <Pennant key={hex} x={x} y={y} value={value} owner={flags[hex] as Side | undefined} />;
      })}
    </g>
  );
});

/**
 * Hexes to tap for the pending action, and the hexes of the selected unit, the inspected hex and the chosen one.
 * The colour says what a hex is for (brown: a unit or a look, green: go there, red: attack), the line whether it is
 * chosen: dashed can be chosen, solid is.
 */
export const Highlights = React.memo(function Highlights({
  sc,
  targets,
  picks,
  targetKind,
  focusHex,
  inspectHex,
  chosenHex,
  route,
}: {
  sc: Scenario;
  targets: number[];
  picks?: number[];
  targetKind: MapProps["targetKind"];
  focusHex: number | null;
  inspectHex: number | null;
  chosenHex: number | null;
  /** The way of the pending move: the hexes on it are chosen too. */
  route?: number[];
}) {
  const ring = (hex: number, size: number, className: string, key: string) => {
    const { x, y } = hexCenter(sc, hex);
    return <polygon key={key} points={hexPoints(x, y, size)} className={className} />;
  };
  /** A hex to choose: its tint, under a dashed line. */
  const open = (hex: number, kind: "pick" | "move" | "attack") => (
    <React.Fragment key={`${kind}${hex}`}>
      {ring(hex, S - 2, `md-hl-tint md-hl-tint-${kind}`, "tint")}
      {ring(hex, S - 3, `md-hl md-hl-${kind}`, "line")}
    </React.Fragment>
  );
  /** A chosen hex: the same colour in one solid line. */
  const done = (hex: number, kind: "move" | "attack") => ring(hex, S - 3.75, `md-hl md-hl-done md-hl-done-${kind}`, `done${hex}`);
  const kind = targetKind === "attack" ? "attack" : "move";
  const chosen = [...(route ?? []).slice(1, -1), ...(chosenHex !== null ? [chosenHex] : [])];
  return (
    <g pointerEvents="none">
      {picks?.filter((hex) => !targets.includes(hex) && !chosen.includes(hex)).map((hex) => open(hex, "pick"))}
      {targets.filter((hex) => !chosen.includes(hex)).map((hex) => open(hex, kind))}
      {focusHex !== null && focusHex !== inspectHex && ring(focusHex, S - 3, "md-hl md-hl-focus", "focus")}
      {inspectHex !== null && ring(inspectHex, S - 3, "md-hl md-hl-focus", "inspect")}
      {chosen.map((hex) => done(hex, kind))}
    </g>
  );
});

/**
 * The way the pending move goes: a line from the unit through each hex it
 * enters, numbered in order just inside each hex (clear of the tokens).
 */
export const Route = React.memo(function Route({ sc, route, part }: { sc: Scenario; route: number[]; part: "line" | "marks" }) {
  const pts = route.map((hex) => hexCenter(sc, hex));
  if (part === "line")
    return (
      <g pointerEvents="none">
        <polyline points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} className="md-route-line" />
      </g>
    );
  return (
    <g pointerEvents="none">
      {pts.slice(1).map((p, i) => {
        // On the line, a little inside the hex it enters.
        const from = pts[i];
        const x = from.x + (p.x - from.x) * 0.62;
        const y = from.y + (p.y - from.y) * 0.62;
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <circle r="7.5" className="md-route-disc" />
            <text className="md-route-number" textAnchor="middle" dy="3.4">{i + 1}</text>
          </g>
        );
      })}
    </g>
  );
});

/** Camps and path marks, each in a free spot of its tile. */
/**
 * The camp marks per hex, for both sides: one plain tent per side where all
 * units share a camp; where each company has its own, a tent per company with
 * its letter, and the hero's mark. `moved`: where the camps are now, on a
 * battlefield that lets them move.
 */
export function campMarks(sc: Scenario, giants: boolean, moved?: GameState["camps"]): Map<number, { side: Side; key?: CampKey }[]> {
  const out = new Map<number, { side: Side; key?: CampKey }[]>();
  const own = ownCamps(sc);
  for (const side of [0, 1] as Side[]) {
    // A camp for units this side has no card of on this battlefield (a company C that does not take part) is left off.
    const { deck, reserve } = setupWith(sc, side, giants);
    const fields = (key: CampKey) => UNIT_IDS.some((id) => campKey(id) === key && (deck[id] ?? 0) + (reserve[id] ?? 0) > 0);
    for (const { hex, keys } of own ? campSites(sc, side) : [{ hex: moved?.[side] ?? setupOf(sc, side).spawn, keys: [] as CampKey[] }]) {
      const marks = own ? keys.filter(fields).map((key) => ({ side, key })) : [{ side }];
      if (!marks.length) continue;
      out.set(hex, [...(out.get(hex) ?? []), ...marks]);
    }
  }
  return out;
}

/** A camp's tooltip: what returns there. */
function campTitle(side: Side, key: CampKey | undefined): string {
  if (!key) return `${SIDES[side].name} camp: units off the map come in here`;
  if (key === "hero") return `${SIDES[side].name} camp of ${theLook("marksman", side)}: it returns here`;
  if (key === "siege") return `${SIDES[side].name} camp of the ${cardDef("mortar", side).name}: it returns here`;
  if (key === "giants") return say(`${SIDES[side].name} camp of the giants: they return here`);
  return `${SIDES[side].name} camp of company ${key}: its units return here`;
}

const Markers = React.memo(function Markers({ sc, giants, moved, layouts, paths, aims, lifted }: { sc: Scenario; giants: boolean; moved: GameState["camps"]; layouts: Map<number, HexLayout>; paths: GameState["paths"]; aims: [number, number]; lifted: number | null }) {
  const camps = campMarks(sc, giants, moved);
  return (
    <g pointerEvents="none">
      {[...layouts].map(([hex, l]) => {
        const { x, y } = hexCenter(sc, hex);
        const here = ([0, 1] as Side[]).filter((side) => paths[side].includes(hex));
        const marks = camps.get(hex) ?? [];
        const aimed = ([0, 1] as Side[]).filter((side) => aims[side] === hex);
        // What lies on a hex that is lifted out of the map has gone with it (BigHex.tsx).
        if (hex === lifted || (!marks.length && !here.length && !aimed.length)) return null;
        return (
          <g key={`mk-${hex}`}>
            {aimed.map((side, i) =>
              l.aims[i] ? (
                <g key={`aim-${side}`} className="md-aim" transform={`translate(${(x + l.aims[i].x).toFixed(1)} ${(y + l.aims[i].y).toFixed(1)}) scale(${(0.9 * l.aims[i].s).toFixed(2)})`}>
                  <title>{`${SIDES[side].name} target marker: their ${cardDef("mortar", side).name}'s ${actName("mortar", "blast", side)} falls here, on every unit`}</title>
                  <AimMark side={side} />
                </g>
              ) : null,
            )}
            {marks.map(({ side, key }, i) =>
              l.camps[i] ? (
                <g key={`camp-${i}`} transform={`translate(${(x + l.camps[i].x).toFixed(1)} ${(y + l.camps[i].y).toFixed(1)}) scale(${(0.8 * l.camps[i].s).toFixed(2)})`}>
                  <title>{campTitle(side, key)}</title>
                  <CampMark side={side} camp={key} />
                </g>
              ) : null,
            )}
            {here.map((side, i) => (
              <PathMark
                key={side}
                x={x + l.paths[i].x}
                y={y + l.paths[i].y}
                scale={l.paths[i].s}
                side={side}
                title={`${SIDES[side].name} path: opened by their scouts`}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
});

/** The last move or attack, as a line from where it came from to where it went (a Dash of 2 through the hex on its way). */
export const Trail = React.memo(function Trail({ sc, line: { events, ends } }: { sc: Scenario; line: Line }) {
  const ev = events.find((e) => e.kind === "move" || e.kind === "attack");
  if (!ev || (ev.kind !== "move" && ev.kind !== "attack")) return null;
  const way = [ev.from, ...(ev.kind === "move" && ev.via !== undefined ? [ev.via] : []), ev.to].map((hex) => hexCenter(sc, hex));
  const b = way[way.length - 1];
  const attack = ev.kind === "attack";
  const colour = ev.kind === "attack" ? "#c21f1f" : SIDES[ev.kind === "move" && ev.by !== undefined ? ev.by : ev.side].dark;
  return (
    <g key={ev.n} pointerEvents="none" className={ends ? `md-line-${ends}` : undefined}>
      <polyline
        points={way.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
        fill="none"
        stroke={colour}
        strokeOpacity="0.75"
        strokeWidth={attack ? 2.4 : 4}
        strokeDasharray={attack ? "2.5 5.5" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={b.x} cy={b.y} r={attack ? 4.5 : 6} fill={colour} fillOpacity="0.75" />
    </g>
  );
});

/** The attack being aimed cannot hurt this unit: it is a giant, and only Fell hurts those. */
export const isImmune = (u: Unit, immune: MapProps["immune"]) => isGiant(u.id) && (immune === "both" || immune === u.side);

/** The unit tokens: parchment counters, each in its spot on its hex. */
const Tokens = React.memo(function Tokens({ state, sc, layouts, byHex, scene, arrivals, immune, lifted }: { arrivals: Arrival[]; state: GameState; sc: Scenario; immune: MapProps["immune"]; layouts: Map<number, HexLayout>; byHex: Map<number, Unit[]>; scene: Scene | null; lifted: number | null }) {
  const art = (u: Unit): TokenProps => ({ side: u.side, id: u.id, cards: strength(state, u.side, u.id), takingCover: u.takingCover, routed: !!u.routed, immune: isImmune(u, immune) });
  const token = (u: Unit) => {
    const c = hexCenter(sc, u.hex);
    const at = layouts.get(u.hex)!.units[byHex.get(u.hex)!.indexOf(u)];
    return (
      <g className="md-token" style={{ transform: `translate(${c.x + at.x}px, ${c.y + at.y}px) scale(${at.s})` }}>
        <TokenArt {...art(u)} />
      </g>
    );
  };
  const there = state.units.filter((u) => u.hex >= 0);
  // A unit that goes off the board flies over the others: it comes last.
  const off = (u: Unit) => goesOff(scene, u.side, u.id);
  const units = scene ? [...there.filter((u) => !off(u)), ...there.filter(off)] : there;
  const landing = (u: Unit) => arrivals.find((a) => a.side === u.side && a.id === u.id);
  return (
    <g pointerEvents="none">
      {units.map((u) => (
        <UnitMotion key={`${u.side}-${u.id}`} scene={scene} side={u.side} id={u.id}>
          {/* A unit that is still coming down is drawn over the others, below; its place here waits for it. */}
          {/* So is one on a hex that is lifted out of the map: it stands on the large hex. */}
          <g visibility={landing(u) || u.hex === lifted ? "hidden" : undefined}>
            {off(u) ? (
              <OffMotion scene={scene!} side={u.side} id={u.id} turned={(lean, way) => <TokenTurned {...art(u)} lean={lean} way={way} />}>
                {token(u)}
              </OffMotion>
            ) : (
              token(u)
            )}
          </g>
        </UnitMotion>
      ))}
      {units.map((u) => {
        const arrival = landing(u);
        return (
          arrival && (
            <ReturnMotion key={`back-${u.side}-${u.id}`} arrival={arrival}>
              {token(u)}
            </ReturnMotion>
          )
        );
      })}
    </g>
  );
});

/** Props that change what the map shows; the tap handler is kept aside so a new one does not redraw the map. */
const sameMap = (a: MapProps, b: MapProps) =>
  a.state === b.state &&
  a.scenario === b.scenario &&
  a.targetKind === b.targetKind &&
  a.immune === b.immune &&
  a.chosenHex === b.chosenHex &&
  (a.route ?? []).join(",") === (b.route ?? []).join(",") &&
  a.focusHex === b.focusHex &&
  a.followFocus === b.followFocus &&
  a.wholeAt === b.wholeAt &&
  a.inspectHex === b.inspectHex &&
  a.table === b.table &&
  a.settles === b.settles &&
  a.turned === b.turned &&
  !a.onTurn === !b.onTurn &&
  a.previous === b.previous &&
  a.viewer === b.viewer &&
  crowdKey(a.crowd) === crowdKey(b.crowd) &&
  a.lineStays === b.lineStays &&
  (a.supplies?.key ?? null) === (b.supplies?.key ?? null) &&
  (a.supplies?.at ?? null) === (b.supplies?.at ?? null) &&
  (a.picks ?? []).join() === (b.picks ?? []).join() &&
  (a.targets === b.targets || (a.targets.length === b.targets.length && a.targets.every((h, i) => h === b.targets[i])));

/**
 * Lay out every hex so that no token, marker or print hides another: units
 * in the middle, markers in the free corners, all shrinking when crowded.
 */
function layoutMap(sc: Scenario, giants: boolean, moved: GameState["camps"], units: Unit[], paths: GameState["paths"], aims: [number, number]) {
  const byHex = new Map<number, Unit[]>();
  for (const u of units) if (u.hex >= 0) byHex.set(u.hex, [...(byHex.get(u.hex) ?? []), u]);
  const camps = campMarks(sc, giants, moved);
  const layouts = new Map<number, HexLayout>();
  sc.terrain.forEach((terrain, hex) => {
    if (!terrain) return;
    const value = sc.objectives[hex];
    layouts.set(
      hex,
      layoutHex({
        units: (byHex.get(hex) ?? []).map((u) => ({ side: u.side })),
        objective: value !== undefined,
        noGiants: sc.noGiants.includes(hex),
        cover: TERRAIN[terrain].cover,
        hill: TERRAIN[terrain].hill !== undefined,
        camps: camps.get(hex)?.length ?? 0,
        walls: sc.walls.find((w) => w.hex === hex)?.edges,
        paths: ([0, 1] as Side[]).filter((side) => paths[side].includes(hex)),
        aims: ([0, 1] as Side[]).filter((side) => aims[side] === hex),
        turned: sc.turned,
      }),
    );
  });
  return { byHex, layouts };
}

/** Where a fight's attacker and targets stand: their places on the map before the attack. */
function sceneOf(sc: Scenario, fight: Fight, lay: Scene["lay"]): Scene {
  const { units, paths } = fight.before;
  const { byHex, layouts } = layoutMap(sc, !!fight.before.reinforcements, fight.before.camps, units, paths, [aimOf(fight.before, 0), aimOf(fight.before, 1)]);
  const at = (side: Side, id: UnitId, hex: number) => {
    const c = hexCenter(sc, hex);
    const spot = layouts.get(hex)!.units[byHex.get(hex)!.findIndex((u) => u.side === side && u.id === id)];
    return { x: c.x + spot.x, y: c.y + spot.y, s: spot.s };
  };
  const [e] = fight.events;
  const targets = fight.events.map((ev) => at(targetSide(ev), ev.target, ev.to));
  return { W: mapSize(sc).W, fight, A: at(e.side, e.unit, e.from), T: targets, S: targets.map((t) => t.s), lay };
}

/** Units coming back to the board, each with its own place on its hex. */
function arrivalsOf(sc: Scenario, returns: Return[], byHex: Map<number, Unit[]>, layouts: Map<number, HexLayout>): Arrival[] {
  return returns.flatMap((r) => {
    const spot = layouts.get(r.hex)?.units[(byHex.get(r.hex) ?? []).findIndex((u) => u.side === r.side && u.id === r.id)];
    const c = hexCenter(sc, r.hex);
    return spot ? [{ ...r, at: { x: c.x + spot.x, y: c.y + spot.y }, scale: spot.s }] : [];
  });
}

type TableMap = typeof import("./TableMap").TableMap;

/**
 * The battle map: flat, or as a 3D table, with every attack played out on it.
 * The table and its 3D library load only when a player first asks for them.
 */
export const MapView = React.memo(function MapView(props: MapProps) {
  const sc = props.turned ? turnedMap(props.scenario) : props.scenario;
  const look = useMapLook();
  const { shown: played, fight, last } = usePlayback(props.state, props.previous, look.attacks);
  const waiting = played !== props.state;
  const { shown, returns } = useReturns(props.state, played, fight, look.attacks && !reduceMotion(), props.previous);
  const raises = useRaises(props.state, played, look.attacks && !reduceMotion(), props.previous);
  const [aim0, aim1] = [aimOf(shown, 0), aimOf(shown, 1)];
  const giants = !!shown.reinforcements;
  // A pair that only changes when a marker moves, so that the layout does too.
  const aims = React.useMemo((): [number, number] => [aim0, aim1], [aim0, aim1]);
  const { byHex, layouts } = React.useMemo(() => layoutMap(sc, giants, shown.camps, shown.units, shown.paths, aims), [sc, giants, shown.camps, shown.units, shown.paths, aims]);
  const { state: after, viewer } = props;
  // (The same position comes once more from an online battle: that is no other attack.)
  const lay = React.useMemo(() => (fight && viewer !== undefined ? laidBefore(fight.before, after, fight.events, viewer) : undefined), [fight, viewer]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = React.useMemo(() => (fight && look.attacks ? sceneOf(sc, fight, lay) : null), [sc, fight, look.attacks, lay]);

  const arrivals = React.useMemo(() => arrivalsOf(sc, returns, byHex, layouts), [sc, returns, byHex, layouts]);

  const clash = React.useMemo((): Clash | null => last && { id: last.id, start: last.start, from: last.events[0].from, to: last.events[0].to, reach: Math.max(...last.events.map(lostReach)) }, [last]);

  const trail = useLine(shown, fight, last, props.previous !== undefined || !!props.lineStays);

  const [Table, setTable] = React.useState<TableMap | null>(null);
  const [failed, setFailed] = React.useState(false);
  const wanted = !!props.table && look.table && !failed;
  React.useEffect(() => {
    if (!wanted || Table) return;
    let live = true;
    import("./TableMap").then(
      (m) => live && setTable(() => m.TableMap),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [wanted, Table]);
  const fail = React.useCallback(() => setFailed(true), []);

  const name = look.table && !failed ? "Show the flat map" : "Show the battle on a 3D table";
  const turn = React.useRef(props.onTurn);
  turn.current = props.onTurn;
  const flat3d = props.table && (
    <button
      className="md-map-3d"
      onClick={() => {
        setMapLook({ table: failed || !look.table });
        setFailed(false);
      }}
      aria-label={name}
      title={name}
      aria-busy={wanted && !Table}
    >
      <Sign of={look.table && !failed ? "flat" : "table"} />
    </button>
  );
  const turnName = `Turn the map round (${props.turned ? "south" : "north"} is up now)`;
  const toggle = (
    <>
      {props.onTurn && (
        <button className="md-map-turn" onClick={() => turn.current?.()} aria-label={turnName} title={turnName}>
          <Compass turned={!!props.turned} />
        </button>
      )}
      {flat3d}
    </>
  );
  const map: MapScene = { ...props, scenario: sc, state: shown, targets: props.targets.length && !waiting ? props.targets : NO_TARGETS, crowd: scene ? null : props.crowd, scene, arrivals, raises, clash, trail, aims, byHex, layouts, toggle };
  if (wanted && Table)
    return (
      <>
        <Table {...map} onFail={fail} />
        {props.supplies?.edges && <EdgesOver edges={props.supplies.edges} />}
      </>
    );
  return (
    <>
      <FlatMap {...map} />
      {failed && look.table && props.table && (
        <p className="md-map-note" role="status">
          The 3D table could not open here. The flat map stays.
        </p>
      )}
    </>
  );
}, sameMap);

/** Where the card that the unit of event i loses arrives on the flat map (as AttackFx draws it). */
const cardArrives = (scene: Scene, i: number) => ({ x: scene.T[i].x + cardSpot(scene, i).x, y: scene.T[i].y - arrives(scene.fight.events[i]).h });
const onMap = ({ x, y, r }: { x: number; y: number; r: number }) => ({ x, y, k: r / S });

function FlatMap(props: MapScene) {
  const { state, scenario: sc, targets, targetKind, chosenHex, route, focusHex, inspectHex, scene, arrivals, raises, aims, byHex, layouts } = props;
  const { W, H } = mapSize(sc);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const tapRef = React.useRef(props.onHexTap);
  tapRef.current = props.onHexTap;
  const { crowd = null } = props;
  /** A hex whose units come large: the map itself zooms in on it (Settings, Look), or the hex alone comes out of the map. */
  const zoomsIn = useMapLook().near;
  /** The layer with the hex that is lifted out of the map, and where that hex lies. */
  const liftRef = React.useRef<HTMLDivElement>(null);
  const liftAt = React.useRef<{ x: number; y: number } | null>(null);
  liftAt.current = crowd && hexCenter(sc, crowd.hex);

  // Panning and zooming never draw the map again while you drag. The map is
  // drawn into its own layer at the current zoom, `drawn` times the size of
  // the box, and only moved (and while pinching, stretched) by a transform,
  // which the graphics chip does on its own. Once a zoom settles, the map is
  // drawn once more at the new size, so it is sharp again.
  // view: zoom k, and where the map's layer sits in the box (CSS pixels).
  const view = React.useRef<View>({ x: 0, y: 0, k: 1 });
  const drawn = React.useRef(1);
  const box = React.useRef({ w: 1, h: 1 });
  const frame = React.useRef(0);
  const settle = React.useRef(0);
  /** How far up the whole map lies, clear of the piles and buttons in its corners. */
  const raised = React.useRef(0);
  const raise = React.useRef(() => {});
  raise.current = () => void (raised.current = clearOfCorners(boxRef.current!, sc));
  /** The map is shown whole, as at the start: "Show the whole map" has nothing to do. */
  const [whole, setWhole] = React.useState(true);
  const pointers = React.useRef(new Map<number, { x: number; y: number }>());
  /** Where the first finger came down, how far it has gone, and whether it drags the map yet. */
  const down = React.useRef({ x: 0, y: 0 });
  const travel = React.useRef(0);
  const dragged = React.useRef(false);
  /** This touch stopped a gliding map: it is not a tap on a hex. */
  const caught = React.useRef(false);
  /** The last moments of a one-finger drag, to throw the map on with when the finger lets go. */
  const trail = React.useRef<{ t: number; x: number; y: number }[]>([]);
  const glide = React.useRef(0);
  /** How far down the box is not covered by a panel slid up over the map (CSS px from its top). */
  const free = React.useRef(Infinity);
  /** Where the map lay before it made room for a card or an attack, to go back to (props.settles); null once the player moves it. */
  const rest = React.useRef<View | null>(null);
  /** Where the map lay before it brought a hex near (bringNear), and that view while the map glides back to it. */
  const away = React.useRef<View | null>(null);
  const goingBack = React.useRef<View | null>(null);
  /** The map glides to a hex that comes large, or back from it: a tap in that time is a tap, and does not stop it. */
  const toHex = React.useRef(false);
  /**
   * The reserves on the table beside the board (props.supplies): their layers, how they are laid out for this box, and
   * where the map lay before it was brought to one, to go back to; null once the player moves the map.
   */
  const sup = props.supplies ?? null;
  const supNow = React.useRef(sup);
  supNow.current = sup;
  const besideEls = React.useRef<Record<Beside, HTMLDivElement | null>>({ left: null, right: null });
  const [lay, setLay] = React.useState<BesideLay | null>(null);
  const layNow = React.useRef<BesideLay | null>(null);
  const besideHome = React.useRef<View | null>(null);
  /** How much of the table is in sight beside the box: a phone on its side has its buttons and piles there (landscape.css). */
  const margin = React.useRef({ left: 0, right: 0 });
  /** They are layers of their own while the map moves, and drawn sharp again once it lies still. */
  const still = React.useRef(0);
  /** The view a swipe from the edge began at: where the map goes back to from the reserve it throws the map on to. */
  const swiped = React.useRef<View | null>(null);
  /** What the finger that came down found: the reserve the map was at with the view to go back to, the edge it came down at, and the view then. */
  const grip = React.useRef<{ at: Beside | null; home: View | null; edge: "left" | "right" | null; view: View }>({ at: null, home: null, edge: null, view: { x: 0, y: 0, k: 1 } });

  /** Where a reserve lies on the table: its corner and size in px of the map's layer at zoom 1, and the zoom at which it is life-size. */
  const besideOf = React.useCallback(
    (side: Beside) => {
      const l = layNow.current;
      if (!l) return null;
      const { w, h } = box.current;
      const fit = Math.min(w / W, h / H);
      const [mw, mh] = [W * fit, H * fit];
      const [ox, oy] = [(w - mw) / 2, (h - mh) / 2];
      const [bw, bh] = [l.w / l.k, l.h / l.k];
      // Just out of sight on the whole map, also where the board is narrower than its box or the table is in sight beside the box.
      const x = side === "right" ? Math.max(ox + mw, w + margin.current.right) + BESIDE_GAP : Math.min(ox, -margin.current.left) - BESIDE_GAP - bw;
      return { x, y: oy + mh / 2 - bh / 2, w: bw, h: bh, k: l.k };
    },
    [W, H],
  );

  /** Measure the free part of the box: panels that slide up from below cover the rest (measured without their slide). */
  const measureFree = React.useCallback(() => {
    if (boxRef.current) free.current = openHeight(boxRef.current);
  }, []);

  /**
   * Keep part of the map in view, but let it go well past the edges of the box,
   * so that any part of it can be pulled out from under the buttons and panels
   * laid over it: along each axis the map keeps covering 40% of the box (or all
   * of itself, while it is smaller than that).
   */
  const clamp = React.useCallback(
    (v: View, least = 1): View => {
      const { w, h } = box.current;
      // Only an attack makes the map smaller than its box (see below); then it may stay so, but not shrink further.
      // And only a hex that comes large brings it nearer than 4 times (bringNear): then it may stay so, but not come nearer.
      const k = Math.min(Math.max(4, view.current.k), Math.max(Math.min(1, view.current.k, least), v.k));
      const fit = Math.min(w / W, h / H);
      // Size of the drawing itself and its margin inside the layer at zoom 1 (the layer keeps the box's shape).
      const [mw, mh] = [W * fit, H * fit];
      const [ox, oy] = [(w - mw) / 2, (h - mh) / 2];
      const along = (pos: number, size: number, map: number, margin: number, open = size) => {
        const length = k * map;
        const keep = Math.min(length, KEEP * size);
        // While a panel covers the bottom of the box, the map may go up further: far enough to keep a part in the open.
        const up = Math.min(keep, KEEP * open) - length;
        // The drawing's near edge on screen, between "only a part of it left at the near side" and "at the far side".
        const edge = Math.min(size - keep, Math.max(up, pos + k * margin));
        return edge - k * margin;
      };
      // The reserves beside the board are part of what can be pulled into view.
      const [left, right] = [besideOf("left"), besideOf("right")];
      const [x0, x1] = left && right ? [left.x, right.x + right.w] : [ox, ox + mw];
      const [y0, y1] = right ? [Math.min(oy, right.y), Math.max(oy + mh, right.y + right.h)] : [oy, oy + mh];
      return { k, x: along(v.x, w, x1 - x0, x0), y: along(v.y, h, y1 - y0, y0, Math.max(60, Math.min(h, free.current))) };
    },
    [W, H, besideOf],
  );

  /** Where a point of the drawing lies in the box now (CSS px), and the size of a hex there. */
  const pointOf = React.useCallback(
    (c: { x: number; y: number }) => {
      const { w, h } = box.current;
      const v = view.current;
      const fit = Math.min(w / W, h / H);
      return { x: v.x + v.k * ((w - W * fit) / 2 + c.x * fit), y: v.y + v.k * ((h - H * fit) / 2 + c.y * fit), r: S * fit * v.k };
    },
    [W, H],
  );

  const place = React.useCallback(() => {
    frame.current = 0;
    if (liftRef.current && liftAt.current) {
      const p = pointOf(liftAt.current);
      liftRef.current.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      liftRef.current.style.setProperty("--r", p.r.toFixed(1));
    }
    for (const side of BESIDES) {
      const [el, b, at] = [besideEls.current[side], besideOf(side), view.current];
      if (!el || !b) continue;
      el.style.transform = `translate(${(at.x + at.k * b.x).toFixed(1)}px, ${(at.y + at.k * b.y).toFixed(1)}px) scale(${(at.k / b.k).toFixed(4)})`;
      el.style.visibility = "visible";
      if (side !== "right") continue;
      boxRef.current?.classList.add("md-slides");
      window.clearTimeout(still.current);
      still.current = window.setTimeout(() => boxRef.current?.classList.remove("md-slides"), 200);
    }
    const svg = svgRef.current;
    if (!svg) return;
    const v = view.current;
    const stretch = v.k / drawn.current;
    svg.style.transform = `translate(${v.x.toFixed(1)}px, ${v.y.toFixed(1)}px)${Math.abs(stretch - 1) > 1e-4 ? ` scale(${stretch.toFixed(4)})` : ""}`;
    setWhole(isWhole(v, raised.current));
  }, [pointOf, besideOf]);

  /** Draw the map again at the zoom it has now. */
  const sharpen = React.useCallback(() => {
    settle.current = 0;
    const svg = svgRef.current;
    if (!svg || drawn.current === view.current.k) return;
    drawn.current = view.current.k;
    svg.style.width = `${drawn.current * 100}%`;
    svg.style.height = `${drawn.current * 100}%`;
    place();
  }, [place]);

  const setView = React.useCallback(
    (next: (v: View) => View) => {
      view.current = clamp(next(view.current));
      if (!frame.current) frame.current = requestAnimationFrame(place);
      if (view.current.k !== drawn.current) {
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(sharpen, 180);
      }
    },
    [clamp, place, sharpen],
  );

  /** Stop the map gliding; says whether it was. */
  const stopGlide = React.useCallback(() => {
    goingBack.current = null;
    toHex.current = false;
    if (!glide.current) return false;
    cancelAnimationFrame(glide.current);
    glide.current = 0;
    return true;
  }, []);

  /** The map is no longer at the reserve it was brought to; returns where it lay before it went there. */
  const leaveBeside = React.useCallback(() => {
    const home = besideHome.current;
    besideHome.current = null;
    if (home && supNow.current?.at) supNow.current.go(null);
    return home;
  }, []);

  /** The player moves the map: from here on it stays where they leave it, also once a hex that came large is let go of. */
  const takeOver = React.useCallback(() => {
    rest.current = null;
    away.current = null;
    leaveBeside();
    stopGlide();
  }, [stopGlide, leaveBeside]);

  /** Glide the map to a view in so many ms; at once without movement on the device. */
  const glideTo = React.useCallback(
    (goal: View, ms: number, ease: (p: number) => number, then?: () => void) => {
      stopGlide();
      const from = { ...view.current };
      const start = performance.now();
      const step = (now: number) => {
        const p = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1;
        const e = ease(p);
        view.current = p === 1 ? goal : { k: from.k + (goal.k - from.k) * e, x: from.x + (goal.x - from.x) * e, y: from.y + (goal.y - from.y) * e };
        cancelAnimationFrame(frame.current);
        place();
        glide.current = p < 1 ? requestAnimationFrame(step) : 0;
        if (p < 1) return;
        // At rest: draw the map sharp at its new zoom.
        setView((at) => at);
        then?.();
      };
      if (ms) glide.current = requestAnimationFrame(step);
      else step(start);
    },
    [place, setView, stopGlide],
  );

  /**
   * Bring the hex that comes large near: the map itself glides until that hex is `r` px from its middle to a corner, with
   * its middle at `to` in the box. The view it leaves is kept, to go back to once the hex is let go of.
   */
  const bringNear = React.useCallback(
    (to: { x: number; y: number }, r: number, stays: boolean) => {
      const c = liftAt.current;
      // A hex that is as large already stays where the player has it (`stays`): only the map that an earlier hex
      // brought near goes on to this one.
      if (!c || (stays && !away.current)) return false;
      const { w, h } = box.current;
      const fit = Math.min(w / W, h / H);
      away.current ??= goingBack.current ?? { ...view.current };
      // On a large battlefield on a small phone that is nearer than the player can zoom in: its units are to be as large there.
      const k = Math.min(NEAREST, r / (S * fit));
      glideTo({ k, x: to.x - k * ((w - W * fit) / 2 + c.x * fit), y: to.y - k * ((h - H * fit) / 2 + c.y * fit) }, reduceMotion() ? 0 : NEAR_MS, settleDown, () => (toHex.current = false));
      toHex.current = true;
      return true;
    },
    [W, H, glideTo],
  );
  // Let go of: the map goes back to where it lay.
  const near = crowd ? crowd.hex : null;
  React.useEffect(() => {
    const home = away.current;
    if (near !== null || !home) return;
    away.current = null;
    glideTo(home, reduceMotion() ? 0 : NEAR_MS, settleDown, () => ((goingBack.current = null), (toHex.current = false)));
    goingBack.current = home;
    toHex.current = true;
  }, [near, glideTo]);

  /**
   * Glide on to a reserve beside the board, as to a hex that comes large: it comes to lie life-size under the piles and
   * beside the buttons, the right one at the right edge of the box and the left one at the left, with the board beside it.
   */
  const toBeside = React.useCallback(
    (side: Beside, ms: number) => {
      const [el, b] = [boxRef.current, besideOf(side)];
      if (!el || !b) return;
      const room = roomBeside(el);
      besideHome.current ??= swiped.current ?? { ...(goingBack.current ?? view.current) };
      swiped.current = null;
      const x = side === "right" ? box.current.w - room.right - BESIDE_PAD - b.k * (b.x + b.w) : BESIDE_PAD - b.k * b.x;
      glideTo({ k: b.k, x, y: room.top + BESIDE_PAD - b.k * b.y }, ms, settleDown, () => (toHex.current = false));
      toHex.current = true;
    },
    [besideOf, glideTo],
  );
  /** Glide back to where the map lay. */
  const fromBeside = React.useCallback(
    (home: View) => {
      glideTo(home, reduceMotion() ? 0 : NEAR_MS, settleDown, () => ((goingBack.current = null), (toHex.current = false)));
      goingBack.current = home;
      toHex.current = true;
    },
    [glideTo],
  );
  const besideAt = sup?.at ?? null;
  React.useEffect(() => {
    if (besideAt) return toBeside(besideAt, reduceMotion() ? 0 : NEAR_MS);
    const home = besideHome.current;
    besideHome.current = null;
    if (home) fromBeside(home);
  }, [besideAt, toBeside, fromBeside]);

  // Lay the reserves out for this box and what they hold; the map stays at the one it was brought to.
  const stacks = sup ? sup.stacks : -1;
  const layOut = React.useRef(() => {});
  layOut.current = () => {
    const [el, was] = [boxRef.current, layNow.current];
    const out = Math.round(margin.current.left);
    const next = el && stacks >= 0 ? layBeside(box.current.w, box.current.h, roomBeside(el, out), stacks, out) : null;
    if (next ? was && next.cols === was.cols && next.stack === was.stack && next.k === was.k && next.h === was.h && next.edge.left === was.edge.left && next.edge.right === was.edge.right && next.out === was.out && next.aside === was.aside : !was) return;
    layNow.current = next;
    setLay(next);
    if (next && besideHome.current && supNow.current?.at) toBeside(supNow.current.at, 0);
  };
  React.useLayoutEffect(() => layOut.current(), [stacks]);
  // What stands at the edges stands under the piles, which come and go with the battle (measured once they are laid out).
  const signs = !!sup?.edges;
  React.useEffect(() => {
    if (!signs) return;
    const frame = requestAnimationFrame(() => layOut.current());
    return () => cancelAnimationFrame(frame);
  });

  /** Let the map glide on after a quick swipe (speed in px per ms), slowing down, until it stops or meets its limits. */
  const glideOn = React.useCallback(
    (vx: number, vy: number) => {
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(64, Math.max(0, now - last));
        last = now;
        const v = view.current;
        const want = { k: v.k, x: v.x + vx * dt, y: v.y + vy * dt };
        const got = clamp(want);
        // Up against a limit, the map stops along that axis and slides on along the other.
        if (Math.abs(got.x - want.x) > 0.01) vx = 0;
        if (Math.abs(got.y - want.y) > 0.01) vy = 0;
        view.current = got;
        cancelAnimationFrame(frame.current);
        place();
        const slow = Math.exp(-dt / GLIDE_MS);
        vx *= slow;
        vy *= slow;
        glide.current = Math.hypot(vx, vy) > GLIDE_MIN ? requestAnimationFrame(step) : 0;
      };
      glide.current = requestAnimationFrame(step);
    },
    [clamp, place],
  );

  // The box changes size with the screen, the coach and the panels: keep the map placed.
  // Before the first paint, so that the map does not start in the middle and jump up from there.
  React.useLayoutEffect(() => {
    const el = boxRef.current!;
    const measure = () => {
      const stays = isWhole(view.current, raised.current);
      box.current = { w: el.clientWidth || 1, h: el.clientHeight || 1 };
      const [own, all] = [el.getBoundingClientRect(), el.closest(".md-main")?.getBoundingClientRect()];
      margin.current = all ? { left: Math.max(0, own.left - all.left), right: Math.max(0, all.right - own.right) } : { left: 0, right: 0 };
      raise.current();
      setView((v) => (stays ? wholeView(raised.current) : v));
      layOut.current();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // The piles too: at the end of a battle they go, and leave a phone on its side its map as large as it was.
    const piles = pilesOver(el);
    if (piles) ro.observe(piles);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(glide.current);
      window.clearTimeout(settle.current);
      window.clearTimeout(still.current);
    };
  }, [setView]);

  /** Screen point -> point in the box. */
  const inBox = (clientX: number, clientY: number) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };

  const zoomAt = React.useCallback(
    (px: number, py: number, factor: number) =>
      setView((v) => {
        const k = Math.min(4, Math.max(1, v.k * factor));
        return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
      }),
    [setView],
  );

  React.useEffect(() => {
    const el = boxRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      takeOver();
      const p = inBox(e.clientX, e.clientY);
      // Zoom as far as the wheel turns: a notch of a mouse wheel (about 100 px) zooms by about 1.2, a touchpad
      // in many small steps, and a pinch on a touchpad (a wheel with Ctrl held, in most browsers) as the fingers do.
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? box.current.h : 1);
      const factor = Math.exp(-px * (e.ctrlKey ? 0.01 : 0.0018));
      zoomAt(p.x, p.y, Math.min(2, Math.max(0.5, factor)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, takeOver]);

  // One set of gesture steps for every kind of input: a finger (touch events), a mouse or a pen (pointer events).
  /** A finger, mouse button or pen comes down at (x, y) at time t (ms). */
  const press = (id: number, x: number, y: number, t: number) => {
    // Gliding to a hex that comes large, the map goes on: the tap may be for a unit on that hex.
    const stopped = !toHex.current && stopGlide();
    measureFree();
    if (pointers.current.size === 0) {
      dragged.current = false;
      caught.current = stopped;
      travel.current = 0;
      down.current = { x, y };
      swiped.current = null;
      const at = inBox(x, y).x;
      grip.current = { at: besideHome.current ? (supNow.current?.at ?? null) : null, home: besideHome.current, edge: at < SWIPE_EDGE ? "left" : at > box.current.w - SWIPE_EDGE ? "right" : null, view: { ...view.current } };
    }
    pointers.current.set(id, { x, y });
    trail.current = pointers.current.size === 1 ? [{ t, x, y }] : [];
  };
  /** It moves; `capture` hands the rest of a mouse or pen drag to the map once it really drags. */
  const move = (id: number, x: number, y: number, t: number, capture?: () => void) => {
    const prev = pointers.current.get(id);
    if (!prev) return;
    const all = pointers.current;
    if (all.size === 1) {
      let dx = x - prev.x;
      let dy = y - prev.y;
      if (!dragged.current) {
        travel.current += Math.abs(dx) + Math.abs(dy);
        if (travel.current > 8) {
          dragged.current = true;
          // The map catches up with the finger: it moves the whole way from where the finger came down.
          dx = x - down.current.x;
          dy = y - down.current.y;
          capture?.();
          takeOver();
        }
      }
      if (dragged.current) {
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        const tr = trail.current;
        tr.push({ t, x, y });
        while (tr.length > 2 && t - tr[0].t > 150) tr.shift();
      }
    } else if (all.size === 2) {
      if (!dragged.current) takeOver();
      dragged.current = true;
      const [a, b] = [...all.entries()].map(([key, p]) => ({ key, ...p }));
      const o = a.key === id ? b : a;
      const before = Math.hypot(prev.x - o.x, prev.y - o.y);
      const after = Math.hypot(x - o.x, y - o.y);
      if (before > 0) {
        const mid = inBox((x + o.x) / 2, (y + o.y) / 2);
        zoomAt(mid.x, mid.y, after / before);
      }
    }
    all.set(id, { x, y });
  };
  /** It lifts (`up`), or the browser takes it away. */
  const release = (id: number, x: number, y: number, t: number, up: boolean) => {
    const all = pointers.current;
    if (!all.has(id)) return;
    const lastFinger = all.size === 1;
    all.delete(id);
    const tr = trail.current;
    trail.current = [];
    // A swipe throws the map: it glides on at the speed of the last tenth of a second of the drag,
    // if the finger was still moving when it let go (it moved in the last 80 ms).
    if (!lastFinger || !dragged.current || !up) return;
    const last = tr[tr.length - 1];
    if (!last || t - last.t > 80) return;
    const recent = tr.filter((s) => last.t - s.t <= 100);
    const [a, b] = [recent[0], last];
    if (recent.length < 2 || b.t - a.t < 8) return;
    let vx = (b.x - a.x) / (b.t - a.t);
    let vy = (b.y - a.y) / (b.t - a.t);
    const speed = Math.hypot(vx, vy);
    // A swipe along the table throws the map on: from the edge of the box to the reserve that lies past it, and from a
    // reserve the map was brought to back to where it lay.
    const [was, far] = [grip.current, x - down.current.x];
    if (supNow.current && layNow.current && speed >= SWIPE_FAST && Math.abs(far) >= SWIPE_FAR && Math.abs(vx) > 1.5 * Math.abs(vy)) {
      if (was.at && was.home && (was.at === "right") === far > 0) return fromBeside(was.home);
      const to = was.at ? null : was.edge === "right" && far < 0 ? "right" : was.edge === "left" && far > 0 ? "left" : null;
      if (to) {
        swiped.current = was.view;
        return supNow.current.go(to);
      }
    }
    if (reduceMotion() || speed <= GLIDE_MIN) return;
    if (speed > GLIDE_MAX) [vx, vy] = [(vx * GLIDE_MAX) / speed, (vy * GLIDE_MAX) / speed];
    glideOn(vx, vy);
  };
  const gesture = React.useRef({ press, move, release });
  gesture.current = { press, move, release };

  // Fingers go through touch events, which can stop the page from scrolling, zooming or selecting text under them:
  // the dependable way on every phone, iPhones included. A tap still becomes a click.
  React.useEffect(() => {
    const el = boxRef.current!;
    const each = (e: TouchEvent, f: (t: Touch) => void) => {
      for (let i = 0; i < e.changedTouches.length; i++) f(e.changedTouches[i]);
    };
    const onStart = (e: TouchEvent) => {
      if ((e.target as Element).closest?.(".md-zoom")) return;
      each(e, (t) => gesture.current.press(t.identifier, t.clientX, t.clientY, e.timeStamp));
    };
    const onMove = (e: TouchEvent) => {
      if (!pointers.current.size) return;
      if (e.cancelable) e.preventDefault();
      each(e, (t) => gesture.current.move(t.identifier, t.clientX, t.clientY, e.timeStamp));
    };
    const onEnd = (e: TouchEvent) => each(e, (t) => gesture.current.release(t.identifier, t.clientX, t.clientY, e.timeStamp, e.type === "touchend"));
    // Safari's own pinch zoom of the whole page.
    const noPageZoom = (e: Event) => e.preventDefault();
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    el.addEventListener("gesturestart", noPageZoom);
    el.addEventListener("gesturechange", noPageZoom);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.removeEventListener("gesturestart", noPageZoom);
      el.removeEventListener("gesturechange", noPageZoom);
    };
  }, []);

  // A mouse or a pen: pointer events (a finger's pointer events are left to the touch events above).
  const mouse = (e: React.PointerEvent) => e.pointerType !== "touch";
  const onPointerDown = (e: React.PointerEvent) => mouse(e) && press(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  const onPointerMove = (e: React.PointerEvent) => {
    if (!mouse(e)) return;
    const el = e.currentTarget as Element;
    move(e.pointerId, e.clientX, e.clientY, e.timeStamp, () => {
      // From here on the drag belongs to the map: the browser no longer looks up the shape under the pointer.
      // (Not before: a click must still reach the tile it lands on.)
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer is already gone */
      }
    });
  };
  const onPointerEnd = (e: React.PointerEvent) => mouse(e) && release(e.pointerId, e.clientX, e.clientY, e.timeStamp, e.type === "pointerup");
  const drags = { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onPointerLeave: onPointerEnd };
  /** The same for the table itself, where nothing lies on it: only what is meant for the box. */
  const own = (f: (e: React.PointerEvent) => void) => (e: React.PointerEvent) => e.target === e.currentTarget && f(e);

  const onClick = (e: React.MouseEvent) => {
    if (dragged.current || caught.current) return;
    const tile = (e.target as Element).closest?.("[data-hex]");
    tapRef.current(tile ? Number(tile.getAttribute("data-hex")) : null);
  };

  /**
   * Glide the map so that hexes lie in the open part of the box (above the panels slid up over it):
   * "fit" moves only as far as needed; "show" leaves hexes that are in sight where they are, and
   * brings the others in half a hex clear of the edge, so that the rest of the map moves as little as it can.
   * Along an axis where the whole map is in the open it never moves: that would only push the far side out of sight.
   * Waits two frames, so that a panel opening at the same moment is measured. Returns a cancel.
   */
  const slideTo = (hexes: number[], how: "fit" | "show") => {
    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        measureFree();
        const { w, h } = box.current;
        // A map on its way back from a hex brought near is taken to be there already.
        const v = goingBack.current ?? view.current;
        const fit = Math.min(w / W, h / H);
        const [ox, oy] = [(w - W * fit) / 2, (h - H * fit) / 2];
        const at = (x: number, y: number) => ({ x: v.x + v.k * (ox + x * fit), y: v.y + v.k * (oy + y * fit) });
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const hex of hexes) {
          const c = hexCenter(sc, hex);
          const a = at(c.x - S, c.y - S);
          const b = at(c.x + S, c.y + S);
          [left, top, right, bottom] = [Math.min(left, a.x), Math.min(top, a.y), Math.max(right, b.x), Math.max(bottom, b.y)];
        }
        const open = Math.max(60, Math.min(h, free.current));
        const PAD_OPEN = 6;
        // How far to move along one axis to bring [lo, hi] inside [from, to]; centred when it does not fit.
        const shift = (lo: number, hi: number, from: number, to: number) =>
          hi - lo > to - from ? (from + to) / 2 - (lo + hi) / 2 : lo < from ? from - lo : hi > to ? to - hi : 0;
        if (how === "show" && left >= PAD_OPEN && right <= w - PAD_OPEN && top >= PAD_OPEN && bottom <= open - PAD_OPEN) return;
        const m = how === "show" ? (bottom - top) / 2 : 0;
        const [first, last] = [at(0, 0), at(W, H)];
        const dx = first.x >= -1 && last.x <= w + 1 ? 0 : shift(left - m, right + m, PAD_OPEN, w - PAD_OPEN);
        let dy = first.y >= -1 && last.y <= open + 1 ? 0 : shift(top - m, bottom + m, PAD_OPEN, open - PAD_OPEN);
        // On a computer no further than its own edge: the other side goes out of sight for nothing.
        if (props.settles) dy = dy < 0 ? Math.max(dy, Math.min(0, open - last.y)) : Math.min(dy, Math.max(0, -first.y));
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        // From a reserve the map was brought to, it goes back later to where it lay before that.
        const home = leaveBeside();
        if (props.settles) rest.current ??= home ?? { ...v };
        glideTo(clamp({ k: v.k, x: v.x + dx, y: v.y + dy }), reduceMotion() ? 0 : 320, settleDown);
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  };

  // An attack: attacker and target slide out from under the message with the dice (and any panel, and the piles), with room for
  // the card that flies off. Zoomed in too far for both, the map zooms out as far as it must.
  const { clash } = props;
  React.useEffect(() => {
    // A map opened later leaves an old attack alone.
    if (!clash || performance.now() - clash.start > ATTACK_END * 1000) return;
    let second = 0;
    // Two frames on, so that the message and the panels are measured as they are now.
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const el = boxRef.current;
        if (!el || pointers.current.size) return;
        measureFree();
        const { w, h } = box.current;
        // A map on its way back from a hex brought near is taken to be there already.
        const back = goingBack.current;
        const v = back ?? view.current;
        const fit = Math.min(w / W, h / H);
        const [a, b] = [hexCenter(sc, clash.from), hexCenter(sc, clash.to)];
        // What must be in sight, in pixels of the layer at zoom 1.
        const [ox, oy] = [(w - W * fit) / 2, (h - H * fit) / 2];
        const left = ox + Math.min(a.x - S, b.x - clash.reach) * fit;
        const right = ox + Math.max(a.x + S, b.x + clash.reach) * fit;
        const top = oy + Math.min(a.y - S, b.y - CARD_ROOM) * fit;
        const bottom = oy + (Math.max(a.y, b.y) + S) * fit;
        const EDGE = 8;
        const low = Math.min(h, free.current, messageTop(el)) - EDGE;
        const high = Math.min(coveredTop(el) + EDGE, low - 60);
        // A map made smaller for an earlier attack grows back as far as this one allows.
        const k = Math.max(LEAST, Math.min(Math.max(1, v.k), (w - 2 * EDGE) / (right - left), (low - high) / (bottom - top)));
        // Where the map lies along one axis: at the new zoom round the middle of the attack, then no further than needed.
        const along = (pos: number, lo: number, hi: number, from: number, to: number) => {
          const at = pos + ((v.k - k) * (lo + hi)) / 2;
          const [p, q] = [at + k * lo, at + k * hi];
          return at + (q - p > to - from ? (from + to) / 2 - (p + q) / 2 : p < from ? from - p : q > to ? to - q : 0);
        };
        const goal = clamp({ k, x: along(v.x, left, right, EDGE, w - EDGE), y: along(v.y, top, bottom, high, low) }, LEAST);
        if (!back) stopGlide();
        if (Math.abs(goal.x - v.x) < 1 && Math.abs(goal.y - v.y) < 1 && goal.k === v.k) return;
        const home = leaveBeside();
        if (props.settles) rest.current ??= home ?? { ...v };
        glideTo(goal, reduceMotion() ? 0 : CLASH_MS, gentle);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
    // Only a new attack moves the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clash?.id]);

  // A card picked: the hex of its unit (the white ring) comes into the open part of the map, if it is out of sight or under a panel.
  React.useEffect(() => {
    if (!props.followFocus || focusHex === null || focusHex < 0) return;
    return slideTo([focusHex], "show");
    // Only a newly picked unit moves the map; a redraw does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusHex]);

  // The units to choose from (Lead) likewise, until one is chosen.
  const pickKey = targets.length ? "" : (props.picks ?? []).join(",");
  React.useEffect(() => {
    if (!pickKey) return;
    return slideTo(props.picks!, "fit");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickKey]);

  // Hexes to tap that lie under a panel (or off the box) slide into the open part of the map, once per new set.
  const targetKey = targets.join(",");
  React.useEffect(() => {
    if (!targetKey) return;
    return slideTo(targetKey.split(",").map(Number), "fit");
    // Only a new set of hexes to tap moves the map; a redraw of the same set does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  // A hex that is lifted out: its layer lies on it before it is drawn.
  React.useLayoutEffect(place);

  useSettle(props, () => {
    const home = rest.current;
    if (home && !pointers.current.size) glideTo(home, reduceMotion() ? 0 : 320, settleDown, () => (rest.current = null));
  });

  React.useEffect(() => {
    if (props.wholeAt === undefined) return;
    takeOver();
    setView(() => wholeView(raised.current));
  }, [props.wholeAt, takeOver]);

  // The map turned round: shown whole it stays whole, and otherwise what lay in the middle of the box stays there.
  const wasTurned = React.useRef(!!sc.turned);
  React.useLayoutEffect(() => {
    if (wasTurned.current === !!sc.turned) return;
    wasTurned.current = !!sc.turned;
    takeOver();
    const stays = isWhole(view.current, raised.current);
    raise.current();
    setView((v) => (stays ? wholeView(raised.current) : { k: v.k, x: box.current.w * (1 - v.k) - v.x, y: box.current.h * (1 - v.k) - v.y }));
  }, [sc.turned, takeOver, setView]);

  const centre = () => ({ x: box.current.w / 2, y: box.current.h / 2 });
  return (
    <div
      className="md-map"
      ref={boxRef}
      // Beside the drawing, once the map has been slid: a tap there is one beside the board, and a mouse drags the map from there too.
      onPointerDown={(e) => e.target === e.currentTarget && ((dragged.current = caught.current = false), onPointerDown(e))}
      onPointerMove={own(onPointerMove)}
      // (Let go of over anything in the box: what the drawing or a reserve has ended already ends once.)
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerLeave={onPointerEnd}
      onClick={(e) => e.target === e.currentTarget && onClick(e)}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        {...drags}
        onClick={onClick}
        role="img"
        aria-label="Battlefield map"
      >
        {/* Turned round, everything is drawn afresh: no unit glides across the map to its new place. */}
        <g key={sc.turned ? "south" : "north"} className="md-map-face">
        <Board sc={sc} />
        <Pennants sc={sc} flags={state.flags} raises={raises} />
        <Highlights sc={sc} targets={crowd ? targets.filter((h) => h !== crowd.hex) : targets} picks={props.picks} targetKind={targetKind} focusHex={focusHex} inspectHex={crowd ? null : inspectHex} chosenHex={crowd ? null : chosenHex} route={route} />
        {route && route.length > 1 && <Route sc={sc} route={route} part="line" />}
        {arrivals.length > 0 && <ReturnFx arrivals={arrivals} />}
        <Markers sc={sc} giants={!!state.reinforcements} moved={state.camps} layouts={layouts} paths={state.paths} aims={aims} lifted={crowd ? crowd.hex : null} />
        {props.trail && <Trail sc={sc} line={props.trail} />}
        {scene && <AttackFx scene={scene} part="under" />}
        <Tokens state={state} sc={sc} layouts={layouts} byHex={byHex} scene={scene} arrivals={arrivals} immune={props.immune} lifted={crowd ? crowd.hex : null} />
        {scene && <AttackFx scene={scene} part="over" />}
        {raises.length > 0 && <BannerFx banners={raises.map((r) => ({ ...r, ...hexCenter(sc, r.hex), value: sc.objectives[r.hex] }))} />}
        {route && route.length > 1 && <Route sc={sc} route={route} part="marks" />}
        </g>
      </svg>
      {scene && <HitFx scene={scene} box={boxRef} where={(i) => onMap(pointOf(cardArrives(scene, i)))} />}
      {sup &&
        lay &&
        BESIDES.map((side) => (
          <div
            key={side}
            className="md-beside"
            data-seat={side}
            ref={(el) => void (besideEls.current[side] = el)}
            style={{ width: lay.w, "--stack": `${lay.stack}px`, "--cols": lay.cols } as React.CSSProperties}
            {...drags}
            // A drag that began on a stack moved the map: it is no tap on that stack.
            // (A click without a pointer is the Enter key on a stack.)
            onClickCapture={(e) => e.detail > 0 && (dragged.current || caught.current) && (e.stopPropagation(), e.preventDefault())}
            // A tap on a reserve that lies in sight brings the map to it; one on a stack tells what that card does. While a hex
            // is large it is a tap beside that hex, as anywhere on the table.
            onClick={(e) => !(e.target as Element).closest("button") && (crowd ? onClick(e) : sup.at !== side && sup.go(side))}
          >
            {sup[side]}
          </div>
        ))}
      {sup?.edges && lay && (
        // A tap on one goes there; a finger or a mouse that comes down on one and moves on drags the map, as anywhere on it.
        <div className="md-edges" style={{ "--edge-y-left": `${lay.edge.left}px`, "--edge-y-right": `${lay.edge.right}px`, "--edge-left": `${-lay.out}px`, "--edge-right": `${lay.aside}px` } as React.CSSProperties} {...drags} onClickCapture={(e) => e.detail > 0 && (dragged.current || caught.current) && (e.stopPropagation(), e.preventDefault())}>
          {sup.edges.left}
          {sup.edges.right}
        </div>
      )}
      {crowd && <BigHex ref={liftRef} crowd={crowd} map={props} where={() => liftAt.current && pointOf(liftAt.current)} dragged={() => dragged.current || caught.current} bring={zoomsIn ? bringNear : undefined} />}
      {!props.still && <div className="md-zoom" data-tut="zoom">
        {props.toggle}
        <button className="md-zoom-step" onClick={() => (takeOver(), zoomAt(centre().x, centre().y, 1.4))} aria-label="Zoom in" title="Zoom in"><Sign of="plus" /></button>
        <button className="md-zoom-step" onClick={() => (takeOver(), zoomAt(centre().x, centre().y, 1 / 1.4))} aria-label="Zoom out" title="Zoom out"><Sign of="minus" /></button>
        <button onClick={() => (takeOver(), setView(() => wholeView(raised.current)))} aria-label="Show whole map" title="Show the whole map" disabled={whole}>
          <Sign of="whole" />
        </button>
      </div>}
    </div>
  );
}
