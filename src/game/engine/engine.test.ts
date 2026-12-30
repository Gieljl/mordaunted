import { ARMOR_BY_KIND, CARDS, CARD_TYPES, CONTROL_ORDER, ControlRule, DEFAULT_CONTROL, SCENARIOS, Side, TERRAIN, cardDef, coverOf, distance, getScenario, mirrored, mirrorHex, neighbors, startVp } from "./data";
import { HIT_SEED } from "../ai/dice";
import { aiAction } from "./ai";
import { GameState, applyAction, attackOdds, captureBlocked, cardOptions, isHit, isPinned, mustAct, newGame, newPaths, reachable, reinforceable, retreatHexes, routeOf, spawnHex, strength, unitOf, viewFor, waypoints, withControlRule } from "./engine";

const play = (state: GameState, maxSteps = 5000) => {
  let steps = 0;
  while (state.phase !== "over" && steps++ < maxSteps) {
    const side: Side =
      state.phase === "bid" ? (state.bidReady[0] ? 1 : 0) : state.active;
    const action = aiAction(state, side);
    if (!action) throw new Error("AI has no action in phase " + state.phase);
    state = applyAction(state, action);
  }
  return state;
};

describe("mordaunted hex grid", () => {
  const sc = getScenario("crossroads");
  it("has symmetric neighbours and distances", () => {
    for (let h = 0; h < sc.cols * sc.rows; h++) {
      if (!sc.terrain[h]) continue;
      for (const n of neighbors(sc, h)) {
        expect(neighbors(sc, n)).toContain(h);
        expect(distance(sc, h, n)).toBe(1);
      }
    }
  });
  it("maps mirror exactly for both sides", () => {
    // Turned half round, a map falls on its own hexes only with an odd number of rows.
    for (const s of SCENARIOS) if (mirrored(s)) expect(s.rows % 2).toBe(1);
    for (const s of SCENARIOS) {
      for (let h = 0; h < s.cols * s.rows; h++) {
        // A battlefield where each side has a setup of its own (Brandywine Bridge, Osgiliath) need not look the same upside down.
        if (mirrored(s)) {
          expect(s.terrain[mirrorHex(s, h)]).toBe(s.terrain[h]);
          expect(s.objectives[mirrorHex(s, h)]).toBe(s.objectives[h]);
        }
        // Neighbours mirror only where the map does: elsewhere a missing hex on one side changes them.
        if (!mirrored(s) || !s.terrain[h]) continue;
        expect(neighbors(s, mirrorHex(s, h)).sort()).toEqual(neighbors(s, h).map((n) => mirrorHex(s, n)).sort());
      }
    }
  });
});

const TERRAIN_OK = (sc: ReturnType<typeof getScenario>, h: number) => TERRAIN[sc.terrain[h]!].passable;

