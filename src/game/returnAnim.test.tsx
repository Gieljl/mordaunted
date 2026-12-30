// @vitest-environment jsdom
// A unit coming back to the board: when that is one, and what the map shows meanwhile.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SCENARIOS, Side, UnitId } from "./engine/data";
import { GameState, applyAction, campHex, cardOptions, newGame } from "./engine/engine";
import { setMapLook } from "./mapLook";
import { MapView, hexCenter } from "./MapView";
import { RETURN_LENGTH, returnFrame } from "./returnAnim";

const sc = SCENARIOS.find((s) => s.id === "brandywine")!;
const side: Side = 0;
const MINE = "Alliance Spearmen A";

/** A battle with the Spearmen off the board, about to come back: by a card of their own that moves or attacks, or by Reinforce in a battle from before GameState.joinOnPlay. */
function back(how: "reinforce" | "move" | "shoot"): { before: GameState; after: GameState; camp: number } {
  const s = newGame(sc.id, 1, { joinOnPlay: how !== "reinforce" });
  const camp = campHex(s, side, "riflesA");
  Object.assign(s, { phase: "play", active: side, eventCount: 7, events: [] });
  s.units.find((u) => u.side === side && u.id === "riflesA")!.hex = -1;
  s.players[side].reserve.riflesA = 2;
  const card = { id: 900, type: how === "reinforce" ? ("major" as const) : ("riflesA" as const) };
  s.players[side].hand = [card];
  const option = cardOptions(s, side, card).find((o) => o.act === how)!;
  const after = applyAction(s, {
    t: "play",
    side,
    cardId: 900,
    act: how,
    ...(how === "reinforce" ? { picks: ["riflesA" as UnitId] } : how === "move" ? { hex: option.targets![0] } : { target: option.units![0] }),
  });
  return { before: s, after, camp };
}

describe("a unit coming back to the board", () => {
  let root: HTMLElement;
  let app: ReturnType<typeof createRoot>;
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    setMapLook({ table: false, attacks: true });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
    root = document.body.appendChild(document.createElement("div"));
    app = createRoot(root);
  });
  afterEach(async () => {
    await act(async () => app.unmount());
    root.remove();
    vi.useRealTimers();
    setMapLook({ attacks: true });
  });
  const show = (state: GameState, previous?: GameState | null) =>
    act(async () => app.render(<MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => {}} previous={previous} />));
  const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const landing = () => root.querySelector(".md-return") !== null;
  const token = () => [...root.querySelectorAll<HTMLElement>(".md-token")].find((t) => t.querySelector("title")?.textContent === MINE);
  /** Whether the unit stands on this hex. */
  const on = (hex: number) => {
    const [x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(token()!.style.transform)!.slice(1).map(Number);
    const c = hexCenter(sc, hex);
    return Math.hypot(x - c.x, y - c.y) < 36;
  };

  it("lands on its camp, and then the map is at rest", async () => {
    const { before, after, camp } = back("reinforce");
    await show(before);
    expect(token()).toBeUndefined();
    await show(after);
    expect(landing()).toBe(true);
    expect(on(camp)).toBe(true);
    await wait(RETURN_LENGTH * 1000 + 50);
    expect(landing()).toBe(false);
    expect(on(camp)).toBe(true);
  });

  it("lands on its camp first when it marches on at once", async () => {
    const { before, after, camp } = back("move");
    await show(before);
    await show(after);
    expect(on(camp)).toBe(true);
    await wait(RETURN_LENGTH * 1000 + 50);
    expect(on(after.units.find((u) => u.side === side && u.id === "riflesA")!.hex)).toBe(true);
  });

  it("has landed before its weapon flies when it attacks at once", async () => {
    const { before, after } = back("shoot");
    await show(before);
    await show(after);
    expect(landing()).toBe(true);
    await wait(450);
    expect(landing()).toBe(false);
    expect(root.querySelector(".md-attack")).not.toBeNull();
  });

  it("does not land again when the same position comes once more, nor on a step back", async () => {
    const { before, after } = back("reinforce");
    await show(after);
    expect(landing()).toBe(false);
    await show(before);
    await show(after);
    await wait(RETURN_LENGTH * 1000 + 50);
    await show(structuredClone(after));
    expect(landing()).toBe(false);
    const gone = { ...after, eventCount: after.eventCount + 1, units: before.units };
    await show(gone);
    await show(after);
    expect(landing()).toBe(false);
  });

  it("lands in Analyse at the step where it came back", async () => {
    const { before, after } = back("reinforce");
    await show(before, null);
    await show(after, before);
    expect(landing()).toBe(true);
    await wait(RETURN_LENGTH * 1000 + 50);
    expect(landing()).toBe(false);
  });

  it("is simply there with the animations off", async () => {
    setMapLook({ attacks: false });
    const { before, after, camp } = back("move");
    await show(before);
    await show(after);
    expect(landing()).toBe(false);
    expect(on(camp)).toBe(false);
  });

  it("falls to the ground and stays there", () => {
    expect(returnFrame(0).h).toBeGreaterThan(100);
    for (let t = 0; t < 1.2; t += 0.01) expect(returnFrame(t).h).toBeGreaterThanOrEqual(0);
    expect(returnFrame(RETURN_LENGTH)).toMatchObject({ h: 0, dust: 1 });
    expect(returnFrame(RETURN_LENGTH).tilt).toBeCloseTo(0);
  });
});
