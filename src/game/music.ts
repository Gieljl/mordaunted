// Mordaunted battle music: an endless, soft piece, made as it plays.
//
// Each world has a piece of its own (`Piece`): Middle-earth's is here, the
// Roman one in worlds/romanMusic.ts, that of 1944 in worlds/ww2Music.ts. This one is in C: the melody is the game's
// ambient theme, played in its own order: a calm part in C major, a quiet
// bridge and a darker part in C minor (Ab, Eb, Bb and G7 borrowed from it),
// then round again. Four-bar phrases follow one another.
// Each phrase has a chord progression and a texture: "low" (drone and
// strings), "march" (a rolling harp and low drums), "battle" (all of that plus
// a choir) and "lull" (choir and little else); the melody sings over every
// texture, softest in the quiet ones. Which texture comes next is drawn at
// random, weighted by how fierce the battle is, so the music keeps changing
// without ever stopping. Every note is synthesised with soft tones; nothing
// is downloaded.

import { brass, noise } from "./audio";

const BPM = 108;
const BEAT = 60 / BPM;
/** The whole piece's level: the soft voices together are as loud as the old march was. */
const LEVEL = 0.75;

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Chords around C, as MIDI notes around the third octave (C3 = 48). The root comes first.
const CHORD: Record<string, number[]> = {
  C: [48, 52, 55],
  Cm: [48, 51, 55],
  Eb: [51, 55, 58],
  F: [41, 45, 48],
  Fm: [41, 44, 48],
  G: [43, 47, 50],
  G7: [43, 47, 53],
  Am: [45, 48, 52],
  Ab: [44, 48, 51],
  Bb: [46, 50, 53],
};

// A melody note: [midi, start beat, length in beats].
type Note = [number, number, number];

type Texture = "low" | "march" | "battle" | "lull";

/** What sings the melody: a soft voice, a pair of reed pipes or a horn. */
type Voice = "flute" | "reed" | "horn";

interface Phrase {
  chords: [string, string, string, string];
  /** The melody, one list of notes per bar. */
  tune: [Note[], Note[], Note[], Note[]];
  /** Without one: the soft voice. */
  voice?: Voice;
}

/** A stroke in a bar: what is struck, on which beat, how loud, and how high (1 is a drum's own pitch). */
type Stroke = ["drum" | "brush" | "jingle", number, number, number?];
/** A plucked note in a bar: the beat, the MIDI note, its accent and how long it rings, in seconds. */
type Pluck = [number, number, number, number];

/** A piece of battle music: what is played. BattleMusic plays it. */
export interface Piece {
  /** A beat, in seconds. */
  beat: number;
  /** Beats in a bar. */
  beats: number;
  chords: Record<string, number[]>;
  phrases: Phrase[];
  /** How loud the harp is in each texture; 0: it rests. */
  harpLevel: Record<Texture, number>;
  /** `last`: the last bar of a phrase. */
  harp: (chord: number[], tex: Texture, last: boolean) => Pluck[];
  drums: (tex: Texture, last: boolean) => Stroke[];
}

/** A triplet: a third of two beats. */
const T = 2 / 3;

