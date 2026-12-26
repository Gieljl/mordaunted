import type { LogEntry } from "./engine";

/** A log keeps this many of its last lines. */
export const LOG_LINES = 200;

const same = (a?: LogEntry, b?: LogEntry) => a?.round === b?.round && a?.side === b?.side && a?.text === b?.text;

/** The lines of `next` that came after `prev`. */
export function newLines(prev: LogEntry[], next: LogEntry[]): LogEntry[] {
  // Up to 200 lines a log is whole. After that it lets the oldest go, and its length alone does not say.
  if (next.length < LOG_LINES) return next.slice(prev.length);
  for (let k = 0; k < next.length; k++) {
    const n = Math.min(8, prev.length, next.length - k);
    let i = 1;
    while (i <= n && same(prev[prev.length - i], next[next.length - k - i])) i++;
    if (i > n) return next.slice(next.length - k);
  }
  return next;
}
