// The battle music of 1944, in place of Middle-earth's: the same player and drums (music.ts), another piece, written for
// this game. A slow march in D minor for brass, over a snare that never quite stops: a walk along a road at night (one
// voice alone, low), the column on the move, a farm where it is quiet, and the attack. It is no march of any army.

import type { Piece } from "../music";

const BEAT = 60 / 88;

// D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, Bb4 = 70, C5 = 72, C#5 = 73, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81.
const PHRASES: Piece["phrases"] = [
  // The road: a horn alone, that keeps coming back to the same note.
  {
    voice: "horn",
    chords: ["Dm", "Dm", "Bb", "A"],
    tune: [
      [[62, 0, 1.5], [65, 1.5, 0.5], [64, 2, 2]],
      [[62, 0, 1], [69, 1, 3]],
      [[70, 0, 1.5], [69, 1.5, 0.5], [65, 2, 2]],
      [[64, 0, 3.5]],
    ],
  },
  {
    voice: "horn",
    chords: ["Dm", "Gm", "A", "Dm"],
    tune: [
      [[62, 0, 1.5], [65, 1.5, 0.5], [69, 2, 2]],
      [[70, 0, 1], [67, 1, 1], [65, 2, 2]],
      [[64, 0, 1.5], [61, 1.5, 0.5], [64, 2, 2]],
      [[62, 0, 4]],
    ],
  },
  // The column: short notes on one height, and a step up at the end of each line.
  {
    voice: "horn",
    chords: ["Dm", "C", "Bb", "F"],
    tune: [
      [[69, 0, 0.75], [69, 0.75, 0.25], [69, 1, 1], [74, 2, 1], [72, 3, 1]],
      [[67, 0, 0.75], [67, 0.75, 0.25], [67, 1, 1], [72, 2, 2]],
      [[70, 0, 0.75], [70, 0.75, 0.25], [70, 1, 1], [74, 2, 1], [70, 3, 1]],
      [[69, 0, 3]],
    ],
  },
  {
    voice: "horn",
    chords: ["Gm", "Dm", "Em", "A"],
    tune: [
      [[70, 0, 0.75], [69, 0.75, 0.25], [67, 1, 1], [70, 2, 2]],
      [[69, 0, 0.75], [67, 0.75, 0.25], [65, 1, 1], [69, 2, 2]],
      [[67, 0, 1], [70, 1, 1], [67, 2, 1], [64, 3, 1]],
      [[69, 0, 2], [73, 2, 1.5]],
    ],
  },
  // The farm: a pipe over the strings, in F for a while.
  {
    voice: "flute",
    chords: ["F", "C", "Gm", "Bb"],
    tune: [
      [[77, 0, 2], [72, 2, 1], [69, 3, 1]],
      [[76, 0, 3], [72, 3, 1]],
      [[74, 0, 1.5], [70, 1.5, 0.5], [67, 2, 2]],
      [[70, 0, 1], [74, 1, 3]],
    ],
  },
  {
    voice: "flute",
    chords: ["F", "Dm", "Gm", "A"],
    tune: [
      [[72, 0, 1], [77, 1, 2], [76, 3, 1]],
      [[74, 0, 2.5], [69, 2.5, 1.5]],
      [[70, 0, 1], [69, 1, 1], [67, 2, 2]],
      [[69, 0, 4]],
    ],
  },
  // The road again, higher.
  {
    voice: "horn",
    chords: ["Dm", "Dm", "Bb", "A"],
    tune: [
      [[74, 0, 1.5], [77, 1.5, 0.5], [76, 2, 2]],
      [[74, 0, 1], [69, 1, 3]],
      [[70, 0, 1.5], [74, 1.5, 0.5], [77, 2, 2]],
      [[76, 0, 2], [73, 2, 1.5]],
    ],
  },
  // The attack: the brass climbs by half steps, and falls back on the note it started from.
  {
    voice: "horn",
    chords: ["Dm", "Eb", "Em", "A"],
    tune: [
      [[62, 0, 0.5], [62, 0.5, 0.5], [69, 1, 1], [62, 2, 0.5], [62, 2.5, 0.5], [70, 3, 1]],
      [[63, 0, 0.5], [63, 0.5, 0.5], [70, 1, 1], [63, 2, 0.5], [63, 2.5, 0.5], [72, 3, 1]],
      [[64, 0, 0.5], [64, 0.5, 0.5], [71, 1, 1], [64, 2, 0.5], [64, 2.5, 0.5], [74, 3, 1]],
      [[73, 0, 2], [76, 2, 2]],
    ],
  },
  {
    voice: "horn",
    chords: ["Dm", "Bb", "Gm", "A"],
    tune: [
      [[77, 0, 1.5], [76, 1.5, 0.5], [74, 2, 2]],
      [[74, 0, 1.5], [72, 1.5, 0.5], [70, 2, 2]],
      [[70, 0, 1.5], [69, 1.5, 0.5], [67, 2, 1], [70, 3, 1]],
      [[69, 0, 1], [64, 1, 1], [61, 2, 2]],
    ],
  },
  // The close: the drums go on alone.
  { chords: ["Dm", "Dm", "Gm", "Dm"], tune: [[[62, 0, 4]], [], [], []] },
];

type Stroke = ReturnType<Piece["drums"]>[number];
/** A snare, on brushes: a stroke with the taps before it. */
const flam = (beat: number, gain: number): Stroke[] => [["brush", beat, gain], ["brush", beat + 0.25, gain * 0.45]];

export const WW2_MUSIC: Piece = {
  beat: BEAT,
  beats: 4,
  // The root first (D3 = 50).
  chords: { Dm: [50, 53, 57], Eb: [51, 55, 58], Em: [52, 55, 59], F: [41, 45, 48], Gm: [43, 46, 50], A: [45, 49, 52], Bb: [46, 50, 53], C: [48, 52, 55] },
  phrases: PHRASES,
  // Low plucked strings that walk along: the root on the bar, the fifth half way.
  harpLevel: { low: 0.3, march: 0.6, battle: 0.8, lull: 0.25 },
  harp: ([root, third, fifth], tex, last) => {
    if (tex === "lull") return [[0, root + 12, 0.8, 1.6], [2, fifth + 12, 0.5, 1.4]];
    if (tex === "low") return [[0, root, 1, 1.4], [2, fifth, 0.7, 1.2]];
    return [[0, root, 1, 1], [1, fifth, 0.6, 0.8], [2, root + 12, 0.8, 1], [3, last ? third + 12 : fifth, 0.6, 0.8]];
  },
  // Boots on the first and the third beat, and the snare between them.
  drums: (tex, last) => {
    if (tex === "lull") return [["drum", 0, 0.26, 0.8]];
    const roll: Stroke[] = last ? [0, 1, 2, 3].map((i): Stroke => ["brush", 3 + i / 4, 0.05 + i * 0.03]) : [];
    if (tex === "low") return [["drum", 0, 0.4, 0.85], ["drum", 2, 0.26, 0.9], ...roll];
    const march: Stroke[] = [["drum", 0, 0.6, 0.95], ["drum", 2, 0.44, 1], ...flam(1, 0.11), ...(last ? roll : flam(3, 0.11))];
    if (tex === "march") return march;
    return [...march, ["drum", 1.5, 0.28, 1.25], ["drum", 3.5, 0.3, 1.25], ...flam(0.5, 0.07), ...flam(2.5, 0.08)];
  },
};