describe("mordaunted engine", () => {
  it("deals four cards and waits for both bids", () => {
    let s = newGame("crossroads", 1);
    expect(s.phase).toBe("bid");
    expect(s.players[0].hand).toHaveLength(4);
    s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[0].id });
    expect(s.phase).toBe("bid");
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[0].id });
    expect(s.phase).toBe("play");
    expect(s.players[s.active].hand).toHaveLength(3);
  });

  it("the initiative token wins ties and passes to a higher bid", () => {
    const bidOf = (s: GameState, side: Side, type: string) => {
      const p = s.players[side];
      p.hand[0] = { id: 9000 + side, type: type as never };
      return applyAction(s, { t: "bid", side, cardId: 9000 + side });
    };
    let s = newGame("crossroads", 5);
    const holder = s.initiative;
    const other = (1 - holder) as Side;
    s = bidOf(bidOf(s, holder, "riflesA"), other, "riflesB");
    expect(s.initiative).toBe(holder);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: true, changed: false });
    s = newGame("crossroads", 5);
    s = bidOf(bidOf(s, holder, "heavyA"), other, "captain");
    expect(s.initiative).toBe(other);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: false, changed: true });
  });

  it("a hit removes the card from hand first, then discard, then deck", () => {
    const s = newGame("crossroads", 6);
    const p = s.players[1];
    const all = () => [...p.hand, ...p.discard, ...p.deck];
    // keep exactly one Rifles A card in each pile
    p.hand = p.hand.filter((c) => c.type !== "riflesA");
    p.discard = p.discard.filter((c) => c.type !== "riflesA");
    p.deck = p.deck.filter((c) => c.type !== "riflesA");
    p.hand.push({ id: 801, type: "riflesA" });
    p.discard.push({ id: 802, type: "riflesA" });
    p.deck.push({ id: 803, type: "riflesA" });
    s.phase = "play";
    s.active = 0;
    // put an enemy gunner next to the target and keep firing until three hits
    const target = unitOf(s, 1, "riflesA");
    const gunner = unitOf(s, 0, "heavyA");
    gunner.hex = neighbors(getScenario("crossroads"), target.hex).find((h) => !s.units.some((u) => u.hex === h))!;
    let state = s;
    const removed: number[] = [];
    for (let i = 0; i < 400 && unitOf(state, 1, "riflesA").hex >= 0; i++) {
      state.players[0].hand = [{ id: 5000 + i, type: "heavyA" }, { id: 6000 + i, type: "static" }];
      const before = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      state = applyAction(state, { t: "play", side: 0, cardId: 5000 + i, act: "shoot", target: "riflesA" });
      const after = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      for (const id of [801, 802, 803]) if (before.has(id) && !after.has(id)) removed.push(id);
      if (removed.length < 3) expect(unitOf(state, 1, "riflesA").hex).toBeGreaterThanOrEqual(0);
      if (state.phase === "over") break;
      state.phase = "play";
      state.active = 0;
    }
    expect(all().length).toBeGreaterThan(0);
    expect(removed).toEqual([801, 802, 803]);
    // the hit after the last card is gone takes the unit off the board
    expect(unitOf(state, 1, "riflesA").hex).toBe(-1);
  });

  it("bid cards go straight to the discard pile; cards played for an action reach it when the turn ends", () => {
    let s = newGame("crossroads", 8);
    const bids = [s.players[0].hand[0], s.players[1].hand[0]];
    s = applyAction(s, { t: "bid", side: 0, cardId: bids[0].id });
    s = applyAction(s, { t: "bid", side: 1, cardId: bids[1].id });
    for (const side of [0, 1] as const) {
      expect(s.players[side].played).toHaveLength(0);
      expect(s.players[side].discard.map((c) => c.id)).toContain(bids[side].id);
    }
    // The first side plays: its cards lie before it, and go to its discard pile together when the other side's turn begins.
    const first = s.active;
    const hand = s.players[first].hand.map((c) => c.id);
    for (const [i, id] of hand.entries()) {
      expect(s.players[first].played.map((c) => c.id)).toEqual(hand.slice(0, i));
      expect(s.players[first].discard.some((c) => hand.includes(c.id))).toBe(false);
      s = applyAction(s, { t: "play", side: first, cardId: id, act: "hold" });
    }
    expect([s.round, s.active]).toEqual([1, 1 - first]);
    expect(s.players[first].played).toEqual([]);
    expect(s.players[first].discard.map((c) => c.id)).toEqual(expect.arrayContaining(hand));
    while (s.round === 1 && s.phase === "play") s = applyAction(s, aiAction(s, s.active)!);
    expect(s.players[0].played).toHaveLength(0);
    expect(s.players[1].played).toHaveLength(0);
  });

  it("a draw in the middle of a turn shuffles the discard pile only: the cards played this turn stay where they are", () => {
    const s = newGame("walledtown", 8);
    s.phase = "play";
    s.active = 0;
    Object.assign(s.players[0], { deck: [], hand: [{ id: 901, type: "major" }, { id: 902, type: "riflesA" }], played: [{ id: 903, type: "riflesB" }], discard: [{ id: 904, type: "static" }, { id: 905, type: "pathA" }] });
    const t = applyAction(s, { t: "play", side: 0, cardId: 901, act: "rally" });
    const p = t.players[0];
    expect(p.played.map((c) => c.id)).toEqual([903, 901]);
    expect(p.hand.map((c) => c.id).sort()).toEqual([902, 904, 905]);
    expect([p.deck, p.discard]).toEqual([[], []]);
  });

  it("a battle begun before that keeps the played cards out of the discard pile until the round ends", () => {
    let s = newGame("crossroads", 8, { turnDiscard: false });
    expect(s.turnDiscard).toBeUndefined();
    for (const side of [0, 1] as const) s = applyAction(s, { t: "bid", side, cardId: s.players[side].hand[0].id });
    const first = s.active;
    const hand = s.players[first].hand.map((c) => c.id);
    for (const id of hand) s = applyAction(s, { t: "play", side: first, cardId: id, act: "hold" });
    expect([s.round, s.active]).toEqual([1, 1 - first]);
    expect(s.players[first].played.map((c) => c.id)).toEqual(hand);
    while (s.round === 1 && s.phase === "play") s = applyAction(s, aiAction(s, s.active)!);
    expect(s.players[first].played).toEqual([]);
  });

  it("a hit can take the card you just bid: it lies on the discard pile", () => {
    let s = newGame("crossroads", 8);
    const p = s.players[0];
    // Your only Spearmen A card is the one you bid.
    for (const pile of [p.deck, p.discard, p.hand]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
    p.hand.push({ id: 7400, type: "riflesA" });
    s = applyAction(s, { t: "bid", side: 0, cardId: 7400 });
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[0].id });
    expect(strength(s, 0, "riflesA")).toBe(1);
    // A sure hit: the defence needs a 0 or anything from 1 up.
    s.phase = "play";
    s.active = 1;
    const target = unitOf(s, 0, "riflesA");
    const archer = unitOf(s, 1, "heavyA");
    archer.hex = target.hex;
    s.players[1].hand = [{ id: 7401, type: "heavyA" }, ...s.players[1].hand];
    for (let seed = 0; seed < 50; seed++) {
      const t = applyAction({ ...s, seed }, { t: "play", side: 1, cardId: 7401, act: "shoot", target: "riflesA" });
      if (t.events.some((e) => e.kind === "attack" && e.result !== "miss")) {
        expect(strength(t, 0, "riflesA")).toBe(0);
        expect(t.players[0].discard.some((c) => c.id === 7400)).toBe(false);
        return;
      }
    }
    throw new Error("no hit in 50 tries");
  });

  it("Reinforce only puts cards on the discard pile: a unit off the board waits until its card is played", () => {
    const s = newGame("crossroads", 9);
    expect(unitOf(s, 0, "marksman").hex).toBe(-1);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7001, type: "captain" }, { id: 7002, type: "static" }];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7001, act: "reinforce", picks: ["marksman"] });
    expect(unitOf(next, 0, "marksman").hex).toBe(-1);
    expect(next.players[0].discard.map((c) => c.type)).toEqual(["marksman"]);
    expect(next.log.at(-1)?.text).toMatch(/added to the discard pile\.$/);
    // Nor can it be led or attacked before then.
    next.players[0].hand = [{ id: 7003, type: "captain" }];
    expect(cardOptions(next, 0, next.players[0].hand[0]).some((o) => o.act === "guide" && o.mover === "marksman")).toBe(false);
    // Its own card brings it to the camp, and it goes on from there.
    next.players[0].hand = [next.players[0].discard.pop()!, { id: 7004, type: "static" }];
    const move = cardOptions(next, 0, next.players[0].hand[0]).find((o) => o.act === "move")!;
    const played = applyAction(next, { t: "play", side: 0, cardId: next.players[0].hand[0].id, act: "move", hex: move.targets![0] });
    expect(played.events.find((e) => e.kind === "move")).toMatchObject({ unit: "marksman", from: spawnHex(played, 0), to: move.targets![0] });
  });

  it("in a battle begun before that was the rule Reinforce puts the unit in its camp at once", () => {
    const s = newGame("crossroads", 9, { joinOnPlay: false });
    expect(s.joinOnPlay).toBeUndefined();
    const sc = getScenario("crossroads");
    unitOf(s, 0, "pathA").hex = -1;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7001, type: "captain" }];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7001, act: "reinforce", picks: ["pathA"] });
    expect(unitOf(next, 0, "pathA").hex).toBe(sc.spawn);
    expect(unitOf(next, 0, "pathA").hex).toBe(spawnHex(next, 0));
    expect(spawnHex(next, 1)).toBe(mirrorHex(sc, sc.spawn));
  });

  it("a unit off the board comes back at the camp when one of its card's actions is played", () => {
    const s = newGame("crossroads", 9);
    const sc = getScenario("crossroads");
    unitOf(s, 0, "riflesA").hex = -1;
    unitOf(s, 0, "riflesA").takingCover = true;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7201, type: "riflesA" }, { id: 7202, type: "static" }];
    // No separate order: the card keeps its own actions, worked out from the camp.
    const options = cardOptions(s, 0, { id: 7201, type: "riflesA" });
    expect(options.map((o) => o.act)).toEqual([...cardDef("riflesA", 0).actions.map((a) => a.id), "hold", "fallback"]);
    const move = options.find((o) => o.act === "move" && o.enabled)!;
    expect(move.targets).toEqual(reachable(s, { ...unitOf(s, 0, "riflesA"), hex: sc.spawn, takingCover: false }, move.spec.n ?? 1));
    expect(unitOf(s, 0, "riflesA").hex).toBe(-1);
    const to = move.targets![0];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7201, act: "move", hex: to });
    expect(unitOf(next, 0, "riflesA").hex).toBe(to);
    expect(unitOf(next, 0, "riflesA").takingCover).toBe(false);
    expect(next.events[0]).toMatchObject({ kind: "other", text: "Alliance Spearmen A returns to the camp." });
    expect(next.players[0].played.some((c) => c.id === 7201)).toBe(true);
  });

  it("discarding the card of a unit off the board does not bring it back", () => {
    const s = newGame("crossroads", 9);
    unitOf(s, 0, "riflesA").hex = -1;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7301, type: "riflesA" }, { id: 7302, type: "static" }];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7301, act: "hold" });
    expect(unitOf(next, 0, "riflesA").hex).toBe(-1);
  });

  it("a unit comes back at its camp even while an enemy stands on it", () => {
    const s = newGame("crossroads", 9);
    unitOf(s, 0, "pathA").hex = -1;
    unitOf(s, 1, "riflesA").hex = spawnHex(s, 0);
    const options = cardOptions(s, 0, { id: 1, type: "pathA" });
    expect(options.find((o) => o.act === "move")!.enabled).toBe(true);
    expect(reinforceable(s, 0)).toContain("pathA");
  });

  it("a unit whose cards are all lost comes back only through Reinforce", () => {
    const s = newGame("crossroads", 9);
    unitOf(s, 0, "riflesA").hex = -1;
    const p = s.players[0];
    for (const pile of [p.deck, p.discard, p.played, p.hand]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
    // No card of it is left to play, so only a commander can bring one in from the reserve.
    expect(strength(s, 0, "riflesA")).toBe(0);
    p.reserve.riflesA = 1;
    expect(reinforceable(s, 0)).toContain("riflesA");
    p.reserve.riflesA = 0;
    expect(reinforceable(s, 0)).not.toContain("riflesA");
  });

  it("rejects actions out of turn and does not mutate the input", () => {
    const s = newGame("crossroads", 2);
    const snapshot = JSON.stringify(s);
    expect(() =>
      applyAction(s, { t: "play", side: 0, cardId: s.players[0].hand[0].id, act: "hold" }),
    ).toThrow();
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it("is deterministic for a given seed", () => {
    expect(JSON.stringify(play(newGame("crossroads", 7)))).toBe(JSON.stringify(play(newGame("crossroads", 7))));
  });

  it("hides the opponent's hand in a player view", () => {
    const s = newGame("crossroads", 3);
    const v = viewFor(s, 0);
    expect(v.players[0].hand).toEqual(s.players[0].hand);
    expect(v.players[1].hand).toHaveLength(s.players[1].hand.length);
    expect(v.players[1].hand.every((c) => c.id < 0)).toBe(true);
    expect(v.seed).toBe(0);
    // Card counts stay public, the bid included.
    const bid = s.players[1].hand[0];
    const after = applyAction(s, { t: "bid", side: 1, cardId: bid.id });
    const v2 = viewFor(after, 0);
    expect(v2.bids[1]).toBeNull();
    for (const type of CARD_TYPES) expect(strength(v2, 1, type)).toBe(strength(after, 1, type));
  });

  it("a unit taking cover can only regroup", () => {
    const s = newGame("crossroads", 4);
    unitOf(s, 0, "riflesA").takingCover = true;
    const acts = cardOptions(s, 0, { id: 999, type: "riflesA" }).map((o) => o.act);
    expect(acts).toEqual(["recover", "hold", "fallback"]);
  });

  it("Fall Back sends a card to the reserve; a unit with no cards left stays on the board", () => {
    const s = newGame("crossroads", 11);
    s.phase = "play";
    s.active = 0;
    const p = s.players[0];
    for (const pile of [p.deck, p.discard, p.played]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
    p.hand = [
      { id: 7101, type: "riflesA" },
      { id: 7102, type: "riflesA" },
    ];
    const before = p.reserve.riflesA;
    let t = applyAction(s, { t: "play", side: 0, cardId: 7101, act: "fallback" });
    expect(t.players[0].reserve.riflesA).toBe(before + 1);
    expect(t.players[0].played.some((c) => c.id === 7101)).toBe(false);
    expect(strength(t, 0, "riflesA")).toBe(1);
    expect(unitOf(t, 0, "riflesA").hex).toBeGreaterThanOrEqual(0);
    const hex = unitOf(t, 0, "riflesA").hex;
    t = applyAction(t, { t: "play", side: 0, cardId: 7102, act: "fallback" });
    expect(strength(t, 0, "riflesA")).toBe(0);
    // It stays where it stood, with no cards; the first hit takes it off the board.
    expect(unitOf(t, 0, "riflesA").hex).toBe(hex);
  });

  it("Lead and Drive move a unit only onto your paths or a hex under your banner, and mark no paths", () => {
    const s = newGame("crossroads", 12);
    s.phase = "play";
    s.active = 0;
    const sc = getScenario("crossroads");
    const scout = unitOf(s, 0, "pathA");
    const options = cardOptions(s, 0, { id: 7500, type: "captain" }).filter((o) => o.act === "guide");
    const lead = options.find((o) => o.mover === "pathA")!;
    for (const h of lead.targets ?? []) expect(s.paths[0].includes(h) || s.flags[h] === 0).toBe(true);
    // The scout's own move reaches further: off the paths too.
    const own = cardOptions(s, 0, { id: 7501, type: "pathA" }).find((o) => o.act === "move")!;
    expect(own.targets!.some((h) => !s.paths[0].includes(h))).toBe(true);
    // A hex under your banner off your paths is allowed: stand the scout at the edge of your paths.
    scout.hex = s.paths[0].find((h) => neighbors(sc, h).some((n) => TERRAIN_OK(sc, n) && !s.paths[0].includes(n)))!;
    const off = neighbors(sc, scout.hex).find((h) => TERRAIN_OK(sc, h) && !s.paths[0].includes(h));
    expect(cardOptions(s, 0, { id: 7500, type: "captain" }).find((o) => o.act === "guide" && o.mover === "pathA")!.targets ?? []).not.toContain(off);
    expect(off).toBeDefined();
    {
      s.flags[off!] = 0;
      const again = cardOptions(s, 0, { id: 7500, type: "captain" }).find((o) => o.act === "guide" && o.mover === "pathA")!;
      expect(again.targets).toContain(off!);
      s.players[0].hand = [{ id: 7500, type: "captain" }];
      const before = s.paths[0].length;
      const dread = s.players[0].reserve.static;
      const t = applyAction(s, { t: "play", side: 0, cardId: 7500, act: "guide", mover: "pathA", hex: off! });
      expect(unitOf(t, 0, "pathA").hex).toBe(off!);
      expect(t.paths[0].length).toBe(before);
      expect(t.players[0].reserve.static).toBe(dread);
    }
  });

  it("Dread cannot fall back", () => {
    const s = newGame("crossroads", 12);
    expect(cardOptions(s, 0, { id: 1, type: "static" }).map((o) => o.act)).toEqual(["hold"]);
  });

  it("AI games finish with a winner on every scenario", () => {
    const wins = [0, 0];
    let rounds = 0;
    let undecided = 0;
    for (const sc of SCENARIOS) {
      for (let seed = 1; seed <= 15; seed++) {
        const end = play(newGame(sc.id, seed * 101));
        if (end.phase !== "over") {
          // Dead even is possible only when both sides have spent all their infantry, so nobody can capture any more.
          for (const side of [0, 1] as Side[])
            for (const id of ["riflesA", "riflesB", "riflesC"] as const) expect(strength(end, side, id) + end.players[side].reserve[id]).toBe(0);
          undecided++;
          continue;
        }
        wins[end.winner!]++;
        rounds += end.round;
        for (const u of end.units) expect(strength(end, u.side, u.id)).toBeGreaterThanOrEqual(0);
      }
    }
    console.log("wins", wins, "avg rounds", rounds / (15 * SCENARIOS.length));
    expect(undecided).toBeLessThanOrEqual(1);
    expect(Object.keys(CARDS)).toHaveLength(21);
  }, 60_000); // An AI battle on every battlefield: more maps take longer.

  it("has the new command cards and initiatives", () => {
    expect(CARDS.major.initiative).toBe(9);
    expect(CARDS.captain.initiative).toBe(8);
    expect(CARDS.adjutantA.initiative).toBe(7);
    expect(CARDS.adjutantB.initiative).toBe(7);
    expect(CARDS.pathA.initiative).toBe(6);
    expect(CARDS.riflesA.initiative).toBe(5);
    expect(CARDS.marksman.initiative).toBe(4);
    expect(CARDS.heavyA.initiative).toBe(3);
    expect(CARDS.mortar.initiative).toBe(2);
    expect(CARDS.static.initiative).toBe(1);
    const s = newGame("crossroads", 11);
    expect(CARDS.adjutantC.initiative).toBe(7);
    for (const type of ["major", "adjutantA", "adjutantB"] as const) {
      expect(strength(s, 0, type)).toBe(1);
      expect(s.players[0].reserve[type]).toBe(0);
    }
    // The Marshal and Lieutenant C wait in the reserve.
    for (const type of ["captain", "adjutantC"] as const) {
      expect(strength(s, 0, type)).toBe(0);
      expect(s.players[0].reserve[type]).toBe(1);
    }
  });

  it("only the Pathfinder enters unscouted hexes, and it opens them for the others", () => {
    const s = newGame("crossroads", 12);
    const sc = getScenario("crossroads");
    const rifles = unitOf(s, 0, "riflesA");
    for (const h of reachable(s, rifles, 2)) expect(s.paths[0]).toContain(h);
    const pf = unitOf(s, 0, "pathA");
    const dest = reachable(s, pf, 2).find((h) => !s.paths[0].includes(h) && distance(sc, pf.hex, h) === 2)!;
    expect(dest).toBeDefined();
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7100, type: "pathA" }, { id: 7101, type: "static" }];
    const marks = newPaths(s, pf, dest).length;
    const next = applyAction(s, { t: "play", side: 0, cardId: 7100, act: "move", hex: dest });
    expect(next.paths[0]).toContain(dest);
    // the route counts too: some hex between start and destination is now a path
    expect(next.paths[0].some((h) => distance(sc, h, dest) === 1 && distance(sc, h, pf.hex) === 1)).toBe(true);
    expect(next.paths[1]).not.toContain(dest);
    // each new path marker costs 1 Dread from the own supply
    expect(marks).toBeGreaterThan(0);
    expect(next.players[0].reserve.static).toBe(8 - marks);
    expect(next.players[0].discard.filter((c) => c.type === "static").length).toBe(marks);
  });

  it("the Captain guides any friendly unit 1 hex along its paths", () => {
    const s = newGame("crossroads", 13);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7200, type: "captain" }, { id: 7201, type: "static" }];
    const opts = cardOptions(s, 0, s.players[0].hand[0]).filter((o) => o.act === "guide");
    // only units on the board: Rifles and Pathfinders at the start
    expect(opts.map((o) => o.mover).sort()).toEqual(["pathA", "pathB", "riflesA", "riflesB"]);
    const sc = getScenario("crossroads");
    const g = opts.find((o) => o.mover === "pathA" && o.enabled)!;
    const from = unitOf(s, 0, "pathA").hex;
    const to = g.targets![0];
    expect(distance(sc, from, to)).toBe(1);
    const next = applyAction(s, { t: "play", side: 0, cardId: 7200, act: "guide", mover: "pathA", hex: to });
    expect(unitOf(next, 0, "pathA").hex).toBe(to);
  });

  it("an Adjutant pushes a played card of its own squad back into the hand", () => {
    let s = newGame("crossroads", 14);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7300, type: "adjutantA" }, { id: 7301, type: "riflesA" }, { id: 7302, type: "static" }];
    expect(cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "push")!.enabled).toBe(false);
    s = applyAction(s, { t: "play", side: 0, cardId: 7301, act: "shoot", target: "riflesA" });
    const push = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "push")!;
    expect(push).toMatchObject({ enabled: true, back: "riflesA" });
    s = applyAction(s, { t: "play", side: 0, cardId: 7300, act: "push", back: "riflesA" });
    expect(s.players[0].hand.map((c) => c.id)).toContain(7301);
    expect(s.players[0].played.map((c) => c.id)).not.toContain(7301);
    // Adjutant B has nothing of squad B to push back
    expect(cardOptions(s, 0, { id: 1, type: "adjutantB" }).find((o) => o.act === "push")!.enabled).toBe(false);
  });

  it("an Adjutant only reinforces its own squad", () => {
    const s = newGame("crossroads", 17);
    const r = cardOptions(s, 0, { id: 1, type: "adjutantB" }).find((o) => o.act === "reinforce")!;
    expect([...r.pool!].sort()).toEqual(["heavyB", "pathB", "riflesB"]);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7400, type: "adjutantB" }, { id: 7401, type: "static" }];
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 7400, act: "reinforce", picks: ["riflesA"] })).toThrow();
    const next = applyAction(s, { t: "play", side: 0, cardId: 7400, act: "reinforce", picks: ["riflesB", "riflesB"] });
    expect(next.players[0].reserve.riflesB).toBe(2);
  });

  it("Fix removes a Static from the hand and draws; Conceal gives the enemy a Static", () => {
    let s = newGame("crossroads", 18);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7500, type: "pathA" }, { id: 7501, type: "static" }, { id: 7502, type: "pathB" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7500, act: "fix" });
    expect(s.players[0].hand.map((c) => c.id)).not.toContain(7501);
    expect(s.players[0].hand).toHaveLength(2);
    // removed from the game: not back in the supply
    expect(s.players[0].reserve.static).toBe(8);
    expect(s.players[0].lost.static).toBe(1);
    const before = s.players[1].discard.length;
    s = applyAction(s, { t: "play", side: 0, cardId: 7502, act: "conceal" });
    expect(s.players[1].discard.length).toBe(before + 1);
    expect(s.players[1].reserve.static).toBe(7);
  });

  it("d10 is 0-9: defence is armour + cover + distance, and a 0 always hits", () => {
    const s = newGame("crossroads", 15);
    const sc = getScenario("crossroads");
    const target = unitOf(s, 1, "riflesA");
    const shooter = unitOf(s, 0, "riflesA");
    const open = (h: number) => sc.terrain[h] === "plains" && !s.units.some((u) => u.hex === h);
    target.hex = sc.terrain.findIndex((t, h) => t === "plains" && neighbors(sc, h).some(open) && !s.units.some((u) => u.hex === h));
    shooter.hex = neighbors(sc, target.hex).find(open)!;
    const odds = attackOdds(s, shooter, target, "shoot");
    expect(odds.need).toBe(4 + 0 + 1); // armour 4, no cover, adjacent = 1
    expect(odds.chance).toBeCloseTo(0.6); // 0,5,6,7,8,9 hit: 60%, infantry roll 1 die
    expect(isHit(0, 99)).toBe(true);
    expect(isHit(5, 6)).toBe(false);
    expect(isHit(6, 6)).toBe(true);
  });

  it("starts with the new deck and only Rifles and Pathfinders on the map", () => {
    const s = newGame("riverline", 19);
    const p = s.players[0];
    const deck = [...p.deck, ...p.hand];
    const count = (t: string) => deck.filter((c) => c.type === t).length;
    expect(deck).toHaveLength(9);
    expect(count("static")).toBe(2);
    for (const t of ["major", "adjutantA", "adjutantB", "riflesA", "pathB"]) expect(count(t)).toBe(1);
    expect(count("captain") + count("adjutantC") + count("riflesC") + count("pathC") + count("heavyA") + count("marksman")).toBe(0);
    expect(p.reserve).toMatchObject({ captain: 1, adjutantC: 1, riflesA: 4, riflesC: 5, pathA: 2, pathC: 3, heavyA: 3, marksman: 3, major: 0, static: 8 });
    for (const side of [0, 1] as Side[]) {
      for (const u of s.units.filter((u) => u.side === side)) {
        // only squads A and B start on the map
        const onBoard = (u.id.startsWith("rifles") || u.id.startsWith("path")) && !u.id.endsWith("C");
        expect(u.hex >= 0).toBe(onBoard);
      }
      // a ring of paths around the start: every Rifles squad can move at once
      for (const q of ["A", "B"]) expect(reachable(s, unitOf(s, side, `rifles${q}` as never), 1).length).toBeGreaterThan(0);
      // each squad's Rifles and Pathfinder share a hex
      for (const q of ["A", "B"]) expect(unitOf(s, side, `rifles${q}` as never).hex).toBe(unitOf(s, side, `path${q}` as never).hex);
    }
  });

  it("any enemy can be shot: there is no range limit", () => {
    const s = newGame("crossroads", 16);
    const opt = cardOptions(s, 0, { id: 1, type: "riflesA" }).find((o) => o.act === "shoot")!;
    expect(opt.enabled).toBe(true);
    expect(opt.units!.sort()).toEqual(["pathA", "pathB", "riflesA", "riflesB"]);
  });

  it("victory points follow control: a capture takes the hex and its points from the enemy", () => {
    let s = newGame("crossroads", 21);
    const sc = getScenario("crossroads");
    const obj = Number(Object.keys(sc.objectives).find((h) => sc.objectives[Number(h)] === 2));
    unitOf(s, 0, "riflesA").hex = obj;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7600, type: "riflesA" }];
    s.players[1].hand = [{ id: 7601, type: "riflesA" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7600, act: "capture" });
    expect(s.flags[obj]).toBe(0);
    expect(s.players[0].vp).toBe(2);
    expect(s.active).toBe(1);
    // Side 0 has left: the enemy takes it over.
    unitOf(s, 0, "riflesA").hex = sc.starts.riflesA;
    unitOf(s, 1, "riflesA").hex = obj;
    s = applyAction(s, { t: "play", side: 1, cardId: 7601, act: "capture" });
    expect(s.flags[obj]).toBe(1);
    expect(s.players[0].vp).toBe(0);
    expect(s.players[1].vp).toBe(2);
  });

  describe("control rules", () => {
    const sc = getScenario("crossroads");
    const obj = Number(Object.keys(sc.objectives).find((h) => sc.objectives[Number(h)] === 2));
    /** Both infantry A on the objective, held by `owner` (or nobody); side 1 is to capture. */
    const at = (control: ControlRule, owner: 0 | null) => {
      const s = newGame("crossroads", 23, { control });
      unitOf(s, 0, "riflesA").hex = obj;
      unitOf(s, 1, "riflesA").hex = obj;
      if (owner !== null) s.flags[obj] = owner;
      s.phase = "play";
      s.active = 1;
      s.players[1].hand = [{ id: 7601, type: "riflesA" }];
      return s;
    };
    const capture = (s: GameState) => cardOptions(s, 1, s.players[1].hand[0]).find((o) => o.act === "capture")!;
    const take = (s: GameState) => applyAction(s, { t: "play", side: 1, cardId: 7601, act: "capture" });

    it("a new battle is played by the Normandy rule unless it says otherwise", () => {
      expect(DEFAULT_CONTROL).toBe("normandy");
      expect(newGame("crossroads", 1).control).toBe("normandy");
      expect(newGame("crossroads", 1, { control: "northafrica" }).control).toBe("northafrica");
      expect(newGame("crossroads", 1, { control: "nonsense" as ControlRule }).control).toBe("normandy");
    });

    it("Normandy: no capture while an enemy unit stands on the objective, whoever controls it", () => {
      for (const owner of [null, 0] as const) {
        const s = at("normandy", owner);
        expect(capture(s)).toMatchObject({ enabled: false, reason: expect.stringMatching(/enemy unit stands on this objective/) });
        expect(() => take(s)).toThrow();
      }
      // Any unit holds it: scouts, a unit taking cover, a unit with no cards left.
      const scouts = at("normandy", null);
      unitOf(scouts, 0, "riflesA").hex = sc.starts.riflesA;
      unitOf(scouts, 0, "pathA").hex = obj;
      expect(capture(scouts).enabled).toBe(false);
      const spent = at("normandy", 0);
      unitOf(spent, 0, "riflesA").takingCover = true;
      for (const pile of [spent.players[0].hand, spent.players[0].deck, spent.players[0].discard]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
      expect(strength(spent, 0, "riflesA")).toBe(0);
      expect(capture(spent).enabled).toBe(false);
      // Driven off: the objective can be taken, from its holder too.
      const left = at("normandy", 0);
      unitOf(left, 0, "riflesA").hex = sc.starts.riflesA;
      expect(take(left).flags[obj]).toBe(1);
    });

    it("North Africa and Stalingrad: only an objective the enemy controls is kept by its units", () => {
      for (const rule of ["northafrica", "stalingrad"] as const) {
        // Nobody controls it: it can be taken with an enemy on it.
        expect(capture(at(rule, null)).enabled).toBe(true);
        expect(take(at(rule, null)).flags[obj]).toBe(1);
        // The enemy controls it and stands on it: no capture.
        const held = at(rule, 0);
        expect(capture(held)).toMatchObject({ enabled: false, reason: expect.stringMatching(/enemy controls this objective/) });
        expect(() => take(held)).toThrow();
        // A unit with no cards left keeps it too, as long as it is not routed.
        const spent = at(rule, 0);
        for (const pile of [spent.players[0].hand, spent.players[0].deck, spent.players[0].discard]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
        expect(capture(spent).enabled).toBe(false);
        // Driven off: it can be taken.
        const left = at(rule, 0);
        unitOf(left, 0, "riflesA").hex = sc.starts.riflesA;
        expect(take(left).flags[obj]).toBe(1);
      }
    });

    it("the rule can change during a battle: it decides from the next order on and is logged", () => {
      const s = at("normandy", null);
      expect(capture(s).enabled).toBe(false);
      const t = withControlRule(s, "northafrica");
      expect(t).not.toBe(s);
      expect(s.control).toBe("normandy");
      expect(t.control).toBe("northafrica");
      expect(t.log.at(-1)?.text).toMatch(/North Africa rule decides control/);
      expect(t.events).toEqual([]);
      expect(capture(t).enabled).toBe(true);
      // The same rule again, or one that does not exist, changes nothing.
      expect(withControlRule(t, "northafrica")).toBe(t);
      expect(withControlRule(t, "nonsense" as ControlRule)).toBe(t);
      // It survives a player's view.
      expect(viewFor(t, 0).control).toBe("northafrica");
      expect(CONTROL_ORDER).toEqual(["normandy", "northafrica", "stalingrad"]);
    });
  });

  describe("the Stalingrad rule: routed units", () => {
    const sc = getScenario("crossroads");
    const obj = Number(Object.keys(sc.objectives).find((h) => sc.objectives[Number(h)] === 2));
    const passable = (h: number) => TERRAIN[sc.terrain[h]!].passable;
    /** A hex next to the objective on side 0's paths: where its routed unit can be driven back to. */
    const back = neighbors(sc, obj).filter(passable)[0];
    /**
     * Side 0's infantry A stands on the objective it controls, with no card left to lose; side 1's archers
     * stand there too and are to shoot (a sure hit), with infantry A of their own to follow.
     */
    const setup = (control: ControlRule = "stalingrad", cards: Array<"heavyA" | "riflesA" | "captain"> = ["heavyA", "riflesA"]) => {
      const s = newGame("crossroads", 23, { control });
      const p = s.players[0];
      for (const pile of [p.hand, p.deck, p.discard]) pile.splice(0, pile.length, ...pile.filter((c) => c.type !== "riflesA"));
      unitOf(s, 0, "riflesA").hex = obj;
      unitOf(s, 1, "heavyA").hex = obj;
      unitOf(s, 1, "riflesA").hex = obj;
      s.flags[obj] = 0;
      s.paths[0] = [...s.paths[0].filter((h) => h !== back), back];
      s.phase = "play";
      s.active = 1;
      s.turnsDone = 0;
      s.players[1].hand = cards.map((type, i) => ({ id: 7701 + i, type }));
      s.seed = HIT_SEED;
      return s;
    };
    const shoot = (s: GameState) => applyAction(s, { t: "play", side: 1, cardId: 7701, act: "shoot", target: "riflesA" });

    it("under Normandy and North Africa a hit with no card left takes the unit off the board", () => {
      for (const rule of ["normandy", "northafrica"] as const) {
        const t = shoot(setup(rule));
        expect(unitOf(t, 0, "riflesA")).toMatchObject({ hex: -1 });
        expect(unitOf(t, 0, "riflesA").routed).toBeUndefined();
        expect(t.events.find((e) => e.kind === "attack")).toMatchObject({ result: "eliminated" });
        expect(t.retreat).toBeUndefined();
      }
    });

    it("routs the unit instead: it stays on its hex, holds nothing and waits to be driven back", () => {
      const t = shoot(setup());
      const routed = unitOf(t, 0, "riflesA");
      expect(routed).toMatchObject({ hex: obj, routed: true, takingCover: false });
      expect(t.events.find((e) => e.kind === "attack")).toMatchObject({ result: "routed" });
      expect(t.log.some((l) => /no card left, the unit is routed/.test(l.text))).toBe(true);
      // The objective is still side 0's, but a routed unit does not keep side 1 off it.
      expect(t.flags[obj]).toBe(0);
      expect(captureBlocked(t, 1, obj)).toBe(false);
      // Side 1 decides where it goes first: nothing else can be played meanwhile.
      expect(t.retreat).toEqual([{ side: 0, unit: "riflesA", hexes: retreatHexes(t, routed) }]);
      expect(t.retreat![0].hexes).toContain(back);
      expect(t.active).toBe(1);
      expect(mustAct(t, 1)).toBe(true);
      expect(() => applyAction(t, { t: "play", side: 1, cardId: 7702, act: "capture" })).toThrow(/routed unit/);
      expect(() => applyAction(t, { t: "drive", side: 0, hex: back })).toThrow(/not your turn/);
      const far = sc.terrain.findIndex((tt, h) => !!tt && distance(sc, h, obj) > 1);
      expect(() => applyAction(t, { t: "drive", side: 1, hex: far })).toThrow(/cannot be driven there/);
      // Left where it stands: the objective can be taken from under it.
      const left = applyAction(t, { t: "drive", side: 1 });
      expect(left.retreat).toBeUndefined();
      expect(unitOf(left, 0, "riflesA")).toMatchObject({ hex: obj, routed: true });
      expect(left.log.at(-1)?.text).toMatch(/leaves the routed .* where they stand/);
      const taken = applyAction(left, { t: "play", side: 1, cardId: 7702, act: "capture" });
      expect(taken.flags[obj]).toBe(1);
    });

    it("the attacker may drive the routed unit back 1 hex, again whenever it is hit with no card left", () => {
      const t = applyAction(shoot(setup()), { t: "drive", side: 1, hex: back });
      expect(unitOf(t, 0, "riflesA")).toMatchObject({ hex: back, routed: true });
      expect(t.events).toEqual([expect.objectContaining({ kind: "move", side: 0, unit: "riflesA", from: obj, to: back, by: 1 })]);
      expect(t.log.at(-1)?.text).toMatch(/drives the routed .* back/);
      expect(t.active).toBe(1);
      // Hit again while routed: it stays routed and can be driven on.
      t.players[1].hand.push({ id: 7709, type: "heavyA" });
      t.seed = HIT_SEED;
      const again = applyAction(t, { t: "play", side: 1, cardId: 7709, act: "shoot", target: "riflesA" });
      expect(again.events.find((e) => e.kind === "attack")).toMatchObject({ result: "routed" });
      expect(again.log.some((l) => /stays routed/.test(l.text))).toBe(true);
      expect(again.retreat?.[0]).toMatchObject({ side: 0, unit: "riflesA" });
    });

    it("the attacker's last card: once the routed unit is dealt with, the turn passes", () => {
      const t = shoot(setup("stalingrad", ["heavyA"]));
      expect(t.players[1].hand).toEqual([]);
      expect(t.active).toBe(1);
      const next = applyAction(t, { t: "drive", side: 1, hex: back });
      expect(next.active).toBe(0);
    });

    it("routed infantry does not keep its side from being pinned", () => {
      const s = setup();
      for (const u of s.units) if (u.side === 0 && u.id !== "riflesA" && u.id.startsWith("rifles")) u.hex = -1;
      const t = shoot(s);
      expect(isPinned(t, 0)).toBe(true);
      // Pinning is no goal on this battlefield: the Alliance plays on.
      expect(t.phase).not.toBe("over");
    });

    it("rallies where it stands through Reinforce, or by playing a card it still has", () => {
      const t = applyAction(shoot(setup("stalingrad", ["heavyA"])), { t: "drive", side: 1 });
      expect(t.active).toBe(0);
      // A routed unit cannot be led.
      t.players[0].hand = [{ id: 7801, type: "captain" }, { id: 7802, type: "riflesA" }];
      const guides = cardOptions(t, 0, t.players[0].hand[0]).filter((o) => o.act === "guide");
      expect(guides.some((o) => o.mover === "riflesA")).toBe(false);
      t.players[0].reserve.riflesA = Math.max(1, t.players[0].reserve.riflesA);
      const reinforced = applyAction(t, { t: "play", side: 0, cardId: 7801, act: "reinforce", picks: ["riflesA"] });
      expect(unitOf(reinforced, 0, "riflesA")).toEqual({ id: "riflesA", side: 0, hex: obj, takingCover: false });
      expect(reinforced.log.at(-1)?.text).toMatch(/rallies/);
      // Its own card, played for an action, rallies it too, and it acts from where it stands. Hold does not.
      const held = applyAction(t, { t: "play", side: 0, cardId: 7802, act: "hold" });
      expect(unitOf(held, 0, "riflesA").routed).toBe(true);
      const moved = applyAction(t, { t: "play", side: 0, cardId: 7802, act: "move", hex: back });
      expect(unitOf(moved, 0, "riflesA")).toEqual({ id: "riflesA", side: 0, hex: back, takingCover: false });
      expect(moved.log.some((l) => /rallies/.test(l.text))).toBe(true);
    });

    it("leaving the Stalingrad rule during a battle takes routed units off the board", () => {
      const t = shoot(setup("stalingrad", ["heavyA"]));
      expect(t.retreat).toBeDefined();
      const n = withControlRule(t, "normandy");
      expect(unitOf(n, 0, "riflesA")).toEqual({ id: "riflesA", side: 0, hex: -1, takingCover: false });
      expect(n.retreat).toBeUndefined();
      // The attacker had no card left: the turn passes as it would have.
      expect(n.active).toBe(0);
      expect(n.log.at(-1)?.text).toMatch(/Routed units leave the board/);
      // The routed unit's state is untouched in the battle it came from.
      expect(unitOf(t, 0, "riflesA").routed).toBe(true);
      // And a view keeps routed units and the unit waiting to be driven back.
      expect(viewFor(t, 0).retreat).toEqual(t.retreat);
      expect(unitOf(viewFor(t, 0), 0, "riflesA").routed).toBe(true);
    });
  });

  it("units move onto and through hexes with enemies, with no limit per hex", () => {
    const s = newGame("crossroads", 22);
    const sc = getScenario("crossroads");
    const pf = unitOf(s, 0, "pathA");
    const step = neighbors(sc, pf.hex).find((h) => sc.terrain[h] !== "water" && !s.units.some((u) => u.hex === h))!;
    // every enemy unit and three more friends crowd the next hex
    for (const u of s.units) if (u.id !== "pathA" || u.side !== 0) u.hex = step;
    const reach = reachable(s, pf, 2);
    expect(reach).toContain(step);
    // hexes beyond it are reached through the enemy hex
    for (const h of neighbors(sc, step).filter((h) => distance(sc, pf.hex, h) === 2 && sc.terrain[h] !== "water")) expect(reach).toContain(h);
  });

  it("reaching the goal ends the battle at once, in the middle of a round", () => {
    let s = newGame("riverline", 24);
    const sc = getScenario("riverline");
    const objs = Object.keys(sc.objectives).map(Number);
    // Side 0 already controls objectives just short of the goal; one capture reaches it.
    const last = objs.reduce((a, b) => (sc.objectives[b] > sc.objectives[a] ? b : a));
    let held = 0;
    for (const h of objs) {
      if (h === last || held + sc.objectives[last] >= sc.target) continue;
      s.flags[h] = 0;
      held += sc.objectives[h];
    }
    expect(held).toBeLessThan(sc.target);
    expect(held + sc.objectives[last]).toBeGreaterThanOrEqual(sc.target);
    s.players[0].vp = held;
    unitOf(s, 0, "riflesA").hex = last;
    s.phase = "play";
    s.active = 0;
    s.turnsDone = 0;
    s.players[0].hand = [{ id: 7710, type: "riflesA" }, { id: 7711, type: "static" }];
    s.players[1].hand = [{ id: 7712, type: "static" }];
    const round = s.round;
    s = applyAction(s, { t: "play", side: 0, cardId: 7710, act: "capture" });
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(0);
    expect(s.round).toBe(round);
    // the rest of the round is not played
    expect(s.players[0].hand.map((c) => c.id)).toEqual([7711]);
  });

  it("a side controlling the goal wins", () => {
    let s = newGame("riverline", 23);
    const sc = getScenario("riverline");
    const objs = Object.keys(sc.objectives).map(Number).slice(0, sc.target);
    for (const h of objs) s.flags[h] = 1;
    s.players[1].vp = sc.target;
    s.phase = "play";
    s.active = 0;
    s.turnsDone = 1;
    s.players[0].hand = [{ id: 7700, type: "static" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7700, act: "hold" });
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(1);
  });
});

