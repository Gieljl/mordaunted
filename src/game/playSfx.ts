// Playing a sound of the game on this device.

import { sfxOutput } from "./audio";
import { type Sfx, renderSfx } from "./sounds";
import { theWorld } from "./world";

let variant = 0;

function render(ctx: AudioContext, to: AudioNode, name: Sfx, delay: number, level: number) {
  let out = to;
  if (level !== 1) {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(out);
    out = g;
  }
  renderSfx(ctx, out, name, ctx.currentTime + 0.01 + Math.max(0, delay), variant++, theWorld());
}

/**
 * Play a sound now (or after `delay` seconds), if effects are on and sound is allowed.
 * `level` is how loud it is beside its usual level (1).
 */
export function playSfx(name: Sfx, delay = 0, level = 1) {
  const live = sfxOutput();
  if (live) render(live.ctx, live.out, name, delay, level);
}

/** How fast sounds that are cut off die away (seconds): no click, and gone before the next thing is heard. */
const CUT = 0.04;

/** Sounds that belong together and can be cut off together, also the ones still to come. */
export interface Sounding {
  play(name: Sfx, delay?: number, level?: number): void;
  /** What it shows is off the screen: nothing more of it is heard. */
  stop(): void;
}

/** The sounds of something that may leave the screen before it has played out, such as an order looked back at in History. */
export function sounding(): Sounding {
  let to: GainNode | null = null;
  return {
    play(name, delay = 0, level = 1) {
      const live = sfxOutput();
      if (!live) return;
      if (!to) {
        to = live.ctx.createGain();
        to.connect(live.out);
      }
      render(live.ctx, to, name, delay, level);
    },
    stop() {
      if (!to) return;
      const was = to;
      to = null;
      const now = was.context.currentTime;
      was.gain.setValueAtTime(1, now);
      was.gain.linearRampToValueAtTime(0, now + CUT);
      window.setTimeout(() => was.disconnect(), CUT * 1000 + 100);
    },
  };
}
