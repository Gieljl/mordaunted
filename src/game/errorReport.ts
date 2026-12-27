// Errors reach the keeper of the site: what goes wrong at a player is sent to
// the server, which counts it for the statistics page (server/src/errors.ts).
// It holds what went wrong and which kind of battle was on screen, nothing
// about the player.

import type { GameState } from "./engine/engine";
import { OnlineError, SERVER } from "./online";

/** The battle on screen: mode, battlefield, round and phase. */
let battle: ({ mode: string; scenario: string } & Pick<GameState, "round" | "phase">) | null = null;

/** The game says which battle it is about to draw, so that a report can name it when that goes wrong. */
export function drawing(game: GameState | null, mode: string) {
  battle = game && { mode, scenario: game.scenarioId, round: game.round, phase: game.phase };
}

/** Not errors of the game: no connection, a sound the browser will not play yet, a request broken off, a browser's own notice, an extension. */
const NOT_OURS = [/^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|The network connection was lost\.?|cancelled)$/, /^ResizeObserver loop/, /^Script error\.?$/];
const NOT_OURS_NAMES = ["AbortError", "NotAllowedError"];

/** The body of POST /stats/error, or null for an error that is not the game's. */
export function errorReport(error: unknown, place: "screen" | "page") {
  const { name = "", message = String(error ?? ""), stack = "" } = (error ?? {}) as Partial<Error>;
  if (!message || error instanceof OnlineError || NOT_OURS_NAMES.includes(name) || NOT_OURS.some((p) => p.test(message)) || /\b[a-z-]+-extension:\/\//.test(stack)) return null;
  const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content;
  return { place, message, stack, battle, version };
}

/** At most this many reports each time the game is opened, and each error once: an error in a timer comes back every second. */
const MOST = 5;
const sent = new Set<string>();

/** Report an error; it never gets in the way of play. */
export function reportError(error: unknown, place: "screen" | "page"): void {
  try {
    const body = errorReport(error, place);
    if (!SERVER || !body || sent.has(body.message) || sent.size >= MOST) return;
    sent.add(body.message);
    void fetch(`${SERVER}/stats/error`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);
  } catch {
    /* a report that fails is no second error */
  }
}

/** Report what goes wrong outside the drawing of the screen: in a tap, a timer or a request. */
export function watchErrors() {
  window.addEventListener("error", (e) => reportError(e.error ?? e.message, "page"));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason, "page"));
}
