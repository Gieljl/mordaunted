import { EXTRA_BATTLEFIELDS } from "./battlefields";
import { campSites, canEnter, CARD_TYPES, coverOf, distance, getScenario, goalsText, mirrored, mirrorHex, missionText, neighbors, SCENARIOS, setupOf, TERRAIN, totalVp, UNIT_IDS } from "./data";
import { aiAction } from "./ai";
import { aimHexes, applyAction, campHex, cardOptions, newGame, spawnHex, unitOf, upgradeState } from "./engine";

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
  describe("Amon Sûl: the Shadow attacks from the west", () => {
    const sc = getScenario("amonsul");
    const cell = (c: number, r: number) => r * sc.cols + c;
    // The north tower, the summit and the south tower.
    const forts = [cell(2, 1), cell(3, 2), cell(2, 3)];

    it("is listed with the balanced and tested battlefields, not in beta", () => {
      expect(sc.status).toBe("tested");
    });

    it("has the shape of Hoogstad: rows of 3, 3, 4, 3 and 3 hexes", () => {
      expect([sc.cols, sc.rows]).toEqual([4, 5]);
      const rows = Array.from({ length: sc.rows }, (_, r) => sc.terrain.slice(r * sc.cols, (r + 1) * sc.cols).map((t) => (t ? "x" : " ")).join(""));
      expect(rows).toEqual(["xxx ", "xxx ", "xxxx", "xxx ", "xxx "]);
    });

    it("puts the Alliance on the walled hilltop in the east, the Shadow in the west", () => {
      expect(mirrored(sc)).toBe(false);
      // The two towers and the summit: hills, 1 victory point each, all under the Alliance's banners.
      expect(sc.objectives).toEqual({ [forts[0]]: 1, [forts[1]]: 1, [forts[2]]: 1 });
      expect(forts.map((h) => sc.terrain[h])).toEqual(["fort", "summit", "fort"]);
      for (const h of forts) expect(coverOf(sc, h, cell(1, 1))).toBe(3);
      const s = newGame("amonsul", 3);
      expect(forts.map((h) => s.flags[h])).toEqual([0, 0, 0]);
      expect([s.players[0].vp, s.players[1].vp]).toEqual([3, 0]);
      expect(sc.targets).toEqual([null, 1]);
      // No last round: the Alliance can only win by pinning.
      expect(sc.roundCap).toBeUndefined();
      expect(sc.capWinner).toBeUndefined();
      expect(s.initiative).toBe(1);
      // A company on each tower and on the summit, each at its own camp; the hero camps on the summit.
      for (const [id, hex] of [["riflesA", cell(2, 1)], ["riflesB", cell(3, 2)], ["riflesC", cell(2, 3)]] as const) {
        expect(unitOf(s, 0, id).hex).toBe(hex);
        expect(campHex(s, 0, id)).toBe(hex);
      }
      expect(campHex(s, 0, "marksman")).toBe(cell(3, 2));
      // The Shadow's three companies along the western edge, the Wraith with company B.
      for (const [id, hex] of [["riflesA", cell(0, 0)], ["riflesB", cell(0, 2)], ["riflesC", cell(0, 4)]] as const) {
        expect(unitOf(s, 1, id).hex).toBe(hex);
        expect(campHex(s, 1, id)).toBe(hex);
      }
      expect(campHex(s, 1, "marksman")).toBe(cell(0, 2));
      // Only infantry on the map at the start: scouts, archers and heroes wait in the reserve.
      expect(s.units.filter((u) => u.hex >= 0).every((u) => u.id.startsWith("rifles"))).toBe(true);
      // Paths: the Shadow's in the west, the Alliance's in front of its walls.
      expect([...s.paths[1]].sort((a, b) => a - b)).toEqual([cell(0, 0), cell(1, 0), cell(0, 1), cell(0, 2), cell(0, 3), cell(0, 4), cell(1, 4)].sort((a, b) => a - b));
      expect([...s.paths[0]].sort((a, b) => a - b)).toEqual([cell(2, 0), cell(2, 1), cell(2, 2), cell(3, 2), cell(2, 3), cell(2, 4)].sort((a, b) => a - b));
      // Every hex can be reached.
      const seen = new Set([cell(0, 2)]);
      const queue = [cell(0, 2)];
      for (let i = 0; i < queue.length; i++) for (const n of neighbors(sc, queue[i])) if (!seen.has(n)) (seen.add(n), queue.push(n));
      expect(seen.size).toBe(16);
    });

    it("walls the fort on its western side, with one gate below the summit", () => {
      expect(sc.walls.map((w) => w.hex).sort((a, b) => a - b)).toEqual([...forts].sort((a, b) => a - b));
      for (const w of sc.walls) for (const e of w.edges) expect(["nw", "w", "sw"]).toContain(e);
      expect(sc.walls.filter((w) => w.gate).map((w) => [w.hex, w.gate])).toEqual([[cell(3, 2), "w"]]);
    });

    it("has dense forest on the three tiles before the wall, as Hoogstad has", () => {
      for (const h of [cell(1, 1), cell(2, 2), cell(1, 3)]) {
        expect(sc.terrain[h]).toBe("forest");
        expect(neighbors(sc, h).some((n) => forts.includes(n))).toBe(true);
      }
    });

    it("the Shadow wins by taking one of the three", () => {
      let s = newGame("amonsul", 3);
      s.phase = "play";
      s.active = 1;
      unitOf(s, 1, "riflesA").hex = forts[0];
      // While the Alliance's infantry still stand on it, the fort hex cannot be captured.
      s.players[1].hand = [{ id: 9200, type: "riflesA" }];
      expect(() => applyAction(s, { t: "play", side: 1, cardId: 9200, act: "capture" })).toThrow(/drive/);
      // Driven off: the Shadow takes it.
      unitOf(s, 0, "riflesA").hex = -1;
      s.players[1].hand = [{ id: 9201, type: "riflesA" }];
      s = applyAction(s, { t: "play", side: 1, cardId: 9201, act: "capture" });
      expect(s.phase).toBe("over");
      expect(s.winner).toBe(1);
      expect([s.players[0].vp, s.players[1].vp]).toEqual([2, 1]);
    });

    it("the Alliance wins by driving every Orc Warband from the field", () => {
      let s = newGame("amonsul", 3);
      s.phase = "play";
      s.active = 0;
      for (const id of ["riflesA", "riflesB", "riflesC"] as const) unitOf(s, 1, id).hex = -1;
      s.players[0].hand = [{ id: 9301, type: "static" }];
      s = applyAction(s, { t: "play", side: 0, cardId: 9301, act: "hold" });
      expect(s.winner).toBe(0);
      expect(s.log[s.log.length - 1].text).toContain("pinned");
    });

    it("brings units in at their own camps", () => {
      for (const [id, camp] of [["pathA", cell(0, 0)], ["heavyC", cell(0, 4)], ["marksman", cell(0, 2)]] as const) {
        const s = newGame("amonsul", 3);
        s.phase = "play";
        s.active = 1;
        s.players[1].hand = [{ id: 9401, type: id }];
        const move = cardOptions(s, 1, s.players[1].hand[0]).find((o) => o.act === "move")!;
        const next = applyAction(s, { t: "play", side: 1, cardId: 9401, act: "move", hex: move.targets![0] });
        expect(next.events.find((e) => e.kind === "move")).toMatchObject({ unit: id, from: camp });
      }
    });

    it("explains the goals", () => {
      expect(goalsText(sc)).toBe(
        "The Shadow wins by controlling 1 victory point. The Alliance wins only by pinning the Shadow, so that it has no infantry left on the board; pinning the Alliance wins for the Shadow too.",
      );
      expect(missionText(sc)).toContain("The Alliance starts with 3 on its banners.");
    });
  });

  describe("Brandywine Bridge: the Alliance comes down to the Shadow's river", () => {
    const sc = getScenario("brandywine");
    const cell = (c: number, r: number) => r * sc.cols + c;
    const [estate, farmstead, westBank, bridge, eastBank, hall] = [cell(1, 0), cell(3, 0), cell(1, 2), cell(2, 2), cell(3, 2), cell(2, 4)];

    it("is listed with the balanced and tested battlefields, not in beta", () => {
      expect(sc.status).toBe("tested");
    });

    it("has rows of 3, 4, 3, 4 and 3 hexes, with the river and its bridge in the middle", () => {
      expect([sc.cols, sc.rows]).toEqual([4, 5]);
      const rows = Array.from({ length: sc.rows }, (_, r) => sc.terrain.slice(r * sc.cols, (r + 1) * sc.cols).map((t) => (t ? "x" : " ")).join(""));
      expect(rows).toEqual([" xxx", "xxxx", " xxx", "xxxx", " xxx"]);
      expect([westBank, bridge, eastBank].map((h) => sc.terrain[h])).toEqual(["water", "bridge", "water"]);
      // The cover printed on the scenario's map, row by row.
      const cover = (r: number) => sc.terrain.slice(r * sc.cols, (r + 1) * sc.cols).filter((t) => t).map((t) => TERRAIN[t!].cover);
      expect([0, 1, 2, 3, 4].map(cover)).toEqual([[1, 3, 1], [2, 2, 2, 1], [0, 0, 0], [0, 0, 0, 0], [1, 1, 3]]);
    });

    it("has 8 victory points and a goal of 5, only the Alliance holding banners at the start, worth 3", () => {
      expect(sc.objectives).toEqual({ [estate]: 1, [farmstead]: 2, [westBank]: 1, [bridge]: 2, [eastBank]: 1, [hall]: 1 });
      expect(totalVp(sc)).toBe(8);
      expect(sc.target).toBe(5);
      expect(sc.targets).toBeUndefined();
      const s = newGame("brandywine", 3);
      // The banks, the bridge and Brandy Hall start neutral.
      expect(s.flags).toEqual({ [estate]: 0, [farmstead]: 0 });
      expect([s.players[0].vp, s.players[1].vp]).toEqual([3, 0]);
      expect(s.initiative).toBe(0);
    });

    it("sets up each side as the scenario does, with camps of their own", () => {
      expect(mirrored(sc)).toBe(false);
      const s = newGame("brandywine", 3);
      const onMap = (side: 0 | 1) => Object.fromEntries(s.units.filter((u) => u.side === side && u.hex >= 0).map((u) => [u.id, u.hex]));
      expect(onMap(0)).toEqual({ riflesA: estate, pathA: estate, riflesB: farmstead, pathB: farmstead, marksman: cell(1, 4) });
      expect(onMap(1)).toEqual({ riflesA: westBank, pathA: westBank, heavyA: westBank, riflesB: eastBank, pathB: eastBank, heavyB: eastBank });
      expect([campHex(s, 0, "heavyA"), campHex(s, 0, "heavyB"), campHex(s, 0, "marksman")]).toEqual([estate, farmstead, cell(1, 4)]);
      expect([campHex(s, 1, "riflesA"), campHex(s, 1, "riflesB")]).toEqual([westBank, eastBank]);
      // The Alliance has scouted the fields and the farm on its flanks; the Shadow nothing beyond its banks.
      expect([...s.paths[0]].sort((a, b) => a - b)).toEqual([estate, farmstead, cell(0, 1), cell(3, 1), cell(1, 4)].sort((a, b) => a - b));
      expect([...s.paths[1]].sort((a, b) => a - b)).toEqual([westBank, eastBank]);
    });

    it("deals each side its own deck and reserve", () => {
      const s = newGame("brandywine", 3);
      const count = (side: 0 | 1) => {
        const n: Record<string, number> = {};
        for (const c of s.players[side].deck.concat(s.players[side].hand)) n[c.type] = (n[c.type] ?? 0) + 1;
        return n;
      };
      expect(count(0)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, marksman: 3, static: 2 });
      expect(count(1)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, heavyA: 1, heavyB: 1, static: 2 });
      const reserve = (side: 0 | 1) => Object.fromEntries(Object.entries(s.players[side].reserve).filter(([, n]) => n > 0));
      expect(reserve(0)).toEqual({ riflesA: 4, riflesB: 4, pathA: 2, pathB: 2, heavyA: 3, heavyB: 3, static: 8 });
      expect(reserve(1)).toEqual({ riflesA: 4, riflesB: 4, pathA: 2, pathB: 2, heavyA: 2, heavyB: 2, static: 8 });
    });

    it("plays on when one side is pinned, and ends when both are, the most victory points winning", () => {
      let s = newGame("brandywine", 3);
      s.phase = "play";
      s.active = 0;
      for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 1, id).hex = -1;
      s.players[0].hand = [{ id: 9501, type: "static" }, { id: 9502, type: "static" }];
      s = applyAction(s, { t: "play", side: 0, cardId: 9501, act: "hold" });
      expect(s.phase).not.toBe("over");
      for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 0, id).hex = -1;
      s.active = 0;
      s.players[0].hand = [{ id: 9503, type: "static" }];
      s = applyAction(s, { t: "play", side: 0, cardId: 9503, act: "hold" });
      expect(s.phase).toBe("over");
      // The Alliance holds 3 victory points, the Shadow none.
      expect(s.winner).toBe(0);
      expect(s.log[s.log.length - 1].text).toContain("Both sides are pinned");
      expect(sc.pinWins).toBeUndefined();
    });

    it("plays to the end between two computer players", () => {
      for (let seed = 1; seed <= 4; seed++) {
        let s = newGame("brandywine", seed * 71);
        for (let n = 0; s.phase !== "over" && n < 5000; n++) s = applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!);
        expect(s.phase).toBe("over");
      }
    }, 60_000);
  });

  describe("Osgiliath: a city on the river, with forces of its own per side", () => {
    const sc = getScenario("osgiliath");
    const cell = (c: number, r: number) => r * sc.cols + c;
    const sorted = (hexes: number[]) => [...hexes].sort((a, b) => a - b);

    it("is listed with the balanced and tested battlefields, not in beta", () => {
      expect(sc.status).toBe("tested");
    });

    it("has the shape of the scenario: 2, 3, 4, 4 and 5 hexes, the Alliance's forts at the bottom", () => {
      expect([sc.cols, sc.rows]).toEqual([5, 5]);
      const rows = Array.from({ length: sc.rows }, (_, r) => sc.terrain.slice(r * sc.cols, (r + 1) * sc.cols).map((t) => (t ? "x" : " ")).join(""));
      expect(rows).toEqual(["  xx ", " xxx ", " xxxx", "xxxx ", "xxxxx"]);
      expect(mirrored(sc)).toBe(false);
      for (const h of [cell(0, 4), cell(1, 4), cell(4, 4)]) {
        expect(sc.terrain[h]).toBe("fort");
        expect(coverOf(sc, h, cell(2, 4))).toBe(3);
        expect(coverOf(sc, h, cell(1, 4))).toBe(1);
      }
      expect([cell(3, 0), cell(3, 3)].map((h) => sc.terrain[h])).toEqual(["bridge", "bridge"]);
      // Every hex can be reached.
      const seen = new Set([cell(0, 4)]);
      const queue = [cell(0, 4)];
      for (let i = 0; i < queue.length; i++) for (const n of neighbors(sc, queue[i])) if (!seen.has(n)) (seen.add(n), queue.push(n));
      expect(seen.size).toBe(18);
    });

    it("has seven unclaimed banners worth 10; 7 wins, and the Alliance holds the initiative", () => {
      expect(Object.keys(sc.objectives)).toHaveLength(7);
      expect(totalVp(sc)).toBe(10);
      expect(sc.target).toBe(7);
      const s = newGame("osgiliath", 3);
      expect(s.flags).toEqual({});
      expect([s.players[0].vp, s.players[1].vp]).toEqual([0, 0]);
      expect(s.initiative).toBe(0);
    });

    it("sets up each side as the scenario does, with a camp per company", () => {
      const s = newGame("osgiliath", 3);
      const on = (side: 0 | 1) => Object.fromEntries(s.units.filter((u) => u.side === side && u.hex >= 0).map((u) => [u.id, u.hex]));
      expect(on(0)).toEqual({ riflesA: cell(1, 4), pathA: cell(1, 4), riflesB: cell(0, 4), pathB: cell(0, 4) });
      expect(on(1)).toEqual({ riflesA: cell(3, 2), heavyA: cell(3, 2), riflesB: cell(1, 1), riflesC: cell(2, 0), mortar: cell(4, 4) });
      expect(["riflesA", "riflesB", "riflesC", "marksman", "mortar"].map((id) => campHex(s, 0, id as never))).toEqual([cell(1, 4), cell(0, 4), cell(0, 4), cell(0, 4), cell(0, 4)]);
      // The Shadow's Catapult camps where it starts, on the southern fort; the Wraith at the west gate.
      expect(["riflesA", "riflesB", "riflesC", "marksman", "mortar"].map((id) => campHex(s, 1, id as never))).toEqual([cell(3, 2), cell(1, 1), cell(2, 0), cell(2, 0), cell(4, 4)]);
      // Scouted at the start: the Alliance's forts and the fields before them; the Shadow's three quarters and the southern fort.
      expect(sorted(s.paths[0])).toEqual(sorted([cell(0, 4), cell(1, 4), cell(2, 4), cell(0, 3), cell(1, 3)]));
      // The southern fort, where the Catapult starts and camps, carries no Shadow path mark.
      expect(sorted(s.paths[1])).toEqual(sorted([cell(2, 0), cell(1, 1), cell(3, 2)]));
      expect(unitOf(s, 1, "mortar").hex).toBe(cell(4, 4));
    });

    it("takes the Shadow's path mark off the southern fort in a battle begun before, once", () => {
      // A battle begun before the fix: the Shadow had a path on the fort, and no fixes noted.
      const old = newGame("osgiliath", 5);
      old.paths[1].push(cell(4, 4));
      delete old.fixes;
      const up = upgradeState(old);
      expect(up.paths[1]).not.toContain(cell(4, 4));
      expect(up.fixes).toContain("osgiliath-fort-path");
      // Once fixed, a path the Shadow's scouts mark there later stays.
      up.paths[1].push(cell(4, 4));
      expect(upgradeState(up).paths[1]).toContain(cell(4, 4));
      // Other battlefields keep their paths; they only note the fix.
      const bree = newGame("walledtown", 5);
      delete bree.fixes;
      expect(upgradeState(bree).paths).toEqual(bree.paths);
    });

    it("deals each side the cards of the scenario: the Shadow's Catapult in its deck, the Alliance's Trebuchet in reserve", () => {
      const s = newGame("osgiliath", 3);
      const count = (side: 0 | 1) => {
        const n: Record<string, number> = {};
        for (const c of s.players[side].deck.concat(s.players[side].hand)) n[c.type] = (n[c.type] ?? 0) + 1;
        return n;
      };
      expect(count(0)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, static: 2 });
      expect(count(1)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, riflesC: 1, heavyA: 2, mortar: 2, static: 2 });
      const total = (side: 0 | 1) => Object.values(s.players[side].reserve).reduce((a, b) => a + b, 0);
      expect([total(0), total(1)]).toEqual([45, 42]);
      expect([s.players[0].reserve.mortar, s.players[1].reserve.mortar]).toEqual([3, 1]);
      expect([s.players[1].reserve.heavyA, s.players[1].reserve.pathA]).toEqual([1, 3]);
    });

    it("plays to the end with the computer on both sides", () => {
      for (let seed = 1; seed <= 4; seed++) {
        let s = newGame("osgiliath", seed * 71);
        for (let i = 0; i < 5000 && s.phase !== "over"; i++) s = applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!);
        expect(s.phase).toBe("over");
      }
    }, 30_000);

    it("plays on when one side is pinned, as the scenario says, and ends when both are", () => {
      expect(sc.pinWins).toBeFalsy();
      let s = newGame("osgiliath", 3);
      s.phase = "play";
      s.active = 0;
      for (const id of ["riflesA", "riflesB", "riflesC"] as const) unitOf(s, 1, id).hex = -1;
      s.players[0].hand = [{ id: 9601, type: "static" }];
      s = applyAction(s, { t: "play", side: 0, cardId: 9601, act: "hold" });
      expect(s.phase).not.toBe("over");
      for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 0, id).hex = -1;
      s.active = 0;
      s.players[0].hand = [{ id: 9602, type: "static" }];
      s = applyAction(s, { t: "play", side: 0, cardId: 9602, act: "hold" });
      expect(s.phase).toBe("over");
      expect(s.log[s.log.length - 1].text).toContain("Both sides are pinned");
    });
  });

  describe("six battlefields of the game's own, each with something on the map from the first turn", () => {
    const OWN = ["shipisland", "forestroad", "fourmeres", "brokencitadel", "stonering", "eyotford"];
    const shape = (id: string) => {
      const sc = getScenario(id);
      return Array.from({ length: sc.rows }, (_, r) => sc.terrain.slice(r * sc.cols, (r + 1) * sc.cols).filter((t) => t).length);
    };
    const onMap = (id: string, side: 0 | 1) => {
      const s = newGame(id, 3);
      return Object.fromEntries(s.units.filter((u) => u.side === side && u.hex >= 0).map((u) => [u.id, u.hex]));
    };
    const dealt = (id: string, side: 0 | 1) => {
      const s = newGame(id, 3);
      const n: Record<string, number> = {};
      for (const c of s.players[side].deck.concat(s.players[side].hand)) n[c.type] = (n[c.type] ?? 0) + 1;
      return n;
    };

    it("stand with the tested battlefields, not in beta, and are none of the board game's scenarios", () => {
      for (const id of OWN) {
        expect(getScenario(id).id).toBe(id);
        expect(getScenario(id).status).toBe("tested");
        expect(getScenario(id).tags).toEqual(getScenario(id).giants ? ["giants"] : []);
      }
    });

    it("leave the label Original to the six after a scenario of the board game, and share Giants with its two", () => {
      const with_ = (tag: "original" | "giants") => SCENARIOS.filter((sc) => sc.tags.includes(tag)).map((sc) => sc.id);
      expect(with_("original")).toEqual(["walledtown", "amonsul", "brandywine", "osgiliath", "entwash", "wold"]);
      expect(with_("giants")).toEqual(["entwash", "wold", "stonering", "eyotford"]);
      // What was tested before these six came is after the board game; nothing in beta is.
      for (const sc of SCENARIOS) if (sc.tags.includes("original")) expect(sc.status).toBe("tested");
    });

    it("each have a shape of their own", () => {
      expect(OWN.map(shape)).toEqual([
        [2, 3, 4, 3, 4, 3, 2],
        [4, 5, 6, 5, 4],
        [6, 7, 6, 7, 6],
        [4, 5, 6, 5, 6, 5, 4],
        [3, 4, 5, 4, 3],
        [5, 4, 5, 4, 5],
      ]);
    });

    it("can be walked from end to end, and every unit that starts on the map stands on its side's paths", () => {
      for (const id of OWN) {
        const sc = getScenario(id);
        const hexes = sc.terrain.flatMap((t, hex) => (t ? [hex] : []));
        const seen = new Set([hexes[0]]);
        const queue = [hexes[0]];
        for (let i = 0; i < queue.length; i++) for (const n of neighbors(sc, queue[i])) if (TERRAIN[sc.terrain[n]!].passable && !seen.has(n)) (seen.add(n), queue.push(n));
        expect(seen.size).toBe(hexes.length);
        const s = newGame(id, 3);
        for (const u of s.units) if (u.hex >= 0) expect(s.paths[u.side]).toContain(u.hex);
        for (const side of [0, 1] as const) {
          expect(sc.terrain[spawnHex(s, side)]).toBeTruthy();
          // A camp is never an objective, and no giant is kept out of the one it returns to.
          expect(sc.objectives[spawnHex(s, side)]).toBeUndefined();
          expect(sc.noGiants).not.toContain(campHex(s, side, "giantHeavy1"));
          // Every card in the deck that is a unit has that unit on the map, and the other way round.
          const deck = side === 1 && sc.side1 ? sc.side1.deck : sc.deck;
          for (const unit of UNIT_IDS) expect(unitOf(s, side, unit).hex >= 0).toBe((deck[unit] ?? 0) > 0);
        }
        // No giant is kept off an objective.
        for (const hex of sc.noGiants) expect(sc.objectives[hex]).toBeUndefined();
      }
    });

    it("ask for more than half of the victory points, the same of both sides", () => {
      for (const id of OWN) {
        const sc = getScenario(id);
        expect(sc.targets).toBeUndefined();
        expect(sc.roundCap).toBeUndefined();
        expect(sc.pinWins).toBeUndefined();
        expect(sc.target).toBeGreaterThan(totalVp(sc) / 2);
        expect(sc.target).toBeLessThan(totalVp(sc));
      }
      expect(OWN.map((id) => [totalVp(getScenario(id)), getScenario(id).target])).toEqual([[7, 4], [7, 4], [6, 4], [9, 5], [8, 5], [8, 5]]);
    });

    it("have the same ground for both sides, mirrored top to bottom; only the ford gives the sides giants of their own", () => {
      for (const id of OWN) {
        const sc = getScenario(id);
        expect(sc.rows % 2).toBe(1);
        sc.terrain.forEach((t, hex) => {
          if (!t) return;
          expect(sc.terrain[mirrorHex(sc, hex)]).toBe(t);
          expect(sc.objectives[mirrorHex(sc, hex)]).toBe(sc.objectives[hex]);
          expect(sc.noGiants.includes(mirrorHex(sc, hex))).toBe(sc.noGiants.includes(hex));
        });
        expect(mirrored(sc)).toBe(id !== "eyotford");
      }
      // The ford: companies, camps and banners mirror each other too.
      const ford = getScenario("eyotford");
      const [south, north] = [onMap("eyotford", 0), onMap("eyotford", 1)];
      for (const id of ["riflesA", "pathA", "riflesB", "pathB"]) expect(north[id]).toBe(mirrorHex(ford, south[id]));
      const s = newGame("eyotford", 3);
      expect(spawnHex(s, 1)).toBe(mirrorHex(ford, spawnHex(s, 0)));
      const flags = (side: 0 | 1) => Object.keys(s.flags).map(Number).filter((hex) => s.flags[hex] === side);
      expect(flags(1).sort((a, b) => a - b)).toEqual(flags(0).map((hex) => mirrorHex(ford, hex)).sort((a, b) => a - b));
      expect([s.players[0].vp, s.players[1].vp]).toEqual([2, 2]);
    });

    it("The Ship Island: the archers of both companies are ashore, a hill before them that sees the fort", () => {
      const sc = getScenario("shipisland");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(onMap("shipisland", 0)).toEqual({ riflesA: cell(0, 5), pathA: cell(0, 5), heavyA: cell(0, 5), riflesB: cell(2, 5), pathB: cell(2, 5), heavyB: cell(2, 5) });
      expect(onMap("shipisland", 1)).toEqual({ riflesA: cell(0, 1), pathA: cell(0, 1), heavyA: cell(0, 1), riflesB: cell(2, 1), pathB: cell(2, 1), heavyB: cell(2, 1) });
      expect(dealt("shipisland", 0)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, heavyA: 1, heavyB: 1, static: 2 });
      // The cards in the deck come out of the reserve: three of each archers in all, as everywhere.
      expect([sc.reserve.heavyA, sc.reserve.heavyB, sc.reserve.heavyC]).toEqual([2, 2, 3]);
      // The fort in the middle is worth 3; from the hill before either end it has the cover of a hill seen from a hill.
      const [fort, hill, far] = [cell(1, 3), cell(1, 5), cell(1, 1)];
      expect(sc.objectives[fort]).toBe(3);
      expect([sc.terrain[fort], sc.terrain[hill], sc.terrain[far]]).toEqual(["fort", "ridge", "ridge"]);
      expect([distance(sc, hill, fort), distance(sc, far, fort)]).toEqual([2, 2]);
      expect([coverOf(sc, fort, hill), coverOf(sc, fort, cell(1, 4))]).toEqual([1, 3]);
    });

    it("The Forest Road: both heroes lie in wait by the west end of the road, each on its own side of it", () => {
      const sc = getScenario("forestroad");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(onMap("forestroad", 0)).toEqual({ riflesA: cell(2, 4), pathA: cell(2, 4), riflesB: cell(3, 4), pathB: cell(3, 4), marksman: cell(0, 3) });
      expect(onMap("forestroad", 1)).toEqual({ riflesA: cell(2, 0), pathA: cell(2, 0), riflesB: cell(3, 0), pathB: cell(3, 0), marksman: cell(0, 1) });
      expect(dealt("forestroad", 1)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, marksman: 2, static: 2 });
      expect(sc.reserve.marksman).toBe(1);
      const road = cell(1, 2);
      expect(sc.objectives[road]).toBe(1);
      expect(sc.terrain[road]).toBe("plains");
      for (const hero of [cell(0, 3), cell(0, 1)]) {
        expect(sc.terrain[hero]).toBe("woods");
        expect(distance(sc, hero, road)).toBe(1);
      }
      // The hero comes back at the camp, with the companies, not where it lay in wait.
      const s = newGame("forestroad", 3);
      expect(campHex(s, 0, "marksman")).toBe(cell(2, 4));
      // The paths the map marks: round the companies, and the hero's hiding place.
      expect([...s.paths[0]].sort((a, b) => a - b)).toEqual([cell(0, 3), cell(1, 3), cell(2, 3), cell(3, 3), cell(1, 4), cell(2, 4), cell(3, 4), cell(4, 4)].sort((a, b) => a - b));
    });

    it("The Four Meres: both siege engines stand on a mound, and reach the far half of the plain from there", () => {
      const sc = getScenario("fourmeres");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(onMap("fourmeres", 0)).toEqual({ riflesA: cell(3, 4), pathA: cell(3, 4), riflesB: cell(4, 4), pathB: cell(4, 4), mortar: cell(2, 4) });
      expect(onMap("fourmeres", 1)).toEqual({ riflesA: cell(3, 0), pathA: cell(3, 0), riflesB: cell(4, 0), pathB: cell(4, 0), mortar: cell(2, 0) });
      expect(dealt("fourmeres", 0)).toEqual({ major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, mortar: 2, static: 2 });
      expect(sc.reserve.mortar).toBe(1);
      expect(sc.terrain[cell(2, 4)]).toBe("ridge");
      expect(sc.terrain.filter((t) => t === "water")).toHaveLength(4);
      // Six banners, 1 each, four of them in the open.
      expect(Object.values(sc.objectives)).toEqual([1, 1, 1, 1, 1, 1]);
      expect(Object.keys(sc.objectives).filter((hex) => sc.terrain[Number(hex)] === "plains")).toHaveLength(2);
      const s = newGame("fourmeres", 3);
      const reach = aimHexes(s, cell(2, 4));
      // The enemy's lines and the eastern half of the middle row; not the banners right before it.
      for (const hex of [cell(3, 0), cell(4, 0), cell(3, 1), cell(4, 2), cell(6, 2)]) expect(reach).toContain(hex);
      for (const hex of [cell(3, 3), cell(3, 2), cell(1, 2)]) expect(reach).not.toContain(hex);
    });

    it("The Broken Citadel: three companies and both senior commanders from the first turn", () => {
      const sc = getScenario("brokencitadel");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(onMap("brokencitadel", 0)).toEqual({ riflesA: cell(0, 5), pathA: cell(0, 5), riflesB: cell(2, 5), pathB: cell(2, 5), riflesC: cell(4, 5), pathC: cell(4, 5) });
      expect(onMap("brokencitadel", 1)).toEqual({ riflesA: cell(0, 1), pathA: cell(0, 1), riflesB: cell(2, 1), pathB: cell(2, 1), riflesC: cell(4, 1), pathC: cell(4, 1) });
      expect(dealt("brokencitadel", 0)).toEqual({ major: 1, captain: 1, adjutantA: 1, adjutantB: 1, adjutantC: 1, riflesA: 1, riflesB: 1, riflesC: 1, pathA: 1, pathB: 1, pathC: 1, static: 2 });
      // Deck and reserve together are the cards of every battlefield: nothing more, nothing less.
      const bree = getScenario("walledtown");
      for (const type of CARD_TYPES) expect((sc.deck[type] ?? 0) + (sc.reserve[type] ?? 0)).toBe((bree.deck[type] ?? 0) + (bree.reserve[type] ?? 0));
      expect(sc.objectives[cell(2, 3)]).toBe(3);
      expect(sc.terrain[cell(2, 3)]).toBe("summit");
    });

    it("The Stone Ring: a giant with each host, two cairns under each side's banners, and fells no giant can climb", () => {
      const sc = getScenario("stonering");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(sc.giants).toBe(true);
      expect(onMap("stonering", 0)).toEqual({ riflesA: cell(1, 4), pathA: cell(1, 4), giantHeavy1: cell(1, 4), riflesB: cell(3, 4), pathB: cell(3, 4) });
      expect(onMap("stonering", 1)).toEqual({ riflesA: cell(1, 0), pathA: cell(1, 0), giantHeavy1: cell(1, 0), riflesB: cell(3, 0), pathB: cell(3, 0) });
      expect(dealt("stonering", 1)).toEqual({ major: 1, giantCommander: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, giantHeavy1: 1, static: 2 });
      const s = newGame("stonering", 3);
      expect(s.reinforcements).toBe(true);
      expect(s.flags).toEqual({ [cell(1, 3)]: 0, [cell(3, 3)]: 0, [cell(1, 1)]: 1, [cell(3, 1)]: 1 });
      expect([s.players[0].vp, s.players[1].vp]).toEqual([2, 2]);
      expect([...sc.noGiants].sort((a, b) => a - b)).toEqual([cell(0, 1), cell(4, 2), cell(0, 3)]);
      expect(sc.noGiants.map((hex) => sc.terrain[hex]).sort()).toEqual(["forest", "ridge", "ridge"]);
      expect(canEnter(sc, "giantHeavy1", cell(0, 3))).toBe(false);
      expect(canEnter(sc, "riflesA", cell(0, 3))).toBe(true);
      expect(canEnter(sc, "giantHeavy1", cell(2, 2))).toBe(true);
    });

    it("The Ford at the Eyot: two giants on each bank, and a river they can cross by the eyot only", () => {
      const sc = getScenario("eyotford");
      const cell = (c: number, r: number) => r * sc.cols + c;
      expect(sc.giants).toBe(true);
      expect(onMap("eyotford", 0)).toEqual({ riflesA: cell(0, 3), pathA: cell(0, 3), riflesB: cell(3, 3), pathB: cell(3, 3), giantLight: cell(2, 4), giantHeavy1: cell(2, 4) });
      expect(onMap("eyotford", 1)).toEqual({ riflesA: cell(0, 1), pathA: cell(0, 1), riflesB: cell(3, 1), pathB: cell(3, 1), giantHeavy1: cell(2, 1), giantHeavy2: cell(2, 1) });
      // The Shadow's giants are slower than the Alliance's light one: they start on the way down to the ford, one step from the eyot.
      const eyot = cell(2, 2);
      expect(distance(sc, cell(2, 1), eyot)).toBe(1);
      expect(distance(sc, cell(2, 4), eyot)).toBe(2);
      expect(dealt("eyotford", 0)).toEqual({ major: 1, giantCommander: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, giantLight: 1, giantHeavy1: 1, static: 2 });
      expect(dealt("eyotford", 1)).toEqual({ major: 1, giantCommander: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, giantHeavy1: 1, giantHeavy2: 1, static: 2 });
      // Every giant card is somewhere: three of each giant per side, deck and reserve together.
      for (const side of [0, 1] as const) {
        const setup = setupOf(sc, side);
        for (const giant of ["giantLight", "giantHeavy1", "giantHeavy2"] as const) expect((setup.deck[giant] ?? 0) + (setup.reserve[giant] ?? 0)).toBe(3);
      }
      // The river: all the water, in the middle row, and no way across for a giant but the eyot.
      const river = sc.terrain.flatMap((t, hex) => (t === "water" ? [hex] : []));
      expect(river).toEqual([cell(0, 2), cell(1, 2), cell(3, 2), cell(4, 2)]);
      expect([...sc.noGiants].sort((a, b) => a - b)).toEqual(river);
      expect([sc.terrain[eyot], sc.objectives[eyot]]).toEqual(["ruins", 2]);
      const seen = new Set([cell(2, 0)]);
      const queue = [cell(2, 0)];
      for (let i = 0; i < queue.length; i++) for (const n of neighbors(sc, queue[i])) if (n !== eyot && canEnter(sc, "giantHeavy1", n) && !seen.has(n)) (seen.add(n), queue.push(n));
      expect(seen.has(cell(2, 4))).toBe(false);
      expect(seen.size).toBe(9);
      // Infantry wades through anywhere.
      expect(canEnter(sc, "riflesA", cell(0, 2))).toBe(true);
      // Paths at the start: where a side stands and camps, and both hexes between its fort and the eyot.
      const s = newGame("eyotford", 3);
      expect([...s.paths[0]].sort((a, b) => a - b)).toEqual([cell(0, 3), cell(1, 3), cell(2, 3), cell(3, 3), cell(2, 4)]);
      expect([...s.paths[1]].sort((a, b) => a - b)).toEqual([cell(2, 0), cell(0, 1), cell(1, 1), cell(2, 1), cell(3, 1)]);
    });

    it("play to the end with the computer on both sides", () => {
      for (const id of OWN)
        for (let seed = 1; seed <= 3; seed++) {
          let s = newGame(id, seed * 71);
          for (let n = 0; s.phase !== "over" && n < 20000; n++) s = applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!);
          expect(s.phase).toBe("over");
        }
    }, 120_000);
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
