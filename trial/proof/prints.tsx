// Five prints for the moments that now have only a sentence, and the signs on the buttons, all in the hand of
// the stamps (src/game/ActIcon.tsx): a box of 48, slim shapes, the right half in the shade, no outline. The layers and
// their names are those of that file, which exports none of them. A print that is chosen moves there.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Op = [kind: "l" | "m" | "h" | "x" | "k" | "xk", d: string, w?: number, tf?: string];
const L = (d: string, tf?: string): Op => ["l", d, 0, tf]; // the lit side
const M = (d: string, tf?: string): Op => ["m", d, 0, tf]; // the shaded side
const H = (d: string, tf?: string, w = 3): Op => ["h", d, w, tf]; // the lit side, cut loose from what lies under it
const X = (d: string, tf?: string): Op => ["x", d, 0, tf]; // a cut
const K = (d: string, w = 3, tf?: string): Op => ["k", d, w, tf]; // a line
const XK = (d: string, w = 2, tf?: string): Op => ["xk", d, w, tf]; // a cut line
const o = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const at = (ops: Op[], tf: string): Op[] => ops.map(([k, d, w, t]) => [k, d, w, t ? `${tf} ${t}` : tf]);

const tent: Op[] = [
  // the pole with its pennant, then the canvas, in the shade on the right, with a seam and the way in
  L("M23 2h2.200v12H23z"),
  L("M25.200 2.500L37 6l-11.800 3.500z"),
  L("M24.100 11C26 22 33 32 45.500 38L43 44H5l-2.500-6C15 32 22.200 22 24.100 11z"),
  M("M24.100 11C26 22 33 32 45.500 38L43 44H24.100z"),
  XK("M8.500 34.800c4 2.600 8 2.600 10.600.200M39.600 34.800c-4 2.600-8 2.600-10.600.200", 1.700),
  X("M24.100 21.500L31.300 45H16.900z"),
  L("M24.100 21.500L17.200 44h-4.700c5.500-6 9-13.500 11.600-22.500z"),
];
// the horn of Rally (src/game/ActIcon.tsx), with the strokes of its sound: a curved one read as a horseshoe at 30 pixels
const horn: Op[] = [
  L("M2 7l6-3c3 13 12 18 23 17l1-7h5l7 25h-6l-3-4C17 38 3 27 2 7z"),
  M("M5 21c7 9 17 12 28 10l5 8-3-4C20 37 10 31 5 21z"),
  XK("M14 12l-7 9M23 18l-5 15M30 16l6 22", 2.200),
  K("M43 5l-4 5M47 13h-5M35 3l-1 5", 2.600),
];
const banner = (cloth: Op[]): Op[] => [L("M8.500 7h3.400v39H8.500z"), M("M10.200 7h1.700v39h-1.700z"), L("M10.200 0l3 5-3 3.500-3-3.500z"), ...cloth];
const raised: Op[] = banner([
  L("M13.500 8.500c6-4 11 2.500 17.500 1 5-1.200 9-2.500 14.500-1L40 18l5.500 9.500c-5.500-1.500-9.500-.2-14.500 1-6.500 1.500-11.500-5-17.500-1z"),
  M("M27.500 9.700c1.200.100 2.300.100 3.500-.200 5-1.200 9-2.500 14.500-1L40 18l5.500 9.500c-5.500-1.500-9.500-.2-14.500 1-1.200.3-2.300.3-3.500.1z"),
  X("M21.500 11.300l1.900 4.500 4.800.500-3.600 3.200 1 4.800-4.100-2.500-4.100 2.500 1-4.800-3.600-3.200 4.800-.500z"),
]);
const fallen: Op[] = [
  // the cloth hangs from the snapped pole down to the ground; the stump still stands
  L("M16 17l23 21.500V46l-5.700-3.800L27.500 46l-5.700-3.800L16 46z"),
  M("M27.500 27.700L39 38.500V46l-5.700-3.800L27.500 46z"),
  X("M21.800 28.300l1.500 3.500 3.800.400-2.800 2.500.8 3.800-3.300-2-3.300 2 .8-3.800-2.800-2.500 3.800-.400z"),
  H("M11 9.500l3.200.3L41.500 35.300l-2.300 2.500L12 12.500z", undefined, 2),
  H("M39.300 34.500l6.700 2.300.8 7-6.800-2.300z", undefined, 1.500),
  L("M6.500 46V17.500l3 2.600 1.700-4.600V46z"),
  M("M9 46V19.700l.5.400 1.700-4.600V46z"),
];
const seal: Op[] = [
  // a round of wax on its ribbon, broken across, the right half slipped away
  L("M12.500 32l-6 12.500 5.500-.700 3 4 5.500-12z"),
  M("M31 34l5.500 13 2.700-4.500 5.300.300-6.500-12z"),
  ...at([H("M24.500 5.500c-3-1.500-5 .8-7.500 1.200-3 .5-5 2-6.300 4.600C9.500 13.700 6.500 15 6 18c-.4 2.500 1 4.200.6 6.700-.4 2.700.4 5 2.400 7 1.800 1.900 2.200 4.700 4.700 6 2.200 1.200 4.300.6 6.300 2l2.500 1.300-2.500-8 4.500-6.500-5-6.500 5.500-7z"), XK("M20.500 11.500C14.500 13.500 11.500 18 11.500 23.500S14.500 33 18.500 35", 2)], "translate(-1 -2.500)"),
  ...at([X("M24.500 5.500c2.800-1 4.700.5 7 1 2.900.6 5.200 1.700 6.500 4.500 1.100 2.400 3.700 3.900 4 6.700.3 2.500-1.200 4.200-.9 6.700.3 2.800-.5 5.100-2.600 7-1.900 1.800-2.200 4.600-4.800 5.800-2.300 1.100-4.300.4-6.400 1.700l-4.800 2.100-2.500-8 4.500-6.500-5-6.500 5.500-7z", "translate(-.8 1)"), M("M24.500 5.500c2.800-1 4.700.5 7 1 2.900.6 5.200 1.700 6.500 4.500 1.100 2.400 3.700 3.900 4 6.700.3 2.500-1.200 4.200-.9 6.700.3 2.800-.5 5.100-2.600 7-1.900 1.800-2.200 4.600-4.800 5.800-2.300 1.100-4.300.4-6.400 1.700l-4.800 2.100-2.500-8 4.500-6.500-5-6.500 5.500-7z"), XK("M29.500 11.500c5 2 8 6.500 8 12s-3 9.500-8 11.500", 2)], "translate(2.400 -3) rotate(8 24 40)"),
];

