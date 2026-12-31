// @vitest-environment jsdom
// The sound of a battle: what is heard, and when. A sound belongs to what is seen, so its moment is that of the animation:
// a die where it touches the table, a counter as it is flung off the board, a horn as its banner is up.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTACK_END, type AttackEvent, DICE_ROLL, DICE_STEP, HOPS, hop, touches } from "./attackAnim";
import { RAISE_END, RAISE_UP } from "./bannerAnim";
import { timeline, useBattleSounds, useStepSounds } from "./battleSound";
import { rolling, thrownIn } from "./DiceRoll";
import { type Side, type UnitId } from "./engine/data";
import { type GameEvent, type GameState, applyAction, campHex, cardOptions, newGame } from "./engine/engine";
import { setMapLook } from "./mapLook";
import { FLUNG, OFF_LENGTH, TIP } from "./offBoard";
import { LAND, RETURN_LENGTH } from "./returnAnim";
import { SFX } from "./sounds";
import { type Cue } from "./voices";

const played = vi.hoisted(() => [] as [string, number, number?][]);
/** What was cut off: the sounds of each order that left the screen. */
const cut = vi.hoisted(() => [] as string[][]);
vi.mock("./playSfx", () => ({
  playSfx: (name: string, delay = 0, level?: number) => void played.push([name, delay, level]),
  sounding: () => {
    const mine: string[] = [];
    return { play: (name: string, delay = 0, level?: number) => void (mine.push(name), played.push([name, delay, level])), stop: () => void cut.push(mine) };
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const attack = (rolls: number[], more: Partial<AttackEvent> = {}): AttackEvent => ({ n: 1, kind: "attack", side: 0, unit: "riflesA", target: "riflesA", from: 1, to: 2, rolls, need: 7, suppress: false, result: "hit", ...more });
const move = (n: number, more: Partial<Extract<GameEvent, { kind: "move" }>> = {}) => ({ n, kind: "move", side: 0, unit: "riflesA", from: 1, to: 2, ...more }) as GameState["events"][number];
const MISS = { result: "miss" } as const;
const at = (cues: Cue[], name: string) => cues.filter(([sfx]) => sfx === name).map(([, t]) => t);
const names = (cues: Cue[]) => cues.map(([sfx]) => sfx);

/** Whether the device asks for no movement. */
let still = false;
beforeEach(() => {
  played.length = 0;
  cut.length = 0;
  still = false;
  window.matchMedia = ((query: string) => ({ matches: still && query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  setMapLook({ attacks: true });
});

/** The game with its sound, as MordauntedGame.tsx has it: a battle on screen, and who looks at it. */
function Sound({ game, live = true, battle, viewer = 0 }: { game: GameState | null; live?: boolean; battle: string; viewer?: Side | null }) {
  useBattleSounds(game, live, battle, viewer);
  return null;
}
let app: ReturnType<typeof createRoot> | undefined;
const show = (props: Parameters<typeof Sound>[0]) =>
  act(() => {
    app ??= createRoot(document.createElement("div"));
    app.render(<Sound {...props} />);
  });
afterEach(() => {
  act(() => app?.unmount());
  app = undefined;
});

/** A battle that is `count` events far, the last of them `events`. */
const battleAt = (count: number, events: GameState["events"], more: Partial<GameState> = {}): GameState => ({ ...newGame("osgiliath", 1), phase: "play", active: 1, eventCount: count, events, ...more });

describe("every battle counts its own orders", () => {
  it("so that a battle that is less far than the last one is heard", () => {
    show({ game: battleAt(35, [move(35)]), battle: "one" });
    // Another battle, only just begun.
    show({ game: battleAt(2, [move(2)]), battle: "two" });
    expect(played).toEqual([]);
    show({ game: battleAt(3, [move(3)]), battle: "two" });
    expect(names(played as Cue[])).toEqual(["march"]);
  });

  it("and a battle that opens is silent, whatever its last order was", () => {
    // Camp, with no battle on screen.
    show({ game: null, live: false, battle: "none" });
    show({ game: battleAt(32, [attack([8], { n: 32 })]), battle: "online" });
    expect(played).toEqual([]);
    // So is a second one, opened after it.
    show({ game: battleAt(13, [{ n: 13, kind: "capture", side: 0, unit: "riflesA", to: 4 }]), battle: "other" });
    expect(played).toEqual([]);
    // And the battle of before, when it comes back on screen as it was.
    show({ game: battleAt(32, [attack([8], { n: 32 })]), battle: "online" });
    expect(played).toEqual([]);
  });

  it("nor is an order heard that is taken back, but the next one is", () => {
    show({ game: battleAt(10, [move(10)]), battle: "one" });
    show({ game: battleAt(11, [move(11)]), battle: "one" });
    played.length = 0;
    // Undo.
    show({ game: battleAt(10, [move(10)]), battle: "one" });
    expect(played).toEqual([]);
    show({ game: battleAt(11, [move(11)]), battle: "one" });
    expect(names(played as Cue[])).toEqual(["march"]);
  });

  it("and nothing is heard of the battle itself while it is not on screen, such as under History", () => {
    show({ game: battleAt(10, [move(10)]), battle: "one" });
    show({ game: battleAt(11, [move(11)]), battle: "one", live: false });
    show({ game: battleAt(11, [move(11)]), battle: "one" });
    expect(played).toEqual([]);
  });
});

describe("a Blast", () => {
  const blast = [attack([8], { n: 71, unit: "mortar", blast: true, target: "riflesA", result: "hit" }), attack([9], { n: 72, unit: "mortar", blast: true, target: "riflesB", result: "eliminated" })];

  it("is one throw: its dice roll together and it lands once, as on screen", () => {
    const { sounds, done } = timeline(blast);
    // Both dice lie still at the same moment (within what the ear takes for one).
    const rest = at(sounds, "dieHit");
    expect(rest).toHaveLength(2);
    for (const t of rest) expect(Math.abs(t - DICE_ROLL)).toBeLessThan(0.05);
    // One stone comes down, and both units are hit as it does.
    expect(at(sounds, "crash")).toEqual([DICE_ROLL]);
    for (const t of [...at(sounds, "hit"), ...at(sounds, "fall")]) expect(t - DICE_ROLL).toBeLessThan(0.3);
    expect(at(sounds, "hit").length + at(sounds, "splinter").length).toBe(2);
    // And it is over when the attack on screen is.
    expect(done).toBeCloseTo(ATTACK_END);
  });

  it("but two attacks after each other are two throws", () => {
    const { sounds } = timeline([attack([8]), attack([8], { n: 2, unit: "riflesB" })]);
    const [first, second] = at(sounds, "dieHit");
    expect(second - first).toBeGreaterThan(1);
  });
});

describe("where nothing is played out", () => {
  it("the result is heard at once: no sound waits for dice that do not roll", () => {
    const { sounds } = timeline([attack([3, 8], { result: "eliminated" })], { rolls: false, plays: false });
    expect(at(sounds, "hit")).toEqual([0]);
    // The one die that decided it, and nothing of its way there, of a weapon in the air or of a counter going off the board.
    expect(names(sounds).sort()).toEqual(["dieHit", "fall", "hit"]);
    expect(Math.max(...sounds.map(([, t]) => t))).toBeLessThan(0.3);
  });

  it("with the animations off the dice still roll, and are heard, but nothing flies", () => {
    const { sounds } = timeline([attack([3, 8], { result: "eliminated" })], { rolls: true, plays: false });
    expect(at(sounds, "dieBounce").length).toBe(2 * (HOPS - 1));
    expect(at(sounds, "hit")[0]).toBeCloseTo(DICE_ROLL + DICE_STEP);
    for (const gone of ["throw", "tip", "fling", "drop"]) expect(names(sounds)).not.toContain(gone);
  });

  it("the horn of a banner does not wait for a banner that does not go up", () => {
    const capture: GameEvent[] = [{ kind: "capture", side: 0, unit: "riflesA", to: 4 }];
    expect(timeline(capture, { rolls: false, plays: false }).sounds).toEqual([["capture", 0]]);
  });

  it("which the game asks the device", () => {
    still = true;
    show({ game: battleAt(10, [move(10)]), battle: "one" });
    show({ game: battleAt(11, [attack([3, 8], { n: 11 })]), battle: "one" });
    expect(played.find(([sfx]) => sfx === "hit")?.[1]).toBe(0);
    expect(names(played as Cue[])).not.toContain("dieBounce");
  });
});

describe("the dice are heard where they are seen", () => {
  it("each one every time it touches the table, and softer each time", () => {
    const ev = attack([5, 8, 2]);
    const { sounds } = timeline([ev]);
    const dice = thrownIn([ev]);
    const bounces = sounds.filter(([sfx]) => sfx === "dieBounce");
    expect(bounces).toHaveLength(dice.length * (HOPS - 1));
    for (const die of dice) {
      const own = touches(die.rest);
      expect(own).toHaveLength(HOPS - 1);
      for (const t of own) {
        // The die on screen is on the table there, and in the air between.
        expect(rolling(die, t, [-60, 330], 54).lift).toBeCloseTo(0, 5);
        expect(bounces.some(([, when]) => Math.abs(when - t) < 1e-9)).toBe(true);
      }
      expect(rolling(die, (own[0] + own[1]) / 2, [-60, 330], 54).lift).toBeGreaterThan(1);
      expect(hop(1)).toBeCloseTo(0);
    }
    const first = bounces.slice(0, HOPS - 1).map(([, , level]) => level!);
    expect(first).toEqual([...first].sort((a, b) => b - a));
  });

  it("and where they come to rest: the one that hits rings, those after it are small", () => {
    const { sounds } = timeline([attack([5, 8, 9])]);
    // The first die misses, the second decides the attack, the third no longer counts.
    expect(sounds.filter(([sfx]) => sfx === "dieRest" || sfx === "dieHit")).toEqual([
      ["dieRest", DICE_ROLL, 1],
      ["dieHit", DICE_ROLL + DICE_STEP, 1],
      ["dieRest", DICE_ROLL + 2 * DICE_STEP, 0.5],
    ]);
    // The attack lands as the die that decides it lies still.
    expect(at(sounds, "hit")[0]).toBeCloseTo(DICE_ROLL + DICE_STEP);
    // A miss waits for the last of them.
    expect(at(timeline([attack([5, 4, 2], MISS)]).sounds, "miss")[0]).toBeCloseTo(DICE_ROLL + 2 * DICE_STEP);
  });
});

describe("a unit that goes off the board", () => {
  it("is heard tipped up, flung and landing beside it, when the screen shows each", () => {
    const { sounds } = timeline([attack([8], { result: "eliminated" })]);
    expect(at(sounds, "tip")[0]).toBeCloseTo(DICE_ROLL + TIP);
    // The sound of the throw swells: it is at its loudest as the counter leaves.
    expect(at(sounds, "fling")[0]).toBeGreaterThan(DICE_ROLL + FLUNG - 0.15);
    expect(at(sounds, "fling")[0]).toBeLessThan(DICE_ROLL + FLUNG);
    expect(at(sounds, "drop")[0]).toBeGreaterThan(DICE_ROLL + FLUNG + 0.3);
    expect(at(sounds, "drop")[0]).toBeLessThan(DICE_ROLL + OFF_LENGTH);
    expect(at(sounds, "fall")).toHaveLength(1);
  });

  it("a routed unit stays on it: the drum, and no counter through the air", () => {
    const { sounds } = timeline([attack([8], { result: "routed" })]);
    expect(at(sounds, "fall")).toHaveLength(1);
    for (const gone of ["tip", "fling", "drop"]) expect(names(sounds)).not.toContain(gone);
  });
});

describe("a banner", () => {
  const capture: GameEvent[] = [{ kind: "capture", side: 0, unit: "riflesA", to: 4 }];
  it("has its horn as it is up, with the cloth before it", () => {
    const { sounds, done } = timeline(capture);
    // The call has its long note 0.24 s in (sounds.ts).
    expect(at(sounds, "capture")[0] + 0.24).toBeCloseTo(RAISE_UP);
    expect(at(sounds, "hoist")[0]).toBeLessThan(RAISE_UP);
    expect(done).toBe(RAISE_END);
  });
});

/** The Spearmen off the board, and back by a card of their own that moves. */
function comesBack(): { before: GameState; after: GameState } {
  const side: Side = 0;
  const s = newGame("brandywine", 1);
  Object.assign(s, { phase: "play", active: side, eventCount: 7, events: [] });
  s.units.find((u) => u.side === side && u.id === "riflesA")!.hex = -1;
  const card = { id: 900, type: "riflesA" as UnitId };
  s.players[side].hand = [card, { id: 901, type: "riflesA" as UnitId }];
  const option = cardOptions(s, side, card).find((o) => o.act === "move")!;
  return { before: s, after: applyAction(s, { t: "play", side, cardId: 900, act: "move", hex: option.targets![0] }) };
}

describe("a unit that comes back to the board", () => {
  it("is heard as it lands, and marches on only then", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      const { before, after } = comesBack();
      expect(after.units.find((u) => u.side === 0 && u.id === "riflesA")!.hex).not.toBe(campHex(after, 0, "riflesA"));
      show({ game: before, battle: "one" });
      show({ game: after, battle: "one" });
      expect(played.find(([sfx]) => sfx === "land")![1]).toBeCloseTo(LAND);
      expect(played.find(([sfx]) => sfx === "march")![1]).toBeCloseTo(RETURN_LENGTH);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("your move", () => {
  const theirs = (count: number, events: GameState["events"]) => battleAt(count, events, { active: 1 });
  const mine = (count: number, events: GameState["events"]) => battleAt(count, events, { active: 0 });

  it("is said when it comes to the player, once the order that led to it has played out", () => {
    show({ game: theirs(10, [move(10, { side: 1 })]), battle: "one" });
    show({ game: mine(11, [attack([8], { n: 11, side: 1 })]), battle: "one" });
    const said = played.filter(([sfx]) => sfx === "yourMove");
    expect(said).toHaveLength(1);
    expect(said[0][1]).toBeGreaterThan(ATTACK_END);
    played.length = 0;
    // Not again with every order the player gives.
    show({ game: mine(12, [move(12)]), battle: "one" });
    expect(names(played as Cue[])).toEqual(["march"]);
  });

  it("but not to two players at one device, who hand it over", () => {
    show({ game: theirs(10, [move(10, { side: 1 })]), battle: "one", viewer: null });
    show({ game: mine(11, [move(11, { side: 1 })]), battle: "one", viewer: null });
    expect(names(played as Cue[])).toEqual(["march"]);
  });

  it("nor in a battle that opens at the player's move", () => {
    show({ game: null, live: false, battle: "none" });
    show({ game: mine(11, [move(11, { side: 1 })]), battle: "one" });
    expect(played).toEqual([]);
  });
});

describe("History", () => {
  /** History as MordauntedGame.tsx has it: the position on screen, and the one before it. */
  function Back({ steps, step, on = true }: { steps: GameState[]; step: number; on?: boolean }) {
    useStepSounds(on ? steps[step] : null, on ? (steps[step - 1] ?? null) : null, step, on);
    return null;
  }
  const STEPS = [battleAt(3, [move(3)]), battleAt(4, [move(4)]), battleAt(6, [move(5), attack([8], { n: 6 })])];
  let root: ReturnType<typeof createRoot>;
  /** That step on screen, a second after the last one (or `after` ms). */
  const at = (step: number, { on = true, steps = STEPS, after = 1000 } = {}) => {
    act(() => void vi.advanceTimersByTime(after));
    act(() => root.render(<Back steps={steps} step={step} on={on} />));
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
    root = createRoot(document.createElement("div"));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it("is heard: every order that comes on screen there, by hand as when it plays by itself, and once", () => {
    at(1);
    expect(names(played as Cue[])).toEqual(["march"]);
    // The same step drawn again.
    at(1);
    expect(played).toHaveLength(1);
    played.length = 0;
    at(2);
    // The dice of an order that also moves roll after its steps, as on screen.
    expect(played.find(([sfx]) => sfx === "dieHit")![1]).toBeCloseTo(timeline(STEPS[2].events).sounds.find(([sfx]) => sfx === "dieHit")![1]);
  });

  it("also after a step back, and when it opens, since the order plays out again then", () => {
    at(2);
    played.length = 0;
    at(1);
    expect(names(played as Cue[])).toEqual(["march"]);
    // Out of History and in again at the same order.
    at(1, { on: false });
    at(1);
    expect(names(played as Cue[])).toEqual(["march", "march"]);
  });

  it("an order that leaves the screen is cut off, with what was still to come of it", () => {
    at(2);
    expect(cut).toEqual([]);
    at(1);
    expect(cut).toHaveLength(1);
    expect(cut[0]).toContain("dieHit");
    // And so is the one on screen when History closes.
    at(1, { on: false });
    expect(cut).toEqual([expect.arrayContaining(["dieHit"]), ["march"]]);
  });

  it("steps that are run along are silent: the one the run rests on is heard from where it is by then", () => {
    at(0);
    expect(names(played as Cue[])).toEqual(["march"]);
    played.length = 0;
    // The frame dragged over the timeline: each step is there for a moment only.
    at(1, { after: 50 });
    at(2, { after: 50 });
    expect(played).toEqual([]);
    act(() => void vi.advanceTimersByTime(130));
    // Its march has been by then; its dice are still to come, at their own moment.
    expect(names(played as Cue[])).not.toContain("march");
    const whole = timeline(STEPS[2].events).sounds.find(([sfx]) => sfx === "dieHit")![1];
    expect(played.find(([sfx]) => sfx === "dieHit")![1]).toBeCloseTo(whole - 0.12, 2);
    // Of the steps that were passed nothing is heard any more.
    expect(cut).toEqual([["march"], []]);
  });

  it("a unit that is put back on the board is heard as it lands, as in the battle", () => {
    const { before, after } = comesBack();
    at(1, { steps: [before, after] });
    expect(played.find(([sfx]) => sfx === "land")![1]).toBeCloseTo(LAND);
    expect(played.find(([sfx]) => sfx === "march")![1]).toBeCloseTo(RETURN_LENGTH);
  });
});

describe("every sound", () => {
  it("that the battle asks for exists", () => {
    const all = new Set<string>(SFX);
    const asked = [
      ...timeline([attack([8], { result: "eliminated" }), move(2), { kind: "capture", side: 0, unit: "riflesA", to: 4 }, { kind: "bid", types: [null, null], winner: 0, tie: false, changed: false }]).sounds,
      ...(["reinforce", "rally", "push", "fix", "conceal", "guide", "hold", "fallback", "recover"] as const).flatMap((act) => timeline([{ kind: "other", side: 0, text: "", act }]).sounds),
    ];
    expect(asked.length).toBeGreaterThan(20);
    for (const [sfx] of asked) expect(all.has(sfx), sfx).toBe(true);
  });
});