// Bb3 = 58, C4 = 60, D4 = 62, Eb4 = 63, F4 = 65, G4 = 67, Ab4 = 68, A4 = 69, Bb4 = 70,
// B4 = 71, C5 = 72, D5 = 74, Eb5 = 75, E5 = 76, F5 = 77, G5 = 79, A5 = 81, B5 = 83, C6 = 84.
// The theme, phrase after phrase, in the order of the song.
const PHRASES: Phrase[] = [
  // The calm part, in C major: "(C D) E - G - | E D - - | C - - - | - E - G | A - C - | B - G - | E - - -".
  {
    chords: ["C", "C", "C", "C"],
    tune: [
      [[76, 0, 2], [79, 2, 2]],
      [[76, 0, 1], [74, 1, 3]],
      [[72, 0, 5]],
      [[76, 1, 2], [79, 3, 1]],
    ],
  },
  {
    chords: ["F", "G", "C", "G"],
    tune: [
      [[81, 0, 2], [84, 2, 2]],
      [[83, 0, 2], [79, 2, 2]],
      [[76, 0, 4]],
      [[74, 0, 2], [72, 2, 1], [74, 3, 1]],
    ],
  },
  {
    chords: ["C", "G", "C", "Am"],
    tune: [
      [[76, 0, 2], [79, 2, 2]],
      [[76, 0, 1], [74, 1, 3]],
      [[72, 0, 5]],
      [[76, 1, 2], [79, 3, 1]],
    ],
  },
  {
    chords: ["F", "F", "G", "C"],
    tune: [
      [[81, 0, 7]],
      [[79, 3, 1]],
      [[76, 0, 2], [74, 2, 2]],
      [[72, 0, 4]],
    ],
  },
  // The bridge: the bass steps down, the melody barely moves.
  {
    chords: ["Cm", "Cm", "Bb", "Bb"],
    tune: [[], [[63, 0, 2], [65, 2, 2]], [[62, 0, 4]], []],
  },
  {
    chords: ["Ab", "Ab", "G", "G"],
    tune: [[[68, 0, 6]], [], [[67, 0, 2], [74, 2, 2]], []],
  },
  // The dark part, in C minor: "C | Bb | C | - (F G) | Ab - (G F) | Eb - (F G) | F | Eb D | C".
  {
    chords: ["C", "Eb", "C", "Fm"],
    tune: [
      [[72, 0, 4]],
      [[70, 0, 4]],
      [[72, 0, 4 + 2 * T]],
      [[65, 2 * T, T], [67, 3 * T, T]],
    ],
  },
  {
    chords: ["Ab", "Eb", "G7", "G"],
    tune: [
      [[68, 0, 4 * T], [67, 4 * T, T], [65, 5 * T, T]],
      [[63, 0, 4 * T], [65, 4 * T, T], [67, 5 * T, T]],
      [[65, 0, 4]],
      [[63, 0, 2], [62, 2, 2]],
    ],
  },
  {
    chords: ["C", "Eb", "Cm", "C"],
    tune: [
      [[60, 0, 4]],
      [[58, 0, 4]],
      [[60, 0, 4 + 2 * T]],
      [[65, 2 * T, T], [67, 3 * T, T]],
    ],
  },
  {
    chords: ["Ab", "Bb", "C", "C"],
    tune: [
      [[68, 0, 4 * T], [67, 4 * T, 2 * T]],
      [[70, 0, 4 * T], [68, 4 * T, 2 * T]],
      [[72, 0, 8]],
      [],
    ],
  },
  {
    chords: ["C", "Eb", "Cm", "C"],
    tune: [
      [[72, 0, 4]],
      [[70, 0, 4]],
      [[72, 0, 4]],
      [[67, 1, 3]],
    ],
  },
  {
    chords: ["Ab", "Eb", "G7", "G"],
    tune: [
      [[68, 0, 2], [72, 2, 2]],
      [[75, 0, 4]],
      [[77, 0, 4]],
      [[75, 0, 2], [74, 2, 2]],
    ],
  },
  // The close, leading back to the start: "C - - - | | | - - C D".
  {
    chords: ["C", "C", "C", "C"],
    tune: [[[72, 0, 8]], [], [], [[72, 2, 1], [74, 3, 1]]],
  },
];

/** The music of Middle-earth. */
export const THEME: Piece = {
  beat: BEAT,
  beats: 4,
  chords: CHORD,
  phrases: PHRASES,
  harpLevel: { low: 0, march: 0.55, battle: 1, lull: 0 },
  // A rolling harp: the chord broken in quarters, rising into the next phrase at its end.
  harp: (chord, _, last) => {
    const [root, third, fifth] = chord.map((m) => m + 12);
    const line = last ? [root, third, fifth, root + 12] : [root, fifth, root + 12, third + 12];
    return line.map((midi, i) => [i, midi, i === 0 ? 1 : i === 2 ? 0.75 : 0.6, i === 0 ? 1.4 : 1]);
  },
  // Low, muffled drums: one on the bar, more as the battle grows, a soft roll at the end of the phrase.
  drums: (tex, last) => {
    if (tex === "lull") return [["drum", 0, 0.32, 0.8]];
    if (tex === "low") return [["drum", 0, 0.42, 0.85], ...(last ? [["drum", 3, 0.3, 0.85] as Stroke] : [])];
    return [
      ["drum", 0, 0.6, 1],
      ["drum", 2, 0.4, 1.1],
      ...(tex === "battle"
        ? ([["drum", 1.5, 0.28, 1.3], ["drum", 3, 0.34, 1.2], ["drum", 3.5, 0.26, 1.3], ["brush", 1, 0.12], ["brush", 3, 0.12]] as Stroke[])
        : ([["drum", 3.5, 0.24, 1.3]] as Stroke[])),
      // A soft roll into the next phrase: sixteenths, swelling.
      ...(last ? [0, 1, 2, 3].map((i): Stroke => ["brush", 3 + i / 4, 0.05 + i * 0.03]) : []),
    ];
  },
};

