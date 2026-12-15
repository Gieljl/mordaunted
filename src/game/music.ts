// Mordaunted battle music: an endless march in D minor, made as it plays.
//
// Four-bar phrases follow one another. Each phrase has a chord progression
// and a texture: "low" (drone and strings), "march" (galloping low strings
// and war drums), "battle" (all of that plus a horn melody and a choir) and
// "lull" (choir and a distant horn). Which texture comes next is drawn at
// random, weighted by how fierce the battle is, so the music keeps changing
// without ever stopping. Every note is synthesised; nothing is downloaded.

import { brass, noise } from "./audio";

const BPM = 76;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Chords in D minor, as MIDI notes around the third octave (D3 = 50).
const CHORD: Record<string, number[]> = {
  Dm: [50, 53, 57],
  Gm: [43, 46, 50],
  Bb: [46, 50, 53],
  C: [48, 52, 55],
  A: [45, 49, 52],
  F: [41, 45, 48],
};

// A melody note: [midi, start beat, length in beats].
type Note = [number, number, number];

interface Phrase {
  chords: [string, string, string, string];
  /** The horn line, one list of notes per bar. */
  tune: [Note[], Note[], Note[], Note[]];
}

// D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, Bb4 = 70, C5 = 72, C#5 = 73, D5 = 74, E5 = 76.
const PHRASES: Phrase[] = [
  {
    chords: ["Dm", "Bb", "C", "Dm"],
    tune: [
      [[69, 0, 1.5], [74, 1.5, 1.5], [72, 3, 1]],
      [[70, 0, 2], [65, 2, 1], [67, 3, 1]],
      [[69, 0, 1.5], [67, 1.5, 0.5], [64, 2, 1], [67, 3, 1]],
      [[65, 0, 1], [64, 1, 1], [62, 2, 2]],
    ],
  },
  {
    chords: ["Dm", "Gm", "Bb", "A"],
    tune: [
      [[74, 0, 1], [72, 1, 0.5], [69, 1.5, 1.5], [65, 3, 1]],
      [[67, 0, 1.5], [70, 1.5, 1.5], [74, 3, 1]],
      [[74, 0, 1], [72, 1, 1], [70, 2, 1], [69, 3, 1]],
      [[64, 0, 1], [69, 1, 1], [73, 2, 2]],
    ],
  },
  {
    chords: ["Bb", "C", "Dm", "Dm"],
    tune: [
      [[65, 0, 1], [70, 1, 1], [74, 2, 2]],
      [[72, 0, 1.5], [67, 1.5, 0.5], [64, 2, 1], [67, 3, 1]],
      [[69, 0, 3], [67, 3, 0.5], [65, 3.5, 0.5]],
      [[64, 0, 1], [62, 1, 3]],
    ],
  },
  {
    chords: ["Gm", "Dm", "A", "Dm"],
    tune: [
      [[74, 0, 2], [70, 2, 1], [67, 3, 1]],
      [[69, 0, 1.5], [65, 1.5, 0.5], [62, 2, 2]],
      [[64, 0, 1], [69, 1, 1], [73, 2, 1], [76, 3, 1]],
      [[74, 0, 4]],
    ],
  },
  {
    chords: ["F", "C", "Dm", "A"],
    tune: [
      [[69, 0, 2], [72, 2, 2]],
      [[67, 0, 1], [64, 1, 1], [67, 2, 2]],
      [[69, 0, 1], [74, 1, 2], [72, 3, 1]],
      [[69, 0, 2], [64, 2, 1], [61, 3, 1]],
    ],
  },
];

