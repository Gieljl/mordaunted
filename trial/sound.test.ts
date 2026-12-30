// The sounds of the game, measured: part of `yarn test:browser`. Nobody has to listen to know that a blow is heard on a
// phone, or that a card is not as loud as a fanfare: every sound is drawn in Chrome without a loudspeaker and measured
// (loudness.mjs says how), as style.test.ts works out the contrast of every colour.
//
// A new sound comes under these bounds by itself: its name is read from sounds.ts.
import type { Browser, Page } from "playwright-core";
import { launch } from "./browser.mjs";
import { type Measured, WORLDS, measure, soundNames, soundPage } from "./loudness.mjs";

/** No sound is softer than this (LUFS over its loudest 0.4 s, at the level effects have by themselves), and none louder. */
const SOFTEST = -39;
const LOUDEST = -13;
/** The loudspeaker of a phone takes at most this much (dB) of any sound: more, and a player with a phone in the hand misses it. */
const PHONE_TAKES = 8;
/** Nothing comes nearer to the loudest a device can make than this (dB): above it a sound is cut off, which is heard as a crack. */
const HEADROOM = -0.5;
/** What a player hears most often, each time in another shape. */
const VARIED = ["hit", "struck", "march", "dieBounce", "dieRest", "bow", "shot", "deal", "miss"];

let browser: Browser;
let page: Page;
let names: { all: string[]; signals: string[] };
/** Every sound, and the calls in each world. */
let sounds: { name: string; world: string; found: Measured }[];

beforeAll(async () => {
  browser = await launch();
  page = await soundPage(browser);
  names = await soundNames(page);
  const jobs = names.all.flatMap((name) => (names.signals.includes(name) ? WORLDS : ["middleEarth"]).map((world) => ({ name, world, cues: [[name]] as [string][] })));
  const found = await measure(page, jobs);
  sounds = jobs.map(({ name, world }, i) => ({ name, world, found: found[i] }));
});
afterAll(() => browser?.close());

const label = (s: { name: string; world: string }) => (names.signals.includes(s.name) ? `${s.name} in ${s.world}` : s.name);

describe("every sound of the game", () => {
  it("is there to measure", () => {
    expect(names.all.length).toBeGreaterThan(40);
    expect(sounds.filter((s) => s.found.length <= 0).map(label)).toEqual([]);
  });

  it("is loud enough to hear and no louder than the fanfare", () => {
    expect(sounds.filter((s) => s.found.loud < SOFTEST || s.found.loud > LOUDEST).map((s) => `${label(s)}: ${s.found.loud.toFixed(1)} LUFS`)).toEqual([]);
  });

  it("is heard on a phone: its small loudspeaker takes little of it", () => {
    expect(sounds.filter((s) => s.found.loud - s.found.phone > PHONE_TAKES).map((s) => `${label(s)}: a phone takes ${(s.found.loud - s.found.phone).toFixed(1)} dB`)).toEqual([]);
    expect(sounds.filter((s) => s.found.phone < SOFTEST - 1).map((s) => `${label(s)}: ${s.found.phone.toFixed(1)} LUFS on a phone`)).toEqual([]);
  });

  it("is never cut off", () => {
    expect(sounds.filter((s) => s.found.peak > HEADROOM).map((s) => `${label(s)}: ${s.found.peak.toFixed(1)} dB`)).toEqual([]);
  });

  it("is over within three seconds", () => {
    expect(sounds.filter((s) => s.found.length > 3).map((s) => `${label(s)}: ${s.found.length.toFixed(1)} s`)).toEqual([]);
  });
});

describe("the sounds beside each other", () => {
  const loud = (name: string, world = "middleEarth") => sounds.find((s) => s.name === name && s.world === world)!.found;

  it("a blow is louder than a card, and a fanfare than a blow, also on a phone", () => {
    for (const of of ["loud", "phone"] as const) {
      for (const world of WORLDS) {
        for (const blow of ["hit", "struck", "crash", "blast"]) {
          for (const card of ["deal", "flip", "pick", "dieBounce"]) expect(loud(blow)[of], `${blow} and ${card} (${of})`).toBeGreaterThan(loud(card)[of] + 3);
          expect(loud("victory", world)[of], `victory in ${world} and ${blow} (${of})`).toBeGreaterThan(loud(blow)[of] + 3);
        }
      }
    }
  });

  it("the calls of each world are its own, and as loud as each other's", async () => {
    const jobs = names.signals.flatMap((name) => WORLDS.map((world, i) => ({ cues: [[name]] as [string][], world, ...(i ? { versus: -1 } : {}) })));
    // Each world beside Middle-earth's: the job three or six places back in the list.
    jobs.forEach((job, i) => "versus" in job && (job.versus = i - (i % WORLDS.length)));
    const found = await measure(page, jobs);
    names.signals.forEach((name, n) => {
      const [first, ...others] = WORLDS.map((_, i) => found[n * WORLDS.length + i]);
      for (const other of others) {
        expect(other.differs, name).toBeGreaterThan(0.5);
        expect(Math.abs(other.loud - first.loud), name).toBeLessThan(3);
      }
    });
  });

  it("what is heard often has a shape of its own every time, about as loud", async () => {
    const jobs = VARIED.flatMap((name) => [0, 1, 2].map((variant) => ({ cues: [[name]] as [string][], variant, ...(variant ? { versus: -1 } : {}) })));
    jobs.forEach((job, i) => "versus" in job && (job.versus = i - 1));
    const found = await measure(page, jobs);
    VARIED.forEach((name, n) => {
      const [a, b, c] = [0, 1, 2].map((i) => found[n * 3 + i]);
      expect(b.differs, name).toBeGreaterThan(0.05);
      expect(c.differs, name).toBeGreaterThan(0.05);
      expect(Math.max(a.loud, b.loud, c.loud) - Math.min(a.loud, b.loud, c.loud), name).toBeLessThan(3);
    });
  });
});
