// Playing a sound of the game on this device.

import { sfxOutput } from "./audio";
import { type Sfx, renderSfx } from "./sounds";
import { theWorld } from "./world";

let variant = 0;

/**
 * Play a sound now (or after `delay` seconds), if effects are on and sound is allowed.
 * `level` is how loud it is beside its usual level (1).
 */
export function playSfx(name: Sfx, delay = 0, level = 1) {
  const live = sfxOutput();
  if (!live) return;
  const { ctx } = live;
  let out: AudioNode = live.out;
  if (level !== 1) {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(out);
    out = g;
  }
  renderSfx(ctx, out, name, ctx.currentTime + 0.01 + Math.max(0, delay), variant++, theWorld());
}
