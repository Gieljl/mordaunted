// Asking the computer for its next action without holding up the page: in a
// worker where the browser has one, else right here. It is only ever given
// its own side's view of the battle.

import type { Side } from "../engine/data";
import { aiAction } from "../engine/ai";
import { Action, GameState, viewFor } from "../engine/engine";
import { DEFAULT_LEVEL, LEVELS, Level, computerAction } from "./index";

/** Think right here; should the computer ever fail, the simple one answers in its place (from the same view). */
function decide(view: GameState, side: Side, level: Level, seed: number): Action | null {
  try {
    return computerAction(view, side, LEVELS[level], seed);
  } catch {
    return aiAction(view, side);
  }
}

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, (action: Action | null) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = typeof Worker === "undefined" ? null : new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  } catch {
    worker = null;
  }
  if (worker) {
    worker.onmessage = (e: MessageEvent<{ id: number; action: Action | null }>) => {
      waiting.get(e.data.id)?.(e.data.action);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      // The worker failed (an old browser, a blocked script): think here from now on.
      worker = null;
      for (const [id, done] of waiting) {
        waiting.delete(id);
        done(null);
      }
    };
  }
  return worker;
}

/** The computer's next action for `side` at the given level; null when it has nothing to do. */
export function think(state: GameState, side: Side, level: Level = DEFAULT_LEVEL): Promise<Action | null> {
  const view = viewFor(state, side);
  const seed = (Date.now() ^ (state.eventCount * 2654435761)) | 0;
  const w = getWorker();
  if (!w) return Promise.resolve(decide(view, side, level, seed));
  const id = nextId++;
  return new Promise((resolve) => {
    // No answer from the worker (it failed): think here instead.
    waiting.set(id, (action) => resolve(action ?? decide(view, side, level, seed)));
    w.postMessage({ id, state: view, side, level, seed });
  });
}
