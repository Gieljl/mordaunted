// The sentence of the end screen: which order decided the battle, and why that was the end.
import { aiAction } from "./engine/ai";
import { type Side, SIDES, other } from "./engine/data";
import { type GameState, applyAction, concede, newGame } from "./engine/engine";
import { lastMove } from "./lastMove";

/** The first battle on this battlefield that the computer plays to an end with this last line in the log. */
function ended(map: string, why: RegExp): GameState {
  for (let seed = 1; seed < 80; seed++) {
    let state = newGame(map, seed);
    while (state.phase !== "over") state = applyAction(state, aiAction(state, state.phase === "bid" ? (state.bidReady[0] ? 1 : 0) : state.active)!);
    if (why.test(state.log.at(-1)!.text)) return state;
  }
  throw new Error(`no battle on ${map} ended with ${why}`);
}
const sentence = (state: GameState) => lastMove(state).bits.map((b) => b.text).join("");
const name = (side: Side) => SIDES[side].name;

it.each([
  ["crossroads", / the goal\./, /^.+ raised the banner at the (ruins|hills|town): the (Alliance|Shadow) reached its goal\.$/],
  ["brandywine", /has no units left\./, /^.+ (drove .+ off the board|routed .+): the (Alliance|Shadow) has no units left\.$/],
  ["amonsul", / is pinned: /, /^.+ (drove .+ off the board|routed .+): the (Alliance|Shadow) has no infantry left\.$/],
  ["wold", /^Both sides are pinned.*most victory points/, /^.+ (drove .+ off the board|routed .+): neither side has infantry left, and the (Alliance|Shadow) holds the most victory points\.$/],
  ["riverline", /^Both sides are pinned.*initiative/, /^.+ (drove .+ off the board|routed .+): neither side has infantry left, and the (Alliance|Shadow) has the initiative\.$/],
])("on %s, %s: the unit, what it did and what that meant", (map, why, says) => {
  const state = ended(map, why);
  expect(sentence(state)).toMatch(says);
  // The hex is where the last order struck, for the map to point at.
  const last = state.events.findLast((e) => e.kind === "capture" || e.kind === "attack")!;
  expect(lastMove(state).hex).toBe("to" in last ? last.to : undefined);
  // Every unit and side is in its own colour; the one that won did it, or its loser did it to itself.
  const [by] = lastMove(state).bits;
  expect([0, 1]).toContain(by.side);
});

it("the last round decides without a move on the map", () => {
  const state = ended("moria", /^Round limit reached/);
  expect(sentence(state)).toBe(`The last round is over: the ${name(state.winner!)} held out.`);
  expect(lastMove(state).hex).toBeNull();
});

it("a side that gives up, or whose time runs out, does so in the engine's words", () => {
  const state = newGame("crossroads", 1);
  for (const side of [0, 1] as Side[])
    for (const text of [`${name(side)} yields the field.`, `${name(side)} ran out of time.`]) {
      const end = concede(state, side, text);
      expect(end.winner).toBe(other(side));
      expect(lastMove(end)).toEqual({ hex: null, bits: [{ text }] });
    }
});
