// Online play: talks to the Mordaunted server (server/), remembers this
// device's online battles and sets up push notifications.
//
// No account is needed: whoever creates a battle gets a secret token for
// their side and an invite link for the opponent, who gets their own token
// when they accept it. The tokens stay in this browser's localStorage.

import { isIos, isStandalone } from "./device";
import type { ControlRule, Side } from "./engine/data";
import { upgradeState } from "./engine/engine";
import { statusShown, watchStatusShown } from "./onlineStatus";
import type { Action, GameState } from "./engine/engine";

export type Clock = "realtime" | "async";

export const CLOCKS: Record<Clock, { name: string; text: string }> = {
  realtime: { name: "Realtime", text: "Play in one sitting, with at most 10 minutes for each turn: whoever runs out of time loses." },
  async: { name: "Async", text: "Play at your own pace, with up to 24 hours for each move: whoever runs out of time loses." },
};

/** One chat line (see server/src/match.ts). */
export interface ChatMessage {
  id: number;
  side: Side;
  text: string;
  at: number;
}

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
  /** Number of actions so far (missing: a server from before orders could be taken back). */
  moves?: number;
  /** This player can take back their last order. */
  undo?: boolean;
  /** The battle waits on the board of the waiting room. */
  open?: boolean;
  /** A rematch was asked for, by this player or the opponent, and whether it was accepted. */
  rematch?: null | { mine: boolean; taken: boolean };
  push: boolean;
  /** Per side: the player's name, if they gave one. */
  names: [string | null, string | null];
  /** The chat between the players (absent from servers before the chat). */
  chat?: ChatMessage[];
  /** This player has muted the opponent's chat. */
  muted?: boolean;
}

/** Short state of one battle from the server (see summaryOf in server/src/match.ts). */
export interface MatchSummary {
  id: string;
  side: Side;
  status: MatchView["status"];
  myMove: boolean;
  deadline: number | null;
  won: boolean | null;
  /** The round (missing: a server from before the list showed it). */
  round?: number;
  opponent: string | null;
  foeChat?: number;
  rematch?: boolean;
  updatedAt: number;
}

/** A battle on the board of the waiting room (see server/src/waitingRoom.ts). */
export interface OpenBattle {
  id: string;
  invite: string;
  host: string | null;
  scenarioId: string;
  clock: Clock;
  /** The side that is still free. */
  side: Side;
  control: ControlRule;
  reinforcements: boolean;
  createdAt: number;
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
  /** The round, once known. */
  round?: number;
  /** The opponent's name, once known. */
  opponent?: string | null;
  /** When my time for the current move runs out. */
  deadline?: number | null;
  updatedAt?: number;
  /** Id of the opponent's latest chat line, and of the last one read on this device. */
  foeChat?: number;
  chatSeen?: number;
  /** This player muted the opponent's chat. */
  muted?: boolean;
  /** The server no longer knows this battle (expired). */
  gone?: boolean;
  /** How many actions of the battle this device has shown: the opponent's later ones are played when it opens again. */
  seen?: number;
  /** The battle waits on the board of the waiting room for any opponent. */
  open?: boolean;
  /** Made as a rematch: the opponent was told, so there is no link to send. */
  rematchOf?: string;
  /** The battle is over and the opponent asks for a rematch. */
  rematch?: boolean;
  /** Notifications for this battle are off on this device (the others keep theirs). */
  quiet?: boolean;
}

/** Server address, set at build time (VITE_ONLINE_SERVER). */
export const SERVER = ((import.meta.env.VITE_ONLINE_SERVER as string | undefined) ?? "").replace(/\/+$/, "");
export const onlineAvailable = SERVER !== "";

// ------------------------------------------------------------------ storage

const LIST_KEY = "mordaunted:online";
const NAME_KEY = "mordaunted:name";

/** The name this device plays under online (shown to opponents). */
export function playerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setPlayerName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.slice(0, 24));
  } catch {
    /* storage unavailable */
  }
}

