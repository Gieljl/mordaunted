// The battle music of the Roman world, in place of Middle-earth's: the same player and drums (music.ts), another piece.
//
// It opens with the Song of Seikilos, cut in a gravestone at Tralles, in the Roman province of Asia, in the first or
// second century: the oldest song that has come down to us whole, with its notes. "While you live, shine." Two reed
// pipes play it over a lyre. What follows is written for this game, in the same scale (E to E with F sharp and C sharp,
// now and then with a C or an F that makes it darker): a march for horns, a quiet place, the song once more, and the
// battle. Chords have no thirds, as nobody played those then: a root with the fifths beside it.

import type { Piece } from "../music";

/** An eighth note; six of them make a bar, two steps of a legion on the march. */
const BEAT = 0.32;

// E4 = 64, F4 = 65, F#4 = 66, G4 = 67, A4 = 69, B4 = 71, C5 = 72, C#5 = 73, D5 = 74, E5 = 76, F#5 = 78, G5 = 79.
const SONG: Piece["phrases"] = [
  // "Hoson zes, phainou. Meden holos sy lypou."
  {
    voice: "reed",
    chords: ["A", "A", "A", "G"],
    tune: [
      [[69, 0, 1], [76, 1, 2], [76, 3, 3]],
      [[73, 0, 1], [74, 1, 1], [76, 2, 1], [74, 3, 3]],
      [[73, 0, 2], [74, 2, 1], [76, 3, 1], [74, 4, 1], [73, 5, 1]],
      [[71, 0, 1], [69, 1, 2], [71, 3, 1], [67, 4, 2]],
    ],
  },
  // "Pros oligon esti to zen. To telos ho chronos apaitei."
  {
    voice: "reed",
    chords: ["A", "G", "A", "E"],
    tune: [
      [[69, 0, 1], [73, 1, 1], [76, 2, 1], [74, 3, 1], [73, 4, 1], [74, 5, 1]],
      [[73, 0, 1], [69, 1, 2], [71, 3, 1], [67, 4, 2]],
      [[69, 0, 1], [73, 1, 1], [71, 2, 1], [74, 3, 1], [76, 4, 1], [73, 5, 1]],
      [[69, 0, 1], [69, 1, 2], [69, 3, 1], [66, 4, 1], [64, 5, 1.6]],
    ],
  },
];

