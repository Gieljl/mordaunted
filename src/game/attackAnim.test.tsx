// An attack on the map: which change of position is one, what the map shows
// while the dice roll, and that every attack in the game can be drawn.
import { createRoot } from "react-dom/client";
import { act } from "react";
import { AttackFx } from "./AttackFx";
import { ATTACK_END, AttackEvent, DICE_ROLL, attackFrame, dropColour, fiery, fightBetween, holdFor } from "./attackAnim";
import { SCENARIOS, Side, UNIT_IDS, UnitId, distance } from "./engine/data";
import { GameState, applyAction, newGame } from "./engine/engine";
import { setMapLook } from "./mapLook";
import { MapView } from "./MapView";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const sc = SCENARIOS[0];
const hexes = sc.terrain.flatMap((t, hex) => (t ? [hex] : []));
const from = hexes[Math.floor(hexes.length / 2)];
const to = hexes.find((hex) => distance(sc, hex, from) === 1)!;

/** A battle with an attack about to be made, and the one after it; the attack hits or misses as asked. */
function attack(hit: boolean, cards = 3): [GameState, GameState] {
  const s = newGame(sc.id, 1);
  Object.assign(s, { phase: "play", active: 0, eventCount: 7, events: [] });
  s.units.find((u) => u.side === 0 && u.id === "riflesA")!.hex = from;
  s.units.find((u) => u.side === 1 && u.id === "riflesA")!.hex = to;
  s.players[0].hand = [{ id: 900, type: "riflesA" }];
  const foe = s.players[1];
  for (const pile of ["hand", "deck", "discard", "played"] as const) foe[pile] = foe[pile].filter((c) => c.type !== "riflesA");
  for (let i = 0; i < cards; i++) foe.discard.push({ id: 950 + i, type: "riflesA" });
  for (let seed = 1; seed < 500; seed++) {
    s.seed = seed;
    const after = applyAction(s, { t: "play", side: 0, cardId: 900, act: "shoot", target: "riflesA" });
    const [e] = after.events;
    if (e.kind === "attack" && (e.result !== "miss") === hit) return [JSON.parse(JSON.stringify(s)), after];
  }
  throw new Error("no such roll");
}

describe("an attack on the map", () => {
  it("is played out only when one position follows directly on the other", () => {
    const [before, after] = attack(true);
    expect(fightBetween(before, after, 0)?.events).toHaveLength(1);
    expect(fightBetween(after, after, 0)).toBeNull();
    expect(fightBetween(after, before, 0)).toBeNull();
    expect(fightBetween({ ...before, eventCount: 3 }, after, 0)).toBeNull();
    expect(fightBetween({ ...before, scenarioId: "another" }, after, 0)).toBeNull();
  });

  it("holds the old position until the dice fall, and longer for a unit that topples", () => {
    const hit = fightBetween(...attack(true), 0)!;
    expect(holdFor(hit)).toBe(DICE_ROLL);
    const [before, after] = attack(true, 0);
    const last = fightBetween(before, after, 0)!;
    expect(last.events[0].result).toBe("eliminated");
    expect(holdFor(last)).toBeGreaterThan(DICE_ROLL);
  });

  for (const table of [false, true])
    it(`does not give the outcome away on the ${table ? "map in place of a table this device cannot show" : "flat map"}`, async () => {
      setMapLook({ table });
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      const root = document.createElement("div");
      document.body.appendChild(root);
      const app = createRoot(root);
      const show = (state: GameState) =>
        act(async () => app.render(<MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => {}} table />));
      /** The dots on the counter of the unit under attack. */
      const dots = () => [...root.querySelectorAll(".md-token")].find((t) => t.querySelector("title")?.textContent === "Shadow Orc Warband A")?.querySelectorAll('circle[r="1.35"]').length;
      try {
        const [before, after] = attack(true);
        await show(before);
        await vi.waitFor(() => expect(dots()).toBe(3));
        await show(after);
        expect(dots()).toBe(3);
        expect(root.querySelector(".md-attack")).not.toBeNull();
        await act(async () => vi.advanceTimersByTime(DICE_ROLL * 1000 - 50));
        expect(dots()).toBe(3);
        await act(async () => vi.advanceTimersByTime(100));
        expect(dots()).toBe(2);
        await act(async () => vi.advanceTimersByTime(ATTACK_END * 1000));
        expect(root.querySelector(".md-attack")).toBeNull();
      } finally {
        await act(async () => app.unmount());
        root.remove();
        quiet.mockRestore();
        vi.useRealTimers();
        setMapLook({ table: false });
      }
    });

  it("has Ents and trolls throw rocks, and an Ent splinter where a troll bleeds", () => {
    for (const side of [0, 1] as Side[])
      for (const unit of ["giantLight", "giantHeavy1", "giantHeavy2"] as UnitId[]) {
        const e: AttackEvent = { n: 1, kind: "attack", side, unit, target: "giantHeavy1", from, to, rolls: [9], need: 5, suppress: false, result: "hit" };
        const [A, T] = [{ x: 10, y: 10 }, { x: 90, y: 40 }];
        expect(attackFrame(e, 0.6, A, T).shots.map((s) => s.weapon)).toEqual(["stone"]);
        expect(fiery(e)).toBe(false);
        // Splinters leave no stains.
        expect(attackFrame(e, ATTACK_END, A, T).stains.length > 0).toBe(side === 0);
      }
    expect(dropColour(0, "giantHeavy1")).toBe(dropColour(0, "mortar"));
    expect(dropColour(1, "giantHeavy1")).not.toBe(dropColour(1, "mortar"));
  });

  it("can be drawn for every unit, side, action and outcome, also between units on one spot", async () => {
    const [before] = attack(true);
    const root = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const app = createRoot(root);
    for (const side of [0, 1] as Side[])
      for (const unit of UNIT_IDS as UnitId[])
        for (const act_ of ["shoot", "suppress", "blast"])
          for (const result of ["miss", "hit", "eliminated", "routed", "cover"] as const) {
            const e: AttackEvent = { n: 1, kind: "attack", side, unit, target: "mortar", from, to, rolls: [0], need: 5, suppress: act_ === "suppress", blast: act_ === "blast", result };
            for (const T of [{ x: 90, y: 40 }, { x: 10, y: 10 }]) {
              const A = { x: 10, y: 10 };
              for (let t = 0; t <= ATTACK_END; t += 0.15) expect(JSON.stringify(attackFrame(e, t, A, T))).not.toMatch(/null,"v|NaN/);
              if (result === "hit") {
                const scene = { fight: { id: 1, start: performance.now() - 1200, before, events: [e] }, A, T: [T] };
                await act(async () => app.render(<><AttackFx scene={scene} part="under" /><AttackFx scene={scene} part="over" /></>));
                expect(root.innerHTML).not.toContain("NaN");
              }
            }
          }
    await act(async () => app.unmount());
  });
});
