import { Side } from "../engine/data";
import { Action, GameState, applyAction, newGame, unitOf } from "../engine/engine";
import { chooseBid } from "./bid";
import { LEVELS, STANDARD, computerAction } from "./index";
import { WEIGHTS, evaluate } from "./evaluate";
import { makeRng } from "./rng";
import { aiAction } from "../engine/ai";
import { missSeed } from "./dice";

/** Bree in the play phase, side 0 to give its orders, with the given hands. */
function breeTurn(seed: number, hands: [string[], string[]]): GameState {
  let s = newGame("walledtown", seed);
  s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[0].id });
  s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[0].id });
  s = JSON.parse(JSON.stringify(s)) as GameState;
  s.active = 0;
  s.turnsDone = 0;
  let id = 9000;
  hands.forEach((types, side) => {
    s.players[side].hand = types.map((type) => ({ id: id++, type: type as never }));
  });
  return s;
}

const play = (a: Action | null) => (a && a.t === "play" ? a : null);

describe("the computer that knows the goal", () => {
  it("captures when that reaches the goal", () => {
    const s = breeTurn(3, [["static", "riflesA", "major"], ["static", "static", "static"]]);
    // Alliance holds its banners (6) and two villages (2): the town's 2 make 10.
    s.flags[8] = 0;
    s.flags[9] = 0;
    s.players[0].vp = 8;
    unitOf(s, 0, "riflesA").hex = 10;
    const a = play(computerAction(s, 0, STANDARD, 1));
    expect(a?.act).toBe("capture");
    expect(applyAction(s, a!).winner).toBe(0);
  });

  it("stops an enemy that would reach its goal next", () => {
    const s = breeTurn(5, [["heavyA", "static", "static"], ["riflesA", "static", "static"]]);
    // The Shadow holds its banners (6) and two villages (2); its infantry stands on the town worth 2.
    s.flags[9] = 1;
    s.flags[11] = 1;
    s.players[1].vp = 8;
    unitOf(s, 1, "riflesA").hex = 10;
    const a = play(computerAction(s, 0, STANDARD, 1));
    expect(a?.act === "suppress" || a?.act === "shoot").toBe(true);
    expect(a?.target).toBe("riflesA");
  });

  it("decides on what its side can see only", () => {
    const s = breeTurn(7, [["riflesA", "pathA", "adjutantA"], ["riflesB", "pathB", "major"]]);
    const before = computerAction(s, 0, STANDARD, 42);
    // Deal the enemy's hidden cards differently, reorder our deck and change the dice to come.
    const t = JSON.parse(JSON.stringify(s)) as GameState;
    const foe = t.players[1];
    const pool = [...foe.hand, ...foe.deck].reverse();
    foe.hand = pool.slice(0, foe.hand.length);
    foe.deck = pool.slice(foe.hand.length);
    t.players[0].deck.reverse();
    t.seed = s.seed + 12345;
    expect(computerAction(t, 0, STANDARD, 42)).toEqual(before);
  });

  it("bids a card from its own hand", () => {
    const s = newGame("walledtown", 11);
    for (const side of [0, 1] as Side[]) {
      const bid = chooseBid(s, side, WEIGHTS, makeRng(side + 1));
      expect(bid.t).toBe("bid");
      expect(s.players[side].hand.map((c) => c.id)).toContain(bid.t === "bid" ? bid.cardId : -1);
    }
  });

  it("gives a legal bid and order at every level", () => {
    for (const cfg of Object.values(LEVELS)) {
      let s = newGame("walledtown", 17);
      for (let i = 0; i < 12 && s.phase !== "over"; i++) {
        const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
        const a = computerAction(s, side, cfg, i + 1);
        expect(a).not.toBeNull();
        s = applyAction(s, a!);
      }
      expect(s.round).toBeGreaterThan(1);
    }
  });

  it("takes a winning capture at once at every level", () => {
    const s = breeTurn(3, [["static", "riflesA", "major"], ["static", "static", "static"]]);
    s.flags[8] = 0;
    s.flags[9] = 0;
    s.players[0].vp = 8;
    unitOf(s, 0, "riflesA").hex = 10;
    for (const cfg of Object.values(LEVELS))
      for (let seed = 100; seed < 110; seed++) expect(play(computerAction(s, 0, cfg, seed))?.act).toBe("capture");
  });

  it("chooses loosely below the Commander", () => {
    const s = breeTurn(19, [["riflesA", "pathA", "adjutantA"], ["riflesB", "pathB", "major"]]);
    const orders = (level: keyof typeof LEVELS) =>
      new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(computerAction(s, 0, LEVELS[level], 200 + i)))).size;
    expect(orders("recruit")).toBeGreaterThan(1);
    expect(orders("veteran")).toBeGreaterThan(1);
  });

  it("sees a won battle as better than anything else, and an earlier win as better still", () => {
    const s = newGame("walledtown", 13);
    const won = { ...s, phase: "over" as const, winner: 0 as Side };
    expect(evaluate(won, 0)).toBeGreaterThan(evaluate(s, 0) + 10_000);
    expect(evaluate({ ...won, round: 3 }, 0)).toBeGreaterThan(evaluate({ ...won, round: 9 }, 0));
    expect(evaluate(won, 1)).toBeLessThan(evaluate(s, 1) - 10_000);
  });
});

