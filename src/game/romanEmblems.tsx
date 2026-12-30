// The emblems of the Roman world, for what it draws otherwise than Middle-earth
// (emblems.tsx): in a 100x100 box, in the same three tones.
import * as React from "react";
import { type Drawing, type Drawn, Mirror, star } from "./emblemParts";

/** The eagle of the Empire, in a 24x24 box. */
export const EAGLE =
  "M12 8.200C10.400 5.800 6 5.200 .8 2.800 1 7.600 2.800 11.600 6.600 13.400L5.400 15.700 8.200 15.100 7.200 18.200 10 17 12 21.400 14 17 16.800 18.200 15.800 15.100 18.600 15.700 17.400 13.400C21.200 11.600 23 7.600 23.200 2.800 18 5.200 13.600 5.800 12 8.200zM12 7.200a2.300 2.300 0 0 1-2.300-2.300 2.300 2.300 0 0 1 4.400-.9l2.300 1-2.200 .7a2.300 2.300 0 0 1-2.200 1.500z";

const Hoof = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50 4C22 4 10 28 12 55c1 18 8 32 17 41h15C35 82 31 68 32 54c1-13 7-21 18-21s17 8 18 21c1 14-3 28-12 42h15c9-9 16-23 17-41C90 28 78 4 50 4z" />
    <path {...t.m} d="M50 4c28 0 40 24 38 51-1 18-8 32-17 41H56c9-14 13-28 12-42-1-13-7-21-18-21z" />
    <path {...t.l} d="M50 50l10 34c-6 5-14 5-20 0z" />
  </>
);
const Sole = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M1-28c10 0 14 11 11 25-2 8-2 12-1 17 2 9-4 14-10 14S-11 23-9 14c1-5 1-9-1-17-3-14 1-25 11-25z" />
    {[[-3, -19], [5, -19], [-5, -10], [1, -10], [7, -10], [-3, -1], [5, -1], [-3, 13], [5, 13], [1, 21]].map(([x, y], i) => <circle key={i} {...t.d} cx={x} cy={y} r="2.1" />)}
  </>
);
const Trackers = ({ t }: Drawn) => (
  <>
    <g transform="translate(28 65) rotate(-9) scale(1.12)">
      <Sole t={t} />
    </g>
    <g transform="translate(70 34) rotate(9) scale(-1.12 1.12)">
      <Sole t={t} />
    </g>
  </>
);
const Veleda = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50-4C25-4 15 18 15 44c0 24-6 40-11 56h34V74h24v26h34c-5-16-11-32-11-56C85 18 75-4 50-4z" />
    <path {...t.m} d="M50-4c25 0 35 22 35 48 0 24 6 40 11 56H62V74H50z" />
    <path {...t.d} d="M50 20c-15 0-22 11-22 27 0 20 11 34 22 34s22-14 22-34c0-16-7-27-22-27z" />
    <path {...t.l} d="M50 25c-12 0-17 9-17 22 0 16 9 28 17 28s17-12 17-28c0-13-5-22-17-22z" />
    <path {...t.m} d="M50 25c12 0 17 9 17 22 0 16-9 28-17 28z" />
    <path {...t.cut} d="M37 47q5 5 10 0M53 47q5 5 10 0M44 64h12" />
    <polygon {...t.d} points={star(50, 8, 9, 3.4)} />
  </>
);
const StoneThrower = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M2 78h96v10H2z" />
    <path {...t.m} d="M50 78h48v10H50z" />
    <path {...t.beam} d="M24 90v9M76 90v9" />
    <path {...t.beam} d="M52 80L68 36M84 80L68 36" />
    <path {...t.l} d="M59 26h17v16H59z" />
    <path {...t.arm} d="M22 72L42 14" />
    <circle {...t.l} cx="22" cy="70" r="12" />
    <circle {...t.d} cx="22" cy="70" r="5" />
    <path {...t.l} d="M28 14c2 14 24 20 32 8z" />
    <circle {...t.l} cx="46" cy="4" r="10" />
  </>
);
const Wheels = ({ t, y = 90, r = 11 }: Drawn & { y?: number; r?: number }) => (
  <>
    {[24, 76].map((x) => (
      <React.Fragment key={x}>
        <circle {...t.d} cx={x} cy={y} r={r + 3.5} />
        <circle {...t.l} cx={x} cy={y} r={r} />
        <circle {...t.d} cx={x} cy={y} r="4" />
      </React.Fragment>
    ))}
  </>
);
const BatteringRam = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50 0l48 32v10H2V32z" />
    <path {...t.m} d="M50 0l48 32v10H50z" />
    <path {...t.string} d="M36 42v14M64 42v14" />
    <path {...t.l} d="M10 42h9v38h-9zM81 42h9v38h-9zM10 76h80v8H10z" />
    <path {...t.l} d="M24 53h62v13H24z" />
    <path {...t.l} d="M26 49v21H12C2 70-4 64-4 59.500S2 49 12 49z" />
    <Wheels t={t} />
  </>
);
const Merlons = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M18-4h13v9h12v-9h14v9h12v-9h13v22H18z" />
    <path {...t.m} d="M50 5h7v-9V5h12v-9h13v22H50z" />
  </>
);
const TowerBody = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M27 18h46l8 64H19z" />
    <path {...t.m} d="M50 18h23l8 64H50z" />
  </>
);
const OakTower = ({ t }: Drawn) => (
  <>
    <TowerBody t={t} />
    <Merlons t={t} />
    <path {...t.cut} d="M26 50h48" />
    <path {...t.d} d="M35 28h10v13H35zM55 28h10v13H55zM43 82V68c0-9 14-9 14 0v14z" />
    <Wheels t={t} />
  </>
);
const AshTower = ({ t }: Drawn) => (
  <>
    <TowerBody t={t} />
    <path {...t.l} d="M50-16l35 34H15z" />
    <path {...t.m} d="M50-16l35 34H50z" />
    <path {...t.cut} d="M26 50h48M31 78l38-26M69 78L31 52" />
    <path {...t.d} d="M43 26h14v15H43z" />
    <Wheels t={t} />
  </>
);
const IronTower = ({ t }: Drawn) => (
  <>
    <TowerBody t={t} />
    <Merlons t={t} />
    <path {...t.cut} d="M26 39h48M23 60h54" />
    {[[34, 28], [50, 28], [66, 28], [33, 50], [50, 50], [67, 50], [32, 71], [50, 71], [68, 71]].map(([x, y], i) => <circle key={i} {...t.d} cx={x} cy={y} r="3.4" />)}
    <Wheels t={t} />
  </>
);
const SiegeTower = ({ t }: Drawn) => (
  <>
    <TowerBody t={t} />
    <path {...t.l} d="M22 8h56v12H22z" />
    <path {...t.m} d="M50 8h28v12H50z" />
    <path {...t.l} d="M50-14v22h-4v-22zM50-14l22 7-22 7z" />
    <path {...t.l} d="M30 40L-2 22l-4 8 34 20z" />
    <path {...t.d} d="M36 28h28v18H36z" />
    <path {...t.cut} d="M40 54v28M60 54v28M40 60h20M40 68h20M40 76h20" />
    <Wheels t={t} />
  </>
);
const Elephant = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.l} d="M33 12C15-4-6 4-6 32c0 26 16 40 36 32z" />
    </Mirror>
    <path {...t.m} d="M67 12c18-16 39-8 39 20 0 26-16 40-36 32z" />
    <path {...t.d} d="M50 0c20 0 30 14 29 32-1 16-7 25-12 31l-5 6-3 31H41l-3-31-5-6C28 57 22 48 21 32 20 14 30 0 50 0z" />
    <path {...t.l} d="M50 5c17 0 25 12 24 27-1 15-7 23-12 29l-5 7-1 24c0 9-12 9-12 0l-1-24-5-7c-5-6-11-14-12-29C25 17 33 5 50 5z" />
    <path {...t.m} d="M50 5c17 0 25 12 24 27-1 15-7 23-12 29l-5 7-1 24c0 5-3 7-6 7z" />
    <Mirror>
      <circle {...t.d} cx="37" cy="37" r="4.400" />
      <path {...t.l} d="M33 64c-9 12-12 22-4 34 2-12 5-20 12-29z" />
    </Mirror>
    <path {...t.cut} strokeWidth={3} d="M45 66h10M45 74h10M45.500 82h9" />
  </>
);
const Mallet = ({ t }: Drawn) => (
  <g transform="rotate(-38 50 50)">
    <path {...t.l} d="M44.5 38h11v66h-11z" />
    <path {...t.m} d="M50 38h5.5v66H50z" />
    <path {...t.l} d="M12 6h76v36H12z" />
    <path {...t.m} d="M50 6h38v36H50z" />
    <path {...t.cut} d="M24 7v34M76 7v34" />
  </g>
);
const Civilis = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M25 26L18-6l15 10L50-12 67 4l15-10-7 32z" />
    <path {...t.m} d="M50-12L67 4l15-10-7 32H50z" />
    <path {...t.l} d="M22 30h56v8c6 18 6 34 14 52-10 0-16-2-22-8-4 10-10 16-20 20-10-4-16-10-20-20-6 6-12 8-22 8 8-18 8-34 14-52z" />
    <path {...t.m} d="M50 30h28v8c6 18 6 34 14 52-10 0-16-2-22-8-4 10-10 16-20 20z" />
    <path {...t.cut} d="M30 42c-2 14-3 26-6 36M70 42c2 14 3 26 6 36" />
    <circle {...t.d} cx="60" cy="50" r="5" />
    <path {...t.d} d="M33 43h15v10c0 7-15 7-15 0z" />
    <path {...t.cut} strokeWidth={3.4} d="M48 45l24-9" />
    <path {...t.d} d="M36 70c8-7 20-7 28 0-6 3-9 1-14 1s-8 2-14-1z" />
  </>
);
const Legionaries = ({ t }: Drawn) => (
  <>
    <g transform="rotate(40 50 50)">
      <path {...t.m} d="M47.5 10h5v96h-5z" />
      <path {...t.l} d="M50-18l7 17-4 12h-6l-4-12z" />
      <path {...t.l} d="M43 18h14v11H43z" />
    </g>
    <path {...t.l} d="M10 20q24-10 48 0v68q-24 10-48 0z" />
    <path {...t.m} d="M34 15q12 0 24 5v68q-12 5-24 5z" />
    <path {...t.d} d="M34 24l5 12h-3l6 10 14-6-9 14 9 14-14-6-6 10h3l-5 12-5-12h3l-6-10-14 6 9-14-9-14 14 6 6-10h-3z" />
    <circle {...t.l} cx="34" cy="54" r="8" />
  </>
);
const Wreath = ({ t }: Drawn) => (
  <>
    <Mirror>
      <path {...t.string} d="M50 92C22 88 10 66 14 42 16 28 22 18 32 10" />
      {[[34, 6, 62], [21, 17, 38], [13, 33, 18], [10, 51, -4], [14, 69, -28], [26, 84, -54]].map(([x, y, a], i) => <ellipse key={`o${i}`} {...t.l} cx={x} cy={y} rx="5.500" ry="12" transform={`rotate(${a - 32} ${x} ${y})`} />)}
      {[[35, 24, 62], [27, 36, 40], [24, 51, 20], [27, 65, -6], [37, 77, -34]].map(([x, y, a], i) => <ellipse key={`i${i}`} {...t.m} cx={x} cy={y} rx="4.500" ry="10" transform={`rotate(${a + 20} ${x} ${y})`} />)}
      <path {...t.l} d="M50 88l-14 14 4 3 12-10z" />
    </Mirror>
  </>
);
const Augur = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M42 0C22 0 12 18 12 40c0 24-6 42-12 60h84c-6-18-12-36-12-60C72 18 62 0 42 0z" />
    <path {...t.m} d="M42 0c20 0 30 18 30 40 0 24 6 42 12 60H42z" />
    <path {...t.d} d="M42 18c-13 0-19 10-19 24 0 18 9 31 19 31s19-13 19-31c0-14-6-24-19-24z" />
    <path {...t.l} d="M42 24c-10 0-14 8-14 19 0 14 7 25 14 25s14-11 14-25c0-11-4-19-14-19z" />
    <path {...t.m} d="M42 24c10 0 14 8 14 19 0 14-7 25-14 25z" />
    <path {...t.cut} strokeWidth={3} d="M32 42h7M45 42h7M37 57h10M20 74q22 16 44 0" />
    <path {...t.string} strokeWidth={8} d="M92 100V34c0-12-4-20-12-20-9 0-10 13-2 13" />
  </>
);
const Winch = ({ t }: Drawn) => (
  <>
    {[0, 45, 90, 135].map((a) => <path key={a} {...t.l} d="M45.500-6h9v112h-9z" transform={`rotate(${a} 50 50)`} />)}
    <circle {...t.l} cx="50" cy="50" r="38" />
    <path {...t.m} d="M50 12a38 38 0 0 1 0 76z" />
    <circle {...t.d} cx="50" cy="50" r="27" />
    {[0, 45, 90, 135].map((a) => <path key={`s${a}`} {...t.l} d="M46.500 20h7v60h-7z" transform={`rotate(${a} 50 50)`} />)}
    <circle {...t.l} cx="50" cy="50" r="12" />
    <circle {...t.d} cx="50" cy="50" r="5" />
  </>
);
const Legate = ({ t }: Drawn) => (
  <>
    <path {...t.m} d="M46.500 46h7v58h-7z" />
    <path {...t.l} d={EAGLE} transform="translate(-2 -14) scale(4.330)" />
    <path {...t.l} d="M28 72h44v9H28z" />
    <path {...t.l} d="M36 84h28v6H36z" />
  </>
);
const Centurion = ({ t }: Drawn) => (
  <>
    <path {...t.l} d="M50-10C20-10 2 8 0 34h100C98 8 80-10 50-10z" />
    <path {...t.m} d="M50-10c30 0 48 18 50 44H50z" />
    <path {...t.cut} strokeWidth={3} d="M50-8v18M31-4l7 16M69-4l-7 16M15 7l12 13M85 7L73 20M5 21l14 7M95 21l-14 7" />
    <path {...t.d} d="M50 8C30 8 20 22 20 40v6h60v-6C80 22 70 8 50 8z" />
    <path {...t.l} d="M50 13c-16 0-25 11-25 27v4h50v-4c0-16-9-27-25-27z" />
    <path {...t.m} d="M50 13c16 0 25 11 25 27v4H50z" />
    <path {...t.l} d="M18 47h64v9H18z" />
    <path {...t.m} d="M50 47h32v9H50z" />
    <Mirror>
      <path {...t.l} d="M24 59h15l6 18-7 22c-9-6-14-20-14-40z" />
    </Mirror>
    <path {...t.m} d="M76 59H61l-6 18 7 22c9-6 14-20 14-40z" />
  </>
);

/** Per kind of unit, or per card without a unit: the Revolt's and the Empire's; null where the emblem is the one of Middle-earth. */
export const ROMAN_EMBLEMS: Partial<Record<string, [Drawing | null, Drawing | null]>> = {
  rifles: [null, Legionaries],
  pathfinder: [Hoof, Trackers],
  marksman: [Veleda, Augur],
  mortar: [StoneThrower, null],
  giantLight: [BatteringRam, Elephant],
  giantHeavy1: [OakTower, IronTower],
  giantHeavy2: [AshTower, SiegeTower],
  giantCommander: [Mallet, Winch],
  major: [Civilis, Wreath],
  captain: [null, Legate],
  adjutant: [null, Centurion],
};
/** What the scouts leave on the map: the print of a hoof, and of nailed boots. */
export const ROMAN_TRAILS: [Drawing, Drawing] = [Hoof, Trackers];
