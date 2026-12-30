// The tutorial plays out as written: every order the coach asks for can be
// given when it is asked, the computer does what the coach says it did, and
// every icon in the coach's words exists.

import { Action, GameState, actingUnit, applyAction, captureBlocked, cardOptions, reinforceable, strength, unitOf, unitsAt, waypoints } from "./engine/engine";
import { aiAction } from "./engine/ai";
import { CARDS } from "./engine/data";
import { COACH_ICONS, coachParts } from "./Coach";
import { TUTORIAL, TutorialStep, furthest, goToStep, newTutorialGame, stepBefore, stepIn } from "./tutorial";

/**
 * The order the coach leads the player to: its card, action and hex. Strict:
 * the card the coach names must be in the hand and the order must reach the
 * hexes it names, or the lesson no longer plays out as written.
 */
function orderFor(g: GameState, step: TutorialStep): Action | null {
  const hand = g.players[0].hand;
  if (step.card && !hand.some((c) => c.type === step.card)) return null;
  const cards = step.card ? hand.filter((c) => c.type === step.card) : hand;
  if (g.phase === "bid") {
    const a: Action = { t: "bid", side: 0, cardId: cards[0].id };
    return step.expect!(a, cards[0].type) ? a : null;
  }
  if (g.phase !== "play" || g.active !== 0) return null;
  for (const c of cards) {
    for (const o of cardOptions(g, 0, c)) {
      if (!o.enabled || (step.acts && !step.acts.includes(o.act)) || (step.option && o.act === "push" && o.key !== step.option)) continue;
      const base = { t: "play" as const, side: 0 as const, cardId: c.id, act: o.act, back: o.back, mover: o.mover };
      let a: Action = base;
      if (o.needs === "hex") {
        const to = step.to?.(g);
        const hexes = to ? o.targets!.filter((h) => to.includes(h)) : o.targets!;
        if (!hexes.length) continue;
        const target = o.units && unitsAt(g, hexes[0]).find((u) => u.side === 1 && o.units!.includes(u.id));
        if (o.units && !target) continue;
        // A Dash the coach leads hex by hex goes through the hex it names: the first one tapped.
        const via = step.via?.(g).find((h) => waypoints(g, actingUnit(g, 0, c, o)!, hexes[0]).includes(h));
        if (step.via && via === undefined) continue;
        a = target ? { ...base, target: target.id } : { ...base, hex: hexes[0], ...(via === undefined ? {} : { via }) };
      } else if (o.needs === "picks") {
        a = { ...base, picks: step.picks ?? [reinforceable(g, 0, o.pool)[0]] };
      }
      if (step.expect!(a, c.type)) return a;
    }
  }
  return null;
}

/** Let the computer act while it is its turn, as the battle screen does. */
function computer(g: GameState): GameState {
  while (g.phase !== "over" && ((g.phase === "bid" && !g.bidReady[1]) || (g.phase === "play" && g.active === 1))) g = applyAction(g, aiAction(g, 1)!);
  return g;
}

/** Play the tutorial through, step by step; for each step the position while it shows. */
function playThrough(start = newTutorialGame()): { step: TutorialStep; game: GameState }[] {
  let g = computer(start);
  const seen: { step: TutorialStep; game: GameState }[] = [];
  for (const step of TUTORIAL) {
    seen.push({ step, game: g });
    if (step.expect) {
      const order = orderFor(g, step);
      if (!order) throw new Error(`The coach asks for an order that cannot be given: "${step.title}"`);
      g = computer(applyAction(g, order));
    } else if (step.when && !step.when(g)) {
      throw new Error(`The game never gets to where "${step.title}" waits for it`);
    }
  }
  seen.push({ step: { title: "after", text: "" }, game: g });
  return seen;
}

