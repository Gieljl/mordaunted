import * as React from "react";
import { type ActionId, type Side } from "./engine/data";
import { MARKS } from "./Glyph";
import { SIDES, type World, inWorld } from "./world";
import { H, K, L, Layers, M, type Op, X, XK, at, o } from "./woodcut";

/**
 * The icons of the actions, as woodcuts (woodcut.tsx). Both sides have the same ones. The Roman world has its own for the
 * giants, who are towers on wheels there, and 1944 for whatever shows a sword, a skull or a horn (OTHERWISE).
 */
export type ActIconKind = ActionId | "bid" | "orders" | "wait" | "gone" | "routed" | "cover" | "chat" | "nolink" | "history" | Print;
type Print = "tent" | "horn" | "seal" | "signpost";

const arrow: Op[] = [L("M24 1l7 12H17z"), L("M22.200 11h3.600v28h-3.600z"), L("M24 32l7 6v9l-7-5-7 5v-9z"), M("M24 32l7 6v9l-7-5z")];
const blade: Op[] = [L("M24 0l5 8v24H19V8z"), M("M24 0l5 8v24h-5z"), L("M12 31h24v5H12z"), L("M21.500 36h5v7h-5z"), L(o(24, 44.500, 3.500))];
const boot: Op[] = [L("M11 3h16v19c0 5 3 6 8 8 6 2 8 5 8 10v5H11z"), M("M20 14h7v8c0 5 3 6 8 8 6 2 8 5 8 7H20z"), XK("M9 12h20M9 38.500h36", 2.400)];
const flag = (x = 0): Op[] => [L(`M${8 + x} 2h4v44h-4z`), L(`M${12 + x} 5h29l-7 9.500 7 9.500H${12 + x}z`), M(`M${12 + x} 5h10v19H${12 + x}z`)];
export const helmet: Op[] = [L("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H13l5 7v14L8 40V22C8 12 13 4 24 4z"), M("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H24z"), XK("M24 3v17", 2.200)];
const skull: Op[] = [L("M24 4c12 0 18 7 18 17 0 7-3 11-8 13v9H14v-9C9 32 6 28 6 21 6 11 12 4 24 4z"), M("M24 4c12 0 18 7 18 17 0 7-3 11-8 13v9H24z"), X(o(16.500, 21, 4.800)), X(o(31.500, 21, 4.800)), X("M24 26l3.200 6h-6.400z"), XK("M20 37v8M28 37v8", 2)];
const horn: Op[] = [L("M2 7l6-3c3 13 12 18 23 17l1-7h5l7 25h-6l-3-4C17 38 3 27 2 7z"), M("M5 21c7 9 17 12 28 10l5 8-3-4C20 37 10 31 5 21z"), XK("M14 12l-7 9M23 18l-5 15M30 16l6 22", 2.200)];
const calling: Op[] = [...horn, K("M43 5l-4 5M47 13h-5M35 3l-1 5", 2.600)];
const fist: Op[] = [L("M10 12h28v16c0 4-3 6-6 7v11H16V35c-4-1-6-4-6-7z"), M("M24 24h14v4c0 4-3 6-6 7v11h-8z"), XK("M17 10v13M24 10v13M31 10v13M9 24h22v5h-9", 2.200)];
const troll: Op[] = [L("M14 21c8-5 21-3 23 6 2 8-5 8-6 14-1 5-13 7-16-1-2-6-7-13-1-19z"), M("M28 20c5 1 8 4 9 7 2 8-5 8-6 14-1 3-5 4-9 4 6-7 9-14 6-25z"), L(o(9, 15, 4.200)), L(o(17.500, 9.500, 4.600)), L(o(27.500, 8.500, 4.600)), L(o(37, 13, 5))];
const aimRing: Op[] = [K(o(24, 24, 14), 4.500), XK("M24 0v18M24 30v18M0 24h18M30 24h18", 8), K("M24 3v13M24 32v13M3 24h13M32 24h13", 4), L(o(24, 24, 3.600))];
const card: Op[] = [L("M10 3h22a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z")];
const pointing: Op[] = [L("M2 15h11v22H2z"), L("M15 16l9-3h19a3.500 3.500 0 0 1 0 7H31v0h3a3.200 3.200 0 0 1 0 6h-1a3.200 3.200 0 0 1-1 6h-1a3 3 0 0 1-2 6H20l-5-2z"), M("M15 28h15c2 1 2 3 1 4h0a3 3 0 0 1-2 6H20l-5-2z"), XK("M24 20.500h8M25 26.500h8M25 32h6", 1.800)];
const tent: Op[] = [L("M24 5l22 37H2z"), M("M24 5l22 37H30z"), X("M24 20l8 23H16z"), K("M24 7l-3-5M24 7l3-5", 2.600)];
/** An hourglass, built like the boot: a light plank over and under, and between them the glass, half in shade, with the sand in it. */
export const hourglass: Op[] = [
  L("M13 8h22c0 8.500-2.500 12-8.800 16 6.300 4 8.800 7.500 8.800 16H13c0-8.500 2.500-12 8.800-16C15.500 20 13 16.500 13 8z"),
  M("M24 8h11c0 8.500-2.500 12-8.800 16 6.300 4 8.800 7.500 8.800 16H24z"),
  L("M9 3h30v5H9zM9 40h30v5H9z"),
  X("M16 8h16c-.1 2.800-.6 5-1.600 7H17.600c-1-2-1.500-4.200-1.600-7z"),
  X("M24 26.500c5 3 7.600 6 8 11C29.500 34.500 27 33 24 33s-5.500 1.500-8 4.500c.4-5 3-8 8-11z"),
];
/** A hand of three cards, the middle one up: the card you bid. */
const slim = "M18 6h12a1.800 1.800 0 0 1 1.800 1.800v24.400A1.800 1.800 0 0 1 30 34H18a1.800 1.800 0 0 1-1.800-1.800V7.800A1.800 1.800 0 0 1 18 6z";
const handOfCards: Op[] = [
  L(slim, "translate(-3 8) rotate(-24 24 34)"),
  L(slim, "translate(3 8) rotate(24 24 34)"),
  M(slim, "translate(3 8) rotate(24 24 34)"),
  H(slim, "translate(0 -1)", 3),
  M("M24 5h6a1.800 1.800 0 0 1 1.800 1.800v24.400A1.800 1.800 0 0 1 30 33h-6z"),
  X("M24 13l3.600 6-3.600 6-3.600-6z"),
];
/** One card, on its way up out of the hand. */
const cardUp: Op[] = [
  L("M12 9h16a2 2 0 0 1 2 2v28a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z", "rotate(-12 20 25)"),
  X("M18 18l4 7-4 7-4-7z", "rotate(-12 20 25)"),
  H("M33 3l8.500 10.500h-6V31h-5V13.500h-6z", undefined, 3),
  M("M33 3l8.500 10.500h-6V31H33z"),
];
const R45 = "rotate(45 24 24)";
/** The mark of each side (FactionShape in Glyph.tsx), cut out of its banner. */
const mark = (side: Side) => X(inWorld(MARKS)[side], "translate(24 23.500) scale(.86) translate(-12 -12)");
/** The banner of a side at the end of a battle: raised on its pole, or fallen, the pole snapped and the cloth torn. */
const raised = (side: Side): Op[] => [
  L("M22.300 8h3.400v40h-3.400z"),
  M("M24 8h1.700v40H24z"),
  L("M24-1l3.800 5.500L24 10l-3.800-5.500z"),
  M("M24-1l3.800 5.500L24 10z"),
  L("M7 9h34v3.200H7z"),
  L("M9.500 14h29v28L24 34.500 9.500 42z"),
  M("M24 14h14.500v28L24 34.500z"),
  mark(side),
];
const fallen = (side: Side): Op[] => [
  L("M7.500 48V32.500l1.700 2 2-4.500V48z"),
  M("M9.300 48V34.500l1.900-4.500V48z"),
  ...at(
    [
      L("M22.300 8h3.400v35l-1.700-2.500-1.700 4z"),
      L("M24-1l3.800 5.500L24 10l-3.800-5.500z"),
      M("M24-1l3.800 5.500L24 10z"),
      L("M7 9h34v3.200H7z"),
      L("M9.500 14h29v19l-4-3.500-2.500 8-4.500-5.500L24 38.500l-3.500-7-4 4.500-3-6.500-4 3z"),
      M("M24 14h14.500v19l-4-3.500-2.500 8-4.500-5.500L24 38.500z"),
      mark(side),
    ],
    "translate(-1 7.500) rotate(36 18 34) scale(.84)",
  ),
];

