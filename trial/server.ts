// An online server inside the page: a real match (server/src/match.ts) against
// "Thoran", whom the simple computer plays. It answers the calls the battle
// screen makes to the server, so an online battle can be shown and played
// without one. A new battle can be made in the camp (Thoran joins it with
// trial.foeJoins()), and trial.fillBoard() puts two in the waiting room. With
// `notify` in the address the device has notifications on, and the test
// notification of Settings goes to this server. What it does not know gets an
// error, as a server that is out of reach would give.
import { aiAction } from "../src/game/engine/ai";
import { type Side, other } from "../src/game/engine/data";
import { mustAct } from "../src/game/engine/engine";
import type { OnlineEntry, OpenBattle } from "../src/game/online";
import { exampleStats } from "./stats";
import { type CreateOptions, type Match, act, createMatch, joinMatch, pushSubOf, replayOf, resign, say, setMuted, summaryOf, undo, viewOf } from "../server/src/match";
import { TEST_GONE } from "../server/src/webpush";

const HOST = (import.meta.env.VITE_ONLINE_SERVER as string).replace(/\/+$/, "");
const HOUR = 3_600_000;
export const FOE = "Thoran";

/** Where the battle stands: my bid, waiting for Thoran's bid, my orders, my orders after three or more of Thoran's, Thoran's, or won by me. */
export type Stage = "bid" | "wait" | "orders" | "away" | "foe" | "over";

let match: Match;
let me: Side = 0;
/** Every battle of this player here: the one asked for is the one that is played (`match`). */
const all = new Map<string, { match: Match; me: Side }>();
let foeOnline = false;
let games: OpenBattle[] = [];
let timer = 0;
const sockets = new Set<FakeSocket>();

/** How many orders and bids there were when I gave my last one. */
const lastSeen = (m: Match) => m.actions.findLastIndex((a) => a.side === me) + 1;

/** Is the battle at this stage now, with me to be shown it? */
function reached(m: Match, stage: Stage): boolean {
  const s = m.state;
  const foe = other(me);
  if (stage === "over") return s.winner === me;
  if (s.phase === "bid") return (stage === "bid" && !s.bidReady[me] && !s.bidReady[foe]) || (stage === "wait" && s.bidReady[me] && !s.bidReady[foe]);
  if (s.retreat?.length) return false;
  if (stage === "orders") return s.active === me && s.players[me].hand.length === 3;
  if (stage === "away") return s.active === me && m.actions.length - lastSeen(m) >= 3;
  return stage === "foe" && s.active === foe && s.players[foe].hand.length === 2;
}

/** A battle against Thoran, played from its opening to `stage` in round `round` (or the first later round that gets there). */
export function begin(stage: Stage, side: Side, scenarioId: string, round: number, name = FOE): void {
  me = side;
  stop();
  const foe = other(me);
  for (let seed = 7; seed < 80; seed++) {
    let clock = Date.now() - 80 * HOUR;
    const m = createMatch({ id: `trial-${stage}-${side}-${name}`, scenarioId, clock: "async", hostSide: me, hostToken: "me", invite: "invite", seed, now: clock - 10 * HOUR });
    joinMatch(m, "invite", "foe", clock, name);
    for (let n = 0; n < 400; n++) {
      const s = m.state;
      if ((s.round >= round || stage === "over") && reached(m, stage)) {
        // The clocks began in the past; what is left of them is shown.
        m.deadlines = m.deadlines.map((d) => (d === null ? null : Date.now() + 21.5 * HOUR)) as Match["deadlines"];
        match = m;
        all.set(m.id, { match, me });
        return;
      }
      if (s.phase === "over") break;
      // I bid first, so that a battle can stand at waiting for Thoran's bid.
      const who: Side = s.phase !== "bid" ? s.active : s.bidReady[me] ? foe : me;
      const action = aiAction(s, who);
      if (!action) break;
      act(m, who, action, (clock += HOUR / 6));
    }
  }
  throw new Error(`No battle on ${scenarioId} gets to "${stage}" in round ${round}.`);
}

