import * as React from "react";
import { helmet, helmetOf44, hourglass } from "./ActIcon";
import { L, Layers, M, H, type Op, X, XK, o } from "./woodcut";
import { inWorld } from "./world";

/**
 * The signs on buttons and beside a line of text, in one of three sizes; a character would turn into an emoji on some
 * phones. There are two kinds:
 * - what works the screen or the device (close, back, zoom, a bell, the time left) is a line, in a box of 24, always as
 *   thick as LINE says, whatever its size;
 * - a part of the game (the rulebook, Settings, History, the chat, and what stands beside them on the map; the rounds to
 *   hold out) is a woodcut, as the actions on the cards are (woodcut.tsx).
 */
export const LINES = {
  close: "M5.5 5.5l13 13M18.5 5.5l-13 13",
  menu: "M4 6.5h16M4 12h16M4 17.5h16",
  back: "M20 12H4.5M10.5 5.5L4 12l6.5 6.5",
  check: "M4.5 12.5l5 5.5L19.5 6",
  up: "M5 15.5l7-7 7 7",
  down: "M5 8.5l7 7 7-7",
  prev: "M15.5 4.5L8 12l7.5 7.5",
  next: "M8.5 4.5L16 12l-7.5 7.5",
  here: "M4 12h15M12.5 5.5L19 12l-6.5 6.5",
  undo: "M8.5 4L3.5 9l5 5M3.500 9h11a5.5 5.5 0 0 1 0 11H9",
  play: "M7.5 4.5v15l12-7.5z",
  pause: "M8 5v14M16 5v14",
  plus: "M12 4.5v15M4.5 12h15",
  minus: "M4.5 12h15",
  whole: "M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5L13.5 10.5M4.5 19.5l6-6",
  table: "M3 6.500h6.500L6 10.700a3.4 3.4 0 1 1-3.2 5M14 6.500v11h2a5.5 5.5 0 0 0 0-11z",
  flat: "M3 9.300a3.2 3.2 0 1 1 5.7 2L3 17.500h6.700M14 6.500v11h2a5.5 5.5 0 0 0 0-11z",
  // Notifications and sound, and the same turned off.
  bell: "M5 17.500h14c-1.600-1.800-2-3.600-2-7a5 5 0 0 0-10 0c0 3.400-.4 5.200-2 7zM10 21h4",
  bellOff: "M5 17.500h14c-1.600-1.800-2-3.600-2-7a5 5 0 0 0-10 0c0 3.400-.4 5.200-2 7zM10 21h4M3.500 3.500l17 17",
  sound: "M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9.500a4 4 0 0 1 0 5M18.500 6.500a8 8 0 0 1 0 11",
  soundOff: "M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5",
  // The time left for a move online.
  clock: "M20 13.500a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM10 2.500h4M12 2.500v3M12 9v4.500l3 2",
};

/** A cog of eight teeth in one line, so that the shade ends where the cog does; or only its right half. */
function cog(half: boolean): string {
  const at = (angle: number, r: number) => `${(24 + r * Math.sin((angle * Math.PI) / 180)).toFixed(2)} ${(24 - r * Math.cos((angle * Math.PI) / 180)).toFixed(2)}`;
  const tooth = (a: number) => [at(a - 14, 15.5), `L${at(a - 7.5, 22)}`, `L${at(a + 7.5, 22)}`, `L${at(a + 14, 15.5)}`];
  const next = "A15.5 15.5 0 0 1 ";
  const between = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => tooth((from + i) * 45).join("")).join(next);
  if (!half) return `M${between(0, 7)}${next}${at(-14, 15.5)}z`;
  return `M24 2.2${tooth(0).slice(2).join("")}${next}${between(1, 3)}${next}${tooth(180).slice(0, 2).join("")}L24 45.8z`;
}

/** A playing card of 24 by 32 with its corner at x, y; or only its right half. */
function playingCard(x: number, y: number, half = false): string {
  return half ? `M${x + 12} ${y}h9a3 3 0 0 1 3 3v26a3 3 0 0 1-3 3h-9z` : `M${x + 3} ${y}h18a3 3 0 0 1 3 3v26a3 3 0 0 1-3 3h-18a3 3 0 0 1-3-3v-26a3 3 0 0 1 3-3z`;
}

