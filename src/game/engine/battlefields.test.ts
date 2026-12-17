import { EXTRA_BATTLEFIELDS } from "./battlefields";
import { getScenario, mirrorHex, neighbors, SCENARIOS, TERRAIN, totalVp, UNIT_IDS } from "./data";
import { aiAction } from "./ai";
import { applyAction, newGame, spawnHex } from "./engine";

describe("extra battlefields", () => {
  it("uses unique IDs without replacing existing scenarios", () => {
    expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(SCENARIOS.length);
    expect(SCENARIOS.some(s => s.id === "crossroads")).toBe(true);
    expect(SCENARIOS.some(s => s.id === "riverline")).toBe(true);
  });

  for (const def of EXTRA_BATTLEFIELDS) {
    it(def.name + " has valid and reachable terrain, objectives and starts", () => {
      const sc = getScenario(def.id);
      expect(sc.id).toBe(def.id);
      expect(sc.rows % 2).toBe(1);
      expect(def.map.every(row => row.length === sc.cols && /^[ .wru~b]+$/.test(row))).toBe(true);
      expect(sc.terrain.length).toBe(sc.cols * sc.rows);
      if (sc.targets) {
        // An asymmetric goal: a small part of the map, for one side only.
        for (const goal of sc.targets) if (goal !== null) expect(goal).toBeLessThanOrEqual(totalVp(sc) / 2);
        expect(sc.targets.filter((goal) => goal === null)).toHaveLength(sc.capWinner === undefined ? 0 : 1);
      } else {
        expect(sc.target).toBeGreaterThan(totalVp(sc) / 2);
        expect(sc.target).toBeLessThanOrEqual(totalVp(sc));
      }
      expect(sc.initiative).toBe(1);
      expect(Object.keys(sc.objectives).length).toBe(def.objectives.length);
      const isPassable = (hex: number) => {
        const terrain = sc.terrain[hex];
        return terrain !== null && terrain !== undefined && TERRAIN[terrain].passable;
      };
      const state = newGame(def.id, 101);
      expect(state.flags).toEqual({});
      for (const side of [0, 1] as const) {
        const camp = spawnHex(state, side);
        expect(isPassable(camp)).toBe(true);
        expect(sc.objectives[camp]).toBeUndefined();
        const seen = new Set([camp]);
        const queue = [camp];
        for (let i = 0; i < queue.length; i++) {
          for (const n of neighbors(sc, queue[i])) {
            if (isPassable(n) && !seen.has(n)) {
              seen.add(n);
              queue.push(n);
            }
          }
        }
        expect(seen.size).toBe(sc.terrain.filter(t => t !== null).length);
        for (const id of UNIT_IDS) {
          const u = state.units.find(u => u.id === id && u.side === side)!;
          if ((sc.deck[id] ?? 0) === 0) expect(u.hex).toBe(-1);
          else {
            expect(isPassable(u.hex)).toBe(true);
            expect(sc.objectives[u.hex]).toBeUndefined();
            expect(state.paths[side]).toContain(u.hex);
            expect(seen.has(u.hex)).toBe(true);
          }
        }
        for (const [hex, vp] of Object.entries(sc.objectives)) {
          expect(Number.isInteger(vp) && vp > 0).toBe(true);
          expect(seen.has(Number(hex))).toBe(true);
          expect(sc.objectives[mirrorHex(sc, Number(hex))]).toBe(vp);
        }
      }
    });
  }
  it("deal the standard deck and reserve, as The Battle for Bree does", () => {
    const bree = getScenario("walledtown");
    for (const def of EXTRA_BATTLEFIELDS) {
      const sc = getScenario(def.id);
      expect(sc.deck).toEqual(bree.deck);
      expect(sc.reserve).toEqual(bree.reserve);
    }
  });
  for (const id of ["minastirith", "moria"]) {
    it(`${id}: the Alliance needs 2 victory points within 15 rounds, else the Shadow holds out`, () => {
      const sc = getScenario(id);
      expect(sc.targets).toEqual([2, null]);
      expect(sc.roundCap).toBe(15);
      expect(sc.capWinner).toBe(1);
      for (let seed = 1; seed <= 6; seed++) {
        let s = newGame(id, seed * 53);
        while (s.phase !== "over") s = applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!);
        const end = s.log[s.log.length - 1].text;
        expect(s.round).toBeLessThanOrEqual(15);
        if (s.winner === 0) expect(s.players[0].vp >= 2 || end.includes("pinned")).toBe(true);
        else expect(end.includes("held out") || end.includes("pinned")).toBe(true);
      }
    }, 30_000);
  }
});