/** Prints for a moment that would otherwise be only a sentence, with enough in them to look at on a stamp of 96 px. */
const PRINTS: Record<Print, Op[]> = {
  // No battles in the camp.
  tent: [
    // the pole with its pennant, then the canvas, in the shade on the right, with a seam and the way in
    L("M23 2h2.200v12H23z"),
    L("M25.200 2.500L37 6l-11.800 3.500z"),
    L("M24.100 11C26 22 33 32 45.500 38L43 44H5l-2.500-6C15 32 22.200 22 24.100 11z"),
    M("M24.100 11C26 22 33 32 45.500 38L43 44H24.100z"),
    XK("M8.500 34.800c4 2.600 8 2.600 10.600.200M39.600 34.800c-4 2.600-8 2.600-10.600.200", 1.700),
    X("M24.100 21.500L31.300 45H16.900z"),
    L("M24.100 21.500L17.200 44h-4.700c5.500-6 9-13.500 11.600-22.500z"),
  ],
  // Waiting for an opponent: the horn of Rally calls.
  horn: calling,
  // No connection.
  seal: [
    // a round of wax on its ribbon, broken across, the right half slipped away
    L("M12.500 32l-6 12.500 5.500-.700 3 4 5.500-12z"),
    M("M31 34l5.500 13 2.700-4.500 5.300.300-6.500-12z"),
    ...at([H("M24.500 5.500c-3-1.500-5 .8-7.500 1.200-3 .5-5 2-6.300 4.600C9.500 13.700 6.500 15 6 18c-.4 2.500 1 4.200.6 6.700-.4 2.700.4 5 2.400 7 1.800 1.900 2.200 4.700 4.700 6 2.200 1.200 4.300.6 6.300 2l2.500 1.300-2.500-8 4.500-6.500-5-6.500 5.500-7z", undefined, 3), XK("M20.500 11.500C14.500 13.500 11.500 18 11.500 23.500S14.500 33 18.500 35", 2)], "translate(-1 -2.500)"),
    ...at([X("M24.500 5.500c2.800-1 4.700.5 7 1 2.900.6 5.200 1.700 6.500 4.500 1.100 2.400 3.700 3.900 4 6.700.3 2.500-1.200 4.200-.9 6.700.3 2.800-.5 5.100-2.600 7-1.900 1.800-2.200 4.600-4.800 5.800-2.300 1.100-4.300.4-6.400 1.700l-4.800 2.100-2.500-8 4.500-6.500-5-6.500 5.500-7z", "translate(-.8 1)"), M("M24.500 5.500c2.800-1 4.700.5 7 1 2.900.6 5.200 1.700 6.500 4.500 1.100 2.400 3.700 3.900 4 6.700.3 2.500-1.200 4.200-.9 6.700.3 2.800-.5 5.100-2.600 7-1.900 1.800-2.200 4.600-4.800 5.800-2.300 1.100-4.300.4-6.400 1.700l-4.800 2.100-2.500-8 4.500-6.500-5-6.500 5.500-7z"), XK("M29.500 11.500c5 2 8 6.500 8 12s-3 9.500-8 11.500", 2)], "translate(2.400 -3) rotate(8 24 40)"),
  ],
  // The way in for a new player: the tutorial.
  signpost: [
    // the post in its mound, then a board to either side, each with the grain of its wood
    L("M21 3.500L24 1l3 2.500V44h-6z"),
    M("M24 1l3 2.500V44h-3z"),
    H("M8 46c2.500-4.500 8.500-7 16-7s13.500 2.500 16 7z", undefined, 2.500),
    M("M24 39c7.500 0 13.500 2.500 16 7H24z"),
    H("M10 7.500h27.500L45 14l-7.500 6.500H10l2-6.500z", undefined, 2.500),
    M("M24 7.500h13.500L45 14l-7.500 6.500H24z"),
    XK("M16 12h9M20 16h15", 1.600),
    H("M37 24H12.500L5 30l7.500 6H37l-1.800-6z", undefined, 2.500),
    M("M24 24h13l-1.800 6 1.800 6H24z"),
    XK("M13 28.500h14M22 32h9", 1.600),
  ],
};

