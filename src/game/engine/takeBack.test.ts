// Undo: an order can be taken back while it showed nothing new.
import { aiAction } from "./ai";
import type { Side } from "./data";
import { Action, GameState, applyAction, canTakeBack, mustAct, newGame, takeBack } from "./engine";

const START = newGame("walledtown", 7);

describe("taking back an order", () => {
  it("is offered for no bid, no dice, no card drawn and no end of a turn, and gives the battle as it was", () => {
    let s = START;
    const actions: Action[] = [];
    const kinds = { can: 0, dice: 0, draw: 0 };
    while (actions.length < 300 && s.phase !== "over") {
      const side: Side = mustAct(s, 0) ? 0 : 1;
      const action = aiAction(s, side)!;
      const next = applyAction(s, action);
      actions.push(action);
      const back = takeBack(START, actions, next);
      expect(back !== null).toBe(canTakeBack(s, next));
      if (action.t === "bid" || next.active !== side) expect(back).toBeNull();
      if (next.seed !== s.seed) {
        kinds.dice++;
        expect(back).toBeNull();
      }
      if (next.players[side].deck.length !== s.players[side].deck.length) {
        kinds.draw++;
        expect(back).toBeNull();
      }
      if (back) {
        kinds.can++;
        const { events: _a, eventCount: count, ...was } = s;
        const { events, eventCount, ...is } = back;
        expect(is).toEqual(was);
        expect(events).toEqual([]);
        // Whatever follows is seen as new.
        expect(eventCount).toBe(next.eventCount);
        expect(eventCount).toBeGreaterThanOrEqual(count);
      }
      s = next;
    }
    expect(kinds.can).toBeGreaterThan(5);
    expect(kinds.dice).toBeGreaterThan(5);
    expect(kinds.draw).toBeGreaterThan(0);
    // After every order the whole battle is played again from its start, so a longer battle takes far longer.
  }, 20_000);

  it("keeps the control rule that was changed during the battle", () => {
    const rules = [{ at: 0, control: "northafrica" as const }];
    let s: GameState = { ...START, control: "northafrica" };
    const actions: Action[] = [];
    for (let n = 0; n < 200; n++) {
      const action = aiAction(s, mustAct(s, 0) ? 0 : 1)!;
      const before = s;
      s = applyAction(s, action);
      actions.push(action);
      if (canTakeBack(before, s)) break;
    }
    expect(takeBack(START, actions, s, rules)?.control).toBe("northafrica");
  });

  it("takes nothing back when the orders do not lead to the battle on the table", () => {
    const bid = aiAction(START, 0)!;
    expect(takeBack(START, [], START)).toBeNull();
    expect(takeBack(START, [bid], START)).toBeNull();
  });
});
