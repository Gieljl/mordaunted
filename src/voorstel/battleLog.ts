// The battle log as rows to scan: who, what, and how it ended. The engine keeps its log as sentences;
// this reads them back, and a sentence it does not know stays whole.
import { CARD_TYPES, CardType, Side, SIDES, cardDef } from "../game/engine/data";
import type { GameState, LogEntry } from "../game/engine/engine";

export interface Bit {
  text: string;
  side?: Side;
}
export interface Line extends LogEntry {
  /** The position (index into the steps) this line led to; missing where it cannot be shown. */
  step?: number;
}
export interface Row {
  step?: number;
  side: Side | null;
  type?: CardType;
  /** The unit or card, without its side: the color says that. */
  who?: string;
  what: Bit[];
  notes: Bit[][];
  roll?: { dice: number[]; need: number; result: "Miss" | "Hit" | "Off the board" | "Routed" | "In cover" };
  /** The victory points after a capture. */
  vp?: [number, number];
  bids?: { values: [number, number]; first: Side; tie: boolean };
}
export interface RoundLog {
  round: number;
  /** Victory points at the end of the round, once it is over. */
  vp?: [number, number];
  /** In the order they happened. */
  rows: Row[];
}

const NAMES = ([0, 1] as Side[])
  .flatMap((side) => CARD_TYPES.map((type) => ({ side, type, name: cardDef(type, side).name, full: `${SIDES[side].name} ${cardDef(type, side).name}` })))
  .sort((a, b) => b.full.length - a.full.length);

const starting = (text: string, key: "full" | "name", side: Side | null) => NAMES.find((n) => (side === null || n.side === side) && text.startsWith(n[key]) && !/^\w/.test(text.slice(n[key].length)));

