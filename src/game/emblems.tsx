import * as React from "react";
import { CARDS, CardType, Side } from "./engine/data";

/**
 * The emblems of the units and cards, drawn in a 100x100 box. Each side has its own per unit kind: the Alliance a
 * shield and spear, the Shadow an orc's head, and so on. An emblem has one color, `currentColor`, in three tones:
 * the lit side, the shaded side (the color thinned) and the cuts, through which the ground shows. So it fits on
 * every ground: a card, a counter, a chip in the side's color, light or dark.
 */
type Tone = React.SVGProps<SVGPathElement> & React.SVGProps<SVGCircleElement> & React.SVGProps<SVGPolygonElement> & React.SVGProps<SVGEllipseElement>;
interface Tones {
  /** The lit side, the shaded side, and the cuts. */
  l: Tone;
  m: Tone;
  d: Tone;
  /** Lines: limbs, a bow's stave, beams, strings; and cut lines. */
  arm: Tone;
  bow: Tone;
  beam: Tone;
  string: Tone;
  cut: Tone;
}
const tones = (lit: string, shaded: string, cut: string): Tones => {
  const line = (stroke: string, strokeWidth: number) => ({ fill: "none", stroke, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" }) as const;
  return {
    l: { fill: lit },
    m: { fill: shaded },
    d: { fill: cut },
    arm: line(lit, 9),
    bow: line(lit, 9),
    beam: { ...line(lit, 7), strokeLinecap: "butt" },
    string: line(lit, 5),
    cut: line(cut, 4.5),
  };
};
/** In a mask: white shows the color whole, grey thins it, black leaves the ground. */
const CARVED = tones("#fff", "#b4b4b4", "#000");
/** In one tone, for the smallest marks on the map. */
const FLAT = tones("currentColor", "currentColor", "none");

type Drawn = { t: Tones };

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

const Spearmen = ({ t }: Drawn) => (
  <>
    <g transform="rotate(40 50 50)">
      <path {...t.m} d="M47.5 14h5v92h-5z" />
      <path {...t.l} d="M50-14l10 21-6 11h-8l-6-11z" />
      <path {...t.m} d="M50-14l10 21-6 11h-4z" />
      <path {...t.l} d="M45.5 18h9v5h-9z" />
    </g>
    <path {...t.l} d="M12 30q24 8 48 0v26c0 20-12 31-24 38-12-7-24-18-24-38z" />
    <path {...t.m} d="M36 34q12 0 24-4v26c0 20-12 31-24 38z" />
    <polygon {...t.d} points={star(36, 58, 16, 6)} />
  </>
);
const Boot = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M0-25c10 0 14 11 12 23-1 8-4 12-12 12s-11-4-12-12c-2-12 2-23 12-23z" />
    <path {...t.l} d="M-9 14H9v8c0 6-4 9-9 9s-9-3-9-9z" />
    <path {...t.cut} d="M-8-14L0-9l8-5M-9-5l9 5 9-5" />
  </>
);
const Rangers = ({ t }: Drawn) => (
  <>
    <g transform="translate(29 65) rotate(-9) scale(1.12)">
      <Boot t={t} />
    </g>
    <g transform="translate(70 35) rotate(9) scale(1.12)">
      <Boot t={t} />
    </g>
  </>
);
const Archers = ({ t }: Drawn) => (
  <>
    <path {...t.string} d="M34 6L16 50l18 44" />
    <path {...t.bow} d="M27 3c5 7 8 6 14 10 14 8 24 21 24 37S55 79 41 87c-6 4-9 3-14 10" />
        <path {...t.l} d="M18 47h64v6H18z" />
    <path {...t.l} d="M99 50L80 40l4 10-4 10z" />
    <path {...t.l} d="M28 50l-8-9H5l7 9-7 9h15z" />
  </>
);
const Wizard = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M19 76c13-18 16-44 33-62 9-9 24-7 32 5-9-3-16 1-16 9 1 18 6 34 14 48z" />
    <path {...t.m} d="M84 19c-9-3-16 1-16 9 1 18 6 34 14 48H62c3-22-3-40 2-55 4-7 14-7 20-2z" />
    <path {...t.l} d="M1 80c12-11 25-8 49-6 24-2 37-5 49 6-14 17-84 17-98 0z" />
    <path {...t.d} d="M21 71c18 8 40 8 58 0l3 6c-20 9-44 9-64 0z" />
    <polygon {...t.d} points={star(49, 48, 11, 4.4, 5)} />
  </>
);
const Trebuchet = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M6 88h88v7H6z" />
    <path {...t.beam} d="M27 89l23-50 23 50" />
    <path {...t.m} d="M36 68h28v5H36z" />
    <path {...t.arm} d="M20 57L84 9" />
    <path {...t.l} d="M6 53h27v25H6z" />
    <path {...t.m} d="M20 53h13v25H20z" />
    <path {...t.string} d="M84 9c8 8 9 16 5 24" />
    <circle {...t.l} cx="87" cy="39" r="8.5" />
    <circle {...t.d} cx="50" cy="35" r="4.5" />
  </>
);
const King = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M13 78L7 32l23 18 20-34 20 34 23-18-6 46z" />
    <path {...t.m} d="M50 16l20 34-20 14zM93 32l-6 46H72l-2-28zM30 50L7 32l14 32z" />
    <circle {...t.l} cx="7" cy="28" r="6.5" />
    <circle {...t.l} cx="50" cy="11" r="8" />
    <circle {...t.l} cx="93" cy="28" r="6.5" />
    <path {...t.l} d="M12 76h76v15H12z" />
    <path {...t.d} d="M50 77l7 6.5-7 6.5-7-6.5zM28 78.5l5 5-5 5-5-5zM72 78.5l5 5-5 5-5-5z" />
  </>
);
const Marshal = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50-3l10 15v52H40V12z" />
    <path {...t.m} d="M50-3l10 15v52H50z" />
    <path {...t.cut} d="M50 16v42" />
    <path {...t.d} d="M45 70h10v20H45z" />
    <path {...t.l} d="M44 76h12v4H44zM44 84h12v4H44z" />
    <path {...t.l} d="M17 58c10 5 56 5 66 0l3 11c-13 6-59 6-72 0z" />
    <circle {...t.l} cx="50" cy="95" r="7.5" />
  </>
);
const Pole = ({ t }: Drawn) => (
  <>
    <path {...t.m} d="M13 6h6v94h-6z" />
    <path {...t.l} d="M16-6l7 9-7 9-7-9z" />
  </>
);
const Herald = ({ t }: Drawn) => (
  <>
    <Pole t={t} />
    <path {...t.l} d="M19 13c14-6 26 6 40 2 12-3 24-4 36-1L81 38l14 24c-12-3-24-2-36 1-14 4-26-8-40-2z" />
    <path {...t.m} d="M19 13c5-2 10-2 15-1v48c-5-1-10-1-15 1z" />
    <polygon {...t.d} points={star(58, 38, 15, 5.5)} />
  </>
);
const Dread = ({ t }: Drawn) => (
  <>
    <path {...t.m} d="M31 80h38v11c-8 6-30 6-38 0z" />
    <path {...t.l} d="M50 6C23 6 10 24 10 46c0 14 7 22 17 26l2 12h42l2-12c10-4 17-12 17-26C90 24 77 6 50 6z" />
    <path {...t.m} d="M58 6.5C79 9 90 26 90 46c0 14-7 22-17 26l-2 12H60c14-22 14-54-2-77.5z" />
    <Mirror>
      <path {...t.d} d="M20 45c4-8 20-7 25 5-1 12-19 16-24 7-2-4-2-8-1-12z" />
    </Mirror>
    <path {...t.d} d="M50 56l-7 13h14z" />
    <path {...t.cut} d="M39 75v10M46.5 76v10M53.5 76v10M61 75v10" />
  </>
);
const Orc = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.l} d="M27 35L-1 22c1 21 9 34 27 40z" />
      <path {...t.m} d="M23 43L8 34c3 10 8 15 16 18z" />
    </Mirror>
    <path {...t.l} d="M24 32h52c4 18 1 28 1 38 0 17-13 26-27 26s-27-9-27-26c0-10-3-20 1-38z" />
    <Mirror>
      <path {...t.d} d="M29 43l17 10c-3 9-16 7-17-10z" />
    </Mirror>
    <path {...t.d} d="M29 73q21-10 42 0c-2 11-9 15-21 15s-19-4-21-15z" />
    <Mirror>
      <path {...t.l} d="M33 82l-2-23 11 20z" />
    </Mirror>
    <path {...t.m} d="M22 38C20 14 34 4 50 4s30 10 28 34L56 34v25l-6 7-6-7V34z" />
    <path {...t.l} d="M50-7l6 14v12H44V7z" />
  </>
);
const WargRiders = ({ t }: Drawn) => (
  <>
    <path {...t.m} d="M45 60h10v40H45z" />
    <path {...t.l} d="M50-3l31 48-16-5 7 19-16-6-6 12-6-12-16 6 7-19-16 5z" />
    <path {...t.m} d="M50-3l31 48-16-5 7 19-16-6-6 12z" />
    <path {...t.l} d="M42 68h16v5H42zM42 77h16v5H42z" />
  </>
);
const GreatOrcs = ({ t }: Drawn) => (
  <>
    <path {...t.string} d="M6 47l44 17 44-17" />
    <path {...t.m} d="M43 24h14v68c0 7-14 7-14 0z" />
    <path {...t.bow} d="M4 48c4-6 4-10 9-16 17-17 57-17 74 0 5 6 5 10 9 16" />
    <path {...t.l} d="M43 10h14v18H43zM43 24h7v72c-4 0-7-1-7-4z" />
    <path {...t.l} d="M50-7l9 21H41z" />
    <path {...t.d} d="M46 72h8v12h-8z" />
  </>
);
const Wraith = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50 2C27 2 20 22 19 46L4 97l20-10 12 11 14-11 14 11 12-11 20 10-15-51C80 22 73 2 50 2z" />
    <path {...t.m} d="M50 2c23 0 30 20 31 44l15 51-20-10-12 11-14-11z" />
    <path {...t.d} d="M50 19c-14 0-20 11-19 27l6 24 13 11 13-11 6-24c1-16-5-27-19-27z" />
    <Mirror>
      <path {...t.l} d="M34 40l14 8c-3 7-13 4-14-8z" />
    </Mirror>
  </>
);
const Catapult = ({ t }: Drawn) => (
  <>
    <path {...t.beam} d="M42 76l24-34v34" />
    <path {...t.arm} d="M27 72l44-44" />
    <path {...t.l} d="M58 27c6 14 24 14 32 0z" />
    <path {...t.l} d="M75 25C58 17 70 4 70-7c14 6 25 20 14 32z" />
    <path {...t.d} d="M76 25c-6-5-1-10 0-15 6 5 7 11 3 15z" />
    <path {...t.l} d="M5 72h90v9H5z" />
    <circle {...t.l} cx="22" cy="86" r="13" />
    <circle {...t.l} cx="78" cy="86" r="13" />
    <path {...t.cut} d="M22 77v18M13 86h18M78 77v18M69 86h18" />
  </>
);
const DarkLord = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M14 78L6 32l18 22 5-44 13 38 8-51 8 51 13-38 5 44 18-22-8 46z" />
    <path {...t.m} d="M50-3l8 51-8 6zM71 10l5 44-10 2zM94 32l-8 46H76V54zM29 10l13 38-6 6z" />
    <path {...t.l} d="M11 76h78l-3 16H14z" />
    <path {...t.d} d="M29 72c10-14 32-14 42 0-10 14-32 14-42 0z" />
    <path {...t.l} d="M50 62c5 6 5 14 0 20-5-6-5-14 0-20z" />
  </>
);
const Warlord = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.l} d="M31 40C7 40-6 22 3-4c5 18 15 24 33 25z" />
    </Mirror>
    <path {...t.l} d="M24 50c0-24 11-34 26-34s26 10 26 34v44L62 82l-4-20H42l-4 20-14 12z" />
    <path {...t.m} d="M50 16c15 0 26 10 26 34v44L62 82l-4-20h-8z" />
    <Mirror>
      <path {...t.d} d="M29 50l17 8v8l-15-4z" />
    </Mirror>
    <path {...t.l} d="M46 8h8v66l-4 6-4-6z" />
  </>
);
const Taskmaster = ({ t }: Drawn) => (
  <>
    <Pole t={t} />
    <path {...t.l} d="M19 12h76l-3 40-10-9-6 25-12-17-10 24-11-26-12 18-12-19z" />
    <path {...t.m} d="M19 12h13v50l-1 5-12-19z" />
    <path {...t.d} d="M39 32c9-13 31-13 40 0-9 13-31 13-40 0z" />
    <path {...t.l} d="M59 23c4 6 4 12 0 18-4-6-4-12 0-18z" />
  </>
);


