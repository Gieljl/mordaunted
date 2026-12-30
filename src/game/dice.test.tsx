// @vitest-environment jsdom
// The dice of an attack: what lies up is what was rolled, they roll once, and the attack waits for the last of them.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTACK_END, type AttackEvent, DICE_ROLL, DICE_STEP, STREAK, decidedAt, decider, fightBetween, lateBy } from "./attackAnim";
import { roundWait, timeline } from "./battleSound";
import { after, facesOf, lying, turned } from "./d10";
import { needed, rolling, thrownIn } from "./DiceRoll";
import { SCENARIOS } from "./engine/data";
import { isHit, newGame } from "./engine/engine";
import { BattleToasts, toastNotes } from "./Toasts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const attack = (rolls: number[], more: Partial<AttackEvent> = {}): AttackEvent => ({ n: 1, kind: "attack", side: 0, unit: "riflesA", target: "riflesA", from: 1, to: 2, rolls, need: 7, suppress: false, result: "hit", ...more });
const DIGITS = Array.from({ length: 10 }, (_, i) => i);

describe("the die", () => {
  it("lies with the number that was rolled up, upright, whatever way it rolled there", () => {
    for (const value of DIGITS) {
      const faces = facesOf(lying(value));
      const areas = faces.map((f) => Math.abs(f.points.reduce((sum, [x, y], i) => sum + x * f.points[(i + 1) % 4][1] - f.points[(i + 1) % 4][0] * y, 0)));
      expect(faces[areas.indexOf(Math.max(...areas))].value).toBe(value);
      // The text's own matrix: hardly turned, and no mirror image.
      const [a, b, c, d] = faces.find((f) => f.value === value)!.text.split(" ").map(Number);
      expect(a * d - b * c).toBeGreaterThan(0.9);
      expect(Math.abs(Math.atan2(b, a))).toBeLessThan(0.05);
    }
  });

  it("has ten faces, each with a number of its own, of which opposite ones make nine", () => {
    for (const value of DIGITS) {
      const up = new Set(facesOf(lying(value)).map((f) => f.value));
      const down = new Set(facesOf(after(turned([1, 0, 0], Math.PI), lying(value))).map((f) => f.value));
      expect(down).toContain(9 - value);
      expect([...up].filter((v) => down.has(v))).toEqual([]);
      expect([...up, ...down].sort()).toEqual(DIGITS);
    }
  });

  it("comes to rest in its place, one after the other", () => {
    const dice = thrownIn([attack([3, 7, 0])]);
    dice.forEach((die, i) => {
      expect(die.rest).toBeCloseTo(DICE_ROLL + i * DICE_STEP);
      expect(Math.abs(rolling(die, 0, [-60, 330], 54).y)).toBeGreaterThan(300);
      const still = rolling(die, die.rest, [-60, 330], 54);
      expect([still.x, still.y, still.lift].map((n) => Math.round(n * 1000) + 0)).toEqual([0, 0, 0]);
      expect(facesOf(still.turn).some((f) => f.value === die.value && f.light === 3)).toBe(true);
    });
  });

  it("says which numbers hit", () => {
    for (let need = 1; need <= 12; need++) {
      const said = needed(need);
      const from = Number(/^(\d)[+ ]/.exec(said)?.[1] ?? 10);
      expect(DIGITS.filter((r) => r === 0 || r >= from)).toEqual(DIGITS.filter((r) => isHit(r, need)));
    }
  });
});

describe("the attack waits for the die that decides it", () => {
  const MISS = { result: "miss" } as const;

  it("which is the first that hits, or without one the last", () => {
    expect([[8], [8, 9, 0], [2, 8, 3], [2, 0], [2, 3, 4]].map((rolls) => decider(attack(rolls)))).toEqual([0, 0, 1, 1, 2]);
    expect(decidedAt(attack([2, 8, 3]))).toBeCloseTo(DICE_ROLL + DICE_STEP);
  });

  it("lands, and is over, as much later as the dice before it take, and the streak from it to the unit", () => {
    expect(lateBy([attack([5], MISS)])).toBe(0);
    expect(lateBy([attack([8])])).toBeCloseTo(STREAK);
    expect(lateBy([attack([5, 6, 7, 8])])).toBeCloseTo(2 * DICE_STEP + STREAK);
    // A miss waits for all of them, without a streak.
    expect(lateBy([attack([5, 6, 2, 3], MISS)])).toBeCloseTo(3 * DICE_STEP);
    // A Blast throws a die at each unit, all at once.
    expect(lateBy([attack([5], MISS), attack([8])])).toBeCloseTo(STREAK);
    expect(timeline([attack([5], MISS)]).done).toBe(ATTACK_END);
    expect(timeline([attack([5, 6, 7])]).done).toBeCloseTo(ATTACK_END + 2 * DICE_STEP + STREAK);
    expect(roundWait([attack([5, 6, 7]), { n: 2, kind: "score", held: [0, 0] } as never])).toBeCloseTo(ATTACK_END + 2 * DICE_STEP + STREAK);
  });

  it("starts on the map so that both end together", () => {
    const before = newGame("osgiliath", 1);
    const n = before.eventCount + 1;
    const fight = fightBetween(before, { ...before, eventCount: n, events: [attack([3, 8, 0], { n })] }, 1000)!;
    expect(fight.start).toBeCloseTo(1000 + (DICE_STEP + STREAK) * 1000);
  });

  it("is heard as it lands, and each of the dice knocks", () => {
    const heard = (ev: AttackEvent) => {
      const { sounds } = timeline([ev]);
      return { knocks: sounds.filter(([sfx]) => sfx === "tap").map(([, at]) => at), lands: sounds.find(([sfx]) => sfx === ev.result)![1] };
    };
    const hit = heard(attack([5, 8, 2]));
    expect(hit.knocks).toHaveLength(3);
    expect(hit.lands).toBeCloseTo(hit.knocks[1] + STREAK);
    const miss = heard(attack([5, 4, 2], MISS));
    expect(miss.lands).toBeCloseTo(miss.knocks[2]);
    // One die is heard as it lands: no knock before that.
    expect(heard(attack([8])).knocks).toEqual([]);
  });
});