/** One for every action of the rules: for an action that both sides name differently, and for what any card can do. */
const KIND: Record<ActIconKind, Op[]> = {
  ...PRINTS,
  move: boot,
  shoot: at(blade, R45),
  suppress: [...at(arrow, "translate(1 -1) rotate(180 9 12) scale(.5)"), ...at(arrow, "translate(12 24) rotate(180 12 0) scale(.5)"), ...at(arrow, "translate(23 24) rotate(180 12 0) scale(.5)"), L("M4 38c1-13 10-18 20-18s19 5 20 18z", "translate(0 6)"), M("M24 20c10 0 19 5 20 18H30c0-9-2-14-6-18z", "translate(0 6)")],
  capture: flag(),
  fix: [...skull, XK("M5 45L43 3", 9), K("M5 45L43 3", 4)],
  conceal: [...at(skull, "translate(-3 6) scale(.78)"), H("M29 6h8V0l11 10-11 10v-6h-8z", "translate(0 1)")],
  reinforce: [...at(helmet, "translate(-4 6) scale(.86)"), H("M35 2h6v7h7v6h-7v7h-6v-7h-7V9h7z")],
  rally: calling,
  guide: pointing,
  push: [K("M40 17A18 18 0 1 0 42 26", 4.500), L("M44 5v16H29z"), ...at(blade, "translate(12 11) scale(.5) ")],
  bid: handOfCards,
  // Only in the status bar: a card to play, and the other side is at it.
  orders: cardUp,
  wait: hourglass,
  // Only in the messages: what came of it (off the board, routed, in cover), chat and the connection.
  gone: [L("M22 4.200C18 6 14 7 9 7v15c0 11 6 18 14 22.500l-3-11 5-8-6-7.500z", "translate(-2 0) rotate(-6 16 26)"), M("M25 4.200c5 1.800 9 2.800 14 2.800v15c0 11-6 18-14 22.500l-2-11 5-8-6-7.500z", "translate(2.500 0) rotate(7 32 26)")],
  routed: [L("M13 25.500l3.200-2V46H13z"), ...at([L("M12.500 2h3v23l-3-1.500z"), L("M15.500 4h25l-6 6.500 6 6.500h-25z"), M("M27 4h13.500l-6 6.500 6 6.500H27z")], "translate(1 0) rotate(33 14 24)")],
  cover: [L("M24 3c5 3 10 4 15 4v15c0 11-6 18-15 23C15 40 9 33 9 22V7c5 0 10-1 15-4z"), M("M24 3c5 3 10 4 15 4v15c0 11-6 18-15 23z"), XK("M9 19.500h30", 1.800)],
  chat: [L("M5 8h38v25H23l-9 9v-9H5z"), M("M24 8h19v25H24z"), XK("M11 16.500h26M11 24h17", 2)],
  nolink: [L("M24 41L3 18.500a31 31 0 0 1 42 0z"), M("M24 10.500a31 31 0 0 1 21 8L24 41z"), XK("M8.500 24.500a22 22 0 0 1 31 0M15.500 32a12 12 0 0 1 17 0", 3), XK("M8 45L41 4", 6), L("M7.500 43.500L40 3l1.800 1.500L9.300 45z")],
  // The clock of the History button.
  history: [L(o(26, 25, 18)), M("M26 7a18 18 0 0 1 0 36z"), X(o(26, 25, 15.200)), X("M26 25L4 23.500V6h10z"), L("M4.500 14l2.500 10.500L16 18.500z"), L("M24.700 13h2.600v11.300l8 5-1.300 2.200-9.300-5.700z")],
  hold: [...at(card, "rotate(-14 24 24) translate(-1 -1) scale(.84)"), H("M31 22h8v12h7L35 47 24 34h7z")],
  fallback: [L("M2 17L18 3v9h10c12 0 18 7 18 16S40 45 28 45H14v-9h14c6 0 9-3 9-8s-3-7-9-7H18v10z"), M("M37 28c0-5-3-7-9-7h-4l8-8c9 1 14 7 14 15 0 9-6 17-18 17h-6l6-9h4c6 0 9-3 9-8z")],
  aim: aimRing,
  advance: [...at(troll, "translate(-1 14) scale(.68)"), ...at(troll, "translate(17 14) scale(.68)"), L("M24 0l9 10H15z")],
  camp: tent,
  fell: [...at(fist, "translate(4 34) scale(.84 -.8)"), L("M0 36h15l5 5 4-7 4 7 5-5h15v5H36l-7 6-5-4-5 4-7-6H0z")],
  blast: [L("M24 0l6 13L43 6l-5 13 10 5-10 5 5 13-13-6-6 12-6-12-13 6 5-13L0 24l10-5L5 6l13 7z"), M("M24 0l6 13L43 6l-5 13 10 5-10 5 5 13-13-6-6 12z"), X("M24 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3z")],
  recover: [L("M5 5q19 7 38 0v18c0 13-9 19-19 24C14 42 5 36 5 23z"), M("M24 8.500q9 0 19-3.500v18c0 13-9 19-19 24z"), X("M24 12l11 12h-6v11H19V24h-6z")],
};

