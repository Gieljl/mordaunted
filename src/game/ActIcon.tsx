import * as React from "react";
import { type ActionId, type CardType, isGiant } from "./engine/data";

/**
 * The icons of the actions, in a 48x48 box: filled shapes in the three tones of the emblems (emblems.tsx), the lit
 * side, the shaded side and the cuts, through which the ground shows. An action has the picture of its own name:
 * footprints for Range Ahead, paws for Prowl.
 */
export type ActIconKind = ActionId | "bid";
type Op = [kind: "l" | "m" | "h" | "x" | "k" | "xk", d: string, w?: number, tf?: string];
const L = (d: string, tf?: string): Op => ["l", d, 0, tf]; // the lit side
const M = (d: string, tf?: string): Op => ["m", d, 0, tf]; // the shaded side
const H = (d: string, tf?: string, w = 4): Op => ["h", d, w, tf]; // the lit side, cut loose from what lies under it
const X = (d: string, tf?: string): Op => ["x", d, 0, tf]; // a cut
const K = (d: string, w = 3, tf?: string): Op => ["k", d, w, tf]; // a line
const XK = (d: string, w = 2, tf?: string): Op => ["xk", d, w, tf]; // a cut line
const o = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const at = (ops: Op[], tf: string): Op[] => ops.map(([k, d, w, t]) => [k, d, w, t ? `${tf} ${t}` : tf]);