describe("mordaunted scouting cost and pinning", () => {
  /** Side 0 to play its last card, side 1 already done: the next action ends the round. */
  const lastOrder = (s: GameState, type: "static" | "pathA" = "static") => {
    s.phase = "play";
    s.active = 0;
    s.turnsDone = 1;
    s.players[0].hand = [{ id: 7800, type }];
    s.players[1].hand = [];
    return s;
  };

  it("every new path marker costs 1 Dread from the own supply onto the discard pile", () => {
    const s = lastOrder(newGame("crossroads", 31), "pathA");
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 7801, type: "static" }];
    const pf = unitOf(s, 0, "pathA");
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    const hex = move.targets!.find((h) => newPaths(s, pf, h).length === 2) ?? move.targets!.find((h) => newPaths(s, pf, h).length > 0)!;
    const marks = newPaths(s, pf, hex).length;
    expect(marks).toBeGreaterThan(0);
    const before = { supply: s.players[0].reserve.static, foe: s.players[1].reserve.static, discard: s.players[0].discard.length };
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex });
    expect(t.players[0].reserve.static).toBe(before.supply - marks);
    expect(t.players[0].discard.filter((c) => c.type === "static").length).toBe(marks);
    // And the card itself: with it the turn is over.
    expect(t.players[0].discard.length).toBe(before.discard + marks + 1);
    expect(t.players[1].reserve.static).toBe(before.foe);
    // Moving onto a hex that is already a path costs nothing.
    expect(newPaths(t, unitOf(t, 0, "pathA"), hex)).toEqual([]);
  });

  it("on a Dash of 2 its player chooses the hex on the way: only the hexes it enters become paths", () => {
    const s = lastOrder(newGame("crossroads", 31), "pathA");
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 7801, type: "static" }];
    const sc = getScenario("crossroads");
    const pf = unitOf(s, 0, "pathA");
    // Only the scouts' own hex is a path: every hex around them is new ground.
    s.paths[0] = [pf.hex];
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    const dest = move.targets!.find((h) => distance(sc, pf.hex, h) === 2 && waypoints(s, pf, h).length === 2)!;
    expect(dest).toBeDefined();
    const ways = waypoints(s, pf, dest);
    for (const w of ways) expect([distance(sc, pf.hex, w), distance(sc, w, dest)]).toEqual([1, 1]);
    const supply = s.players[0].reserve.static;
    for (const [i, via] of ways.entries()) {
      const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: dest, via });
      expect(unitOf(t, 0, "pathA").hex).toBe(dest);
      expect(t.paths[0]).toContain(via);
      expect(t.paths[0]).toContain(dest);
      // The other way is not taken, so it opens no path and costs no Dread.
      expect(t.paths[0]).not.toContain(ways[1 - i]);
      expect(t.players[0].reserve.static).toBe(supply - 2);
      // The move shows its route.
      expect(t.events.find((e) => e.kind === "move")).toMatchObject({ from: pf.hex, to: dest, via });
    }
    // A way that is already a path costs only the destination; without a chosen way the move takes that one.
    s.paths[0].push(ways[1]);
    expect(newPaths(s, pf, dest, ways[1])).toEqual([dest]);
    expect(newPaths(s, pf, dest, ways[0])).toEqual([ways[0], dest]);
    expect(routeOf(s, pf, dest)).toEqual([ways[1], dest]);
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: dest });
    expect(t.players[0].reserve.static).toBe(supply - 1);
    expect(t.paths[0]).not.toContain(ways[0]);
    // Chosen on purpose, a hex that is already a path does not count twice: no second marker, no Dread for it.
    const own = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: dest, via: ways[1] });
    expect(own.players[0].reserve.static).toBe(supply - 1);
    expect(own.paths[0].filter((h) => h === ways[1])).toHaveLength(1);
    expect(own.paths[0]).toHaveLength(s.paths[0].length + 1);
  });

  it("refuses a way that does not lie between the scouts and where they go", () => {
    const s = lastOrder(newGame("crossroads", 31), "pathA");
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 7801, type: "static" }];
    const sc = getScenario("crossroads");
    const pf = unitOf(s, 0, "pathA");
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    const far = move.targets!.find((h) => distance(sc, pf.hex, h) === 2)!;
    const near = move.targets!.find((h) => distance(sc, pf.hex, h) === 1)!;
    const off = neighbors(sc, pf.hex).find((h) => distance(sc, h, far) > 1)!;
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: far, via: off })).toThrow("Invalid route.");
    // The hex they stop on is not a hex on the way.
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: near, via: near })).toThrow("Invalid route.");
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 7800, act: "conceal", via: near })).toThrow("Invalid route.");
  });

  it("a Dash may enter two hexes that both lie next to the scouts", () => {
    const s = lastOrder(newGame("crossroads", 31), "pathA");
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 7801, type: "static" }];
    const sc = getScenario("crossroads");
    const pf = unitOf(s, 0, "pathA");
    s.paths[0] = [pf.hex];
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    const to = move.targets!.find((h) => distance(sc, pf.hex, h) === 1 && waypoints(s, pf, h).length > 0)!;
    const via = waypoints(s, pf, to)[0];
    expect([distance(sc, pf.hex, via), distance(sc, via, to)]).toEqual([1, 1]);
    const supply = s.players[0].reserve.static;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: to, via });
    expect(unitOf(t, 0, "pathA").hex).toBe(to);
    expect(t.paths[0]).toEqual([pf.hex, via, to]);
    expect(t.players[0].reserve.static).toBe(supply - 2);
    expect(t.events.find((e) => e.kind === "move")).toMatchObject({ from: pf.hex, to, via });
    // Without a hex on the way they go straight there: one path, one Dread.
    const straight = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex: to });
    expect(straight.paths[0]).toEqual([pf.hex, to]);
    expect(straight.players[0].reserve.static).toBe(supply - 1);
  });

  it("takes only what is left when the Dread supply runs short", () => {
    const s = lastOrder(newGame("crossroads", 32), "pathA");
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 7801, type: "static" }];
    const pf = unitOf(s, 0, "pathA");
    const move = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "move")!;
    const fresh = (h: number) => newPaths(s, pf, h).length;
    const hex = move.targets!.reduce((a, b) => (fresh(b) > fresh(a) ? b : a));
    const marks = fresh(hex);
    expect(marks).toBeGreaterThan(0);
    s.players[0].reserve.static = marks - 1;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "move", hex });
    expect(t.players[0].reserve.static).toBe(0);
    expect(t.players[0].discard.filter((c) => c.type === "static").length).toBe(marks - 1);
    // the paths are marked all the same
    expect(t.paths[0].length).toBe(s.paths[0].length + marks);
  });

  it("as in Undaunted, a pinned side plays on where pinning is no goal", () => {
    const s = lastOrder(newGame("riverline", 33));
    for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 1, id).hex = -1;
    expect(isPinned(s, 1)).toBe(true);
    expect(isPinned(s, 0)).toBe(false);
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" });
    expect(t.phase).not.toBe("over");
    expect(t.winner).toBe(null);
  });

  it("where pinning is a goal, the pinned side loses", () => {
    const s = lastOrder(newGame("moria", 33));
    for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 1, id).hex = -1;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" });
    expect(t.phase).toBe("over");
    expect(t.winner).toBe(0);
  });

  it("where pinning is a goal, it ends the battle at once, in the middle of a round", () => {
    const s = lastOrder(newGame("moria", 35));
    s.turnsDone = 0;
    s.players[0].hand = [{ id: 7800, type: "static" }, { id: 7801, type: "static" }];
    s.players[1].hand = [{ id: 7802, type: "static" }];
    for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 1, id).hex = -1;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" });
    expect(t.phase).toBe("over");
    expect(t.winner).toBe(0);
    expect(t.round).toBe(s.round);
  });

  it("both sides pinned: the most victory points win, on a tie the initiative", () => {
    const s = lastOrder(newGame("riverline", 36));
    for (const side of [0, 1] as const) for (const id of ["riflesA", "riflesB"] as const) unitOf(s, side, id).hex = -1;
    s.initiative = 1;
    expect(applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" }).winner).toBe(1);
    s.players[0].vp = 1;
    const sc = getScenario("riverline");
    s.flags[Number(Object.keys(sc.objectives)[0])] = 0;
    expect(applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" }).winner).toBe(0);
  });

  it("there is no round limit on a battlefield without one", () => {
    const s = lastOrder(newGame("riverline", 37));
    s.round = 40;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" });
    expect(t.phase).not.toBe("over");
    expect(t.round).toBe(41);
  });

  it("reaching the goal beats being pinned", () => {
    const sc = getScenario("riverline");
    const s = lastOrder(newGame("riverline", 34));
    for (const id of ["riflesA", "riflesB"] as const) unitOf(s, 1, id).hex = -1;
    for (const h of Object.keys(sc.objectives).map(Number).slice(0, sc.target)) s.flags[h] = 1;
    s.players[1].vp = sc.target;
    const t = applyAction(s, { t: "play", side: 0, cardId: 7800, act: "hold" });
    expect(t.winner).toBe(1);
  });

  it("both sides pinned: most victory points win, the initiative breaks a tie", () => {
    const sc = getScenario("riverline");
    const both = (seed: number) => {
      const s = lastOrder(newGame("riverline", seed));
      for (const side of [0, 1] as Side[]) for (const id of ["riflesA", "riflesB"] as const) unitOf(s, side, id).hex = -1;
      return s;
    };
    const obj = Object.keys(sc.objectives).map(Number)[0];
    const ahead = both(35);
    ahead.flags[obj] = 1;
    ahead.players[1].vp = sc.objectives[obj];
    ahead.initiative = 0;
    expect(applyAction(ahead, { t: "play", side: 0, cardId: 7800, act: "hold" }).winner).toBe(1);
    for (const holder of [0, 1] as Side[]) {
      const tie = both(36);
      tie.initiative = holder;
      const t = applyAction(tie, { t: "play", side: 0, cardId: 7800, act: "hold" });
      expect(t.phase).toBe("over");
      expect(t.winner).toBe(holder);
    }
  });
});

