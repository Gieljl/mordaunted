// What everything in the game sounds like. Every sound is drawn into `out` on a
// BaseAudioContext, from filtered noise and tones (audio.ts): no sound files.
//
// A sound is one thing that happens on screen: one die touching the table, one
// arrow leaving its bow, a counter landing beside the board. battleSound.ts and
// voices.ts say when each of them sounds, from the times of the animations.
//
// - Every blow has a part between 300 and 2500 Hz. The loudspeaker of a phone
//   makes next to nothing below 300 Hz: a blow that is only a low thump is not
//   heard there. trial/sound.test.ts measures every sound for it.
// - What is heard often has a shape of its own every time (`variant`).
// - The calls of an army (a new round, fresh troops, a banner, the end) are
//   each world's own: horn and war drum, cornu and hand drum, or whistle and
//   snare. So is what its weapons sound like (voices.ts).

import { brass, burst, knock, low, pluck, ring, snare, tone, voice, warDrum } from "./audio";
import type { World } from "./world";

/** The calls and drums that each world has its own of. */
export const SIGNALS = ["round", "reinforce", "capture", "victory", "defeat", "fall", "yourMove"] as const;
export type Signal = (typeof SIGNALS)[number];

/** The sounds that are the same in every world they are heard in. */
export const COMMON = [
  // Cards.
  "deal",
  "flip",
  "shuffle",
  "pick",
  "confirm",
  // Dice.
  "dieBounce",
  "dieRest",
  "dieHit",
  // Counters.
  "tap",
  "land",
  "tip",
  "fling",
  "drop",
  "hoist",
  // On the move.
  "march",
  "stomp",
  "wheels",
  "tracks",
  // An attack sets off.
  "throw",
  "bow",
  "crossbow",
  "sling",
  "heave",
  "flame",
  "spell",
  "shriek",
  "omen",
  "growl",
  "charge",
  "trumpet",
  "shot",
  "rattle",
  "tube",
  "incoming",
  "gun",
  // It lands.
  "hit",
  "bite",
  "splinter",
  "struck",
  "clang",
  "crash",
  "blast",
  "thunder",
  "miss",
  "whizz",
  "thud",
  "cover",
  "spatter",
] as const;

export type Sfx = (typeof COMMON)[number] | Signal;
/** Every sound of the game. */
export const SFX: readonly Sfx[] = [...COMMON, ...SIGNALS];

