// Player feedback as a GitHub issue. The app posts to the server, the server
// creates the issue with its own token, so players need no GitHub account
// and the token never reaches the browser.

import { MatchError } from "./match";

export type FeedbackKind = "bug" | "idea" | "other";

export const FEEDBACK_KINDS: Record<FeedbackKind, { label: string; title: string }> = {
  bug: { label: "bug", title: "Bug" },
  idea: { label: "enhancement", title: "Idea" },
  other: { label: "question", title: "Feedback" },
};

/** What the app may send along; everything is optional and kept short. */
export interface FeedbackContext {
  screen?: string;
  mode?: string;
  battlefield?: string;
  round?: number;
  phase?: string;
  view?: string;
  viewport?: string;
  userAgent?: string;
  version?: string;
}

export interface FeedbackInput {
  kind?: string;
  message?: unknown;
  context?: FeedbackContext;
  /** Left empty by people; bots that fill in every field give themselves away. */
  website?: unknown;
}

export const MAX_MESSAGE = 2000;

/** Single line, no control characters, at most `max` characters. */
const line = (v: unknown, max: number) =>
  typeof v === "string" || typeof v === "number" ? String(v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/**
 * Turn what the app sent into the issue's title, body and label. Throws a
 * MatchError for an empty or suspicious message.
 */
export function feedbackIssue(input: FeedbackInput): { title: string; body: string; labels: string[] } {
  if (input.website) throw new MatchError("Thanks!", 400);
  const kind: FeedbackKind = input.kind === "bug" || input.kind === "idea" ? input.kind : "other";
  const raw = typeof input.message === "string" ? input.message : "";
  // Keep line breaks, drop other control characters; neutralise @mentions so nobody gets pinged.
  const message = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/@(?=[A-Za-z0-9-])/g, "@​")
    .trim()
    .slice(0, MAX_MESSAGE);
  if (message.length < 3) throw new MatchError("Please write a few words.");

  const first = message.split("\n")[0];
  const summary = first.length > 60 ? `${first.slice(0, 57).trimEnd()}…` : first;
  const title = `${FEEDBACK_KINDS[kind].title}: ${summary}`;

  const c = input.context ?? {};
  const rows: Array<[string, string]> = [
    ["Screen", line(c.screen, 40)],
    ["Mode", line(c.mode, 40)],
    ["Battlefield", line(c.battlefield, 60)],
    ["Round", line(c.round, 6)],
    ["Phase", line(c.phase, 20)],
    ["View", line(c.view, 20)],
    ["Viewport", line(c.viewport, 20)],
    ["Browser", line(c.userAgent, 200)],
    ["Version", line(c.version, 40)],
  ].filter(([, v]) => v !== "") as Array<[string, string]>;
  const table = rows.length
    ? `\n\n<details><summary>Game details</summary>\n\n| | |\n| --- | --- |\n${rows.map(([k, v]) => `| ${k} | ${v.replace(/\|/g, "\\|")} |`).join("\n")}\n\n</details>`
    : "";
  // Quote the player's text so it reads as their words, not as the issue's own markup.
  const quoted = message
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  const body = `${quoted}${table}\n\n---\n_Sent with the feedback button in the game._`;
  return { title, body, labels: [FEEDBACK_KINDS[kind].label] };
}

/** At most this many feedback messages per sender per hour. */
export const FEEDBACK_PER_HOUR = 5;
