// Battles saved by older versions, for the tests that open them in this one
// (savedBattles.test.ts, oldBattle.test.tsx):
// - every fixture in this folder: a JSON file that an older version saved;
// - with PREVIOUS_SAVES, the battles the version before this change saved
//   (scripts/previous-saves.mjs, and CI).
import { readFileSync } from "node:fs";
import type { Saved } from "../MordauntedGame";
import type { Match } from "../../../server/src/match";
import type { SavedBattles } from "./play";

export interface Source {
  /** The fixture's file name, or "the version before this change". */
  name: string;
  /** The version that saved them. */
  from: string;
  battles: [string, Saved][];
  matches: [string, Match][];
}

/** What the tests call the battles that PREVIOUS_SAVES names: `vitest -t` picks them out by it. */
export const PREVIOUS_NAME = "the version before this change";

function sourceOf(name: string, data: unknown): Source {
  const named = (battles: Record<string, Saved>, matches: Record<string, Match> = {}, from = name.replace(/-/g, " ")): Source => ({ name, from, battles: Object.entries(battles), matches: Object.entries(matches) });
  // What `yarn fixture:save` keeps. The fixtures from before it hold one match, one battle, or battles by battlefield.
  if ((data as Partial<SavedBattles>).battles) {
    const d = data as SavedBattles;
    return named(d.battles, d.matches, d.from);
  }
  if ((data as Partial<Match>).tokens) return named({}, { "a match": data as Match });
  if ((data as Partial<Saved>).game) return named({ "a battle": data as Saved });
  return named(data as Record<string, Saved>);
}

const files = import.meta.glob<unknown>("./*.json", { eager: true, import: "default" });

/** Every fixture in this folder. A new one is picked up as it is: no test needs to change for it. */
export const FIXTURES: Source[] = Object.entries(files).map(([path, data]) => sourceOf(path.replace(/^\.\/|\.json$/g, ""), data));

const previousFile = process.env.PREVIOUS_SAVES;
export const PREVIOUS: Source | null = previousFile ? sourceOf(PREVIOUS_NAME, JSON.parse(readFileSync(previousFile, "utf8"))) : null;

export const SOURCES: Source[] = PREVIOUS ? [...FIXTURES, PREVIOUS] : FIXTURES;

/** A deep copy, as a battle is when it is read back from storage. */
export const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * What a version stores, in outline: every field of a battle's opening
 * position and of a match nobody has joined yet (with the type of its value),
 * every unit, and the fields of a saved battle and of a match. Two versions
 * with the same outline store their battles alike; a new unit, card type or
 * field changes it. It leaves out how the battles went (the computer's play
 * can change without changing what is stored).
 */
export function storageShape(source: Pick<Source, "battles" | "matches">): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown, path: string) => {
    if (Array.isArray(v)) {
      if (!v.length) out.add(`${path}[]`);
      for (const x of v) walk(x, `${path}[]`);
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) walk(x, `${path}.${/^\d+$/.test(k) ? "#" : k}`);
    } else out.add(`${path}: ${v === null ? "null" : typeof v}`);
  };
  for (const [, saved] of source.battles) {
    for (const k of Object.keys(saved)) out.add(`battle.${k}`);
    walk(saved.start, "battle.start");
    for (const u of saved.start.units) out.add(`unit ${u.id}`);
  }
  for (const [, m] of source.matches) {
    for (const k of Object.keys(m)) out.add(`match.${k}`);
    if (!m.startedAt) walk(m.state, "match.state");
  }
  return out;
}

/** What one outline has that the other lacks, each line marked + (only in `now`) or - (only in `before`). */
export function shapeChanges(before: Set<string>, now: Set<string>): string[] {
  return [...[...now].filter((k) => !before.has(k)).map((k) => `+ ${k}`), ...[...before].filter((k) => !now.has(k)).map((k) => `- ${k}`)].sort();
}

/** Reads battles saved as JSON (what play.ts gives) as a source. */
export const sourceOfSaved = (name: string, saved: SavedBattles): Source => sourceOf(name, copy(saved));