/** A wheel with its spokes, and a tower with battlements. */
const wheel = (x: number, y: number): Op[] => [L(o(x, y, 10.500)), M(`M${x} ${y - 10.5}a10.500 10.500 0 0 1 0 21z`), X(o(x, y, 6.800)), K(`M${x} ${y - 7}v14M${x - 7} ${y}h14`, 2.600), L(o(x, y, 3))];
const tower: Op[] = [L("M11 2h6v5h4V2h6v5h4V2h6v14H11z"), L("M14 16h20l4 25H10z"), M("M24 7h3V2h0v5h4V2h6v14h-3l4 25H24z"), X("M20 41V31a4 4 0 0 1 8 0v10z"), X("M22 19h4v6h-4z")];
/** For 1944: a rifle and a cartridge, upright round x = 24, a helmet, a cloud, a whistle and a tank. */
const rifle: Op[] = [L("M22.800-3h2.400v18h-2.400zM24.600-2h2v3.500h-2z"), L("M21.300 12h5.400v19l2.600 5v13h-9V36l1-5z"), M("M24 12h2.700v19l2.600 5v13H24z"), L("M26.700 26.500h5v2.800h-5z"), XK("M21.300 19h5.400", 1.800)];
const cartridge: Op[] = [L("M24 1c4 5 5.500 10 5.500 15v3h-11v-3C18.500 11 20 6 24 1z"), M("M24 1c4 5 5.500 10 5.500 15v3H24z"), L("M17.500 21h13v20h-13zM16.500 43.500h15V48h-15z"), M("M24 21h6.500v20H24zM24 43.500h7.500V48H24z")];
export const helmetOf44: Op[] = [L("M5 31C4 14 12 6 24 6s20 8 19 25z"), M("M24 6c12 0 20 8 19 25H30c3-9 1-18-6-25z"), L("M1.500 30c14-5 31-5 45 0l.5 5.500c-14-4-32-4-46 0z"), K("M9 37c2 6 7 9 15 9s13-3 15-9", 2.600)];
const cloud: Op[] = [L("M10 32C4 32 0 28 1 22c1-5 5-7 10-6C13 8 19 4 26 5c6 1 10 5 11 11 6-1 11 3 11 9 0 5-4 8-9 8z"), M("M26 5c6 1 10 5 11 11 6-1 11 3 11 9 0 5-4 8-9 8H25c8-7 9-19 1-28z"), K("M4 39h22M34 39h11M10 46h9M27 46h14", 3.600)];
const whistle: Op[] = [K(o(3.500, 19, 4), 2.600), L("M19 15h28v12H36c0 12-7 19-17 19S2 40 2 30.500 9 15 19 15z"), M("M47 21v6H36c0 12-7 19-17 19-6 0-11-3-14-7 16 4 27-4 29-18z"), X(o(19, 30.500, 8)), L(o(21, 33, 3.600)), X("M29 15h6v5h-9z")];
const blown: Op[] = [...whistle, K("M29 9l-3-7M36 8l2-7M22 10l-7-5", 2.600)];
const tankFlat: Op[] = [L("M12 9h15c4 0 6 3 6 9H9c0-6 1-9 3-9zM32 11.500h15v3.600H32z"), M("M23 9h4c4 0 6 3 6 9H23z"), L("M3 20h34l7 8H2z"), M("M24 20h13l7 8H24z"), L("M8 30h30c7 0 7 12 0 12H8c-7 0-7-12 0-12z"), X(o(9.500, 36, 3.200)), X(o(18.500, 36, 3.200)), X(o(27.500, 36, 3.200)), X(o(36.500, 36, 3.200))];
/** What the other worlds draw otherwise. */
const OTHERWISE: Record<World, Partial<Record<ActIconKind, Op[]>>> = {
  middleEarth: {},
  roman: {
    advance: [...wheel(12.500, 34), ...wheel(35.500, 34), L("M24 0l11 13h-7v9h-8v-9h-7z")],
    fell: [...at(tower, "translate(1 3) rotate(-24 24 40) scale(.8)"), L("M0 38h13l5 4 4-6 4 6 6-4h16v8H36l-7 4-5-3-5 3-7-4H0z")],
  },
  ww2: {
    horn: blown,
    shoot: at(rifle, R45),
    suppress: [...at(cartridge, "translate(1 -1) rotate(180 9 12) scale(.44)"), ...at(cartridge, "translate(13 23) rotate(180 12 0) scale(.44)"), ...at(cartridge, "translate(24 23) rotate(180 12 0) scale(.44)"), L("M4 38c1-13 10-18 20-18s19 5 20 18z", "translate(0 7)"), M("M24 20c10 0 19 5 20 18H30c0-9-2-14-6-18z", "translate(0 7)")],
    fix: [...cloud, XK("M5 45L43 3", 9), K("M5 45L43 3", 4)],
    conceal: [...at(cloud, "translate(-1 11) scale(.78)"), H("M29 6h8V0l11 10-11 10v-6h-8z", "translate(0 1)")],
    reinforce: [...at(helmetOf44, "translate(-1 9) scale(.82)"), H("M35 2h6v7h7v6h-7v7h-6v-7h-7V9h7z")],
    rally: blown,
    push: [K("M40 17A18 18 0 1 0 42 26", 4.500), L("M44 5v16H29z"), ...at(rifle, "translate(12.500 13.500) scale(.46)")],
    advance: [...at(tankFlat, "translate(0 14) scale(.7)"), ...at(tankFlat, "translate(14 21) scale(.7)"), L("M24 0l9 10H15z")],
    // A shell against a plate of steel.
    fell: [...at(cartridge, "translate(-7 0) rotate(90 24 24) translate(4 4) scale(.84)"), L("M38 0h10v48H38l3-9-5-6 5-9-5-9 5-6z"), M("M43 0h5v48h-5z"), K("M33 14l-4-6M33 34l-4 6", 2.600)],
  },
};

