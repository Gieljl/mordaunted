// @vitest-environment jsdom
// A banner being raised: what flies at each moment, the score that goes along with it, and the outcome that waits for it.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { RAISE_DOWN, RAISE_END, RAISE_LENGTH, RAISE_UP, cloth, pointsAt, raiseFrame, raisesBetween, useScore } from "./bannerAnim";
import { aiAction } from "./engine/ai";
import { GameState, applyAction, newGame } from "./engine/engine";
import { useSettling } from "./useSettling";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

/** The position before and after a banner that `wins` the battle, or does not and takes the enemy's. */
function raising(wins: boolean): [GameState, GameState] {
  for (let seed = 7; seed < 200; seed++) {
    let game = newGame("crossroads", seed);
    for (let i = 0; i < 400; i++) {
      const action = aiAction(game, game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active);
      if (!action) break;
      const next = applyAction(game, action);
      if (action.t === "play" && action.act === "capture" && (next.phase === "over") === wins && (wins || raisesBetween(game, next, 0)[0].from !== undefined)) return [game, next];
      game = next;
    }
  }
  throw new Error("No such banner.");
}
const [before, after] = raising(false);
const [almost, won] = raising(true);

describe("a banner that is raised", () => {
  it("comes from the old one, goes up large, and ends as it lies on the board", () => {
    expect(raiseFrame(-1)).toMatchObject({ old: 0, pole: 0, shows: 0 });
    expect(raiseFrame(RAISE_DOWN)).toMatchObject({ old: 1 });
    expect(raiseFrame(RAISE_UP).up).toBeCloseTo(1);
    expect(raiseFrame(RAISE_UP).size).toBeGreaterThan(2);
    expect(raiseFrame(RAISE_LENGTH)).toMatchObject({ pole: 0, up: 0, size: 1, shows: 1, wave: 0 });
    // Still, the cloth is the pennant itself.
    expect(cloth(0, 3).startsWith("M6.00 -7.50L")).toBe(true);
    expect(cloth(0, 3).endsWith("-6.00 -7.50Z")).toBe(true);
  });

  it("is found between two positions, with whose it was", () => {
    const [raise, ...more] = raisesBetween(before, after, 100);
    expect(more).toEqual([]);
    expect(after.flags[raise.hex]).toBe(raise.to);
    expect(before.flags[raise.hex]).toBe(raise.from);
    expect(raisesBetween(after, after, 100)).toEqual([]);
    // Taken back (Undo): nothing is raised.
    expect(raisesBetween(after, before, 100)).toEqual([]);
  });

  it("takes the points as the old one is down, and brings them one by one as the new one is up", () => {
    const count = { start: 0, from: [3, 2] as [number, number], to: [5, 0] as [number, number] };
    expect(pointsAt(count, 0)).toEqual([3, 2]);
    expect(pointsAt(count, RAISE_DOWN)).toEqual([3, 0]);
    expect(pointsAt(count, RAISE_UP)).toEqual([4, 0]);
    expect(pointsAt(count, RAISE_UP + 1)).toEqual([5, 0]);
  });
});

describe("on screen", () => {
  let el: HTMLDivElement;
  let app: Root;
  const Probe = ({ game, on }: { game: GameState; on: boolean }) => {
    const { points } = useScore(game, on);
    return <>{`${points.join("-")} ${useSettling(game) ? "waits" : "rests"}`}</>;
  };
  const show = (game: GameState, on = true) => act(async () => app.render(<Probe game={game} on={on} />));
  const later = (seconds: number) => act(async () => vi.advanceTimersByTime(seconds * 1000));
  const vp = (s: GameState) => s.players.map((p) => p.vp).join("-");
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia;
    vi.useFakeTimers();
    el = document.createElement("div");
    app = createRoot(el);
  });
  afterEach(async () => {
    await act(async () => app.unmount());
    vi.useRealTimers();
  });

  it("counts the score with the banner, and lets the outcome wait for both", async () => {
    await show(almost);
    expect(el.textContent).toBe(`${vp(almost)} rests`);
    await show(won);
    expect(el.textContent).toBe(`${vp(almost)} waits`);
    await later(RAISE_LENGTH);
    expect(el.textContent).toBe(`${vp(won)} waits`);
    await later(RAISE_END - RAISE_LENGTH + 0.1);
    expect(el.textContent).toBe(`${vp(won)} rests`);
  });

  it("shows the score at once in a battle that was only just opened, and with the animations off", async () => {
    await show(won);
    expect(el.textContent).toBe(`${vp(won)} rests`);
    await show(before, false);
    await show(after, false);
    expect(el.textContent).toContain(vp(after));
  });

  it("does not hold up a player who wants no movement", async () => {
    window.matchMedia = ((query: string) => ({ matches: true, media: query })) as typeof window.matchMedia;
    await show(almost);
    await show(won);
    expect(el.textContent).toContain("rests");
  });
});
