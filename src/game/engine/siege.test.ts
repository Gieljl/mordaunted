import { AIM_RANGE, armorOf, CARDS, DIE, START_RESERVE, Side, UNIT_IDS, cardDef, coverOf, distance, getScenario } from "./data";
import { aiAction } from "./ai";
import { GameEvent, GameState, aimHexes, aimOf, applyAction, attackOdds, blastTargets, cardOptions, newGame, reinforceable, unitOf, viewFor } from "./engine";

// The engine's dice: mulberry32 on state.seed (see engine.ts). A seed for a set row of rolls.
function rollsOf(seed: number, n: number): number[] {
  let a = seed | 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out.push(Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * DIE));
  }
  return out;
}
const seedFor = (want: number[]) => {
  for (let seed = 1; seed < 5_000_000; seed++) if (rollsOf(seed, want.length).every((r, i) => r === want[i])) return seed;
  throw new Error("no seed");
};

/** A battle in its play phase with the Alliance to give orders, holding the given cards. */
function ready(types: string[], side: Side = 0): GameState {
  const s = newGame("crossroads", 7);
  s.phase = "play";
  s.active = side;
  s.players[side].hand = types.map((type, i) => ({ id: 9100 + i, type: type as never }));
  return s;
}
const sc = getScenario("crossroads");
const hexAt = (c: number, r: number) => r * sc.cols + c;

