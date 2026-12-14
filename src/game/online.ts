// Online play: talks to the Mordaunted server (server/), remembers this
// device's online battles and sets up push notifications.
//
// No account is needed: whoever creates a battle gets a secret token for
// their side and an invite link for the opponent, who gets their own token
// when they accept it. The tokens stay in this browser's localStorage.

import type { Side } from "./engine/data";
import type { Action, GameState } from "./engine/engine";

export type Clock = "realtime" | "async";

export const CLOCKS: Record<Clock, { name: string; text: string }> = {
  realtime: { name: "Realtime", text: "Play in one sitting: at most 10 minutes for each turn." },
  async: { name: "Async", text: "Play at your own pace: up to 24 hours for each move, with a notification when it is your turn." },
};

/** The server's view of a match for one player (see server/src/match.ts). */
export interface MatchView {
  id: string;
  side: Side;
  scenarioId: string;
  clock: Clock;
  status: "waiting" | "playing" | "over";
  deadlines: [number | null, number | null];
  result: null | { winner: Side; by: "victory" | "resign" | "timeout"; at: number };
  game: GameState;
  version: number;
  push: boolean;
}

/** One online battle this device takes part in. */
export interface OnlineEntry {
  id: string;
  token: string;
  side: Side;
  scenarioId: string;
  clock: Clock;
  /** Join key, kept by the host to share the invite link again. */
  invite?: string;
  createdAt: number;
  /** Last known state, for the list of battles. */
  status?: MatchView["status"];
  myMove?: boolean;
  won?: boolean;
}

/** Server address, set at build time (VITE_ONLINE_SERVER). */
export const SERVER = ((import.meta.env.VITE_ONLINE_SERVER as string | undefined) ?? "").replace(/\/+$/, "");
export const onlineAvailable = SERVER !== "";

// ------------------------------------------------------------------ storage

const LIST_KEY = "mordaunted:online";

export function listGames(): OnlineEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]") as OnlineEntry[];
    return Array.isArray(list) ? list.filter((e) => e && e.id && e.token) : [];
  } catch {
    return [];
  }
}

