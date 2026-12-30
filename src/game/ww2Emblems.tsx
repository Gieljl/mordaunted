// The emblems of the world of 1944 (worlds/ww2.ts), in a 100x100 box, in the same three tones as those of Middle-earth
// (emblems.tsx). Both sides have the same units: where their gear is alike so is the drawing, and where it differs (a
// helmet, a machine gun, a tank) each has its own. Drawn for this game, after the things themselves.
import * as React from "react";
import { type Drawing, type Drawn, Mirror, star } from "./emblemParts";

/** The marks of both sides, in a 24x24 box: a star with five points, and a cross whose arms widen. */
export const WW2_MARKS: [string, string] = [
  `M${star(12, 12.8, 11.6, 4.7, 5).replace(/ /g, "L")}z`,
  "M7 1h10c-1.600 2.600-2.300 5-2.400 8.400C18 9.300 20.400 8.600 23 7v10c-2.600-1.600-5-2.300-8.400-2.400.1 3.400.8 5.800 2.400 8.400H7c1.600-2.600 2.300-5 2.400-8.400C6 14.700 3.600 15.400 1 17V7c2.600 1.600 5 2.300 8.400 2.400C9.300 6 8.600 3.600 7 1z",
];

/** A rifle, upright round x = 50: the barrel, the wood under it, the bolt and the butt. */
const Rifle = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M48-20h4v36h-4zM51-17h3v6h-3z" />
    <path {...t.l} d="M45.500 10h9v44l4 12v38h-15V68l2-14z" />
    <path {...t.m} d="M50 10h4.500v44l4 12v38H50z" />
    <path {...t.l} d="M54 44h9v5h-9z" />
    <path {...t.cut} strokeWidth={3} d="M46 26h8M50 58v10" />
  </>
);
const Behind = ({ t }: Drawn) => (
  <g transform="rotate(38 50 50)">
    <Rifle t={t} />
  </g>
);
const RiflemenUS = ({ t }: Drawn) => (
  <>
    <Behind t={t} />
    <path {...t.string} d="M14 78c4 14 12 21 24 21s20-7 24-21" />
    <path {...t.d} d="M2 82C0 48 14 30 38 30s38 18 36 52z" />
    <path {...t.l} d="M8 72C7 48 18 35 38 35s31 13 30 37z" />
    <path {...t.m} d="M38 35c20 0 31 13 30 37H50c2-14-2-28-12-37z" />
    <path {...t.l} d="M4 71c20-7 48-7 68 0l1 8c-20-6-50-6-70 0z" />
  </>
);
const RiflemenAxis = ({ t }: Drawn) => (
  <>
    <Behind t={t} />
    <path {...t.string} d="M18 82c4 11 10 17 20 17s16-6 20-17" />
    <path {...t.d} d="M-1 88l9-20C6 42 18 28 38 28s32 14 30 40l9 20z" />
    <path {...t.l} d="M12 58c0-16 10-25 26-25s26 9 26 25l7 23c-6 4-13 4-19 1l-4-14c-7-2-13-2-20 0l-4 14c-6 3-13 3-19-1z" />
    <path {...t.m} d="M38 33c16 0 26 9 26 25l7 23c-6 4-13 4-19 1l-4-14c-3-1-6-1.500-10-1.500 9-8 9-24 0-33.500z" />
    <path {...t.cut} strokeWidth={3.4} d="M12 60c17-7 35-7 52 0" />
  </>
);
const Binoculars = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M40 34h20v22H40z" />
    <path {...t.m} d="M50 34h10v22H50z" />
    <Mirror>
      <path {...t.l} d="M16 2h22v14H16z" />
      <path {...t.l} d="M19 20h16l8 26v36c0 7-5 11-11 11H13C7 93 2 89 2 82V52z" />
      <path {...t.cut} d="M3 74h39M17 32l-7 20" />
    </Mirror>
    <path {...t.m} d="M65 20h16l17 32v30c0 7-5 11-11 11H76c6-20 2-50-11-73zM62 2h22v14H72z" />
    <circle {...t.d} cx="50" cy="45" r="4.500" />
  </>
);
const GunUS = ({ t }: Drawn) => (
  <>
    <path {...t.beam} d="M42 58L18 98M42 58l28 40M42 58l2 40" />
    <path {...t.l} d="M4 34h40v24H4z" />
    <path {...t.m} d="M4 46h40v12H4z" />
    <path {...t.l} d="M-6 40h12v8H-6zM10 58h9v14h-9z" />
    <path {...t.l} d="M44 37h40v15H44zM84 41h16v7H84z" />
    <path {...t.m} d="M44 45h40v7H44z" />
    <circle {...t.d} cx="52" cy="44.500" r="3" />
    <circle {...t.d} cx="62" cy="44.500" r="3" />
    <circle {...t.d} cx="72" cy="44.500" r="3" />
    <path {...t.l} d="M24 58h16v7c0 9 10 9 10 17h-9c0-6-11-8-11-17h-6z" />
    <path {...t.l} d="M20 28h16v6H20zM78 31h5v7h-5z" />
  </>
);
const GunAxis = ({ t }: Drawn) => (
  <>
    <path {...t.beam} d="M80 50L68 94M80 50l14 44" />
    <path {...t.l} d="M-8 38l24 3v14l-24 12z" />
    <path {...t.m} d="M-8 55l24-4v4l-24 12z" />
    <path {...t.l} d="M16 36h30v20H16z" />
    <path {...t.m} d="M16 47h30v9H16z" />
    <path {...t.l} d="M46 36h44v14H46zM90 39h13l4-3v14l-4-3H90z" />
    <path {...t.cut} strokeWidth={3.6} d="M52 43h6M63 43h6M74 43h6" />
    <path {...t.l} d="M20 56h10l-4 19H15z" />
    <circle {...t.l} cx="43" cy="66" r="13" />
    <circle {...t.d} cx="43" cy="66" r="4.500" />
    <path {...t.l} d="M22 29h12v7H22zM84 29h5v8h-5z" />
  </>
);
const Leaf = ({ t, at }: Drawn & { at: string }) => (
  <g transform={at}>
    <path {...t.l} d="M0 0C-9-8-9-20 0-30 9-20 9-8 0 0z" />
    <path {...t.m} d="M0 0C9-8 9-20 0-30z" />
  </g>
);
const Sniper = ({ t }: Drawn) => (
  <>
    <Leaf t={t} at="translate(30 92) rotate(-62)" />
    <Leaf t={t} at="translate(33 90) rotate(-18)" />
    <Leaf t={t} at="translate(37 94) rotate(22)" />
    <g transform="rotate(48 50 50)">
      <Rifle t={t} />
      <path {...t.d} d="M31 6h17v52H31z" />
      <path {...t.l} d="M34 24h10v22H34zM31 9h16l-2 15H33zM32 46h14l2 10H30z" />
      <path {...t.m} d="M39 24h5v22h-5zM39 9h8l-2 15h-6zM39 46h7l2 10h-9z" />
      <path {...t.l} d="M44 28h5v4h-5zM44 40h5v4h-5z" />
    </g>
  </>
);
const Mortar = ({ t }: Drawn) => (
  <>
    <path {...t.beam} d="M56 46L74 92M56 46l36 44" />
    <path {...t.l} d="M6 88h40l6 11H0z" />
    <path {...t.m} d="M28 88h18l6 11H28z" />
    <g transform="translate(27 88) rotate(29)">
      <path {...t.l} d="M-9 0v-76H9V0z" />
      <path {...t.m} d="M0 0v-76h9V0z" />
      <path {...t.l} d="M-12-80h24v9h-24zM-11-6h22V5h-22z" />
      <path {...t.cut} strokeWidth={3.4} d="M-9-44H9M-9-38H9" />
      {/* the bomb, on its way out */}
      <path {...t.l} d="M0-124c8 7 9 17 5 25l-1 7 5 7H-9l5-7-1-7c-4-8-3-18 5-25z" />
    </g>
  </>
);
/** The track of a tank, from x to x + w, with its wheels, `r` large. */
const Track = ({ t, x, w, n, r = 7.500 }: Drawn & { x: number; w: number; n: number; r?: number }) => (
  <>
    <path {...t.l} d={`M${x + 12} 64h${w - 24}c17 0 17 30-2 30h${28 - w}c-19 0-19-30-2-30z`} />
    {Array.from({ length: n }, (_, i) => {
      const cx = x + 15 + ((w - 30) / (n - 1)) * i;
      return (
        <React.Fragment key={i}>
          <circle {...t.d} cx={cx} cy="79.500" r={r + 2.500} />
          <circle {...t.l} cx={cx} cy="79.500" r={r} />
          <circle {...t.d} cx={cx} cy="79.500" r="2.600" />
        </React.Fragment>
      );
    })}
  </>
);
const Stuart = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M30 26h32l4 18H26zM38 19h14v7H38z" />
    <path {...t.m} d="M48 26h14l4 18H48z" />
    <path {...t.l} d="M64 31h28v6H64z" />
    <path {...t.l} d="M14 46h58l14 15H10z" />
    <path {...t.m} d="M52 46h20l14 15H52z" />
    <path {...t.cut} strokeWidth={3} d="M22 53h16" />
    <Track t={t} x={6} w={84} n={4} />
  </>
);
const Sherman = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M22 40c0-14 8-22 22-22h12c12 0 16 8 16 22zM34 10h16v8H34z" />
    <path {...t.m} d="M48 18h8c12 0 16 8 16 22H48c4-8 4-15 0-22z" />
    <path {...t.l} d="M70 25h34v7H70z" />
    <path {...t.l} d="M4 44h66c14 0 20 6 22 17H4z" />
    <path {...t.m} d="M52 44h18c14 0 20 6 22 17H52z" />
    <polygon {...t.d} points={star(28, 53, 7.500, 3, 5)} />
    <Track t={t} x={0} w={96} n={5} />
  </>
);
const PanzerIV = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M12 20h50l8 7v14H16zM30 11h16v9H30z" />
    <path {...t.m} d="M44 20h18l8 7v14H44z" />
    <path {...t.cut} strokeWidth={3} d="M27 21v19" />
    <path {...t.l} d="M70 27h30v6.500H70zM100 24h8v12.500h-8z" />
    <path {...t.l} d="M2 45h74v7h16l2 9H2z" />
    <path {...t.m} d="M50 45h26v7h16l2 9H50z" />
    <path {...t.cut} strokeWidth={3} d="M12 53h30" />
    <Track t={t} x={0} w={96} n={6} r={5.800} />
  </>
);
const Panther = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M10 18h40l18 9-6 14H14zM22 9h16v9H22z" />
    <path {...t.m} d="M40 18h10l18 9-6 14H40z" />
    <path {...t.l} d="M64 24h36v6.500H64zM100 20.500h9V34h-9z" />
    <path {...t.l} d="M8 42h58l32 20H0z" />
    <path {...t.m} d="M44 42h22l32 20H44z" />
    <path {...t.cut} strokeWidth={3.400} d="M16 51h24M62 47l18 11" />
    <Track t={t} x={-2} w={100} n={4} r={9.500} />
  </>
);
const TankCommander = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50-4C26-4 12 14 12 40v14h76V40C88 14 74-4 50-4z" />
    <path {...t.m} d="M50-4c24 0 38 18 38 44v14H50z" />
    <path {...t.cut} strokeWidth={3.600} d="M50-2v28M31 3c-5 6-7 14-7 23M69 3c5 6 7 14 7 23" />
    <path {...t.d} d="M8 28h84v28H8z" />
    <path {...t.l} d="M6 32h12v18H6zM82 32h12v18H82zM20 31h27l3 5 3-5h27c4 14-2 24-14 24-9 0-13-5-16-11-3 6-7 11-16 11-12 0-18-10-14-24z" />
    <Mirror>
      <path {...t.d} d="M26 36h18c1 9-3 14-9 14s-10-5-9-14z" />
    </Mirror>
    <Mirror>
      <path {...t.l} d="M12 56h16l5 14c0 12-6 18-12 18S9 82 9 72z" />
      <circle {...t.d} cx="21" cy="72" r="4.500" />
    </Mirror>
    <path {...t.string} d="M25 88c6 9 14 12 25 12s19-3 25-12" />
  </>
);
const Stripes = ({ t }: Drawn) => (
  <>
    {[-6, 8, 22].map((y) => (
      <g key={y} transform={`translate(0 ${y})`}>
        <path {...t.l} d="M50 0l40 25v10L50 10 10 35V25z" />
        <path {...t.m} d="M50 0l40 25v10L50 10z" />
      </g>
    ))}
    {[0, 14].map((y) => (
      <g key={y} transform={`translate(0 ${y})`}>
        <path {...t.l} d="M10 61c10 10 24 16 40 16s30-6 40-16v10c-10 10-24 16-40 16S20 81 10 71z" />
        <path {...t.m} d="M50 77c16 0 30-6 40-16v10c-10 10-24 16-40 16z" />
      </g>
    ))}
  </>
);
const Strap = ({ t }: Drawn) => (
  <g transform="rotate(24 50 50)">
    <path {...t.l} d="M24 104V22C24 4 34-8 50-8S76 4 76 22v82z" />
    <path {...t.d} d="M33 104V24C33 10 40 2 50 2s17 8 17 22v80z" />
    <path {...t.l} d="M37 104V25c0-12 5-19 13-19s13 7 13 19v79z" />
    <path {...t.m} d="M50 6c8 0 13 7 13 19v79H50zM76 22v82h-9V24c0-8-2-14-6-18l5-7c6 5 10 13 10 23z" />
    <circle {...t.d} cx="50" cy="20" r="6" />
    <polygon {...t.d} points={star(50, 50, 12, 6, 4)} />
    <polygon {...t.d} points={star(50, 80, 12, 6, 4)} />
  </g>
);
const Compass = ({ t }: Drawn) => (
  <>
    <circle {...t.arm} cx="50" cy="0" r="9" />
    <path {...t.l} d="M43 6h14v12H43z" />
    <circle {...t.l} cx="50" cy="57" r="43" />
    <path {...t.m} d="M50 14a43 43 0 0 1 0 86z" />
    <circle {...t.d} cx="50" cy="57" r="34" />
    <path {...t.l} d="M47 25h6v8h-6zM47 81h6v8h-6zM18 54h8v6h-8zM74 54h8v6h-8z" />
    <g transform="rotate(32 50 57)">
      <path {...t.l} d="M50 27l10 30H40z" />
      <path {...t.m} d="M50 87l10-30H40z" />
      <circle {...t.d} cx="50" cy="57" r="4" />
    </g>
  </>
);
const Whistle = ({ t }: Drawn) => (
  <>
    <circle {...t.arm} cx="2" cy="30" r="9" />
    <path {...t.l} d="M40 24h64v24H76c0 26-16 42-38 42S2 75 2 56s14-32 38-32z" />
    <path {...t.m} d="M104 36v12H76c0 26-16 42-38 42-12 0-22-5-28-13 34 8 54-10 56-41z" />
    <circle {...t.d} cx="38" cy="56" r="17" />
    <circle {...t.l} cx="42" cy="61" r="8" />
    <path {...t.d} d="M60 24h13v11H54z" />
    <path {...t.string} d="M62 12l-6-14M76 10l4-15M48 16L34 5" />
  </>
);
const Fog = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M20 60C6 60-2 50 0 39c2-10 11-16 22-14C26 9 39 0 54 3c12 2 20 10 23 21 13-2 23 6 23 18 0 11-8 18-20 18z" />
    <path {...t.m} d="M54 3c12 2 20 10 23 21 13-2 23 6 23 18 0 11-8 18-20 18H52c14-6 20-14 18-26-2-14-6-24-16-31z" />
    <path {...t.cut} d="M22 25c8 0 14 4 17 11M77 24c-6 1-11 4-14 8" />
    <path {...t.arm} d="M4 74h44M66 74h30M16 92h18M52 92h36" />
  </>
);

/** Per kind of unit, or per card without a unit: the US's and the Axis's. */
export const WW2_EMBLEMS: Record<string, [Drawing, Drawing]> = {
  rifles: [RiflemenUS, RiflemenAxis],
  pathfinder: [Binoculars, Binoculars],
  heavy: [GunUS, GunAxis],
  marksman: [Sniper, Sniper],
  mortar: [Mortar, Mortar],
  giantLight: [Stuart, Panther],
  giantHeavy: [Sherman, PanzerIV],
  giantCommander: [TankCommander, TankCommander],
  major: [Stripes, Strap],
  captain: [Compass, Compass],
  adjutant: [Whistle, Whistle],
  static: [Fog, Fog],
};
