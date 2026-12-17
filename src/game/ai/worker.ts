// The computer thinks in a worker, so the battle stays smooth while it plans.
import type { GameState } from "../engine/engine";
import type { Side } from "../engine/data";
import { computerAction } from "./index";

interface Ask {
  id: number;
  state: GameState;
  side: Side;
  seed: number;
}

self.onmessage = (e: MessageEvent<Ask>) => {
  const { id, state, side, seed } = e.data;
  let action = null;
  try {
    action = computerAction(state, side, undefined, seed);
  } catch {
    action = null;
  }
  (self as unknown as Worker).postMessage({ id, action });
};
