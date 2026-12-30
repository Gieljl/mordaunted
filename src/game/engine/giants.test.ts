// The Reinforcements: each side's giants (on Undaunted's Stuart and Shermans)
// and their commander, an option when a battle starts.
import { CARDS, armorOf, giantRule, cardDef, GIANT_IDS, SCENARIOS, Side, UnitId, distance, getScenario, neighbors } from "./data";
import { Action, GameState, applyAction, attackOdds, blastTargets, captureBlocked, cardOptions, isPinned, newGame, reachable, reinforceable, strength, unitOf, upgradeState, viewFor } from "./engine";
import { aiAction } from "./ai";
import { LEVELS, computerAction } from "../ai/index";
import { createMatch, historyOf, invitePreview } from "../../../server/src/match";

/** A battle in the play phase with side 0 to move, holding one card of the given type and nothing else. */
function withCard(type: keyof typeof CARDS, map = "crossroads", side: Side = 0): GameState {
  const s = newGame(map, 7, { reinforcements: true });
  s.phase = "play";
  s.active = side;
  s.players[side].hand = [{ id: 9001, type }, { id: 9002, type: "static" }];
  s.players[(1 - side) as Side].hand = [{ id: 9003, type: "static" }];
  return s;
}
const put = (s: GameState, side: Side, id: UnitId, hex: number) => (unitOf(s, side, id).hex = hex);
const options = (s: GameState, side: Side = 0) => cardOptions(s, side, s.players[side].hand[0]);
const option = (s: GameState, act: string) => options(s).find((o) => o.act === act)!;