/** Your move first (the least time left on top), then their move, waiting, finished. */
export function sortGames(list: OnlineEntry[]): OnlineEntry[] {
  const rank = (e: OnlineEntry) => (e.gone ? 5 : e.status === "over" ? 4 : e.status === "waiting" ? 3 : e.myMove ? 0 : 1);
  return [...list].sort(
    (a, b) => rank(a) - rank(b) || (a.myMove && b.myMove ? (a.deadline ?? Infinity) - (b.deadline ?? Infinity) : (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)),
  );
}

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
  // Every change to the battles can change the badge on the app icon.
  void syncBadge(list);
}

export function saveGame(entry: OnlineEntry) {
  storeGames([entry, ...listGames().filter((e) => e.id !== entry.id)]);
}

/**
 * Call back when another tab or window of this site changes the list of
 * battles. On Android and computers the installed app shares its storage with
 * the browser it came from, so an invite accepted in the browser shows up in
 * the app too.
 */
export function watchGames(changed: () => void): () => void {
  const on = (e: StorageEvent) => {
    if (e.key === null || e.key === LIST_KEY) changed();
  };
  window.addEventListener("storage", on);
  return () => window.removeEventListener("storage", on);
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
    round: view.game.round,
    opponent: view.names?.[view.side === 0 ? 1 : 0] ?? entry.opponent ?? null,
    deadline: view.deadlines[view.side],
    foeChat: lastFoeChat(view),
    muted: !!view.muted,
    open: !!view.open,
    rematch: !!view.rematch && !view.rematch.mine && !view.rematch.taken,
    updatedAt: Date.now(),
  };
  if (view.status !== "waiting") delete next.invite;
  storeGames(listGames().map((e) => (e.id === entry.id ? next : e)));
  return next;
}

/**
 * Fetch the state of all of this device's unfinished battles in one request
 * and store it. Returns the updated list (sorted).
 */
export async function refreshGames(): Promise<OnlineEntry[]> {
  // A battle that ended in the last days is still asked after: the opponent may want a rematch.
  const recent = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const open = sortGames(listGames()).filter((e) => !e.gone && (e.status !== "over" || (e.updatedAt ?? 0) > recent));
  if (!SERVER || !open.length) return sortGames(listGames());
  const { games } = await call<{ games: Array<MatchSummary | { id: string; error: string; status: number }> }>("/games/status", {
    body: { games: open.slice(0, 50).map((e) => ({ id: e.id, token: e.token })) },
  });
  const byId = new Map(games.map((g) => [g.id, g]));
  const next = listGames().map((e): OnlineEntry => {
    const g = byId.get(e.id);
    if (!g) return e;
    if ("error" in g) return g.status === 404 ? { ...e, gone: true, myMove: false } : e;
    const fresh: OnlineEntry = {
      ...e,
      status: g.status,
      myMove: g.myMove,
      deadline: g.deadline,
      won: g.won ?? undefined,
      round: g.round ?? e.round,
      opponent: g.opponent ?? e.opponent ?? null,
      foeChat: g.foeChat ?? e.foeChat,
      rematch: !!g.rematch,
      updatedAt: g.updatedAt,
    };
    if (g.status !== "waiting") delete fresh.invite;
    return fresh;
  });
  storeGames(next);
  return sortGames(next);
}

/** Remember how much of a battle this device has shown. */
export function markSeen(gameId: string, moves: number) {
  const list = listGames();
  const entry = list.find((e) => e.id === gameId);
  if (!entry || entry.seen === moves) return;
  storeGames(list.map((e) => (e.id === gameId ? { ...e, seen: moves } : e)));
}

/** Id of the opponent's latest chat line in a view (0: none). */
export const lastFoeChat = (view: MatchView) => [...(view.chat ?? [])].reverse().find((c) => c.side !== view.side)?.id ?? 0;

/** Unread chat lines from the opponent in a stored battle (muted chats never count). */
export const unreadChat = (e: OnlineEntry) => !e.muted && (e.foeChat ?? 0) > (e.chatSeen ?? 0);

/** Remember that this device has read the chat up to line `id`. */
export function markChatSeen(gameId: string, id: number) {
  const list = listGames();
  const entry = list.find((e) => e.id === gameId);
  if (!entry || (entry.chatSeen ?? 0) >= id) return;
  storeGames(list.map((e) => (e.id === gameId ? { ...e, chatSeen: id } : e)));
}

