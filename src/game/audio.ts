// Mordaunted sound: settings, the audio graph, and what every sound is built from.
//
// Everything is synthesised with the Web Audio API: no sound files to load,
// nothing to license. Browsers only allow sound after a tap or a key press,
// so the audio context is created by unlockAudio(), called from a gesture.
// Every building block is written against a BaseAudioContext, so a sound can
// also be rendered offline (to measure it, or to make a preview file).
//
// What each thing in the game sounds like is in sounds.ts, and when it sounds
// in battleSound.ts.

import * as React from "react";

// ------------------------------------------------------------------ settings

export interface SoundSettings {
  music: boolean;
  /** 0 to 1. */
  musicVolume: number;
  sfx: boolean;
  /** 0 to 1. */
  sfxVolume: number;
}

const KEY = "mordaunted:sound";
const DEFAULTS: SoundSettings = { music: true, musicVolume: 0.6, sfx: true, sfxVolume: 0.8 };

const clamp01 = (x: unknown, fallback: number) => (typeof x === "number" && x >= 0 && x <= 1 ? x : fallback);

function load(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SoundSettings>;
    return {
      music: typeof raw.music === "boolean" ? raw.music : DEFAULTS.music,
      musicVolume: clamp01(raw.musicVolume, DEFAULTS.musicVolume),
      sfx: typeof raw.sfx === "boolean" ? raw.sfx : DEFAULTS.sfx,
      sfxVolume: clamp01(raw.sfxVolume, DEFAULTS.sfxVolume),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let settings: SoundSettings = typeof localStorage === "undefined" ? { ...DEFAULTS } : load();
const listeners = new Set<() => void>();

export const soundSettings = () => settings;

export function setSoundSettings(patch: Partial<SoundSettings>) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* no storage: the choice lasts this visit */
  }
  applyVolumes();
  for (const l of listeners) l();
}

/** The sound settings, kept up to date in a component. */
export function useSoundSettings(): SoundSettings {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    soundSettings,
    soundSettings,
  );
}

// ------------------------------------------------------------------ the graph

interface Graph {
  ctx: AudioContext;
  music: GainNode;
  sfx: GainNode;
}

let graph: Graph | null = null;

/** Music sits well below the effects: it is a background. */
const MUSIC_LEVEL = 0.5;

function applyVolumes() {
  if (!graph) return;
  const t = graph.ctx.currentTime;
  graph.music.gain.setTargetAtTime(settings.music ? settings.musicVolume * MUSIC_LEVEL : 0, t, 0.15);
  graph.sfx.gain.setTargetAtTime(settings.sfx ? settings.sfxVolume : 0, t, 0.05);
}

/** Build the output chain once: music and effects into a gentle limiter, and from there `to` the loudspeaker. */
export function mixer(ctx: BaseAudioContext, to: AudioNode = ctx.destination): { music: GainNode; sfx: GainNode } {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.2;
  limiter.connect(to);
  const music = ctx.createGain();
  const sfx = ctx.createGain();
  music.connect(limiter);
  sfx.connect(limiter);
  return { music, sfx };
}

/**
 * Create (or wake) the audio context. Call it from a tap or key press: only
 * then may a page make sound. Safe to call often.
 */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  if (!graph) {
    try {
      const ctx = new AC({ latencyHint: "interactive" });
      graph = { ctx, ...mixer(ctx) };
      graph.music.gain.value = 0;
      graph.sfx.gain.value = 0;
      applyVolumes();
      document.addEventListener("visibilitychange", () => {
        if (!graph) return;
        // No sound (and no work) while the app is out of sight.
        if (document.visibilityState === "hidden") void graph.ctx.suspend();
        else void graph.ctx.resume();
      });
    } catch {
      return;
    }
  }
  if (graph.ctx.state === "suspended" && document.visibilityState !== "hidden") void graph.ctx.resume();
  for (const l of unlockListeners) l();
}

const unlockListeners = new Set<() => void>();
/** Run once sound is allowed (now, if it already is). */
export function onAudioUnlocked(cb: () => void): () => void {
  unlockListeners.add(cb);
  if (graph) cb();
  return () => unlockListeners.delete(cb);
}

/** The live audio context and the music bus, once unlocked. */
export function musicOutput(): { ctx: AudioContext; out: GainNode } | null {
  return graph ? { ctx: graph.ctx, out: graph.music } : null;
}