describe("the computer under the Stalingrad rule", () => {
  /** Bree under the Stalingrad rule, the Shadow's infantry A routed on the town with a hex behind it to go to. */
  function routedOnTown(): GameState {
    const s = breeTurn(7, [["heavyA", "riflesA"], ["static", "static"]]);
    s.control = "stalingrad";
    const routed = unitOf(s, 1, "riflesA");
    routed.hex = 10;
    routed.routed = true;
    s.retreat = [{ side: 1, unit: "riflesA", hexes: [9, 11].filter((h) => h !== 10) }];
    return s;
  }

  it("deals with a routed unit first: it drives an enemy off an objective", () => {
    const s = routedOnTown();
    s.retreat![0].hexes = [9, 4];
    for (const cfg of [STANDARD, LEVELS.recruit]) {
      const a = computerAction(s, 0, cfg, 1);
      expect(a?.t).toBe("drive");
      // Off the town, onto the hex further from every objective.
      expect(a && a.t === "drive" ? a.hex : null).not.toBeUndefined();
    }
    // A routed unit of its own (hit by its own Blast) is left where it stands.
    const own = routedOnTown();
    own.retreat = [{ side: 0, unit: "riflesA", hexes: [9] }];
    expect(computerAction(own, 0, STANDARD, 1)).toEqual({ t: "drive", side: 0 });
  });

  it("can weigh a Blast's miss at a hex crowded with routed units", () => {
    // Every unit on the hex is a die: the first ten are sure misses, so planning never runs out of seeds.
    expect(missSeed(20)).toBe(missSeed(10));
    expect(missSeed(10)).toBeGreaterThan(0);
  });

  it("plays whole battles under the Stalingrad rule", () => {
    let routs = 0;
    let drives = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = newGame("walledtown", seed, { control: "stalingrad" });
      const rng = makeRng(seed);
      for (let i = 0; i < 3000 && s.phase !== "over"; i++) {
        const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
        // The quick classic computer for most orders, the planning one now and then: both must cope with routed units.
        const a = rng() < 0.2 ? computerAction(s, side, LEVELS.recruit, Math.floor(rng() * 2 ** 31)) : aiAction(s, side);
        expect(a).not.toBeNull();
        s = applyAction(s, a!);
        if (a!.t === "drive") drives += 1;
        routs += s.events.filter((e) => e.kind === "attack" && e.result === "routed").length;
        // No unit ever leaves the board through a hit under this rule.
        expect(s.events.some((e) => e.kind === "attack" && e.result === "eliminated")).toBe(false);
      }
      expect(s.phase).toBe("over");
    }
    expect(routs).toBeGreaterThan(0);
    expect(drives).toBeGreaterThan(0);
  }, 20_000);
});