/**
 * The battles the badge on the app icon counts: those waiting for this
 * player's move, and those with an unread chat line (a battle counts once).
 */
export function badgeGames(list: OnlineEntry[]): { turn: string[]; chat: string[] } {
  const live = list.filter((e) => !e.gone);
  return { turn: live.filter((e) => e.myMove).map((e) => e.id), chat: live.filter(unreadChat).map((e) => e.id) };
}

export const badgeCount = (games: { turn: string[]; chat: string[] }) => new Set([...games.turn, ...games.chat]).size;

/** Where the app and the service worker keep the battles the badge counts: Cache Storage, as the worker has no localStorage. */
const BADGE_CACHE = "mordaunted-badge";
const badgeKey = () => new URL(`${import.meta.env.BASE_URL}__badge`, location.origin).href;

type Badging = { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/**
 * Show on the app icon how many battles wait for this player (iPhone and
 * iPad: the app on the Home Screen, with notifications allowed). The list is
 * stored for the service worker too, which counts on from it when a
 * notification comes in while the app is closed.
 */
export async function syncBadge(list: OnlineEntry[] = listGames()): Promise<void> {
  const games = badgeGames(list);
  try {
    if (typeof caches !== "undefined") await (await caches.open(BADGE_CACHE)).put(badgeKey(), new Response(JSON.stringify(games)));
  } catch {
    /* no storage: the worker counts from nothing */
  }
  const n = badgeCount(games);
  const nav = navigator as unknown as Badging;
  try {
    await (n ? nav.setAppBadge?.(n) : nav.clearAppBadge?.());
  } catch {
    /* notifications not allowed, or no badges on this device */
  }
}

export const mustMove = (view: MatchView, side: Side = view.side) => {
  const g = view.game;
  if (g.phase === "bid") return !g.bidReady[side];
  return g.phase === "play" && g.active === side;
};

export const inviteUrl = (id: string, invite: string) =>
  `${location.origin}${import.meta.env.BASE_URL}play/?join=${encodeURIComponent(`${id}.${invite}`)}`;

/**
 * A link to this player's own seat, to go on with the battle in the installed
 * app or on another device. Whoever has it plays this side: it is never for the
 * opponent. A battle still waiting for its opponent carries the invite along,
 * so the other device can share it too.
 */
/** One link with every battle on this device: to keep somewhere safe, or to bring them all to another device. */
export const backupUrl = (list: OnlineEntry[]) =>
  `${location.origin}${import.meta.env.BASE_URL}play/?seats=${list
    .filter((e) => !e.gone)
    .slice(0, 50)
    .map((e) => [e.id, e.token, ...(e.status === "waiting" && e.invite ? [e.invite] : [])].join("."))
    .join("~")}`;

/** Take battles from a backup link into this device's list: new ones are added, known ones get the backup's seat. */
export async function restoreSeats(seats: Seat[]): Promise<{ added: number; failed: number }> {
  let added = 0;
  let failed = 0;
  await Promise.all(
    seats.map(async (s) => {
      try {
        const view = await api.get(s);
        const known = listGames().find((e) => e.id === s.id);
        saveGame({
          ...(known ?? {}),
          id: s.id,
          token: s.token,
          side: view.side,
          scenarioId: view.scenarioId,
          clock: view.clock,
          ...(s.invite ? { invite: s.invite } : {}),
          createdAt: known?.createdAt ?? Date.now(),
          status: view.status,
          gone: false,
        });
        noteView(view);
        added++;
      } catch {
        failed++;
      }
    }),
  );
  return { added, failed };
}

export const seatUrl = (e: OnlineEntry, waiting = false) =>
  `${location.origin}${import.meta.env.BASE_URL}play/?seat=${encodeURIComponent([e.id, e.token, ...(waiting && e.invite ? [e.invite] : [])].join("."))}`;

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
  return upgradeIn(data);
}

/**
 * The game states in what the server sends (a view, a view in a reply, the
 * steps of a history), brought up to this version: a battle begun under an
 * older one can lack units and counts added since (see upgradeState).
 */
