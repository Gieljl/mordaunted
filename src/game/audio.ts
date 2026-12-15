// Mordaunted sound: settings, the audio graph and the sound effects.
//
// Everything is synthesised with the Web Audio API: no sound files to load,
// nothing to license. Browsers only allow sound after a tap or a key press,
// so the audio context is created by unlockAudio(), called from a gesture.
// Every effect is written against a BaseAudioContext, so it can also be
// rendered offline (to check levels, or to make a preview file).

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

/** Build the output chain once: music and effects into a gentle limiter. */
export function mixer(ctx: BaseAudioContext): { music: GainNode; sfx: GainNode } {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.2;
  limiter.connect(ctx.destination);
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
function burst(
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
function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  o: { type?: OscillatorType; from: number; to?: number; glide?: number; gain: number; attack?: number; decay: number },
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
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + a + o.decay + 0.02);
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

/** A deep war drum: a falling sine body and a short skin slap. */
export function warDrum(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch = 1) {
  tone(ctx, out, t, { from: 92 * pitch, to: 46 * pitch, glide: 0.32, gain: gain, decay: 0.55 });
  tone(ctx, out, t, { from: 160 * pitch, to: 80 * pitch, glide: 0.08, gain: gain * 0.35, decay: 0.12 });
  burst(ctx, out, t, { type: "lowpass", freq: 900, gain: gain * 0.35, decay: 0.08 });
}

// ------------------------------------------------------------------ the effects

export type Sfx =
  | "deal"
  | "flip"
  | "shuffle"
  | "dice"
  | "hit"
  | "eliminated"
  | "miss"
  | "cover"
  | "march"
  | "capture"
  | "round"
  | "reinforce"
  | "victory"
  | "defeat"
  | "tap";

/** Draw one effect into `out`, starting at time t (seconds on the context's clock). */
export function renderSfx(ctx: BaseAudioContext, out: AudioNode, name: Sfx, t: number, variant = 0) {
  const v = (k: number) => {
    const x = Math.sin((variant + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  switch (name) {
    case "deal":
      // A card slid off the deck onto the table.
      burst(ctx, out, t, { type: "bandpass", freq: 2600 + v(1) * 1400, q: 0.9, gain: 0.5, attack: 0.004, decay: 0.07, sweepTo: 1500 });
      burst(ctx, out, t + 0.05, { type: "lowpass", freq: 700, gain: 0.18, decay: 0.04 });
      break;
    case "flip":
      // A card turned face up: two quick snaps.
      burst(ctx, out, t, { type: "bandpass", freq: 3200, q: 1.2, gain: 0.45, decay: 0.035 });
      burst(ctx, out, t + 0.045, { type: "bandpass", freq: 1900, q: 1, gain: 0.35, decay: 0.05 });
      break;
    case "shuffle": {
      // A riffle: a run of tiny flicks, then the deck squared on the table.
      const n = 16;
      for (let i = 0; i < n; i++) {
        const at = t + 0.42 * Math.pow(i / n, 0.8) + v(i) * 0.008;
        burst(ctx, out, at, { type: "bandpass", freq: 3600 + v(i + 20) * 1800, q: 1.4, gain: 0.16 + 0.12 * (i / n), decay: 0.018 });
      }
      burst(ctx, out, t + 0.5, { type: "lowpass", freq: 600, gain: 0.35, decay: 0.06 });
      burst(ctx, out, t + 0.5, { type: "bandpass", freq: 2200, q: 1, gain: 0.15, decay: 0.03 });
      break;
    }
    case "dice": {
      // Bone dice clattering in a cup and onto the table.
      const n = 7;
      let at = t;
      for (let i = 0; i < n; i++) {
        const loud = 0.5 * Math.pow(0.82, i);
        tone(ctx, out, at, { type: "triangle", from: 1500 + v(i) * 1300, gain: loud * 0.5, decay: 0.025 });
        burst(ctx, out, at, { type: "highpass", freq: 2500, gain: loud * 0.4, decay: 0.015 });
        at += 0.035 + v(i + 9) * 0.06;
      }
      break;
    }
    case "hit":
      // Steel on a shield, and the thump of the blow.
      tone(ctx, out, t, { from: 170, to: 52, glide: 0.18, gain: 0.8, decay: 0.26 });
      burst(ctx, out, t, { type: "lowpass", freq: 1400, gain: 0.45, decay: 0.12 });
      tone(ctx, out, t, { type: "square", from: 690, gain: 0.07, decay: 0.09 });
      tone(ctx, out, t, { type: "square", from: 1130, gain: 0.05, decay: 0.12 });
      break;
    case "eliminated":
      renderSfx(ctx, out, "hit", t, variant);
      warDrum(ctx, out, t + 0.16, 0.6, 0.8);
      tone(ctx, out, t + 0.2, { type: "triangle", from: 220, to: 110, glide: 0.7, gain: 0.12, attack: 0.05, decay: 0.8 });
      break;
    case "miss":
      // An arrow or blade cutting only air.
      burst(ctx, out, t, { type: "bandpass", freq: 500, q: 2, gain: 0.32, attack: 0.08, decay: 0.2, sweepTo: 2600 });
      break;
    case "cover":
      // Arrows thudding into the ground around the target: it ducks into cover.
      burst(ctx, out, t, { type: "bandpass", freq: 700, q: 1.5, gain: 0.25, attack: 0.05, decay: 0.16, sweepTo: 2000 });
      for (let i = 0; i < 3; i++) tone(ctx, out, t + 0.12 + i * 0.07, { from: 240 - i * 30, to: 120, gain: 0.25, decay: 0.07 });
      break;
    case "march":
      // Two heavy steps.
      for (let i = 0; i < 2; i++) {
        const at = t + i * 0.2;
        burst(ctx, out, at, { type: "lowpass", freq: 380, gain: 0.5, decay: 0.08 });
        tone(ctx, out, at, { from: 110, to: 70, gain: 0.25, decay: 0.07 });
      }
      break;
    case "capture":
      // A horn call: the banner goes up.
      brass(ctx, out, t, 293.66, 0.22, 0.2);
      brass(ctx, out, t + 0.24, 440, 0.55, 0.22);
      warDrum(ctx, out, t + 0.24, 0.35);
      break;
    case "round":
      // A new round: two strokes of the war drum and a low horn.
      warDrum(ctx, out, t, 0.75);
      warDrum(ctx, out, t + 0.34, 0.5, 1.06);
      brass(ctx, out, t + 0.34, 146.83, 0.8, 0.16, 0.8);
      break;
    case "reinforce":
      // Fresh troops: a short rising call.
      brass(ctx, out, t, 220, 0.16, 0.14);
      brass(ctx, out, t + 0.17, 293.66, 0.16, 0.15);
      brass(ctx, out, t + 0.34, 369.99, 0.4, 0.16);
      break;
    case "victory":
      warDrum(ctx, out, t, 0.7);
      brass(ctx, out, t, 293.66, 0.2, 0.18);
      brass(ctx, out, t + 0.22, 369.99, 0.2, 0.18);
      brass(ctx, out, t + 0.44, 440, 0.2, 0.19);
      warDrum(ctx, out, t + 0.66, 0.7);
      brass(ctx, out, t + 0.66, 587.33, 1.1, 0.22);
      brass(ctx, out, t + 0.66, 440, 1.1, 0.12);
      break;
    case "defeat":
      warDrum(ctx, out, t, 0.6, 0.85);
      brass(ctx, out, t, 220, 0.5, 0.16, 0.7);
      brass(ctx, out, t + 0.55, 207.65, 0.5, 0.15, 0.7);
      warDrum(ctx, out, t + 1.1, 0.5, 0.8);
      brass(ctx, out, t + 1.1, 146.83, 1.3, 0.17, 0.6);
      break;
    case "tap":
      burst(ctx, out, t, { type: "bandpass", freq: 1800, q: 1, gain: 0.12, decay: 0.02 });
      break;
  }
}

let variant = 0;

/** Play an effect now (or after `delay` seconds), if effects are on and sound is allowed. */
export function playSfx(name: Sfx, delay = 0) {
  // Out of sight nothing is queued: it would all sound at once on return.
  if (!graph || !settings.sfx || graph.ctx.state === "closed" || document.visibilityState === "hidden") return;
  // A context made during this very tap may still be waking up: the sound waits for it.
  if (graph.ctx.state === "suspended") void graph.ctx.resume();
  renderSfx(graph.ctx, graph.sfx, name, graph.ctx.currentTime + 0.01 + delay, variant++);
}
