import * as React from "react";
import { CARDS, CardType, SIDES, SQUAD_COLORS, Side } from "../game/engine/data";
import { GlyphShape } from "../game/Glyph";
import type { Design } from "./look";

/**
 * The emblems of the cards, drawn anew in a 100x100 box. The subjects stay what they were (a shield and spear, a
 * drawn bow, an orc's head), in three tones: l the lit side, m the shaded side, d the cuts and holes.
 */
const star = (cx: number, cy: number, r: number, inner: number, n = 8) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const q = i % 2 ? inner : r;
    return `${(cx + Math.cos(a) * q).toFixed(1)},${(cy + Math.sin(a) * q).toFixed(1)}`;
  }).join(" ");
const Mirror = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 100 0)">{children}</g>
  </>
);

const Spearmen = () => (
  <>
    <g transform="rotate(40 50 50)">
      <path className="m" d="M47.5 14h5v92h-5z" />
      <path className="l" d="M50-14l10 21-6 11h-8l-6-11z" />
      <path className="m" d="M50-14l10 21-6 11h-4z" />
      <path className="l" d="M45.5 18h9v5h-9z" />
    </g>
    <path className="l" d="M12 30q24 8 48 0v26c0 20-12 31-24 38-12-7-24-18-24-38z" />
    <path className="m" d="M36 34q12 0 24-4v26c0 20-12 31-24 38z" />
    <polygon className="d" points={star(36, 58, 16, 6)} />
  </>
);
const Boot = () => (
  <>
    <path className="l" d="M0-25c10 0 14 11 12 23-1 8-4 12-12 12s-11-4-12-12c-2-12 2-23 12-23z" />
    <path className="l" d="M-9 14H9v8c0 6-4 9-9 9s-9-3-9-9z" />
    <path className="cut" d="M-8-14L0-9l8-5M-9-5l9 5 9-5" />
  </>
);
const Rangers = () => (
  <>
    <g transform="translate(29 65) rotate(-9) scale(1.12)">
      <Boot />
    </g>
    <g transform="translate(70 35) rotate(9) scale(1.12)">
      <Boot />
    </g>
  </>
);
const Archers = () => (
  <>
    <path className="string" d="M34 6L16 50l18 44" />
    <path className="bow" d="M27 3c5 7 8 6 14 10 14 8 24 21 24 37S55 79 41 87c-6 4-9 3-14 10" />
    <path className="m" d="M60 40h9v20h-9z" />
    <path className="m" d="M18 47.8h64v4.4H18z" />
    <path className="l" d="M99 50L80 40l4 10-4 10z" />
    <path className="l" d="M28 50l-8-9H5l7 9-7 9h15z" />
  </>
);
const Wizard = () => (
  <>
    <path className="l" d="M19 76c13-18 16-44 33-62 9-9 24-7 32 5-9-3-16 1-16 9 1 18 6 34 14 48z" />
    <path className="m" d="M84 19c-9-3-16 1-16 9 1 18 6 34 14 48H62c3-22-3-40 2-55 4-7 14-7 20-2z" />
    <path className="l" d="M1 80c12-11 25-8 49-6 24-2 37-5 49 6-14 17-84 17-98 0z" />
    <path className="d" d="M21 71c18 8 40 8 58 0l3 6c-20 9-44 9-64 0z" />
    <polygon className="d" points={star(49, 48, 11, 4.4, 5)} />
  </>
);
const Trebuchet = () => (
  <>
    <path className="l" d="M6 88h88v7H6z" />
    <path className="beam" d="M27 89l23-50 23 50" />
    <path className="m" d="M36 68h28v5H36z" />
    <path className="arm" d="M20 57L84 9" />
    <path className="m" d="M6 53h27v25H6z" />
    <path className="cut" d="M6 61h27M6 70h27" />
    <path className="string" d="M84 9c8 8 9 16 5 24" />
    <circle className="l" cx="87" cy="39" r="8.5" />
    <circle className="d" cx="50" cy="35" r="4.5" />
  </>
);
const King = () => (
  <>
    <path className="l" d="M13 78L7 32l23 18 20-34 20 34 23-18-6 46z" />
    <path className="m" d="M50 16l20 34-20 14zM93 32l-6 46H72l-2-28zM30 50L7 32l14 32z" />
    <circle className="l" cx="7" cy="28" r="6.5" />
    <circle className="l" cx="50" cy="11" r="8" />
    <circle className="l" cx="93" cy="28" r="6.5" />
    <path className="l" d="M12 76h76v15H12z" />
    <path className="d" d="M50 77l7 6.5-7 6.5-7-6.5zM28 78.500l5 5-5 5-5-5zM72 78.500l5 5-5 5-5-5z" />
  </>
);
const Marshal = () => (
  <>
    <path className="l" d="M50-3l10 15v52H40V12z" />
    <path className="m" d="M50-3l10 15v52H50z" />
    <path className="cut" d="M50 16v42" />
    <path className="d" d="M45 70h10v20H45z" />
    <path className="l" d="M44 76h12v4H44zM44 84h12v4H44z" />
    <path className="l" d="M17 58c10 5 56 5 66 0l3 11c-13 6-59 6-72 0z" />
    <circle className="l" cx="50" cy="95" r="7.500" />
  </>
);
const Pole = () => (
  <>
    <path className="m" d="M13 6h6v94h-6z" />
    <path className="l" d="M16-6l7 9-7 9-7-9z" />
  </>
);
const Herald = () => (
  <>
    <Pole />
    <path className="l" d="M19 13c14-6 26 6 40 2 12-3 24-4 36-1L81 38l14 24c-12-3-24-2-36 1-14 4-26-8-40-2z" />
    <path className="m" d="M19 13c5-2 10-2 15-1v48c-5-1-10-1-15 1z" />
    <polygon className="d" points={star(58, 38, 15, 5.5)} />
  </>
);
const Dread = () => (
  <>
    <path className="m" d="M31 80h38v11c-8 6-30 6-38 0z" />
    <path className="l" d="M50 6C23 6 10 24 10 46c0 14 7 22 17 26l2 12h42l2-12c10-4 17-12 17-26C90 24 77 6 50 6z" />
    <path className="m" d="M58 6.500C79 9 90 26 90 46c0 14-7 22-17 26l-2 12H60c14-22 14-54-2-77.500z" />
    <Mirror>
      <path className="d" d="M20 45c4-8 20-7 25 5-1 12-19 16-24 7-2-4-2-8-1-12z" />
    </Mirror>
    <path className="d" d="M50 56l-7 13h14z" />
    <path className="cut" d="M39 75v10M46.500 76v10M53.500 76v10M61 75v10" />
  </>
);
const Orc = () => (
  <>
    <Mirror>
      <path className="l" d="M27 35L-1 22c1 21 9 34 27 40z" />
      <path className="m" d="M23 43L8 34c3 10 8 15 16 18z" />
    </Mirror>
    <path className="l" d="M24 32h52c4 18 1 28 1 38 0 17-13 26-27 26s-27-9-27-26c0-10-3-20 1-38z" />
    <Mirror>
      <path className="d" d="M29 43l17 10c-3 9-16 7-17-10z" />
    </Mirror>
    <path className="d" d="M29 73q21-10 42 0c-2 11-9 15-21 15s-19-4-21-15z" />
    <Mirror>
      <path className="l" d="M33 82l-2-23 11 20z" />
    </Mirror>
    <path className="m" d="M22 38C20 14 34 4 50 4s30 10 28 34L56 34v25l-6 7-6-7V34z" />
    <path className="l" d="M50-7l6 14v12H44V7z" />
  </>
);
const WargRiders = () => (
  <>
    <path className="m" d="M45 60h10v40H45z" />
    <path className="l" d="M50-3l31 48-16-5 7 19-16-6-6 12-6-12-16 6 7-19-16 5z" />
    <path className="m" d="M50-3l31 48-16-5 7 19-16-6-6 12z" />
    <path className="l" d="M42 68h16v5H42zM42 77h16v5H42z" />
  </>
);
const GreatOrcs = () => (
  <>
    <path className="string" d="M6 47l44 17 44-17" />
    <path className="m" d="M43 24h14v68c0 7-14 7-14 0z" />
    <path className="bow" d="M4 48c4-6 4-10 9-16 17-17 57-17 74 0 5 6 5 10 9 16" />
    <path className="l" d="M48 10h4v54h-4z" />
    <path className="l" d="M50-7l9 21H41z" />
    <path className="d" d="M46 72h8v12h-8z" />
  </>
);
const Wraith = () => (
  <>
    <path className="l" d="M50 2C27 2 20 22 19 46L4 97l20-10 12 11 14-11 14 11 12-11 20 10-15-51C80 22 73 2 50 2z" />
    <path className="m" d="M50 2c23 0 30 20 31 44l15 51-20-10-12 11-14-11z" />
    <path className="d" d="M50 19c-14 0-20 11-19 27l6 24 13 11 13-11 6-24c1-16-5-27-19-27z" />
    <Mirror>
      <path className="eye" d="M36 42l11 6c-3 5-10 3-11-6z" />
    </Mirror>
  </>
);
const Catapult = () => (
  <>
    <path className="beam" d="M42 76l24-34v34" />
    <path className="arm" d="M27 72l44-44" />
    <path className="l" d="M58 27c6 14 24 14 32 0z" />
    <path className="l" d="M75 25C58 17 70 4 70-7c14 6 25 20 14 32z" />
    <path className="d" d="M76 25c-6-5-1-10 0-15 6 5 7 11 3 15z" />
    <path className="l" d="M5 72h90v9H5z" />
    <circle className="l" cx="22" cy="86" r="13" />
    <circle className="l" cx="78" cy="86" r="13" />
    <path className="cut" d="M22 77v18M13 86h18M78 77v18M69 86h18" />
  </>
);
const DarkLord = () => (
  <>
    <path className="l" d="M14 78L6 32l18 22 5-44 13 38 8-51 8 51 13-38 5 44 18-22-8 46z" />
    <path className="m" d="M50-3l8 51-8 6zM71 10l5 44-10 2zM94 32l-8 46H76V54zM29 10l13 38-6 6z" />
    <path className="l" d="M11 76h78l-3 16H14z" />
    <path className="d" d="M29 72c10-14 32-14 42 0-10 14-32 14-42 0z" />
    <path className="l" d="M50 62c5 6 5 14 0 20-5-6-5-14 0-20z" />
  </>
);
const Warlord = () => (
  <>
    <Mirror>
      <path className="l" d="M31 40C7 40-6 22 3-4c5 18 15 24 33 25z" />
    </Mirror>
    <path className="l" d="M24 50c0-24 11-34 26-34s26 10 26 34v44L62 82l-4-20H42l-4 20-14 12z" />
    <path className="m" d="M50 16c15 0 26 10 26 34v44L62 82l-4-20h-8z" />
    <Mirror>
      <path className="d" d="M29 50l17 8v8l-15-4z" />
    </Mirror>
    <path className="l" d="M46 8h8v66l-4 6-4-6z" />
  </>
);
const Taskmaster = () => (
  <>
    <Pole />
    <path className="l" d="M19 12h76l-3 40-10-9-6 25-12-17-10 24-11-26-12 18-12-19z" />
    <path className="m" d="M19 12h13v50l-1 5-12-19z" />
    <path className="d" d="M39 32c9-13 31-13 40 0-9 13-31 13-40 0z" />
    <path className="l" d="M59 23c4 6 4 12 0 18-4-6-4-12 0-18z" />
  </>
);

