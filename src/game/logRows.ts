// The battle log as rows to scan: who, what, and how it ended. The engine keeps its log as sentences;
// this reads them back, and a sentence it does not know stays whole. The engine writes them in the words of
// Middle-earth, whatever world is on screen: they are put into its words first (`told`).
import { CARD_TYPES, CardType, Side } from "./engine/data";
import type { GameState, LogEntry } from "./engine/engine";
import { newLines } from "./engine/log";
import { SIDES, cardDef, onWorld, say, told } from "./world";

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

/** A hit or a banner raised. */
export const isKey = (row: Row) => !!row.vp || (!!row.roll && row.roll.result !== "Miss");

const namesNow = () =>
  ([0, 1] as Side[])
    .flatMap((side) => CARD_TYPES.map((type) => ({ side, type, name: cardDef(type, side).name, full: `${SIDES[side].name} ${cardDef(type, side).name}` })))
    .sort((a, b) => b.full.length - a.full.length);
let NAMES = namesNow();
onWorld(() => (NAMES = namesNow()));

const starting = (text: string, key: "full" | "name", side: Side | null) => NAMES.find((n) => (side === null || n.side === side) && text.startsWith(n[key]) && !/^\w/.test(text.slice(n[key].length)));

/** "Orc Warband B, Orc Warband B" reads "2 × Orc Warband B". */
const counted = (text: string) => text.replace(/([A-Z][\w' -]*?)((?:, \1)+)(?=[ .,]|$)/g, (_, name: string, more: string) => `${more.split(", ").length} × ${name}`);
const tidy = (text: string) => {
  const t = counted(text.trim().replace(/^[:.,]\s*/, "").replace(/\.$/, ""));
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The units named in a sentence, each with its side instead of the word "Alliance" or "Shadow", and the rest in the words of the world on screen. */
export function bits(text: string): Bit[] {
  const out: Bit[] = [];
  let plain = "";
  for (let i = 0; i < text.length; ) {
    const hit = i === 0 || /\W/.test(text[i - 1]) ? starting(text.slice(i), "full", null) : undefined;
    if (!hit) {
      plain += text[i++];
      continue;
    }
    if (plain) out.push({ text: say(plain) });
    plain = "";
    out.push({ text: hit.name, side: hit.side });
    i += hit.full.length;
  }
  if (plain) out.push({ text: say(plain) });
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
  for (const line of log) {
    const entry = { ...line, text: told(line.text) };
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

/** The steps the log tells of, in order: where History stops. A server from before the lines had steps: every step. */
export function stopsOf(rounds: RoundLog[], steps: number): number[] {
  const told = rounds.flatMap(({ rows }) => rows.flatMap((row) => (row.step === undefined ? [] : [row.step])));
  return told.length ? [...new Set(told)] : Array.from({ length: steps }, (_, i) => i);
}

/**
 * The whole battle, line by line, each with the step it belongs to: also the lines the log itself has let go.
 * `start` is the position before the first step (online: null, the steps then bring only their own lines).
 */
export function retell(steps: GameState[], game: GameState, start: GameState | null): Line[] {
  // A server from before this sends the steps without lines: then they stand there without a way to their position.
  if (!steps.some((s) => s.log.length)) return game.log;
  // What the start had already told led to no step. Online a battle always starts at the opening, which tells one line: what the battle is about.
  const out: Line[] = start ? [...start.log] : steps[0].log.slice(0, 1);
  steps.forEach((s, step) => {
    const lines = start ? newLines(out, s.log) : step === 0 ? s.log.slice(1) : s.log;
    for (const line of lines) out.push({ ...line, step });
  });
  return [...out, ...newLines(out, game.log)];
}
