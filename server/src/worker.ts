// Mordaunted online server: a Cloudflare Worker with one Durable Object per
// match. The Durable Object keeps the full game state (with the hidden hands
// and the seed), checks every action with the same rules engine as the app,
// sends each player only their own view, runs the clocks with an alarm and
// sends a push notification when a player's app is closed.
//
// Routes (JSON; the player token goes in "Authorization: Bearer <token>"):
//   GET  /vapid                      { publicKey } for push subscriptions
//   POST /feedback                   { kind, message, context } → { number, url }: a GitHub issue
//                                    (503 when no token is set: the app then opens GitHub's own form)
//   POST /games                      { scenarioId, clock, side, name, control, reinforcements } → { id, token, side, invite, view }
//                                    (control: the control rule for the whole battle, "normandy" when left out;
//                                    reinforcements: true to play with the giants)
//                                    open: true puts it on the board of the waiting room, for any opponent
//   GET  /waiting                    { games: [open battle] }: the board of the waiting room
//   POST /games/status               { games: [{ id, token }] } → { games: [summary | { id, error }] }
//                                    the state of all of a player's battles in one request
//   GET  /games/:id/invite/:key      what the invite is for (and who sent it), before accepting it
//   POST /games/:id/join             { invite, name } → { token, side, view } (also for a reopened seat)
//   POST /games/:id/reopen           → { invite }: a one-time link that lets the opponent back into their seat
//   POST /games/:id/undo             → view: takes back the last order, while it showed the player nothing new
//   POST /games/:id/withdraw         → 204: the host calls off a battle nobody has joined
//   POST /games/:id/rematch          after the battle: → { id, token, side, invite, view } of a new battle with the
//                                    sides swapped, or { join: { id, invite } } when the opponent asked first
//   GET  /games/:id/summary          → summary
//   GET  /games/:id/history          → { version, steps, at, by }: every earlier position, as this player saw it
//   GET  /games/:id                  → view
//   POST /games/:id/action           { action } → view
//   POST /games/:id/resign           → view
//   POST /games/:id/push             { subscription } → view
//   POST /games/:id/unpush           { endpoint } → view: no more notifications for this battle on that device
//   POST /games/:id/chat             { text } → view (both players get the new view)
//   POST /games/:id/mute             { muted } → view: no chat notifications from the opponent
//   POST /push/test                  { subscription } → { sent: true }: one notification to that device, which
//                                    asks for it in Settings to see that they arrive
//   POST /test/push                  { subscription } → { on: true }: that device hears of a new test version (the
//                                    trial version at /test/ on the site), and gets a notification at once that says so
//   POST /test/unpush                { endpoint } → { on: false }: no longer
//   POST /test/built                 → { commit, told }: a deploy says that the site may have a new test version. The
//                                    server looks at the site itself, and tells the devices when it is another one
//   GET  /games/:id/ws?token=…       WebSocket: { type: "view", view } on every change;
//                                    send { type: "visible", visible, hidden } when the app is shown or hidden
//                                    (hidden: this player has turned the online status off);
//                                    { type: "presence", foe } tells whether the opponent has the battle on
//                                    screen (null: turned off by either player): on connecting, on every
//                                    change and in answer to { type: "ping" }
//   POST /stats/game                 { id, mode, scenario, ageMs, ended, … } → 204: the app reports an
//                                    offline battle (begun, or over) for the statistics
//   POST /stats/error                { place, message, stack, battle, version } → 204: the app reports an error
//   POST /stats/player               { last } → { day }: a device plays today; `last` is the day it was counted on before
//   GET  /active                     → { players, battles, running } for the homepage: of the last 7 days, and the battles in progress
//   GET  /stats                      → summary of all battles, and the errors; needs "Authorization: Bearer <STATS_TOKEN>"
//                                    (404 while no STATS_TOKEN of at least 32 characters is set)

import { DurableObject } from "cloudflare:workers";
import type { ControlRule, Side } from "../../src/game/engine/data";
import {
  Clock,
  Match,
  MatchError,
  Presence,
  PushSub,
  act,
  addPush,
  callOf,
  chatNotice,
  say,
  setMuted,
  createMatch,
  dropPush,
  dueWarnings,
  replayOf,
  rematchNotice,
  rematchOptions,
  undo,
  isOnline,
  warningNotice,
  expired,
  invitePreview,
  joinMatch,
  reopenSeat,
  dropPushFor,
  nextAlarm,
  notice,
  resign,
  presenceFor,
  pushSubOf,
  setHidden,
  sideOf,
  summaryOf,
  timeouts,
  upgradeMatch,
  viewOf,
} from "./match";
import { OpenBattle, Posting, board, outdated, postingOf, roomFor } from "./waitingRoom";
import { ASKS_PER_HOUR, LOOKS_PER_HOUR, isNews, newsOf, tellAll, versionOf, versionUrl, welcome, withTester, withoutTester } from "./testers";
import { PushMessage, TESTS_PER_HOUR, Vapid, sendNow, sendPush, sendTest } from "./webpush";
import { ACTIVE_SQL, ADD_PLAYER_SQL, Active, ActiveRow, DROP_PLAYER_SQL, PLAYERS_SCHEMA_SQL, RUNNING_INDEX_SQL, STARTED_INDEX_SQL, activeOf, activeSince, countedOn, moveOf } from "./active";
import { DROP_ERRORS_SQL, ERRORS_SCHEMA_SQL, ERRORS_SQL, ERROR_SQL, ErrorRecord, errorValues, reportedError, serverError } from "./errors";
import { FEEDBACK_PER_HOUR, FeedbackInput, feedbackIssue } from "./feedback";
import {
  GameRecord,
  MIN_TOKEN,
  REPORTS_PER_HOUR,
  SCHEMA_SQL,
  StatsSummary,
  UPSERT_SQL,
  cleanCountry,
  offlineRecord,
  recordOfMatch,
  statsAuthorized,
  summarize,
  upgradeSql,
  valuesOf,
} from "./stats";