describe("mordaunted faction themes", () => {
  it("gives both sides the same rules under their own names, but for the giants", () => {
    // The Olog is no light giant: see giants.test.ts.
    for (const type of CARD_TYPES.filter((t) => t !== "giantLight")) {
      const [a, b] = [cardDef(type, 0), cardDef(type, 1)];
      for (const def of [a, b]) {
        expect(def.initiative).toBe(CARDS[type].initiative);
        expect(def.role).toBe(CARDS[type].role);
        expect(def.kind).toBe(CARDS[type].kind);
        expect(def.squad).toBe(CARDS[type].squad);
        expect(def.actions.map(({ id, n, dice, text }) => ({ id, n, dice, text }))).toEqual(
          CARDS[type].actions.map(({ id, n, dice, text }) => ({ id, n, dice, text })),
        );
        // Every action has a faction name.
        for (const spec of def.actions) expect(spec.name).not.toBe(CARDS[type].actions.find((x) => x.id === spec.id)!.name);
      }
      if (type !== "static") expect(a.name).not.toBe(b.name);
    }
  });

  it("armour: infantry 4, scouts 5, archers 4, hero 6, siege engine 4", () => {
    expect(ARMOR_BY_KIND).toMatchObject({ rifles: 4, pathfinder: 5, heavy: 4, marksman: 6, mortar: 4 });
  });

  it("hills give cover 3, but only 1 against an attacker on a hill", () => {
    const sc = getScenario("crossroads");
    const hills = sc.terrain.flatMap((t, h) => (t === "ridge" ? [h] : []));
    const flat = sc.terrain.findIndex((t) => t === "plains");
    expect(hills.length).toBeGreaterThan(1);
    expect(coverOf(sc, hills[0])).toBe(3);
    expect(coverOf(sc, hills[0], flat)).toBe(3);
    // From another hill, and from the same hill.
    expect(coverOf(sc, hills[0], hills[1])).toBe(1);
    expect(coverOf(sc, hills[0], hills[0])).toBe(1);
    // Other ground does not change with the attacker's hex.
    expect(coverOf(sc, flat, hills[0])).toBe(0);

    const s = newGame("crossroads", 31);
    const target = unitOf(s, 1, "riflesA");
    const shooter = unitOf(s, 0, "riflesA");
    target.hex = hills[0];
    shooter.hex = flat;
    expect(attackOdds(s, shooter, target, "shoot")).toMatchObject({ cover: 3, hillToHill: false, need: ARMOR_BY_KIND.rifles + 3 + distance(sc, flat, hills[0]) });
    shooter.hex = hills[1];
    expect(attackOdds(s, shooter, target, "shoot")).toMatchObject({ cover: 1, hillToHill: true, need: ARMOR_BY_KIND.rifles + 1 + distance(sc, hills[1], hills[0]) });
    shooter.hex = hills[0];
    expect(attackOdds(s, shooter, target, "shoot")).toMatchObject({ cover: 1, need: ARMOR_BY_KIND.rifles + 1 + 0 });
  });

  it("names cards after the faction in options and logs", () => {
    let s = newGame("crossroads", 5, { initiative: 0, stacks: [["riflesA", "pathA", "major", "adjutantA"], ["riflesA", "pathA", "static", "static"]] });
    expect(cardOptions(s, 0, s.players[0].hand[0]).map((o) => o.spec.name)).toContain("March");
    expect(cardOptions(s, 1, s.players[1].hand[0]).map((o) => o.spec.name)).toContain("Hack");
    s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[2].id });
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[2].id });
    const card = s.players[0].hand.find((c) => c.type === "pathA")!;
    const move = cardOptions(s, 0, card).find((o) => o.act === "move")!;
    s = applyAction(s, { t: "play", side: 0, cardId: card.id, act: "move", hex: move.targets![0] });
    expect(s.log.some((e) => e.text.includes("Alliance Rangers A moves"))).toBe(true);
    const push = cardOptions(s, 0, s.players[0].hand.find((c) => c.type === "adjutantA")!).find((o) => o.act === "push")!;
    expect(push.spec.name).toBe("Inspire Rangers A");
  });
});