describe("the tutorial", () => {
  const run = playThrough();
  const at = (title: string) => run.find((r) => r.step.title === title)!;

  it("deals its scripted hands: a Dread to bid, and a tie that leaves the Shadow the initiative", () => {
    const g = newTutorialGame();
    expect(g.scenarioId).toBe("walledtown");
    expect(g.players[0].hand.map((c) => c.type).sort()).toEqual(["adjutantA", "pathA", "riflesA", "static"]);
    expect(g.players[1].hand.some((c) => c.type === "static")).toBe(true);
    expect(g.initiative).toBe(1);
  });

  it("can be played through: every order can be given when the coach asks for it", () => {
    const end = run[run.length - 1].game;
    expect(end.phase).not.toBe("over");
    expect(end.round).toBe(4);
  });

  it("happens as the coach tells it", () => {
    // The Shadow's scouts are in Bree when the coach says so.
    const came = at("They came on").game;
    const bree = TUTORIAL.find((s) => s.title === "Into Bree")!.to!(came)[0];
    expect(unitOf(came, 1, "pathA").hex).toBe(bree);
    // Their last order: the infantry advance; no attack yet.
    expect(came.log.filter((e) => e.round === 1 && e.side === 1).at(-1)?.text).toMatch(/Orc Warband A moves/);
    expect(came.log.some((e) => e.round === 1 && e.side === 1 && /, hits:|misses/.test(e.text))).toBe(false);
    expect(at("They came on").step.hexes!(came)).toContain(unitOf(came, 1, "riflesA").hex);
    // Their archers' cards came from the reserve: they are not on the map yet.
    expect(came.players[1].discard.filter((c) => CARDS[c.type].kind === "heavy")).toHaveLength(2);
    expect(came.units.some((u) => u.side === 1 && CARDS[u.id].kind === "heavy" && u.hex >= 0)).toBe(false);
    // Round 2: the Herald wins the bid, and the King's picks lie on the discard pile (the archers come once their card is played).
    expect(at("Call the Banners").game.active).toBe(0);
    const called = at("Your camp").game;
    expect(called.players[0].discard.filter((c) => c.type === "heavyA")).toHaveLength(1);
    expect(unitOf(called, 0, "heavyA").hex).toBe(-1);
    // The attack figure adds up an attack on a unit that is really there.
    const aim = at("How an attack works").step.aim!;
    expect(unitsAt(at("How an attack works").game, aim.at(at("How an attack works").game)).some((u) => u.side === 1)).toBe(true);
    // The strike goes at the Shadow's scouts in Bree, as the coach says, and hits.
    const strike = at("Strike").game;
    expect(unitOf(strike, 1, "pathA").hex).toBe(at("Strike").step.to!(strike)[0]);
    expect(at("Your dice").game.log.some((e) => e.side === 0 && /Strike at .* hits/.test(e.text))).toBe(true);
    // Casualties: the scouts in Bree lost their only card, and stand there with no dots; their Taskmaster brings them a new one.
    const hurt = at("Casualties").game;
    expect([unitOf(hurt, 1, "pathA").hex, strength(hurt, 1, "pathA")]).toEqual([at("Casualties").step.hexes!(hurt)[0], 0]);
    // Round 3: the scouts stand in Bree again with a card, and by the Normandy rule they keep your infantry from raising a banner there.
    const blocked = at("Not while they stand there").game;
    expect(blocked.control).toBe("normandy");
    expect([unitOf(blocked, 1, "pathA").hex, strength(blocked, 1, "pathA")]).toEqual([bree, 1]);
    expect(blocked.log.some((e) => e.side === 1 && /Taskmaster A: Summon\. Warg Riders A/.test(e.text))).toBe(true);
    expect(unitOf(blocked, 0, "riflesA").hex).toBe(bree);
    expect(captureBlocked(blocked, 0, bree)).toBe(true);
    // Bree's other town hex is free: the banner goes up there.
    const east = TUTORIAL.find((s) => s.title === "Into the town")!.to!(blocked)[0];
    expect(unitsAt(blocked, east)).toEqual([]);
    const raise = run.findIndex((r) => r.step.title === "Raise your banner");
    expect(unitOf(run[raise].game, 0, "riflesA").hex).toBe(east);
    expect(run[raise].game.players[0].vp).toBe(6);
    expect(run[raise + 1].game.players[0].vp).toBe(8);
    expect(run[raise + 1].game.flags[east]).toBe(0);
    // Your losses: one hit took the only card of the Rangers, played that turn, from the discard pile; they, the banner and the infantry stay.
    const losses = at("Your losses").game;
    expect(losses.log.filter((e) => e.round === 3 && e.side === 1 && /, hits:/.test(e.text))).toHaveLength(1);
    expect(losses.log.some((e) => e.round === 3 && /Rangers A .*one card removed/.test(e.text))).toBe(true);
    expect([unitOf(losses, 0, "pathA").hex, strength(losses, 0, "pathA")]).toEqual([east, 0]);
    expect([unitOf(losses, 0, "riflesA").hex, losses.flags[east]]).toEqual([east, 0]);
    // Round 4: two Dread in hand, and scouts to take one out of the game.
    const dread = at("Dread").game.players[0].hand;
    expect(dread.filter((c) => c.type === "static")).toHaveLength(2);
    expect(dread.some((c) => CARDS[c.type].kind === "pathfinder")).toBe(true);
  });

  it("tells a battle begun before played cards were discarded at the end of a turn what happens there", () => {
    const { turnDiscard: _, ...before } = newTutorialGame();
    const old = playThrough(before);
    const i = old.findIndex((r) => r.step.title === "Your losses");
    expect([unitOf(old[i].game, 0, "pathA").hex, strength(old[i].game, 0, "pathA")]).toEqual([-1, 1]);
    expect(stepIn(old[i].game, i)!.text).toContain("left the map");
    expect(stepIn(old[i].game, i)!.hexes!(old[i].game)).toHaveLength(1);
    expect(stepIn(run[i].game, i)).toBe(TUTORIAL[i]);
  });

  it("tells a battle begun before units joined with their own card where its archers are", () => {
    const { joinOnPlay: _, ...before } = newTutorialGame();
    const old = playThrough(before);
    for (const [title, side] of [["They came on", 1], ["Your camp", 0]] as const) {
      const i = old.findIndex((r) => r.step.title === title);
      expect(unitOf(old[i].game, side, "heavyA").hex).toBeGreaterThanOrEqual(0);
      expect(stepIn(old[i].game, i)!.text).toMatch(side ? /joined at their camp/ : /here are your/);
      expect(stepIn(run[i].game, i)).toBe(TUTORIAL[i]);
    }
  });

  it("leads the scouts' Dash hex by hex: through the village into Bree, both new paths", () => {
    const step = TUTORIAL.find((s) => s.via)!;
    const before = at(step.title).game;
    const after = run[run.indexOf(at(step.title)) + 1].game;
    const [lane, town] = [step.via!(before)[0], step.to!(before)[0]];
    expect(before.paths[0]).not.toContain(lane);
    expect(after.paths[0]).toEqual(expect.arrayContaining([lane, town]));
    expect(after.players[0].reserve.static).toBe(before.players[0].reserve.static - 2);
  });

  it("points at something on every step that names hexes", () => {
    for (const { step, game } of run) if (step.hexes) expect(step.hexes(game).length, step.title).toBeGreaterThan(0);
  });

  it("uses only icons the coach knows", () => {
    for (const step of TUTORIAL) {
      for (const part of [...coachParts(step.text), ...coachParts(step.more ?? "")]) if (typeof part !== "string") expect(COACH_ICONS[part.icon], `${step.title}: {${part.icon}}`).toBeDefined();
      // Every brace is part of an icon.
      expect(coachParts(step.text).filter((p) => typeof p === "string").join("")).not.toMatch(/[{}]/);
    }
  });

  it("goes back any number of steps, and on again to where the player was", () => {
    const start = newTutorialGame();
    const orders: Action[] = [];
    let g = start;
    const give = (a: Action) => (orders.push(a), (g = applyAction(g, a)));
    const enemy = () => {
      while (g.phase !== "over" && ((g.phase === "bid" && !g.bidReady[1]) || (g.phase === "play" && g.active === 1))) give(aiAction(g, 1)!);
    };
    enemy();
    for (const step of TUTORIAL) {
      if (step.expect) (give(orderFor(g, step)!), enemy());
    }
    const last = TUTORIAL.length - 1;
    const here = { step: last, mark: orders.length, v: 1 };
    for (let to = 0; to <= last; to++) {
      const back = goToStep(start, orders, here, to);
      expect(back.tutorial.step).toBe(to);
      expect(furthest(back.tutorial, back.actions)).toBe(last);
      // The order the step asks for can be given again.
      if (TUTORIAL[to].expect) expect(orderFor(back.game.phase === "bid" ? back.game : computer(back.game), TUTORIAL[to]), TUTORIAL[to].title).not.toBeNull();
      const on = goToStep(start, back.actions, back.tutorial, last);
      expect(on.actions).toEqual(orders);
      expect(on.game).toEqual(g);
    }
    // Another order than before: there is no going on to what came after it.
    const back = goToStep(start, orders, here, 5);
    const other = back.game.players[0].hand.find((c) => c.type !== "static")!;
    expect(furthest(back.tutorial, [...back.actions, { t: "bid", side: 0, cardId: other.id }])).toBe(5);
    // Back never stops at a step that only waits for the enemy.
    for (let i = 1; i <= last; i++) expect(TUTORIAL[stepBefore(i)!].when).toBeUndefined();
    expect(stepBefore(0)).toBeNull();
  });
});