function storeGames(list: OnlineEntry[]) {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export function saveGame(entry: OnlineEntry) {
  storeGames([entry, ...listGames().filter((e) => e.id !== entry.id)]);
}

export function forgetGame(id: string) {
  storeGames(listGames().filter((e) => e.id !== id));
}

/** Update the stored summary of a battle from a fresh view. */
export function noteView(view: MatchView): OnlineEntry | null {
  const entry = listGames().find((e) => e.id === view.id);
  if (!entry) return null;
  const next: OnlineEntry = {
    ...entry,
    status: view.status,
    myMove: view.status === "playing" && mustMove(view),
    won: view.result ? view.result.winner === view.side : undefined,
  };
  if (view.status !== "waiting") delete next.invite;
  storeGames(listGames().map((e) => (e.id === entry.id ? next : e)));
  return next;
}

export const mustMove = (view: MatchView, side: Side = view.side) => {
  const g = view.game;
  if (g.phase === "bid") return !g.bidReady[side];
  return g.phase === "play" && g.active === side;
};

export const inviteUrl = (id: string, invite: string) =>
  `${location.origin}${import.meta.env.BASE_URL}play/?join=${encodeURIComponent(`${id}.${invite}`)}`;

// ------------------------------------------------------------------ API

export class OnlineError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  if (!SERVER) throw new OnlineError("Online play is not set up for this site.");
  let res: Response;
  try {
    res = await fetch(`${SERVER}${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: {
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new OnlineError("Could not reach the server. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new OnlineError(data.error ?? `Server error ${res.status}.`, res.status);
  return data;
}

export const api = {
  create: (scenarioId: string, clock: Clock, side: Side | "random") =>
    call<{ id: string; token: string; side: Side; invite: string; view: MatchView }>("/games", { body: { scenarioId, clock, side } }),
  preview: (id: string, invite: string) =>
    call<{ id: string; scenarioId: string; clock: Clock; side: Side }>(`/games/${encodeURIComponent(id)}/invite/${encodeURIComponent(invite)}`),
  join: (id: string, invite: string) => call<{ token: string; side: Side; view: MatchView }>(`/games/${encodeURIComponent(id)}/join`, { body: { invite } }),
  get: (e: OnlineEntry) => call<MatchView>(`/games/${e.id}`, { token: e.token }),
  act: (e: OnlineEntry, action: Action) => call<MatchView>(`/games/${e.id}/action`, { token: e.token, body: { action } }),
  resign: (e: OnlineEntry) => call<MatchView>(`/games/${e.id}/resign`, { token: e.token, body: {} }),
  push: (e: OnlineEntry, subscription: PushSubscriptionJSON) => call<MatchView>(`/games/${e.id}/push`, { token: e.token, body: { subscription } }),
  vapid: () => call<{ publicKey: string | null }>("/vapid"),
};

/** Parse "?join=<id>.<key>" from the address bar. */
export function inviteFromUrl(): { id: string; invite: string } | null {
  const raw = new URLSearchParams(location.search).get("join");
  const m = raw?.match(/^([A-Za-z0-9_-]{6,32})\.([A-Za-z0-9_-]{6,64})$/);
  return m ? { id: m[1], invite: m[2] } : null;
}

/** "?game=<id>" from a notification. */
export const gameFromUrl = () => new URLSearchParams(location.search).get("game");

/** Remove ?join / ?game from the address bar once handled. */
export function clearUrl() {
  history.replaceState(null, "", location.pathname);
}

// ------------------------------------------------------------------ live updates

export type LinkStatus = "connecting" | "live" | "offline";

/**
 * Keep a WebSocket to the battle open: every change arrives as a new view.
 * Reconnects with backoff, and tells the server whether the app is on screen
 * so it only sends push notifications when it is not.
 */
export function connect(entry: OnlineEntry, onView: (v: MatchView) => void, onStatus: (s: LinkStatus) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let timer = 0;
  let ping = 0;
  const visible = () => document.visibilityState === "visible";
  const sendVisible = () => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "visible", visible: visible() }));
  };
  const open = () => {
    if (closed) return;
    onStatus("connecting");
    const url = `${SERVER.replace(/^http/, "ws")}/games/${entry.id}/ws?token=${encodeURIComponent(entry.token)}`;
    ws = new WebSocket(url);
    ws.onopen = () => {
      retry = 0;
      onStatus("live");
      sendVisible();
      ping = window.setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('{"type":"ping"}'), 30_000);
    };
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data as string) as { type: string; view?: MatchView };
        if (msg.type === "view" && msg.view) onView(msg.view);
      } catch {
        /* ignore */
      }
    };
    ws.onclose = (e) => {
      window.clearInterval(ping);
      if (closed) return;
      onStatus("offline");
      // 1008/4xxx-like closes from a deleted battle: stop trying.
      if (e.code === 1000 && e.reason === "expired") return;
      timer = window.setTimeout(open, Math.min(30_000, 1000 * 2 ** retry++));
    };
  };
  const onVisibility = () => {
    sendVisible();
    // Back on screen after a while: reconnect at once if the link dropped.
    if (visible() && (!ws || ws.readyState === WebSocket.CLOSED)) {
      window.clearTimeout(timer);
      retry = 0;
      open();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  open();
  return () => {
    closed = true;
    window.clearTimeout(timer);
    window.clearInterval(ping);
    document.removeEventListener("visibilitychange", onVisibility);
    ws?.close(1000);
  };
}

// ------------------------------------------------------------------ push notifications

export type PushSupport = "ok" | "unsupported" | "install" | "denied";

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Can this browser get push notifications, and if not, why? */
export function pushSupport(): PushSupport {
  const hasApi = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // iPhone and iPad only deliver web push to apps added to the Home Screen.
  if (isIos() && !standalone()) return "install";
  if (!hasApi) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

/** Register the service worker that shows notifications (once per page load). */
export function registerWorker(): Promise<ServiceWorkerRegistration> | null {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Ask permission (must follow a tap), subscribe this browser and register the
 * subscription for the battle. One subscription serves every battle.
 */
export async function enablePush(entry: OnlineEntry): Promise<MatchView> {
  const support = pushSupport();
  if (support === "install") throw new OnlineError("On iPhone and iPad, add Mordaunted to your Home Screen first (Share → Add to Home Screen), then open it from there.");
  if (support === "unsupported") throw new OnlineError("This browser does not support notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new OnlineError("Notifications are blocked. Allow them for this site in your browser settings.");
  const reg = await (registerWorker() ?? Promise.reject(new OnlineError("This browser does not support notifications.")));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await api.vapid();
    if (!publicKey) throw new OnlineError("The server has no notification keys set up.");
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  return api.push(entry, sub.toJSON());
}

/** Register this browser's existing subscription for another battle, without asking again. */
export async function reusePush(entry: OnlineEntry): Promise<MatchView | null> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return null;
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? api.push(entry, sub.toJSON()) : null;
}

/** Time left as "9:41" or "23 h", for the clock display. */
export function timeLeft(deadline: number, now: number): string {
  const ms = Math.max(0, deadline - now);
  if (ms >= 3_600_000) return `${Math.floor(ms / 3_600_000)} h ${Math.floor((ms % 3_600_000) / 60_000)} min`;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