/** "Orc Warband B, Orc Warband B" reads "2 × Orc Warband B". */
const counted = (text: string) => text.replace(/([A-Z][\w' -]*?)((?:, \1)+)(?=[ .,]|$)/g, (_, name: string, more: string) => `${more.split(", ").length} × ${name}`);
const tidy = (text: string) => {
  const t = counted(text.trim().replace(/^[:.,]\s*/, "").replace(/\.$/, ""));
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The units named in a sentence, each with its side instead of the word "Alliance" or "Shadow". */
export function bits(text: string): Bit[] {
  const out: Bit[] = [];
  let plain = "";
  for (let i = 0; i < text.length; ) {
    const hit = i === 0 || /\W/.test(text[i - 1]) ? starting(text.slice(i), "full", null) : undefined;
    if (!hit) {
      plain += text[i++];
      continue;
    }
    if (plain) out.push({ text: plain });
    plain = "";
    out.push({ text: hit.name, side: hit.side });
    i += hit.full.length;
  }
  if (plain) out.push({ text: plain });
  return out;
}

const RESULTS = { misses: "Miss", hits: "Hit", drives: "In cover" } as const;

function rowOf({ side, text }: LogEntry): Row {
  if (side === null) {
    const bid = text.match(/^Initiative: \w+ (\d+) vs \w+ (\d+)\. (\w+) goes first/);
    if (bid) return { side, what: [], notes: [], bids: { values: [+bid[1], +bid[2]], first: bid[3] === SIDES[0].name ? 0 : 1, tie: text.includes("(tie") } };
    return { side, what: bits(tidy(text)), notes: [] };
  }
  let actor = starting(text, "full", side);
  let rest = actor ? text.slice(actor.full.length) : text;
  if (!actor) {
    // "Shadow discards Wraith." and "Shadow: Wraith falls back to the reserve."
    const own = text.match(/^\w+(?: discards |: )(.*)$/);
    actor = own ? starting(own[1], "name", side) : undefined;
    if (!actor) return { side, what: bits(tidy(text)), notes: [] };
    rest = text.includes(" discards ") ? "discarded" : own![1].slice(actor.name.length);
  }
  const base = { side, type: actor.type, who: actor.name, notes: [] as Bit[][] };
  const attack = rest.match(/^: (.+?) at (.+) \[([\d, ]+)\] needing (\d+)\+ \(.*?\), (.+)\.$/);
  if (attack) {
    const outcome = attack[5];
    const result = outcome.includes("leaves the board") ? "Off the board" : outcome.includes("routed") ? "Routed" : RESULTS[outcome.match(/^\w+/)![0] as keyof typeof RESULTS];
    return { ...base, what: bits(`${attack[1]} at ${attack[2]}`), roll: { dice: attack[3].split(", ").map(Number), need: +attack[4], result } };
  }
  // The order itself first, what it led to below it.
  const [, first, more] = rest.match(/^(.*?)\.(?: (.*))?$/) ?? [rest, rest, ""];
  const vp = more?.match(/^\w+ (\d+) VP, \w+ (\d+) VP\.?$/);
  if (vp) return { ...base, what: bits(tidy(first)), vp: [+vp[1], +vp[2]] };
  return { ...base, what: bits(tidy(first)), notes: more ? [bits(tidy(more))] : [] };
}

/** Sentences that only add to the order before them. */
const adds = (text: string) => /: \+\d+ path| has moved: /.test(text);
/** Sentences that open the order after them. */
const opens = (text: string) => / (returns to .*|rallies)\.$/.test(text);

export function battleLog(log: Line[]): RoundLog[] {
  const rounds: RoundLog[] = [];
  let before: { row: Row; text: string } | undefined;
  for (const entry of log) {
    let round = rounds[rounds.length - 1];
    if (round?.round !== entry.round) {
      round = { round: entry.round, rows: [] };
      rounds.push(round);
      before = undefined;
    }
    const end = entry.side === null && entry.text.match(/^End of round \d+: \w+ controls (\d+) VP, \w+ (\d+) VP/);
    if (end) {
      round.vp = [+end[1], +end[2]];
      continue;
    }
    const row = { ...rowOf(entry), step: entry.step };
    if (before && row.who && before.row.side === row.side) {
      // Also after a Lead: the paths are those of the unit that was led.
      if (adds(entry.text)) {
        before.row.notes.push(row.what, ...row.notes);
        continue;
      }
      if (before.row.who === row.who && opens(before.text)) {
        row.notes.unshift(before.row.what);
        round.rows.pop();
      }
    }
    round.rows.push(row);
    before = { row, text: entry.text };
  }
  return rounds;
}

/** How many of the last lines of `next` came after `prev`. A log keeps its last 200 lines, so its length alone does not say. */
function added(prev: LogEntry[], next: LogEntry[]) {
  const same = (a?: LogEntry, b?: LogEntry) => a?.round === b?.round && a?.side === b?.side && a?.text === b?.text;
  if (!prev.length) return next.length;
  for (let k = 0; k < next.length; k++) {
    let i = 1;
    while (i <= 8 && i <= prev.length && i + k <= next.length && same(prev[prev.length - i], next[next.length - k - i])) i++;
    if (i > Math.min(8, prev.length, next.length - k)) return k;
  }
  return next.length;
}

/** The whole battle, line by line, each with the step it belongs to: also the lines the log itself has let go. */
export function retell(steps: GameState[], game: GameState): Line[] {
  // Online the server sends earlier positions without their log: the lines are there, the way back from them is not.
  if (!steps.length || !steps.some((s) => s.log.length)) return game.log;
  const out: Line[] = [];
  let prev: LogEntry[] = [];
  steps.forEach((s, step) => {
    const k = added(prev, s.log);
    for (const line of s.log.slice(s.log.length - k)) out.push({ ...line, step });
    prev = s.log;
  });
  const k = added(prev, game.log);
  if (k < game.log.length) for (const line of game.log.slice(game.log.length - k)) out.push(line);
  return out;
}