/* The giants: Ents grown from wood, trolls of flesh, iron and stone. */
const EntTrunk = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.arm} d="M33 62L11 67 6 85" />
    </Mirror>
    <path {...t.l} d="M33 46h34l3 24 14 30H61L50 82 39 100H16l14-30z" />
    <path {...t.m} d="M50 46h17l3 24 14 30H61L50 82z" />
    <path {...t.d} d="M31 45h38v5H31z" />
    <circle {...t.d} cx="42" cy="59" r="4.6" />
    <circle {...t.d} cx="58" cy="59" r="4.6" />
    <path {...t.d} d="M41 69h18v5H41z" />
  </>
);
const YoungEnt = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.arm} d="M42 55L20 46 13 26" />
      <path {...t.l} d="M13 28C5 23 4 14 9 5c8 6 9 15 4 23z" />
      <path {...t.l} d="M31 8c11 1 16 12 13 25-12-1-18-13-13-25z" />
    </Mirror>
    <path {...t.l} d="M50-4c11 8 12 24 0 36-12-12-11-28 0-36z" />
    <path {...t.l} d="M39 34h22l3 28 14 37H62L50 76 38 99H22l14-37z" />
    <path {...t.m} d="M50 34h11l3 28 14 37H62L50 76z" />
    <circle {...t.d} cx="44.5" cy="47" r="3.8" />
    <circle {...t.d} cx="55.5" cy="47" r="3.8" />
    <path {...t.d} d="M44 57h12v4H44z" />
  </>
);
const OakEnt = ({ t }: Drawn) => (
  <>
    <EntTrunk t={t} />
    <path {...t.l} d="M50-3c10 0 18 5 21 12 12-1 21 6 22 16 6 6 5 17-3 21H10C2 42 1 31 7 25 8 15 17 8 29 9 32 2 40-3 50-3z" />
    <path {...t.m} d="M93 25c6 6 5 17-3 21H36c24-2 44-8 57-21z" />
    <path {...t.cut} d="M22 27c3-6 10-8 15-4M50 18c4-5 12-5 15 1" />
  </>
);
const AshEnt = ({ t }: Drawn) => (
  <>
    <EntTrunk t={t} />
    <path {...t.l} d="M50-7l16 20h-8l17 16H65l16 17H19l16-17H25l17-16h-8z" />
    <path {...t.m} d="M50-7l16 20h-8l17 16H65l16 17H50z" />
  </>
);
const EntElder = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M46.5 76h7v24h-7z" />
    <path {...t.l} d="M50-4c30 17 42 49 23 74-6 8-14 12-23 13-9-1-17-5-23-13C8 45 20 13 50-4z" />
    <path {...t.m} d="M50-4c30 17 42 49 23 74-6 8-14 12-23 13z" />
    <path {...t.cut} d="M50 16v68M50 37l15-13M50 37L35 24M50 58l18-15M50 58L32 43" />
  </>
);
const Olog = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.l} d="M36 22C19 22 9 12 9-5c7 11 15 14 28 14z" />
    </Mirror>
    <path {...t.l} d="M28 37h44c16 2 25 13 25 28l1 23H82l-2-17-4 2 3 27H58L50 86 42 100H21l3-27-4-2-2 17H2l1-23c0-15 9-26 25-28z" />
    <path {...t.m} d="M50 37h22c16 2 25 13 25 28l1 23H82l-2-17-4 2 3 27H58L50 86z" />
    <path {...t.cut} d="M31 39l19 28 19-28" />
    <path {...t.l} d="M31 33V20C31 8 39 1 50 1s19 7 19 19v13z" />
    <path {...t.m} d="M50 1c11 0 19 7 19 19v13H50z" />
    <Mirror>
      <path {...t.d} d="M36 17h11v7H36z" />
    </Mirror>
  </>
);
const CaveTroll = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50 21c25 0 39 10 43 29l6 46H80l-4-30-4 5 3 29H57L50 83 43 100H25l3-29-4-5-4 30H1l6-46c4-19 18-29 43-29z" />
    <path {...t.m} d="M50 21c25 0 39 10 43 29l6 46H80l-4-30-4 5 3 29H57L50 83z" />
    <path {...t.d} d="M50-2c18 0 26 11 25 25S64 47 50 47 26 37 25 23 32-2 50-2z" />
    <Mirror>
      <path {...t.l} d="M34 18L19 10c0 11 6 18 16 19z" />
    </Mirror>
    <path {...t.l} d="M50 2c14 0 20 9 19 20S61 42 50 42 32 33 31 22 36 2 50 2z" />
    <circle {...t.d} cx="42" cy="19" r="4" />
    <circle {...t.d} cx="58" cy="19" r="4" />
    <path {...t.d} d="M38 29h24v6H38z" />
    <Mirror>
      <path {...t.l} d="M39 36l3-13 5 13z" />
    </Mirror>
  </>
);
const StoneTroll = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.arm} d="M23 57L11 36 24 22" />
    </Mirror>
    <path {...t.l} d="M27-6h42l15 13-9 18H28L14 9z" />
    <path {...t.m} d="M69-6l15 13-9 18H45l15-15z" />
    <path {...t.l} d="M33 32h34l3 16 18 4-5 23-8 1 3 23H59L50 83 41 99H22l3-23-8-1-5-23 18-4z" />
    <path {...t.m} d="M50 32h17l3 16 18 4-5 23-8 1 3 23H59L50 83z" />
    <circle {...t.d} cx="43" cy="42" r="4.2" />
    <circle {...t.d} cx="57" cy="42" r="4.2" />
    <path {...t.d} d="M42 51h16v4H42z" />
    <path {...t.cut} d="M28 60l9 7-4 9M67 62l-8 7" />
  </>
);
const TrollMaster = ({ t }: Drawn) => (
  <>
    {[0, 45, 90, 180, 225, 270, 315].map((a) => (
      <path key={a} {...t.l} d="M38-8l8 20H30z" transform={`rotate(${a} 38 38)`} />
    ))}
    <ellipse {...t.arm} cx="68" cy="68" rx="12" ry="7" transform="rotate(45 68 68)" />
    <ellipse {...t.arm} cx="88" cy="88" rx="12" ry="7" transform="rotate(45 88 88)" />
    <path {...t.l} fillRule="evenodd" d="M38 9a29 29 0 1 0 0 58 29 29 0 1 0 0-58zM38 24a14 14 0 1 1 0 28 14 14 0 1 1 0-28z" />
    <path {...t.m} d="M58.5 17.5A29 29 0 0 1 17.5 58.5L28.1 47.9A14 14 0 0 0 47.9 28.1z" />
  </>
);

