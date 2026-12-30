// The battle music of each world: every bar can be played as it is written. (What it sounds like is for the ear.)
import { describe, expect, it } from "vitest";
import { THEME, type Piece } from "./music";
import { ROMAN_MUSIC } from "./worlds/romanMusic";
import { WW2_MUSIC } from "./worlds/ww2Music";

describe.each<[string, Piece]>([
  ["Middle-earth", THEME],
  ["Roman", ROMAN_MUSIC],
  ["1944", WW2_MUSIC],
])("the music of %s", (_, piece) => {
  const bars = piece.phrases.flatMap((phrase, p) => phrase.tune.map((notes, i) => ({ at: `phrase ${p + 1}, bar ${i + 1}`, notes, chord: phrase.chords[i] })));

  it("has a chord for every bar and four bars to a phrase", () => {
    for (const phrase of piece.phrases) expect([phrase.chords.length, phrase.tune.length]).toEqual([4, 4]);
    expect(bars.filter((b) => !piece.chords[b.chord])).toEqual([]);
  });

  it("sings one note at a time, each beginning in its own bar", () => {
    for (const { at, notes } of bars) {
      notes.forEach(([midi, start, len], i) => {
        expect(midi, at).toBeGreaterThanOrEqual(55);
        expect(midi, at).toBeLessThanOrEqual(84);
        expect(len, at).toBeGreaterThan(0);
        expect(start, at).toBeLessThan(piece.beats);
        if (notes[i + 1]) expect(start + len, at).toBeLessThanOrEqual(notes[i + 1][1] + 1e-9);
      });
    }
  });

  it("plucks and strikes within the bar, in every texture", () => {
    for (const tex of ["low", "march", "battle", "lull"] as const)
      for (const last of [false, true]) {
        const beats = [...piece.harp(piece.chords[piece.phrases[0].chords[0]], tex, last).map((n) => n[0]), ...piece.drums(tex, last).map((d) => d[1])];
        expect(beats.filter((b) => b < 0 || b >= piece.beats)).toEqual([]);
      }
  });
});
