/** A gap between two actions longer than this was a break, not thinking: it counts for this much. */
export const BREAK_MS = 5 * 60_000;

/**
 * Playing time in ms, from when a battle began and when each action was
 * given: the gaps between them added up, each at most BREAK_MS. Null when
 * the battle has no times (saved before they were kept).
 */
export function playingTime(saved: { startedAt?: number; times?: number[] }): number | null {
  if (!saved.startedAt || !saved.times?.length) return null;
  let total = 0;
  let last = saved.startedAt;
  for (const t of saved.times) {
    total += Math.min(Math.max(0, t - last), BREAK_MS);
    last = t;
  }
  return total;
}

/** Playing time in words, as the end of a battle shows it: "47 minutes of play". */
export function playingTimeText(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "under a minute of play";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} of play`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min of play`;
}