const arrow: Op[] = [L("M24 1l7 12H17z"), L("M22.200 11h3.600v28h-3.600z"), L("M24 32l7 6v9l-7-5-7 5v-9z"), M("M24 32l7 6v9l-7-5z")];
const bolt: Op[] = [L("M24 8l5 9H19z"), L("M22 15h4v15h-4z"), L("M18 28h12v7H18z")];
const blade: Op[] = [L("M24 0l5 8v24H19V8z"), M("M24 0l5 8v24h-5z"), L("M12 31h24v5H12z"), L("M21.500 36h5v7h-5z"), L(o(24, 44.500, 3.500))];
const boot: Op[] = [L("M11 3h16v19c0 5 3 6 8 8 6 2 8 5 8 10v5H11z"), M("M20 14h7v8c0 5 3 6 8 8 6 2 8 5 8 7H20z"), XK("M9 12h20M9 38.500h36", 2.400)];
const print: Op[] = [L("M0-11c5 0 6.500 4 6.500 9C6.500 2 5 4 0 4s-6.500-2-6.500-6c0-5 1.500-9 6.500-9z"), L("M-4.800 6.500h9.600V9a4.800 4.800 0 0 1-9.600 0z")];
const paw: Op[] = [L("M0 0c5 0 8 5 7 8.500-1 3-4 2-7 2s-6 1-7-2C-8 5-5 0 0 0z"), L(o(-8, -2, 2.900)), L(o(-3.200, -7, 3.100)), L(o(3.200, -7, 3.100)), L(o(8, -2, 2.900))];
const flag = (x = 0): Op[] => [L(`M${8 + x} 2h4v44h-4z`), L(`M${12 + x} 5h29l-7 9.500 7 9.500H${12 + x}z`), M(`M${12 + x} 5h10v19H${12 + x}z`)];
const helmet: Op[] = [L("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H13l5 7v14L8 40V22C8 12 13 4 24 4z"), M("M24 4c11 0 16 8 16 18v18l-10 5V31l5-7H24z"), XK("M24 3v17", 2.200)];
const skull: Op[] = [L("M24 4c12 0 18 7 18 17 0 7-3 11-8 13v9H14v-9C9 32 6 28 6 21 6 11 12 4 24 4z"), M("M24 4c12 0 18 7 18 17 0 7-3 11-8 13v9H24z"), X(o(16.500, 21, 4.800)), X(o(31.500, 21, 4.800)), X("M24 26l3.200 6h-6.400z"), XK("M20 37v8M28 37v8", 2)];
const horn: Op[] = [L("M2 7l6-3c3 13 12 18 23 17l1-7h5l7 25h-6l-3-4C17 38 3 27 2 7z"), M("M5 21c7 9 17 12 28 10l5 8-3-4C20 37 10 31 5 21z"), XK("M14 12l-7 9M23 18l-5 15M30 16l6 22", 2.200)];
const fist: Op[] = [L("M10 12h28v16c0 4-3 6-6 7v11H16V35c-4-1-6-4-6-7z"), M("M24 24h14v4c0 4-3 6-6 7v11h-8z"), XK("M17 10v13M24 10v13M31 10v13M9 24h22v5h-9", 2.200)];
const flame: Op[] = [L("M25 1c2 9 13 13 13 27 0 10-6 17-14 17S10 38 10 29c0-7 4-10 6-16 3 2 4 5 4 8 4-5 6-11 5-20z"), M("M25 1c2 9 13 13 13 27 0 10-6 17-14 17 6-4 8-9 7-15-1-7-7-11-6-29z"), X("M24 28c4 4 5 6 5 9a5 5 0 0 1-10 0c0-3 3-5 5-9z")];
const rock: Op[] = [L("M7 26l7-14 13-5 12 7 4 14-8 12-17 3-10-7z"), M("M27 7l12 7 4 14-8 12-17 3 12-15z"), XK("M14 12l5 10 11 6M19 22l-7 10", 1.800)];
const tree: Op[] = [L("M24 2c8 0 11 5 11 9 6 1 8 6 7 10-1 6-6 8-12 8H18c-7 0-11-3-12-8-1-5 2-9 7-10 0-5 4-9 11-9z"), M("M35 11c6 1 8 6 7 10-1 6-6 8-12 8h-6c8-3 12-9 11-18z"), L("M20 27h8l1 11 7 7H12l7-7z")];
const root: Op[] = [L("M15 2h17l1 22c2 7 8 9 12 18l-10-4 1 8-8-6-4 7-5-7-8 6 1-8-9 4c4-9 11-11 13-18z"), M("M24 2h8l1 22c2 7 8 9 12 18l-10-4 1 8-8-6-4 7z"), XK("M20 6v14M28 12v14", 1.800)];
const troll: Op[] = [L("M14 21c8-5 21-3 23 6 2 8-5 8-6 14-1 5-13 7-16-1-2-6-7-13-1-19z"), M("M28 20c5 1 8 4 9 7 2 8-5 8-6 14-1 3-5 4-9 4 6-7 9-14 6-25z"), L(o(9, 15, 4.200)), L(o(17.500, 9.500, 4.600)), L(o(27.500, 8.500, 4.600)), L(o(37, 13, 5))];
const aimRing: Op[] = [K(o(24, 24, 14), 4.500), XK("M24 0v18M24 30v18M0 24h18M30 24h18", 8), K("M24 3v13M24 32v13M3 24h13M32 24h13", 4), L(o(24, 24, 3.600))];
const card: Op[] = [L("M10 3h22a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z")];
const chain: Op[] = [K("M20 28l-4 4a6.500 6.500 0 0 1-9-9l7-7a6.500 6.500 0 0 1 9 0", 4.600), K("M28 20l4-4a6.500 6.500 0 0 1 9 9l-7 7a6.500 6.500 0 0 1-9 0", 4.600)];
const club: Op[] = [L("M19 3c6-3 13 0 13 8 0 9-3 16-4 23h-6c-1-7-7-14-7-22 0-4 1-7 4-9z"), M("M27 2c4 1 5 5 5 9 0 9-3 16-4 23h-3c2-11 5-21 2-32z"), L("M22 36h5v10h-5z"), L("M15 8l-7-3 7 9zM32 8l7-3-6 9zM17 19l-7 1 8 5zM31 19l7 1-8 5z")];
const pointing: Op[] = [L("M2 15h11v22H2z"), L("M15 16l9-3h19a3.500 3.500 0 0 1 0 7H31v0h3a3.200 3.200 0 0 1 0 6h-1a3.200 3.200 0 0 1-1 6h-1a3 3 0 0 1-2 6H20l-5-2z"), M("M15 28h15c2 1 2 3 1 4h0a3 3 0 0 1-2 6H20l-5-2z"), XK("M24 20.500h8M25 26.500h8M25 32h6", 1.800)];
const tent: Op[] = [L("M24 5l22 37H2z"), M("M24 5l22 37H30z"), X("M24 20l8 23H16z"), K("M24 7l-3-5M24 7l3-5", 2.600)];
const R45 = "rotate(45 24 24)";

