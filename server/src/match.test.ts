// @vitest-environment node
import { aiAction } from "../../src/game/engine/ai";
import type { Side } from "../../src/game/engine/data";
import { mustAct } from "../../src/game/engine/engine";
import { CLOCK_MS, ONLINE_FOR, isOnline, presenceFor, setHidden, Match, MatchError, WARN_BEFORE, act, addPush, dropPushFor, pushSubOf, cleanName, dueWarnings, historyOf, warningNotice, createMatch, invitePreview, joinMatch, nextAlarm, notice, reopenSeat, resign, sideOf, summaryOf, timeouts, viewOf } from "./match";

const T0 = 1_700_000_000_000;

const fresh = (clock: "realtime" | "async" = "realtime", hostSide: Side = 0): Match =>
  createMatch({ id: "abcdef", scenarioId: "crossroads", clock, hostSide, hostToken: "host", invite: "inv", seed: 42, now: T0 });

const started = (clock: "realtime" | "async" = "realtime") => {
  const m = fresh(clock);
  joinMatch(m, "inv", "guest", T0);
  return m;
};

/** Let the computer play one action for whichever side must act. */
const step = (m: Match, now: number): Side => {
  const side: Side = mustAct(m.state, 0) ? 0 : 1;
  act(m, side, aiAction(m.state, side)!, now);
  return side;
};

