// What is new in a test version: the trial version at /test/ on the site, which scripts/test-version.mjs builds from
// the branch `test`. It is told its changes as it is built, and shows those that this device has not seen yet in a
// popup as it opens (TestNotes.tsx). A trial version that is built without them (an artifact, `yarn trial`) has none.

/** One change: a commit of the branch `test` that the game does not have yet. */
export interface Change {
  /** The commit, short. */
  id: string;
  /** When it was made. */
  at: string;
  /** The first line of its message, and the rest of it. */
  title: string;
  text: string;
}

/** The commit a test version was built from, and its changes, the newest first: none when it is the game as it is. */
export interface Notes {
  commit: string;
  changes: Change[];
}

/** The notes as the build was given them (VITE_TRIAL_NOTES), or null for a trial version without. */
export function read(given: string | undefined): Notes | null {
  try {
    const { commit, changes } = JSON.parse(given ?? "") as Partial<Notes>;
    if (typeof commit !== "string" || !Array.isArray(changes)) return null;
    return { commit, changes: changes.filter((c) => [c?.id, c?.at, c?.title, c?.text].every((part) => typeof part === "string")) };
  } catch {
    return null;
  }
}

export const NOTES = read(import.meta.env.VITE_TRIAL_NOTES as string | undefined);

/** Under this name the device keeps which changes it has shown. */
const SEEN = "trial:seen";
/** As many as a branch ever has at once, and more. */
const KEPT = 200;

/** The changes this device has shown before. */
export function seen(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SEEN) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** The changes that are new to a device that has seen `before`. */
export const fresh = (changes: Change[], before: string[]) => changes.filter((c) => !before.includes(c.id));

const watching = new Set<() => void>();
/** Calls back when the changes have been seen; returns how to stop. */
export function onSeen(then: () => void): () => void {
  watching.add(then);
  return () => void watching.delete(then);
}

/** These have been shown: the next time they are not new. */
export function markSeen(changes: Change[]) {
  try {
    localStorage.setItem(SEEN, JSON.stringify([...new Set([...changes.map((c) => c.id), ...seen()])].slice(0, KEPT)));
  } catch {
    /* no storage: they are new again when the page is loaded again */
  }
  for (const then of watching) then();
}

const asked = new Set<() => void>();
/** Calls back when the notes are asked for (showNotes); returns how to stop. */
export function onAsked(then: () => void): () => void {
  asked.add(then);
  return () => void asked.delete(then);
}
/** Shows what is new again, by hand: the button in the bar of a computer. */
export const showNotes = () => asked.forEach((then) => then());

/** A part of a change's text: a paragraph, or a list. */
export type Part = { text: string } | { list: string[] };

/**
 * The text of a commit as paragraphs and lists. Its lines are cut off at some 72 letters, which is no line on a
 * screen: the lines of a paragraph, and of a point that begins with "- ", are one.
 */
export function parts(text: string): Part[] {
  const out: Part[] = [];
  for (const block of text.split(/\n\s*\n/)) {
    let last: Part | null = null;
    for (const line of block.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const point = /^[-*] +(.*)$/.exec(line);
      if (point) {
        if (last && "list" in last) last.list.push(point[1]);
        else out.push((last = { list: [point[1]] }));
      } else if (last && "list" in last) last.list[last.list.length - 1] += ` ${line}`;
      else if (last) last.text += ` ${line}`;
      else out.push((last = { text: line }));
    }
  }
  return out;
}

/** How long ago `at` was, in words; "" for what is longer ago than a day, where the date says it. */
export function ago(at: number, now: number): string {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 0 || minutes >= 24 * 60) return "";
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"} ago`;
}