export function upgradeIn<T>(data: T): T {
  if (!data || typeof data !== "object") return data;
  const d = data as { game?: GameState; view?: { game?: GameState }; steps?: GameState[] };
  if (d.game?.units) d.game = upgradeState(d.game);
  if (d.view?.game?.units) d.view.game = upgradeState(d.view.game);
  if (Array.isArray(d.steps)) d.steps = d.steps.map((s) => (s?.units ? upgradeState(s) : s));
  return data;
}

export const api = {
  create: (scenarioId: string, clock: Clock, side: Side | "random", name: string, control: ControlRule, reinforcements: boolean, open = false) =>
    call<{ id: string; token: string; side: Side; invite: string; view: MatchView }>("/games", { body: { scenarioId, clock, side, name, control, reinforcements, ...(open ? { open } : {}) } }),
  /** The board of the waiting room: battles anyone may take. */
  waiting: () => call<{ games: OpenBattle[] }>("/waiting"),
  /** Call off a battle nobody has joined. */
  withdraw: (e: OnlineEntry) => call<object>(`/games/${e.id}/withdraw`, { token: e.token, body: {} }),
  /** A new battle with the sides swapped, or the invite to the one the opponent asked for first. */
  rematch: (e: OnlineEntry) =>
    call<{ id: string; token: string; side: Side; invite: string; view: MatchView; join?: undefined } | { join: { id: string; invite: string } }>(`/games/${e.id}/rematch`, { token: e.token, body: {} }),
  undo: (e: OnlineEntry) => call<MatchView>(`/games/${e.id}/undo`, { token: e.token, body: {} }),
  preview: (id: string, invite: string) =>
    call<{ id: string; scenarioId: string; clock: Clock; side: Side; host: string | null; rejoin?: boolean; control?: ControlRule; reinforcements?: boolean }>(
      `/games/${encodeURIComponent(id)}/invite/${encodeURIComponent(invite)}`,
    ),
  join: (id: string, invite: string, name: string) =>
    call<{ token: string; side: Side; view: MatchView }>(`/games/${encodeURIComponent(id)}/join`, { body: { invite, name } }),
  get: (e: Pick<OnlineEntry, "id" | "token">) => call<MatchView>(`/games/${e.id}`, { token: e.token }),
  act: (e: OnlineEntry, action: Action) => call<MatchView>(`/games/${e.id}/action`, { token: e.token, body: { action } }),
  /** A one-time link that lets the opponent back into their seat, when they lost it (new phone, app reinstalled). */
  reopen: (e: OnlineEntry) => call<{ invite: string }>(`/games/${e.id}/reopen`, { token: e.token, body: {} }),
  resign: (e: OnlineEntry) => call<MatchView>(`/games/${e.id}/resign`, { token: e.token, body: {} }),
  unpush: (e: OnlineEntry, endpoint: string) => call<MatchView>(`/games/${e.id}/unpush`, { token: e.token, body: { endpoint } }),
  push: (e: OnlineEntry, subscription: PushSubscriptionJSON) => call<MatchView>(`/games/${e.id}/push`, { token: e.token, body: { subscription } }),
  chat: (e: OnlineEntry, text: string) => call<MatchView>(`/games/${e.id}/chat`, { token: e.token, body: { text } }),
  mute: (e: OnlineEntry, muted: boolean) => call<MatchView>(`/games/${e.id}/mute`, { token: e.token, body: { muted } }),
  vapid: () => call<{ publicKey: string | null }>("/vapid"),
  /** One notification to this device, by the same road as one for a move: to see that they arrive. */
  testPush: (subscription: PushSubscriptionJSON) => call<{ sent: true }>("/push/test", { body: { subscription } }),
  /** Player feedback: the server turns it into a GitHub issue. */
  feedback: (input: { kind: string; message: string; context?: Record<string, string | number>; website?: string }) =>
    call<{ number: number; url: string }>("/feedback", { body: input }),
  /** Every earlier position as this player saw it, for analysis. */
  history: (e: OnlineEntry) => call<{ version: number; steps: GameState[]; at?: number[]; by?: Side[] }>(`/games/${e.id}/history`, { token: e.token }),
};