describe("siege engine", () => {
  it("is a unit for both sides, in the reserve, named by each faction", () => {
    expect(UNIT_IDS).toContain("mortar");
    expect(CARDS.mortar.actions.map((a) => a.id)).toEqual(["move", "aim", "blast"]);
    expect(START_RESERVE.mortar).toBe(3);
    expect(cardDef("mortar", 0).name).toBe("Trebuchet");
    expect(cardDef("mortar", 1).name).toBe("Catapult");
    expect(cardDef("mortar", 0).actions.map((a) => a.name)).toEqual(["Reposition", "Take Aim", "Hurl Stones"]);
    expect(cardDef("mortar", 1).actions.map((a) => a.name)).toEqual(["Reposition", "Take Aim", "Hurl Fire"]);
    const s = newGame("crossroads", 1);
    for (const side of [0, 1] as Side[]) {
      expect(unitOf(s, side, "mortar").hex).toBe(-1);
      expect(s.players[side].reserve.mortar).toBe(3);
      expect(aimOf(s, side)).toBe(-1);
    }
  });

  it("aims only at hexes 3 or more away, and moves its marker to another hex", () => {
    let s = ready(["mortar", "mortar"]);
    const engine = unitOf(s, 0, "mortar");
    engine.hex = hexAt(3, 4);
    const aim = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "aim")!;
    expect(aim.enabled).toBe(true);
    const onMap = sc.terrain.flatMap((t, h) => (t ? [h] : []));
    expect([...aim.targets!].sort((a, b) => a - b)).toEqual(onMap.filter((h) => distance(sc, engine.hex, h) >= AIM_RANGE));
    expect(aim.targets).not.toContain(hexAt(3, 2));
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 9100, act: "aim", hex: hexAt(3, 2) })).toThrow();
    const far = hexAt(3, 0);
    expect(distance(sc, engine.hex, far)).toBeGreaterThanOrEqual(3);
    s = applyAction(s, { t: "play", side: 0, cardId: 9100, act: "aim", hex: far });
    expect(aimOf(s, 0)).toBe(far);
    expect(aimOf(s, 1)).toBe(-1);
    // The marker moves on to another hex, never to where it lies.
    const again = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "aim")!;
    expect(again.targets).not.toContain(far);
    expect(again.targets).toEqual(aimHexes(s, engine.hex).filter((h) => h !== far));
  });

  it("cannot Blast without its marker on the map, nor at an empty hex", () => {
    const s = ready(["mortar"]);
    unitOf(s, 0, "mortar").hex = hexAt(3, 4);
    const blast = () => cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "blast")!;
    expect(blast().enabled).toBe(false);
    expect(blast().reason).toContain("target marker is not on the map");
    s.aims = [hexAt(3, 0), -1];
    expect(blast().enabled).toBe(false);
    expect(blast().reason).toContain("No unit");
    unitOf(s, 1, "riflesA").hex = hexAt(3, 0);
    expect(blast().enabled).toBe(true);
    expect(blast().targets).toEqual([hexAt(3, 0)]);
  });

  it("Blasts every unit on the hex, the enemy's first, then its own, with no distance in the defence", () => {
    let s = ready(["mortar"]);
    const engine = unitOf(s, 0, "mortar");
    engine.hex = hexAt(3, 4);
    const target = hexAt(3, 0);
    s.aims = [target, -1];
    // One of the Alliance's own scouts stands among two enemy units.
    unitOf(s, 0, "pathA").hex = target;
    unitOf(s, 1, "heavyA").hex = target;
    unitOf(s, 1, "riflesB").hex = target;
    expect(blastTargets(s, 0).map((u) => [u.side, u.id])).toEqual([
      [1, "riflesB"],
      [1, "heavyA"],
      [0, "pathA"],
    ]);
    // The first enemy is hit (a 0 always hits), the second missed (a 1 never hits), the own scouts hit.
    s.seed = seedFor([0, 1, 0]);
    s = applyAction(s, { t: "play", side: 0, cardId: 9100, act: "blast", hex: target });
    const attacks = s.events.filter((e): e is Extract<GameEvent, { kind: "attack" }> & { n: number } => e.kind === "attack");
    expect(attacks.map((e) => [e.targetSide, e.target, e.rolls, e.result === "miss" ? "miss" : "hit"])).toEqual([
      [1, "riflesB", [0], "hit"],
      [1, "heavyA", [1], "miss"],
      [0, "pathA", [0], "hit"],
    ]);
    for (const e of attacks) {
      expect(e.blast).toBe(true);
      expect(e.from).toBe(engine.hex);
      expect(e.to).toBe(target);
      // Armour and cover only: the distance adds nothing.
      expect(e.need).toBe(armorOf(e.target, 1) + coverOf(sc, target, engine.hex));
    }
    // The log says who each roll was for, own units named as such.
    const lines = s.log.slice(-4).map((l) => l.text);
    expect(lines[0]).toContain("Hurl Stones on the");
    expect(lines[1]).toContain("at Shadow Orc Warband B [0]");
    expect(lines[2]).toContain("at Shadow Great Orcs A [1]");
    expect(lines[3]).toContain("at its own Alliance Rangers A [0]");
    // The marker stays for another Blast.
    expect(aimOf(s, 0)).toBe(target);
  });

  it("the odds of a Blast leave the distance out", () => {
    const s = ready([]);
    const engine = unitOf(s, 0, "mortar");
    engine.hex = hexAt(3, 4);
    const foe = unitOf(s, 1, "riflesA");
    foe.hex = hexAt(3, 0);
    const blast = attackOdds(s, engine, foe, "blast");
    expect(blast.ranged).toBe(false);
    expect(blast.dist).toBe(0);
    expect(blast.need).toBe(armorOf("riflesA", foe.side) + coverOf(sc, foe.hex, engine.hex));
    expect(blast.dice).toBe(1);
  });

  it("loses its aim when it moves, is led, or leaves the board", () => {
    let s = ready(["mortar", "captain"]);
    const engine = unitOf(s, 0, "mortar");
    engine.hex = hexAt(3, 4);
    s.aims = [hexAt(3, 0), -1];
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    s = applyAction(s, { t: "play", side: 0, cardId: 9100, act: "move", hex: move.targets![0] });
    expect(aimOf(s, 0)).toBe(-1);
    expect(s.log[s.log.length - 1].text).toContain("target marker leaves the map");

    s.aims = [hexAt(3, 0), -1];
    const guide = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "guide" && o.mover === "mortar")!;
    s = applyAction(s, { t: "play", side: 0, cardId: 9101, act: "guide", mover: "mortar", hex: guide.targets![0] });
    expect(aimOf(s, 0)).toBe(-1);

    // Hit with no card left: off the board, and the marker with it.
    s = ready(["heavyA"], 1);
    unitOf(s, 1, "heavyA").hex = hexAt(3, 1);
    unitOf(s, 0, "mortar").hex = hexAt(3, 3);
    s.aims = [hexAt(3, 0), -1];
    for (const p of [s.players[0]]) for (const pile of [p.hand, p.deck, p.discard]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "mortar"));
    s.seed = seedFor([0]);
    s = applyAction(s, { t: "play", side: 1, cardId: 9100, act: "shoot", target: "mortar" });
    expect(unitOf(s, 0, "mortar").hex).toBe(-1);
    expect(aimOf(s, 0)).toBe(-1);
  });

  it("keeps the markers in each side's view", () => {
    const s = ready([]);
    s.aims = [hexAt(3, 0), hexAt(3, 4)];
    expect(viewFor(s, 0).aims).toEqual([hexAt(3, 0), hexAt(3, 4)]);
    expect(viewFor(s, 1).aims).toEqual([hexAt(3, 0), hexAt(3, 4)]);
  });

  it("a battle saved before there were siege engines plays on", () => {
    let s = newGame("crossroads", 11);
    // As it was stored: no siege engines, no markers, no reserve count for them.
    s.units = s.units.filter((u) => u.id !== "mortar");
    delete s.aims;
    for (const p of s.players) {
      delete (p.reserve as Partial<typeof p.reserve>).mortar;
      delete (p.lost as Partial<typeof p.lost>).mortar;
    }
    s = JSON.parse(JSON.stringify(s));
    for (const side of [0, 1] as Side[]) expect(reinforceable(s, side)).not.toContain("mortar");
    let steps = 0;
    while (s.phase !== "over" && steps++ < 400) {
      const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
      s = applyAction(s, aiAction(s, side)!);
    }
    expect(s.units.some((u) => u.id === "mortar")).toBe(false);
  });

  it("the computer uses it: battles see siege engines aim and blast", () => {
    let aims = 0;
    let blasts = 0;
    for (let seed = 1; seed <= 6; seed++) {
      let s = newGame("crossroads", seed * 31);
      // The simple computer seldom reinforces with its Ruler: deal each side two siege engine cards from the start.
      for (const p of s.players) p.deck.push({ id: s.nextCardId++, type: "mortar" }, { id: s.nextCardId++, type: "mortar" });
      let steps = 0;
      while (s.phase !== "over" && steps++ < 3000) {
        const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
        const action = aiAction(s, side)!;
        if (action.t === "play" && action.act === "aim") aims++;
        if (action.t === "play" && action.act === "blast") blasts++;
        s = applyAction(s, action);
      }
      expect(s.phase).toBe("over");
    }
    expect(aims).toBeGreaterThan(0);
    expect(blasts).toBeGreaterThan(0);
  }, 30_000);
});
