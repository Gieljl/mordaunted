// Figures for the statistics page of the trial version: battles nobody played,
// the same ones every day, put through the server's own summary.
import { SCENARIOS } from "../src/game/engine/data";
import { type GameRecord, type StatsSummary, summarize } from "../server/src/stats";

const DAY = 24 * 60 * 60 * 1000;
/** Country codes, each as often as players come from there. */
const FROM = "NL NL NL NL NL NL NL NL NL US US US US DE DE DE GB GB GB BE BE FR FR CA SE PL ES IT AU DK BR FI".split(" ");

export function exampleStats(now: number): StatsSummary {
  let seed = 11;
  /** A whole number below `n` (mulberry32). */
  const pick = (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
  const battle = (day: number, i: number): GameRecord => {
    const mode = (["online", "ai", "ai", "ai", "hotseat", "tutorial"] as const)[pick(6)];
    const online = mode === "online";
    // From the beginning of the day, so that none begins after now.
    const at = Math.min(now, Date.parse(new Date(now - day * DAY).toISOString().slice(0, 10)) + pick(DAY));
    const over = pick(3) > 0;
    const playMs = (12 + pick(40)) * 60_000;
    return {
      id: `trial-${day}-${i}`,
      mode,
      clock: online ? (pick(2) ? "async" : "realtime") : null,
      level: mode === "ai" ? ["recruit", "veteran", "commander"][pick(3)] : null,
      scenario: SCENARIOS[pick(SCENARIOS.length)].id,
      createdAt: at,
      startedAt: online && !pick(5) ? null : at,
      endedAt: over ? at + playMs : null,
      rounds: 3 + pick(7),
      playMs: over ? playMs : null,
      winner: over ? (pick(2) as 0 | 1) : null,
      playerSide: mode === "ai" ? (pick(2) as 0 | 1) : null,
      endedBy: over ? "victory" : null,
      // Before a certain day the countries were not recorded.
      country: day > 24 ? null : FROM[pick(FROM.length)],
      guestCountry: online && day <= 24 ? FROM[pick(FROM.length)] : null,
    };
  };
  const rows = Array.from({ length: 40 }, (_, day) => Array.from({ length: pick(9) + (day < 6 ? 8 : 1) }, (_, i) => battle(day, i))).flat();
  return { ...summarize(rows, now), errors: [] };
}
