// @vitest-environment node
// Undo, coming back to a battle, the rematch and the waiting room.
import { aiAction } from "../../src/game/engine/ai";
import type { Side } from "../../src/game/engine/data";
import { mustAct } from "../../src/game/engine/engine";
import old from "../../src/game/fixtures/match-before-undo.json";
import { CLOCK_MS, INVITE_TTL, Match, ONLINE_FOR, act, createMatch, historyOf, joinMatch, rematchNotice, rematchOptions, replayOf, resign, summaryOf, undo, upgradeMatch, viewOf } from "./match";
import { BOARD_MAX, OPEN_PER_SENDER, board, postingOf, roomFor } from "./waitingRoom";

const T0 = 1_700_000_000_000;
const make = (o: Partial<Parameters<typeof createMatch>[0]> = {}) =>
  createMatch({ id: "abcdef", scenarioId: "walledtown", clock: "async", hostSide: 0, hostToken: "host", invite: "inv", seed: 42, now: T0, ...o });
const step = (m: Match, now: number): Side => {
  const side: Side = mustAct(m.state, 0) ? 0 : 1;
  act(m, side, aiAction(m.state, side)!, now);
  return side;
};
/** A battle at a moment when the active side can take back its last order. */
function undoable() {
  const m = make();
  joinMatch(m, "inv", "guest", T0);
  let now = T0;
  let before = structuredClone(m.state);
  let side: Side = 0;
  while (!viewOf(m, m.state.active).undo) {
    before = structuredClone(m.state);
    side = step(m, (now += 60_000));
    expect(m.result).toBeFalsy();
  }
  return { m, now, before, side };
}

describe("undo online", () => {
  it("takes back the last order of the player whose turn it is, and every view says so", () => {
    const { m, now, before, side } = undoable();
    const foe: Side = side === 0 ? 1 : 0;
    const was = viewOf(m, side);
    expect(viewOf(m, foe).undo).toBe(false);
    expect(() => undo(m, foe, now)).toThrow(/taken back/);
    undo(m, side, now + 1000);
    expect(m.state.players).toEqual(before.players);
    expect(m.state.units).toEqual(before.units);
    const is = viewOf(m, side);
    expect(is.moves).toBe(was.moves - 1);
    // Devices only take a newer view.
    expect(is.version).toBeGreaterThan(was.version);
    expect(replayOf(m, side)!.at.at(-1)).toBe(m.actions.length);
  });

  it("starts no fresh async clock for an order given again", () => {
    const { m, now, side } = undoable();
    const deadline = m.deadlines[side]!;
    expect(deadline).toBe(now + CLOCK_MS.async);
    undo(m, side, now + 5000);
    expect(m.deadlines[side]).toBe(deadline);
    act(m, side, aiAction(m.state, side)!, now + 3_600_000);
    if (m.state.active === side && m.state.phase === "play") expect(m.deadlines[side]).toBe(deadline);
  });
});

describe("a battle begun under older rules", () => {
  /** As the version before the rules left it: after `n` actions the server reads it back in this one. */
  function older(n: number) {
    const m = make({ seed: 7 });
    delete m.state.turnDiscard;
    delete m.state.joinOnPlay;
    joinMatch(m, "inv", "guest", T0);
    let now = T0;
    for (let i = 0; i < n || !viewOf(m, m.state.active).undo; i++) step(m, (now += 1000));
    return { m, now };
  }

  it("goes over to those of this version from its next order on, and its history still leads to it", () => {
    let { m, now } = older(30);
    expect(m.state.turnDiscard).toBeUndefined();
    const units = structuredClone(m.state.units);
    const at = m.actions.length;
    // (Read back twice before anything happens: it is noted once.)
    m = upgradeMatch(upgradeMatch(structuredClone(m)));
    expect(m.rules).toEqual([{ at, turnDiscard: true, joinOnPlay: true }]);
    expect(m.state).toMatchObject({ turnDiscard: true, joinOnPlay: true, units });
    while (!m.result) {
      step(m, (now += 1000));
      m = upgradeMatch(structuredClone(m));
    }
    expect(m.rules).toHaveLength(1);
    const { steps, at: ats } = replayOf(m, 0)!;
    expect(ats.at(-1)).toBe(m.actions.length);
    expect(steps.at(-1)).toMatchObject({ units: m.state.units, flags: m.state.flags, round: m.state.round, seed: viewOf(m, 0).game.seed });
  });

  it("lets a player take back the order from just before, which is given again under the new rules", () => {
    const { m, now } = older(30);
    const side = m.state.active;
    upgradeMatch(m);
    const at = m.actions.length;
    undo(m, side, now + 1000);
    expect(m.rules).toEqual([{ at: at - 1, turnDiscard: true, joinOnPlay: true }]);
    expect(m.state).toMatchObject({ turnDiscard: true, joinOnPlay: true });
    for (let i = 0; i < 40 && !m.result; i++) step(m, now + 2000 + i);
    for (const s of [0, 1] as Side[]) expect(replayOf(m, s)!.steps.at(-1)!.units).toEqual(m.state.units);
  });

  it("is left as it was when it is over", () => {
    const m = structuredClone(older(30).m);
    resign(m, 0, T0 + 1e6);
    expect(upgradeMatch(m).rules).toBeUndefined();
    expect(m.state.joinOnPlay).toBeUndefined();
  });
});