type Texture = "low" | "march" | "battle" | "lull";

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
  private phrase: Phrase = PHRASES[0];
  private texture: Texture = "low";
  private lastPhrase = 0;
  private timer = 0;
  /** 0 calm to 1 fierce: which textures come next. */
  intensity = 0.5;

  constructor(ctx: BaseAudioContext, out: AudioNode, seed = Date.now()) {
    this.ctx = ctx;
    this.random = rng(seed);
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
    this.dry = ctx.createGain();
    this.dry.connect(this.bus);
    // The hall is shared by every piece played into `out`; each piece has its own send.
    this.send = ctx.createGain();
    this.send.gain.value = 0;
    this.send.connect(musicHall(ctx, out));
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.55;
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
  start(at = this.ctx.currentTime) {
    this.fade(1, at, 2.5);
    if (this.next < at) this.next = at + 0.1;
  }

  /** Play live: keep the next bars scheduled until stopped. */
  play() {
    this.start();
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
      this.next += BAR;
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
    // Never the same progression twice in a row.
    let i = Math.floor(this.random() * PHRASES.length);
    if (i === this.lastPhrase) i = (i + 1 + Math.floor(this.random() * (PHRASES.length - 1))) % PHRASES.length;
    this.lastPhrase = i;
    this.phrase = PHRASES[i];
  }

  private writeBar(t: number) {
    const inPhrase = this.bar % 4;
    if (inPhrase === 0 && this.bar > 0) this.chooseNext();
    const chord = CHORD[this.phrase.chords[inPhrase]];
    const tex = this.texture;
    const last = inPhrase === 3;
    this.drone(t, chord[0] - 12, tex === "lull" ? 0.05 : 0.075);
    if (tex !== "lull") this.pad(t, chord, tex === "low" ? 0.05 : 0.04);
    if (tex === "battle" || tex === "lull") this.choir(t, chord, tex === "lull" ? 0.05 : 0.035);
    if (tex === "march" || tex === "battle") this.ostinato(t, chord, tex === "battle" ? 1 : 0.8, last);
    this.drums(t, tex, last);
    if (tex === "battle") this.horn(t, this.phrase.tune[inPhrase], 0.2, 1);
    if (tex === "lull" && inPhrase % 2 === 0) this.horn(t, this.phrase.tune[inPhrase].slice(0, 2), 0.09, 0.6);
  }

  // ---------------------------------------------------------------- voices

  /** A low drone on the chord's root, two octaves down. */
  private drone(t: number, midi: number, gain: number) {
    const { ctx } = this;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 460;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.5);
    g.gain.setValueAtTime(gain, t + BAR - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t + BAR + 0.5);
    for (const [type, detune, level] of [["sawtooth", -5, 1], ["sawtooth", 6, 1], ["sine", 0, 0.5]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = hz(midi);
      osc.detune.value = detune;
      const lv = ctx.createGain();
      lv.gain.value = level;
      osc.connect(lv).connect(f);
      osc.start(t);
      osc.stop(t + BAR + 0.6);
    }
    f.connect(g);
    g.connect(this.dry);
  }

  /** Sustained strings on the chord, spread left and right. */
  private pad(t: number, chord: number[], gain: number) {
    const { ctx } = this;
    chord.forEach((midi, i) => {
      const note = midi + 12;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(900, t);
      f.frequency.linearRampToValueAtTime(1900, t + BAR * 0.6);
      f.frequency.linearRampToValueAtTime(1000, t + BAR);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.7);
      g.gain.setValueAtTime(gain, t + BAR - 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + BAR + 0.7);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (i - 1) * 0.55;
      for (const detune of [-8, 7]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = hz(note);
        osc.detune.value = detune + (i - 1) * 2;
        osc.connect(f);
        osc.start(t);
        osc.stop(t + BAR + 0.8);
      }
      f.connect(g).connect(pan);
      pan.connect(this.dry);
      pan.connect(this.wet);
    });
  }

  /** A wordless choir: saws shaped into an "ah" by three vowel filters. */
  private choir(t: number, chord: number[], gain: number) {
    const { ctx } = this;
    chord.forEach((midi, i) => {
      const note = midi + 12 + (i === 0 ? 12 : 0);
      const src = ctx.createOscillator();
      src.type = "sawtooth";
      src.frequency.value = hz(note);
      const vib = ctx.createOscillator();
      vib.frequency.value = 4.6 + i * 0.4;
      const depth = ctx.createGain();
      depth.gain.value = hz(note) * 0.005;
      vib.connect(depth).connect(src.frequency);
      const sum = ctx.createGain();
      for (const [freq, q, level] of [[730, 9, 1], [1090, 10, 0.6], [2440, 12, 0.25]]) {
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
      g.gain.linearRampToValueAtTime(gain * 3, t + 1.1);
      g.gain.setValueAtTime(gain * 3, t + BAR - 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + BAR + 0.9);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (1 - i) * 0.4;
      sum.connect(g).connect(pan);
      pan.connect(this.dry);
      pan.connect(this.wet);
      src.start(t);
      vib.start(t);
      src.stop(t + BAR + 1);
      vib.stop(t + BAR + 1);
    });
  }

  /** Galloping low strings: da-da-dum on every beat, a turn at the end of the phrase. */
  private ostinato(t: number, chord: number[], level: number, last: boolean) {
    const root = chord[0];
    const fifth = root + 7;
    const steps: [number, number][] = []; // [sixteenth, midi]
    for (let beat = 0; beat < 4; beat++) {
      const turn = last && beat === 3;
      const note = turn ? fifth : root;
      steps.push([beat * 4, note], [beat * 4 + 2, turn ? root + 8 : note], [beat * 4 + 3, turn ? root + 10 : note]);
    }
    for (const [s, midi] of steps) {
      const at = t + (s * BEAT) / 4;
      const accent = s % 4 === 0 ? 1 : 0.7;
      this.pluck(at, midi, 0.15 * level * accent, s % 4 === 0 ? 0.22 : 0.12);
    }
  }

  private pluck(t: number, midi: number, gain: number, len: number) {
    const { ctx } = this;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(1700, t);
    f.frequency.exponentialRampToValueAtTime(380, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05);
    for (const [shift, detune] of [[0, -4], [12, 5]]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = hz(midi + shift);
      osc.detune.value = detune;
      osc.connect(f);
      osc.start(t);
      osc.stop(t + len + 0.1);
    }
    f.connect(g).connect(this.dry);
  }

  /** War drums: a big drum on the beat, smaller ones and a field drum as the battle grows, a roll at the end of the phrase. */
  private drums(t: number, tex: Texture, last: boolean) {
    const beat = (b: number) => t + b * BEAT;
    if (tex === "lull") {
      this.taiko(beat(0), 0.32, 0.8);
      return;
    }
    if (tex === "low") {
      this.taiko(beat(0), 0.42, 0.85);
      if (last) this.taiko(beat(3), 0.32, 0.85);
      return;
    }
    this.taiko(beat(0), 0.6, 1);
    this.taiko(beat(2), 0.42, 1);
    if (tex === "battle") {
      this.taiko(beat(1.5), 0.3, 1.5);
      this.taiko(beat(3), 0.38, 1.25);
      this.taiko(beat(3.5), 0.3, 1.5);
      this.snare(beat(1), 0.16);
      this.snare(beat(3), 0.16);
    } else {
      this.taiko(beat(3.5), 0.26, 1.35);
    }
    if (last) {
      // A roll into the next phrase: sixteenths, swelling.
      for (let i = 0; i < 4; i++) this.snare(beat(3 + i / 4), 0.07 + i * 0.04);
    }
  }

  /** A taiko-like drum: a falling body with an overtone that small speakers can play, and a slap. */
  private taiko(t: number, gain: number, pitch: number) {
    const { ctx } = this;
    for (const [from, to, level, decay] of [[115, 58, 0.75, 0.5], [230, 120, 0.7, 0.18], [410, 260, 0.22, 0.06]]) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(from * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(to * pitch, t + decay * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g);
      g.connect(this.dry);
      g.connect(this.wet);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    }
    this.hiss(t, "lowpass", 1500, gain * 0.4, 0.07);
  }

  /** A field drum: a short burst of bright noise with a little body. */
  private snare(t: number, gain: number) {
    this.hiss(t, "bandpass", 1900, gain, 0.11);
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(170, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * 0.8, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(g).connect(this.dry);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  private hiss(t: number, type: BiquadFilterType, freq: number, gain: number, decay: number) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f).connect(g);
    g.connect(this.dry);
    g.connect(this.wet);
    src.start(t, this.random() * 0.8);
    src.stop(t + decay + 0.05);
  }

  /** The horn line of one bar. */
  private horn(t: number, notes: Note[], gain: number, bright: number) {
    const sum = this.ctx.createGain();
    sum.connect(this.dry);
    sum.connect(this.wet);
    for (const [midi, start, len] of notes) {
      brass(this.ctx, sum, t + start * BEAT, hz(midi), len * BEAT * 0.92, gain, bright);
    }
  }
}
