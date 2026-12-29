// @vitest-environment jsdom
// The end of a round: how long the next one waits for the last order to play out.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ATTACK_END } from "./attackAnim";
import { RAISE_END } from "./bannerAnim";
import { roundWait, useRoundCues } from "./battleSound";
import { newGame } from "./engine/engine";
import type { GameEvent, GameState } from "./engine/engine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const attack = { kind: "attack", side: 1, unit: "riflesA", target: "riflesA", from: 0, to: 1, need: 7, rolls: [3], result: "miss" } as unknown as GameEvent;
const capture = { kind: "capture", side: 1, unit: "riflesA", to: 1 } as unknown as GameEvent;
const move = { kind: "move", side: 1, unit: "riflesA", from: 0, to: 1 } as unknown as GameEvent;
const score = { kind: "score", held: [1, 2] } as unknown as GameEvent;

describe("the wait for a new round", () => {
  it("is as long as the attack or the banner on the map, and no longer", () => {
    expect(roundWait([attack, score])).toBe(ATTACK_END);
    expect(roundWait([capture, score])).toBe(RAISE_END);
  });
  it("leaves time to read the end of the round after a quick order", () => {
    expect(roundWait([move, score])).toBeGreaterThan(1.1);
    expect(roundWait([score])).toBeCloseTo(1.1);
    expect(roundWait([move])).toBe(0);
  });
  it("lasts from the first frame of the new round until the last one has played out", () => {
    vi.useFakeTimers();
    const box = document.createElement("div");
    const root = createRoot(box);
    /** What each frame showed: whether the last round was still on, and whether the new one was announced. */
    const frames: { ending: boolean; round: number | undefined }[] = [];
    const Cues = ({ game }: { game: GameState }) => {
      const cues = useRoundCues(game, 0, "battle", false, true);
      frames.push({ ending: !!cues.ending, round: cues.banner?.round });
      return null;
    };
    const first = newGame("walledtown", 5);
    const next = structuredClone(first);
    next.round = first.round + 1;
    next.players[0].hand = next.players[0].hand.map((c, i) => ({ ...c, id: 9000 + i }));
    next.events = [attack, score].map((e, i) => ({ n: i + 1, ...e })) as GameState["events"];
    act(() => root.render(<Cues game={first} />));
    expect(frames.at(-1)).toEqual({ ending: false, round: undefined });
    frames.length = 0;
    act(() => root.render(<Cues game={next} />));
    act(() => void vi.advanceTimersByTime(ATTACK_END * 1000 - 50));
    expect(frames.every((f) => f.ending && !f.round)).toBe(true);
    act(() => void vi.advanceTimersByTime(100));
    expect(frames.at(-1)).toEqual({ ending: false, round: next.round });
    act(() => root.unmount());
    vi.useRealTimers();
  });
});