/** A fixed scatter: the same number for the same variant and k, between 0 and 1. */
const scatter = (variant: number) => (k: number) => {
  const x = Math.sin((variant + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type Recipe = (ctx: BaseAudioContext, out: AudioNode, t: number, v: (k: number) => number) => void;

/** One step on the ground: the weight, and the grit under the boot that a phone can make. */
function step(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, grit: number) {
  burst(ctx, out, t, { type: "lowpass", freq: 380, gain: gain * 0.42, decay: 0.08 });
  tone(ctx, out, t, { from: 110, to: 70, gain: gain * 0.25, decay: 0.07 });
  burst(ctx, out, t, { type: "bandpass", freq: grit, q: 0.9, gain: gain * 0.62, attack: 0.004, decay: 0.075 });
  burst(ctx, out, t + 0.035, { type: "highpass", freq: 4200, gain: gain * 0.07, attack: 0.004, decay: 0.05 });
}

/** One shot of a rifle: the crack, its body, and with `echo` what comes back over the field. */
function shot(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch: number, echo: boolean) {
  burst(ctx, out, t, { type: "highpass", freq: 1400, gain: gain * 0.9, attack: 0.001, decay: 0.035 });
  burst(ctx, out, t, { type: "bandpass", freq: 620 * pitch, q: 0.7, gain: gain * 0.7, attack: 0.001, decay: 0.07 });
  tone(ctx, out, t, { from: 190 * pitch, to: 70, glide: 0.05, gain: gain * 0.6, decay: 0.09 });
  if (echo) burst(ctx, out, t + 0.03, { type: "lowpass", freq: 1900, sweepTo: 480, gain: gain * 0.2, attack: 0.02, decay: 0.3 });
}

/** Small things that come down after a blow: earth, splinters, stones. */
function debris(ctx: BaseAudioContext, out: AudioNode, t: number, v: (k: number) => number, n: number, gain: number, over: number) {
  for (let i = 0; i < n; i++) burst(ctx, out, t + v(i + 30) * over, { type: "bandpass", freq: 1300 + v(i + 40) * 2200, q: 1.5, gain, decay: 0.03 });
}

/** A hand drum with small metal on its rim: the Roman one. */
function handDrum(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, pitch = 1) {
  low(ctx, out, t, { from: 150 * pitch, to: 95 * pitch, glide: 0.1, gain: gain * 0.7, decay: 0.22 }, 0.85);
  tone(ctx, out, t, { type: "triangle", from: 420 * pitch, to: 300 * pitch, glide: 0.05, gain: gain * 0.45, decay: 0.08 });
  burst(ctx, out, t, { type: "bandpass", freq: 820 * pitch, q: 0.9, gain: gain * 0.6, decay: 0.05 });
  for (const later of [0, 0.03]) burst(ctx, out, t + later, { type: "highpass", freq: 6200, gain: gain * 0.1, attack: 0.001, decay: 0.035 });
}

/** A big drum with a soft beater, as a band carries on the march. */
function bassDrum(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number) {
  low(ctx, out, t, { from: 105, to: 52, glide: 0.2, gain: gain * 0.8, decay: 0.4 }, 0.7);
  tone(ctx, out, t, { type: "triangle", from: 300, to: 180, glide: 0.06, gain: gain * 0.4, decay: 0.09 });
  burst(ctx, out, t, { type: "bandpass", freq: 520, q: 0.8, gain: gain * 0.6, decay: 0.06 });
}

/** A roll on the snare that grows, from t for `dur` seconds, and the stroke it ends in. */
function roll(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, gain: number) {
  const n = Math.round(dur / 0.045);
  for (let i = 0; i < n; i++) snare(ctx, out, t + (i * dur) / n, gain * (0.25 + (0.45 * i) / n));
  snare(ctx, out, t + dur, gain);
}

/** An officer's whistle with a pea in it: it trills. */
function whistle(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, gain: number) {
  voice(ctx, out, t, { path: [[0, 2500], [0.04, 2780], [dur, 2740]], gain, attack: 0.015, dur, release: 0.04, vibrato: [34, 90], rasp: [34, 0.5] });
  burst(ctx, out, t, { type: "bandpass", freq: 2800, q: 5, gain: gain * 0.5, attack: 0.02, decay: dur });
}

const SOUNDS: Record<(typeof COMMON)[number], Recipe> = {
  // ---- cards
  deal(ctx, out, t, v) {
    // A card slid off the deck onto the table.
    burst(ctx, out, t, { type: "bandpass", freq: 2600 + v(1) * 1400, q: 0.9, gain: 0.5, attack: 0.004, decay: 0.06 + v(2) * 0.02, sweepTo: 1300 + v(3) * 500 });
    burst(ctx, out, t + 0.045 + v(4) * 0.012, { type: "lowpass", freq: 700, gain: 0.18, decay: 0.04 });
  },
  flip(ctx, out, t, v) {
    // A card turned face up: two quick snaps.
    burst(ctx, out, t, { type: "bandpass", freq: 3000 + v(1) * 400, q: 1.2, gain: 0.55, decay: 0.035 });
    burst(ctx, out, t + 0.045, { type: "bandpass", freq: 1900, q: 1, gain: 0.45, decay: 0.05 });
  },
  shuffle(ctx, out, t, v) {
    // A riffle: a run of tiny flicks, then the deck squared on the table.
    const n = 16;
    for (let i = 0; i < n; i++) {
      const at = t + 0.42 * Math.pow(i / n, 0.8) + v(i) * 0.008;
      burst(ctx, out, at, { type: "bandpass", freq: 3600 + v(i + 20) * 1800, q: 1.4, gain: 0.16 + 0.12 * (i / n), decay: 0.018 });
    }
    burst(ctx, out, t + 0.5, { type: "lowpass", freq: 600, gain: 0.35, decay: 0.06 });
    burst(ctx, out, t + 0.5, { type: "bandpass", freq: 2200, q: 1, gain: 0.15, decay: 0.03 });
  },
  pick(ctx, out, t, v) {
    // A card picked up out of the hand.
    burst(ctx, out, t, { type: "bandpass", freq: 2100 + v(1) * 500, sweepTo: 3400, q: 0.8, gain: 0.4, attack: 0.02, decay: 0.07 });
  },
  confirm(ctx, out, t) {
    // The order is given: a stamp on paper.
    tone(ctx, out, t, { from: 150, to: 88, gain: 0.26, decay: 0.07 });
    tone(ctx, out, t, { type: "triangle", from: 400, to: 290, gain: 0.36, decay: 0.05 });
    burst(ctx, out, t, { type: "bandpass", freq: 1050, q: 0.8, gain: 0.34, decay: 0.05 });
    burst(ctx, out, t, { type: "bandpass", freq: 2500, q: 1, gain: 0.2, decay: 0.02 });
  },

  // ---- dice: one sound for every time a die touches the table (attackAnim.ts, `touches`)
  dieBounce(ctx, out, t, v) {
    knock(ctx, out, t, 0.42, 0.88 + v(1) * 0.34);
  },
  dieRest(ctx, out, t, v) {
    // Where it comes to rest: lower, with the table under it.
    knock(ctx, out, t, 0.4, (0.88 + v(1) * 0.3) * 0.8);
    tone(ctx, out, t, { from: 210, to: 140, gain: 0.22, decay: 0.05 });
  },
  dieHit(ctx, out, t, v) {
    // A die that hits rings a little.
    SOUNDS.dieRest(ctx, out, t, v);
    tone(ctx, out, t, { from: 1320, gain: 0.09, attack: 0.002, decay: 0.18 });
    tone(ctx, out, t, { from: 1980, gain: 0.04, attack: 0.002, decay: 0.1 });
  },

  // ---- counters
  tap(ctx, out, t, v) {
    // A counter set down: for an order that moves nothing.
    knock(ctx, out, t, 0.5, 0.5 + v(1) * 0.06);
  },
  land(ctx, out, t, v) {
    // A unit put on the board from above: it lands, and comes down once more from its bounce (returnAnim.ts).
    low(ctx, out, t, { from: 150, to: 70, gain: 0.4, decay: 0.12 }, 0.9);
    burst(ctx, out, t, { type: "bandpass", freq: 620, q: 0.9, gain: 0.6, decay: 0.07 });
    knock(ctx, out, t, 0.5, 0.42 + v(1) * 0.05);
    knock(ctx, out, t + 0.24, 0.24, 0.48 + v(2) * 0.05);
  },
  tip(ctx, out, t) {
    // A counter scrapes as one side of it is tipped up.
    burst(ctx, out, t, { type: "bandpass", freq: 1500, sweepTo: 2600, q: 1.6, gain: 0.24, attack: 0.12, decay: 0.22 });
  },
  fling(ctx, out, t) {
    // Flung over the edge of the board: through the air.
    burst(ctx, out, t, { type: "bandpass", freq: 600, sweepTo: 2400, q: 1.4, gain: 0.7, attack: 0.1, decay: 0.2 });
  },
  drop(ctx, out, t, v) {
    // And down beside the board: it bounces twice.
    [0, 0.13, 0.21].forEach((later, i) => knock(ctx, out, t + later, 0.55 * Math.pow(0.6, i), 0.62 + v(4 + i) * 0.1));
  },
  hoist(ctx, out, t) {
    // A banner goes up its pole: the cloth.
    burst(ctx, out, t, { type: "bandpass", freq: 500, sweepTo: 1700, q: 0.9, gain: 0.3, attack: 0.25, decay: 0.3 });
    for (const later of [0.36, 0.5]) burst(ctx, out, t + later, { type: "bandpass", freq: 950, q: 0.8, gain: 0.32, attack: 0.01, decay: 0.05 });
  },

  // ---- on the move
  march(ctx, out, t, v) {
    // Two steps.
    for (let i = 0; i < 2; i++) step(ctx, out, t + i * (0.19 + v(i) * 0.03), 1, 950 + v(i + 5) * 500);
  },
  stomp(ctx, out, t, v) {
    // An Ent, a troll, an elephant: two slow steps that shake the ground.
    for (let i = 0; i < 2; i++) {
      const at = t + i * (0.36 + v(i) * 0.04);
      low(ctx, out, at, { from: 85, to: 42, glide: 0.16, gain: 0.42, decay: 0.24 }, 0.9);
      burst(ctx, out, at, { type: "lowpass", freq: 300, gain: 0.35, decay: 0.13 });
      burst(ctx, out, at, { type: "bandpass", freq: 620 + v(i + 3) * 160, q: 0.8, gain: 0.8, attack: 0.004, decay: 0.12 });
      debris(ctx, out, at + 0.04, (k) => v(k + i * 7), 3, 0.08, 0.14);
    }
  },
  wheels(ctx, out, t, v) {
    // An engine or a tower on wheels: the axle creaks, the wheels knock over the ground.
    burst(ctx, out, t, { type: "lowpass", freq: 320, gain: 0.3, attack: 0.1, decay: 0.5 });
    burst(ctx, out, t, { type: "bandpass", freq: 520, q: 0.8, gain: 0.32, attack: 0.1, decay: 0.45 });
    for (let i = 0; i < 2; i++) {
      const hz = 560 + v(i) * 120;
      voice(ctx, out, t + 0.04 + i * 0.3, { type: "triangle", path: [[0, hz], [0.1, hz * 1.16], [0.22, hz * 0.94]], gain: 0.07, attack: 0.04, dur: 0.24, vibrato: [23, 14] });
    }
    for (let i = 0; i < 4; i++) knock(ctx, out, t + 0.08 + i * 0.14 + v(i + 4) * 0.03, 0.22, 0.34 + v(i + 8) * 0.06);
  },
  tracks(ctx, out, t, v) {
    // A tank: its engine, and the links of its tracks.
    voice(ctx, out, t, { type: "sawtooth", path: [[0, 52], [0.25, 64], [0.7, 58]], gain: 0.15, attack: 0.08, dur: 0.75, release: 0.2, rasp: [17, 0.7], filter: { type: "lowpass", freq: 700 } });
    voice(ctx, out, t, { type: "square", path: [[0, 156], [0.25, 192], [0.7, 174]], gain: 0.1, attack: 0.08, dur: 0.75, release: 0.2, rasp: [17, 0.7], filter: { type: "bandpass", freq: 800, q: 0.7 } });
    burst(ctx, out, t, { type: "bandpass", freq: 560, q: 0.7, gain: 0.2, attack: 0.1, decay: 0.6 });
    for (let i = 0; i < 9; i++) burst(ctx, out, t + 0.06 + i * 0.07 + v(i) * 0.01, { type: "bandpass", freq: 2300 + v(i + 9) * 500, q: 2.5, gain: 0.2, attack: 0.001, decay: 0.022 });
  },

  // ---- an attack sets off
  throw(ctx, out, t, v) {
    // A spear or an axe leaves the hand.
    burst(ctx, out, t, { type: "bandpass", freq: 650 + v(1) * 150, sweepTo: 1900, q: 1.2, gain: 0.8, attack: 0.08, decay: 0.16 });
  },
  bow(ctx, out, t, v) {
    // One arrow: the string, and the arrow in the air.
    const pitch = 0.85 + v(1) * 0.35;
    tone(ctx, out, t, { type: "triangle", from: 250 * pitch, to: 175 * pitch, gain: 0.4, decay: 0.09 });
    tone(ctx, out, t, { from: 500 * pitch, to: 350 * pitch, gain: 0.3, decay: 0.06 });
    burst(ctx, out, t, { type: "bandpass", freq: 3000, sweepTo: 1800, q: 1, gain: 0.3, attack: 0.01, decay: 0.12 });
  },
  crossbow(ctx, out, t, v) {
    // One bolt: the lock, the bow of steel, and the bolt in the air.
    const pitch = 0.9 + v(1) * 0.2;
    knock(ctx, out, t, 0.55, 0.55 * pitch);
    tone(ctx, out, t, { type: "triangle", from: 190 * pitch, to: 125 * pitch, gain: 0.3, decay: 0.06 });
    burst(ctx, out, t + 0.01, { type: "bandpass", freq: 2600, sweepTo: 1500, q: 1, gain: 0.26, attack: 0.01, decay: 0.1 });
  },
  sling(ctx, out, t) {
    // A stone thrower lets go: the beam creaks, strikes its stop (0.2 s in: then the stone leaves), and the stone is in the air.
    voice(ctx, out, t, { type: "triangle", path: [[0, 330], [0.18, 480]], gain: 0.09, attack: 0.05, dur: 0.2, release: 0.03, vibrato: [27, 16] });
    knock(ctx, out, t + 0.2, 0.7, 0.33);
    tone(ctx, out, t + 0.2, { from: 125, to: 60, gain: 0.45, decay: 0.12 });
    burst(ctx, out, t + 0.2, { type: "bandpass", freq: 700, q: 0.8, gain: 0.55, decay: 0.08 });
    burst(ctx, out, t + 0.22, { type: "bandpass", freq: 420, sweepTo: 1200, q: 1, gain: 0.25, attack: 0.15, decay: 0.28 });
  },
  heave(ctx, out, t) {
    // A giant throws a rock: a great arm through the air.
    burst(ctx, out, t, { type: "bandpass", freq: 300, sweepTo: 900, q: 1, gain: 0.8, attack: 0.14, decay: 0.24 });
    burst(ctx, out, t + 0.03, { type: "bandpass", freq: 520, sweepTo: 1500, q: 1.2, gain: 0.6, attack: 0.12, decay: 0.2 });
  },
  flame(ctx, out, t, v) {
    // Fire through the air.
    burst(ctx, out, t, { type: "bandpass", freq: 700, sweepTo: 2300, q: 0.6, gain: 0.3, attack: 0.2, decay: 0.32 });
    for (let i = 0; i < 7; i++) burst(ctx, out, t + 0.05 + v(i) * 0.42, { type: "bandpass", freq: 2600 + v(i + 7) * 1800, q: 2, gain: 0.13, attack: 0.001, decay: 0.018 });
  },
  spell(ctx, out, t) {
    // Light gathers round a wizard, for as long as the dice of one attack roll: it ends in lightning (thunder).
    for (const [hz, gain] of [[520, 0.055], [780, 0.04], [1040, 0.022]]) voice(ctx, out, t, { path: [[0, hz], [0.8, hz * 2]], gain, attack: 0.7, dur: 0.82, release: 0.03, vibrato: [7, hz * 0.012] });
    burst(ctx, out, t, { type: "bandpass", freq: 3200, sweepTo: 6400, q: 4, gain: 0.045, attack: 0.7, decay: 0.1 });
  },
  shriek(ctx, out, t, v) {
    // The Wraith's shriek goes over the map.
    const top = 1750 + v(1) * 250;
    for (const off of [1, 1.019]) {
      voice(ctx, out, t, { type: "sawtooth", path: [[0, 1150 * off], [0.16, top * off], [0.5, top * 0.93 * off], [0.85, 760 * off]], gain: 0.07, attack: 0.07, dur: 0.86, release: 0.3, vibrato: [11, 38], filter: { type: "bandpass", freq: 1700, q: 1.6 } });
    }
    burst(ctx, out, t, { type: "bandpass", freq: 2300, q: 3, gain: 0.16, attack: 0.15, decay: 0.6 });
  },
  omen(ctx, out, t) {
    // An ill omen: low horns that do not fit each other.
    brass(ctx, out, t, 110, 0.62, 0.07, 1.6);
    brass(ctx, out, t, 155.56, 0.62, 0.07, 1.6);
    brass(ctx, out, t + 0.02, 220, 0.6, 0.05, 1.4);
  },
  growl(ctx, out, t, v) {
    // A warg, as it runs up to its prey.
    const hz = 82 + v(1) * 12;
    voice(ctx, out, t, { type: "sawtooth", path: [[0, hz], [0.3, hz * 1.25], [0.5, hz * 0.9]], gain: 0.16, attack: 0.08, dur: 0.52, release: 0.1, rasp: [31, 0.8], filter: { type: "lowpass", freq: 900, q: 1.5 } });
    voice(ctx, out, t, { type: "sawtooth", path: [[0, hz * 2.01], [0.3, hz * 2.5], [0.5, hz * 1.8]], gain: 0.2, attack: 0.08, dur: 0.52, release: 0.1, rasp: [31, 0.8], filter: { type: "bandpass", freq: 1050, q: 2 } });
  },
  charge(ctx, out, t, v) {
    // Men who run up to their enemy: quick steps.
    [0, 0.15, 0.28, 0.4].forEach((later, i) => step(ctx, out, t + later, 0.55 + i * 0.1, 950 + v(i) * 500));
  },
  trumpet(ctx, out, t, v) {
    // An elephant.
    const top = 640 + v(1) * 70;
    for (const [type, gain] of [["sawtooth", 0.15], ["square", 0.05]] as const) {
      voice(ctx, out, t, { type, path: [[0, 330], [0.14, top], [0.42, top * 1.07], [0.7, 470]], gain, attack: 0.05, dur: 0.72, release: 0.16, vibrato: [9, 22], rasp: [47, 0.55], filter: { type: "bandpass", freq: 1250, q: 1.1 } });
    }
  },
  shot(ctx, out, t, v) {
    // A rifle.
    shot(ctx, out, t, 0.72, 0.94 + v(1) * 0.14, true);
  },
  rattle(ctx, out, t, v) {
    // One shot of a machine gun: the next one is already on its way.
    shot(ctx, out, t, 0.52, 0.9 + v(1) * 0.2, false);
  },
  tube(ctx, out, t) {
    // A mortar: the shell leaves the tube.
    low(ctx, out, t, { from: 230, to: 105, gain: 0.4, decay: 0.07 }, 0.9);
    burst(ctx, out, t, { type: "bandpass", freq: 760, q: 1.4, gain: 0.8, attack: 0.001, decay: 0.05 });
    burst(ctx, out, t, { type: "highpass", freq: 3000, gain: 0.14, attack: 0.001, decay: 0.02 });
  },
  incoming(ctx, out, t) {
    // A shell whistles down for half a second: it bursts as this ends.
    voice(ctx, out, t, { path: [[0, 2300], [0.5, 950]], gain: 0.08, attack: 0.3, dur: 0.52, release: 0.03 });
  },
  gun(ctx, out, t, v) {
    // The gun of a tank.
    const pitch = 0.94 + v(1) * 0.12;
    burst(ctx, out, t, { type: "highpass", freq: 1200, gain: 0.7, attack: 0.001, decay: 0.05 });
    burst(ctx, out, t, { type: "bandpass", freq: 520 * pitch, q: 0.6, gain: 0.8, attack: 0.001, decay: 0.12 });
    tone(ctx, out, t, { from: 140 * pitch, to: 45, glide: 0.12, gain: 0.6, decay: 0.25 });
    burst(ctx, out, t + 0.03, { type: "lowpass", freq: 1500, sweepTo: 400, gain: 0.25, attack: 0.03, decay: 0.45 });
  },

  // ---- it lands
  hit(ctx, out, t, v) {
    // Steel on a shield: the thump for a large loudspeaker, a blow in the middle for a small one, and the ring of the shield.
    const pitch = 0.92 + v(1) * 0.16;
    tone(ctx, out, t, { from: 170 * pitch, to: 52, glide: 0.18, gain: 0.38, decay: 0.22 });
    tone(ctx, out, t, { type: "triangle", from: 460 * pitch, to: 270, glide: 0.07, gain: 0.6, decay: 0.11 });
    burst(ctx, out, t, { type: "bandpass", freq: 1700 + v(2) * 500, q: 0.7, gain: 0.75, attack: 0.001, decay: 0.06 });
    burst(ctx, out, t, { type: "bandpass", freq: 800, q: 0.8, gain: 0.5, decay: 0.09 });
    ring(ctx, out, t + 0.004, 0.2, pitch * (0.94 + v(3) * 0.14));
  },
  bite(ctx, out, t, v) {
    // Jaws that snap shut.
    knock(ctx, out, t, 0.6, 0.6 + v(1) * 0.08);
    knock(ctx, out, t + 0.03, 0.4, 0.75 + v(2) * 0.08);
    burst(ctx, out, t, { type: "bandpass", freq: 1500, q: 0.8, gain: 0.4, attack: 0.001, decay: 0.05 });
  },
  splinter(ctx, out, t, v) {
    // Wood that breaks: an engine, a tower, an Ent.
    const pitch = 0.9 + v(7) * 0.2;
    tone(ctx, out, t, { from: 150 * pitch, to: 60, glide: 0.14, gain: 0.3, decay: 0.18 });
    tone(ctx, out, t, { type: "triangle", from: 420 * pitch, to: 260, glide: 0.06, gain: 0.6, decay: 0.1 });
    [0, 0.02, 0.05, 0.09, 0.15].forEach((later, i) => burst(ctx, out, t + later, { type: "bandpass", freq: 1000 + v(i) * 1700, q: 2.5, gain: 0.9 * Math.pow(0.78, i), attack: 0.001, decay: 0.028 }));
    burst(ctx, out, t, { type: "bandpass", freq: 800, q: 0.8, gain: 0.6, decay: 0.08 });
  },
  struck(ctx, out, t, v) {
    // A bullet that finds its man.
    const pitch = 0.9 + v(2) * 0.2;
    tone(ctx, out, t, { from: 160 * pitch, to: 60, glide: 0.12, gain: 0.3, decay: 0.16 });
    tone(ctx, out, t, { type: "triangle", from: 430 * pitch, to: 260, glide: 0.06, gain: 0.6, decay: 0.1 });
    burst(ctx, out, t, { type: "bandpass", freq: 950 + v(1) * 250, q: 0.8, gain: 0.9, attack: 0.001, decay: 0.08 });
    burst(ctx, out, t, { type: "bandpass", freq: 2600, q: 1, gain: 0.45, attack: 0.001, decay: 0.03 });
  },
  clang(ctx, out, t, v) {
    // Steel plate that is hit: a tank.
    tone(ctx, out, t, { from: 180, to: 70, glide: 0.1, gain: 0.3, decay: 0.16 });
    burst(ctx, out, t, { type: "bandpass", freq: 2100, q: 0.8, gain: 0.6, attack: 0.001, decay: 0.035 });
    burst(ctx, out, t, { type: "bandpass", freq: 760, q: 0.8, gain: 0.45, decay: 0.07 });
    ring(ctx, out, t + 0.003, 0.22, 1.3 + v(1) * 0.2, 2.4);
  },
  crash(ctx, out, t, v) {
    // A rock comes down.
    tone(ctx, out, t, { from: 120, to: 40, glide: 0.2, gain: 0.5, decay: 0.3 });
    burst(ctx, out, t, { type: "lowpass", freq: 2200, sweepTo: 300, gain: 0.55, attack: 0.002, decay: 0.28 });
    burst(ctx, out, t, { type: "bandpass", freq: 800 + v(1) * 150, q: 0.6, gain: 0.7, attack: 0.001, decay: 0.12 });
    debris(ctx, out, t + 0.1, v, 7, 0.1, 0.4);
  },
  blast(ctx, out, t, v) {
    // A shell bursts, and earth comes down.
    burst(ctx, out, t, { type: "lowpass", freq: 2600, sweepTo: 220, gain: 0.55, attack: 0.003, decay: 0.5 });
    burst(ctx, out, t, { type: "bandpass", freq: 850, q: 0.6, gain: 0.52, attack: 0.002, decay: 0.14 });
    tone(ctx, out, t, { from: 115, to: 38, glide: 0.3, gain: 0.42, decay: 0.42 });
    debris(ctx, out, t + 0.18, v, 6, 0.07, 0.5);
  },
  thunder(ctx, out, t, v) {
    // Lightning strikes.
    burst(ctx, out, t, { type: "highpass", freq: 1800, gain: 0.6, attack: 0.001, decay: 0.04 });
    burst(ctx, out, t, { type: "bandpass", freq: 900 + v(1) * 200, q: 0.6, gain: 0.7, attack: 0.001, decay: 0.13 });
    burst(ctx, out, t + 0.02, { type: "lowpass", freq: 1600, sweepTo: 150, gain: 0.5, attack: 0.01, decay: 0.7 });
    tone(ctx, out, t, { from: 90, to: 40, glide: 0.3, gain: 0.4, decay: 0.4 });
  },
  miss(ctx, out, t, v) {
    // It cuts the air, and sticks in the ground beside its target.
    burst(ctx, out, t, { type: "bandpass", freq: 520, sweepTo: 2800, q: 2, gain: 0.85, attack: 0.07, decay: 0.16 });
    tone(ctx, out, t + 0.2, { type: "triangle", from: 330 + v(1) * 60, to: 210, gain: 0.3, decay: 0.05 });
    burst(ctx, out, t + 0.2, { type: "bandpass", freq: 1250, q: 1, gain: 0.3, decay: 0.035 });
  },
  whizz(ctx, out, t, v) {
    // A bullet goes by, and off a stone.
    burst(ctx, out, t, { type: "bandpass", freq: 4200, sweepTo: 1500, q: 3, gain: 0.65, attack: 0.02, decay: 0.09 });
    const hz = 2300 + v(1) * 700;
    voice(ctx, out, t + 0.09, { path: [[0, hz], [0.2, hz * 0.55]], gain: 0.08, attack: 0.004, dur: 0.22, release: 0.18 });
  },
  thud(ctx, out, t) {
    // A rock that comes down beside its target, in soft ground.
    low(ctx, out, t, { from: 110, to: 45, glide: 0.16, gain: 0.4, decay: 0.22 }, 0.9);
    burst(ctx, out, t, { type: "lowpass", freq: 900, gain: 0.4, decay: 0.15 });
    burst(ctx, out, t, { type: "bandpass", freq: 700, q: 0.8, gain: 0.7, decay: 0.1 });
  },
  cover(ctx, out, t, v) {
    // Arrows thudding into the ground around the target: it ducks into cover.
    burst(ctx, out, t, { type: "bandpass", freq: 700, q: 1.5, gain: 0.4, attack: 0.05, decay: 0.16, sweepTo: 2000 });
    for (let i = 0; i < 3; i++) {
      const at = t + 0.12 + i * 0.07;
      tone(ctx, out, at, { from: 240 - i * 30, to: 120, gain: 0.25, decay: 0.07 });
      tone(ctx, out, at, { type: "triangle", from: 400 - i * 40 + v(i) * 30, to: 250, gain: 0.3, decay: 0.05 });
      burst(ctx, out, at, { type: "bandpass", freq: 1250, q: 1, gain: 0.26, decay: 0.03 });
    }
  },
  spatter(ctx, out, t, v) {
    // Bullets that kick up the earth around the target: it goes to ground.
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.055 + v(i) * 0.012;
      burst(ctx, out, at, { type: "bandpass", freq: 1300 + v(i + 4) * 1200, q: 1, gain: 0.5, attack: 0.001, decay: 0.04 });
      burst(ctx, out, at, { type: "lowpass", freq: 500, gain: 0.2, decay: 0.05 });
    }
    const hz = 2500 + v(9) * 500;
    voice(ctx, out, t + 0.12, { path: [[0, hz], [0.2, hz * 0.6]], gain: 0.06, attack: 0.004, dur: 0.22, release: 0.18 });
  },
};

// Notes: D3 146.83, E3 164.81, A3 220, B3 246.94, D4 293.66, E4 329.63, F4 349.23, F#4 369.99, G4 392, A4 440, B4 493.88, C5 523.25, D5 587.33, E5 659.25.
const CALLS: Record<World, Record<Signal, Recipe>> = {
  // Horn and war drum.
  middleEarth: {
    round(ctx, out, t) {
      // A new round: two strokes of the war drum and a low horn.
      warDrum(ctx, out, t, 0.66);
      warDrum(ctx, out, t + 0.34, 0.46, 1.06);
      brass(ctx, out, t + 0.34, 146.83, 0.8, 0.16, 0.8);
      brass(ctx, out, t + 0.34, 293.66, 0.8, 0.05, 0.8);
    },
    reinforce(ctx, out, t) {
      // Fresh troops: a short rising call.
      brass(ctx, out, t, 220, 0.16, 0.14);
      brass(ctx, out, t + 0.17, 293.66, 0.16, 0.15);
      brass(ctx, out, t + 0.34, 369.99, 0.4, 0.16);
    },
    capture(ctx, out, t) {
      // A horn call: the banner is up on its second note (0.24 s in).
      brass(ctx, out, t, 293.66, 0.22, 0.2);
      brass(ctx, out, t + 0.24, 440, 0.55, 0.22);
      warDrum(ctx, out, t + 0.24, 0.35);
    },
    victory(ctx, out, t) {
      warDrum(ctx, out, t, 0.62);
      brass(ctx, out, t, 293.66, 0.2, 0.18);
      brass(ctx, out, t + 0.22, 369.99, 0.2, 0.18);
      brass(ctx, out, t + 0.44, 440, 0.2, 0.19);
      warDrum(ctx, out, t + 0.66, 0.62);
      brass(ctx, out, t + 0.66, 587.33, 1.1, 0.22);
      brass(ctx, out, t + 0.66, 440, 1.1, 0.12);
    },
    defeat(ctx, out, t) {
      warDrum(ctx, out, t, 0.54, 0.85);
      brass(ctx, out, t, 220, 0.5, 0.16, 0.9);
      brass(ctx, out, t + 0.55, 207.65, 0.5, 0.15, 0.9);
      warDrum(ctx, out, t + 1.1, 0.5, 0.8);
      brass(ctx, out, t + 1.1, 146.83, 1.3, 0.17, 0.8);
      brass(ctx, out, t + 1.1, 293.66, 1.3, 0.06, 0.8);
    },
    fall(ctx, out, t) {
      // A unit is beaten: one stroke of the war drum, and a low note that sinks.
      warDrum(ctx, out, t, 0.4, 0.8);
      tone(ctx, out, t + 0.04, { type: "triangle", from: 220, to: 110, glide: 0.7, gain: 0.12, attack: 0.05, decay: 0.8 });
    },
    yourMove(ctx, out, t) {
      // It is your move: two notes on a harp, a fourth up, in the key of the music.
      pluck(ctx, out, t, 392, 0.2);
      pluck(ctx, out, t + 0.16, 523.25, 0.2);
    },
  },
  // The cornu of the legions and a hand drum: calls of fourths and fifths, as its music has no thirds.
  roman: {
    round(ctx, out, t) {
      handDrum(ctx, out, t, 0.75);
      handDrum(ctx, out, t + 0.22, 0.5, 1.12);
      handDrum(ctx, out, t + 0.44, 0.65);
      brass(ctx, out, t + 0.44, 164.81, 0.75, 0.15, 0.9);
      brass(ctx, out, t + 0.44, 246.94, 0.75, 0.09, 0.9);
    },
    reinforce(ctx, out, t) {
      brass(ctx, out, t, 246.94, 0.13, 0.14, 1.2);
      brass(ctx, out, t + 0.14, 246.94, 0.13, 0.14, 1.2);
      brass(ctx, out, t + 0.28, 329.63, 0.45, 0.16, 1.2);
    },
    capture(ctx, out, t) {
      // Short, and long on the second note (0.24 s in), a fifth up.
      brass(ctx, out, t, 329.63, 0.1, 0.18, 1.2);
      brass(ctx, out, t + 0.12, 329.63, 0.1, 0.18, 1.2);
      brass(ctx, out, t + 0.24, 493.88, 0.55, 0.2, 1.2);
      handDrum(ctx, out, t + 0.24, 0.45);
    },
    victory(ctx, out, t) {
      handDrum(ctx, out, t, 0.7);
      brass(ctx, out, t, 329.63, 0.3, 0.17, 1.2);
      brass(ctx, out, t + 0.33, 493.88, 0.14, 0.17, 1.2);
      brass(ctx, out, t + 0.5, 493.88, 0.14, 0.17, 1.2);
      handDrum(ctx, out, t + 0.5, 0.45, 1.12);
      handDrum(ctx, out, t + 0.66, 0.7);
      brass(ctx, out, t + 0.66, 659.25, 1.1, 0.2, 1.1);
      brass(ctx, out, t + 0.66, 493.88, 1.1, 0.11, 1.1);
      brass(ctx, out, t + 0.66, 329.63, 1.1, 0.08, 1.1);
    },
    defeat(ctx, out, t) {
      handDrum(ctx, out, t, 0.55, 0.85);
      brass(ctx, out, t, 246.94, 0.5, 0.16, 0.9);
      brass(ctx, out, t + 0.55, 220, 0.5, 0.15, 0.9);
      handDrum(ctx, out, t + 1.1, 0.5, 0.8);
      brass(ctx, out, t + 1.1, 164.81, 1.3, 0.17, 0.8);
      brass(ctx, out, t + 1.1, 246.94, 1.3, 0.07, 0.8);
    },
    fall(ctx, out, t) {
      handDrum(ctx, out, t, 0.5, 0.8);
      tone(ctx, out, t + 0.04, { type: "triangle", from: 246.94, to: 123.47, glide: 0.7, gain: 0.12, attack: 0.05, decay: 0.8 });
    },
    yourMove(ctx, out, t) {
      // A lyre: a fourth up, as its song begins.
      pluck(ctx, out, t, 329.63, 0.2, 1.5);
      pluck(ctx, out, t + 0.16, 440, 0.2, 1.5);
    },
  },
  // Whistle and snare, and the brass of its march, in D minor. No horn of an older age, no war drum.
  ww2: {
    round(ctx, out, t) {
      // A roll on the snare, and an officer's whistle.
      roll(ctx, out, t, 0.34, 0.65);
      bassDrum(ctx, out, t + 0.34, 0.65);
      whistle(ctx, out, t + 0.4, 0.5, 0.08);
    },
    reinforce(ctx, out, t) {
      // Fresh troops: the snare, and two notes of the brass.
      snare(ctx, out, t, 0.35);
      snare(ctx, out, t + 0.09, 0.25);
      snare(ctx, out, t + 0.18, 0.4);
      brass(ctx, out, t + 0.18, 293.66, 0.14, 0.14, 1.1);
      brass(ctx, out, t + 0.34, 440, 0.4, 0.16, 1.1);
    },
    capture(ctx, out, t) {
      // A short pip of the whistle, and the brass as the marker is up (0.24 s in).
      whistle(ctx, out, t, 0.16, 0.06);
      snare(ctx, out, t + 0.16, 0.3);
      brass(ctx, out, t + 0.24, 293.66, 0.55, 0.17, 1.1);
      brass(ctx, out, t + 0.24, 440, 0.55, 0.15, 1.1);
      bassDrum(ctx, out, t + 0.24, 0.45);
    },
    victory(ctx, out, t) {
      roll(ctx, out, t, 0.6, 0.4);
      brass(ctx, out, t, 440, 0.26, 0.17, 1.1);
      brass(ctx, out, t + 0.3, 293.66, 0.12, 0.16, 1.1);
      brass(ctx, out, t + 0.45, 349.23, 0.12, 0.16, 1.1);
      bassDrum(ctx, out, t + 0.66, 0.65);
      brass(ctx, out, t + 0.66, 587.33, 1.1, 0.2, 1.1);
      brass(ctx, out, t + 0.66, 440, 1.1, 0.12, 1.1);
      brass(ctx, out, t + 0.66, 369.99, 1.1, 0.07, 1.1);
    },
    defeat(ctx, out, t) {
      bassDrum(ctx, out, t, 0.55);
      brass(ctx, out, t, 440, 0.5, 0.15, 0.9);
      snare(ctx, out, t + 0.4, 0.2);
      brass(ctx, out, t + 0.55, 349.23, 0.5, 0.15, 0.9);
      snare(ctx, out, t + 0.95, 0.2);
      bassDrum(ctx, out, t + 1.1, 0.5);
      brass(ctx, out, t + 1.1, 293.66, 1.3, 0.17, 0.8);
      brass(ctx, out, t + 1.1, 146.83, 1.3, 0.08, 1);
    },
    fall(ctx, out, t) {
      bassDrum(ctx, out, t, 0.5);
      snare(ctx, out, t + 0.02, 0.3);
    },
    yourMove(ctx, out, t) {
      // The low strings of its march, plucked: a fifth up.
      pluck(ctx, out, t, 293.66, 0.22, 0.8);
      pluck(ctx, out, t + 0.16, 440, 0.2, 0.8);
    },
  },
};

const isSignal = (name: Sfx): name is Signal => (SIGNALS as readonly string[]).includes(name);

/**
 * Draw one sound into `out`, starting at time t (seconds on the context's clock).
 * `variant` is a number that changes with every time it is played; `world` only tells the calls and drums apart.
 */
export function renderSfx(ctx: BaseAudioContext, out: AudioNode, name: Sfx, t: number, variant = 0, world: World = "middleEarth") {
  (isSignal(name) ? CALLS[world][name] : SOUNDS[name])(ctx, out, t, scatter(variant));
}