type Drawing = (props: Drawn) => React.ReactElement;
/** Per kind of unit, or per card without a unit: the Alliance's and the Shadow's. */
const EMBLEMS: Record<string, [Drawing, Drawing]> = {
  rifles: [Spearmen, Orc],
  pathfinder: [Rangers, WargRiders],
  heavy: [Archers, GreatOrcs],
  marksman: [Wizard, Wraith],
  mortar: [Trebuchet, Catapult],
  giantLight: [YoungEnt, Olog],
  giantHeavy1: [OakEnt, CaveTroll],
  giantHeavy2: [AshEnt, StoneTroll],
  giantCommander: [EntElder, TrollMaster],
  major: [King, DarkLord],
  captain: [Marshal, Warlord],
  adjutant: [Herald, Taskmaster],
  static: [Dread, Dread],
};
const drawingOf = (type: CardType, side: Side): Drawing => {
  const { kind } = CARDS[type];
  const key = type.startsWith("adjutant") ? "adjutant" : !kind || kind === "giantHeavy" ? type : kind;
  return EMBLEMS[key][side];
};

/** A unit's or card's emblem. `letter`: its company, cut free from the emblem in the bottom right corner. */
export function Emblem({ type, side, letter, letterColor }: { type: CardType; side: Side; letter?: string; letterColor?: string }) {
  const id = `md-emb-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const Draw = drawingOf(type, side);
  const company = letter && { x: 88, y: 103, textAnchor: "middle", fontSize: 44, fontWeight: 900, fontFamily: "system-ui, sans-serif" } as const;
  return (
    <g>
      <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <g transform={letter ? "translate(-3 -4) scale(.9)" : undefined}>
          <Draw t={CARVED} />
        </g>
        {company && (
          <text {...company} fill="#000" stroke="#000" strokeWidth="13" strokeLinejoin="round">
            {letter}
          </text>
        )}
      </mask>
      <rect x="-20" y="-20" width="140" height="140" fill="currentColor" mask={`url(#${id})`} />
      {company && (
        <text {...company} fill={letterColor ?? "currentColor"}>
          {letter}
        </text>
      )}
    </g>
  );
}

