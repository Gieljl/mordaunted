// Battles in progress outlive updates: on players' devices and on the server.
// The fixture holds two battles saved by the version before the siege engines
// (Bree and Amon Sûl, a few orders into round 3), exactly as that version
// stored them. Every new unit, card type or GameState field must keep them
// working: extend upgradeState, and keep these tests passing.
// These are the checks particular to the siege engines and later fields;
// savedBattles.test.ts plays this fixture on (and every other one), by the
// computer at every level and on the server.
import battles from "../fixtures/battles-before-siege-engines.json";
import beforeGiants from "../fixtures/battles-before-reinforcements.json";
import { CARD_TYPES, GIANT_IDS, Side, UNIT_IDS, isGiant } from "./data";
import { Action, GameState, aimOf, applyAction, newGame, reinforceable, strength, unitOf, upgradeState } from "./engine";
import { aiAction } from "./ai";
import { Match, upgradeMatch } from "../../../server/src/match";

const old = (map: keyof typeof battles) => JSON.parse(JSON.stringify(battles[map].game)) as GameState;
const MAPS = Object.keys(battles) as (keyof typeof battles)[];

describe("battles saved by an older version", () => {
  it("the fixture is from before the siege engines", () => {
    for (const map of MAPS) {
      const g = old(map);
      expect(g.phase).toBe("play");
      expect(g.round).toBe(3);
      expect(g.units.some((u) => u.id === "mortar")).toBe(false);
      expect(g.aims).toBeUndefined();
      expect("mortar" in g.players[0].reserve).toBe(false);
    }
  });

  it("are brought up to this version: every unit, every count, no marker", () => {
    for (const map of MAPS) {
      const before = old(map);
      const g = upgradeState(before);
      for (const side of [0, 1] as Side[]) {
        for (const id of UNIT_IDS) expect(unitOf(g, side, id)).toBeDefined();
        for (const t of CARD_TYPES) {
          expect(typeof g.players[side].reserve[t]).toBe("number");
          expect(typeof g.players[side].lost[t]).toBe("number");
        }
        // The siege engine joins off the board with nothing: the battle goes on without it.
        expect(unitOf(g, side, "mortar").hex).toBe(-1);
        expect(strength(g, side, "mortar")).toBe(0);
        expect(g.players[side].reserve.mortar).toBe(0);
        expect(reinforceable(g, side)).not.toContain("mortar");
        expect(aimOf(g, side)).toBe(-1);
      }
      // Everything that was there stays as it was.
      expect(g.units.filter((u) => u.id !== "mortar" && !isGiant(u.id))).toEqual(before.units);
      expect(g.players.map((p) => p.hand)).toEqual(before.players.map((p) => p.hand));
      expect(g.flags).toEqual(before.flags);
    }
  });

  it("plays a battle from before the choice of control rule by the default, Normandy", () => {
    for (const map of MAPS) {
      expect(old(map).control).toBeUndefined();
      expect(upgradeState(old(map)).control).toBe("normandy");
    }
    // A battle that has a rule keeps it.
    const na = newGame("walledtown", 5, { control: "northafrica" });
    expect(upgradeState(na)).toBe(na);
    const st = newGame("walledtown", 5, { control: "stalingrad" });
    expect(upgradeState(st)).toBe(st);
  });

  it("an older battle has no routed units and none waiting to be driven back, and needs none", () => {
    for (const map of MAPS) {
      const up = upgradeState(old(map));
      expect(up.retreat).toBeUndefined();
      expect(up.units.some((u) => u.routed)).toBe(false);
    }
  });

  it("leaves a battle of this version as it is", () => {
    const g = newGame("amonsul", 3);
    expect(upgradeState(g)).toBe(g);
    const up = upgradeState(old("walledtown"));
    expect(upgradeState(up)).toBe(up);
  });

  it("an online match read back on the server is brought up to this version", () => {
    const m = { state: old("amonsul"), actions: [] as Match["actions"] } as Match;
    upgradeMatch(m);
    for (const side of [0, 1] as Side[]) expect(unitOf(m.state, side, "mortar").hex).toBe(-1);
    expect(m.state.aims).toEqual([-1, -1]);
  });
});

// Osgiliath and Bree in round 4, saved by the version before the Reinforcements (the giants).
describe("battles saved before the Reinforcements", () => {
  const maps = Object.keys(beforeGiants) as (keyof typeof beforeGiants)[];
  const load = (map: keyof typeof beforeGiants) => JSON.parse(JSON.stringify(beforeGiants[map].game)) as GameState;

  it("play on to the end without giants", () => {
    for (const map of maps) {
      expect(load(map).units.some((u) => isGiant(u.id))).toBe(false);
      const g = upgradeState(load(map));
      expect(g.reinforcements).toBeUndefined();
      for (const side of [0, 1] as Side[])
        for (const id of [...GIANT_IDS, "giantCommander"] as const) {
          expect(strength(g, side, id)).toBe(0);
          expect(reinforceable(g, side)).not.toContain(id);
        }
      let end = g;
      for (let i = 0; end.phase !== "over" && i < 800; i++) end = applyAction(end, aiAction(end, end.phase === "bid" ? (end.bidReady[0] ? 1 : 0) : end.active)!);
      expect(end.phase).toBe("over");
      expect(end.units.filter((u) => isGiant(u.id)).every((u) => u.hex === -1)).toBe(true);
    }
  });

  it("replay from their start to the same position", () => {
    for (const map of maps) {
      let s = upgradeState(JSON.parse(JSON.stringify(beforeGiants[map].start)) as GameState);
      for (const a of beforeGiants[map].actions) s = applyAction(s, a as Action);
      expect(s.players).toEqual(upgradeState(load(map)).players);
      expect(s.flags).toEqual(load(map).flags);
    }
  });
});