/** An invite that nobody has taken yet. */
export function invite(side: Side, scenarioId: string): void {
  me = side;
  match = createMatch({ id: `trial-invite-${side}`, scenarioId, clock: "async", hostSide: me, hostToken: "me", invite: "invite", seed: 7, now: Date.now() - 5 * HOUR });
  all.set(match.id, { match, me });
}
/** I lost this battle: it ran to its end, or I gave up. */
export function iResign(): void {
  resign(match, me, Date.now());
}

/** The battle as the app keeps it in its list ("mordaunted:online"); `away`: this device has not shown Thoran's last orders. */
export const entry = (away = false): OnlineEntry => ({ id: match.id, token: "me", side: me, scenarioId: match.scenarioId, clock: "async", createdAt: Date.now() - 90 * HOUR, status: match.result ? "over" : match.startedAt ? "playing" : "waiting", opponent: match.startedAt ? (viewOf(match, me).names[other(me)] ?? FOE) : null, ...(match.startedAt ? {} : { invite: "invite" }), seen: away ? lastSeen(match) : match.actions.length });

const view = () => JSON.parse(JSON.stringify(viewOf(match, me)));
const push = () => sockets.forEach((s) => s.tell({ type: "view", view: view() }));

/** Thoran opens the battle, or closes it: the dot before the name. */
export function setFoeOnline(on: boolean): void {
  foeOnline = on;
  sockets.forEach((s) => s.tell({ type: "presence", foe: on }));
}
/** The time left for the current move (ms). */
export function setTime(ms: number): void {
  match.deadlines = match.deadlines.map((d) => (d === null ? null : Date.now() + ms)) as Match["deadlines"];
  push();
}
/** Thoran thinks for a while and then acts, for as long as it is Thoran's move. */
export function letFoeMove(wait = 3500): void {
  stop();
  if (match.result || !mustAct(match.state, other(me))) return;
  timer = window.setTimeout(() => {
    const action = aiAction(match.state, other(me));
    if (action) act(match, other(me), action, Date.now());
    push();
    letFoeMove(2600);
  }, wait);
}
export const stop = (): void => window.clearTimeout(timer);
/** Thoran gives up: the battle is over. */
export function foeResigns(): void {
  resign(match, other(me), Date.now());
  push();
}
/** Thoran takes the battle I just made. */
export function foeJoins(): void {
  joinMatch(match, match.invite!, "foe", Date.now(), FOE);
  setFoeOnline(true);
  letFoeMove();
}
/** Two players wait in the waiting room; the camp sees them within 10 seconds. */
export function fillBoard(): void {
  const waits = (host: string, scenarioId: string, clock: "realtime" | "async", side: Side, min: number): OpenBattle => ({ id: `open-${host}`, invite: "invite", host, scenarioId, clock, side, control: "normandy", reinforcements: false, createdAt: Date.now() - min * 60_000 });
  games = [waits(FOE, "walledtown", "realtime", 1, 3), waits("Idril", "osgiliath", "async", 0, 190)];
}
/** Notifications on this device: off (as in a browser that was never asked), on, or on but `lapsed` (its push service no longer knows the device). */
let notifies: "on" | "lapsed" | null = null;

/**
 * This device has notifications on, as far as the game can tell: it is allowed to show them and has a subscription,
 * which the switch in Settings ends and makes again. No push service is behind it: the test notification of Settings
 * comes to this server, which takes it (`on`) or answers as for a subscription that has lapsed (`lapsed`).
 */