/** One for every action of the rules: for an action that both sides name differently, and for what any card can do. */
const KIND: Record<ActIconKind, Op[]> = {
  move: boot,
  shoot: at(blade, R45),
  suppress: [...at(arrow, "translate(1 -1) rotate(180 9 12) scale(.5)"), ...at(arrow, "translate(12 24) rotate(180 12 0) scale(.5)"), ...at(arrow, "translate(23 24) rotate(180 12 0) scale(.5)"), L("M4 38c1-13 10-18 20-18s19 5 20 18z", "translate(0 6)"), M("M24 20c10 0 19 5 20 18H30c0-9-2-14-6-18z", "translate(0 6)")],
  capture: flag(),
  fix: [...skull, XK("M5 45L43 3", 9), K("M5 45L43 3", 4)],
  conceal: [...at(skull, "translate(-3 6) scale(.78)"), H("M29 6h8V0l11 10-11 10v-6h-8z", "translate(0 1)")],
  reinforce: [...at(helmet, "translate(-4 6) scale(.86)"), H("M35 2h6v7h7v6h-7v7h-6v-7h-7V9h7z")],
  rally: [...horn, K("M43 5l-4 5M47 13h-5M35 3l-1 5", 2.600)],
  guide: pointing,
  push: [K("M40 17A18 18 0 1 0 42 26", 4.500), L("M44 5v16H29z"), ...at(blade, "translate(12 11) scale(.5) ")],
  bid: [...at(card, "translate(3 0)"), X("M14 8h12v14H14z"), L("M18.500 19v-8l-2 1v-2l4-1.500h1V19z"), M("M14 28h20v11H14z")],
  hold: [...at(card, "rotate(-14 24 24) translate(-1 -1) scale(.84)"), H("M31 22h8v12h7L35 47 24 34h7z")],
  fallback: [L("M2 17L18 3v9h10c12 0 18 7 18 16S40 45 28 45H14v-9h14c6 0 9-3 9-8s-3-7-9-7H18v10z"), M("M37 28c0-5-3-7-9-7h-4l8-8c9 1 14 7 14 15 0 9-6 17-18 17h-6l6-9h4c6 0 9-3 9-8z")],
  aim: aimRing,
  advance: [...at(troll, "translate(-1 14) scale(.68)"), ...at(troll, "translate(17 14) scale(.68)"), L("M24 0l9 10H15z")],
  camp: tent,
  fell: [...at(fist, "translate(4 34) scale(.84 -.8)"), L("M0 36h15l5 5 4-7 4 7 5-5h15v5H36l-7 6-5-4-5 4-7-6H0z")],
  blast: [L("M24 0l6 13L43 6l-5 13 10 5-10 5 5 13-13-6-6 12-6-12-13 6 5-13L0 24l10-5L5 6l13 7z"), M("M24 0l6 13L43 6l-5 13 10 5-10 5 5 13-13-6-6 12z"), X("M24 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3z")],
  recover: [L("M5 5q19 7 38 0v18c0 13-9 19-19 24C14 42 5 36 5 23z"), M("M24 8.500q9 0 19-3.500v18c0 13-9 19-19 24z"), X("M24 12l11 12h-6v11H19V24h-6z")],
};