/** The five moments. A banner has the colour of its side; the others stand on brown. */
export const PRINTS = [
  { id: "tent", ops: tent, name: "Tent", when: "Geen slagen in Camp" },
  { id: "horn", ops: horn, name: "Hoorn", when: "Wachten op een tegenstander" },
  { id: "raised", ops: raised, name: "Geheven banier", when: "Gewonnen, in de kleur van de winnaar", side: 0 },
  { id: "fallen", ops: fallen, name: "Gevallen banier", when: "Verloren, in de kleur van de verliezer", side: 1 },
  { id: "seal", ops: seal, name: "Gebroken zegel", when: "Geen verbinding" },
] as const;

const book: Op[] = [
  L("M24 10C18 5.500 11 5 2.500 6.500V39C11 37.500 18 38.500 24 43z"),
  M("M24 10c6-4.500 13-5 21.500-3.500V39C37 37.500 30 38.500 24 43z"),
  XK("M24 9v35", 2),
  XK("M8 15c4-.500 7.500 0 11 1.800M8 22c4-.500 7.500 0 11 1.800M8 29c4-.500 7.500 0 11 1.800M40 15c-4-.500-7.500 0-11 1.800M40 22c-4-.500-7.500 0-11 1.800M40 29c-4-.500-7.500 0-11 1.800", 1.900),
];
/** A cog of eight teeth in one line, so that the shade ends where the cog does; or only its right half. */
function cog(half: boolean): string {
  const at = (angle: number, r: number) => `${(24 + r * Math.sin((angle * Math.PI) / 180)).toFixed(2)} ${(24 - r * Math.cos((angle * Math.PI) / 180)).toFixed(2)}`;
  const tooth = (a: number) => [`${at(a - 14, 15.500)}`, `L${at(a - 7.500, 22)}`, `L${at(a + 7.500, 22)}`, `L${at(a + 14, 15.500)}`];
  const next = "A15.500 15.500 0 0 1 ";
  const between = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => tooth((from + i) * 45).join("")).join(next);
  if (!half) return `M${between(0, 7)}${next}${at(-14, 15.500)}z`;
  return `M24 2.200${tooth(0).slice(2).join("")}${next}${between(1, 3)}${next}${tooth(180).slice(0, 2).join("")}L24 45.800z`;
}
const gear: Op[] = [L(cog(false)), M(cog(true)), X(o(24, 24, 6.500))];
// The helmet of the units (src/game/ActIcon.tsx).
const helm: Op[] = [L("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H13l5 7v14L8 40V22C8 12 13 4 24 4z"), M("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H24z"), XK("M24 3v17", 2.200)];
// The clock of the History stamp, heavier: it is drawn as small as the signs beside it.
const clock: Op[] = [
  L(o(26, 25, 20)),
  M("M26 5a20 20 0 0 1 0 40z"),
  X(o(26, 25, 14)),
  X("M26 25L0 24V2h13z"),
  L("M1.500 11l4 15.500L20 17z"),
  L("M23.800 14h4.400v10l6.600 4.200-2.400 3.700-8.600-5.500z"),
];
const chat: Op[] = [L("M4 6h40v28H23l-10 10V34H4z"), M("M24 6h20v28H24z"), XK("M11 16h26M11 25h17", 3)];
// A scroll with the orders on it.
const log: Op[] = [
  L("M8 3h32a4 4 0 0 1 0 8H8a4 4 0 0 1 0-8zM8 37h32a4 4 0 0 1 0 8H8a4 4 0 0 1 0-8zM10 13h28v22H10z"),
  M("M24 3h16a4 4 0 0 1 0 8H24zM24 37h16a4 4 0 0 1 0 8H24zM24 13h14v22H24z"),
  XK("M15.500 19.500h17M19.500 28h9", 3),
];
const timeline: Op[] = [L("M4 21h40a3 3 0 0 1 0 6H4a3 3 0 0 1 0-6z"), M("M24 21h20a3 3 0 0 1 0 6H24z"), H(o(28, 24, 10), undefined, 5), M("M28 14a10 10 0 0 1 0 20z")];
// One arrow, to the north of the map: at 20 pixels the two halves of a needle looked the same.
const compass = (turn: string): Op[] => [L(o(24, 24, 21)), M("M24 3a21 21 0 0 1 0 42z"), X("M24 8l10.500 28L24 30l-10.500 6z", turn)];