/** A small seeded random generator, so a render can be repeated exactly. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

/** A room for the music: decaying noise, a little darker as it fades. */
function hall(ctx: BaseAudioContext, seconds = 2.2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const random = rng(77);
  const attack = ctx.sampleRate * 0.012;
  const STEP = 256;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let start = 0; start < len; start += STEP) {
      // The fade changes slowly: work it out at both ends of a block and slide between them.
      const end = Math.min(len, start + STEP);
      const from = Math.pow(1 - start / len, 2.4);
      const step = (Math.pow(1 - end / len, 2.4) - from) / STEP;
      for (let i = start; i < end; i++) {
        // Smooth the noise more and more towards the tail: high notes die first.
        const k = 0.55 + (0.4 * i) / len;
        low = low * k + (random() * 2 - 1) * (1 - k);
        d[i] = low * (from + step * (i - start)) * (i < attack ? i / attack : 1);
      }
    }
  }
  return buf;
}

/** The hall's sound, worked out once per audio context. */
const hallSounds = new WeakMap<BaseAudioContext, AudioBuffer>();
function hallSound(ctx: BaseAudioContext): AudioBuffer {
  let buf = hallSounds.get(ctx);
  if (!buf) {
    buf = hall(ctx);
    hallSounds.set(ctx, buf);
  }
  return buf;
}

/** One hall per output, built once: working out its sound and preparing the reverb each take a moment. */
const halls = new WeakMap<AudioNode, ConvolverNode>();

/**
 * Do the next piece of work towards the hall that feeds `out` (its sound, then
 * the reverb): each takes a moment, so spread them over quiet moments. True once it is ready.
 */
export function prepareHall(ctx: BaseAudioContext, out: AudioNode): boolean {
  if (halls.has(out)) return true;
  if (!hallSounds.has(ctx)) hallSound(ctx);
  else musicHall(ctx, out);
  return false;
}

/** The reverb that feeds `out` (built on first use; build it early, at quiet moments, to have it ready). */
export function musicHall(ctx: BaseAudioContext, out: AudioNode): ConvolverNode {
  let reverb = halls.get(out);
  if (!reverb) {
    reverb = ctx.createConvolver();
    reverb.buffer = hallSound(ctx);
    reverb.connect(out);
    halls.set(out, reverb);
  }
  return reverb;
}

export class BattleMusic {
  private readonly ctx: BaseAudioContext;
  /** Fader of the dry sound. */
  private readonly bus: GainNode;
  /** Fader of the send to the hall: fades with `bus`. */
  private readonly send: GainNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly random: () => number;
  private next = 0;
  private bar = 0;
  private readonly piece: Piece;
  /** A bar, in seconds. */
  private readonly barTime: number;
  private phrase: Phrase;
  private texture: Texture = "low";
  private lastPhrase = 0;
  private timer = 0;
  /** 0 calm to 1 fierce: which textures come next. */
  intensity = 0.5;

  constructor(ctx: BaseAudioContext, out: AudioNode, seed = Date.now(), piece = THEME) {
    this.ctx = ctx;
    this.piece = piece;
    this.barTime = piece.beat * piece.beats;
    this.phrase = piece.phrases[0];
    this.random = rng(seed);
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
    this.dry = ctx.createGain();
    this.dry.gain.value = LEVEL;
    this.dry.connect(this.bus);
    // The hall is shared by every piece played into `out`; each piece has its own send.
    this.send = ctx.createGain();
    this.send.gain.value = 0;
    this.send.connect(musicHall(ctx, out));
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.7 * LEVEL;
    this.wet.connect(this.send);
  }

