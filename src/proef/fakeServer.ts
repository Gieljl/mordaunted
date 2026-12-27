// Een server in de pagina zelf: het echte online spel tegen "Thoran", gespeeld door de computer.
import { type Match, act, createMatch, joinMatch, replayOf, resign, say, setMuted, undo, viewOf } from "../../server/src/match";
import { SCENARIOS, type Side, other } from "../game/engine/data";
import { applyAction, mustAct, newGame } from "../game/engine/engine";
import { aiAction } from "../game/engine/ai";
import type { OnlineEntry } from "../game/online";

const HOST = (import.meta.env.VITE_ONLINE_SERVER as string).replace(/\/+$/, "");
const HOUR = 3_600_000;
export const FOE = "Thoran";
export type Stage = "bid" | "wait" | "orders" | "foe";

let match: Match;
let me: Side = 0;
let foeOnline = false;
const sockets = new Set<FakeSocket>();
let timer = 0;

/** Een slag tegen Thoran, een paar rondes ver, op het punt dat `stage` zegt. */
export function begin(stage: Stage, side: Side = 0, scenario = "crossroads", wantRound = 5) {
  me = side;
  const foe = other(me);
  window.clearTimeout(timer);
  for (let seed = 7; seed < 80; seed++) {
    const m = createMatch({ id: `proef-${stage}-${side}`, scenarioId: scenario, clock: "async", hostSide: me, hostToken: "ik", invite: "x", seed, now: Date.now() - 90 * HOUR });
    joinMatch(m, "x", "hij", Date.now() - 80 * HOUR, FOE);
    let ok = false;
    let clock = Date.now() - 80 * HOUR;
    for (let i = 0; i < 400 && m.state.phase !== "over"; i++) {
      const s = m.state;
      if (s.round >= wantRound) {
        if (s.phase === "bid" && !s.bidReady[me] && (stage === "bid" ? !s.bidReady[foe] : true)) {
          if (stage === "bid") { ok = true; break; }
          if (stage === "wait") { act(m, me, aiAction(s, me)!, clock); ok = true; break; }
        }
        if (s.phase === "play" && stage === "orders" && s.active === me && s.players[me].hand.length === 3 && !s.retreat?.length) { ok = true; break; }
        if (s.phase === "play" && stage === "foe" && s.active === foe && s.players[foe].hand.length === 2) { ok = true; break; }
      }
      const who: Side = s.phase === "bid" ? (stage === "wait" || stage === "bid" ? (!s.bidReady[me] && s.round < wantRound ? me : s.bidReady[foe] ? me : foe) : s.bidReady[0] ? 1 : 0) : s.active;
      const a = aiAction(s, who);
      if (!a) break;
      act(m, who, a, (clock += HOUR / 6));
    }
    if (!ok) continue;
    m.deadlines = m.deadlines.map((d) => (d === null ? null : Date.now() + 21.5 * HOUR)) as Match["deadlines"];
    match = m;
    return m;
  }
  throw new Error(`geen slag voor ${stage}`);
}
export const entry = (): OnlineEntry => ({ id: match.id, token: "ik", side: me, scenarioId: match.scenarioId, clock: "async", createdAt: Date.now() - 90 * HOUR, status: "playing", opponent: FOE, seen: match.actions.length });
export const theMatch = () => match;

const view = () => JSON.parse(JSON.stringify(viewOf(match, me)));
const push = () => sockets.forEach((s) => s.tell({ type: "view", view: view() }));
/** Zet het bolletje van Thoran, of de tijd die er nog is. */
export function setFoeOnline(on: boolean) {
  foeOnline = on;
  sockets.forEach((s) => s.tell({ type: "presence", foe: on }));
}
export function setTime(ms: number) {
  match.deadlines = match.deadlines.map((d) => (d === null ? null : Date.now() + ms)) as Match["deadlines"];
  push();
}
/** Thoran denkt even na en doet dan een zet. */
export function letFoeMove(wait = 3500) {
  window.clearTimeout(timer);
  if (match.result || !mustAct(match.state, other(me))) return;
  timer = window.setTimeout(() => {
    const a = aiAction(match.state, other(me));
    if (a) act(match, other(me), a, Date.now());
    push();
    letFoeMove(2600);
  }, wait);
}

function answer(path: string, body: any): [number, unknown] {
  const now = Date.now();
  try {
    if (path.endsWith("/action")) {
      act(match, me, body.action, now);
      setFoeOnline(true);
      letFoeMove();
    } else if (path.endsWith("/undo")) undo(match, me, now);
    else if (path.endsWith("/chat")) say(match, me, body.text, now);
    else if (path.endsWith("/mute")) setMuted(match, me, !!body.muted);
    else if (path.endsWith("/history")) return [200, { version: view().version, ...replayOf(match, me) }];
    else if (path === "/waiting") return [200, { games: [] }];
    else if (path === "/vapid") return [200, { publicKey: null }];
    else if (!/^\/games\/[^/]+$/.test(path)) return [404, { error: "Dit doet de proef niet." }];
    return [200, view()];
  } catch (e) {
    return [409, { error: (e as Error).message }];
  }
}
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith(HOST)) return realFetch(input, init);
  const [status, data] = answer(url.slice(HOST.length), init?.body ? JSON.parse(String(init.body)) : {});
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
};
class FakeSocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  constructor(_url: string) {
    window.setTimeout(() => {
      if (this.readyState) return;
      this.readyState = 1;
      sockets.add(this);
      this.onopen?.();
      this.tell({ type: "presence", foe: foeOnline });
    }, 20);
  }
  tell(msg: unknown) { this.onmessage?.({ data: JSON.stringify(msg) }); }
  send() {}
  close(code = 1000) { this.readyState = 3; sockets.delete(this); this.onclose?.({ code, reason: "" }); }
}
/** De verbinding valt weg (en komt niet terug zolang dit aan staat). */
export function drop() { [...sockets].forEach((s) => s.close(1006)); }
(window as any).WebSocket = FakeSocket;
export { SCENARIOS, applyAction, newGame };
/** Thoran geeft op: de slag is voorbij. */
export function foeResigns() { resign(match, other(me), Date.now()); push(); }
export const stop = () => window.clearTimeout(timer);