describe("online match", () => {
  it("waits for the guest, then starts both bid clocks", () => {
    const m = fresh();
    expect(viewOf(m, 0).status).toBe("waiting");
    expect(() => act(m, 0, aiAction(m.state, 0)!, T0)).toThrow(MatchError);
    expect(joinMatch(m, "inv", "guest", T0 + 5)).toBe(1);
    expect(m.deadlines).toEqual([T0 + 5 + CLOCK_MS.realtime, T0 + 5 + CLOCK_MS.realtime]);
    expect(viewOf(m, 1).status).toBe("playing");
  });

  it("plays by the control rule the host picked, shown in the invite and kept in the history", () => {
    expect(fresh().state.control).toBe("normandy");
    expect(invitePreview(fresh(), "inv").control).toBe("normandy");
    const m = createMatch({ id: "ruled1", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "host", invite: "inv", seed: 42, now: T0, control: "northafrica" });
    expect(m.state.control).toBe("northafrica");
    expect(invitePreview(m, "inv")).toMatchObject({ control: "northafrica", side: 1 });
    joinMatch(m, "inv", "guest", T0);
    expect(viewOf(m, 1).game.control).toBe("northafrica");
    let now = T0;
    for (let i = 0; i < 40 && !m.result; i++) step(m, (now += 1000));
    // The history is rebuilt under the same rule, so every action still fits.
    expect(historyOf(m, 0)!.every((g) => g.control === "northafrica")).toBe(true);
    expect(() => createMatch({ id: "ruled2", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "h", invite: "i", seed: 1, now: T0, control: "chess" as never })).toThrow(/control rule/);
  });

  it("plays the Stalingrad rule online: routed units are driven back through the same actions, and the history replays them", () => {
    let drives = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = createMatch({ id: `stal${seed}`, scenarioId: "walledtown", clock: "async", hostSide: 0, hostToken: "host", invite: "inv", seed, now: T0, control: "stalingrad" });
      joinMatch(m, "inv", "guest", T0);
      let now = T0;
      for (let i = 0; i < 3000 && !m.result; i++) step(m, (now += 1000));
      expect(m.result?.by).toBe("victory");
      drives += m.actions.filter((a) => a.t === "drive").length;
      // The history is rebuilt from the actions, drives included, and ends where the battle did.
      const history = historyOf(m, 0)!;
      expect(history.at(-1)!.winner).toBe(m.state.winner);
    }
    expect(drives).toBeGreaterThan(0);
  });

  it("uses an invite only once and knows players by their token", () => {
    const m = started();
    expect(() => joinMatch(m, "inv", "intruder", T0)).toThrow(/already been used/);
    expect(sideOf(m, "host")).toBe(0);
    expect(sideOf(m, "guest")).toBe(1);
    expect(() => sideOf(m, "nope")).toThrow(MatchError);
    expect(() => sideOf(m, null)).toThrow(MatchError);
  });

  it("a player is online while a device that still answers has the battle on screen", () => {
    expect(isOnline([], T0)).toBe(false);
    expect(isOnline([{ visible: true, at: T0 }], T0 + 30_000)).toBe(true);
    // In the background, or out of signal without closing the connection.
    expect(isOnline([{ visible: false, at: T0 }], T0)).toBe(false);
    expect(isOnline([{ visible: true, at: T0 }], T0 + ONLINE_FOR)).toBe(false);
    // One of two devices is enough; a connection from before the time was kept counts from its next ping.
    expect(isOnline([{ visible: false, at: T0 }, { visible: true, at: T0 }], T0)).toBe(true);
    expect(isOnline([{ visible: true }], T0)).toBe(false);
  });

  it("the online status is hidden from both once either player turns it off", () => {
    const m = started();
    expect(presenceFor(m, true)).toBe(true);
    expect(presenceFor(m, false)).toBe(false);
    expect(setHidden(m, 1, false)).toBe(false);
    expect(m.hidden).toBeUndefined();
    expect(setHidden(m, 1, true)).toBe(true);
    // Not "offline" either: that would tell the opponent something.
    expect(presenceFor(m, true)).toBeNull();
    expect(presenceFor(m, false)).toBeNull();
    expect(setHidden(m, 1, true)).toBe(false);
    expect(setHidden(m, 1, false)).toBe(true);
    expect(presenceFor(m, true)).toBe(true);
  });

  it("the host may play either side", () => {
    const m = fresh("async", 1);
    expect(joinMatch(m, "inv", "guest", T0)).toBe(0);
    expect(sideOf(m, "host")).toBe(1);
  });

  it("refuses moves for the other army or out of turn", () => {
    const m = started();
    const bid = aiAction(m.state, 1)!;
    expect(() => act(m, 0, bid, T0)).toThrow(/not your army/);
    act(m, 1, bid, T0);
    expect(() => act(m, 1, bid, T0)).toThrow(MatchError);
  });

  it("hides the opponent's hand and the seed", () => {
    const m = started();
    const v = viewOf(m, 0).game;
    expect(v.seed).toBe(0);
    expect(v.players[1].hand.every((c) => c.id < 0)).toBe(true);
    expect(v.players[0].hand).toEqual(m.state.players[0].hand);
  });

  it("realtime: one clock per turn, not per card", () => {
    const m = started("realtime");
    let now = T0;
    // Both bid; the leader's order clock starts when the orders begin.
    step(m, (now += 1000));
    step(m, (now += 1000));
    expect(m.state.phase).toBe("play");
    const leader = m.state.active;
    const start = m.deadlines[leader]!;
    expect(start).toBe(now + CLOCK_MS.realtime);
    expect(m.deadlines[leader === 0 ? 1 : 0]).toBeNull();
    step(m, (now += 60_000));
    if (m.state.phase === "play" && m.state.active === leader) expect(m.deadlines[leader]).toBe(start);
  });

  it("async: a full day for every move", () => {
    const m = started("async");
    let now = T0;
    step(m, (now += 1000));
    step(m, (now += 1000));
    const leader = m.state.active;
    step(m, (now += 3_600_000));
    if (m.state.phase === "play" && m.state.active === leader) expect(m.deadlines[leader]).toBe(now + CLOCK_MS.async);
  });

  it("a player whose clock runs out loses", () => {
    const m = started("realtime");
    act(m, 0, aiAction(m.state, 0)!, T0 + 1000);
    expect(nextAlarm(m)).toBe(T0 + CLOCK_MS.realtime);
    expect(timeouts(m, T0 + CLOCK_MS.realtime - 1)).toBeNull();
    expect(timeouts(m, T0 + CLOCK_MS.realtime)).toBe(1);
    expect(m.state.phase).toBe("over");
    expect(m.result).toMatchObject({ winner: 0, by: "timeout" });
    expect(m.deadlines).toEqual([null, null]);
    expect(notice(m, 0, m.state)?.title).toBe("Victory!");
    expect(() => act(m, 1, aiAction(m.state, 1) ?? ({} as never), T0)).toThrow(MatchError);
  });

  it("a move after the deadline is refused", () => {
    const m = started("realtime");
    expect(() => act(m, 0, aiAction(m.state, 0)!, T0 + CLOCK_MS.realtime + 1)).toThrow(/over|Time/);
    expect(m.result?.by).toBe("timeout");
  });

  it("resigning hands the win to the opponent", () => {
    const m = started();
    resign(m, 1, T0 + 10);
    expect(m.result).toMatchObject({ winner: 0, by: "resign" });
    expect(m.state.winner).toBe(0);
  });

  it("plays a whole battle to the end", () => {
    const m = started("async");
    let now = T0;
    for (let i = 0; i < 5000 && !m.result; i++) step(m, (now += 1000));
    expect(m.result?.by).toBe("victory");
    expect(m.actions.length).toBeGreaterThan(10);
  });

  it("tells the opponent when it is their turn", () => {
    const m = started();
    const before = m.state;
    act(m, 0, aiAction(m.state, 0)!, T0 + 1);
    // The first bid in: the other side was bidding all along, so this is no "your turn" and no notification.
    expect(notice(m, 1, before)).toBeNull();
    const before2 = m.state;
    act(m, 1, aiAction(m.state, 1)!, T0 + 2);
    const leader = m.state.active;
    if (leader === 0) expect(notice(m, 0, before2)?.title).toBe("Your turn");
    else expect(notice(m, 0, before2)).toBeNull();
  });

  it("notifies only when it becomes the player's move, not for every order", () => {
    const m = started("async");
    let now = T0;
    const sent: string[] = [];
    // Per side: notified since its own last move.
    const pending = [false, false];
    let quiet = 0;
    for (let i = 0; i < 5000 && !m.result; i++) {
      const before = m.state;
      const actor = step(m, (now += 1000));
      pending[actor] = false;
      const to: Side = actor === 0 ? 1 : 0;
      const note = notice(m, to, before);
      if (!note) {
        quiet++;
        continue;
      }
      sent.push(note.title);
      // At most one notification per move: never a second one before the player has moved.
      if (!m.result) expect(pending[to]).toBe(false);
      pending[to] = true;
      // Each notification is about this player's move, or the end of the battle.
      if (!m.result) {
        expect(mustAct(m.state, to)).toBe(true);
        expect(mustAct(before, to)).toBe(false);
      }
    }
    expect(m.result?.by).toBe("victory");
    for (const title of sent) expect(title).toMatch(/^(Your turn|Your bid|Victory|Defeat)/);
    // Orders in the middle of the opponent's turn, and the first of two bids, stay quiet.
    expect(quiet).toBeGreaterThan(sent.length);
  });

  it("keeps valid push subscriptions only", () => {
    const m = started();
    expect(() => addPush(m, 0, { endpoint: "http://x", keys: { p256dh: "a", auth: "b" } })).toThrow(MatchError);
    addPush(m, 0, { endpoint: "https://push.example/1", keys: { p256dh: "a", auth: "b" } });
    addPush(m, 0, { endpoint: "https://push.example/1", keys: { p256dh: "a", auth: "c" } });
    expect(m.push[0]).toHaveLength(1);
    expect(viewOf(m, 0).push).toBe(true);
    expect(viewOf(m, 1).push).toBe(false);
    // What a browser sends has more in it (expirationTime); only what a notification needs is kept.
    expect(pushSubOf({ endpoint: "https://push.example/2", expirationTime: null, keys: { p256dh: "a", auth: "b", more: "c" } })).toEqual({ endpoint: "https://push.example/2", keys: { p256dh: "a", auth: "b" } });
    for (const bad of [null, "sub", {}, { endpoint: "https://push.example/2" }, { endpoint: "https://push.example/2", keys: { p256dh: "a" } }, { endpoint: "https://push.example/2", keys: { p256dh: 1, auth: {} } }, { endpoint: "ftp://x", keys: { p256dh: "a", auth: "b" } }]) {
      expect(() => pushSubOf(bad)).toThrow(MatchError);
    }
  });

  it("names the players, cleaned up", () => {
    expect(cleanName("  Jan \n de  Vries <b> ")).toBe("Jan de Vries b");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName(42)).toBeNull();
    expect(cleanName("x".repeat(40))).toHaveLength(24);
    const m = createMatch({ id: "named1", scenarioId: "crossroads", clock: "async", hostSide: 1, hostToken: "h", hostName: "Anna", invite: "inv", seed: 1, now: T0 });
    expect(invitePreview(m, "inv")).toMatchObject({ side: 0, host: "Anna" });
    joinMatch(m, "inv", "g", T0, "Bram");
    expect(viewOf(m, 0).names).toEqual(["Bram", "Anna"]);
    expect(summaryOf(m, 0).opponent).toBe("Anna");
    expect(summaryOf(m, 1).opponent).toBe("Bram");
    const before = m.state;
    const side: Side = m.state.bidReady[0] ? 1 : 0;
    act(m, 0, aiAction(m.state, 0)!, T0 + 1);
    expect(side).toBe(0);
    expect(notice(m, 1, before)).toBeNull();
    resign(m, 0, T0 + 2);
    expect(notice(m, 1, m.state)).toMatchObject({ title: "Victory vs Bram!", body: "Bram (Alliance) yielded the field." });
  });

  it("keeps several matches apart and sums each one up", () => {
    const a = started("realtime");
    const b = createMatch({ id: "second", scenarioId: "riverline", clock: "async", hostSide: 0, hostToken: "host", invite: "inv2", seed: 7, now: T0 });
    // The same host token in another match means nothing there until it is that match's token.
    expect(summaryOf(b, 0)).toMatchObject({ status: "waiting", myMove: false, deadline: null, opponent: null, round: 1 });
    joinMatch(b, "inv2", "other-guest", T0);
    act(a, 0, aiAction(a.state, 0)!, T0 + 1);
    expect(summaryOf(a, 0)).toMatchObject({ status: "playing", myMove: false, deadline: null });
    expect(summaryOf(a, 1)).toMatchObject({ myMove: true, deadline: T0 + CLOCK_MS.realtime });
    expect(summaryOf(b, 0)).toMatchObject({ myMove: true, deadline: T0 + CLOCK_MS.async });
    expect(sideOf(b, "other-guest")).toBe(1);
    expect(() => sideOf(b, "guest")).toThrow(MatchError);
    resign(a, 1, T0 + 5);
    expect(summaryOf(a, 0)).toMatchObject({ status: "over", won: true, myMove: false });
    expect(summaryOf(b, 1).status).toBe("playing");
  });

  it("async: warns once when an hour is left, again for the next deadline", () => {
    const m = started("async");
    const d = m.deadlines[0]!;
    expect(nextAlarm(m)).toBe(d - WARN_BEFORE);
    expect(dueWarnings(m, d - WARN_BEFORE - 1)).toEqual([]);
    expect(dueWarnings(m, d - WARN_BEFORE).sort()).toEqual([0, 1]);
    expect(dueWarnings(m, d - 1000)).toEqual([]);
    expect(nextAlarm(m)).toBe(d);
    expect(warningNotice(m, 0).title).toBe("One hour left");
    // A move gives a new deadline and a new warning.
    act(m, 0, aiAction(m.state, 0)!, d - 1000);
    act(m, 1, aiAction(m.state, 1)!, d - 900);
    const leader = m.state.active;
    expect(m.warned![leader]).toBe(false);
    expect(dueWarnings(m, m.deadlines[leader]! - WARN_BEFORE)).toEqual([leader]);
  });

  it("realtime: no hour warning", () => {
    const m = started("realtime");
    expect(dueWarnings(m, m.deadlines[0]! - 1000)).toEqual([]);
    expect(nextAlarm(m)).toBe(m.deadlines[0]);
  });

  it("rebuilds every earlier position as each side saw it", () => {
    const m = started("async");
    let now = T0;
    for (let i = 0; i < 30 && !m.result; i++) step(m, (now += 1000));
    const h0 = historyOf(m, 0)!;
    const h1 = historyOf(m, 1)!;
    expect(h0.length).toBeGreaterThan(3);
    expect(h0.length).toBe(h1.length);
    // The last step is the current position.
    expect(h0[h0.length - 1].units).toEqual(m.state.units);
    for (const v of h0) {
      expect(v.seed).toBe(0);
      expect(v.players[1].hand.every((c) => c.id < 0)).toBe(true);
    }
    // Each step brings its own lines of the log, and together they are the whole log.
    expect(h0.flatMap((v) => v.log)).toEqual(m.state.log);
    resign(m, 1, now + 1);
    const after = historyOf(m, 0)!;
    expect(after.flatMap((v) => v.log)).toEqual(m.state.log);
    expect(after.length).toBe(h0.length + 1);
    expect(after[after.length - 1].phase).toBe("over");
  });
  it("lets a player open the opponent's seat again for a new device", () => {
    expect(() => reopenSeat(fresh(), 0, "back", T0)).toThrow(/in progress/);
    const m = started();
    const deadlines = [...m.deadlines];
    const steps = m.actions.length;
    expect(reopenSeat(m, 0, "back", T0 + 9)).toBe("back");
    expect(invitePreview(m, "back")).toMatchObject({ side: 1, rejoin: true });
    expect(joinMatch(m, "back", "guest2", T0 + 10, "Again")).toBe(1);
    expect(sideOf(m, "guest2")).toBe(1);
    expect(() => sideOf(m, "guest")).toThrow(MatchError);
    expect(sideOf(m, "host")).toBe(0);
    expect(m.names[1]).toBe("Again");
    expect(m.deadlines).toEqual(deadlines);
    expect(m.actions.length).toBe(steps);
    expect(() => joinMatch(m, "back", "guest3", T0 + 11)).toThrow(/already been used/);
    // An ordinary invite afterwards would be for no one: the seat is no longer reopened.
    expect(m.reopened).toBeNull();
    resign(m, 1, T0 + 12);
    expect(() => reopenSeat(m, 0, "late", T0 + 13)).toThrow(/in progress/);
  });
  it("one device can stop notifications for one side", () => {
    const m = started();
    const sub = (n: number) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "k", auth: "a" } });
    addPush(m, 0, sub(1));
    addPush(m, 0, sub(2));
    addPush(m, 1, sub(1));
    dropPushFor(m, 0, sub(1).endpoint);
    expect(m.push[0].map((p) => p.endpoint)).toEqual([sub(2).endpoint]);
    expect(m.push[1]).toHaveLength(1);
    expect(viewOf(m, 0).push).toBe(true);
  });
});
