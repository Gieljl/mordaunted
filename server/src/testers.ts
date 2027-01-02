// Who hears of a new test version. The test version stands on the site at /test/ (the trial version of the branch
// `test`, scripts/test-version.mjs), and is an app of its own on a phone. A device that asks for it there gets a
// notification when the site has a newer one.
//
// A deploy of the site says no more than "look" (POST /test/built). The server then reads from the site itself which
// test version is there (version.json), so nobody can have a notification sent for nothing, or put words in one. Pure
// functions, like waitingRoom.ts; the Durable Object in worker.ts keeps the devices and what they were last told of.

import { MatchError, type PushSub, pushSubOf } from "./match";
import type { PushMessage } from "./webpush";

/** As many devices hear of a test version. One more, and the one that asked longest ago no longer does. */
export const TESTERS_MAX = 30;
/** What one sender may ask in an hour: to be told, and to look at the site (a deploy looks until the site has it). */
export const ASKS_PER_HOUR = 12;
export const LOOKS_PER_HOUR = 60;
/** A notification says no more of a change than this many characters. */
const SAID = 160;

/** The test version the site has, as its version.json says it. */
export interface TestVersion {
  /** The commit it was built from, short. */
  commit: string;
  /** How many changes it has that the game does not: none when it is the game as it is. */
  changes: number;
  /** The first line of the newest of them. */
  newest: string | null;
}

/** What version.json says, or null when that is no test version (none on the site, or one that could not be built). */
export function versionOf(given: unknown): TestVersion | null {
  const v = given as Partial<Record<keyof TestVersion, unknown>> | null;
  if (!v || typeof v !== "object" || typeof v.commit !== "string" || !/^[0-9a-f]{4,40}$/.test(v.commit)) return null;
  const changes = typeof v.changes === "number" && Number.isInteger(v.changes) && v.changes > 0 ? v.changes : 0;
  const newest = typeof v.newest === "string" && v.newest.trim() ? v.newest.trim() : null;
  return { commit: v.commit, changes, newest };
}

/** Where the site says which test version it has, past every cache on the way. */
export const versionUrl = (testUrl: string, now: number) => `${testUrl.replace(/\/*$/, "/")}version.json?look=${now}`;

/** The same commit: git gives a short name one letter more once another commit begins with the same. */
export const sameCommit = (a: string, b: string | null) => !!b && (a.startsWith(b) || b.startsWith(a));

/**
 * Is this one to tell of? Another than the site had at the last look, with something in it that the game does not
 * have: a deploy of the game leaves the test version as it is, or makes it the game itself.
 */
export const isNews = (site: TestVersion, last: string | null) => site.changes > 0 && !sameCommit(site.commit, last);

/** The notification of a new test version: its newest change in the words of its commit. A tap opens the test version. */
export const newsOf = (site: TestVersion, testUrl: string): PushMessage => ({
  title: "New test version",
  body: !site.newest ? "Open it to see what is new." : site.newest.length > SAID ? `${site.newest.slice(0, SAID - 1).trimEnd()}…` : site.newest,
  url: testUrl,
  tag: "mordaunted-test-version",
});

/** What a device gets as it asks to be told: it sees at once that notifications reach it. */
export const welcome = (testUrl: string): PushMessage => ({
  title: "Notifications are on",
  body: "This device hears of a new test version.",
  url: testUrl,
  tag: "mordaunted-test-version",
});

/** The devices with this one among them, the newest last; `added` when it was not there yet. */
export function withTester(devices: PushSub[], given: unknown): { devices: PushSub[]; added: boolean } {
  const sub = pushSubOf(given);
  const rest = devices.filter((d) => d.endpoint !== sub.endpoint);
  return { devices: [...rest, sub].slice(-TESTERS_MAX), added: rest.length === devices.length };
}

/** The devices without the one with this address. */
export function withoutTester(devices: PushSub[], endpoint: unknown): PushSub[] {
  if (typeof endpoint !== "string") throw new MatchError("Not a valid push subscription.");
  return devices.filter((d) => d.endpoint !== endpoint);
}

/**
 * Tell every device. Gives how many of them their push service took it for, and the addresses a push service no
 * longer knows: those devices are to be forgotten.
 */
export async function tellAll(devices: PushSub[], send: (sub: PushSub) => Promise<"ok" | "gone" | "failed">): Promise<{ told: number; gone: string[] }> {
  const sent = await Promise.all(
    devices.map((sub) =>
      send(sub).catch((e) => {
        // Keys that are no keys, or a push service that does not answer: the others are told all the same.
        console.error("test version push failed", e);
        return "failed" as const;
      }),
    ),
  );
  return { told: sent.filter((s) => s === "ok").length, gone: devices.filter((_, i) => sent[i] === "gone").map((d) => d.endpoint) };
}