/** The parts of the game. Drawn as small as they are, their cuts are wider than those of an action on its stamp. */
export const PARTS = {
  book: [
    L("M24 10C18 5.500 11 5 2.500 6.500V39C11 37.500 18 38.500 24 43z"),
    M("M24 10c6-4.500 13-5 21.500-3.500V39C37 37.500 30 38.500 24 43z"),
    XK("M24 9v35", 2),
    XK("M8 15c4-.500 7.500 0 11 1.800M8 22c4-.500 7.500 0 11 1.800M8 29c4-.500 7.500 0 11 1.800M40 15c-4-.500-7.500 0-11 1.800M40 22c-4-.500-7.500 0-11 1.800M40 29c-4-.500-7.500 0-11 1.800", 1.900),
  ],
  gear: [L(cog(false)), M(cog(true)), X(o(24, 24, 6.500))],
  // The helmet of the units, as on Reinforce.
  helm: helmet,
  // The rounds a side still has to hold out.
  hourglass,
  // A clock that runs back.
  history: [L(o(26, 25, 20)), M("M26 5a20 20 0 0 1 0 40z"), X(o(26, 25, 14)), X("M26 25L0 24V2h13z"), L("M1.500 11l4 15.500L20 17z"), L("M23.800 14h4.400v10l6.600 4.200-2.400 3.700-8.600-5.500z")],
  // A slider, as under a video.
  timeline: [L("M4 21h40a3 3 0 0 1 0 6H4a3 3 0 0 1 0-6z"), M("M24 21h20a3 3 0 0 1 0 6H24z"), H(o(28, 24, 10), undefined, 5), M("M28 14a10 10 0 0 1 0 20z")],
  // A scroll with the orders on it.
  log: [
    L("M8 3h32a4 4 0 0 1 0 8H8a4 4 0 0 1 0-8zM8 37h32a4 4 0 0 1 0 8H8a4 4 0 0 1 0-8zM10 13h28v22H10z"),
    M("M24 3h16a4 4 0 0 1 0 8H24zM24 37h16a4 4 0 0 1 0 8H24zM24 13h14v22H24z"),
    XK("M15.500 19.500h17M19.500 28h9", 3),
  ],
  chat: [L("M4 6h40v28H23l-10 10V34H4z"), M("M24 6h20v28H24z"), XK("M11 16h26M11 25h17", 3)],
  // PROPOSAL: the reserve, three cards of a stack that lie a little apart.
  reserve: [
    L(playingCard(19, 3)),
    M(playingCard(19, 3, true)),
    H(playingCard(12, 8)),
    M(playingCard(12, 8, true)),
    H(playingCard(5, 13)),
    M(playingCard(5, 13, true)),
    X("M17 21.500l4.500 7.500-4.500 7.500-4.500-7.500z"),
  ],
} satisfies Record<string, Op[]>;

/** The part of the game as the world on screen draws it. */
const partOf = (of: keyof typeof PARTS): Op[] => (of === "helm" ? inWorld({ middleEarth: helmet, roman: helmet, ww2: helmetOf44 }) : PARTS[of]);

export type SignName = keyof typeof LINES | keyof typeof PARTS;
/** Beside a line of text; on a button; on a button with nothing else on it. */
export type SignSize = 16 | 20 | 24;

/** How thick every line is, in pixels on the screen. */
const LINE = 1.9;

export function Sign({ of, size = 20 }: { of: SignName; size?: SignSize }) {
  const box = { className: "md-sign", width: size, height: size, "aria-hidden": true };
  if (of in PARTS)
    return (
      <svg {...box} viewBox="-1 -1 50 50">
        <Layers ops={partOf(of as keyof typeof PARTS)} />
      </svg>
    );
  return (
    <svg {...box} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={(LINE * 24) / size} strokeLinecap="round" strokeLinejoin="round">
      <path d={LINES[of as keyof typeof LINES]} />
    </svg>
  );
}

/** The compass, a woodcut too: one arrow, to the north of the map. It turns with the map; the shade stays on the right. */
export function Compass({ turned = false, size = 24 }: { turned?: boolean; size?: SignSize }) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg className="md-sign" viewBox="-25 -25 50 50" width={size} height={size} aria-hidden="true" fill="currentColor">
      <mask id={id} maskUnits="userSpaceOnUse" x="-25" y="-25" width="50" height="50">
        <circle r="21" fill="white" />
        <path className="md-compass-needle" d="M0-16l10.500 28L0 6l-10.500 6z" fill="black" style={{ transform: `rotate(${turned ? 180 : 0}deg)` }} />
      </mask>
      <g mask={`url(#${id})`}>
        <path d="M0-21a21 21 0 0 0 0 42z" />
        <path d="M0-21a21 21 0 0 1 0 42z" opacity="0.6" />
      </g>
    </svg>
  );
}