/** What a link can carry: an invite to accept, or a player's own seat, carried over from another device. */
export type Seat = { id: string; token: string; invite?: string };
export type LinkCode = { kind: "join"; id: string; invite: string } | ({ kind: "seat" } & Seat) | { kind: "backup"; seats: Seat[] };

const CODE = /^([A-Za-z0-9_-]{6,32})\.([A-Za-z0-9_-]{6,64})(?:\.([A-Za-z0-9_-]{6,64}))?$/;

/** A backup: seats joined by "~". */
function backupOf(raw: string): LinkCode | null {
  const seats: Seat[] = [];
  for (const part of raw.split("~")) {
    const code = codeOf("seat", part);
    if (code?.kind === "seat") seats.push({ id: code.id, token: code.token, ...(code.invite ? { invite: code.invite } : {}) });
  }
  return seats.length ? { kind: "backup", seats: seats.slice(0, 50) } : null;
}

function codeOf(kind: "join" | "seat", raw: string): LinkCode | null {
  const m = raw.match(CODE);
  if (!m) return null;
  if (kind === "seat") return { kind, id: m[1], token: m[2], ...(m[3] ? { invite: m[3] } : {}) };
  return m[3] ? null : { kind, id: m[1], invite: m[2] };
}

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * Find an invite or seat link in pasted or shared text: the link itself, a
 * message with the link in it (also one wrapped in another site's redirect),
 * or just the code after "join=".
 */
export function parseLink(text: string): LinkCode | null {
  for (const t of [text, decoded(text)]) {
    const b = t.match(/[?&#]seats=([A-Za-z0-9_.~-]+)/);
    if (b) return backupOf(b[1].replace(/\.+$/, ""));
    const m = t.match(/[?&#](join|seat)=([A-Za-z0-9_.-]+)/);
    // A link at the end of a sentence keeps its full stop.
    if (m) return codeOf(m[1] as "join" | "seat", m[2].replace(/\.+$/, ""));
  }
  return codeOf("join", text.trim().replace(/\.+$/, ""));
}

/** Text shared to the app from another app: Android's share sheet opens "?text=…" (see share_target in the manifest). */
const SHARED = ["url", "text", "title"];

/** The invite or seat link this page was opened with: "?join=…", "?seat=…", or in text shared to the app. */
export function linkFromUrl(): LinkCode | null {
  const q = new URLSearchParams(location.search);
  const seats = q.get("seats");
  if (seats) return backupOf(seats);
  for (const kind of ["join", "seat"] as const) {
    const raw = q.get(kind);
    if (raw) return codeOf(kind, raw);
  }
  for (const key of SHARED) {
    const found = parseLink(q.get(key) ?? "");
    if (found) return found;
  }
  return null;
}

/** Something was shared to the app, link or not. */
export const sharedToApp = () => {
  const q = new URLSearchParams(location.search);
  return SHARED.some((key) => q.has(key));
};

/** "?game=<id>" from a notification. */
export const gameFromUrl = () => new URLSearchParams(location.search).get("game");

/** Remove ?join, ?seat, ?game and shared text from the address bar once handled. */
export function clearUrl() {
  history.replaceState(null, "", location.pathname);
}

// ------------------------------------------------------------------ live updates

/** "taken": the seat was taken back on another device, so this one no longer plays it. */
export type LinkStatus = "connecting" | "live" | "offline" | "taken";

/**
 * Keep a WebSocket to the battle open: every change arrives as a new view.
 * Reconnects with backoff, and tells the server whether the app is on screen
 * so it only sends push notifications when it is not, and can show the
 * opponent who is there. `onFoe`: whether the opponent has the battle on
 * screen, or null while that is unknown (no connection, an older server, or
 * either player has the online status turned off).
 */
export function connect(entry: OnlineEntry, onView: (v: MatchView) => void, onStatus: (s: LinkStatus) => void, onFoe: (online: boolean | null) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let timer = 0;
  let ping = 0;
  const visible = () => document.visibilityState === "visible";
  const sendVisible = () => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "visible", visible: visible(), hidden: !statusShown() }));
  };
  const open = () => {
    if (closed) return;
    onStatus("connecting");
    onFoe(null);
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
        const msg = JSON.parse(e.data as string) as { type: string; view?: MatchView; foe?: boolean | null };
        if (msg.type === "view" && msg.view) onView(upgradeIn(msg.view));
        else if (msg.type === "presence") onFoe(msg.foe ?? null);
      } catch {
        /* ignore */
      }
    };
    ws.onclose = (e) => {
      window.clearInterval(ping);
      if (closed) return;
      onFoe(null);
      if (e.code === 4001) return onStatus("taken");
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
  const unwatchStatus = watchStatusShown(sendVisible);
  open();
  return () => {
    closed = true;
    window.clearTimeout(timer);
    window.clearInterval(ping);
    document.removeEventListener("visibilitychange", onVisibility);
    unwatchStatus();
    ws?.close(1000);
  };
}

// ------------------------------------------------------------------ push notifications

export type PushSupport = "ok" | "unsupported" | "install" | "denied";

export { isIos, isStandalone };

/** Can this browser get push notifications, and if not, why? */
export function pushSupport(): PushSupport {
  const hasApi = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // iPhone and iPad only deliver web push to apps added to the Home Screen.
  if (isIos() && !isStandalone()) return "install";
  if (!hasApi) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

/** Register the service worker: it shows notifications and keeps the game on the device (keepOnDevice in offline.ts does this each time the game opens). */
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
  storeGames(listGames().map((e) => (e.id === entry.id ? { ...e, quiet: false } : e)));
  const json = await subscribe();
  // The same subscription serves all of this device's other unfinished battles too.
  for (const other of listGames()) {
    if (other.id !== entry.id && other.status !== "over" && !other.gone && !other.quiet) api.push(other, json).catch(() => undefined);
  }
  return api.push(entry, json);
}

/** Notifications for every battle on this device (Settings). Battles turned quiet one by one stay quiet. */
export async function enableDevicePush(): Promise<void> {
  const json = await subscribe();
  await Promise.all(listGames().filter((e) => e.status !== "over" && !e.gone && !e.quiet).map((e) => api.push(e, json).catch(() => undefined)));
}

/** No more notifications on this device, for any battle. */
export async function disableDevicePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await Promise.all(listGames().filter((e) => !e.gone).map((e) => api.unpush(e, sub.endpoint).catch(() => undefined)));
  await sub.unsubscribe().catch(() => false);
}