const leaves = "M24 30c-9 1-16-3-19-12 9-2 16 2 19 12zM24 30c9 1 16-3 19-12-9-2-16 2-19 12z";
/** By the name on the card, so each side has its own. A name that is not here takes the one of its action. */
const NAMED: Record<string, Op[]> = {
  March: [...at(boot, "translate(-6 0) scale(.8)"), H(boot[0][1], "translate(13 9) scale(.8)", 5), M(boot[1][1], "translate(13 9) scale(.8)"), XK("M9 12h20M9 38.500h36", 2.600, "translate(13 9) scale(.8)")],
  Strike: at([L("M24 0l7 13-7 9-7-9z"), M("M24 0l7 13-7 9z"), L("M16 22h16v4H16z"), L("M22 26h4v22h-4z")], R45),
  "Range Ahead": [...at(print, "translate(9 26) rotate(38) scale(1)"), ...at(print, "translate(27 35) rotate(38) scale(1)"), L("M47 1v21L26 1z")],
  Ambush: [M(leaves, "translate(0 17)"), ...at([H("M24 46l-5-8V18h10v20z", undefined, 5), M("M24 46l5-8V18h-5z"), H("M13 14h22v5H13z"), L("M21 3h6v11h-6z"), L(o(24, 3.500, 3.500))], "")].map(([k, d, w, t]): Op => [k, d, w, t || undefined]),
  "Kindle Hope": [...at(flame, "translate(7.500 -1) scale(.7)"), L("M15 32h18l-3 6H18z"), M("M20 40h8l-1.500 8h-5z")],
  Harry: [L("M1 17l11-5c3-7 11-10 17-6 5 3 6 8 7 12l11 20-10-3 2 8-9-7c-11 3-20-2-21-12l-1-6z"), M("M20 20c6-3 12-3 16-2l11 20-10-3 2 8-9-7c-6-3-9-9-10-16z"), X(o(18.500, 12, 2.200)), K("M19 35l-3 10M25 37l-1 9", 2.800)],
  Shift: [...at(boot, "translate(-6 0) scale(.86)"), H("M30 8h6V2l11 10-11 10v-6h-6z")],
  Volley: [...at(arrow, "rotate(-26 24 60)"), ...at(arrow, "rotate(26 24 60)"), ...arrow],
  "Arrow Storm": ["translate(-9 -7)", "translate(8 -9)", "translate(6 9)"].flatMap((t) => at(arrow, `${t} rotate(218 24 24) translate(6 6) scale(.74)`)),
  Wander: [K("M27 47L22 19C19 7 34 1 38 10c3 7-6 11-9 6", 4.600), L("M9 6l2.500 7L18 15l-6.500 2L9 24l-2.500-7L0 15l6.500-2z")],
  Lightning: [L("M29 0L8 27h12l-5 21 25-30H27z"), M("M29 0l-9 19 7-1h13L15 48l5-21 5-6z")],
  Reposition: [K(o(24, 24, 18.500), 5.500), K("M24 6v36M6 24h36M11.500 11.500l25 25M36.500 11.500l-25 25", 3), H(o(24, 24, 5.500), undefined, 3)],
  "Hurl Stones": [...at(rock, "translate(-2 19) scale(.6)"), ...at(rock, "translate(20 21) scale(.55)"), ...at(rock, "translate(12 -1) scale(.52)")],
  Stride: root,
  "Hurl Rocks": [...at(rock, "translate(10 -2) scale(.82)"), K("M3 45L12 34M15 46l6-7M2 32l6-7", 3.600)],
  "Ent Strike": [...at(fist, "translate(2 0)"), M("M30 4c1-4 6-5 11-3-1 5-6 7-11 3z", "translate(3 3)")],
  Break: [L("M22 6L10 11 3 25l5 14 12 5 3-12-6-8 7-7z"), M("M27 6l12 7 6 14-8 13-13 4 3-11-6-9 7-8z")],
  Entmoot: [...at(tree, "translate(-4 13) scale(.55)"), ...at(tree, "translate(25 13) scale(.55)"), H(tree[0][1], "translate(7.500 0) scale(.7)", 6), M(tree[1][1], "translate(7.500 0) scale(.7)"), H(tree[2][1], "translate(7.500 0) scale(.7)", 6), K("M3 45h42", 3)],
  Rouse: [...at(root, "translate(0 15) scale(.68)"), L("M36 3L47 16h-7v29h-8V16h-7z")],
  "Call the Banners": [...at(flag(), "translate(-3 13) scale(.6 .74)"), ...at(flag(), "translate(23 13) scale(.6 .74)"), H("M20 0h4v47h-4z", undefined, 3), H("M24 2h20l-5 7 5 7H24z", undefined, 3), M("M24 2h7v14h-7z")],
  "Sound the Horns": KIND.rally,
  Lead: pointing,
  Summon: [L("M9 4h28c4 0 6 3 6 6v3h-8v25c0 4-3 7-7 7H11c4-1 5-4 5-7V13c0-5-2-8-7-9z"), M("M35 13h8v-3c0-3-2-6-6-6-2 0-2 2-2 4zM5 37h11c0 5-1 8-5 8s-6-3-6-8z"), XK("M21 14h9M21 21h9M21 28h6", 2.600)],
  Inspire: [...at(blade, "translate(5.500 12) scale(.76)"), K("M24 1v6M8 6l5 6M40 6l-5 6M2 20h8M46 20h-8", 3.600)],
  Hack: at([L("M20 2h5v46h-5z"), L("M27 7c8 0 12-3 16-6 5 9 5 19 0 28-4-3-8-6-16-6z"), M("M37 5l6-4c5 9 5 19 0 28l-6-4c3-7 3-13 0-20z"), L("M18 9L7 15l11 6z")], "translate(-3 0) rotate(18 24 24)"),
  Prowl: [...at(paw, "translate(12 35) rotate(24) scale(1.080)"), ...at(paw, "translate(33 15) rotate(24) scale(1.080)")],
  Bite: [L("M3 4h42v8l-5 15-6-10-5 7-5-7-5 7-5-7-6 10-5-15z"), M("M7 45V35l5-8 6 9 6-7 6 7 6-9 5 8v10z")],
  "Shake Off": KIND.fix,
  "Spread Fear": [...at(skull, "translate(6.500 7) scale(.73)"), K("M24 0v5M6 5l4 5M42 5l-4 5M0 22h5M48 22h-5M4 41l5-4M44 41l-5-4", 3.200)],
  Crossbows: [K("M5 20C10 9 17 8 24 8s14 1 19 12", 5), K("M5 20l19 9 19-9", 2), H("M21 0h6v47h-6z", undefined, 3), M("M24 0h3v47h-3z")],
  "Hail of Bolts": [[-13, -7], [0, -1], [13, -7], [-13, 20], [13, 20], [0, 25]].flatMap(([x, y]) => at(bolt, `translate(${x} ${y}) rotate(180 24 14) translate(0 -4) scale(1 .8)`)),
  Glide: [L("M27 2c8 0 12 7 12 15 0 11 4 17 7 28-6-4-8 1-12-2-4-2-5 3-9 1-4 2-6-2-10 0-3 1-6-1-11 1 7-9 12-17 13-27C17 9 20 2 27 2z"), M("M27 2c8 0 12 7 12 15 0 11 4 17 7 28-6-4-8 1-12-2-2-1-3 0-4 1 2-14 5-27-3-42z"), X("M27 9c4 0 6 4 6 9s-3 8-6 8-6-3-6-8 2-9 6-9z"), K("M1 14h9M0 24h7", 3)],
  Shriek: [L("M24 5c8 0 11 8 11 19s-3 19-11 19-11-8-11-19S16 5 24 5z"), X("M24 9c5 0 7 6 7 15s-2 15-7 15-7-6-7-15 2-15 7-15z"), L("M19 10h10l-3 10-2-6-2 6zM20 39h8l-2-8-2 5-2-5z"), K("M7 13c-3 7-3 15 0 22M41 13c3 7 3 15 0 22", 3.800)],
  "Hurl Fire": [L("M46 2C31 5 20 9 11 18c-9 9-9 18-4 24s16 5 23-3c7-7 9-13 8-20l-6 6c0-9 6-15 14-23z"), M("M46 2c-8 8-14 14-14 23l6-6c1 7-1 13-8 20-7 8-18 9-23 3 9 2 16-3 18-9 2-9 9-20 21-31z"), X(o(16, 32, 5.500))],
  Lumber: troll,
  Club: at(club, "rotate(38 24 24)"),
  Splinter: [L("M13 47V22l5 5 3-9 4 7 5-9 5 11v20z"), M("M25 25l5-9 5 11v20H25z"), L("M10 1h26v9l-5 9-5-7-4 6-4-8-8 6z", "rotate(14 24 10)"), XK("M19 33v10M30 32v8", 2)],
  Unchain: [...at(chain, "translate(-1 0)"), K("M20 5l2 7M10 6l5 6M28 43l-2-7M38 42l-5-6", 3)],
  Goad: at([L("M22 18h4v30h-4z"), L("M24 0l5 10-2 10h-6l-2-10z"), M("M24 0l5 10-2 10h-3z"), K("M27 20c8 2 13-2 12-11", 4.500)], "translate(-2 0) rotate(24 24 24)"),
  "Summon the Hordes": [...[5, 14.500, 33.500, 43].flatMap((x, i) => [L(`M${x} ${i % 3 ? 5 : 11}l5 9-5 6-5-6z`), K(`M${x} ${i % 3 ? 18 : 24}V46`, 2.800)]), H("M24 0l6 10-6 7-6-7z", undefined, 2), K("M24 15v31", 2.800), H("M0 47v-8q12-7 24-3 12-4 24 3v8z", undefined, 3)],
  "War Drums": [L("M5 19c0 5 8 8 19 8s19-3 19-8v18c0 5-8 9-19 9S5 42 5 37z"), M("M5 18c0-5 8-8 19-8s19 3 19 8-8 7-19 7S5 23 5 18z"), XK("M7 26l7 17 6-15 6 17 6-17 5 14 5-16", 2), H("M10 1l19 14-2 3L7 5z", undefined, 2.500), H("M41 3L27 17l2 3L44 6z", undefined, 2.500)],
  Drive: [L("M2 6h11l12 18-12 18H2l12-18z"), L("M22 6h11l13 18-13 18H22l12-18z"), M("M14 24h11L13 42H2zM34 24h12L33 42H22z")],
  Whip: [K("M8 45L20 27", 6), K("M20 27C28 14 44 18 41 28 39 36 25 34 28 24 31 13 45 8 34 2", 3)],
};