/** A scout's trail on the map: boot prints or a spearhead, in one tone. */
export const TrailSign = ({ side }: { side: Side }) => (side === 0 ? <Rangers t={FLAT} /> : <WargRiders t={FLAT} />);

const INK = "var(--print-ink, #1d1712)";
const PRINT = "#f7eed6";
/** The dark print under a woodcut: every shape and line a little fatter. */
const UNDER: Tones = (() => {
  const t = tones(INK, INK, INK);
  const fat = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" } as const;
  const line = (w: number) => ({ fill: "none", stroke: INK, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round" }) as const;
  return { ...t, l: { fill: INK, ...fat }, m: { fill: INK, ...fat }, d: { fill: "none" }, arm: line(13), bow: line(13), beam: line(11), string: line(7), cut: { fill: "none" } };
})();
const over = (lit: string, shade: string): Tones => {
  const t = tones(lit, shade, INK);
  const edge = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: "round" } as const;
  return { ...t, l: { ...t.l, ...edge }, m: { ...t.m, ...edge }, arm: { ...t.arm, strokeWidth: 8 }, bow: { ...t.bow, strokeWidth: 8 }, beam: { ...t.beam, strokeWidth: 6 }, string: { ...t.string, strokeWidth: 2.6 }, cut: { ...t.cut, strokeWidth: 3.4 } };
};
const OVER = over("var(--lit)", "var(--shade)");
/** The emblem as a woodcut: the dark print a little off, then the figure with dark lines round it, in --lit and --shade, or in `shade` where no style sheet reaches. */
export function EmblemPrint({ type, side, shade }: { type: CardType; side: Side; shade?: string }) {
  const Draw = drawingOf(type, side);
  return (
    <>
      <g transform="translate(4 4)">
        <Draw t={UNDER} />
      </g>
      <Draw t={UNDER} />
      <Draw t={shade ? over(PRINT, shade) : OVER} />
    </>
  );
}