type Draw = () => React.ReactElement;
const ART: Record<string, [Draw, Draw]> = {
  rifles: [Spearmen, Orc],
  pathfinder: [Rangers, WargRiders],
  heavy: [Archers, GreatOrcs],
  marksman: [Wizard, Wraith],
  mortar: [Trebuchet, Catapult],
  major: [King, DarkLord],
  captain: [Marshal, Warlord],
  adjutant: [Herald, Taskmaster],
  static: [Dread, Dread],
};
const drawing = (type: CardType, side: Side): Draw | null => {
  const key = type.startsWith("adjutant") ? "adjutant" : (CARDS[type].kind ?? type);
  return ART[key]?.[side] ?? null;
};
/** The new emblem; a giant keeps today's until the design is chosen. */
export function Emblem({ type, side }: { type: CardType; side: Side }) {
  const D = drawing(type, side);
  return D ? (
    <D />
  ) : (
    <g transform="scale(4.17)" className="old">
      <GlyphShape type={type} side={side} noTag />
    </g>
  );
}

/** Rays cut into the ground, out from the emblem. */
const Rays = () => (
  <path
    className="bg2"
    d={Array.from({ length: 28 }, (_, i) => {
      const p = (a: number, r: number) => `${(60 + Math.cos(a) * r).toFixed(1)} ${(72 + Math.sin(a) * r).toFixed(1)}`;
      const a = (i / 28) * Math.PI * 2;
      const w = i % 2 ? 0.03 : 0.055;
      return `M${p(a, i % 2 ? 50 : 42)}L${p(a - w, 120)}L${p(a + w, 120)}z`;
    }).join("")}
  />
);
const pine = (x: number, y: number, h: number) => `M${x} ${y - h}l${h * 0.2} ${h * 0.42}h-${h * 0.07}l${h * 0.17} ${h * 0.58}h-${h * 0.6}l${h * 0.17}-${h * 0.58}h-${h * 0.07}z`;
/** A land behind the emblem: round hills and pines for the Alliance, bare peaks for the Shadow. */
function Land({ side, dead }: { side: Side; dead: boolean }) {
  return (
    <>
      <circle className="sun" cx="60" cy="80" r="46" />
      {side === 0 && !dead ? (
        <>
          <path className="bg2" d="M-10 98C14 78 34 84 52 94s44-22 78-6v52H-10z" />
          <path className="bg3" d={`M-10 116c30-14 62-10 140-4v28H-10z${[4, 14, 24, 100, 110, 119].map((x, i) => pine(x, 118, [30, 40, 26, 28, 42, 32][i])).join("")}`} />
        </>
      ) : (
        <>
          <path className="bg2" d="M-10 112L10 66l12 20 12-14 18 28 16-22 14 14 18-34 14 26 16-14v70H-10z" />
          <path className="bg3" d="M-10 118l16-8 12 6 20-9 22 8 24-6 20 6 26-8v33H-10z" />
        </>
      )}
    </>
  );
}
/** The field of the card tells the company: A pales, B bends, C chevrons; a commander's is strewn with lozenges. */
function Field({ squad, command, dead }: { squad?: string; command: boolean; dead: boolean }) {
  if (dead) return <path className="bg2" d="M-10 65h140v75H-10z" />;
  if (command)
    return <path className="bg2" d={Array.from({ length: 48 }, (_, i) => `M${(i % 8) * 20 - 10 + (Math.floor(i / 8) % 2) * 10} ${Math.floor(i / 8) * 26 - 13}l10 13-10 13-10-13z`).join("")} />;
  if (squad === "A") return <path className="bg2" d="M0 0h20v130H0zM40 0h20v130H40zM80 0h20v130H80z" />;
  if (squad === "B") return <path className="bg2" d={[-2, -1, 0, 1, 2].map((i) => `M${i * 48 - 10} 140L${i * 48 + 130} 0h24L${i * 48 + 14} 140z`).join("")} />;
  if (squad === "C") return <path className="bg2" d={[-1, 0, 1, 2, 3].map((i) => `M-10 ${i * 44 + 52}L60 ${i * 44 - 4}l70 56v22L60 ${i * 44 + 18}-10 ${i * 44 + 74}z`).join("")} />;
  return <path className="bg2" d="M60-10h80v150H60z" />;
}