  /** Move both faders (dry and hall) to `level` over `seconds`. */
  private fade(level: number, at: number, seconds: number, from?: number) {
    for (const g of [this.bus.gain, this.send.gain]) {
      g.cancelScheduledValues(at);
      g.setValueAtTime(from ?? Math.max(0.0001, g.value), at);
      g.linearRampToValueAtTime(level, at + seconds);
    }
  }

  /** Start (or keep) playing, fading in from silence. */
  start(at = this.ctx.currentTime, fade = 2.5) {
    this.fade(1, at, fade);
    if (this.next < at) this.next = at + 0.1;
  }

  /** Play live: keep the next bars scheduled until stopped. */
  play(fade?: number) {
    this.start(undefined, fade);
    if (this.timer) return;
    this.scheduleUntil(this.ctx.currentTime + 1.5);
    this.timer = window.setInterval(() => this.scheduleUntil(this.ctx.currentTime + 1.5), 250);
  }

  /** Fade out and let go of everything. */
  stop(fade = 1.6) {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.fade(0.0001, this.ctx.currentTime, fade);
    window.setTimeout(() => {
      this.bus.disconnect();
      this.send.disconnect();
    }, (fade + 3.5) * 1000);
  }

  /** Schedule whole bars until the music is written up to `time`. */
  scheduleUntil(time: number) {
    while (this.next < time) {
      this.writeBar(this.next);
      this.next += this.barTime;
      this.bar += 1;
    }
  }

  private chooseNext() {
    const fierce = this.intensity;
    const pick = (weights: Partial<Record<Texture, number>>): Texture => {
      const total = Object.values(weights).reduce((a, b) => a + (b ?? 0), 0);
      let r = this.random() * total;
      for (const [k, w] of Object.entries(weights) as [Texture, number][]) {
        r -= w;
        if (r <= 0) return k;
      }
      return "march";
    };
    const from = this.texture;
    this.texture =
      from === "low"
        ? pick({ march: 3, low: 0.6 })
        : from === "march"
          ? pick({ march: 1.4, battle: 1 + 2 * fierce, lull: 0.4 })
          : from === "battle"
            ? pick({ battle: 0.6 + 1.6 * fierce, lull: 1, march: 1 })
            : pick({ march: 1.5, low: 0.8, battle: 0.6 });
    // The theme goes on in its own order, so the melody stays whole.
    const i = (this.lastPhrase + 1) % this.piece.phrases.length;
    this.lastPhrase = i;
    this.phrase = this.piece.phrases[i];
  }

  private writeBar(t: number) {
    const inPhrase = this.bar % 4;
    if (inPhrase === 0 && this.bar > 0) this.chooseNext();
    const chord = this.piece.chords[this.phrase.chords[inPhrase]];
    const tex = this.texture;
    const last = inPhrase === 3;
    this.drone(t, chord[0] - 12, tex === "lull" ? 0.06 : tex === "battle" ? 0.1 : 0.065);
    if (tex !== "lull") this.pad(t, chord, { low: 0.05, march: 0.04, battle: 0.055 }[tex]);
    if (tex === "battle" || tex === "lull") this.choir(t, chord, tex === "lull" ? 0.044 : 0.035);
    if (this.piece.harpLevel[tex]) this.harp(t, chord, tex, last);
    this.drums(t, tex, last);
    // The melody sings over every texture: fullest in battle, softest in a lull.
    const lead = { low: [0.08, 0.75], march: [0.08, 0.85], battle: [0.2, 1], lull: [0.06, 0.6] }[tex];
    this.lead(t, this.phrase.tune[inPhrase], lead[0], lead[1], this.phrase.voice);
  }

  // ---------------------------------------------------------------- voices

  /** A soft low drone on the chord's root, an octave down: round waves, kept dark. */
  private drone(t: number, midi: number, gain: number) {
    const { ctx } = this;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 320;
    f.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.9);
    g.gain.setValueAtTime(gain, t + this.barTime - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t + this.barTime + 0.8);
    for (const [type, detune, level] of [["triangle", -4, 1], ["triangle", 5, 1], ["sine", 0, 0.9]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz(midi);
      osc.detune.value = detune;
      const lv = ctx.createGain();
      lv.gain.value = level;
      osc.connect(lv).connect(f);
      osc.start(t);
      osc.stop(t + this.barTime + 0.9);
    }
    f.connect(g);
    g.connect(this.dry);
  }

