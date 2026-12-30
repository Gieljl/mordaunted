// The two battlefields from Undaunted: Reinforcements (Normandy 101 and 102):
// always with giants, hexes closed to them, and camps that can move.

import { CardType, GIANT_IDS, SCENARIOS, Side, UnitId, canEnter, coverOf, getScenario, noGiantsOn, setupOf, totalVp } from "./data";
import { Card, GameState, applyAction, campHex, cardOptions, newGame, reachable, retreatHexes, spawnHex, strength, unitOf } from "./engine";
import { upgradeState } from "./engine";
import { aiAction } from "./ai";

const turn = (scenario: string, side: Side, type: CardType): GameState => {
  const s = newGame(scenario, 5);
  s.phase = "play";
  s.active = side;
  s.players[side].hand = [{ id: 9001, type } as Card];
  return s;
};
const camp = (s: GameState, side: Side, type: CardType = "major") => cardOptions(s, side, { id: 9001, type }).find((o) => o.act === "camp");

describe("the Reinforcements battlefields", () => {
  const entwash = getScenario("entwash");
  const wold = getScenario("wold");

  it("have the printed worth, goal and cover", () => {
    expect([totalVp(entwash), entwash.target]).toEqual([12, 6]);
    expect([totalVp(wold), wold.target]).toEqual([14, 7]);
    const covers = (sc: typeof wold) => sc.terrain.map((t, h) => (t ? coverOf(sc, h) : null));
    expect(covers(entwash)).toEqual([2, 1, 1, 1, 1, 0, 0, 0, 0, null, null, 1, 0, 1, 1, null, 1, 2, 2, 3, null, null, null, null, 3]);
    expect(covers(wold)).toEqual([3, 1, 1, 3, 1, 2, 2, 1, 1, 2, null, 1, 1, 1, 3, 3, 1, 1, 3, null]);
  });

  it("always play with the giants, whatever was chosen", () => {
    for (const sc of [entwash, wold]) {
      expect(newGame(sc.id, 7)).toEqual(newGame(sc.id, 7, { reinforcements: true }));
      expect(newGame(sc.id, 7).reinforcements).toBe(true);
    }
    const e = newGame("entwash", 1);
    const at = (s: GameState, side: Side) => GIANT_IDS.map((id) => [unitOf(s, side, id).hex, strength(s, side, id), s.players[side].reserve[id]]);
    // Light, first heavy, second heavy: hex, cards in the deck, cards in the reserve.
    expect(at(e, 0)).toEqual([[18, 1, 2], [18, 1, 2], [-1, 0, 3]]);
    expect(at(e, 1)).toEqual([[-1, 0, 3], [1, 1, 2], [1, 1, 2]]);
    const w = newGame("wold", 1);
    expect(at(w, 0)).toEqual([[0, 1, 2], [-1, 0, 3], [-1, 0, 3]]);
    expect(at(w, 1)).toEqual([[-1, 0, 3], [-1, 0, 3], [9, 1, 2]]);
  });

  it("keep giants out of the closed hexes, but nobody else", () => {
    for (const sc of [entwash, wold]) {
      expect(sc.noGiants.length).toBeGreaterThan(0);
      for (const hex of sc.noGiants) {
        // The sign hangs where the pennant would.
        expect(sc.objectives[hex]).toBeUndefined();
        for (const id of GIANT_IDS) expect(canEnter(sc, id, hex)).toBe(false);
        expect(canEnter(sc, "riflesA", hex)).toBe(true);
      }
    }
    const s = newGame("entwash", 1);
    const troll = unitOf(s, 1, "giantHeavy1");
    // From the orchard the river bank lies next to it: no step, no way through, no retreat.
    expect([...reachable(s, troll, 2).keys()].filter((h) => noGiantsOn(entwash, h))).toEqual([]);
    expect(retreatHexes(s, troll).filter((h) => noGiantsOn(entwash, h))).toEqual([]);
  });

  it("start every unit and camp on ground it can enter", () => {
    for (const sc of [entwash, wold])
      for (const side of [0, 1] as Side[]) {
        const { starts, camps, spawn } = setupOf(sc, side);
        for (const [id, hex] of Object.entries(starts)) if (hex >= 0) expect(canEnter(sc, id as UnitId, hex)).toBe(true);
        for (const hex of [spawn, camps.giants]) expect(canEnter(sc, "giantHeavy1", hex)).toBe(true);
      }
  });

  it("let only the two senior commanders of the Wold move the camp, to another objective of theirs", () => {
    expect(camp(turn("entwash", 0, "major"), 0)).toBeUndefined();
    expect(camp(turn("wold", 0, "adjutantA"), 0, "adjutantA")).toBeUndefined();
    const s = turn("wold", 0, "captain");
    expect(camp(s, 0, "captain")!.enabled).toBe(false);
    s.flags = { 1: 0, 8: 1, 12: 0 };
    expect(camp(s, 0, "captain")!.targets).toEqual([1, 12]);
    const next = applyAction(s, { t: "play", side: 0, cardId: 9001, act: "camp", hex: 12 });
    expect(next.camps).toEqual([12, 9]);
    for (const id of ["riflesA", "giantHeavy1", "mortar"] as UnitId[]) expect(campHex(next, 0, id)).toBe(12);
    expect(spawnHex(next, 1)).toBe(9);
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 9001, act: "camp", hex: 8 })).toThrow();
    // A unit off the map comes in at the new camp, and the camp cannot move to where it stands.
    next.players[0].hand = [{ id: 9002, type: "riflesA" }];
    next.active = 0;
    unitOf(next, 0, "riflesA").hex = -1;
    const attack = cardOptions(next, 0, next.players[0].hand[0]).find((o) => o.act === "shoot")!;
    const back = applyAction(next, { t: "play", side: 0, cardId: 9002, act: "shoot", target: attack.units![0] });
    expect(back.events.find((e) => e.kind === "attack")).toMatchObject({ unit: "riflesA", from: 12 });
    expect(unitOf(back, 0, "riflesA").hex).toBe(12);
    expect(camp(next, 0)!.targets).toEqual([1]);
  });

  it("keep a moved camp through a save, and open a battle whose camps never moved", () => {
    const s = newGame("wold", 3);
    expect("camps" in s).toBe(false);
    expect(spawnHex(upgradeState(JSON.parse(JSON.stringify(s))), 1)).toBe(9);
    s.camps = [2, 9];
    expect(spawnHex(upgradeState(JSON.parse(JSON.stringify(s))), 0)).toBe(2);
  });

  it("are out of beta, and the computer moves its camp now and then", () => {
    for (const id of ["entwash", "wold"]) expect(SCENARIOS.find((s) => s.id === id)!.status).toBe("tested");
    let moves = 0;
    for (let seed = 1; seed <= 8 && !moves; seed++) {
      let s = newGame("wold", seed * 101);
      for (let n = 0; n < 1500 && s.phase !== "over"; n++) {
        const a = aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!;
        if (a.t === "play" && a.act === "camp") moves++;
        s = applyAction(s, a);
      }
    }
    expect(moves).toBeGreaterThan(0);
  });
});
