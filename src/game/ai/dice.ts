// The engine rolls its dice with mulberry32 on state.seed. These seeds make
// the next rolls come out a set way, so the computer can weigh an attack's
// hit and its miss separately, with the real odds, without knowing the dice.

import { DIE } from "../engine/data";

function rolls(seed: number, n: number): number[] {
  let a = seed | 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out.push(Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * DIE));
  }
  return out;
}

function find(test: (r: number[]) => boolean, n: number): number {
  for (let seed = 1; seed < 10_000_000; seed++) if (test(rolls(seed, n))) return seed;
  throw new Error("No seed found.");
}

/** First roll a 0: always a hit. */
export const HIT_SEED = find((r) => r[0] === 0, 1);

const missSeeds: number[] = [];
/** The most rolls a miss seed covers: beyond it the later rolls of a Blast at a crowded hex come as they come. */
const MISS_MAX = 10;
/**
 * The first n rolls all miss, as every defence is at least 4: 1s for up to 6
 * rolls, beyond that anything from 1 to 3 (all 1s would take too long to
 * find). A Blast rolls a die at every unit on its hex, and under the
 * Stalingrad rule routed units crowd a hex: only the first MISS_MAX are sure misses.
 */
export function missSeed(n: number): number {
  const k = Math.min(n, MISS_MAX);
  return (missSeeds[k] ??= find((r) => r.every((x) => (k <= 6 ? x === 1 : x >= 1 && x <= 3)), k));
}