export function deviceNotifies(how: "on" | "lapsed"): void {
  notifies = how;
  let subscribed = true;
  const json = { endpoint: "https://push.invalid/trial", keys: { p256dh: "trial", auth: "trial" } };
  const sub = { ...json, toJSON: () => json, unsubscribe: async () => !(subscribed = false) };
  const registration = { pushManager: { getSubscription: async () => (subscribed ? sub : null), subscribe: async () => ((subscribed = true), sub) } };
  const set = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, value });
  set(window, "Notification", { permission: "granted", requestPermission: async () => "granted" });
  set(window, "PushManager", class {});
  // A page that may keep nothing (an artifact) has no service worker at all.
  if (!("serviceWorker" in navigator)) set(navigator, "serviceWorker", { controller: null, addEventListener() {} });
  set(navigator.serviceWorker, "getRegistration", async () => registration);
  set(navigator.serviceWorker, "register", async () => registration);
  set(navigator.serviceWorker, "ready", Promise.resolve(registration));
}

/** The connection drops. */
export const drop = (): void => [...sockets].forEach((s) => s.close(1006));

function answer(path: string, body: { action?: never; text?: string; muted?: boolean; subscription?: unknown } & Partial<Omit<CreateOptions, "side">> & { side?: Side | "random"; name?: string }): [status: number, data: unknown] {
  const now = Date.now();
  try {
    if (path === "/games/status") return [200, { games: ((body as { games?: { id: string }[] }).games ?? []).flatMap(({ id }) => (all.has(id) ? [summaryOf(all.get(id)!.match, all.get(id)!.me)] : [])) }];
    // Another battle than the last one: that one is played from here on.
    const asked = all.get(path.split("/")[2]);
    if (asked && asked.match !== match) {
      stop();
      ({ match, me } = asked);
    }
    if (path.endsWith("/action")) {
      act(match, me, body.action!, now);
      setFoeOnline(true);
      letFoeMove();
    } else if (path.endsWith("/undo")) undo(match, me, now);
    else if (path.endsWith("/chat")) say(match, me, body.text, now);
    else if (path.endsWith("/mute")) setMuted(match, me, !!body.muted);
    else if (path.endsWith("/history")) return [200, { version: view().version, ...replayOf(match, me) }];
    else if (path === "/waiting") return [200, { games }];
    else if (path === "/stats") return [200, exampleStats(now)];
    else if (path === "/games") {
      me = body.side === 0 || body.side === 1 ? body.side : 0;
      match = createMatch({ ...body, id: `trial-new-${now}`, scenarioId: body.scenarioId!, clock: body.clock!, hostSide: me, hostToken: "me", hostName: body.name, invite: "invite", seed: 7, now });
      all.set(match.id, { match, me });
      return [201, { id: match.id, token: "me", side: me, invite: "invite", view: view() }];
    } else if (path === "/vapid") return [200, { publicKey: notifies ? "dHJpYWw" : null }];
    else if (path === "/push/test" && notifies) {
      pushSubOf(body.subscription);
      return notifies === "lapsed" ? [TEST_GONE.status, { error: TEST_GONE.error }] : [200, { sent: true }];
    }
    else if (!/^\/games\/[^/]+$/.test(path)) return [404, { error: "The trial version has no server for this." }];
    return [200, view()];
  } catch (e) {
    return [409, { error: (e as Error).message }];
  }
}

/** Puts the server in the page: its address goes to `answer`, everything else out as before. */
export function install(): void {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith(HOST)) return realFetch(input, init);
    const [status, data] = answer(url.slice(HOST.length), init?.body ? JSON.parse(String(init.body)) : {});
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
  (window as { WebSocket: unknown }).WebSocket = FakeSocket;
}

class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  constructor() {
    window.setTimeout(() => {
      if (this.readyState) return;
      this.readyState = 1;
      sockets.add(this);
      this.onopen?.();
      this.tell({ type: "presence", foe: foeOnline });
    }, 20);
  }
  tell(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  send() {}
  close(code = 1000) {
    this.readyState = 3;
    sockets.delete(this);
    this.onclose?.({ code, reason: "" });
  }
}