describe("a battle from before undo", () => {
  it("plays on, can be undone, and can have a rematch", () => {
    const m = structuredClone(old) as unknown as Match;
    upgradeMatch(m);
    expect(viewOf(m, 0)).toMatchObject({ undo: false, open: false, rematch: null, moves: old.actions.length });
    let now = old.updatedAt;
    let undone = 0;
    for (let n = 0; n < 3000 && !m.result; n++) {
      const side = step(m, (now += 1000));
      if (undone < 5 && viewOf(m, side).undo) {
        undo(m, side, (now += 1000));
        undone++;
      }
    }
    expect(undone).toBe(5);
    expect(m.result?.by).toBe("victory");
    expect(historyOf(m, 0)!.at(-1)!.phase).toBe("over");
    expect(rematchOptions(m, 0)).toMatchObject({ scenarioId: "walledtown", side: 1 });
  });
});

describe("coming back to a battle", () => {
  it("tells for every position after which order it came and who gave it", () => {
    const m = make();
    joinMatch(m, "inv", "guest", T0);
    let now = T0;
    for (let n = 0; n < 25; n++) step(m, (now += 1000));
    const r = replayOf(m, 0)!;
    expect(r.at).toHaveLength(r.steps.length);
    expect(r.at.at(-1)).toBe(viewOf(m, 0).moves);
    r.at.forEach((at, i) => expect(m.actions[at - 1].side).toBe(r.by[i]));
    resign(m, 1, now);
    const over = replayOf(m, 0)!;
    expect(over.by.at(-1)).toBe(1);
    expect(over.at.at(-1)).toBe(viewOf(m, 0).moves);
  });
});

describe("a rematch", () => {
  it("comes after the battle, with the sides swapped, and is accepted once", () => {
    const m = make({ hostSide: 1, hostName: "Anna", reinforcements: true, control: "northafrica" } as never);
    joinMatch(m, "inv", "guest", T0, "Bram");
    expect(() => rematchOptions(m, 0)).toThrow(/not over/);
    resign(m, 0, T0);
    expect(rematchOptions(m, 0)).toEqual({ scenarioId: "walledtown", clock: "async", side: 1, name: "Bram", control: "northafrica", reinforcements: true });
    m.rematch = { id: "next", invite: "x", by: 0 };
    expect(viewOf(m, 0).rematch).toEqual({ mine: true, taken: false });
    expect(viewOf(m, 1).rematch).toEqual({ mine: false, taken: false });
    expect([summaryOf(m, 0).rematch, summaryOf(m, 1).rematch]).toEqual([false, true]);
    // Anna led the Shadow: in the rematch the Alliance, the side the asker had.
    expect(rematchNotice(m, 0)).toMatchObject({ title: "Bram wants a rematch", body: expect.stringContaining("Alliance") });
    m.rematch.taken = true;
    expect(() => rematchOptions(m, 1)).toThrow(/already begun/);
  });
});

describe("the waiting room", () => {
  const open = (id: string, o: Partial<Parameters<typeof createMatch>[0]> = {}, sender = "s", now = T0) =>
    postingOf(make({ id, open: true, hostName: "Anna", ...o } as never), sender, now);

  it("shows an open battle without what only the server knows", () => {
    const [g] = board([open("a")], T0);
    expect(g).toMatchObject({ id: "a", invite: "inv", host: "Anna", side: 1, clock: "async" });
    expect(g).not.toHaveProperty("sender");
    expect(g).not.toHaveProperty("seen");
    expect(JSON.stringify(g)).not.toContain("\"host\":\"host\"");
  });

  it("shows a realtime battle only while its host is there, and an async one for a week", () => {
    const list = [open("live", { clock: "realtime" }), open("slow")];
    const ids = (now: number) => board(list, now).map((g) => g.id).sort();
    expect(ids(T0 + ONLINE_FOR - 1)).toEqual(["live", "slow"]);
    expect(ids(T0 + ONLINE_FOR)).toEqual(["slow"]);
    expect(ids(T0 + INVITE_TTL)).toEqual([]);
  });

  it("has a limit for each sender, and for the board", () => {
    const mine = Array.from({ length: OPEN_PER_SENDER }, (_, i) => open(`m${i}`));
    expect(roomFor(mine.slice(1), "s", T0)).toBe(true);
    expect(roomFor(mine, "s", T0)).toBe(false);
    expect(roomFor(mine, "t", T0)).toBe(true);
    expect(roomFor(mine, "s", T0 + INVITE_TTL)).toBe(true);
    expect(board(Array.from({ length: BOARD_MAX + 5 }, (_, i) => open(`b${i}`)), T0)).toHaveLength(BOARD_MAX);
  });

  it("no longer counts as open once someone has joined", () => {
    const m = make({ open: true });
    expect(viewOf(m, 0).open).toBe(true);
    joinMatch(m, "inv", "guest", T0);
    expect(viewOf(m, 0).open).toBe(false);
  });
});