describe("The Battle for Bree: its own deck, initiative and starting banners", () => {
  const sc = getScenario("walledtown");
  const cell = (c: number, r: number) => r * sc.cols + c;

  it("is a 4 by 5 map with 17 victory points, 6 held by each side and a goal of 10", () => {
    expect([sc.cols, sc.rows]).toEqual([4, 5]);
    expect(Object.values(sc.objectives).reduce((a, b) => a + b, 0)).toBe(17);
    expect(startVp(sc)).toBe(6);
    expect(sc.target).toBe(10);
    expect(sc.terrain[cell(0, 0)]).toBe("forest");
    expect(sc.terrain[cell(1, 4)]).toBe("ridge");
    expect([sc.terrain[cell(1, 2)], sc.terrain[cell(2, 2)]]).toEqual(["town", "town"]);
    expect(TERRAIN.forest.cover).toBe(3);
    for (const t of ["village", "orchard", "farm", "grain", "town"] as const) expect(TERRAIN[t].cover).toBe(1);
  });

  it("starts with banners, victory points and the initiative already handed out", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = newGame("walledtown", seed);
      expect(s.initiative).toBe(1);
      expect(s.players.map((p) => p.vp)).toEqual([6, 6]);
      for (const hex of [cell(0, 4), cell(1, 4), cell(2, 4)]) {
        expect(s.flags[hex]).toBe(0);
        expect(s.flags[mirrorHex(sc, hex)]).toBe(1);
      }
      expect(Object.keys(s.flags)).toHaveLength(6);
    }
    // The other maps still leave the first holder to chance, with no banners up.
    const holders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => newGame("crossroads", seed).initiative));
    expect(holders.size).toBe(2);
    expect(newGame("crossroads", 1).players.map((p) => p.vp)).toEqual([0, 0]);
    // An explicit choice (the tutorial's) still wins.
    expect(newGame("walledtown", 1, { initiative: 0 }).initiative).toBe(0);
  });

  it("deals its own starting deck and reserve: the Marshal and Lieutenant C wait in the reserve", () => {
    const s = newGame("walledtown", 9);
    for (const side of [0, 1] as Side[]) {
      const p = s.players[side];
      const deck = [...p.deck, ...p.hand];
      const count = (t: string) => deck.filter((c) => c.type === t).length;
      expect(deck).toHaveLength(9);
      for (const t of ["major", "adjutantA", "adjutantB", "riflesA", "riflesB", "pathA", "pathB"]) expect(count(t)).toBe(1);
      expect(count("static")).toBe(2);
      expect(count("captain") + count("adjutantC")).toBe(0);
      expect(p.reserve).toMatchObject({
        major: 0,
        captain: 1,
        adjutantA: 0,
        adjutantB: 0,
        adjutantC: 1,
        riflesA: 4,
        riflesB: 4,
        riflesC: 5,
        pathA: 2,
        pathB: 2,
        pathC: 3,
        heavyA: 3,
        heavyB: 3,
        heavyC: 3,
        marksman: 3,
        mortar: 3,
        static: 8,
      });
      expect(Object.values(p.reserve).reduce((a, b) => a + b, 0)).toBe(45);
    }
  });

  it("puts both companies on the corner forest and marks only the map's own starting paths", () => {
    const s = newGame("walledtown", 9);
    for (const side of [0, 1] as Side[]) {
      const at = (hex: number) => (side === 0 ? hex : mirrorHex(sc, hex));
      for (const u of s.units.filter((u) => u.side === side)) {
        expect(u.hex).toBe(["riflesA", "pathA", "riflesB", "pathB"].includes(u.id) ? at(cell(0, 4)) : -1);
      }
      expect([...s.paths[side]].sort((a, b) => a - b)).toEqual([cell(0, 4), cell(1, 4), cell(2, 4), cell(1, 3)].map(at).sort((a, b) => a - b));
    }
  });

  it("taking an enemy banner moves its points, and the goal of 10 wins", () => {
    let s = newGame("walledtown", 12);
    // The Shadow's infantry stands on an Alliance banner worth 2.
    unitOf(s, 1, "riflesA").hex = cell(2, 4);
    s.phase = "play";
    s.active = 1;
    s.turnsDone = 0;
    s.players[1].hand = [{ id: 8800, type: "riflesA" }];
    s.players[0].hand = [{ id: 8801, type: "static" }];
    s = applyAction(s, { t: "play", side: 1, cardId: 8800, act: "capture" });
    expect(s.players.map((p) => p.vp)).toEqual([4, 8]);
    expect(s.phase).not.toBe("over");
    // Two more points: the town's 2 reaches the goal at once.
    unitOf(s, 1, "riflesB").hex = cell(2, 2);
    s.phase = "play";
    s.active = 1;
    s.players[1].hand = [{ id: 8802, type: "riflesB" }, { id: 8803, type: "static" }];
    s = applyAction(s, { t: "play", side: 1, cardId: 8802, act: "capture" });
    expect(s.players[1].vp).toBe(10);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(1);
  });

  it("the King can call the Marshal and Lieutenant C in from the reserve", () => {
    let s = newGame("walledtown", 14);
    s.phase = "play";
    s.active = 0;
    s.turnsDone = 0;
    s.players[0].hand = [{ id: 8900, type: "major" }];
    const reinforce = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "reinforce")!;
    expect(reinforceable(s, 0, reinforce.pool)).toEqual(expect.arrayContaining(["captain", "adjutantC"]));
    s = applyAction(s, { t: "play", side: 0, cardId: 8900, act: "reinforce", picks: ["captain", "adjutantC"] });
    expect(s.players[0].reserve.captain).toBe(0);
    expect(s.players[0].discard.map((c) => c.type)).toEqual(expect.arrayContaining(["captain", "adjutantC"]));
  });
});