/** The live audio context and the bus of the effects, once unlocked and while effects are on and the game is in sight. */
export function sfxOutput(): { ctx: AudioContext; out: GainNode } | null {
  // Out of sight nothing is queued: it would all sound at once on return.
  if (!graph || !settings.sfx || graph.ctx.state === "closed" || document.visibilityState === "hidden") return null;
  // A context made during this very tap may still be waking up: the sound waits for it.
  if (graph.ctx.state === "suspended") void graph.ctx.resume();
  return { ctx: graph.ctx, out: graph.sfx };
}

// ------------------------------------------------------------------ building blocks

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise, made once per context. */
export function noise(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < d.length; i++) {
      // A small LCG: the same noise every time, no Math.random in the audio path.
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseBuffers.set(ctx, buf);
  }
  return buf;
}

/** A burst of filtered noise: the body of clicks, flicks, thumps and whooshes. */
export function burst(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  o: { type: BiquadFilterType; freq: number; q?: number; gain: number; attack?: number; decay: number; sweepTo?: number; offset?: number },
) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + (o.attack ?? 0.002) + o.decay);
  f.Q.value = o.q ?? 0.8;
  const g = ctx.createGain();
  const a = o.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
  src.connect(f).connect(g).connect(out);
  src.start(t, o.offset ?? (t * 7.13) % 0.8);
  src.stop(t + a + o.decay + 0.02);
}

/** A tone with a pitch glide and a quick decay: drum bodies and dice knocks. */
export function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  o: { type?: OscillatorType; from: number; to?: number; glide?: number; gain: number; attack?: number; decay: number; through?: { type: BiquadFilterType; freq: number; q?: number } },
) {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.from, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.decay));
  const g = ctx.createGain();
  const a = o.attack ?? 0.003;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
  let last: AudioNode = osc;
  if (o.through) {
    const f = ctx.createBiquadFilter();
    f.type = o.through.type;
    f.frequency.value = o.through.freq;
    f.Q.value = o.through.q ?? 0.8;
    last = last.connect(f);
  }
  last.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + a + o.decay + 0.02);
}

/**
 * A low body: a drum, a heavy foot, a rock on the ground. The tone itself is for a large loudspeaker. Over it sounds
 * a tone between 300 and 500 Hz that dies away sooner: the skin of the drum, the ground that gives. That is what the
 * small loudspeaker of a phone makes of it, which leaves the low tone out. `over` is how much of that there is.
 */
export function low(ctx: BaseAudioContext, out: AudioNode, t: number, o: { from: number; to?: number; glide?: number; gain: number; attack?: number; decay: number }, over = 0.6) {
  tone(ctx, out, t, o);
  const top = Math.min(520, Math.max(400, o.from * 4.5));
  tone(ctx, out, t, { type: "triangle", from: top, to: top * 0.74, glide: o.glide ?? o.decay, gain: o.gain * over, attack: o.attack, decay: o.decay * 0.6 });
}

/**
 * A brass note: two slightly detuned saws through a filter that opens as the
 * note swells, with a touch of vibrato. Used for horn calls and fanfares.
 */
export function brass(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, dur: number, gain: number, bright = 1) {
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(freq * 1.2, t);
  f.frequency.linearRampToValueAtTime(freq * 5 * bright, t + Math.min(0.12, dur * 0.4));
  f.frequency.setTargetAtTime(freq * 3.2 * bright, t + 0.15, 0.2);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.07);
  g.gain.setTargetAtTime(gain * 0.75, t + 0.1, 0.25);
  g.gain.setTargetAtTime(0.0001, t + dur, 0.09);
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.2;
  const vibDepth = ctx.createGain();
  vibDepth.gain.setValueAtTime(0, t);
  vibDepth.gain.linearRampToValueAtTime(freq * 0.006, t + Math.max(0.2, dur * 0.6));
  vib.connect(vibDepth);
  for (const detune of [-7, 6]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    osc.detune.value = detune;
    vibDepth.connect(osc.frequency);
    osc.connect(f);
    osc.start(t);
    osc.stop(t + dur + 0.6);
  }
  vib.start(t);
  vib.stop(t + dur + 0.6);
  f.connect(g).connect(out);
}

/** A deep war drum: a falling body and a short skin slap, with the stick on the skin in the middle. */
export function warDrum(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch = 1) {
  low(ctx, out, t, { from: 92 * pitch, to: 46 * pitch, glide: 0.32, gain: gain * 0.8, decay: 0.55 }, 0.9);
  tone(ctx, out, t, { from: 160 * pitch, to: 80 * pitch, glide: 0.08, gain: gain * 0.35, decay: 0.12 });
  burst(ctx, out, t, { type: "lowpass", freq: 900, gain: gain * 0.35, decay: 0.08 });
  burst(ctx, out, t, { type: "bandpass", freq: 620 * pitch, q: 0.9, gain: gain * 0.5, decay: 0.07 });
}