describe("the Reinforcements", () => {
  it("take their numbers from the cards they are based on: American for the Ents, German for the trolls", () => {
    // Initiative, armour, and what each action does.
    const giant = (side: Side, id: UnitId) => {
      const { initiative, actions } = cardDef(id, side);
      return [initiative, armorOf(id, side), Object.fromEntries(actions.map((a) => [a.id, a.dice ?? a.n]))];
    };
    // Stuart and Shermans.
    expect(giant(0, "giantLight")).toEqual([4, 3, { move: 2, shoot: 1, suppress: 3, fell: 1 }]);
    for (const id of ["giantHeavy1", "giantHeavy2"] as UnitId[]) expect(giant(0, id)).toEqual([2, 5, { move: 1, shoot: 1, suppress: 3, fell: 2 }]);
    // Panther and Panzer IVs.
    expect(giant(1, "giantLight")).toEqual([1, 6, { move: 1, shoot: 1, suppress: 3, fell: 3 }]);
    for (const id of ["giantHeavy1", "giantHeavy2"] as UnitId[]) expect(giant(1, id)).toEqual([2, 4, { move: 1, shoot: 1, suppress: 3, fell: 2 }]);
    expect(CARDS.giantCommander.initiative).toBe(5);
  });

  it("move, fell, defend and bid by their own side's numbers", () => {
    const s = newGame("crossroads", 5, { reinforcements: true });
    put(s, 0, "giantLight", 10);
    put(s, 1, "giantLight", 11);
    const [ent, olog] = [unitOf(s, 0, "giantLight"), unitOf(s, 1, "giantLight")];
    expect(attackOdds(s, ent, olog, "fell")).toMatchObject({ dice: 1, armor: 6 });
    expect(attackOdds(s, olog, ent, "fell")).toMatchObject({ dice: 3, armor: 3 });
    // A bid of the light giants: the Ent's 4 beats the Olog's 1, though the Shadow holds the token.
    s.initiative = 1;
    s.phase = "bid";
    s.players[0].hand = [{ id: 9001, type: "giantLight" }];
    s.players[1].hand = [{ id: 9002, type: "giantLight" }];
    const a = applyAction(applyAction(s, { t: "bid", side: 0, cardId: 9001 }), { t: "bid", side: 1, cardId: 9002 });
    expect(a.initiative).toBe(0);
  });

  it("are left out unless chosen, and then add cards to the reserve and change nothing else", () => {
    for (const sc of SCENARIOS.filter((s) => !s.giants)) {
      const plain = newGame(sc.id, 3);
      expect("reinforcements" in plain).toBe(false);
      const g = newGame(sc.id, 3, { reinforcements: true });
      for (const side of [0, 1] as Side[]) {
        for (const id of GIANT_IDS) {
          expect(plain.players[side].reserve[id]).toBe(0);
          expect(g.players[side].reserve[id]).toBe(3);
          expect(unitOf(g, side, id).hex).toBe(-1);
        }
        expect(strength(plain, side, "giantCommander")).toBe(0);
        // The commander waits in the reserve too: the deck and the hand are the battlefield's own.
        expect(strength(g, side, "giantCommander")).toBe(0);
        expect([plain.players[side].reserve.giantCommander, g.players[side].reserve.giantCommander]).toEqual([0, 1]);
        expect(g.players[side].deck).toEqual(plain.players[side].deck);
        expect(g.players[side].hand).toEqual(plain.players[side].hand);
        const { giantCommander: _c, giantLight: _l, giantHeavy1: _1, giantHeavy2: _2, ...rest } = g.players[side].reserve;
        expect(plain.players[side].reserve).toMatchObject(rest);
      }
      expect(g.units.map((u) => u.hex)).toEqual(plain.units.map((u) => u.hex));
      expect(g.paths.map((p) => [...p].sort())).toEqual(plain.paths.map((p) => [...p].sort()));
    }
  });

  it("the commander brings in giants only", () => {
    const s = withCard("giantCommander");
    const pool = option(s, "reinforce").pool!;
    expect(reinforceable(s, 0, pool)).toEqual(GIANT_IDS);
    const next = applyAction(s, { t: "play", side: 0, cardId: 9001, act: "reinforce", picks: ["giantLight", "giantHeavy1"] });
    expect(unitOf(next, 0, "giantLight").hex).toBe(-1);
    expect(next.players[0].discard.map((c) => c.type)).toEqual(["giantLight", "giantHeavy1"]);
    expect(next.players[0].reserve.giantLight).toBe(2);
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 9001, act: "reinforce", picks: ["riflesA"] })).toThrow();
  });

  it("says what can hurt a giant when an attack has only giants before it", () => {
    const s = withCard("heavyA");
    put(s, 0, "heavyA", 10);
    for (const u of s.units) if (u.side === 1) u.hex = -1;
    put(s, 1, "giantHeavy1", 11);
    expect(option(s, "shoot")).toMatchObject({ enabled: false, reason: "Only an Ent's Break can hurt trolls." });
    expect(giantRule(0)).toBe("Only a troll's Splinter can hurt Ents.");
  });

  it("only Fell can hit a giant, and it hits nothing else", () => {
    const s = withCard("heavyA");
    put(s, 0, "heavyA", 10);
    put(s, 1, "giantHeavy1", 11);
    expect(option(s, "shoot").units).not.toContain("giantHeavy1");
    expect(option(s, "suppress").units).not.toContain("giantHeavy1");
    const g = withCard("giantHeavy1");
    put(g, 0, "giantHeavy1", 10);
    expect(option(g, "fell").enabled).toBe(false);
    put(g, 1, "giantLight", 11);
    expect(option(g, "fell").units).toEqual(["giantLight"]);
    expect(option(g, "shoot").units).not.toContain("giantLight");
    // Armour, cover and distance count as for any attack.
    const sc = getScenario("crossroads");
    const odds = attackOdds(g, unitOf(g, 0, "giantHeavy1"), unitOf(g, 1, "giantLight"), "fell");
    expect(odds.dice).toBe(2);
    expect(odds.need).toBe(6 + odds.cover + distance(sc, 10, 11));
    // With no card left to lose, a hit takes it off the board.
    let gone = false;
    for (let seed = 1; seed < 40 && !gone; seed++) {
      const next = applyAction({ ...g, seed }, { t: "play", side: 0, cardId: 9001, act: "fell", target: "giantLight" });
      gone = unitOf(next, 1, "giantLight").hex < 0;
    }
    expect(gone).toBe(true);
  });

  it("a Blast passes giants by", () => {
    const s = withCard("mortar");
    put(s, 0, "mortar", 10);
    put(s, 1, "giantLight", 24);
    s.aims = [24, -1];
    expect(blastTargets(s, 0)).toEqual([]);
    expect(option(s, "blast").enabled).toBe(false);
  });

  it("the light giant strides 2 hexes along the paths; no giant enters a walled town", () => {
    const s = withCard("giantLight", "walledtown");
    const sc = getScenario("walledtown");
    const town = sc.terrain.indexOf("town");
    s.paths[0] = sc.terrain.flatMap((t, h) => (t ? [h] : []));
    const from = neighbors(sc, town).find((h) => sc.terrain[h] !== "town")!;
    const reach = reachable(s, { ...unitOf(s, 0, "giantLight"), hex: from }, 2);
    expect(reach.some((h) => distance(sc, from, h) === 2)).toBe(true);
    expect(reach.some((h) => sc.terrain[h] === "town")).toBe(false);
    expect(reachable(s, { ...unitOf(s, 0, "riflesA"), hex: from }, 1)).toContain(town);
  });

  it("Advance moves any of the giants on a hex together, to a friendly unit, off the paths too", () => {
    const s = withCard("giantCommander");
    const sc = getScenario("crossroads");
    const from = unitOf(s, 0, "riflesA").hex;
    const to = neighbors(sc, from)[0];
    for (const u of s.units) if (u.side === 0) u.hex = -1;
    put(s, 0, "giantLight", from);
    put(s, 0, "giantHeavy2", from);
    expect(options(s).filter((o) => o.act === "advance").every((o) => !o.enabled)).toBe(true);
    put(s, 0, "riflesB", to);
    s.paths[0] = [from];
    const groups = options(s).filter((o) => o.act === "advance");
    expect(groups.map((o) => o.movers)).toEqual([["giantLight", "giantHeavy2"], ["giantLight"], ["giantHeavy2"]]);
    expect(groups[0].targets).toEqual([to]);
    const order: Action = { t: "play", side: 0, cardId: 9001, act: "advance", mover: "giantLight", movers: ["giantLight", "giantHeavy2"], hex: to };
    const both = applyAction(s, order);
    expect([unitOf(both, 0, "giantLight").hex, unitOf(both, 0, "giantHeavy2").hex]).toEqual([to, to]);
    const one = applyAction(s, { ...order, movers: ["giantLight"] } as Action);
    expect(unitOf(one, 0, "giantHeavy2").hex).toBe(from);
    expect(() => applyAction(s, { ...order, movers: ["giantLight", "giantHeavy1"] } as Action)).toThrow();
  });

  it("giants hold a hex against a capture but do not keep their side from being pinned", () => {
    const s = withCard("riflesA");
    const hex = Number(Object.keys(getScenario("crossroads").objectives)[0]);
    for (const u of s.units) u.hex = -1;
    put(s, 1, "giantLight", hex);
    expect(captureBlocked(s, 0, hex)).toBe(true);
    expect(isPinned(s, 1)).toBe(true);
  });

  it("online: the server keeps the choice, shows it in the invite and rebuilds the battle with it", () => {
    const o = { id: "x", scenarioId: "crossroads", clock: "async" as const, hostSide: 0 as Side, hostToken: "t", invite: "i", seed: 5, now: 0 };
    const m = createMatch({ ...o, reinforcements: true });
    expect(m.state.reinforcements).toBe(true);
    expect(invitePreview(m, "i").reinforcements).toBe(true);
    expect(viewFor(m.state, 1).reinforcements).toBe(true);
    m.actions.push(...([0, 1] as Side[]).map((side): Action => ({ t: "bid", side, cardId: m.state.players[side].hand[0].id })));
    expect(historyOf(m, 0)![0].reinforcements).toBe(true);
    expect(createMatch(o).state.reinforcements).toBeUndefined();
    expect(upgradeState(m.state)).toBe(m.state);
  });

  it("the simple computer plays to the end with them, on every battlefield", () => {
    const seen = new Set<string>();
    for (const sc of SCENARIOS) {
      let s = newGame(sc.id, 21, { reinforcements: true });
      for (let n = 0; s.phase !== "over" && n < 1500; n++) {
        const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
        const a = aiAction(s, side)!;
        if (a.t === "play" && (a.act === "fell" || a.act === "advance")) seen.add(a.act);
        s = applyAction(s, a);
      }
      expect(s.phase).toBe("over");
    }
    expect(seen).toContain("fell");
  });

  it("the computer gives legal orders with them at every level", () => {
    for (const level of Object.keys(LEVELS) as (keyof typeof LEVELS)[]) {
      let s = newGame("crossroads", 4, { reinforcements: true });
      for (let n = 0; s.phase !== "over" && n < 40; n++) {
        const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
        s = applyAction(s, computerAction(s, side, LEVELS[level], n + 1)!);
      }
      expect(s.round).toBeGreaterThan(2);
    }
  }, 120_000);
});