/** Draws the layers in order. A cut takes away what lies under it, so that it shows any ground. */
function Layers({ ops }: { ops: Op[] }) {
  const id = React.useId().replace(/:/g, "");
  let node: React.ReactNode = null;
  ops.forEach(([kind, d, width, transform], i) => {
    const line = kind === "xk";
    if (kind === "x" || kind === "xk" || kind === "h") {
      node = (
        <>
          <mask id={`${id}-${i}`} maskUnits="userSpaceOnUse" x="-6" y="-6" width="60" height="60">
            <path d="M-6-6h60v60H-6z" fill="#fff" stroke="none" />
            <path d={d} transform={transform} fill={line ? "none" : "#000"} stroke={width ? "#000" : "none"} strokeWidth={width || undefined} strokeLinejoin="round" strokeLinecap={line ? "butt" : "round"} />
          </mask>
          <g mask={`url(#${id}-${i})`}>{node}</g>
        </>
      );
      if (kind !== "h") return;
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

/** The icon of an action; with `name`, as that card calls it. */
export function ActIcon({ act, name, size = 20 }: { act: ActIconKind; name?: string; size?: number }) {
  return (
    <svg viewBox="-1 -1 50 50" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <Layers ops={(name && NAMED[name]) || KIND[act]} />
    </svg>
  );
}
/** The name to draw an action by: an Ent strikes with its fist, a man with a spear. */
export const drawnAs = (type: CardType, name: string) => (isGiant(type) && name === "Strike" ? "Ent Strike" : name);