/** A knock of wood on wood: a die on the table, a counter set down. `pitch` 1 is a die. */
export function knock(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch = 1) {
  tone(ctx, out, t, { type: "triangle", from: 1900 * pitch, to: 1500 * pitch, gain: gain * 0.55, decay: 0.03 });
  tone(ctx, out, t, { type: "triangle", from: 760 * pitch, to: 610 * pitch, gain: gain * 0.5, decay: 0.045 });
  burst(ctx, out, t, { type: "bandpass", freq: 2600 * pitch, q: 1.2, gain: gain * 0.45, decay: 0.018 });
}

/** Struck metal: a ring of tones that do not fit each other. `pitch` 1 is a sword on a shield; `long` lets it ring on. */
export function ring(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch = 1, long = 1) {
  const parts = [[1, 1, 0.2], [1.47, 0.7, 0.15], [2.09, 0.5, 0.11], [2.56, 0.35, 0.08]];
  for (const [ratio, level, decay] of parts) tone(ctx, out, t, { from: 640 * pitch * ratio, gain: gain * level, attack: 0.002, decay: decay * long });
}

/** A plucked string: a harp, a lyre, a low string under a march. `bright` gives it more of the nail. */
export function pluck(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, gain: number, bright = 1) {
  tone(ctx, out, t, { type: "triangle", from: freq, gain, attack: 0.004, decay: 0.55 });
  tone(ctx, out, t, { from: freq * 2, gain: gain * 0.33 * bright, attack: 0.003, decay: 0.25 });
  tone(ctx, out, t, { from: freq * 3, gain: gain * 0.12 * bright, attack: 0.003, decay: 0.12 });
  burst(ctx, out, t, { type: "bandpass", freq: freq * 3, q: 3, gain: gain * 0.27 * bright, decay: 0.012 });
}

/** A stroke on a snare drum: the skin, and the wires under it. */
export function snare(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number) {
  tone(ctx, out, t, { type: "triangle", from: 240, to: 170, glide: 0.04, gain: gain * 0.5, decay: 0.06 });
  burst(ctx, out, t, { type: "bandpass", freq: 1900, q: 0.6, gain: gain * 0.8, attack: 0.001, decay: 0.07 });
  burst(ctx, out, t, { type: "highpass", freq: 4200, gain: gain * 0.3, attack: 0.001, decay: 0.05 });
}

/**
 * A voice that is held: a tone that follows a path of pitches (each `[seconds after the start, Hz]`), with a tremble
 * in its pitch (`vibrato`: `[Hz, depth in Hz]`) or its loudness (`rasp`: `[Hz, depth 0 to 1]`), through a filter.
 * A cry, a whistle, the creak of an axle.
 */
export function voice(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  o: {
    type?: OscillatorType;
    path: [number, number][];
    gain: number;
    /** Seconds from silence to full, how long it lasts in all, and the seconds it takes to die away at the end. */
    attack?: number;
    dur: number;
    release?: number;
    vibrato?: [number, number];
    rasp?: [number, number];
    filter?: { type: BiquadFilterType; freq: number; q?: number };
  },
) {
  const end = t + o.dur;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.path[0][1], t);
  for (const [at, hz] of o.path.slice(1)) osc.frequency.exponentialRampToValueAtTime(hz, t + at);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.03));
  g.gain.setValueAtTime(o.gain, end - (o.release ?? 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  const stops: OscillatorNode[] = [osc];
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato[0];
    const depth = ctx.createGain();
    depth.gain.value = o.vibrato[1];
    lfo.connect(depth).connect(osc.frequency);
    stops.push(lfo);
  }
  let last: AudioNode = osc;
  if (o.filter) {
    const f = ctx.createBiquadFilter();
    f.type = o.filter.type;
    f.frequency.value = o.filter.freq;
    f.Q.value = o.filter.q ?? 0.8;
    last = last.connect(f);
  }
  if (o.rasp) {
    const am = ctx.createGain();
    am.gain.value = 1 - o.rasp[1] / 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.rasp[0];
    const depth = ctx.createGain();
    depth.gain.value = o.rasp[1] / 2;
    lfo.connect(depth).connect(am.gain);
    last = last.connect(am);
    stops.push(lfo);
  }
  last.connect(g).connect(out);
  for (const s of stops) {
    s.start(t);
    s.stop(end + 0.02);
  }
}
