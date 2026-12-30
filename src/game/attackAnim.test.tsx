// @vitest-environment jsdom
// An attack on the map: which change of position is one, what the map shows
// while the dice roll, and that every attack in the game can be drawn.
import { createRoot } from "react-dom/client";
import { act } from "react";
import { AttackFx } from "./AttackFx";
import { ATTACK_END, AttackEvent, DICE_ROLL, STREAK, attackFrame, dropColour, fiery, fightBetween } from "./attackAnim";
import { FLY, LOST_LENGTH, arrives, cardSpot, lostFrame, lostStyle } from "./lostCard";
import { OFF_LENGTH, holdFor, offFrame, offWay } from "./offBoard";
import { SCENARIOS, Side, UNIT_IDS, UnitId, distance } from "./engine/data";
import { GameState, applyAction, newGame } from "./engine/engine";
import { setMapLook } from "./mapLook";
import { CARD_ROOM, MapView, hexCenter, mapSize } from "./MapView";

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

  it("holds the old position until the dice fall, and longer for a unit that goes off the board", () => {
    const hit = fightBetween(...attack(true), 0)!;
    expect(holdFor(hit)).toBe(DICE_ROLL);
    const [before, after] = attack(true, 0);
    const last = fightBetween(before, after, 0)!;
    expect(last.events[0].result).toBe("eliminated");
    expect(holdFor(last)).toBe(DICE_ROLL + OFF_LENGTH);
    expect(holdFor(last)).toBeLessThanOrEqual(ATTACK_END);
  });

  it("tips a beaten unit up where it lies, and flings it past the edge of the board", () => {
    // Away from the attacker, unless the other edge is much nearer.
    expect(offWay({ A: { x: 100, y: 0 }, T: [{ x: 200, y: 0 }], W: 400 }, 0)).toMatchObject({ way: 1, edge: 200 });
    expect(offWay({ A: { x: 300, y: 0 }, T: [{ x: 200, y: 0 }], W: 400 }, 0)).toMatchObject({ way: -1, edge: 200 });
    expect(offWay({ A: { x: 10, y: 0 }, T: [{ x: 60, y: 0 }], W: 400 }, 0)).toMatchObject({ way: -1, edge: 60 });
    for (const way of [-1, 1])
      for (const edge of [20, 200, 400])
        for (const scale of [0.6, 1]) {
          const at = (t: number) => offFrame({ way, edge, drift: 0 }, t, scale);
          expect(at(0)).toMatchObject({ h: 0, lean: 0, size: scale, opacity: 1 });
          expect(at(0.45).lean).toBeGreaterThan(50);
          expect(Math.abs(at(0.45).x)).toBeLessThan(20);
          expect(at(OFF_LENGTH)).toMatchObject({ opacity: 0 });
          expect(at(OFF_LENGTH).x * way).toBeGreaterThan(edge + 50);
          // Nowhere does it jump.
          for (let t = 0; t < OFF_LENGTH; t += 0.01) {
            const [a, b] = [at(t), at(t + 0.01)];
            expect(Math.hypot(a.x - b.x, a.h - b.h)).toBeLessThan(20);
            expect(Math.abs(a.lean - b.lean)).toBeLessThan(14);
          }
        }
  });

  for (const attacks of [true, false])
    it(`${attacks ? "draws a beaten unit over the others until it is off the board" : "has a beaten unit gone as soon as the dice lie still, without the animations"}`, async () => {
      setMapLook({ attacks });
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
      const root = document.createElement("div");
      document.body.appendChild(root);
      const app = createRoot(root);
      const show = (state: GameState) =>
        act(async () => app.render(<MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => {}} />));
      const wait = (s: number) => act(async () => vi.advanceTimersByTime(s * 1000));
      const names = () => [...root.querySelectorAll(".md-token title")].map((t) => t.textContent);
      const beaten = "Shadow Orc Warband A";
      try {
        const [before, after] = attack(true, 0);
        await show(before);
        const units = names().length;
        await show(after);
        await wait(DICE_ROLL + STREAK - 0.05);
        expect(names()).toHaveLength(units);
        if (attacks) expect(names()[units - 1]).toBe(beaten);
        await wait(0.1);
        // In the air it is drawn as a counter that turns over, no longer as one that lies on its hex.
        expect(names()).not.toContain(beaten);
        expect(!!root.querySelector(".md-flung")).toBe(attacks);
        await wait(OFF_LENGTH);
        expect(root.querySelector(".md-flung")).toBeNull();
        expect(names()).toHaveLength(units - 1);
      } finally {
        await act(async () => app.unmount());
        root.remove();
        vi.useRealTimers();
        setMapLook({ attacks: true });
      }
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
        await act(async () => vi.advanceTimersByTime((DICE_ROLL + STREAK) * 1000 - 50));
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

  it("has each kind of attack take the card in its own way", () => {
    const hit = (side: Side, unit: UnitId, target: UnitId = "riflesA", blast = false): AttackEvent => ({ n: 1, kind: "attack", side, unit, target, from, to, rolls: [9], need: 5, suppress: false, blast, result: "hit" });
    const styles = (side: Side) => [hit(side, "riflesA"), hit(side, "pathA"), hit(side, "heavyA" as UnitId), hit(side, "marksman" as UnitId), hit(side, "mortar", "riflesA", true), hit(side, "giantLight", "giantLight")].map(lostStyle);
    expect(styles(0)).toEqual(["pierce", "pierce", "pierce", "burn", "strike", "strike"]);
    expect(styles(1)).toEqual(["tear", "blood", "pierce", "dust", "burn", "strike"]);
    // A siege engine does not bleed.
    expect(lostStyle(hit(1, "pathA", "mortar"))).toBe("tear");
  });

  it("keeps the lost card on the map, and gone in time", () => {
    const e: AttackEvent = { n: 1, kind: "attack", side: 0, unit: "giantLight", target: "giantLight", from, to, rolls: [9], need: 5, suppress: false, result: "hit" };
    const fight = { id: 1, count: 1, start: 0, before: newGame(sc.id, 1), events: [e] };
    expect(cardSpot({ fight, A: { x: 100, y: 0 }, T: [{ x: 170, y: 0 }], S: [1], W: 400 }, 0).way).toBe(1);
    expect(cardSpot({ fight, A: { x: 300, y: 0 }, T: [{ x: 370, y: 0 }], S: [1], W: 400 }, 0).way).toBe(-1);
    expect(DICE_ROLL + LOST_LENGTH).toBeLessThanOrEqual(ATTACK_END);
    for (const side of [0, 1] as Side[])
      for (const unit of UNIT_IDS)
        for (const way of [-1, 1]) {
          for (let t = 0; t < LOST_LENGTH; t += 0.1) expect(JSON.stringify(lostFrame({ ...e, side, unit, target: "riflesA" }, t, way))).not.toMatch(/null,"[xyh]|"(x|y|h|turn|size|opacity)":null/);
          expect(lostFrame({ ...e, side, unit }, LOST_LENGTH, way).parts).toEqual([]);
        }
  });

  it("takes a lost card over where it arrives from its hand or pile, whole and in full view, and is done with it at the same moment", () => {
    for (const side of [0, 1] as Side[])
      for (const unit of UNIT_IDS) {
        const e: AttackEvent = { n: 1, kind: "attack", side, unit, target: "riflesA", from, to, rolls: [9], need: 5, suppress: false, result: "hit" };
        // Until then it is on its way over the screen (HitFx.tsx).
        expect(lostFrame(e, FLY - 0.01, 1, true).parts).toEqual([]);
        const [card, ...others] = lostFrame(e, FLY, 1, true).parts;
        expect(others).toEqual([]);
        expect(card).toMatchObject({ opacity: 1, face: 1, poly: null });
        expect(card.size).toBeCloseTo(arrives(e).size);
        expect(card.h).toBeCloseTo(arrives(e).h);
        expect(lostFrame(e, LOST_LENGTH - 0.01, 1, true).parts.length).toBe(lostFrame(e, LOST_LENGTH - 0.01, 1).parts.length);
        expect(lostFrame(e, LOST_LENGTH, 1, true).parts).toEqual([]);
      }
  });

  it("is also played out when a routed unit first came back to its camp", () => {
    const [before, after] = attack(true);
    const away = { ...before, units: before.units.map((u) => (u.side === 0 && u.id === "riflesA" ? { ...u, hex: hexes[0] } : u)) };
    const fight = fightBetween(away, after, 0)!;
    expect(fight.before.units.find((u) => u.side === 0 && u.id === "riflesA")!.hex).toBe(from);
  });

  it("draws its line from the start until it has played out; in Analyse the line stays", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const root = document.createElement("div");
    document.body.appendChild(root);
    const app = createRoot(root);
    const show = (state: GameState, previous?: GameState) =>
      act(async () => app.render(<MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => {}} previous={previous} />));
    const line = () => root.querySelector('polyline[stroke="#c21f1f"]');
    const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
    try {
      const [before, after] = attack(true);
      await show(before);
      expect(line()).toBeNull();
      await show(after);
      expect(line()).not.toBeNull();
      await wait(1400);
      expect(line()).not.toBeNull();
      await wait(ATTACK_END * 1000);
      expect(line()).toBeNull();
      // In Analyse it plays out every time it comes on screen: on opening, and after a step away and back.
      const playing = () => root.querySelector(".md-attack");
      for (let i = 0; i < 3; i++) {
        await show(after, before);
        expect(playing()).not.toBeNull();
        await wait(20000);
        expect(playing()).toBeNull();
        expect(line()).not.toBeNull();
        await show(before, { ...before });
        expect(line()).toBeNull();
      }
      // Back in the battle itself nothing plays out.
      await show(after);
      expect(playing()).toBeNull();
      // An attack that was not played out, as in a battle opened later: a while longer.
      await show({ ...after, scenarioId: "another", eventCount: 30, events: [{ ...after.events[0], n: 30 }] });
      expect(line()).not.toBeNull();
      await wait(20000);
      expect(line()).toBeNull();
    } finally {
      await act(async () => app.unmount());
      root.remove();
      vi.useRealTimers();
    }
  });

  it("brings attacker and target out from under the message with the dice", async () => {
    // A window of 390 by 500 pixels with a message over its lower 280 (110 down its frame, which begins 110 down), on a device without movement.
    const sizes = { clientWidth: 390, clientHeight: 500, offsetTop: 110, offsetHeight: 192 };
    const kept = Object.keys(sizes).map((key) => {
      const owner = key.startsWith("client") ? Element.prototype : HTMLElement.prototype;
      const old = Object.getOwnPropertyDescriptor(owner, key)!;
      Object.defineProperty(owner, key, { configurable: true, get: () => sizes[key as keyof typeof sizes] });
      return () => Object.defineProperty(owner, key, old);
    });
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 390, bottom: 500, width: 390, height: 500, x: 0, y: 0 } as DOMRect);
    // jsdom's own frames can stall after the fake clock of the tests above.
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => window.setTimeout(() => f(performance.now()), 5));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
    const media = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} })) as unknown as typeof media;
    const root = document.createElement("div");
    root.className = "md-main";
    const map = root.appendChild(document.createElement("div"));
    const foot = root.appendChild(document.createElement("div"));
    foot.className = "md-at-foot";
    foot.appendChild(document.createElement("div")).className = "md-banner";
    document.body.appendChild(root);
    const app = createRoot(map);
    const show = (state: GameState) =>
      act(async () => app.render(<MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => {}} />));
    /** How far down the window a point of the map lies. */
    const down = (y: number) => {
      const { W, H } = mapSize(sc);
      const fit = Math.min(390 / W, 500 / H);
      const shift = [...map.querySelectorAll("svg")].map((s) => /translate\([-\d.]+px, ([-\d.]+)px\)/.exec(s.style.transform)).find(Boolean);
      return Number(shift?.[1] ?? 0) + (500 - H * fit) / 2 + y * fit;
    };
    try {
      const [before, after] = attack(true);
      await show(before);
      const [a, t] = [hexCenter(sc, from), hexCenter(sc, to)];
      const low = Math.max(a.y, t.y) + 40;
      expect(down(low)).toBeGreaterThan(220);
      await show(after);
      await vi.waitFor(() => expect(down(low)).toBeLessThanOrEqual(220));
      expect(down(t.y - CARD_ROOM)).toBeGreaterThanOrEqual(0);
    } finally {
      await act(async () => app.unmount());
      root.remove();
      kept.forEach((back) => back());
      rect.mockRestore();
      window.matchMedia = media;
      vi.unstubAllGlobals();
    }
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
                const scene = { fight: { id: 1, count: 1, start: performance.now() - 1200, before, events: [e] }, A, T: [T], S: [1], W: 200 };
                await act(async () => app.render(<><AttackFx scene={scene} part="under" /><AttackFx scene={scene} part="over" /></>));
                expect(root.innerHTML).not.toContain("NaN");
              }
            }
          }
    await act(async () => app.unmount());
  });
});
