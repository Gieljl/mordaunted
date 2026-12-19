import { EXTRA_BATTLEFIELDS } from "./battlefields";
import { campSites, coverOf, distance, getScenario, mirrorHex, neighbors, ownCamps, SCENARIOS, TERRAIN, totalVp, UNIT_IDS } from "./data";
import { aiAction } from "./ai";
import { applyAction, campHex, cardOptions, newGame, spawnHex, unitOf } from "./engine";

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
      expect(def.map.every(row => row.length === sc.cols && /^[ .wru~bsf]+$/.test(row))).toBe(true);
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
        // Every camp, where each company has its own: on the map, off the objectives, and a path from the start.
        for (const { hex } of campSites(sc)) {
          const own = side === 0 ? hex : mirrorHex(sc, hex);
          expect(isPassable(own)).toBe(true);
          expect(sc.objectives[own]).toBeUndefined();
          expect(state.paths[side]).toContain(own);
        }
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
  it("Amon Sûl: the summit is a hill crowned by ruins, and the goal needs it", () => {
    const sc = getScenario("amonsul");
    const cell = (c: number, r: number) => r * sc.cols + c;
    const summit = cell(3, 3);
    expect(sc.terrain[summit]).toBe("summit");
    // A hexagon three hexes across from the summit, every hex of it on the map.
    for (let hex = 0; hex < sc.terrain.length; hex++) expect(sc.terrain[hex] !== null).toBe(distance(sc, summit, hex) <= 3);
    // The slopes ring the summit.
    expect(neighbors(sc, summit).map((h) => sc.terrain[h])).toEqual(Array(6).fill("ridge"));
    // Hilltop ruins count as a hill: +3 against the fields below, +1 against the slopes or another hill.
    const field = sc.terrain.findIndex((t) => t === "plains");
    expect(coverOf(sc, summit, field)).toBe(3);
    expect(coverOf(sc, summit, neighbors(sc, summit)[0])).toBe(1);
    expect(coverOf(sc, neighbors(sc, summit)[0], summit)).toBe(1);
    // The summit (2), the dell (1) and the fallen stones (1): neither the summit nor both others alone reach the goal.
    expect(sc.objectives).toEqual({ [summit]: 2, [cell(1, 3)]: 1, [cell(5, 3)]: 1 });
    expect(sc.target).toBe(3);
    expect(sc.terrain[cell(1, 3)]).toBe("woods");
    expect(sc.terrain[cell(5, 3)]).toBe("ruins");
  });
  it("Amon Sûl: each company returns at a camp of its own, the hero at its mark", () => {
    const sc = getScenario("amonsul");
    const cell = (c: number, r: number) => r * sc.cols + c;
    expect(ownCamps(sc)).toBe(true);
    expect(sc.camps).toEqual({ A: cell(1, 5), B: cell(5, 5), C: cell(3, 6), hero: cell(3, 6) });
    const s = newGame("amonsul", 5);
    for (const side of [0, 1] as const) {
      const mine = (hex: number) => (side === 0 ? hex : mirrorHex(sc, hex));
      for (const id of UNIT_IDS) expect(campHex(s, side, id)).toBe(mine(sc.camps[id === "marksman" ? "hero" : (id.slice(-1) as "A" | "B" | "C")]));
      // Companies A and B start at their own camps.
      expect(unitOf(s, side, "riflesA").hex).toBe(mine(cell(1, 5)));
      expect(unitOf(s, side, "pathB").hex).toBe(mine(cell(5, 5)));
    }

    // Reinforced, company B's archers join at camp B and the hero at its mark.
    let t = newGame("amonsul", 5);
    t.phase = "play";
    t.active = 0;
    t.players[0].hand = [{ id: 9001, type: "major" }];
    t = applyAction(t, { t: "play", side: 0, cardId: 9001, act: "reinforce", picks: ["heavyB", "marksman"] });
    expect(unitOf(t, 0, "heavyB").hex).toBe(cell(5, 5));
    expect(unitOf(t, 0, "marksman").hex).toBe(cell(3, 6));
    expect(t.log[t.log.length - 1].text).toContain("return to their camps");

    // Off the board, company A's infantry acts from camp A, and comes back there.
    const u = newGame("amonsul", 5);
    u.phase = "play";
    u.active = 1;
    unitOf(u, 1, "riflesA").hex = -1;
    u.players[1].hand = [{ id: 9101, type: "riflesA" }];
    const move = cardOptions(u, 1, { id: 9101, type: "riflesA" }).find((o) => o.act === "move" && o.enabled)!;
    for (const hex of move.targets!) expect(distance(sc, hex, mirrorHex(sc, cell(1, 5)))).toBe(1);
    const back = applyAction(u, { t: "play", side: 1, cardId: 9101, act: "move", hex: move.targets![0] });
    expect(back.events[0]).toMatchObject({ kind: "other", text: "Shadow Orc Warband A returns to its camp." });

    // Battlefields with one camp keep it for every unit.
    const bree = newGame("walledtown", 5);
    for (const id of UNIT_IDS) expect(campHex(bree, 0, id)).toBe(spawnHex(bree, 0));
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