  /** Sustained, muted strings on the chord, swelling slowly and spread left and right. */
  private pad(t: number, chord: number[], gain: number) {
    const { ctx } = this;
    chord.forEach((midi, i) => {
      const note = midi + 12;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 0.4;
      f.frequency.setValueAtTime(600, t);
      f.frequency.linearRampToValueAtTime(1100, t + this.barTime * 0.6);
      f.frequency.linearRampToValueAtTime(700, t + this.barTime);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 1.1);
      g.gain.setValueAtTime(gain, t + this.barTime - 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + this.barTime + 1);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (i - 1) * 0.55;
      for (const [type, detune] of [["sawtooth", -6], ["triangle", 5]] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = hz(note);
        osc.detune.value = detune + (i - 1) * 2;
        osc.connect(f);
        osc.start(t);
        osc.stop(t + this.barTime + 1.1);
      }
      f.connect(g).connect(pan);
      pan.connect(this.dry);
      pan.connect(this.wet);
    });
  }

  /** A wordless choir, far away: soft saws shaped into an "ooh" by vowel filters. */
  private choir(t: number, chord: number[], gain: number) {
    const { ctx } = this;
    chord.forEach((midi, i) => {
      const note = midi + 12 + (i === 0 ? 12 : 0);
      const src = ctx.createOscillator();
      src.type = "sawtooth";
      src.frequency.value = hz(note);
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.4 + i * 0.4;
      const depth = ctx.createGain();
      depth.gain.value = hz(note) * 0.004;
      vib.connect(depth).connect(src.frequency);
      const sum = ctx.createGain();
      for (const [freq, q, level] of [[400, 6, 1], [800, 8, 0.45], [2300, 10, 0.08]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = freq;
        bp.Q.value = q;
        const lv = ctx.createGain();
        lv.gain.value = level;
        src.connect(bp).connect(lv).connect(sum);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain * 3, t + 1.4);
      g.gain.setValueAtTime(gain * 3, t + this.barTime - 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + this.barTime + 1.2);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (1 - i) * 0.4;
      sum.connect(g).connect(pan);
      pan.connect(this.dry);
      pan.connect(this.wet);
      src.start(t);
      vib.start(t);
      src.stop(t + this.barTime + 1.3);
      vib.stop(t + this.barTime + 1.3);
    });
  }

  /** The harp of the piece: its chord, broken. */
  private harp(t: number, chord: number[], tex: Texture, last: boolean) {
    const level = this.piece.harpLevel[tex];
    for (const [beat, midi, accent, len] of this.piece.harp(chord, tex, last)) this.pluck(t + beat * this.piece.beat, midi, 0.13 * level * accent, len);
  }

  /** A soft plucked string: a rounded wave that dies away, darker as it fades. */
  private pluck(t: number, midi: number, gain: number, len: number) {
    const { ctx } = this;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 0.6;
    f.frequency.setValueAtTime(Math.min(3200, hz(midi) * 6), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(300, hz(midi) * 1.5), t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [type, shift, lv] of [["triangle", 0, 1], ["sine", 12, 0.3]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz(midi + shift);
      const l = ctx.createGain();
      l.gain.value = lv;
      osc.connect(l).connect(f);
      osc.start(t);
      osc.stop(t + len + 0.05);
    }
    f.connect(g);
    g.connect(this.dry);
    g.connect(this.wet);
  }

  /** The drums of the piece, stroke by stroke. */
  private drums(t: number, tex: Texture, last: boolean) {
    for (const [what, beat, gain, pitch = 1] of this.piece.drums(tex, last)) {
      const at = t + beat * this.piece.beat;
      if (what === "drum") this.taiko(at, gain, pitch);
      else if (what === "brush") this.brush(at, gain);
      else this.hiss(at, "highpass", 5200, gain, 0.09);
    }
  }

  /** A deep, padded drum: a falling round body with a gentle overtone, no hard slap. */
  private taiko(t: number, gain: number, pitch: number) {
    const { ctx } = this;
    for (const [from, to, level, decay] of [[105, 55, 0.85, 0.6], [210, 115, 0.5, 0.22]]) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(from * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(to * pitch, t + decay * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * level, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g);
      g.connect(this.dry);
      g.connect(this.wet);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
    this.hiss(t, "lowpass", 700, gain * 0.3, 0.09);
  }

  /** A brush on a drum skin: a short breath of soft noise. */
  private brush(t: number, gain: number) {
    this.hiss(t, "bandpass", 1400, gain, 0.16);
  }

  private hiss(t: number, type: BiquadFilterType, freq: number, gain: number, decay: number) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f).connect(g);
    g.connect(this.dry);
    g.connect(this.wet);
    src.start(t, this.random() * 0.8);
    src.stop(t + decay + 0.05);
  }

  /** The melody of one bar. */
  private lead(t: number, notes: Note[], gain: number, bright: number, voice: Voice = "flute") {
    const sum = this.ctx.createGain();
    sum.connect(this.dry);
    sum.connect(this.wet);
    for (const [midi, start, len] of notes) {
      const [at, dur] = [t + start * this.piece.beat, len * this.piece.beat * 0.95];
      if (voice === "horn") {
        // Far off, and an octave lower along with it: a curved horn as tall as the man who blows it.
        brass(this.ctx, sum, at, hz(midi), dur, gain * 1.15, bright * 0.65);
        brass(this.ctx, sum, at, hz(midi - 12), dur, gain * 0.8, bright * 0.8);
      } else this[voice](sum, at, hz(midi), dur, gain, bright);
    }
  }

  /** One note of a pair of reed pipes, blown together by one player: nasal, quick to speak, a hair apart in pitch. */
  private reed(out: AudioNode, t: number, freq: number, dur: number, gain: number, bright: number) {
    const { ctx } = this;
    const nose = ctx.createBiquadFilter();
    nose.type = "peaking";
    nose.frequency.value = 1150;
    nose.Q.value = 1.1;
    nose.gain.value = 7;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 0.6;
    f.frequency.setValueAtTime(freq * 1.6, t);
    f.frequency.linearRampToValueAtTime(freq * 3.2 * bright + 500, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain * 1.15, t + 0.04);
    g.gain.setTargetAtTime(gain * 0.85, t + 0.06, 0.25);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.07);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(8, t + Math.max(0.35, dur * 0.7));
    vib.connect(depth);
    for (const [type, detune, level] of [["square", -5, 0.4], ["sawtooth", 5, 0.4], ["triangle", 0, 0.7]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      depth.connect(osc.detune);
      const l = ctx.createGain();
      l.gain.value = level;
      osc.connect(l).connect(nose);
      osc.start(t);
      osc.stop(t + dur + 0.5);
    }
    vib.start(t);
    vib.stop(t + dur + 0.5);
    nose.connect(f).connect(g).connect(out);
  }

  /** One soft melody note: rounded waves with a slow swell, a late vibrato and a long fade. */
  private flute(out: AudioNode, t: number, freq: number, dur: number, gain: number, bright: number) {
    const { ctx } = this;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 0.5;
    f.frequency.setValueAtTime(freq * 2, t);
    f.frequency.linearRampToValueAtTime(freq * 3.5 * bright + 200, t + Math.min(0.25, dur * 0.5));
    const g = ctx.createGain();
    const attack = Math.min(0.14, dur * 0.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setTargetAtTime(gain * 0.8, t + attack, 0.4);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.16);
    const vib = ctx.createOscillator();
    vib.frequency.value = 4.8;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, t);
    vibDepth.gain.linearRampToValueAtTime(9, t + Math.max(0.3, dur * 0.6));
    vib.connect(vibDepth);
    // Like a soft piano doubled in octaves: the low octave carries, the high one shimmers.
    for (const [type, detune, level, mul] of [["triangle", -4, 1, 1], ["sine", 4, 0.8, 1], ["sawtooth", 0, 0.12, 1], ["sine", 0, 0.22, 2]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq * mul;
      osc.detune.value = detune;
      vibDepth.connect(osc.detune);
      const l = ctx.createGain();
      l.gain.value = level;
      osc.connect(l).connect(f);
      osc.start(t);
      osc.stop(t + dur + 1);
    }
    vib.start(t);
    vib.stop(t + dur + 1);
    f.connect(g).connect(out);
  }
}