/** The picture on a card, from edge to edge; `design` for the page that shows them side by side. */
export function CardArt({ type, side, design, color, noTag }: { type: CardType; side: Side; design?: Design; color?: string; noTag?: boolean }) {
  const d = design ?? "vlak";
  const def = CARDS[type];
  const dead = type === "static";
  const command = !dead && !def.kind;
  const ground = { "--c": color ?? (dead ? "#4f4b45" : SIDES[side].color) } as React.CSSProperties;
  return (
    // The ground fills the card; the emblem stays below the initiative at every size, the company beside it.
    <span className={noTag ? "ca-wrap ca-alone" : "ca-wrap"} aria-hidden="true">
    <svg
      className={`ca ca-${d}${command ? " ca-command" : ""}`}
      viewBox="0 0 120 130"
      preserveAspectRatio={d === "houtsnede" ? "none" : "xMidYMid slice"}
      aria-hidden="true"
      style={ground}
    >
      <path className="bg" d="M-60-60h240v250H-60z" />
      {d === "houtsnede" && <Rays />}
      {d === "landschap" && <Land side={side} dead={dead} />}
      {d === "wapen" && <Field squad={def.squad} command={command} dead={dead} />}
    </svg>
    <svg className={`ca ca-${d}${command ? " ca-command" : ""} ca-emb`} viewBox="0 0 103 103" style={ground}>
        {d === "houtsnede" && (
          <g className="ca-shadow" transform="translate(4 4)">
            <Emblem type={type} side={side} />
          </g>
        )}
        <g className="ca-emblem">
          <Emblem type={type} side={side} />
        </g>
    </svg>
    {def.squad && !noTag && (
      <i className="ca-squad" style={{ background: SQUAD_COLORS[def.squad] }}>
        {def.squad}
      </i>
    )}
    </span>
  );
}
