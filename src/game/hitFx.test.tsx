// @vitest-environment jsdom
// A hit from the die to the card: the streak runs from the first die that hits to the unit, and the card it takes comes from
// where it lay.
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type AttackEvent, DICE_ROLL, type Lay, STREAK, type Scene } from "./attackAnim";
import { dieId } from "./DiceRoll";
import { newGame } from "./engine/engine";
import { HitFx } from "./HitFx";
import { FLY } from "./lostCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const EVENT: AttackEvent = { n: 5, kind: "attack", side: 1, unit: "riflesA", target: "riflesA", from: 1, to: 2, rolls: [2, 8, 9], need: 7, suppress: false, result: "hit" };
/** Where the parts of the game lie: the middle of each, 20 by 28 px. */
const PLACES: Record<string, [number, number]> = { "die-0": [100, 500], "die-1": [140, 500], "die-2": [180, 500], hand: [60, 700], mine: [30, 60], foe: [330, 60] };

let box: HTMLElement;
let app: Root;
/** When the dice were thrown. */
let start = 0;
const Screen = ({ event, lay, thrown }: { event: AttackEvent; lay: Lay | null; thrown: boolean }) => {
  const map = React.useRef<HTMLDivElement>(null);
  const scene: Scene = { fight: { id: 1, count: 5, start, before: newGame("osgiliath", 1), events: [event] }, A: { x: 0, y: 0 }, T: [{ x: 0, y: 0 }], S: [1], W: 400, lay: [lay] };
  return (
    <div className="md-game">
      {event.rolls.map((_, i) => <i key={i} data-die={dieId(event, i)} data-at={`die-${i}`} />)}
      <div className="md-hand"><i data-id="12" data-at="hand" /></div>
      <i data-pile="discard" data-at="mine" />
      <div className="md-foe-discard" data-at="foe"><i data-at="foe" /></div>
      <div ref={map}>{thrown && <HitFx scene={scene} box={map} where={(_, of) => ({ x: 200, y: of === "unit" ? 300 : 250, k: 1 })} />}</div>
    </div>
  );
};
const throws = async (event: AttackEvent, lay: Lay | null) => {
  start = performance.now();
  // The map is there before an attack on it.
  for (const thrown of [false, true]) await act(async () => app.render(<Screen key={start} event={event} lay={lay} thrown={thrown} />));
};
/** So many seconds after the throw. */
const at = (seconds: number) => act(async () => void vi.advanceTimersByTime(start + seconds * 1000 - performance.now()));
const streaks = () => [...box.querySelectorAll(".md-streak")].map((g) => g.querySelector("path")!.getAttribute("d")!.match(/-?[\d.]+/g)!.map(Number));
const card = () => box.querySelector(".md-hit-card")?.getAttribute("transform")?.match(/-?[\d.]+/g)?.map(Number);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"], now: 0 });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [x, y] = PLACES[this.getAttribute("data-at") ?? ""] ?? [];
    return (x === undefined ? new DOMRect(0, 0, 0, 0) : new DOMRect(x - 10, y - 14, 20, 28)) as DOMRect;
  });
  box = document.body.appendChild(document.createElement("div"));
  app = createRoot(box);
});
afterEach(async () => {
  await act(async () => app.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const HAND: Lay = { mine: true, pile: "hand", id: 12 };

it("runs from the first die that hits, and arrives as the attack lands", async () => {
  await throws(EVENT, HAND);
  await at(DICE_ROLL - STREAK - 0.05);
  expect(streaks()).toEqual([]);
  await at(DICE_ROLL - 0.02);
  const [[, , x, y]] = streaks();
  expect(x).toBeGreaterThan(180);
  expect(y).toBeLessThan(340);
  await at(DICE_ROLL + 0.2);
  expect(streaks()).toEqual([]);
});

it("is not there for a miss", async () => {
  await throws({ ...EVENT, rolls: [2, 3, 4], result: "miss" }, null);
  await at(DICE_ROLL - 0.04);
  expect(streaks()).toEqual([]);
  expect(card()).toBeUndefined();
});

it("brings the card from the hand or the pile where it lay", async () => {
  const from: [Lay, [number, number]][] = [
    [HAND, PLACES.hand],
    [{ mine: true, pile: "discard", id: 3 }, PLACES.mine],
    [{ mine: false, pile: "discard", id: 4 }, PLACES.foe],
  ];
  for (const [lay, [x, y]] of from) {
    await throws(EVENT, lay);
    await at(DICE_ROLL - 0.02);
    expect(card()).toBeUndefined();
    await at(DICE_ROLL + 0.02);
    const [a, b] = card()!;
    expect(Math.hypot(a - x, b - y)).toBeLessThan(20);
    await at(DICE_ROLL + FLY - 0.02);
    const [c, d] = card()!;
    expect(Math.hypot(c - 200, d - 250)).toBeLessThan(20);
    await at(DICE_ROLL + FLY + 0.02);
    expect(card()).toBeUndefined();
  }
});