/** This device has notifications on: permission, and a subscription. */
export async function devicePushOn(): Promise<boolean> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return false;
  return !!(await currentSubscription());
}

/**
 * Settings → Test notification: the server sends one to this device, as it does when it is the player's move. It
 * needs no battle. The error says what stood in the way: the server, the push service or the device's subscription.
 */
export async function testDevicePush(): Promise<void> {
  const sub = pushSupport() === "ok" && Notification.permission === "granted" ? await currentSubscription() : null;
  if (!sub) throw new OnlineError("Notifications are off on this device: turn them on first.");
  await api.testPush(sub.toJSON());
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Notifications for one battle on or off, on this device only. */
export async function setBattleQuiet(entry: OnlineEntry, quiet: boolean): Promise<MatchView | null> {
  storeGames(listGames().map((e) => (e.id === entry.id ? { ...e, quiet } : e)));
  const sub = await currentSubscription();
  if (!sub) return null;
  return quiet ? api.unpush(entry, sub.endpoint) : api.push(entry, sub.toJSON());
}

/** Ask permission (must follow a tap) and subscribe this browser. One subscription serves every battle. */
async function subscribe(): Promise<PushSubscriptionJSON> {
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
  return sub.toJSON();
}

/** Register this browser's existing subscription for another battle, without asking again. */
export async function reusePush(entry: OnlineEntry): Promise<MatchView | null> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted" || entry.quiet) return null;
  const sub = await currentSubscription();
  return sub ? api.push(entry, sub.toJSON()) : null;
}

/** Time left in whole hours ("23 h"), and as "59:41" once less than an hour is left. */
export function timeLeft(deadline: number, now: number): string {
  const ms = Math.max(0, deadline - now);
  // Hours are rounded down, so the clock never promises more time than there is.
  if (ms >= 3_600_000) return `${Math.floor(ms / 3_600_000)} h`;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
