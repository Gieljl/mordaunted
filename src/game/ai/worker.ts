// The computer thinks in a worker, so the battle stays smooth while it plans.
import type { GameState } from "../engine/engine";
import type { Side } from "../engine/data";
import { DEFAULT_LEVEL, LEVELS, Level, computerAction, isLevel } from "./index";

interface Ask {
  id: number;
  state: GameState;
  side: Side;
  level: Level;
  seed: number;
}

self.onmessage = (e: MessageEvent<Ask>) => {
  const { id, state, side, level, seed } = e.data;
  let action = null;
  try {
    action = computerAction(state, side, LEVELS[isLevel(level) ? level : DEFAULT_LEVEL], seed);
  } catch {
    action = null;
  }
  (self as unknown as Worker).postMessage({ id, action });
};
