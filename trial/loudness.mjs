// How loud each sound of the game is, and how much of it the loudspeaker of a phone makes. Nobody has to listen for
// it: every sound is drawn in Chrome without a loudspeaker (an OfflineAudioContext), through the limiter of the game
// at the level effects have when a player changes nothing, and then measured.
//
// - Loudness as broadcasters measure it (ITU-R BS.1770: the K-weighting, which counts what the ear hears best), over
//   the loudest 0.4 s of the sound, in LUFS. A short sound is softer by it than a long one of the same height, as it
//   is to the ear.
// - A phone: the same after a filter that takes away what a small loudspeaker cannot make, everything below 350 Hz
//   (24 dB per octave). What a sound loses by it is what a player with a phone in the hand misses of it.
//
// trial/sound.test.ts keeps every sound within bounds with it. To see the figures: `node trial/loudness.mjs`.
import path from "node:path";
import { build } from "vite";
import { launch } from "./browser.mjs";

const REPO = path.resolve(import.meta.dirname, "..");

/** The level of the effects when the player changes nothing (DEFAULTS in audio.ts). */
export const SFX_LEVEL = 0.8;

/** The sounds of the game as one script: it puts them in `Sounds` on the page. */
export async function soundScript() {
  // React comes along with the settings of the sound (audio.ts), and asks which kind of build it is in.
  const out = await build({ configFile: false, logLevel: "error", root: REPO, define: { "process.env.NODE_ENV": '"production"' }, build: { write: false, minify: false, lib: { entry: path.join(REPO, "trial/soundBench.ts"), formats: ["iife"], name: "Sounds" } } });
  return (Array.isArray(out) ? out : [out]).flatMap((o) => o.output)[0].code;
}

/**
 * A page that can draw and measure the sounds.
 * @param {import("playwright-core").Browser} browser
 */
export async function soundPage(browser) {
  const page = await browser.newPage();
  // An address of its own, answered here: the settings of the sound are kept on the device, which a page without one may not do.
  await page.route("http://sounds.invalid/", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Sounds</title>" }));
  await page.goto("http://sounds.invalid/");
  await page.addScriptTag({ content: await soundScript() });
  return page;
}

/**
 * @typedef {object} Job what to draw: one sound, or a few at their moments
 * @property {[name: string, at?: number, level?: number][]} cues
 * @property {number} [variant]
 * @property {string} [world]
 * @property {number} [versus] the place in the list of another job: how much this one differs from it
 *
 * @typedef {object} Measured
 * @property {number} peak the highest sample, in dB under full scale
 * @property {number} loud LUFS over the loudest 0.4 s
 * @property {number} phone the same as a phone makes it
 * @property {number} length seconds until it has died away (60 dB under its peak)
 * @property {number} [differs] 0 when it is the same as `versus`, about 1 when it has nothing in common with it
 */

/**
 * Draws and measures each job, in the page.
 * @param {import("playwright-core").Page} page
 * @param {Job[]} jobs
 * @returns {Promise<Measured[]>}
 */
export const measure = (page, jobs) =>
  page.evaluate(
    async ([jobs, level]) => {
      const RATE = 48000;
      const SECONDS = 3.6;
      /** One second-order filter over the samples. */
      const filter = (x, [b0, b1, b2, a1, a2]) => {
        const y = new Float64Array(x.length);
        let [x1, x2, y1, y2] = [0, 0, 0, 0];
        for (let i = 0; i < x.length; i++) {
          const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
          [x2, x1, y2, y1] = [x1, x[i], y1, v];
          y[i] = v;
        }
        return y;
      };
      // BS.1770 at 48 kHz: a shelf for the head, and a high-pass.
      const K = [
        [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
        [1, -2, 1, -1.99004745483398, 0.99007225036621],
      ];
      const highPass = (hz, q) => {
        const w = (2 * Math.PI * hz) / RATE;
        const [cos, alpha] = [Math.cos(w), Math.sin(w) / (2 * q)];
        const a0 = 1 + alpha;
        return [(1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
      };
      // A small loudspeaker: fourth order (Butterworth) at 350 Hz.
      const PHONE = [highPass(350, 0.5412), highPass(350, 1.3066)];
      const through = (x, filters) => filters.reduce(filter, x);
      const loudness = (x) => {
        const k = through(x, K);
        const [win, hop] = [RATE * 0.4, RATE * 0.05];
        const sums = new Float64Array(k.length + 1);
        for (let i = 0; i < k.length; i++) sums[i + 1] = sums[i] + k[i] * k[i];
        let most = 0;
        for (let from = 0; from + win <= k.length; from += hop) most = Math.max(most, (sums[from + win] - sums[from]) / win);
        return -0.691 + 10 * Math.log10(most || 1e-12);
      };
      const drawn = [];
      const out = [];
      for (const job of jobs) {
        const ctx = new OfflineAudioContext(1, RATE * SECONDS, RATE);
        const mix = Sounds.mixer(ctx);
        mix.sfx.gain.value = level;
        for (const [name, at = 0, loud = 1] of job.cues) {
          const g = ctx.createGain();
          g.gain.value = loud;
          g.connect(mix.sfx);
          Sounds.renderSfx(ctx, g, name, 0.4 + at, job.variant ?? 0, job.world ?? "middleEarth");
        }
        const x = (await ctx.startRendering()).getChannelData(0);
        drawn.push(x);
        let [peak, last] = [0, 0];
        for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
        for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak / 1000) last = i;
        const m = { peak: 20 * Math.log10(peak || 1e-6), loud: loudness(x), phone: loudness(through(x, PHONE)), length: last / RATE - 0.4 };
        if (job.versus !== undefined) {
          const y = drawn[job.versus];
          let [diff, own] = [0, 0];
          for (let i = 0; i < x.length; i++) {
            diff += (x[i] - y[i]) ** 2;
            own += x[i] ** 2 + y[i] ** 2;
          }
          m.differs = Math.sqrt(diff / (own || 1));
        }
        out.push(m);
      }
      return out;
    },
    [jobs, SFX_LEVEL],
  );

/** The names of every sound, and of the calls each world has its own of. */
export const soundNames = (page) => page.evaluate(() => ({ all: [...Sounds.SFX], signals: [...Sounds.SIGNALS] }));

export const WORLDS = ["middleEarth", "roman", "ww2"];

// `node trial/loudness.mjs [name…]`: the figures of every sound (or of those named), in each world where they differ.
if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const browser = await launch();
  const page = await soundPage(browser);
  page.on("pageerror", (e) => console.error(e.message));
  const { all, signals } = await soundNames(page);
  const only = process.argv.slice(2);
  const jobs = all
    .filter((name) => !only.length || only.includes(name))
    .flatMap((name) => (signals.includes(name) ? WORLDS : ["middleEarth"]).map((world) => ({ label: signals.includes(name) ? `${name} (${world})` : name, cues: [[name]], world })));
  const found = await measure(page, jobs);
  console.log(`${"".padEnd(26)}${["peak", "LUFS", "phone", "loses", "length"].map((h) => h.padStart(8)).join("")}`);
  found.forEach((m, i) => console.log(`${jobs[i].label.padEnd(26)}${[m.peak, m.loud, m.phone, m.loud - m.phone, m.length].map((n) => n.toFixed(n === m.length ? 2 : 1).padStart(8)).join("")}`));
  await browser.close();
}