describe("the dice on screen", () => {
  const sc = SCENARIOS.find((s) => s.id === "walledtown")!;
  let root: ReturnType<typeof createRoot> | undefined;
  let box: HTMLElement;
  const show = (events: AttackEvent[]) => {
    act(() => root?.unmount());
    box = document.createElement("div");
    root = createRoot(box);
    act(() => root!.render(<BattleToasts notes={toastNotes(events, { sc, viewer: 0 })} viewer={0} />));
  };
  const all = (selector: string) => [...box.querySelectorAll(selector)];
  /** What the message says now: one of its two headings is hidden. */
  const heads = () => all(".tt-head:not(.tt-not-yet)").map((e) => e.textContent);
  const wait = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));

  beforeEach(() => void vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] }));
  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("roll over the battlefield, turn red or pale one by one, and only then say what came of it", () => {
    const ev = attack([3, 8]);
    show([ev]);
    expect(all(".md-throw .md-die-rolls")).toHaveLength(2);
    expect(heads()).toEqual(["Rolling…"]);
    wait(DICE_ROLL + DICE_STEP / 2);
    expect(all(".md-die").map((e) => e.getAttribute("class"))).toEqual(["md-die md-die-miss", "md-die md-die-rolls"]);
    expect(heads()).toEqual(["Rolling…"]);
    wait(DICE_STEP);
    expect(all(".md-die").map((e) => e.getAttribute("class"))).toEqual(["md-die md-die-miss", "md-die md-die-hit"]);
    expect(all(".md-die text").map((e) => e.textContent)).toEqual(["3", "8"]);
    expect(heads()).toEqual(["Hit: card lost"]);
    expect(box.querySelector(".md-throw-row")!.getAttribute("aria-label")).toBe("Rolled 3, 8");
    // Shown again (the player was in the rulebook), they lie at once.
    show([ev]);
    expect(all(".md-die-rolls")).toEqual([]);
    expect(heads()).toEqual(["Hit: card lost"]);
  });

  it("say that it hits with the first that does: those after it roll out small and pale", () => {
    show([attack([8, 9, 2])]);
    const spare = () => all(".md-roller").map((e) => e.classList.contains("md-roller-spare"));
    expect(spare()).toEqual([false, false, false]);
    wait(DICE_ROLL + DICE_STEP / 2);
    expect(heads()).toEqual(["Hit: card lost"]);
    expect(spare()).toEqual([false, true, true]);
    expect(all(".md-die-rolls")).toHaveLength(2);
    wait(2 * DICE_STEP);
    expect(all(".md-die-rolls")).toEqual([]);
    expect(all(".md-die text").map((e) => e.textContent)).toEqual(["8", "9", "2"]);
  });

  it("come to rest, wherever between two looks at the clock their time is up", () => {
    let now = 0;
    vi.stubGlobal("performance", { now: () => ++now });
    for (let looks = 1; looks <= 6; looks++) {
      now = 0;
      show([attack([8])]);
      expect(heads()).toEqual(["Rolling…"]);
      now = DICE_ROLL * 1000 - looks;
      for (let i = 0; i < 9; i++) act(() => void vi.advanceTimersToNextFrame());
      expect(heads()).toEqual(["Hit: card lost"]);
    }
  });

  it("lie in the messages for a Blast, one for every unit", () => {
    show([attack([2], { unit: "mortar", blast: true, result: "miss" }), attack([8], { n: 2, unit: "mortar", target: "pathA", blast: true })]);
    expect(all(".md-throw")).toEqual([]);
    expect(all(".tt .md-dice .md-die-rolls")).toHaveLength(2);
    wait(DICE_ROLL + 0.1);
    expect(heads()).toEqual(["Miss", "Hit: card lost"]);
  });

  it("come before what the attack led to: the end of the round has its place, and is said once they lie still", () => {
    show([attack([3, 8]), { n: 2, kind: "score", held: [0, 2] } as never]);
    expect(all(".tt")).toHaveLength(2);
    expect(all(".tt-wait").map((e) => e.textContent)).toEqual([expect.stringContaining("End of round")]);
    wait(DICE_ROLL + DICE_STEP / 2);
    expect(all(".tt-wait")).toHaveLength(1);
    wait(DICE_STEP);
    expect(all(".tt-wait")).toEqual([]);
    // Without an attack before it nothing waits.
    show([{ n: 3, kind: "score", held: [0, 2] } as never]);
    expect(all(".tt-wait")).toEqual([]);
  });

  it("lie at once for a player who asked for less movement", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    show([attack([3, 8])]);
    expect(all(".md-die-rolls")).toEqual([]);
    expect(heads()).toEqual(["Hit: card lost"]);
  });
});