describe("the two heavy giants of a side", () => {
  it("have one name and a letter each", () => {
    const names = ([0, 1] as Side[]).map((side) => (["giantHeavy1", "giantHeavy2"] as UnitId[]).map((id) => cardDef(id, side).name));
    expect(names).toEqual([["Oak Ent X", "Oak Ent Y"], ["Stone Troll X", "Stone Troll Y"]]);
  });

  it("get that name in the log and the messages of a battle that began when they had two", () => {
    const old = newGame("wold", 5);
    old.log.push({ round: 1, side: 1, text: "Shadow Cave Troll: Splinter at Alliance Ash Ent [9] needing 7+ (armour 5, cover 0, distance 2), hits." });
    old.log.push({ round: 1, side: 1, text: "Shadow Stone Troll moves. Alliance Oak Ent looks on." });
    old.events.push({ kind: "other", side: 0, text: "Oak Ent, Ash Ent", n: 99 });
    const now = upgradeState(old);
    expect(now.log.slice(-2).map((l) => l.text)).toEqual([
      "Shadow Stone Troll X: Splinter at Alliance Oak Ent Y [9] needing 7+ (armour 5, cover 0, distance 2), hits.",
      "Shadow Stone Troll Y moves. Alliance Oak Ent X looks on.",
    ]);
    expect(now.events[now.events.length - 1]).toMatchObject({ text: "Oak Ent X, Oak Ent Y" });
    expect(upgradeState(now)).toBe(now);
  });
});