/** Every icon, for the style sheet of the trial version. */
export const ACT_ICONS = Object.keys(KIND) as ActIconKind[];

/** The icon of an action, the same for both sides. */
export function ActIcon({ act, size = 20 }: { act: ActIconKind; size?: number }) {
  return (
    <svg viewBox="-1 -1 50 50" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <Layers ops={inWorld(OTHERWISE)[act] ?? KIND[act]} />
    </svg>
  );
}
/** The end of a battle: the banner of a side, on a stamp of its colour. */
export function BannerStamp({ side, down }: { side: Side; down: boolean }) {
  return (
    <span className="md-stamp" style={{ "--side": SIDES[side].color } as React.CSSProperties} aria-hidden="true">
      <svg viewBox="-1 -1 50 50">
        <Layers ops={down ? fallen(side) : raised(side)} />
      </svg>
    </span>
  );
}
/** What any card can do, whatever is on it. */
const ANY: ActIconKind[] = ["hold", "fallback", "recover"];
/** An action as it is printed on the cards: its icon, light, on the plain colour of a side; brown for both sides, grey for what any card can do. */
export function ActStamp({ act, side, size }: { act: ActIconKind; side?: Side; size?: number }) {
  const style = { ...(side !== undefined ? { "--side": SIDES[side].color } : {}), ...(size ? { width: size, height: size } : {}) } as React.CSSProperties;
  return (
    <span className={`md-stamp${ANY.includes(act) ? " md-stamp-any" : ""}`} style={style} aria-hidden="true">
      <ActIcon act={act} />
    </span>
  );
}