const PHRASES: Piece["phrases"] = [
  ...SONG,
  // The march: a call on one note and up, and the way back down.
  {
    voice: "horn",
    chords: ["E", "D", "G", "E"],
    tune: [
      [[71, 0, 1], [71, 1, 1], [71, 2, 1], [76, 3, 3]],
      [[74, 0, 2], [71, 2, 1], [69, 3, 3]],
      [[67, 0, 2], [69, 2, 1], [71, 3, 2], [69, 5, 1]],
      [[64, 0, 6]],
    ],
  },
  {
    voice: "horn",
    chords: ["E", "D", "A", "B"],
    tune: [
      [[71, 0, 1], [71, 1, 1], [71, 2, 1], [76, 3, 3]],
      [[78, 0, 2], [76, 2, 1], [74, 3, 3]],
      [[76, 0, 2], [74, 2, 1], [71, 3, 2], [69, 5, 1]],
      [[71, 0, 6]],
    ],
  },
  {
    voice: "horn",
    chords: ["C", "A", "G", "B"],
    tune: [
      [[72, 0, 2], [72, 2, 1], [71, 3, 3]],
      [[69, 0, 2], [71, 2, 1], [72, 3, 3]],
      [[74, 0, 2], [72, 2, 1], [71, 3, 2], [67, 5, 1]],
      [[69, 0, 3], [71, 3, 3]],
    ],
  },
  {
    voice: "horn",
    chords: ["E", "C", "D", "E"],
    tune: [
      [[76, 0, 3], [71, 3, 1], [74, 4, 1], [76, 5, 1]],
      [[79, 0, 2], [78, 2, 1], [76, 3, 3]],
      [[74, 0, 2], [76, 2, 1], [71, 3, 2], [69, 5, 1]],
      [[67, 0, 2], [66, 2, 1], [64, 3, 3]],
    ],
  },
  // The quiet place: one pipe alone, with the F that hangs over the E.
  {
    voice: "reed",
    chords: ["E", "E", "F", "E"],
    tune: [[], [[64, 0, 2], [65, 2, 1], [64, 3, 3]], [[67, 0, 1], [65, 1, 1], [64, 2, 1], [60, 3, 3]], [[64, 0, 6]]],
  },
  {
    voice: "reed",
    chords: ["E", "F", "E", "E"],
    tune: [[[71, 0, 5]], [[69, 0, 1], [67, 1, 1], [69, 2, 1], [65, 3, 3]], [[64, 0, 6]], []],
  },
  ...SONG,
  // The battle: the horns climb, step by step, answer each other from high up, and come down.
  {
    voice: "horn",
    chords: ["E", "C", "D", "E"],
    tune: [
      [[64, 0, 2], [64, 2, 1], [71, 3, 3]],
      [[64, 0, 2], [64, 2, 1], [72, 3, 3]],
      [[66, 0, 2], [66, 2, 1], [74, 3, 2], [72, 5, 1]],
      [[71, 0, 6]],
    ],
  },
  {
    voice: "horn",
    chords: ["G", "C", "D", "E"],
    tune: [
      [[67, 0, 2], [67, 2, 1], [74, 3, 3]],
      [[67, 0, 2], [67, 2, 1], [76, 3, 3]],
      [[78, 0, 2], [76, 2, 1], [74, 3, 2], [73, 5, 1]],
      [[76, 0, 6]],
    ],
  },
  {
    voice: "horn",
    chords: ["E", "G", "A", "B"],
    tune: [
      [[79, 0, 2], [78, 2, 1], [76, 3, 3]],
      [[74, 0, 2], [76, 2, 1], [71, 3, 3]],
      [[72, 0, 2], [74, 2, 1], [69, 3, 2], [71, 5, 1]],
      [[66, 0, 6]],
    ],
  },
  {
    voice: "horn",
    chords: ["E", "D", "C", "B"],
    tune: [
      [[76, 0, 1], [76, 1, 1], [76, 2, 1], [71, 3, 3]],
      [[74, 0, 1], [74, 1, 1], [74, 2, 1], [69, 3, 3]],
      [[72, 0, 1], [72, 1, 1], [72, 2, 1], [67, 3, 2], [69, 5, 1]],
      [[71, 0, 6]],
    ],
  },
  // The close: drums and strings alone, before the song begins again.
  { chords: ["E", "E", "A", "E"], tune: [[[64, 0, 6]], [], [], []] },
];

export const ROMAN_MUSIC: Piece = {
  beat: BEAT,
  beats: 6,
  // The root first, then the fifth of it below and above (E3 = 52).
  chords: { A: [45, 52, 57], B: [47, 42, 54], C: [48, 43, 55], D: [50, 45, 57], E: [52, 47, 59], F: [41, 48, 53], G: [43, 50, 55] },
  phrases: PHRASES,
  harpLevel: { low: 0.55, march: 0.7, battle: 0.9, lull: 0.3 },
  // A lyre: a few strings under the song, all of them on the march, rising into the next phrase at its end.
  harp: ([root], tex, last) => {
    const [low, fifth, high] = [root + 12, root + 19, root + 24];
    if (tex === "low" || tex === "lull") return [[0, low, 1, 1.5], [2, fifth, 0.6, 1.1], [3, high, 0.8, 1.3], ...(last ? [[5, fifth, 0.6, 1] as [number, number, number, number]] : [])];
    return [low, fifth, high, fifth, high, last ? high + 7 : fifth].map((midi, i) => [i, midi, [1, 0.5, 0.6, 0.85, 0.5, 0.55][i], i % 3 ? 0.7 : 1.1]);
  },
  // Two steps to a bar, with the small metal of the harness between them.
  drums: (tex, last) => {
    if (tex === "lull") return [["drum", 0, 0.3, 0.8]];
    if (tex === "low") return [["drum", 0, 0.4, 0.9], ["jingle", 3, 0.02], ...(last ? [["drum", 5, 0.24, 1.1] as ["drum", number, number, number]] : [])];
    const steps: ReturnType<Piece["drums"]> = [["drum", 0, 0.6, 1], ["drum", 3, 0.42, 1.12], ["drum", 5, 0.22, 1.35], ["jingle", 2, 0.035], ["jingle", 5, 0.03]];
    if (tex === "battle") steps.push(["drum", 2, 0.26, 1.35], ["drum", 4, 0.24, 1.35], ["jingle", 0, 0.045], ["jingle", 3, 0.045], ["brush", 1, 0.09], ["brush", 4, 0.1]);
    if (last) for (let i = 0; i < 4; i++) steps.push(["brush", 4 + i / 2, 0.05 + i * 0.03]);
    return steps;
  },
};