/**
 * The signs for the parts of the game: the four of the choice (the rulebook, Settings, History and the chat), and those
 * that stand beside them on the map, which would else be lines in a column of prints. Closing, going back, zooming and
 * the menu stay lines: they work the screen and are not in the box.
 */
export const SIGNS = [
  { id: "book", ops: book, name: "Regelboek" },
  { id: "gear", ops: gear, name: "Settings" },
  { id: "clock", ops: clock, name: "History" },
  { id: "chat", ops: chat, name: "Chat" },
  { id: "helm", ops: helm, name: "Forces" },
  { id: "timeline", ops: timeline, name: "Timeline" },
  { id: "log", ops: log, name: "Log" },
  { id: "compass", ops: compass(""), name: "Kompas" },
] as const;

/** Draws the layers in order, as ActIcon.tsx does. A cut takes away what lies under it, so that it shows any ground. */
function Layers({ ops }: { ops: readonly Op[] }) {
  const id = React.useId().replace(/[^\w-]/g, "");
  let node: React.ReactNode = null;
  ops.forEach(([kind, d, width, transform], i) => {
    const line = kind === "xk";
    if (kind !== "l" && kind !== "k") {
      node = (
        <>
          <mask id={`${id}-${i}`} maskUnits="userSpaceOnUse" x="-6" y="-6" width="60" height="60">
            <path d="M-6-6h60v60H-6z" fill="#fff" stroke="none" />
            <path d={d} transform={transform} fill={line ? "none" : "#000"} stroke={width ? "#000" : "none"} strokeWidth={width || undefined} strokeLinejoin="round" />
          </mask>
          <g mask={`url(#${id}-${i})`}>{node}</g>
        </>
      );
      if (kind === "x" || kind === "xk") return;
    }
    node = (
      <>
        {node}
        {kind === "k" ? (
          <path d={d} transform={transform} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d={d} transform={transform} fill="currentColor" opacity={kind === "m" ? 0.6 : 1} />
        )}
      </>
    );
  });
  return <>{node}</>;
}

export function Print({ ops, size }: { ops: readonly Op[]; size: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 50 50" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <Layers ops={ops} />
    </svg>
  );
}

/** The signs as pictures for proof.css, which puts them in place of the lines: the stylesheet cannot draw them itself. */
export function signVariables(): Record<string, string> {
  const turned = { id: "compass-turned", ops: compass("rotate(180 24 24)") };
  return Object.fromEntries(
    [...SIGNS, turned].map(({ id, ops }) => [`--sign-${id}`, `url("data:image/svg+xml,${encodeURIComponent(renderToStaticMarkup(<Print ops={ops} size={48} />))}")`]),
  );
}