export interface Env {
  GAMES: DurableObjectNamespace<GameRoom>;
  LIMITS: DurableObjectNamespace<FeedbackLimiter>;
  STATS: DurableObjectNamespace<Stats>;
  WAITING: DurableObjectNamespace<WaitingRoom>;
  TESTERS: DurableObjectNamespace<Testers>;
  /** Opens GET /stats (a secret, at least 32 characters). Unset: the statistics are closed to everyone. */
  STATS_TOKEN?: string;
  /** GitHub token allowed to create issues in FEEDBACK_REPO (a secret). */
  FEEDBACK_GITHUB_TOKEN: string;
  /** "owner/repo" that feedback issues go to. */
  FEEDBACK_REPO: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  /** mailto: or https: contact for push services. */
  VAPID_SUBJECT: string;
  /** Comma-separated origins allowed to call the API, or "*". */
  ALLOWED_ORIGINS: string;
  /** Where the game is played, for links in notifications, e.g. https://example.github.io/mordaunted/play/ */
  PLAY_URL: string;
  /** Where the site has its test version, e.g. https://example.github.io/mordaunted/test/. Unset: nobody hears of one. */
  TEST_URL?: string;
}

const randomId = (bytes: number) => {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

/** The answer to a request that went wrong. An error of ours, not of the request, goes into the log and the statistics. */
const fail = (e: unknown, env: Env, ctx: Pick<ExecutionContext, "waitUntil">) => {
  if (e instanceof MatchError) return json({ error: e.message }, e.status);
  console.error(e);
  try {
    ctx.waitUntil(statsOf(env).recordError(serverError(e, Date.now())).catch((x) => console.error("stats failed", x)));
  } catch (x) {
    console.error("stats failed", x);
  }
  return json({ error: "Something went wrong on the server." }, 500);
};

/** A short hash of the sender's address: tells senders apart for a rate limit without keeping the address. */
async function senderKey(req: Request, purpose: string): Promise<string> {
  const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mordaunted-${purpose}:${ip}`)));
  return Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The country Cloudflare places the request in (request.cf.country), for the statistics; never the address. */
const countryOf = (req: Request) => cleanCountry((req.cf as { country?: unknown } | undefined)?.country);

/**
 * Carries the country from the worker to a match's Durable Object. The worker always sets or removes it, so a
 * client cannot send one of its own.
 */
const COUNTRY_HEADER = "X-Mordaunted-Country";

/** Carries a hash of the sender's address the same way, for the limit on the waiting room. */
const SENDER_HEADER = "X-Mordaunted-Sender";

/** The one Durable Object that keeps the board of the waiting room. */
const waitingOf = (env: Env) => env.WAITING.get(env.WAITING.idFromName("all"));

/** The one Durable Object that keeps who hears of a new test version. */
const testersOf = (env: Env) => env.TESTERS.get(env.TESTERS.idFromName("all"));

/** The one Durable Object that keeps the statistics. */
const statsOf = (env: Env) => env.STATS.get(env.STATS.idFromName("all"));

/** The keys that tell a push service who sends a notification: none while the server has not been given them. */
function vapidOf(env: Env): Vapid | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return null;
  return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY, subject: VAPID_SUBJECT || "mailto:mordaunted@example.com" };
}

const bearer = (req: Request) => req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? null;

async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new MatchError("Expected a JSON body.");
  }
}

// ------------------------------------------------------------------ worker

/** Create a GitHub issue from a player's feedback. */
async function feedback(req: Request, env: Env): Promise<Response> {
  if (!env.FEEDBACK_GITHUB_TOKEN || !env.FEEDBACK_REPO) return json({ error: "Feedback is not set up on the server." }, 503);
  const issue = feedbackIssue(await body<FeedbackInput>(req));
  // A few messages per sender per hour. The address is only hashed, never stored or sent on.
  const key = await senderKey(req, "feedback");
  const limit = await env.LIMITS.get(env.LIMITS.idFromName(key)).fetch("https://limit/");
  if (limit.status === 429) return json({ error: "Thanks! You have sent a lot of feedback this hour: please try again later." }, 429);

  const post = (payload: object) =>
    fetch(`https://api.github.com/repos/${env.FEEDBACK_REPO}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.FEEDBACK_GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "mordaunted-feedback",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  let res = await post(issue);
  // A token that may not set labels still gets the issue through.
  if (res.status === 403 || res.status === 422) res = await post({ title: issue.title, body: issue.body });
  if (!res.ok) {
    console.error("feedback issue failed", res.status, await res.text().catch(() => ""));
    return json({ error: "Your feedback could not be sent right now." }, 502);
  }
  const created = (await res.json()) as { number: number; html_url: string };
  return json({ number: created.number, url: created.html_url });
}

/**
 * Settings → Online → Test notification: one notification to the device that asks for it, by the same road as one for
 * a move, and what came of it. It needs no battle. A few per sender per hour: the address is only hashed.
 */
async function testPush(req: Request, env: Env): Promise<Response> {
  const vapid = vapidOf(env);
  if (!vapid) return json({ error: "The server has no notification keys set up." }, 503);
  const sub = pushSubOf((await body<{ subscription?: unknown }>(req)).subscription);
  const limit = await env.LIMITS.get(env.LIMITS.idFromName(await senderKey(req, "push-test"))).fetch(`https://limit/?max=${TESTS_PER_HOUR}`);
  if (limit.status === 429) return json({ error: "You have sent a lot of test notifications this hour: please try again later." }, 429);
  const failed = await sendTest(vapid, sub, env.PLAY_URL || "/");
  return failed ? json({ error: failed.error }, failed.status) : json({ sent: true });
}

/** True when this sender has asked for this too often in the last hour. The address is only hashed. */
async function tooOften(req: Request, env: Env, purpose: string, max: number): Promise<boolean> {
  const limit = await env.LIMITS.get(env.LIMITS.idFromName(await senderKey(req, purpose))).fetch(`https://limit/?max=${max}`);
  return limit.status === 429;
}

/**
 * The test version on the site → a notification of a newer one, on this device. A device that is new gets one at
 * once, which says so: it shows that they arrive, and a subscription that no push service knows is not kept.
 */
async function tellTester(req: Request, env: Env): Promise<Response> {
  const vapid = vapidOf(env);
  if (!vapid || !env.TEST_URL) return json({ error: "The server has no notifications of a test version set up." }, 503);
  const sub = pushSubOf((await body<{ subscription?: unknown }>(req)).subscription);
  if (await tooOften(req, env, "test-push", ASKS_PER_HOUR)) return json({ error: "You have asked for this a lot this hour: please try again later." }, 429);
  const testers = testersOf(env);
  if (await testers.add(sub)) {
    const failed = await sendNow(vapid, sub, welcome(env.TEST_URL));
    if (failed) {
      await testers.drop(sub.endpoint);
      return json({ error: failed.error }, failed.status);
    }
  }
  return json({ on: true });
}

/** That device hears of no test version any more. */
async function untellTester(req: Request, env: Env): Promise<Response> {
  const { endpoint } = await body<{ endpoint?: unknown }>(req);
  if (typeof endpoint !== "string") throw new MatchError("Not a valid push subscription.");
  await testersOf(env).drop(endpoint);
  return json({ on: false });
}

/** A deploy of the site says there may be a new test version: the server looks, and tells the devices when there is. */
async function testBuilt(req: Request, env: Env): Promise<Response> {
  if (await tooOften(req, env, "test-built", LOOKS_PER_HOUR)) return json({ error: "Too many looks this hour: please try again later." }, 429);
  return json(await testersOf(env).look());
}

/** The app reports an offline battle: when it begins, and when it is over. */
async function reportGame(req: Request, env: Env): Promise<Response> {
  const record = offlineRecord(await body<unknown>(req), Date.now(), countryOf(req));
  const ok = await statsOf(env).report(record, await senderKey(req, "stats"));
  return ok ? new Response(null, { status: 204 }) : json({ error: "Too many reports: please try again later." }, 429);
}

/** The app reports an error, for the statistics. */
async function reportError(req: Request, env: Env): Promise<Response> {
  const error = reportedError(await body<unknown>(req), req.headers.get("User-Agent"), Date.now());
  const ok = await statsOf(env).recordError(error, await senderKey(req, "error"));
  return ok ? new Response(null, { status: 204 }) : json({ error: "Too many reports: please try again later." }, 429);
}

/** The app says that this device plays today, once a day. */
async function reportPlayer(req: Request, env: Env): Promise<Response> {
  const day = await statsOf(env).countPlayer(countedOn(await body<unknown>(req)), await senderKey(req, "player"));
  return day ? json({ day }) : json({ error: "Too many reports: please try again later." }, 429);
}

/** How busy the game is, for the homepage. A browser asks again after five minutes at the earliest. */
async function active(env: Env): Promise<Response> {
  const res = json(await statsOf(env).active());
  res.headers.set("Cache-Control", "public, max-age=300");
  return res;
}

/** The statistics, for whoever holds STATS_TOKEN. Nothing in them names a player. */
async function stats(req: Request, env: Env): Promise<Response> {
  if (!env.STATS_TOKEN || env.STATS_TOKEN.trim().length < MIN_TOKEN) return json({ error: "Not found." }, 404);
  if (!(await statsAuthorized(req.headers.get("Authorization"), env.STATS_TOKEN))) {
    return new Response(JSON.stringify({ error: "That is not the statistics token." }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify(await statsOf(env).summary()), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

/** Ask each match a player is in for its summary, at most 50 at once. */
async function statuses(req: Request, env: Env) {
  const { games } = await body<{ games?: Array<{ id?: unknown; token?: unknown }> }>(req);
  if (!Array.isArray(games) || games.length > 50) throw new MatchError("Expected a list of at most 50 battles.");
  return Promise.all(
    games.map(async ({ id, token }) => {
      if (typeof id !== "string" || typeof token !== "string" || !/^[A-Za-z0-9_-]{6,32}$/.test(id)) return { id, error: "Not found.", status: 404 };
      const stub = env.GAMES.get(env.GAMES.idFromName(id));
      const res = await stub.fetch(new Request("https://room/summary", { headers: { Authorization: `Bearer ${token}` } }));
      const data = (await res.json()) as Record<string, unknown>;
      return res.ok ? data : { id, error: data.error ?? "Not found.", status: res.status };
    }),
  );
}

function cors(req: Request, env: Env, res: Response): Response {
  const origin = req.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim());
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  if (allowed.includes("*")) out.headers.set("Access-Control-Allow-Origin", "*");
  else if (origin && allowed.includes(origin)) {
    out.headers.set("Access-Control-Allow-Origin", origin);
    out.headers.set("Vary", "Origin");
  }
  out.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  out.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  out.headers.set("Access-Control-Max-Age", "86400");
  return out;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === "OPTIONS") return cors(req, env, new Response(null, { status: 204 }));
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    try {
      if (parts.length === 1 && parts[0] === "vapid" && req.method === "GET") {
        return cors(req, env, json({ publicKey: env.VAPID_PUBLIC_KEY || null }));
      }
      if (parts.length === 1 && parts[0] === "feedback" && req.method === "POST") return cors(req, env, await feedback(req, env));
      if (parts.length === 2 && parts[0] === "push" && parts[1] === "test" && req.method === "POST") return cors(req, env, await testPush(req, env));
      if (parts.length === 2 && parts[0] === "test" && parts[1] === "push" && req.method === "POST") return cors(req, env, await tellTester(req, env));
      if (parts.length === 2 && parts[0] === "test" && parts[1] === "unpush" && req.method === "POST") return cors(req, env, await untellTester(req, env));
      if (parts.length === 2 && parts[0] === "test" && parts[1] === "built" && req.method === "POST") return cors(req, env, await testBuilt(req, env));
      if (parts.length === 1 && parts[0] === "stats" && req.method === "GET") return cors(req, env, await stats(req, env));
      if (parts.length === 2 && parts[0] === "stats" && parts[1] === "game" && req.method === "POST") return cors(req, env, await reportGame(req, env));
      if (parts.length === 2 && parts[0] === "stats" && parts[1] === "error" && req.method === "POST") return cors(req, env, await reportError(req, env));
      if (parts.length === 2 && parts[0] === "stats" && parts[1] === "player" && req.method === "POST") return cors(req, env, await reportPlayer(req, env));
      if (parts.length === 1 && parts[0] === "active" && req.method === "GET") return cors(req, env, await active(env));
      if (parts.length === 1 && parts[0] === "waiting" && req.method === "GET") return cors(req, env, json({ games: await waitingOf(env).list() }));
      if (parts[0] !== "games") return cors(req, env, json({ error: "Not found." }, 404));
      if (parts.length === 2 && parts[1] === "status" && req.method === "POST") {
        return cors(req, env, json({ games: await statuses(req, env) }));
      }
      // A new match gets a fresh id; everything else goes to the match's own object.
      const id = parts.length === 1 && req.method === "POST" ? randomId(9) : parts[1];
      if (!id || !/^[A-Za-z0-9_-]{6,32}$/.test(id)) return cors(req, env, json({ error: "Not found." }, 404));
      const stub = env.GAMES.get(env.GAMES.idFromName(id));
      const inner = new URL(req.url);
      inner.pathname = parts.length === 1 ? `/create/${id}` : "/" + parts.slice(2).join("/");
      const forward = new Request(inner, req);
      const country = countryOf(req);
      if (country) forward.headers.set(COUNTRY_HEADER, country);
      else forward.headers.delete(COUNTRY_HEADER);
      if (parts.length === 1) forward.headers.set(SENDER_HEADER, await senderKey(req, "waiting"));
      else forward.headers.delete(SENDER_HEADER);
      return cors(req, env, await stub.fetch(forward));
    } catch (e) {
      return cors(req, env, fail(e, env, ctx));
    }
  },
} satisfies ExportedHandler<Env>;

// ------------------------------------------------------------------ match room

interface SocketInfo extends Presence {
  side: Side;
}

export class GameRoom extends DurableObject<Env> {
  private match: Match | null | undefined;

  private async load(): Promise<Match> {
    if (this.match === undefined) {
      const stored = (await this.ctx.storage.get<Match>("match")) ?? null;
      this.match = stored && upgradeMatch(stored);
    }
    if (!this.match) throw new MatchError("This battle does not exist (any more).", 404);
    return this.match;
  }

  private async save(m: Match) {
    this.match = m;
    await this.ctx.storage.put("match", m);
    await this.ctx.storage.setAlarm(nextAlarm(m));
  }

  private get vapid(): Vapid | null {
    return vapidOf(this.env);
  }

  /**
   * Record the match in the statistics, without holding anything up: a failure there never touches the game.
   * `countries`: the host's (on creating) or the guest's (on joining), from the request's COUNTRY_HEADER.
   */
  private track(m: Match, countries?: Parameters<typeof recordOfMatch>[1]) {
    try {
      this.ctx.waitUntil(statsOf(this.env).record(recordOfMatch(m, countries)).catch((e) => console.error("stats failed", e)));
    } catch (e) {
      console.error("stats failed", e);
    }
  }

  /**
   * Keep the board of the waiting room right, without holding anything up: the battle is taken off, or its host
   * was seen (or left the screen, which hides a realtime battle until they are back).
   */
  private onBoard(m: Match, what: "off" | "here" | "away") {
    if (what !== "off" && (!m.open || m.startedAt)) return;
    const waiting = waitingOf(this.env);
    this.ctx.waitUntil((what === "off" ? waiting.remove(m.id) : waiting.touch(m.id, what === "here")).catch((e) => console.error("waiting room failed", e)));
  }

  /** Send both players their new view over their open connections. */
  private broadcast(m: Match) {
    for (const ws of this.ctx.getWebSockets()) {
      const info = ws.deserializeAttachment() as SocketInfo | null;
      if (!info) continue;
      try {
        ws.send(JSON.stringify({ type: "view", view: viewOf(m, info.side) }));
      } catch {
        /* closed meanwhile */
      }
    }
  }

  /** Is the app open and on screen for this side right now? */
  private watching(side: Side): boolean {
    return this.ctx.getWebSockets(String(side)).some((ws) => (ws.deserializeAttachment() as SocketInfo | null)?.visible);
  }

  /** Has this side the battle on screen, on a connection that still answers? `gone`: a connection that is closing. */
  private online(side: Side, gone?: WebSocket): boolean {
    const open = this.ctx.getWebSockets(String(side)).filter((ws) => ws !== gone && ws.readyState === WebSocket.OPEN);
    return isOnline(open.flatMap((ws) => (ws.deserializeAttachment() as SocketInfo | null) ?? []), Date.now());
  }

  /** Tell one connection whether the opponent is online. */
  private sendPresence(m: Match, ws: WebSocket, foe: boolean) {
    try {
      ws.send(JSON.stringify({ type: "presence", foe: presenceFor(m, foe) }));
    } catch {
      /* closed meanwhile */
    }
  }

  /** Tell the opponent of `side` whether `side` is online. */
  private tellFoe(m: Match, side: Side, online: boolean) {
    for (const ws of this.ctx.getWebSockets(String(side === 0 ? 1 : 0))) this.sendPresence(m, ws, online);
  }

  /**
   * Tell `side` what happened, by push, unless they are watching already. A
   * chat line has its own notification, so it does not replace "your turn".
   * Each says whether the battle now waits for the player's move: the app
   * icon's badge counts those battles.
   */
  private async notify(m: Match, side: Side, text: { title: string; body: string }, chat = false) {
    const vapid = this.vapid;
    if (!vapid || !m.push[side].length || this.watching(side)) return;
    const { title, body } = text;
    const base = this.env.PLAY_URL || "/";
    const msg: PushMessage = {
      title,
      body,
      url: `${base}${base.includes("?") ? "&" : "?"}game=${m.id}`,
      tag: chat ? `mordaunted-chat-${m.id}` : `mordaunted-${m.id}`,
      game: m.id,
      ...(chat ? { chat: true } : { turn: summaryOf(m, side).myMove }),
    };
    let gone = false;
    await Promise.all(
      m.push[side].map(async (sub) => {
        try {
          if ((await sendPush(vapid, sub, msg)) === "gone") {
            dropPush(m, sub.endpoint);
            gone = true;
          }
        } catch (e) {
          console.error("push failed", e);
        }
      }),
    );
    if (gone) await this.save(m);
  }

  /**
   * Save, update both players and notify whoever did not cause the change: only when it is now their move or
   * the battle is over (see notice), unless the change brings its own text.
   */
  private async changed(m: Match, before: Match["state"], actor: Side | null, text?: { title: string; body: string }) {
    await this.save(m);
    this.broadcast(m);
    // The battle has just ended (a victory, a resignation or a clock that ran out).
    if (m.result && before.phase !== "over") this.track(m);
    const targets = ([0, 1] as Side[]).filter((s) => s !== actor && m.tokens[s]);
    this.ctx.waitUntil(
      Promise.all(
        targets.map((s) => {
          const note = text ?? notice(m, s, before);
          return note ? this.notify(m, s, note) : undefined;
        }),
      ),
    );
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const now = Date.now();
    try {
      // New match.
      if (parts[0] === "create" && req.method === "POST") {
        if (await this.ctx.storage.get("match")) throw new MatchError("Please try again.", 409);
        const o = await body<{ scenarioId: string; clock: Clock; side: Side | "random"; name?: string; control?: ControlRule; reinforcements?: boolean; open?: boolean }>(req);
        const hostSide: Side = o.side === 0 || o.side === 1 ? o.side : Math.random() < 0.5 ? 0 : 1;
        const token = randomId(24);
        const invite = randomId(12);
        const m = createMatch({
          id: parts[1],
          scenarioId: o.scenarioId,
          clock: o.clock,
          hostSide,
          hostToken: token,
          hostName: o.name,
          invite,
          seed: crypto.getRandomValues(new Uint32Array(1))[0] | 0,
          now,
          control: o.control,
          reinforcements: o.reinforcements,
          open: o.open,
        });
        if (m.open && !(await waitingOf(this.env).add(postingOf(m, req.headers.get(SENDER_HEADER) ?? "", now)))) {
          throw new MatchError("You have a lot of battles in the waiting room already: wait for an opponent, or call one off.", 429);
        }
        await this.save(m);
        this.track(m, { country: req.headers.get(COUNTRY_HEADER) });
        return json({ id: m.id, token, side: hostSide, invite, view: viewOf(m, hostSide) });
      }

      const m = await this.load();
      const before = m.state;

      // A clock may have run out since the last alarm (alarms can be a little late).
      const late = timeouts(m, now);
      if (late !== null) await this.changed(m, before, null);

      if (parts[0] === "invite" && req.method === "GET") return json(invitePreview(m, parts[1] ?? ""));

      if (parts[0] === "join" && req.method === "POST") {
        const { invite, name } = await body<{ invite: string; name?: string }>(req);
        const token = randomId(24);
        const back = m.reopened ?? null;
        const listed = !!m.open;
        const side = joinMatch(m, invite, token, now, name);
        if (listed) this.onBoard(m, "off");
        if (back !== null) {
          // The lost device lets go of the seat: its live connection closes.
          for (const ws of this.ctx.getWebSockets(String(side))) ws.close(4001, "This seat was taken on another device.");
          this.tellFoe(m, side, false);
          await this.changed(m, m.state, side, {
            title: `${m.names[side] ?? "Your opponent"} is back`,
            body: `${callOf(m, side)} took their seat again. The battle goes on.`,
          });
          return json({ token, side, view: viewOf(m, side) });
        }
        this.track(m, { guestCountry: req.headers.get(COUNTRY_HEADER) });
        await this.changed(m, m.state, side, {
          title: `${m.names[side] ?? "Your opponent"} has joined`,
          body: `The battle begins: ${callOf(m, side)} accepted your invite. Place your bid.`,
        });
        return json({ token, side, view: viewOf(m, side) });
      }

      if (parts[0] === "ws") {
        if (req.headers.get("Upgrade") !== "websocket") throw new MatchError("Expected a WebSocket.", 426);
        const side = sideOf(m, url.searchParams.get("token"));
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1], [String(side)]);
        pair[1].serializeAttachment({ side, visible: true, at: now } satisfies SocketInfo);
        pair[1].send(JSON.stringify({ type: "view", view: viewOf(m, side) }));
        // The opponent hears of this player with the app's first "visible", which it sends at once: it may be in the background.
        this.sendPresence(m, pair[1], this.online(side === 0 ? 1 : 0));
        return new Response(null, { status: 101, webSocket: pair[0] });
      }

      const side = sideOf(m, bearer(req));
      if (parts.length === 0 && req.method === "GET") return json(viewOf(m, side));
      if (parts[0] === "summary" && req.method === "GET") return json(summaryOf(m, side));
      if (parts[0] === "history" && req.method === "GET") {
        const replay = replayOf(m, side);
        if (!replay) throw new MatchError("This battle was started before analysis was available.", 404);
        return json({ version: viewOf(m, side).version, ...replay });
      }
      if (parts[0] === "action" && req.method === "POST") {
        const { action } = await body<{ action: Parameters<typeof act>[2] }>(req);
        act(m, side, action, now);
        await this.changed(m, before, side);
        return json(viewOf(m, side));
      }
      if (parts[0] === "undo" && req.method === "POST") {
        undo(m, side, now);
        await this.save(m);
        this.broadcast(m);
        return json(viewOf(m, side));
      }
      if (parts[0] === "withdraw" && req.method === "POST") {
        if (m.startedAt) throw new MatchError("Your opponent has just joined: the battle is on.", 409);
        if (m.open) this.onBoard(m, "off");
        for (const ws of this.ctx.getWebSockets()) ws.close(1000, "expired");
        this.match = null;
        await this.ctx.storage.deleteAlarm();
        await this.ctx.storage.deleteAll();
        return new Response(null, { status: 204 });
      }
      if (parts[0] === "rematch" && req.method === "POST") {
        // The opponent asked first: into the battle they made, unless they have called it off since.
        const asked = m.rematch;
        if (asked && asked.by !== side) {
          const there = asked.taken || (await this.env.GAMES.get(this.env.GAMES.idFromName(asked.id)).fetch(`https://room/invite/${asked.invite}`)).ok;
          if (there) {
            asked.taken = true;
            await this.save(m);
            this.broadcast(m);
            return json({ join: { id: asked.id, invite: asked.invite } });
          }
          m.rematch = undefined;
        }
        const id = randomId(9);
        const create = new Request(`https://room/create/${id}`, { method: "POST", body: JSON.stringify(rematchOptions(m, side)) });
        const country = req.headers.get(COUNTRY_HEADER);
        if (country) create.headers.set(COUNTRY_HEADER, country);
        const res = await this.env.GAMES.get(this.env.GAMES.idFromName(id)).fetch(create);
        const made = (await res.json()) as { id: string; invite: string; error?: string };
        if (!res.ok) throw new MatchError(made.error ?? "The rematch could not be made.", res.status);
        // While that battle was being made, the opponent can have asked too: theirs is kept.
        if (m.rematch && (m.rematch as { by: Side }).by !== side) return json({ join: { id: m.rematch.id, invite: m.rematch.invite } });
        m.rematch = { id, invite: made.invite, by: side };
        await this.save(m);
        this.broadcast(m);
        this.ctx.waitUntil(this.notify(m, side === 0 ? 1 : 0, rematchNotice(m, side)));
        return json(made);
      }
      if (parts[0] === "reopen" && req.method === "POST") {
        const invite = reopenSeat(m, side, randomId(12), now);
        await this.save(m);
        return json({ invite });
      }
      if (parts[0] === "resign" && req.method === "POST") {
        resign(m, side, now);
        await this.changed(m, before, side);
        return json(viewOf(m, side));
      }
      if (parts[0] === "chat" && req.method === "POST") {
        const { text } = await body<{ text?: unknown }>(req);
        const msg = say(m, side, text, now);
        await this.save(m);
        this.broadcast(m);
        const note = chatNotice(m, msg);
        if (note) this.ctx.waitUntil(this.notify(m, side === 0 ? 1 : 0, note, true));
        return json(viewOf(m, side));
      }
      if (parts[0] === "mute" && req.method === "POST") {
        const { muted } = await body<{ muted?: boolean }>(req);
        setMuted(m, side, !!muted);
        await this.save(m);
        return json(viewOf(m, side));
      }
      if (parts[0] === "unpush" && req.method === "POST") {
        const { endpoint } = await body<{ endpoint: string }>(req);
        dropPushFor(m, side, endpoint);
        await this.save(m);
        return json(viewOf(m, side));
      }
      if (parts[0] === "push" && req.method === "POST") {
        const { subscription } = await body<{ subscription: Parameters<typeof addPush>[2] }>(req);
        addPush(m, side, subscription);
        await this.save(m);
        return json(viewOf(m, side));
      }
      throw new MatchError("Not found.", 404);
    } catch (e) {
      return fail(e, this.env, this.ctx);
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    if (!info || typeof message !== "string") return;
    try {
      const msg = JSON.parse(message) as { type?: string; visible?: boolean; hidden?: boolean };
      const foe: Side = info.side === 0 ? 1 : 0;
      if (msg.type === "visible") {
        ws.serializeAttachment({ ...info, visible: !!msg.visible, at: Date.now() } satisfies SocketInfo);
        const m = await this.load();
        if (typeof msg.hidden === "boolean" && setHidden(m, info.side, msg.hidden)) {
          await this.save(m);
          this.tellFoe(m, foe, this.online(foe));
        }
        this.tellFoe(m, info.side, this.online(info.side));
        this.onBoard(m, this.online(info.side) ? "here" : "away");
      } else if (msg.type === "ping") {
        const was = this.online(info.side);
        ws.serializeAttachment({ ...info, at: Date.now() } satisfies SocketInfo);
        ws.send(JSON.stringify({ type: "pong" }));
        // Nothing announces an opponent whose signal dropped, so every ping asks again.
        const m = await this.load();
        this.sendPresence(m, ws, this.online(foe));
        if (!was && this.online(info.side)) this.tellFoe(m, info.side, true);
        if (this.online(info.side)) this.onBoard(m, "here");
      }
    } catch {
      /* ignore malformed messages, and a battle that is gone */
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      /* already closed */
    }
    await this.left(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.left(ws);
  }

  /** A connection is gone: the opponent hears whether this player is still online on another device. */
  private async left(ws: WebSocket) {
    const info = ws.deserializeAttachment() as SocketInfo | null;
    if (!info) return;
    try {
      const m = await this.load();
      const still = this.online(info.side, ws);
      this.tellFoe(m, info.side, still);
      if (!still) this.onBoard(m, "away");
    } catch {
      /* the battle is gone */
    }
  }

  async alarm() {
    let m: Match;
    try {
      m = await this.load();
    } catch {
      return;
    }
    const now = Date.now();
    if (expired(m, now)) {
      if (m.open) this.onBoard(m, "off");
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, "expired");
      this.match = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    const before = m.state;
    if (timeouts(m, now) !== null) {
      await this.changed(m, before, null);
      return;
    }
    // An hour left on an async clock: one extra notification.
    const warn = dueWarnings(m, now);
    await this.save(m);
    await Promise.all(warn.map((side) => this.notify(m, side, warningNotice(m, side))));
  }
}

// ------------------------------------------------------------------ waiting room

/** Keeps the board of the waiting room (see waitingRoom.ts): the matches put themselves on it and take themselves off. */
export class WaitingRoom extends DurableObject<Env> {
  private async all(): Promise<Posting[]> {
    return [...(await this.ctx.storage.list<Posting>({ prefix: "open:" })).values()];
  }

  /** False when this player holds too many places already. */
  async add(p: Posting): Promise<boolean> {
    const now = Date.now();
    const all = await this.all();
    for (const old of all) if (outdated(old, now)) await this.remove(old.id);
    if (!roomFor(all, p.sender, now)) return false;
    await this.ctx.storage.put(`open:${p.id}`, p);
    return true;
  }

  /** The host is there, or has left the screen. */
  async touch(id: string, here: boolean): Promise<void> {
    const p = await this.ctx.storage.get<Posting>(`open:${id}`);
    if (p) await this.ctx.storage.put(`open:${id}`, { ...p, seen: here ? Date.now() : 0 });
  }

  async remove(id: string): Promise<void> {
    await this.ctx.storage.delete(`open:${id}`);
  }

  async list(): Promise<OpenBattle[]> {
    return board(await this.all(), Date.now());
  }
}

// ------------------------------------------------------------------ the test version

/**
 * Keeps the devices that hear of a new test version, and which one the site had when it was last looked at (see
 * testers.ts).
 */
export class Testers extends DurableObject<Env> {
  private async devices(): Promise<PushSub[]> {
    return (await this.ctx.storage.get<PushSub[]>("devices")) ?? [];
  }

  /** This device hears of a new test version from now on. True when it did not yet. */
  async add(sub: PushSub): Promise<boolean> {
    const { devices, added } = withTester(await this.devices(), sub);
    await this.ctx.storage.put("devices", devices);
    return added;
  }

  async drop(endpoint: string): Promise<void> {
    await this.ctx.storage.put("devices", withoutTester(await this.devices(), endpoint));
  }

  /**
   * Look which test version the site has, and tell the devices when it is a new one. Gives that version's commit (null:
   * the site has none, or cannot be reached) and how many devices were told of it now.
   */
  async look(): Promise<{ commit: string | null; told: number }> {
    const vapid = vapidOf(this.env);
    const testUrl = this.env.TEST_URL;
    if (!testUrl) return { commit: null, told: 0 };
    let site: ReturnType<typeof versionOf> = null;
    try {
      const res = await fetch(versionUrl(testUrl, Date.now()), { cache: "no-store" });
      if (res.ok) site = versionOf(await res.json());
    } catch (e) {
      console.error("the test version could not be looked at", e);
    }
    if (!site) return { commit: null, told: 0 };
    // Read and kept in one go: a second look that comes while the devices are told finds it kept, and tells nobody.
    const last = (await this.ctx.storage.get<string>("last")) ?? null;
    if (last !== site.commit) await this.ctx.storage.put("last", site.commit);
    if (!vapid || !isNews(site, last)) return { commit: site.commit, told: 0 };
    const msg = newsOf(site, testUrl);
    const { told, gone } = await tellAll(await this.devices(), (sub) => sendPush(vapid, sub, msg));
    // (As the list is by now: a device may have asked in the meantime.)
    if (gone.length) await this.ctx.storage.put("devices", (await this.devices()).filter((d) => !gone.includes(d.endpoint)));
    return { commit: site.commit, told };
  }
}

// ------------------------------------------------------------------ feedback limit

/**
 * Counts what one sender asks for in an hour: feedback messages (at most FEEDBACK_PER_HOUR), or what else gives its
 * own most in the address (?max=, as a test notification does). Each kind has an object of its own (see senderKey).
 */
export class FeedbackLimiter extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const max = Number(new URL(req.url).searchParams.get("max")) || FEEDBACK_PER_HOUR;
    const times = ((await this.ctx.storage.get<number[]>("times")) ?? []).filter((t) => t > now - hour);
    if (times.length >= max) return new Response(null, { status: 429 });
    times.push(now);
    await this.ctx.storage.put("times", times);
    await this.ctx.storage.setAlarm(now + hour);
    return new Response(null, { status: 204 });
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

// ------------------------------------------------------------------ statistics

/**
 * Keeps the statistics: one row per battle in SQLite (see stats.ts), with no
 * player data in it (only the country it was played from), one per error (errors.ts), and per day how many devices
 * played (active.ts). Matches add their own rows; the app reports offline battles, errors and a day of play, at most
 * REPORTS_PER_HOUR of each per sender.
 */
export class Stats extends DurableObject<Env> {
  /** Reports per sender in the current hour. Only in memory: forgotten when the object sleeps, which only loosens the limit. */
  private reports = new Map<string, number>();
  private hour = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(SCHEMA_SQL);
    ctx.storage.sql.exec(ERRORS_SCHEMA_SQL);
    // A table made before the country columns gets them.
    const columns = ctx.storage.sql.exec<{ name: string }>("PRAGMA table_info(games)").toArray().map((c) => c.name);
    for (const statement of upgradeSql(columns)) ctx.storage.sql.exec(statement);
    ctx.storage.sql.exec(PLAYERS_SCHEMA_SQL);
    ctx.storage.sql.exec(STARTED_INDEX_SQL);
    ctx.storage.sql.exec(RUNNING_INDEX_SQL);
  }

  record(r: GameRecord): void {
    this.ctx.storage.sql.exec(UPSERT_SQL, ...valuesOf(r));
  }

  /** An offline battle reported by the app: false when the sender has sent too many this hour. */
  report(r: GameRecord, sender: string): boolean {
    if (!this.allowed(sender)) return false;
    this.record(r);
    return true;
  }

  /** An error reported by the app (false when the sender has sent too many this hour), or one of the server itself. */
  recordError(r: ErrorRecord, sender?: string): boolean {
    if (sender && !this.allowed(sender)) return false;
    this.ctx.storage.sql.exec(ERROR_SQL, ...errorValues(r));
    this.ctx.storage.sql.exec(DROP_ERRORS_SQL, r.last);
    return true;
  }

  /** A device plays, and was counted on `last` before. Returns today, or null when the sender has sent too many this hour. */
  countPlayer(last: string | null, sender: string): string | null {
    if (!this.allowed(sender)) return null;
    const { today, add, drop } = moveOf(last, Date.now());
    if (drop) this.ctx.storage.sql.exec(DROP_PLAYER_SQL, drop);
    if (add) this.ctx.storage.sql.exec(ADD_PLAYER_SQL, today);
    return today;
  }

  active(): Active {
    const now = Date.now();
    return activeOf(this.ctx.storage.sql.exec<ActiveRow>(ACTIVE_SQL, ...activeSince(now)).one(), now);
  }

  private allowed(sender: string): boolean {
    const hour = Math.floor(Date.now() / (60 * 60 * 1000));
    if (hour !== this.hour) {
      this.hour = hour;
      this.reports.clear();
    }
    const n = this.reports.get(sender) ?? 0;
    if (n >= REPORTS_PER_HOUR) return false;
    this.reports.set(sender, n + 1);
    return true;
  }

  summary(): StatsSummary {
    const rows = this.ctx.storage.sql.exec<GameRecord>("SELECT * FROM games").toArray();
    return { ...summarize(rows, Date.now()), errors: this.ctx.storage.sql.exec<ErrorRecord>(ERRORS_SQL).toArray() };
  }
}
